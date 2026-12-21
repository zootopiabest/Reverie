// Read metadata and the primary portrait only. No archive entries touch the filesystem.
const decode=b=>new TextDecoder().decode(b)
function unpackJSON(v){
 let text=v.trim()
 if(text.startsWith('{'))return JSON.parse(text)
 return JSON.parse(decode(Uint8Array.from(atob(text),c=>c.charCodeAt(0))))
}
async function inflateLimited(bytes,format,limit){
 let reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader()
 let pieces=[],size=0
 for(;;){
  let {value,done}=await reader.read()
  if(done)break
  if((size+=value.length)>limit){await reader.cancel();throw Error('Expanded card data is too large')}
  pieces.push(value)
 }
 return new Uint8Array(await new Blob(pieces).arrayBuffer())
}
async function pngCard(b){
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength)
 if(dv.getUint32(0)!==0x89504e47||dv.getUint32(4)!==0x0d0a1a0a)throw Error('Invalid PNG')
 let fallback
 for(let i=8;i+12<=b.length;){
  let len=dv.getUint32(i),type=decode(b.subarray(i+4,i+8))
  if(i+12+len>b.length)throw Error('Truncated PNG')
  let data=b.subarray(i+8,i+8+len);i+=12+len
  if(!['tEXt','iTXt','zTXt'].includes(type))continue
  let cut=data.indexOf(0);if(cut<1||cut>8)continue
  let tag=decode(data.subarray(0,cut)).toLowerCase()
  if(tag!=='ccv3'&&tag!=='chara')continue
  if(len>12000000)throw Error('PNG metadata exceeds 12 MB')
  let pos=cut+1,compressed=type==='zTXt'
  if(type==='iTXt'){
   compressed=!!data[pos];pos+=2
   for(let j=0;j<2;j++){pos=data.indexOf(0,pos)+1;if(!pos)throw Error('Invalid iTXt')}
  }else if(compressed)pos++
  let raw=data.subarray(pos)
  if(compressed)raw=await inflateLimited(raw,'deflate',12000000)
  if(tag==='ccv3')return unpackJSON(decode(raw))
  fallback=raw
 }
 if(fallback)return unpackJSON(decode(fallback))
 throw Error('No ccv3 or chara metadata. Use the original exported PNG.')
}
async function charx(b){
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength),u=i=>dv.getUint32(i,true),h=i=>dv.getUint16(i,true)
 let end=b.length-22
 while(end>=0&&end>=b.length-65557&&u(end)!==0x06054b50)end--
 if(end<0||end<b.length-65557||h(end+10)>4096||h(end+4)!==0)throw Error('Expected a single CHARX ZIP with up to 4096 entries')
 const shift=end-u(end+12)-u(end+16),files=new Map()
 let offset=u(end+16)+shift
 for(let n=0;n<h(end+10);n++){
  if(u(offset)!==0x02014b50)throw Error('Invalid CHARX directory')
  let i=offset
  offset+=46+h(i+28)+h(i+30)+h(i+32)
  let name=decode(b.subarray(i+46,i+46+h(i+28))).replace(/^\.\//,'')
  if(name.includes('..')||files.has(name))continue
  files.set(name,async limit=>{
   let local=u(i+42)+shift,len=u(i+20),size=u(i+24),mode=h(i+10)
   if((h(i+8)&1)||size>limit||u(local)!==0x04034b50||![0,8].includes(mode))throw Error('Encrypted, oversized or unsupported entry')
   let start=local+30+h(local+26)+h(local+28)
   if(start+len>b.length||(!mode&&len!==size))throw Error('Corrupt entry')
   let data=b.subarray(start,start+len)
   if(mode===8)data=await inflateLimited(data,'deflate-raw',limit)
   if(data.length!==size)throw Error('Incomplete entry')
   return data
  })
 }
 if(!files.has('card.json'))throw Error('CHARX needs card.json')
 let raw=JSON.parse(decode(await files.get('card.json')(8000000)))
 const assets=raw.data?.assets||[]
 let icon=assets.find(x=>x.type==='icon'&&x.name==='main')||assets.find(x=>x.type==='icon')
 const path=String(icon?.uri||'').replace(/^embedd?ed:\/+/, '')
 let pick=files.has(path)?path:[...files.keys()].find(x=>/(^|\/)icon[s]?\/.*\.(png|jpe?g|webp|gif|avif)$/i.test(x))
 return {raw,image:pick?await files.get(pick)(16000000):null}
}
async function thumbnail(bytes){
 let bitmap=await createImageBitmap(new Blob([bytes]),{resizeWidth:360,resizeQuality:'high'})
 try{
  let canvas=document.createElement('canvas')
  canvas.width=360;canvas.height=Math.min(900,bitmap.height)
  canvas.getContext('2d').drawImage(bitmap,0,0,360,canvas.height)
  return canvas.toDataURL('image/webp',.89)
 }finally{bitmap.close()}
}
async function importFile(file){
 if(file.size>80e6)throw Error('File over 80 MB')
 let b=new Uint8Array(await file.arrayBuffer()),raw,image
 if(b[0]===137){raw=await pngCard(b);image=b}
 else if(b[0]===80||b[0]===255||/\.charx$/i.test(file.name)){({raw,image}=await charx(b))}
 else raw=JSON.parse(decode(b))
 let cards=parseCards(raw)
 if(!cards.length)throw Error('No supported character data')
 if(image)cards[0].image=await thumbnail(image).catch(()=>'')
 return cards
}
if(typeof module!=='undefined')module.exports={pngCard,charx}
