// 將 index.html + styles.css + *.js 整合成單一檔案 standalone.html
const fs=require('fs'),path=require('path'),dir=__dirname;
let h=fs.readFileSync(path.join(dir,'index.html'),'utf8');
h=h.replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+fs.readFileSync(path.join(dir,'styles.css'),'utf8')+'</style>');
h=h.replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>'<script>\n'+fs.readFileSync(path.join(dir,f),'utf8').replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync(path.join(dir,'standalone.html'),h);console.log('standalone.html',h.length,'bytes');
