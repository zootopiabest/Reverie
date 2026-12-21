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
 if(local){store.setItem('reverie-v1',JSON.stringify(s));return}
 s.rev=await api(generate?'generate':'save',s)
}
function modal(title,html){
 dlg.innerHTML='<h2>'+title+'<button class="plain" data-act="close" aria-label="Close">'+icon('close')+'</button></h2>'+html
 if(!dlg.open)dlg.showModal()
 dlg.scrollTop=0
}
function portrait(a,user=false,mini=false){
 return '<span class="portrait initial '+(mini?'mini':'')+'">'+esc((user?a.persona:a.name)[0])+'</span>'
}
const color=t=>esc(t).replace(/(?:&quot;[^\n]*?&quot;|“[^\n]*?”)/g,'<span class="speech">$&</span>')
function render(bottom=true){
 let a=active(),p=s.settings
 $('top').innerHTML='<button aria-label="Chats" data-act="chats">'+icon('menu')+'</button>'+btn('board',portrait(a,false,true)+'<span>'+esc(a.name)+'<small>'+esc(a.title)+'</small></span>','identity')+'<button aria-label="Living profile" data-act="board">'+icon('board')+(a.pending.length||'')+'</button><button aria-label="Settings" data-act="settings">'+icon('settings')+'</button>'
 let y=log.scrollTop
 log.innerHTML='<div class="divider">'+esc(a.messages.length+' messages · '+(store instanceof Storage?'':'Temporary · ')+p.provider+(local?' preview':''))+'</div>'+a.messages.map((m,i)=>{
 let user=m.role==='user',bad=!user&&p.ban.split('\n').filter(x=>x.trim()&&m.text.toLowerCase().includes(x.trim().toLowerCase()))
 return '<article class="'+m.role+'" id="m'+i+'">'+portrait(a,user)+'<div class="by"><b>'+esc(user?a.persona:a.name.split(' ')[0])+'</b><small>#'+(i+1)+'</small><button aria-label="Message '+(i+1)+' actions" data-act="message:'+i+'">'+icon('more')+'</button></div><small class="meta">'+esc(m.model||(user?'You':i?'Sample':'Greeting'))+'</small><div class="prose">'+color(m.text)+'</div>'+(bad.length?'<small class="warning">Style flag · '+esc(bad.join(', '))+'</small>':'')+'</article>'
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
 if(local)s=JSON.parse(store.getItem('reverie-v1'))||seed()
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
 modal('Generation','<label>Connection'+select('provider',local?['Demo']:['Demo','Gemini','OpenRouter','Custom'],p.provider)+'</label><div class="box"><b>Demo mode</b><p>Scripted replies only. Try sending <em>Hanna moved to Boulder.</em> , <em>Hanna now works at Acme.</em> or <em>One day later.</em> Then open her profile.</p>'+ (local?'Live models require the server edition.':'Live providers use server keys. Use the exact provider model ID.')+'</div>'+
 inp('Narrative model','model',p.model)+inp('Profile model · blank uses narrative model','aux',p.aux)+'<label><input type="checkbox" id="track" '+(p.track?'checked':'')+'> Update profiles after replies</label><small>Live mode uses one extra model request per reply when enabled.</small>'+inp('Temperature · 0–2','temp',p.temp,'number')+inp('Input budget · estimated tokens','limit',p.limit,'number')+area('Writing instructions','instructions',p.instructions,6)+area('Avoid and flag · one phrase per line','ban',p.ban)+btn('saveSettings','Save settings','wide primary'))
}
function chats(){
 modal('Reverie',btn('import','Import character JSON','wide primary')+btn('new','Start a story')+'<h3>Conversations</h3>'+s.chats.map((a,i)=>btn('switch:'+i,portrait(a,false,true)+'<span>'+esc(a.name)+'<small>'+esc(a.title)+' · '+a.messages.length+' messages</small></span>','wide '+(a===active()?'active':''))).join('')+btn('export','Export workspace JSON'))
}
function toolsPanel(){
 let a=active()
 modal('Story tools',btn('board','Living profile · '+a.events.length+' changes')+btn('inspect','Inspect next prompt')+btn('settings','Generation settings')+(a.messages.at(-1)?.role==='user'?btn('retry','Retry last generation'):'')+inp('Story name','title',a.title)+inp('Your persona','persona',a.persona)+area('Persona description','bio',a.bio)+area('Pinned story summary','summary',a.summary,5)+btn('saveStory','Save story','wide primary'))
}
async function action(cmd){
 let [op,num]=cmd.split(':'),i=Number(num),a=active(),p=s.settings,v=k=>$(k).value.trim()
 if(op==='close')return dlg.close()
 if(busy)return toast('Finishing the current reply…')
 switch(op){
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
 if(!v('temp')||+v('temp')<0||+v('temp')>2||!(+v('limit')>=256)||(!v('model')&&v('provider')!=='Demo'))throw Error('Check model, temperature and budget.')
 for(let k of ['provider','model','aux','instructions','ban'])p[k]=v(k)
 p.limit=+v('limit');p.temp=+v('temp');p.track=$('track').checked;break
 case 'inspect':{
 let b=copy(a);if(draft.value.trim())b.messages.push({role:'user',text:draft.value.trim()})
 let m=prompt(b,p)
 return modal('Next prompt','<small>Includes unsent draft. '+(m.length-1)+' recent messages · ~'+Math.ceil(m.reduce((sum,x)=>sum+x.content.length,0)/3)+' tokens by character estimate</small>'+m.map(x=>'<h3>'+x.role+'</h3><pre>'+esc(x.content)+'</pre>').join(''))}
 case 'switch':s.active=s.chats[i].id;break
 case 'new':return modal('Choose a character',s.cards.map((c,j)=>btn('choose:'+j,portrait(c,false,true)+esc(c.name))).join(''))
 case 'choose':{
 let c=s.cards[i]
 return modal(esc(c.name),inp('Your name','who',a.persona)+'<h3>Choose greeting</h3>'+(c.greetings.length?c.greetings:['Start without greeting']).map((g,j)=>btn('start:'+i+':'+j,esc(g))).join(''))}
 case 'start':{let b=chat(s.cards[i],Number(cmd.split(':')[2]),v('who')||'Dustin');s.chats.unshift(b);s.active=b.id;break}
 case 'import':
 modal('Import characters','<p>Choose a JSON card, array or characters export. Original records are preserved. Check the mapped fields before importing.</p><input type="file" id="json" accept=".json,application/json"><div id="preview"></div>')
 $('json').onchange=async e=>{
 try{
 imported=parseCards(JSON.parse(await e.target.files[0].text()))
 $('preview').innerHTML=imported.length?btn('commit','Import '+imported.length+' cards','wide primary')+imported.map(c=>'<details><summary>'+esc(c.name)+' · '+c.greetings.length+' greetings</summary><pre>'+esc(JSON.stringify(c.fields,null,2))+'</pre></details>').join(''):'No compatible cards found. No changes made.'
 }catch{$('preview').textContent='Could not read this export.'}}
 return
 case 'commit':s.cards.push(...imported);imported=[];await save();return action('new')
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
sync().catch(e=>toast(e.message))
