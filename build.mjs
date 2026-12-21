import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const read=name=>readFileSync('public/'+name,'utf8')
let html=read('index.html').replace('<html lang','<html data-preview lang').replace(/<link rel="manifest".*?<\/head>/,()=>'<style>'+read('style.css')+'</style></head>')
for(const name of ['core.js','app.js'])html=html.replace('<script src="'+name+'"></script>',()=>'<script>'+read(name)+'</script>')
mkdirSync('docs',{recursive:true})
writeFileSync('docs/index.html',html)
