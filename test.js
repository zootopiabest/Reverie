const {test}=require('node:test'),assert=require('node:assert/strict')
const {seed,current,prompt,extract,change,fork,days,parseCards,chat}=require('./public/core')
const {spawn}=require('node:child_process'),http=require('node:http'),{once}=require('node:events')
test('original, lock, review, source evidence, days and fork rollback',()=>{
 let s=seed(),a=current(s)
 assert.equal(days(a.fields),18)
 let e={key:'Occupation',source:3,value:'QA tester',quote:'nonsense'}
 extract(a,[e]);assert.equal(a.events.length,0)
 e.quote='test the thing'
 a.policy.Occupation='Lock';extract(a,[e]);assert.equal(a.pending.length,0)
 a.policy.Occupation='Review';extract(a,[e]);assert.equal(a.pending.length,1)
 change(a,e.key,e.value);assert.equal(a.pending.length,0)
 assert(!prompt(a,s.settings)[0].content.includes('crew member'))
 assert.equal(fork(s,2).fields.Occupation,s.cards[0].fields.Occupation)
 assert.equal(a.fields.Occupation,'QA tester')
 assert.throws(()=>change(a,'Story time','2026-02-31T09:00'))
})
test('multiple greetings and unrelated chats',()=>{
 let cards=parseCards({characters:[{data:{name:'A',first_mes:'Hey',alternate_greetings:['Hi {{user}}'],description:'J'}},{name:'B',greetings:[{content:'Yo'}]}]})
 assert.equal(cards.length,2);assert.equal(chat(cards[0],1).messages[0].text,'Hi Dustin')
 assert.equal(chat(cards[1]).messages[0].text,'Yo')
})
test('server streams, persists, rejects stale writes, updates fields from second request',async t=>{
 let seen=0
 const mock=http.createServer(async(req,res)=>{
 let body='';for await(let c of req)body+=c
 let p=JSON.parse(body);seen++
 let reply=p.model==='tracker'?JSON.stringify([{key:'Residence',value:'Boulder',source:4,quote:'moved to Boulder'}]):'“It’s nice here.”'
 res.writeHead(200,{'Content-Type':'text/event-stream'})
 for(let token of [reply.slice(0,4),reply.slice(4)])res.write('data: '+JSON.stringify({choices:[{delta:{content:token}}]})+'\n\n')
 res.end('data: [DONE]\n\n')
 }).listen(0,'127.0.0.1')
 await once(mock,'listening')
 const db=require('node:fs').mkdtempSync(require('node:os').tmpdir()+'/reverie-')+'/test.db'
 let proc
 async function start(){
 proc=spawn(process.execPath,['server.js'],{env:{...process.env,DB:db,PORT:18664,OPENAI_BASE_URL:'http://127.0.0.1:'+mock.address().port}})
 await once(proc.stdout,'data')
 }
 t.after(()=>{proc.kill();mock.close();require('node:fs').rmSync(db,{force:true})})
 await start()
 const api=(path,data)=>fetch('http://127.0.0.1:18664/'+path,{headers:{'x-reverie':'1'},method:data?'POST':'GET',body:JSON.stringify(data)})
 let s=(await (await api('state')).json()).state
 current(s).messages.push({role:'user',text:'Hanna moved to Boulder.'})
 Object.assign(s.settings,{provider:'Custom',model:'story',aux:'tracker'})
 assert.equal((await api('generate',s)).status,200)
 for(let i=0;i<100&&await (await api('progress')).json();i++)await new Promise(r=>setTimeout(r,30))
 assert.equal(seen,2);assert.equal((await api('save',s)).status,409)
 proc.kill();await once(proc,'exit');await start()
 let a=current((await (await api('state')).json()).state)
 assert.equal(a.fields.Residence,'Boulder');assert.equal(a.messages.at(-1).text,'“It’s nice here.”')
})
const {pngCard,charx}=require('./public/cards')
const {requestBody,completion}=require('./public/router')
const z=require('node:zlib')
const specimen={spec:'chara_card_v3',spec_version:'3.0',data:{name:'Ren 雨',first_mes:'Hello',alternate_greetings:['Two'],assets:[{type:'icon',name:'main',uri:'embeded://assets/icon/images/main.png'}]}}
function chunk(tag,obj){
 const body=Buffer.from('tEXt'+tag+'\0'+Buffer.from(JSON.stringify(obj)).toString('base64'))
 let n=Buffer.alloc(4),crc=Buffer.alloc(4)
 n.writeUInt32BE(body.length-4);crc.writeUInt32BE(z.crc32(body));return Buffer.concat([n,body,crc])
}
const image=require('node:fs').readFileSync('public/small.png')
test('PNG prefers CCv3 over legacy chara, keeps Unicode and greetings',async()=>{
 const bytes=Buffer.concat([image.subarray(0,-12),chunk('chara',{name:'Legacy'}),chunk('ccv3',specimen),image.subarray(-12)])
 const [c]=parseCards(await pngCard(bytes))
 assert.equal(c.name,'Ren 雨');assert.equal(c.greetings.length,2)
 await assert.rejects(pngCard(image),/metadata/)
})
test('CharX deflated card and stored primary icon',async()=>{
 const files=[],entries=[];let offset=0
 for(const [path,raw,mode] of [['card.json',Buffer.from(JSON.stringify(specimen)),8],['assets/icon/images/main.png',image,0]]){
  const data=mode?z.deflateRawSync(raw):raw
  const local=Buffer.alloc(30),central=Buffer.alloc(46)
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(mode,8);local.writeUInt32LE(z.crc32(raw),14);local.writeUInt32LE(data.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(path.length,26)
  central.writeUInt32LE(0x02014b50);local.copy(central,6,4);central.writeUInt32LE(offset,42)
  files.push(local,Buffer.from(path),data);entries.push(central,Buffer.from(path));offset+=30+path.length+data.length
 }
 let end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(2,8);end.writeUInt16LE(2,10);end.writeUInt32LE(Buffer.concat(entries).length,12);end.writeUInt32LE(offset,16)
 const zip=Buffer.concat([...files,...entries,end])
 const out=await charx(zip);assert.deepEqual(out.raw,specimen);assert.equal(Buffer.compare(out.image,image),0)
 await assert.rejects(charx(zip.subarray(0,-22)))
})
test('Flex is opt-in, scoped to presets, and never leaks to other providers',()=>{
 let p={provider:'OpenRouter',model:'x',temp:.8,flex:true,max:300,top:.9,repeat:1.1,think:'low'}
 let req=requestBody(p,[],'x')
 assert.equal(req.service_tier,'flex');assert.equal(req.top_p,.9);assert.equal(req.max_tokens,300)
 assert.equal(req.reasoning.effort,'low')
 assert.equal(requestBody(p,[],'y',true).service_tier,undefined)
 p.presets=[{model:'y',flex:true}]
 assert.equal(requestBody(p,[],'y',true).service_tier,'flex')
 assert.equal(requestBody({...p,flex:false},[],'x').service_tier,undefined)
 assert.equal(requestBody({...p,provider:'Gemini'},[],'x').service_tier,undefined)
})
test('OpenRouter streaming wire format, usage and errors',async t=>{
 let server=http.createServer(async(req,res)=>{
  let text='';for await(let c of req)text+=c
  if(req.headers.authorization!=='Bearer test-only'||JSON.parse(text).service_tier!=='flex'){res.writeHead(401);return res.end()}
  res.write(': heartbeat\n\ndata: {"choices":[{"delta":{"content":"hello"}}]}\r\n')
  res.end('data: {"service_tier":"flex","usage":{"cost":0.02,"total_tokens":11}}\n\ndata: [DONE]')
 }).listen(0,'127.0.0.1')
 await once(server,'listening');t.after(()=>server.close())
 let out='',url='http://127.0.0.1:'+server.address().port
 const meta=await completion(url,'test-only',{service_tier:'flex'},delta=>out+=delta)
 assert.equal(out,'hello');assert.deepEqual(meta,{tier:'flex',tokens:11,cost:.02})
 await assert.rejects(completion(url,'',{},()=>{}),/401/)
})
test('browser preset form saves separate settings and has no frame ID collisions',()=>{
 const vm=require('node:vm'),fs=require('node:fs')
 const ctx=vm.createContext({s:{settings:{}},defaultSettings:{},fields:{}})
 vm.runInContext("const $=id=>fields[id];"+fs.readFileSync('public/explorer.js','utf8'),ctx)
 for(const model of ['alpha','beta']){
  for(const [k,v] of Object.entries({model,topK:'',topP:'0.94',max:'400',temp:'',repeat:'',limit:'8000',think:'Default',aux:'',ban:'',instructions:'Write'}))ctx.fields[k]={value:v}
  ctx.fields.flex={checked:model==='alpha'};ctx.fields.track={checked:false}
  vm.runInContext('setPreset()',ctx)
 }
 assert.deepEqual(Array.from(ctx.s.settings.presets,x=>x.flex),[false,true]);assert.equal(ctx.s.settings.top,.94)
 const frame=fs.readFileSync('public/index.html','utf8')
 for(let id of Object.keys(ctx.fields))assert(!frame.includes('id="'+id+'"'))
})
test('unsupported knobs are omitted from OpenRouter requests',()=>{
 const settings={provider:'OpenRouter',model:'deepseek/deepseek-v4-pro',think:'high',top:.8,k:50,temp:1,repeat:1.1,supported:['top_p','temperature','reasoning','top_k']}
 const req=requestBody(settings,[],settings.model)
 for(const key of ['top_p','top_k','temperature','repetition_penalty'])assert.equal(req[key],undefined)
 assert.equal(requestBody({...settings,think:'none'},[],settings.model).top_p,.8)
 const other=requestBody({...settings,model:'test',supported:['top_k']},[],'test')
 assert.equal(other.top_k,50);assert.equal(other.reasoning,undefined)
})
test('device key survives a structured clone, rejects wrong passphrase and tampering',async()=>{
 const vm=require('node:vm'),fs=require('node:fs')
 const ctx=vm.createContext({crypto:globalThis.crypto,TextEncoder,TextDecoder})
 const vault=vm.runInContext(fs.readFileSync('public/explorer.js','utf8')+'\nvault',ctx)
 let sealed=structuredClone(await vault('example passphrase','dummy-key'))
 assert.equal(await vault('example passphrase',null,sealed),'dummy-key')
 await assert.rejects(vault('another passphrase',null,sealed))
 new Uint8Array(sealed.data)[0]^=1
 await assert.rejects(vault('example passphrase',null,sealed))
})
