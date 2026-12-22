(function(root){
'use strict';
/* 檔案讀取：PDF / Word / Excel / 文字檔 / 圖片（OCR 或 AI 影像辨識）。解析元件於第一次使用時才從 CDN 載入。 */
const LIB={
  pdf:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdfWorker:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  pdfBase:'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/',
  mammoth:'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js',
  xlsx:'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  tess:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'
};
const loading={};
function load(key,globalName){
  if(root[globalName])return Promise.resolve(root[globalName]);
  return loading[key]||(loading[key]=new Promise((ok,bad)=>{const s=document.createElement('script');s.src=LIB[key];s.onload=()=>root[globalName]?ok(root[globalName]):bad(Error('解析元件載入失敗'));s.onerror=()=>{delete loading[key];bad(Error('無法下載解析元件（需要網路連線一次）：'+key));};document.head.appendChild(s);}));
}
const ext=name=>(name.match(/\.([^.]+)$/)||['',''])[1].toLowerCase();
function kindOf(file){const e=ext(file.name),t=file.type||'';
  if(e==='pdf'||t==='application/pdf')return 'pdf';
  if(e==='docx')return 'docx';
  if(['xlsx','xls','xlsm','ods'].includes(e))return 'sheet';
  if(['txt','csv','md','json','html','htm'].includes(e)||t.startsWith('text/'))return 'text';
  if(t.startsWith('image/')||['jpg','jpeg','png','webp','bmp','gif','heic','heif'].includes(e))return 'image';
  if(e==='doc')throw Error('舊版 .doc 無法直接讀取，請在 Word 另存為 .docx 或 PDF 後再上傳');
  if(e==='odt')throw Error('請將 .odt 另存為 .docx 或 PDF 後再上傳');
  throw Error('不支援的檔案格式：'+(e||t||'未知'));
}

/* ---------- 影像 ---------- */
async function imageToCanvas(src,max=2200){
  let bmp;
  if(src instanceof HTMLCanvasElement)bmp=src;
  else{const url=URL.createObjectURL(src);try{bmp=await new Promise((ok,bad)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=()=>bad(Error('無法讀取此圖片（iPhone HEIC 請改用 JPG 或直接拍照上傳）'));im.src=url;});}finally{setTimeout(()=>URL.revokeObjectURL(url),2000);}}
  const w=bmp.naturalWidth||bmp.width,h=bmp.naturalHeight||bmp.height,s=Math.min(1,max/Math.max(w,h));
  const c=document.createElement('canvas');c.width=Math.round(w*s);c.height=Math.round(h*s);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bmp,0,0,c.width,c.height);return c;
}
function thumb(canvas){const s=Math.min(1,240/Math.max(canvas.width,canvas.height));const c=document.createElement('canvas');c.width=Math.round(canvas.width*s);c.height=Math.round(canvas.height*s);c.getContext('2d').drawImage(canvas,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.7);}
/* 拍照/掃描常見光線不均、對比不足，OCR 前先灰階化＋拉伸對比，提高辨識率；不影響預覽與 AI 辨識用的原圖 */
function enhanceForOcr(canvas){
  const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;
  const g=c.getContext('2d');g.drawImage(canvas,0,0);
  const img=g.getImageData(0,0,c.width,c.height),d=img.data;
  let min=255,max=0;
  for(let i=0;i<d.length;i+=4){const y=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];if(y<min)min=y;if(y>max)max=y;}
  const range=Math.max(1,max-min);
  for(let i=0;i<d.length;i+=4){
    const y=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2];
    const v=Math.max(0,Math.min(255,Math.round((y-min)*255/range)));
    d[i]=d[i+1]=d[i+2]=v;
  }
  g.putImageData(img,0,0);return c;
}

/* ---------- 本機 OCR ---------- */
let worker=null;
async function ocrLocal(canvas,progress){
  const T=await load('tess','Tesseract');
  if(!worker){progress?.('首次使用：下載中文辨識模型（約 20 MB）…');worker=await T.createWorker('chi_tra+eng',1,{logger:m=>{if(m.status==='recognizing text')progress?.(`本機 OCR 辨識中 ${Math.round(m.progress*100)}%`);}});}
  let input=canvas;try{input=enhanceForOcr(canvas);}catch(e){/* 前處理失敗則改用原圖，不中斷辨識 */}
  const {data}=await worker.recognize(input);return data.text||'';
}

