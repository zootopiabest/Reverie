const {DatabaseSync}=require('node:sqlite')
const {createServer}=require('node:http')
const {readFileSync}=require('node:fs')
const {seed,current,prompt,tracker,extract,demo}=require('./public/core')
process.chdir(__dirname)
const db=new DatabaseSync(process.env.DB||'reverie.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY, data TEXT)')
const load=()=>JSON.parse(db.prepare('SELECT data FROM workspace WHERE id=1').get().data)
function write(s){s.rev++;db.prepare('INSERT OR REPLACE INTO workspace VALUES(1,?)').run(JSON.stringify(s))}
if(!db.prepare('SELECT id FROM workspace').get())write(seed())
const routes={
 Gemini:['https://generativelanguage.googleapis.com/v1beta/openai/',process.env.GEMINI_API_KEY],
 OpenRouter:['https://openrouter.ai/api/v1/',process.env.OPENROUTER_API_KEY],
 Custom:[process.env.OPENAI_BASE_URL,process.env.OPENAI_API_KEY]
}
async function stream(p,messages,model,delta,aux=false){
 const [url,key]=routes[p.provider]||[]
 if(!url||(!key&&p.provider!=='Custom')||!model.trim())throw Error('Configure the server provider and model ID first.')
 const res=await fetch(url.replace(/\/?$/,'/chat/completions'),{method:'POST',redirect:'error',signal:AbortSignal.timeout(240000),headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},body:JSON.stringify({model,messages,stream:true,temperature:aux?0.1:p.temp})})
 if(!res.ok)throw Error('Provider returned HTTP '+res.status)
 let buf='',done=false
 for await(let part of res.body.pipeThrough(new TextDecoderStream())){
  buf+=part
  let lines=buf.split('\n');buf=lines.pop()
  for(let l of lines){
   if(!l.startsWith('data:'))continue
   let data=l.slice(5).trim()
   if(data==='[DONE]')return
   let x=JSON.parse(data)
   if(x.error)throw Error('Provider stream error')
   let c=x.choices?.[0]
   if(c?.finish_reason)done=true
   if(c?.delta?.content)delta(c.delta.content)
  }
 }
 if(!done)throw Error('Stream interrupted')
}
let job=null
async function run(s){
 let a=current(s),p=s.settings
 job={text:'',stage:'Writing'}
 delete s.warning
 try{
  let items=[]
  if(p.provider==='Demo'){
   let d=demo(a);items=d.items
   for(let word of d.text.split(' ')){job.text+=word+' ';await new Promise(r=>setTimeout(r,45))}
  }else await stream(p,prompt(a,p),p.model,t=>job.text+=t)
  if(!job.text.trim())throw Error('No reply received')
  a.messages.push({role:'assistant',text:job.text.trim(),model:p.provider==='Demo'?'Demo':p.model})
  write(s)
  if(p.track){
   job.stage='Checking profile'
   try{
    if(p.provider!=='Demo'){
     let data=''
     await stream(p,tracker(a),p.aux||p.model,t=>data+=t,true)
     items=JSON.parse(data.replace(/^```(?:json)?\s*|\s*```$/gi,''))
    }
    extract(a,items)
   }catch{s.warning='Profile check failed. Reply saved. Review the board manually.'}
  }
 }catch(e){s.warning='Generation failed. '+e.message}
 finally{write(s);job=null}
}
const files={'/':'index.html','/core.js':'core.js','/app.js':'app.js','/style.css':'style.css','/gallery.webp':'gallery.webp','/chat.webp':'chat.webp','/manifest.webmanifest':'manifest.webmanifest','/icon.png':'icon.png','/small.png':'small.png'}
createServer(async(req,res)=>{
 const send=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(v))}
 try{
 const path=req.url
 if(!['localhost','127.0.0.1',process.env.REVERIE_HOST].includes(req.headers.host?.split(':')[0]||''))return send('Unknown host',403)
 if(Object.hasOwn(files,path)){
  const file=files[path],mime={html:'text/html',js:'text/javascript',css:'text/css',webp:'image/webp',png:'image/png',webmanifest:'application/manifest+json'}
  const body=readFileSync('public/'+file)
  res.writeHead(200,{'Content-Type':mime[file.split('.').pop()],"Content-Security-Policy":"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"})
  return res.end(body)
 }
 if(req.headers['x-reverie']!=='1'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))return send('Forbidden',403)
 if(path==='/state')return send({state:load(),job})
 if(path==='/progress')return send(job)
 if(req.method!=='POST'||!['/save','/generate'].includes(path))return send('Missing',404)
 let chunks=[],bytes=0
 for await(let chunk of req){if((bytes+=chunk.length)>5e7)return send('Split the import into smaller files.',413);chunks.push(chunk)}
 let s=JSON.parse(Buffer.concat(chunks))
 if(job||load().rev!==s.rev)return send('Busy or stale. Reload to sync.',409)
 write(s)
 if(path==='/generate')void run(s)
 send(s.rev)
 }catch{send('Server request failed',500)}
}).listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log('Reverie • http://127.0.0.1:'+(process.env.PORT||8787)))
