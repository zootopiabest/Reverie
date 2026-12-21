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
