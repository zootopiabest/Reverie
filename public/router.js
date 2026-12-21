const OR='https://openrouter.ai/api/v1/'
// A catalog entry describes possible routes, not a guarantee for every endpoint.
function supports(p,key){
 if(Array.isArray(p.supported)&&!p.supported.includes(key))return false
 const model=(p.model||'').replace(/^~/,'').split(':')[0]
 const deep=/^deepseek\/deepseek-(v4|flash|r1)/.test(model)
 const thinking=p.think&&p.think!=='Default'&&p.think!=='none'
 if(deep&&thinking&&['temperature','top_k'].includes(key))return false
 if(key==='top_p'){
  if(model==='deepseek/deepseek-v4-pro'&&thinking)return false
  if(model==='deepseek/deepseek-flash'&&p.think==='none')return false
 }
 return true
}
function requestBody(p,messages,model,aux=false){
 const out={model,messages,stream:true}
 if(p.provider!=='OpenRouter')return {...out,temperature:aux?0.1:p.temp}
 const prefs=aux&&model!==p.model?p.presets?.find(x=>x.model===model)||{}:p
 if(prefs.flex)out.service_tier='flex'
 if(aux){if(supports(prefs,'max_tokens'))out.max_tokens=1500}
 else{
  for(const [src,key] of Object.entries({temp:'temperature',top:'top_p',k:'top_k',repeat:'repetition_penalty',max:'max_tokens'})){
   if(supports(p,key)&&Number.isFinite(p[src]))out[key]=p[src]
  }
  if(supports(p,'reasoning')&&p.think&&p.think!=='Default')out.reasoning={effort:p.think,exclude:true}
 }
 return out
}
async function completion(url,key,body,delta,signal){
 const res=await fetch(url,{method:'POST',redirect:'error',referrerPolicy:'no-referrer',credentials:'omit',signal,
 headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify(body)})
 if(!res.ok){
  const hint={401:'Check your key.',402:'Insufficient credits or key limit.',429:'Rate limited. Try again later.',403:'Access denied.'}[res.status]
  const reason=(await res.json().catch(()=>null))?.error?.message
  throw Error('HTTP '+res.status+' · '+(hint||String(reason||'Request rejected').slice(0,220)))
 }
 const meta={};let buf='',done=false
 function line(raw){
  if(!raw.startsWith('data:'))return
  let data=raw.slice(5).trim()
  if(!data)return
  if(data==='[DONE]'){done=true;return}
  const x=JSON.parse(data),c=x.choices?.[0]
  if(x.error||c?.finish_reason==='error')throw Error(String(x.error?.message||'Provider failed during streaming').slice(0,220))
  if(typeof x.service_tier==='string')meta.tier=x.service_tier
  if(x.usage){meta.cost=x.usage.cost;meta.tokens=x.usage.total_tokens}
  if(c?.finish_reason)done=true
  if(typeof c?.delta?.content==='string')delta(c.delta.content)
 }
 const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
 try{
  for(;;){
   let chunk=await reader.read();if(chunk.done)break
   let lines=(buf+chunk.value).split('\n');buf=lines.pop()
   for(const l of lines)line(l)
  }
  line(buf)
 }finally{reader.releaseLock()}
 if(!done)throw Error('Stream interrupted')
 return meta
}
if(typeof module!=='undefined')module.exports={supports,completion,requestBody}
