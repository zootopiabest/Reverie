const memory=new Map()
const store=(()=>{try{localStorage.getItem('check');return localStorage}catch{return {getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)}}})()
const $=id=>document.getElementById(id),dlg=$('panel'),draft=$('draft'),log=$('log')
const paths={menu:'M3 6h18M3 12h18M3 18h18',board:'M5 4h14v17H5z M9 3h6v3H9z M9 11h6M9 15h4',settings:'M3 6h5m4 0h9M3 18h10m4 0h4M3 12h12m4 0h2 M8 4h4v4H8z M15 10h4v4h-4z M13 16h4v4h-4z',send:'M3 4l18 8-18 8 3-8z M6 12h15',more:'M5 12h.1m6.9 0h.1m6.9 0h.1',close:'M6 6l12 12M6 18L18 6',plus:'M12 4v16M4 12h16',back:'M10 5l-7 7 7 7M4 12h17'}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='more'?3.5:1.7)+'" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg>'
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(action,text,cls='wide')=>'<button class="'+cls+'" data-act="'+action+'">'+text+'</button>'
const inp=(label,id,v='',type='text')=>'<label>'+label+'<input type="'+type+'" id="'+id+'" value="'+esc(v)+'"></label>'
const area=(label,id,v='',rows=3)=>'<label>'+label+'<textarea id="'+id+'" rows="'+rows+'">'+esc(v)+'</textarea></label>'
const select=(id,options,val)=>'<select id="'+id+'">'+options.map(x=>'<option '+(val===x?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select>'
const local=location.protocol==='file:'||document.documentElement.hasAttribute('data-preview')
let s,busy=false,timer,imported=[],saving=false,editIndex=-1
const active=()=>current(s)
function toast(msg){clearTimeout(timer);$('toast').textContent=msg;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,4000)}
async function api(path,data){
 let r=await fetch('/'+path,{method:data?'POST':'GET',headers:{'x-reverie':'1'},body:data?JSON.stringify(data):undefined})
 let x=await r.json();if(!r.ok)throw Error(x);return x
}
async function save(generate=false){
 if(local){await dbRequest(s);return}
 s.rev=await api(generate?'generate':'save',s)
}
function modal(title,html){
 dlg.innerHTML='<h2>'+title+'<button class="plain" data-act="close" aria-label="Close">'+icon('close')+'</button></h2>'+html
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
function portrait(a,user=false,mini=false){
 const src=!user&&(a.image||s.cards.find(c=>c.id===a.card)?.image)
 if(src&&/^data:image\/(webp|png|jpeg);base64,/.test(src))return '<img loading="lazy" class="portrait '+(mini?'mini':'')+'" alt="" src="'+esc(src)+'">'
 return '<span class="portrait initial '+(mini?'mini':'')+'">'+esc((user?a.persona:a.name)[0])+'</span>'
}
const color=t=>esc(t).replace(/(?:&quot;[^\n]*?&quot;|“[^\n]*?”)/g,'<span class="speech">$&</span>')
function render(bottom=true){
 let a=active(),p=s.settings
 $('top').innerHTML='<button aria-label="Chats" data-act="chats">'+icon('menu')+'</button>'+btn('board',portrait(a,false,true)+'<span>'+esc(a.name)+'<small>'+esc(a.title)+'</small></span>','identity')+'<button aria-label="Living profile" data-act="board">'+icon('board')+(a.pending.length||'')+'</button><button aria-label="Settings" data-act="settings">'+icon('settings')+'</button>'
 let y=log.scrollTop
 $('composer').parentElement.querySelector('.quick')?.remove()
 $('composer').insertAdjacentHTML('beforebegin','<div class="quick">'+btn('new','Characters','plain')+btn('models',esc(p.provider==='OpenRouter'?labelModel(p):p.provider+' · Models'),'plain')+'</div>')
 log.innerHTML='<div class="divider">'+esc(a.messages.length+' messages · '+p.provider)+'</div>'+a.messages.map((m,i)=>{
 let user=m.role==='user',bad=!user&&p.ban.split('\n').filter(x=>x.trim()&&m.text.toLowerCase().includes(x.trim().toLowerCase()))
 return '<article class="'+m.role+'" id="m'+i+'">'+portrait(a,user)+'<div class="by"><b>'+esc(user?a.persona:a.name.split(' ')[0])+'</b><small>#'+(i+1)+'</small><button aria-label="Message '+(i+1)+' actions" data-act="message:'+i+'">'+icon('more')+'</button></div><small class="meta">'+messageMeta(m,i)+'</small><div class="prose">'+color(m.text)+'</div>'+(bad.length?'<small class="warning">Style flag · '+esc(bad.join(', '))+'</small>':'')+'</article>'
 }).join('')+'<div id="live" class="prose"></div>'
 draft.value=store.getItem('draft-'+a.id)??a.draft
 resize();log.scrollTop=bottom?log.scrollHeight:y
 $('status').hidden=!s.warning;$('status').textContent=s.warning||''
 $('send').disabled=busy;draft.disabled=busy
}
function resize(){draft.style.height='auto';draft.style.height=draft.scrollHeight+'px'}
draft.oninput=()=>{resize();store.setItem('draft-'+active().id,draft.value)}
$('send').innerHTML=icon('send');$('send').dataset.act='send'
$('more').innerHTML=icon('plus');$('more').dataset.act='tools'
async function sync(){
 if(local){
  sealedKey=await dbRequest(undefined,'openrouter-v1')
  s=await dbRequest()||JSON.parse(store.getItem('reverie-v1'))||seed()
  if(!s.pagesVersion){
   s.settings={...s.settings,provider:'OpenRouter',model:'',track:false}
   s.pagesVersion=2
   await dbRequest(s)
  }
 }
 else{
 const x=await api('state');s=x.state
 if(x.job){busy=true;render();return poll()}
 }
 busy=false;render()
}
function showLive(text,stage){
 const follow=log.scrollHeight-log.scrollTop-log.clientHeight<100
 $('live').innerHTML=color(text);$('status').hidden=false;$('status').textContent=stage+'…'
 if(follow)log.scrollTop=log.scrollHeight
}
async function poll(){
 while(true){
  let j=await api('progress')
  if(!j)return sync()
  showLive(j.stage==='Writing'?j.text:'',j.stage)
  await new Promise(r=>setTimeout(r,260))
 }
}
async function generate(){
 let a=active();busy=true;dlg.close();s.warning='';render()
 await save(true);store.removeItem('draft-'+a.id)
 if(!local)return poll()
 if(s.settings.provider==='OpenRouter')return liveChat(a,s.settings)
 let d=demo(a),out=''
 for(let w of d.text.split(' ')){out+=w+' ';showLive(out,'Sample reply');await new Promise(r=>setTimeout(r,45))}
 a.messages.push({role:'assistant',text:d.text,model:'Demo'})
 if(s.settings.track)extract(a,d.items)
 await save();busy=false;render()
}
function board(){
 let a=active(),d=days(a.fields),t=a.fields['Story time']
 modal('Living profile','<div class="clock"><small>'+esc(a.name)+'</small><strong>'+esc(t?t.replace('T',' · '):'Set story time')+'</strong><small>'+(d==null?'First meeting or time unknown':d<0?'Before first meeting':d+' calendar days known')+'</small></div>'+
 '<div class="row">'+btn('history','History · '+a.events.length,'')+btn('review','Review · '+a.pending.length,'')+btn('original','Original','')+'</div><small>Edits apply to this story. Lock blocks automatic changes. Review asks you first.</small>'+
 ['Story time','First met',...Object.keys(a.fields).filter(k=>!['Story time','First met'].includes(k))].map(k=>{
 let i=Object.keys(a.fields).indexOf(k),v=a.fields[k]
 return '<div class="field"><div class="row"><b>'+esc(k)+'</b>'+select('p'+i,['Auto','Review','Lock'],a.policy[k])+'</div>'+(['Story time','First met'].includes(k)?'<input type="'+(k==='Story time'?'datetime-local':'date')+'" value="'+esc(v)+'" id="v'+i+'">':'<textarea rows="'+Math.min(8,1+Math.floor(v.length/37))+'" id="v'+i+'" placeholder="Unknown">'+esc(v)+'</textarea>')+'</div>'
 }).join('')+inp('Add a field','newKey')+btn('saveBoard','Save profile','wide primary'))
}
function profileHistory(review=false){
 let a=active(),list=review?a.pending:a.events
 modal(review?'Review changes':'Profile history',btn('board',icon('back')+' Profile','plain')+list.map((e,i)=>'<div class="box"><b>'+esc(e.key)+'</b><p>'+esc(review?a.fields[e.key]:e.before||'Unknown')+' → '+esc(e.value||'Unknown')+'</p><small>'+esc(e.reason||e.quote)+'</small><div class="row">'+(e.source?btn('source:'+(e.source-1),'#'+e.source,''):'')+(review?btn('approve:'+i,'Apply','')+btn('reject:'+i,'Dismiss',''):btn('undo:'+i,'Restore prior',''))+'</div></div>').reverse().join('')+(!list.length?'<p>No changes here yet.</p>':''))
}
function settings(){
 let p=s.settings
 modal('Settings',btn('models','OpenRouter · Explore models','wide primary')+
 (local?btn('connect',sessionKey?'Manage session key':'Connect OpenRouter'):'')+
 (p.provider==='OpenRouter'&&p.model?btn('activeModel','Edit '+esc(p.model)):'')+
 btn('new','Character explorer')+btn('tools','Story & persona')+
 (!local?btn('other','Other server connections'):''))
}
function other(){
 let p=s.settings
 modal('Server connections','<label>Provider'+select('provider',['Gemini','Custom','Demo'],p.provider)+'</label>'+
 inp('Model ID','model','')+inp('Profile model','aux','')+checkBox('track','Update profiles',false)+
 inp('Temperature','temp',.9,'number')+inp('Input budget','limit',p.limit,'number')+
 area('Writing instructions','instructions',p.instructions)+area('Avoid and flag','ban',p.ban)+btn('saveSettings','Use connection','wide primary'))
}
function chats(){
 modal('Reverie',btn('new','Characters · '+s.cards.length,'wide primary')+btn('import','Import cards')+btn('models','AI models')+'<h3>Conversations</h3>'+s.chats.map((a,i)=>btn('switch:'+i,portrait(a,false,true)+'<span>'+esc(a.name)+'<small>'+esc(a.title)+' · '+a.messages.length+' messages</small></span>','wide '+(a===active()?'active':''))).join('')+btn('export','Export workspace JSON'))
}
function toolsPanel(){
 let a=active()
 modal('Story tools',btn('board','Living profile · '+a.events.length+' changes')+btn('inspect','Inspect next prompt')+btn('settings','Generation settings')+(a.messages.at(-1)?.role==='user'?btn('retry','Retry last generation'):'')+inp('Story name','title',a.title)+inp('Your persona','persona',a.persona)+area('Persona description','bio',a.bio)+area('Pinned story summary','summary',a.summary,5)+btn('saveStory','Save story','wide primary'))
}
async function action(cmd){
 let [op,num]=cmd.split(':'),i=Number(num),a=active(),p=s.settings,v=k=>$(k).value.trim()
 if(op==='close')return dlg.close()
 if(busy)return toast('Finishing the current reply…')
 if(['send','retry','regen'].includes(op)&&p.provider==='OpenRouter'){
  if(!p.model)return models()
  if(local&&!sessionKey)return connect()
 }
 switch(op){
 case 'other':return other()
 case 'models':return models()
 case 'connect':return connect()
 case 'removeKey':return modal('Remove saved key?', '<p>This removes the encrypted copy on this device and disconnects this tab. Your key remains active at OpenRouter.</p>'+btn('erase','Remove from device')+btn('connect','Cancel'))
 case 'erase':await dbRequest(null,'openrouter-v1');sealedKey=null;sessionKey='';return connect()
 case 'unlock':{
  const pass=v('unlockPass')
  try{sessionKey=await vault(pass,null,sealedKey)}catch{throw Error('Could not unlock. Check your passphrase.')}
  if(p.model){dlg.close();return toast('Key unlocked')}
  return models()}
 case 'connectKey':{
  if(!v('secret')||/\s/.test(v('secret')))throw Error('Enter your OpenRouter API key.')
  const key=v('secret'),pass=$('keepPass')?v('keepPass'):''
  if(pass){
   if(pass.length<12)throw Error('Use a passphrase of at least 12 characters.')
   if(pass===key)throw Error('Use a different passphrase from the key.')
   const record=await vault(pass,key)
   await dbRequest(record,'openrouter-v1');sealedKey=record
  }
  sessionKey=key;dlg.querySelectorAll('input[type=password]').forEach(el=>el.value='')
  if(p.model){dlg.close();return toast('Key loaded for this tab')}
  return models()}
 case 'forgetKey':sessionKey='';return models()
 case 'tab':modelTab=['Browse','My models','★ Saved'][i];return drawModels()
 case 'refresh':return void loadCatalog()
 case 'custom':return preset()
 case 'activeModel':if(!catalog.length)await loadCatalog();return preset(catalog.find(x=>x.id===p.model)||{id:p.model})
 case 'model':return preset(modelList[i])
 case 'star':{
  let id=modelList[i].id
  let prefs=p.presets??=[],item=prefs.find(x=>x.model===id)
  if(!item){item={...defaultSettings,temp:null,supported:modelList[i].supported_parameters,provider:'OpenRouter',model:id,track:false};prefs.push(item)}
  item.star=!item.star;await save();return drawModels()}
 case 'use':setPreset();await save();render(false)
 if(local&&!sessionKey)return connect()
 dlg.close();return toast('Model ready')

 case 'board':return board()
 case 'history':return profileHistory()
 case 'review':return profileHistory(true)
 case 'settings':return settings()
 case 'tools':return toolsPanel()
 case 'chats':return chats()
 case 'original':return modal('Original card',btn('board','Back to profile')+'<pre>'+esc(JSON.stringify(s.cards.find(c=>c.id===a.card).raw,null,2))+'</pre>')
 case 'source':dlg.close();return $('m'+i)?.scrollIntoView({block:'center'})
 case 'approve':case 'reject':{
 let e=a.pending.splice(i,1)[0]
 if(op==='approve'&&a.policy[e.key]!=='Lock')change(a,e.key,e.value,e.quote,e.source)
 await save();render(false);return profileHistory(true)}
 case 'undo':{let e=a.events[i];change(a,e.key,e.before,'Restored from history');await save();render(false);return profileHistory()}
 case 'saveBoard':{
 let keys=Object.keys(a.fields),k=v('newKey')
 if(k&&([...keys,'__proto__','constructor','prototype'].includes(k)||k.length>80))throw Error('Choose a new, shorter field name.')
 for(let [j,key] of keys.entries())if(!validDate(key,v('v'+j)))throw Error('Invalid date or time.')
 keys.forEach((key,j)=>{change(a,key,v('v'+j));a.policy[key]=v('p'+j);if(a.policy[key]==='Lock')a.pending=a.pending.filter(e=>e.key!==key)})
 if(k){a.fields[k]='';a.policy[k]='Review'}
 await save();render(false);if(k){board();dlg.scrollTop=dlg.scrollHeight;return}dlg.close();return toast('Profile saved')}
 case 'saveStory':for(let k of ['persona','bio','title','summary'])a[k]=v(k);break
 case 'saveSettings':
 if(local)return
 if(!v('temp')||+v('temp')<0||+v('temp')>2||!(+v('limit')>=256)||(!v('model')&&v('provider')!=='Demo'))throw Error('Check model, temperature and budget.')
 for(let k of ['provider','model','aux','instructions','ban'])p[k]=v(k)
 p.limit=+v('limit');p.temp=+v('temp');p.track=$('track').checked;break
 case 'inspect':{
 let b=copy(a);if(draft.value.trim())b.messages.push({role:'user',text:draft.value.trim()})
 let m=prompt(b,p)
 return modal('Next prompt','<small>Includes unsent draft. '+(m.length-1)+' recent messages · ~'+Math.ceil(m.reduce((sum,x)=>sum+x.content.length,0)/3)+' tokens by character estimate</small>'+m.map(x=>'<h3>'+x.role+'</h3><pre>'+esc(x.content)+'</pre>').join(''))}
 case 'switch':s.active=s.chats[i].id;break
 case 'new':return gallery()
 case 'choose':{
 let c=s.cards[i]
 return modal(esc(c.name),btn('new',icon('back')+' Characters','plain')+'<details><summary>Character details</summary><pre>'+esc(JSON.stringify(c.fields,null,2))+'</pre></details>'+s.chats.map((story,j)=>story.card===c.id?btn('switch:'+j,'Resume · '+esc(story.title)+' · '+story.messages.length+' messages'):'').join('')+inp('Your name','who',a.persona)+'<h3>Choose greeting</h3>'+(c.greetings.length?c.greetings:['Start without greeting']).map((g,j)=>btn('start:'+i+':'+j,'<span><small>Start story · '+(j+1)+'</small>'+esc(g)+'</span>')).join(''))}
 case 'start':{let b=chat(s.cards[i],Number(cmd.split(':')[2]),v('who')||'Dustin');s.chats.unshift(b);s.active=b.id;break}
 case 'import':return importCards()
 case 'commit':{
  let prev=s.cards.length
  s.cards.push(...imported)
  try{await save()}catch(e){s.cards.length=prev;throw e}
  imported=[];return gallery()}
 case 'export':{
 let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}));link.download='Reverie-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);return}
 case 'message':return modal('Message #'+(i+1),'<small>Changes create a fork and keep the original story.</small>'+btn('branch:'+i,'Branch here')+(a.messages[i].role==='assistant'&&i>0?btn('regen:'+i,'Reroll on new branch'):'')+btn('cut:'+i,'Remove this and later turns')+area('Edit and fork here','edit',a.messages[i].text,7)+btn('edit:'+i,'Save edited branch','wide primary'))
 case 'branch':fork(s,i+1);break
 case 'cut':fork(s,i);break
 case 'edit':if(!v('edit'))return;fork(s,i).messages.push({role:a.messages[i].role,text:v('edit'),model:'Edited'});break
 case 'regen':fork(s,i);return generate()
 case 'retry':return generate()
 case 'send':if(!draft.value.trim())return;a.messages.push({role:'user',text:draft.value.trim()});a.draft='';return generate()
 default:return
 }
 await save();dlg.close();render()
}
document.onclick=async e=>{
 let cmd=e.target.closest('[data-act]')?.dataset.act
 if(cmd==='send'&&controller)return controller.abort()
 if(!cmd||saving)return
 saving=true
 try{await action(cmd)}
 catch(err){
 if(busy||err.message.includes('sync')||err instanceof TypeError){
 dlg.close();$('status').hidden=false;$('status').textContent=err.message+' Reload to reconnect.';busy=true
 }else if(dlg.open){let x=document.createElement('p');x.className='warning';x.textContent=err.message;dlg.append(x);x.scrollIntoView()}
 else toast(err.message)
 }finally{saving=false}
}
dlg.addEventListener('close',()=>{dlg.querySelectorAll('input[type=password]').forEach(el=>el.value='')})
sync().catch(e=>{$('status').hidden=false;$('status').textContent='Could not open workspace. '+e.message})