/* ---------- AI 影像辨識 ---------- */
const AI_KEYS=['name','caseNo','vendor','owner','taxId','phone','address','awardDate','base','award','start','duration','completeDate','acceptDate','docDate','docNo','changeAmount','extension','insStart','insEnd','insuranceAmount','premium','settlement','grant','own','actual','result'];
const PROMPT=`你是臺灣公立學校「工程採購與履約文件」辨識助理。請辨識這份文件（可能是掃描、翻拍或手寫），只回傳 JSON（不要 markdown）：
{"text":"文件完整逐字內容，保留換行","type":"award|contract|start|insurance|change|complete|accept|settle|funding|payment|letter|other","fields":{}}
type 意義：award 決標紀錄/公告、contract 契約書、start 開工報告、insurance 工程保險單、change 契約變更/追加減/展延核定、complete 竣工報告、accept 驗收紀錄、settle 結算驗收證明/結算明細、funding 經費核定/補助公文、payment 估驗請款、letter 一般公文。
fields 只填文件上確實出現的項目，可用鍵：name 工程名稱、caseNo 標案案號、vendor 廠商名稱、owner 負責人、taxId 統一編號(8碼)、phone、address、awardDate 決標日期、base 底價、award 決標或契約金額、start 開工日期、duration 工期天數、completeDate 竣工日期、acceptDate 驗收日期、docDate 發文日期、docNo 發文字號、changeAmount 變更增減金額(追減為負數)、extension 展延天數、insStart 保險起日、insEnd 保險迄日、insuranceAmount 保險金額、premium 保險費、settlement 結算金額、grant 核定補助款、own 自籌款、actual 實際支出、result 驗收結果。
日期一律轉為西元 YYYY-MM-DD（民國年加 1911）；金額為整數新臺幣元，國字大寫請換算；看不清楚的欄位不要猜測，直接省略。`;
function parseJSON(s){s=String(s||'').trim().replace(/^```(?:json)?/i,'').replace(/```$/,'').trim();const i=s.indexOf('{'),j=s.lastIndexOf('}');return JSON.parse(s.slice(i,j+1));}
function sanitize(f){const out={};if(!f||typeof f!=='object')return out;const dateKeys=['awardDate','start','completeDate','acceptDate','docDate','insStart','insEnd'];const numKeys=['base','award','duration','changeAmount','extension','insuranceAmount','premium','settlement','grant','own','actual'];
  for(const k of AI_KEYS){let v=f[k];if(v==null||v==='')continue;
    if(dateKeys.includes(k)){v=String(v);if(/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v)))out[k]=v;else{const d=root.DocAI.parseDate(v);if(d)out[k]=d;}}
    else if(numKeys.includes(k)){const n=typeof v==='number'?v:Number(String(v).replace(/[^\d.-]/g,''));if(Number.isFinite(n))out[k]=Math.round(n);}
    else out[k]=String(v).slice(0,200);}
  if(out.taxId&&!/^\d{8}$/.test(out.taxId))delete out.taxId;return out;}
async function aiCall(S,prompt,canvas){
  const b64=canvas?canvas.toDataURL('image/jpeg',.85).split(',')[1]:null;
  const order=S.provider==='openai'?['openai','gemini']:['gemini','openai'];let last;
  for(const pv of order){
    try{
      if(pv==='gemini'&&S.geminiKey){
        const parts=[{text:prompt}];if(b64)parts.push({inline_data:{mime_type:'image/jpeg',data:b64}});
        const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(S.geminiModel||'gemini-2.5-flash')}:generateContent?key=${encodeURIComponent(S.geminiKey)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts}],generationConfig:{responseMimeType:'application/json',temperature:0}})});
        const j=await r.json();if(!r.ok)throw Error('Gemini：'+(j.error?.message||r.status));return j.candidates?.[0]?.content?.parts?.map(x=>x.text).join('')||'';
      }
      if(pv==='openai'&&S.openaiKey){
        const content=[{type:'text',text:prompt}];if(b64)content.push({type:'image_url',image_url:{url:'data:image/jpeg;base64,'+b64}});
        const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+S.openaiKey},body:JSON.stringify({model:S.openaiModel||'gpt-4o-mini',temperature:0,response_format:{type:'json_object'},messages:[{role:'user',content}]})});
        const j=await r.json();if(!r.ok)throw Error('OpenAI：'+(j.error?.message||r.status));return j.choices?.[0]?.message?.content||'';
      }
    }catch(e){last=e;}
  }
  throw last||Error('尚未設定 AI 金鑰，請到「設定」填寫，或改用本機 OCR');
}
async function aiRead(S,canvas,text){
  const raw=await aiCall(S,canvas?PROMPT:PROMPT+'\n\n以下是文件文字內容（已由檔案讀出，text 欄可留空）：\n'+text.slice(0,15000),canvas);
  const j=parseJSON(raw);return {text:typeof j.text==='string'?j.text:'',type:root.DocAI.TYPE_LABEL[j.type]?j.type:'',fields:sanitize(j.fields)};
}
const aiReady=S=>!!(S.geminiKey||S.openaiKey);

