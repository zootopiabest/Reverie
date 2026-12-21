// Credentials are deliberately separate from all persisted state.
let sessionKey='',catalog=[],catalogStatus='',modelList=[],modelTab='Browse',filterText='',controller=null
let sealedKey=null,editingSupport
async function vault(pass,secret,record){
 const encoder=new TextEncoder(),salt=record?.salt||crypto.getRandomValues(new Uint8Array(16))
 const iv=record?.iv||crypto.getRandomValues(new Uint8Array(12))
 const material=await crypto.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey'])
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 if(record)return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},key,record.data))
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(secret))
 return {data,iv,salt}
}
const getPrefs=()=>s.settings.presets||[]
const modelPrice=n=>n==null||Number(n)<0?'—':'$'+Number((n*1e6).toFixed(5))
const checkBox=(id,title,on)=>'<label><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'> '+title+'</label>'
function dbRequest(value,slot='main'){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('reverie-workspace',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('stories')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('stories',value?'readwrite':'readonly'),table=tx.objectStore('stories')
   const op=value===null?table.delete(slot):value?table.put(value,slot):table.get(slot)
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
function labelModel(p){
 return p.provider==='OpenRouter'&&p.model?p.model.split('/').pop()+(p.flex?' · Flex':''):'Choose model'
}
function connect(){
 modal('OpenRouter',btn('models',icon('back')+' Models','plain')+
 '<p>OpenRouter receives the selected chat context. Your API key stays out of exports and GitHub.</p>'+
 (sealedKey?'<div class="box"><b>Saved on this device · '+(sessionKey?'Unlocked':'Locked')+'</b>'+
 (!sessionKey?'<label>Unlock passphrase<input id="unlockPass" type="password" autocomplete="current-password"></label>'+btn('unlock','Unlock saved key','wide primary'):btn('forgetKey','Lock now'))+
 btn('removeKey','Remove saved key','wide')+'</div>':'')+
 '<a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer">Create a key with a spending limit ↗</a>'+
 '<label>OpenRouter API key<input id="secret" type="password" autocomplete="off" spellcheck="false" placeholder="sk-or-…"></label>'+
 (!sealedKey?'<label>Passphrase to remember key · optional<input id="keepPass" type="password" autocomplete="new-password" placeholder="12+ characters"></label>'+
 '<small>Use a unique passphrase to encrypt this key in this browser. Unlock after a reload. Leave empty for this page only. A lost passphrase cannot be recovered.</small>':'<small>A temporary key does not replace the saved one.</small>')+
 btn('connectKey','Connect','wide primary')+(sessionKey&&!sealedKey?btn('forgetKey','Disconnect'):''))
}
async function loadCatalog(){
 if(catalogStatus==='Loading models…')return
 catalogStatus='Loading models…';drawModels()
 try{
  let r=await fetch(OR+'models',{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)})
  if(!r.ok)throw Error()
  const items=(await r.json()).data.filter(x=>typeof x.id==='string'&&(!x.architecture?.output_modalities||x.architecture.output_modalities.includes('text')))
  if(!items.length)throw Error()
  catalog=items;catalogStatus=''
  for(const pref of [s.settings,...getPrefs()]){
   let matched=catalog.find(x=>x.id===pref.model)
   if(matched?.supported_parameters)pref.supported=matched.supported_parameters
  }
 }catch{catalogStatus='Catalog unavailable. Refresh or enter a model ID manually.'}
 drawModels()
}
function models(){
 let p=s.settings
 modal('AI models','<div class="modelHead"><small>OPENROUTER</small><strong>'+esc(p.provider==='OpenRouter'&&p.model?p.model:'No model selected')+'</strong>'+
 (local?btn('connect',sessionKey?'Key loaded · Manage':'Connect OpenRouter',sessionKey?'wide':'wide primary'):'<small>Uses OPENROUTER_API_KEY on your server</small>')+
 '<div class="row">'+btn('custom','+ Model','')+btn('settings','Settings','')+btn('refresh','Refresh','')+'</div></div>'+
 '<div class="row" id="tabs"></div><input type="search" id="modelQuery" placeholder="Search models or providers" value="'+esc(filterText)+'"><div id="modelRows"></div>')
 $('modelQuery').oninput=e=>{filterText=e.target.value;drawModels()}
 drawModels()
 if(!catalog.length)void loadCatalog()
}
function drawModels(){
 if(!$('modelRows'))return
 $('tabs').innerHTML=['Browse','My models','★ Saved'].map((t,i)=>btn('tab:'+i,t,modelTab===t?'selected':'')).join('')
 const p=s.settings,all=new Map(catalog.map(x=>[x.id,x]))
 for(let pref of getPrefs())if(!all.has(pref.model))all.set(pref.model,{id:pref.model})
 let q=filterText.trim().toLowerCase()
 modelList=[...all.values()].filter(x=>(modelTab==='Browse'||getPrefs().some(y=>y.model===x.id&&(modelTab==='My models'||y.star)))&&(x.id+' '+(x.name||'')).toLowerCase().includes(q))
 const html=modelList.map((x,i)=>{
  let pref=getPrefs().find(y=>y.model===x.id),active=p.provider==='OpenRouter'&&p.model===x.id
  return '<div class="modelRow '+(active?'picked':'')+'">'+btn('model:'+i,'<span><b>'+(active?'✓ ':'')+esc(x.name||x.id)+'</b><small>'+esc(x.id)+'</small><small class="gold">'+(pref?.flex?'Flex requested · ':'')+(x.context_length?esc(Number(x.context_length).toLocaleString())+' ctx · ':'')+modelPrice(x.pricing?.prompt)+' / '+modelPrice(x.pricing?.completion)+'</small></span>','plain')+btn('star:'+i,pref?.star?'★':'☆','plain star')+'</div>'
 }).join('')
 $('modelRows').innerHTML='<small class="caption">'+esc(catalogStatus||modelList.length+' models · In / out per 1M tokens · base rates')+'</small>'+ (html||'<p>Choose a model in Browse or add its ID above.</p>')
}
function preset(x){
 let model=x?.id||'',p=getPrefs().find(y=>y.model===model)||{...defaultSettings,temp:null,model,track:false}
 if(model&&s.settings.provider==='OpenRouter'&&s.settings.model===model)p=s.settings
 editingSupport=x?.supported_parameters??p.supported
 modal('Model settings',btn('models',icon('back')+' All models','plain')+
 (x?.name?'<div class="box"><b>'+esc(x.name)+'</b><small>'+esc(x.context_length||'Unknown')+' context · '+modelPrice(x.pricing?.prompt)+' input / '+modelPrice(x.pricing?.completion)+' output per million</small><details><summary>Model details</summary><p>'+esc(x.description)+'</p><small>'+esc(x.supported_parameters?.join(', '))+'</small></details></div>':'')+
 inp('OpenRouter model ID','model',model)+checkBox('flex','Request Flex processing',p.flex)+
 '<small>Requests service_tier = flex. Availability and price depend on the endpoint. No automatic retry at standard rates.</small>'+
 '<div class="row">'+inp('Temperature','temp',p.temp,'number')+inp('Top P','topP',p.top,'number')+inp('Top K','topK',p.k,'number')+'</div>'+
 '<div class="row">'+inp('Max reply tokens','max',p.max,'number')+inp('Repetition penalty','repeat',p.repeat,'number')+'</div>'+
 '<label>Reasoning effort'+select('think',['Default','none','minimal','low','medium','high','xhigh'],p.think)+'</label>'+
 '<small id=capNote></small>'+
 inp('Input budget · approximate tokens','limit',p.limit,'number')+
 checkBox('track','Update profiles after replies',p.track)+
 '<small>One extra paid request per reply. A different tracker uses its own saved Flex setting.</small>'+
 inp('Profile model ID · blank uses chat model','aux',p.aux)+
 area('Writing instructions','instructions',p.instructions,6)+area('Avoid and flag · one phrase per line','ban',p.ban)+
 btn('use','Save & use model','wide primary'))
 if(model)$('model').readOnly=true
 function adapt(){
  let caps={model:$('model').value.trim(),supported:editingSupport,think:$('think').value}
  for(const [id,k] of Object.entries({think:'reasoning',temp:'temperature',topP:'top_p',topK:'top_k',repeat:'repetition_penalty',max:'max_tokens'})){
   $(id).closest('label').hidden=!supports(caps,k)
  }
  $('capNote').textContent=(editingSupport?'Filtered by OpenRouter’s catalog. Individual endpoints may ignore parameters.':'No catalog data. Settings are unverified.')+' Blank values use provider defaults.'+(/deepseek/i.test(caps.model)?' Default thinking may vary by route. DeepSeek Flash can restrict Top P to 0.95–1.':'' )
 }
 $('think').onchange=adapt;$('model').oninput=adapt;adapt()
}
function setPreset(){
 const read=id=>$(id).value.trim()
 function num(id,min,max,integer=false){
  if(!read(id)&&id!=='limit')return null
  const x=Number(read(id))
  if(!Number.isFinite(x)||x<min||x>max||(integer&&!Number.isInteger(x)))throw Error(id+' must be between '+min+' and '+max)
  return x
 }
 let model=read('model')
 if(!model||/\s/.test(model))throw Error('Enter an exact OpenRouter model ID')
 let prefs=getPrefs(),old=prefs.find(x=>x.model===model)
 const next={supported:editingSupport,provider:'OpenRouter',model,star:!!old?.star,temp:num('temp',0,2),top:num('topP',0,1),k:num('topK',0,1000000,true),repeat:num('repeat',0,2),limit:num('limit',256,5000000,true),max:num('max',1,1000000,true),think:read('think'),flex:$('flex').checked,track:$('track').checked,aux:read('aux'),instructions:read('instructions'),ban:read('ban')}
 s.settings={...next,presets:[next,...prefs.filter(x=>x.model!==model)]}
}
function gallery(){
 modal('Characters',btn('import','＋ Import PNG, CharX or JSON','wide primary')+
 '<input id="cardQuery" type="search" placeholder="Search names, tags or creators"><div id="cardRows"></div>')
 const draw=()=>{
  let q=$('cardQuery').value.toLowerCase()
  $('cardRows').innerHTML=s.cards.map((c,i)=>{
   let d=c.raw.data||c.raw,tags=Array.isArray(d.tags)?d.tags:[]
   if(!(c.name+' '+tags.join(' ')+' '+(d.creator||'')).toLowerCase().includes(q))return ''
   return btn('choose:'+i,portrait(c)+'<span><b>'+esc(c.name)+'</b><small>'+c.greetings.length+' greetings · '+s.chats.filter(a=>a.card===c.id).length+' stories</small><span class="snippet">'+esc(d.creator_notes||d.description||c.fields.Personality)+'</span><small class="gold">'+esc(tags.slice(0,4).join(' · '))+'</small></span>','wide cardRow')
  }).reverse().join('')||'<p>No matches.</p>'
 }
 $('cardQuery').oninput=draw;draw()
}
function importCards(){
 imported=[]
 modal('Import cards','<p>Select original V3 PNG, CharX or JSON files. The character text, greetings and main portrait will be imported. Other media and scripts stay inactive.</p><input type="file" id="json" multiple><div id="preview"></div>')
 $('json').onchange=async e=>{
  let list=[],errors=[],view=$('preview')
  for(let f of e.target.files){
   view.textContent='Reading '+f.name
   try{list.push(...await importFile(f))}catch(err){errors.push(f.name+' · '+err.message)}
  }
  if(view!==$('preview'))return
  imported=list
  view.innerHTML=errors.map(err=>'<p class="warning">'+esc(err)+'</p>').join('')+(list.length?btn('commit','Import '+list.length+' cards','wide primary'):'')+
  list.map(c=>'<div class="box">'+portrait(c,false,true)+'<b>'+esc(c.name)+'</b><small>'+c.greetings.length+' greetings</small><details><summary>Review fields</summary><pre>'+esc(JSON.stringify(c.fields,null,2))+'</pre></details></div>').join('')
 }
}
async function liveChat(a,p){
 controller=new AbortController()
 $('send').disabled=false;$('send').innerHTML='■';$('send').ariaLabel='Stop'
 let text='',saved=false
 const ask=(messages,aux,delta)=>{
  const body=requestBody(p,messages,aux?p.aux||p.model:p.model,aux)
  return completion(OR+'chat/completions',sessionKey,body,delta,AbortSignal.any([controller.signal,AbortSignal.timeout(480000)]))
 }
 try{
  showLive('',p.flex?'Waiting for Flex':'Waiting for OpenRouter')
  const meta=await ask(prompt(a,p),false,token=>{text+=token;showLive(text,'Writing')})
  if(!text.trim())throw Error('Empty reply. Check the output limit and reasoning settings.')
  a.messages.push({role:'assistant',text:text.trim(),model:p.model,flex:p.flex,meta})
  saved=true
  await save()
  if(p.track){
   showLive(text,'Checking profile')
   let json=''
   await ask(tracker(a),true,t=>json+=t)
   extract(a,JSON.parse(json.replace(/^```(?:json)?\s*|\s*```$/gi,'')))
  }
 }catch(err){
  const reason=controller.signal.aborted?'Stopped.':String(err.message).replaceAll(sessionKey,'[redacted]')
  s.warning=(saved?'Reply saved. Profile check incomplete. ':'No reply saved. Tap + to retry. ')+reason
 }finally{
  controller=null;busy=false;$('send').innerHTML=icon('send');$('send').ariaLabel='Send'
  render();await save()
 }
}
function messageMeta(m,i){
 const parts=[m.model||(m.role==='user'?'You':i?'Sample':'Greeting')]
 if(m.meta?.tier)parts.push(m.meta.tier)
 else if(m.flex)parts.push('Flex requested · unconfirmed')
 if(Number.isFinite(m.meta?.cost))parts.push('$'+m.meta.cost.toFixed(5))
 if(Number.isFinite(m.meta?.tokens))parts.push(m.meta.tokens+' tokens')
 return esc(parts.join(' · '))
}
