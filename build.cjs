// 將 src/shell.html + styles.css + *.js 整合成單一檔案 index.html（GitHub Pages 服務這一份）
const fs=require('fs'),path=require('path'),dir=__dirname;
let h=fs.readFileSync(path.join(dir,'src/shell.html'),'utf8');
h=h.replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+fs.readFileSync(path.join(dir,'styles.css'),'utf8')+'</style>');
h=h.replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>'<script>\n'+fs.readFileSync(path.join(dir,f),'utf8').replace(/<\/script/gi,'<\\/script')+'\n</script>');
fs.writeFileSync(path.join(dir,'index.html'),h);console.log('index.html',h.length,'bytes');