/* 文字層亂碼偵測：中文字很多，但常用公文字幾乎沒出現 → 視為亂碼，改走影像辨識 */
const COMMON='的一是不了在人有我他這中大來上國個到說們為子和你地出道也時年得就那要下以生會自著去之過家學對可她裡後小麼心多天而能好都然沒日於起還發成事只作當想看文無開手十用主行方又如前所本見經頭面公同三已老從動兩長工程名稱期金額契約廠商月元號第司限校縣市府處局署申請核定辦理說明主旨業務費用總計新臺幣';
function looksGarbled(t){const cjk=(t.match(/[\u4e00-\u9fff]/g)||[]);if(cjk.length<20)return false;let hit=0;for(const c of cjk)if(COMMON.includes(c))hit++;return hit/cjk.length<0.12;}

/* ---------- 主流程 ---------- */
async function readImage(canvas,S,progress){
  if(S.engine==='ai'&&aiReady(S)){progress?.('AI 影像辨識中…');return {...await aiRead(S,canvas),source:'AI 影像辨識'};}
  return {text:await ocrLocal(canvas,progress),source:'本機 OCR'};
}
async function read(file,S,progress){
  const kind=kindOf(file);let text='',source='',ai=null,preview='';
  if(kind==='text'){text=await file.text();if(/\.html?$/i.test(file.name))text=new DOMParser().parseFromString(text,'text/html').body.innerText;source='文字檔';}
  else if(kind==='docx'){progress?.('讀取 Word 內容…');const M=await load('mammoth','mammoth');text=(await M.extractRawText({arrayBuffer:await file.arrayBuffer()})).value;source='Word 文字';}
  else if(kind==='sheet'){progress?.('讀取 Excel 內容…');const X=await load('xlsx','XLSX');const wb=X.read(await file.arrayBuffer(),{type:'array',cellDates:false});text=wb.SheetNames.map(n=>'【'+n+'】\n'+X.utils.sheet_to_csv(wb.Sheets[n],{FS:'  ',blankrows:false})).join('\n\n');source='Excel 表格';}
  else if(kind==='pdf'){
    progress?.('讀取 PDF…');const P=await load('pdf','pdfjsLib');P.GlobalWorkerOptions.workerSrc=LIB.pdfWorker;
    const pdf=await P.getDocument({data:await file.arrayBuffer(),cMapUrl:LIB.pdfBase+'cmaps/',cMapPacked:true,standardFontDataUrl:LIB.pdfBase+'standard_fonts/'}).promise;const pages=[];let scanned=0,garbledPages=0;
    for(let n=1;n<=Math.min(pdf.numPages,30);n++){
      const page=await pdf.getPage(n);const tc=await page.getTextContent();
      const lines=[];for(const it of tc.items){if(!it.str)continue;const y=Math.round(it.transform[5]);let ln=lines.find(l=>Math.abs(l.y-y)<4);if(!ln)lines.push(ln={y,parts:[]});ln.parts.push({x:it.transform[4],s:it.str,w:it.width||0});}
      lines.sort((a,b)=>b.y-a.y);let pageText=lines.map(l=>{l.parts.sort((a,b)=>a.x-b.x);let out='',end=null;for(const p of l.parts){if(end!=null&&p.x-end>12)out+='  ';out+=p.s;end=p.x+p.w;}return out;}).join('\n');
      const garbled=looksGarbled(pageText);if(garbled)garbledPages++;
      if((pageText.replace(/\s/g,'').length<25||garbled)&&n<=10){
        scanned++;progress?.(`第 ${n} 頁為掃描影像，進行影像辨識…`);
        const vp=page.getViewport({scale:2});const c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;await page.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
        if(n===1)preview=thumb(c);const r=await readImage(c,S,progress);pageText=r.text;if(r.fields&&!ai)ai=r;
      }
      pages.push(pageText);
    }
    text=pages.join('\n\n');source=scanned?`PDF（${scanned} 頁${garbledPages?'文字編碼異常，改用':'掃描'}影像辨識）`:'PDF 文字';
  }
  else if(kind==='image'){progress?.('準備影像…');const c=await imageToCanvas(file);preview=thumb(c);const r=await readImage(c,S,progress);text=r.text;source=r.source;if(r.fields)ai=r;}
  // 數位檔案也可選擇交給 AI 協助擷取欄位
  if(!ai&&S.aiText&&aiReady(S)&&text.trim()){try{progress?.('AI 協助擷取欄位…');ai=await aiRead(S,null,text);source+=' ＋ AI 擷取';}catch(e){source+='（AI 擷取失敗）';}}
  return {kind,text,source,ai,preview};
}
const api={read,kindOf,aiReady,sanitize,parseJSON,looksGarbled,LIB};
root.Reader=api;
})(window);
