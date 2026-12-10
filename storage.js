(function(root){
'use strict';
/* 資料夾儲存：把資料庫與原始文件直接存在電腦的資料夾（Chrome / Edge 檔案系統存取功能）
   資料夾結構：
   <系統資料夾>\資料\工程資料庫.json
                    \原始文件\<工程編號>\<檔名>
                    \自動備份\工程資料庫-YYYY-MM-DD.json            */
const DB_FILE='工程資料庫.json',DATA_DIR='資料',KEEP_BACKUPS=30;
const S={supported:typeof root.showDirectoryPicker==='function',state:'none',root:null,data:null,name:'',lastModified:0,error:''};
/* state：none 尚未連結｜prompt 需按一下允許｜missing 找不到資料夾（可能已搬移）｜ready 已連結｜conflict 檔案被其他視窗或電腦修改｜unsupported */

/* ---------- 記住資料夾（IndexedDB） ---------- */
function idb(){return new Promise((ok,bad)=>{const r=indexedDB.open('campus-works-folder',1);r.onupgradeneeded=()=>r.result.createObjectStore('h');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});}
async function remember(h){const db=await idb();await new Promise((ok,bad)=>{const t=db.transaction('h','readwrite');t.objectStore('h').put(h,'root');t.oncomplete=ok;t.onerror=()=>bad(t.error);});}
async function recall(){try{const db=await idb();return await new Promise(ok=>{const r=db.transaction('h').objectStore('h').get('root');r.onsuccess=()=>ok(r.result||null);r.onerror=()=>ok(null);});}catch(e){return null;}}
async function forget(){try{const db=await idb();db.transaction('h','readwrite').objectStore('h').delete('root');}catch(e){}}

const MEM=root.__folderMemory||{remember,recall,forget}; // 測試時可替換
/* ---------- 基本檔案操作 ---------- */
async function dataDir(h){return h.name===DATA_DIR?h:h.getDirectoryHandle(DATA_DIR,{create:true});}
async function readJSON(dir){try{const fh=await dir.getFileHandle(DB_FILE);const f=await fh.getFile();return {text:await f.text(),lastModified:f.lastModified};}catch(e){if(e.name==='NotFoundError')return null;throw e;}}
async function writeText(dir,name,text){const fh=await dir.getFileHandle(name,{create:true});const w=await fh.createWritable();await w.write(text);await w.close();return (await fh.getFile()).lastModified;}
async function exists(dir,name){try{await dir.getFileHandle(name);return true;}catch(e){return false;}}
const safe=s=>String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/\s+/g,' ').trim().slice(0,90)||'檔案';
const ymd=()=>new Date().toLocaleDateString('en-CA');

/* ---------- 連結 ---------- */
async function attach(h){
  S.root=h;S.data=await dataDir(h);S.name=h.name===DATA_DIR?'資料':h.name;
  // 確認資料夾還在（搬移後舊位置會失效）
  await S.data.getDirectoryHandle('原始文件',{create:true});
  const cur=await readJSON(S.data);S.lastModified=cur?.lastModified||0;S.state='ready';S.error='';
  return cur;
}
async function init(){ // 開啟時自動恢復上次連結的資料夾
  if(!S.supported){S.state='unsupported';return null;}
  let h;try{h=await MEM.recall();}catch(e){S.state='missing';S.name=S.name||'上次的資料夾';return null;}if(!h){S.state='none';return null;}
  S.root=h;S.name=h.name;
  let perm='prompt';try{perm=await h.queryPermission({mode:'readwrite'});}catch(e){}
  if(perm!=='granted'){S.state='prompt';return null;}
  try{return await attach(h);}catch(e){S.state='missing';S.error=e.message;return null;}
}
async function reconnect(){ // 需由按鈕觸發
  const h=S.root||await MEM.recall();if(!h)return pick();
  const p=await h.requestPermission({mode:'readwrite'});if(p!=='granted')throw Error('未允許存取資料夾');
  try{return await attach(h);}catch(e){S.state='missing';throw Error('找不到上次的資料夾（可能已搬移或改名），請重新選擇');}
}
async function pick(){ // 選擇資料夾（需由按鈕觸發）
  if(!S.supported)throw Error('此瀏覽器不支援資料夾儲存，請改用 Chrome 或 Edge');
  const h=await root.showDirectoryPicker({id:'campus-works',mode:'readwrite',startIn:'desktop'});
  const cur=await attach(h);await MEM.remember(h);return cur;
}
async function useHandle(h){const cur=await attach(h);try{await MEM.remember(h);}catch(e){}return cur;} // 測試或外部提供的資料夾
async function disconnect(){await MEM.forget();Object.assign(S,{state:'none',root:null,data:null,name:'',lastModified:0});}

/* ---------- 寫入（依序排隊，避免同時寫入） ---------- */
let queue=Promise.resolve();
function write(obj){
  const text=JSON.stringify(obj,null,1);
  queue=queue.then(async()=>{
    if(S.state!=='ready')throw Error('資料夾尚未連結');
    const cur=await readJSON(S.data);
    if(cur&&S.lastModified&&cur.lastModified!==S.lastModified){S.state='conflict';throw Error('資料庫檔案已被其他視窗或其他電腦修改，為避免覆蓋已停止寫入。請重新整理頁面載入最新資料。');}
    S.lastModified=await writeText(S.data,DB_FILE,text);
    await dailyBackup(text);
  });
  const p=queue;queue=queue.catch(()=>{});return p;
}
async function dailyBackup(text){
  try{const dir=await S.data.getDirectoryHandle('自動備份',{create:true});const name=`工程資料庫-${ymd()}.json`;if(await exists(dir,name))return;await writeText(dir,name,text);
    const names=[];for await(const [n,h] of dir.entries())if(h.kind==='file'&&/^工程資料庫-\d{4}-\d{2}-\d{2}\.json$/.test(n))names.push(n);
    names.sort();for(const n of names.slice(0,Math.max(0,names.length-KEEP_BACKUPS)))await dir.removeEntry(n);
  }catch(e){/* 備份失敗不影響主資料 */}
}

/* ---------- 原始文件 ---------- */
function originalPath(projectId,docId,fileName){return `原始文件/${safe(projectId)}/${String(docId).slice(0,8)}_${safe(fileName)}`;}
async function dirOf(path,create){const parts=path.split('/');let d=S.data;for(const p of parts.slice(0,-1))d=await d.getDirectoryHandle(p,{create});return [d,parts[parts.length-1]];}
async function saveOriginal(path,file){if(S.state!=='ready')throw Error('資料夾尚未連結');const [d,n]=await dirOf(path,true);const fh=await d.getFileHandle(n,{create:true});const w=await fh.createWritable();await w.write(file);await w.close();}
async function getOriginal(path){const [d,n]=await dirOf(path,false);return (await d.getFileHandle(n)).getFile();}

async function readFile(name){if(S.state!=='ready')return null;try{return await (await (await S.data.getFileHandle(name)).getFile()).text();}catch(e){return null;}}
async function writeFile(name,text){if(S.state!=='ready')return;await writeText(S.data,name,text);}
root.Store={S,init,readFile,writeFile,pick,reconnect,useHandle,disconnect,write,readJSON:()=>readJSON(S.data),originalPath,saveOriginal,getOriginal,DB_FILE};
})(window);
