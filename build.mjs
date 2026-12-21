import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const read=name=>readFileSync('public/'+name,'utf8')
let html=read('index.html').replace('<html lang','<html data-preview lang').replace(/<link rel="manifest".*?<\/head>/,()=>'<style>'+read('style.css')+'</style></head>')
for(const name of ['core.js','router.js','cards.js','explorer.js','app.js'])html=html.replace('<script src="'+name+'"></script>',()=>'<script>'+read(name)+'</script>')
html=html.replace('<head>',`<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src https://openrouter.ai; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`)
mkdirSync('docs' ,{recursive:true})
writeFileSync('docs/index.html',html)
