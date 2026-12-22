(function(root){
'use strict';
/* 文件辨識與自動檢核核心（純函式，可在 Node 測試） */

/* ---------- 文字正規化 ---------- */
function normalize(s){
  s=String(s??'');
  s=s.replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/　/g,' ');
  s=s.replace(/\r\n?/g,'\n').replace(/[ \t\f\v]+/g,' ');
  // OCR 常把中文字逐字分開：移除中文字之間的空白
  for(let i=0;i<2;i++)s=s.replace(/([㐀-鿿（）「」：])[ ]+(?=[㐀-鿿（）「」：])/g,'$1');
  s=s.replace(/(\d)[ ]+(?=[\d,，.年月日])/g,'$1').replace(/([,，.年月])[ ]+(?=\d)/g,'$1');
  s=s.replace(/(\d)，(?=\d{3})/g,'$1,').replace(/臺/g,'台').replace(/[|｜]/g,' ');
  return s.split('\n').map(x=>x.trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
const squash=s=>String(s??'').replace(/[\s()（）「」『』,，.。:：、\-_/]/g,'').replace(/臺/g,'台');

/* ---------- 中文數字 ---------- */
const DIG={'零':0,'〇':0,'○':0,'壹':1,'一':1,'貳':2,'贰':2,'二':2,'兩':2,'參':3,'叁':3,'三':3,'肆':4,'四':4,'伍':5,'五':5,'陸':6,'六':6,'柒':7,'七':7,'捌':8,'八':8,'玖':9,'九':9};
const UNIT={'拾':10,'十':10,'佰':100,'百':100,'仟':1000,'千':1000};
const BIG={'萬':1e4,'万':1e4,'億':1e8};
function cnNumber(s){
  s=String(s??'').replace(/\s/g,'');if(!s)return null;
  if(!/[拾十佰百仟千萬万億]/.test(s)){ // 逐位數字：一一五
    let out='';for(const ch of s){if(!(ch in DIG))return null;out+=DIG[ch];}return Number(out);
  }
  let total=0,section=0,num=0,any=false;
  for(const ch of s){
    if(ch in DIG){num=DIG[ch];any=true;}
    else if(ch in UNIT){section+=(num||1)*UNIT[ch];num=0;any=true;}
    else if(ch in BIG){section+=num;total+=(section||(any?0:1))*BIG[ch];section=0;num=0;any=true;}
    else if('元圓整正'.includes(ch))break;
    else return null;
  }
  return any?total+section+num:null;
}
const CN_CHARS='零〇○壹一貳贰二兩參叁三肆四伍五陸六柒七捌八玖九拾十佰百仟千萬万億';

/* ---------- 日期 ---------- */
const pad=n=>String(n).padStart(2,'0');
function validISO(y,m,d){if(!(y>1900&&y<2200&&m>=1&&m<=12&&d>=1&&d<=31))return '';const iso=`${y}-${pad(m)}-${pad(d)}`;return new Date(iso+'T00:00:00Z').toISOString().slice(0,10)===iso?iso:'';}
function part(v){return /^\d+$/.test(v)?Number(v):cnNumber(v);}
const DATE_RE=new RegExp(`(?:中華民國|民國)?\\s*([0-9]{2,4}|[${CN_CHARS}]{2,5})\\s*(?:年|[./\\-])\\s*([0-9]{1,2}|[${CN_CHARS}]{1,3})\\s*(?:月|[./\\-])\\s*([0-9]{1,2}|[${CN_CHARS}]{1,4})\\s*日?`,'g');
function toISO(y,m,d){y=part(y);m=part(m);d=part(d);if(y==null||m==null||d==null)return '';if(y<1000)y+=1911;return validISO(y,m,d);}
function findDates(s){const out=[];s=String(s??'');DATE_RE.lastIndex=0;let m;while((m=DATE_RE.exec(s))){const iso=toISO(m[1],m[2],m[3]);if(iso)out.push({iso,raw:m[0].trim(),index:m.index});}return out;}
function parseDate(s){const d=findDates(s);return d.length?d[0].iso:'';}
function rocDate(iso,style='long'){if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||''))return '';const [y,m,d]=iso.split('-').map(Number);return style==='short'?`${y-1911}.${pad(m)}.${pad(d)}`:`${y-1911}年${m}月${d}日`;}

/* ---------- 金額 ---------- */
const ARABIC_MONEY=/(?:NT\$|新台幣|新臺幣|\$)?\s*(-?[0-9]{1,3}(?:,[0-9]{3})+|-?[0-9]+)(?:\.\d+)?\s*(元|萬元)?/;
const CN_MONEY=new RegExp(`(?:新台幣|新臺幣)?\\s*([${CN_CHARS}]+)\\s*[元圓]`);
function parseMoney(s){
  s=String(s??'');const res={value:null,arabic:null,chinese:null};
  const c=s.match(CN_MONEY);if(c){const v=cnNumber(c[1]);if(v!=null&&v>0)res.chinese=v;}
  const a=s.match(ARABIC_MONEY);if(a){let v=Number(a[1].replace(/,/g,''));if(a[2]==='萬元')v*=1e4;if(Number.isFinite(v))res.arabic=v;}
  res.value=res.arabic??res.chinese;return res;
}
function moneyCN(n){ // 阿拉伯數字 → 國字大寫
  n=Math.round(Number(n));if(!Number.isFinite(n))return '';if(n===0)return '零元整';
  const neg=n<0;n=Math.abs(n);const d='零壹貳參肆伍陸柒捌玖',u=['','拾','佰','仟'],b=['','萬','億','兆'];
  let out='',i=0,zero=false;
  while(n>0){const sec=n%10000;n=Math.floor(n/10000);
    if(sec){let s='',z=false;for(let k=3;k>=0;k--){const v=Math.floor(sec/10**k)%10;if(v){if(z)s+='零';s+=d[v]+u[k];z=false;}else if(s)z=true;}
      out=s+b[i]+(zero&&out&&!out.startsWith('零')?'零':'')+out;zero=sec<1000;}
    else if(out)zero=true;
    i++;}
  return (neg?'負':'')+'新臺幣'+out.replace(/^零+/,'')+'元整';
}

/* ---------- 統一編號 ---------- */
function taxIdValid(id){
  if(!/^\d{8}$/.test(id||''))return false;const w=[1,2,1,2,1,2,4,1];let sum=0;
  for(let i=0;i<8;i++){const p=Number(id[i])*w[i];sum+=Math.floor(p/10)+p%10;}
  return sum%5===0||(id[6]==='7'&&(sum+1)%5===0);
}

/* ---------- 文件類型 ---------- */
const TYPES=[
  {key:'award',label:'決標紀錄 / 決標公告',kw:{'決標紀錄':6,'決標公告':6,'決標結果':5,'決標金額':4,'得標廠商':4,'底價':2,'開標':2,'開標紀錄':5,'投標廠商':2,'決標日期':3,'決標通知':5,'招標公告':3,'投標須知':3,'比價紀錄':4,'議價紀錄':4,'最低標':3,'合格廠商':2}},
  {key:'contract',label:'工程契約書',kw:{'契約書':6,'立契約人':6,'工程契約':5,'甲方':2,'乙方':2,'契約價金':3,'履約期限':3,'契約條款':3,'工程合約':6,'合約書':5,'立約人':4,'承攬契約':5,'權利義務':2}},
  {key:'start',label:'開工報告',kw:{'開工報告':8,'申報開工':5,'開工日期':4,'預定完工':2,'工地負責人':2,'開工通知':5,'開工通知單':6,'開工申報':5,'監造人員':2,'工地主任':2}},
  {key:'insurance',label:'工程保險單',kw:{'保險單':7,'營造綜合保險':7,'營造工程綜合':5,'保險期間':4,'被保險人':3,'要保人':3,'保險金額':3,'保險費':2,'產物保險':4,'公共意外責任':5,'意外責任險':4,'保險證明':5,'承保範圍':3,'保單號碼':4}},
  {key:'change',label:'契約變更 / 展延核定',kw:{'契約變更':7,'變更設計':6,'追加減':5,'追加':3,'追減':3,'展延':4,'修正契約':5,'變更議價':5,'變更後契約':4,'延長工期':4,'減價收受':5,'變更設計計價':5,'變更契約':6,'核定展延':5,'工期展延':5,'契約變更簽辦':6}},
  {key:'complete',label:'竣工報告',kw:{'竣工報告':8,'報竣':5,'竣工日期':4,'完工報告':6,'申報竣工':5,'竣工通知':5,'完工日期':3,'竣工圖':2}},
  {key:'accept',label:'驗收紀錄',kw:{'驗收紀錄':8,'驗收結果':5,'驗收日期':4,'初驗':3,'複驗':3,'主驗人':4,'會驗人':4,'協驗人':3,'符合契約':2,'驗收合格':4,'驗收證明':4,'驗收通知':4,'竣工驗收':5}},
  {key:'settle',label:'結算驗收證明 / 結算明細',kw:{'結算驗收證明':9,'結算明細':7,'結算金額':5,'工程結算':5,'結算總價':5,'結算':2,'驗收結算':5,'完工結算':6,'結算驗收證明書':9,'決算':3,'結算表':4}},
  {key:'funding',label:'經費核定 / 補助公文',kw:{'核定補助':6,'補助經費':5,'補助款':4,'國民及學前教育署':4,'國教署':4,'自籌款':3,'配合款':3,'經費核定':5,'核撥':3,'經費撥款':5,'款項核撥':5,'補助計畫':3,'專案補助':3,'經費補助':4}},
  {key:'payment',label:'估驗計價 / 請款',kw:{'估驗計價':7,'估驗':4,'請款':4,'付款':2,'統一發票':3,'發票':2,'收據':2,'領款':3,'估驗款':6,'分期估驗':5,'計價單':4,'請款單':5,'付款憑單':4}},
  {key:'letter',label:'一般公文',kw:{'受文者':3,'發文日期':3,'發文字號':3,'主旨':2,'說明':1,'正本':1,'副本':1}}
];
const TYPE_LABEL=Object.fromEntries(TYPES.map(t=>[t.key,t.label]));TYPE_LABEL.other='其他文件';
function count(text,w){let n=0,i=0;while((i=text.indexOf(w,i))>=0){n++;i+=w.length;}return n;}
function classify(raw,extraKw){
  const text=normalize(raw),head=text.slice(0,160);
  const scores=TYPES.map(t=>{let s=0;const kw={...t.kw};for(const w of (extraKw&&extraKw[t.key])||[])if(w&&!(w in kw))kw[w]=4;
    for(const [w,v] of Object.entries(kw)){const c=count(text,w);if(c){s+=v*Math.min(c,3);if(head.includes(w))s+=v*2;}}return {key:t.key,label:t.label,score:s};}).sort((a,b)=>b.score-a.score);
  const top=scores[0];if(!top||top.score<4)return {key:'other',label:TYPE_LABEL.other,confidence:0,ranking:scores.slice(0,3)};
  const second=scores[1]?.score||0;const confidence=Math.max(.3,Math.min(.98,(top.score-second)/(top.score)*0.6+Math.min(top.score,30)/30*0.4));
  return {key:top.key,label:top.label,confidence:Math.round(confidence*100)/100,ranking:scores.slice(0,3)};
}

/* ---------- 欄位擷取 ---------- */
const L={
  name:['工程名稱','標案名稱','採購標的名稱','採購名稱','工程案名','案名'],
  caseNo:['標案案號','採購案號','案號'],
  vendor:['得標廠商','承攬廠商','廠商名稱','承包廠商','立契約人乙方','乙方','承包商','被保險人','投標廠商','廠商'],
  owner:['負責人','代表人'],
  taxId:['營利事業統一編號','統一編號','統編'],
  phone:['聯絡電話','廠商電話','電話'],
  address:['營業地址','廠商地址','通訊地址','地址'],
  awardDate:['決標日期','決標日'],
  base:['底價金額','底價'],
  award:['總決標金額','決標金額','得標金額','契約總價','契約價金總額','契約金額'],
  start:['實際開工日期','開工日期','開工日'],
  duration:['契約工期','履約期限','工期'],
  completeDate:['實際竣工日期','竣工日期','完工日期','竣工日'],
  acceptDate:['驗收日期','驗收日'],
  docDate:['發文日期'],
  docNo:['發文字號','文號'],
  changeAmount:['追加減金額','增減金額','變更金額','追加金額','追減金額','追加減'],
  extension:['展延工期','延長工期','展延天數','增加工期','展延'],
  insurancePeriod:['保險期間','保險期限'],
  insuranceAmount:['保險金額總計','保險金額','保額'],
  premium:['保險費','保費'],
  settlement:['結算總價','結算金額','驗收結算金額','實際結算金額'],
  grant:['核定補助金額','核定補助款','核定補助','補助金額','補助款'],
  own:['學校自籌款','自籌款','配合款','自籌'],
  actual:['實際支出','實支金額','支用金額'],
  result:['驗收結果']
};
const ALL_LABELS=[...new Set(Object.values(L).flat().concat(['主旨','說明','受文者','速別','密等','附件','日期','備註','工程地點','工程編號','預算金額','開標日期']))].sort((a,b)=>b.length-a.length);
const SEP=/^[\s:：為係是]*?[:：]?\s*/;
function windowAfter(text,idx,len,max=90){
  let s=text.slice(idx+len,idx+len+max).replace(SEP,'');
  // 截在下一個欄位標籤之前
  let cut=s.length;for(const l of ALL_LABELS){const i=s.indexOf(l);if(i>0&&i<cut)cut=i;}
  return s.slice(0,cut);
}
// OCR 掃描表格常把標籤斷成多行或插入多餘空白（例如「決標」換行「日期」），exact 比對找不到時，
// 容許標籤相鄰字元之間夾雜最多 2 個空白/換行再試一次
const FUZZY_CACHE=new Map();
const RX_ESC=c=>c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function fuzzyLabelRegex(l){
  let re=FUZZY_CACHE.get(l);
  if(!re){re=new RegExp([...l].map(RX_ESC).join('[\\s]{0,2}'));FUZZY_CACHE.set(l,re);}
  return re;
}
function* hits(text,labels){
  for(const l of labels){
    let found=false,i=0;
    while((i=text.indexOf(l,i))>=0){found=true;yield {label:l,index:i,win:windowAfter(text,i,l.length)};i+=l.length;}
    if(!found&&l.length>=2){const m=fuzzyLabelRegex(l).exec(text);if(m)yield {label:l,index:m.index,win:windowAfter(text,m.index,m[0].length)};}
  }
}
const clean=v=>String(v??'').replace(/^[\s:：]+/,'').split(/\n|\t| {2,}/)[0].replace(/[。；;，,]+$/,'').trim();
function textField(text,labels,test=()=>true){for(const h of hits(text,labels)){const v=clean(h.win).slice(0,80);if(v.length>=2&&test(v))return v;}return '';}
function moneyField(text,labels,warn,fieldName){
  for(const h of hits(text,labels)){
    const w=h.win.split('\n').slice(0,2).join(' ');const m=parseMoney(w);
    if(m.value!=null&&m.value>0){if(m.arabic!=null&&m.chinese!=null&&m.arabic!==m.chinese)warn.push({level:'error',field:fieldName,msg:`「${h.label}」國字大寫（${m.chinese.toLocaleString()}）與阿拉伯數字（${m.arabic.toLocaleString()}）不一致`});return m.value;}
  }return null;
}
function dateField(text,labels){for(const h of hits(text,labels)){const d=findDates(h.win.split('\n').slice(0,2).join(' '));if(d.length)return d[0].iso;}return '';}
function extract(raw,type){
  const text=normalize(raw),f={},warn=[],conf={};
  f.name=textField(text,L.name,v=>!/^[0-9\-]+$/.test(v)).replace(/^[「『]|[」』]$/g,'');
  if(!f.name){const q=text.match(/[「『]([^」』\n]{2,40}?(?:工程|修繕|改善|整建|新建|採購)(?:案)?)[」』]/);if(q){f.name=q[1].replace(/案$/,'');conf.name='low';}}
  f.caseNo=(textField(text,L.caseNo).match(/[A-Za-z0-9][A-Za-z0-9\-_]{2,}/)||[''])[0];
  const vendorLabels=type==='insurance'?['被保險人',...L.vendor]:L.vendor.filter(x=>x!=='被保險人');
  f.vendor=textField(text,vendorLabels,v=>/公司|行|社|工程|營造|企業|商號|工作室/.test(v)&&!/機關|學校|國民小學|國小|國中|教育處|教育局/.test(v)).replace(/(負責人|代表人|統一編號).*$/,'').trim();
  if(!f.vendor){const m=text.match(/[一-鿿]{2,20}(?:營造|工程|企業|實業|建設|水電|土木)?(?:股份)?有限公司/);if(m&&!/保險/.test(m[0])){f.vendor=m[0];conf.vendor='low';}}
  f.owner=(textField(text,L.owner).match(/^[一-鿿]{2,4}/)||[''])[0];
  for(const h of hits(text,L.taxId)){const m=h.win.match(/\d{8}/);if(m){f.taxId=m[0];break;}}
  if(!f.taxId){const m=text.match(/統[一]?編[號]?\D{0,6}(\d{8})/);if(m){f.taxId=m[1];conf.taxId='low';}}
  f.taxId=f.taxId||'';
  for(const h of hits(text,L.phone)){const m=h.win.match(/\(?0\d{1,3}\)?[\s\-]?\d{3,4}[\s\-]?\d{3,4}(?:#\d+)?|09\d{2}[\s\-]?\d{3}[\s\-]?\d{3}/);if(m){f.phone=m[0].trim();break;}}
  f.phone=f.phone||'';
  f.address=textField(text,L.address,v=>/[市縣鄉鎮區路街號村]/.test(v));
  f.awardDate=dateField(text,L.awardDate);
  f.base=moneyField(text,L.base,warn,'base');
  f.award=moneyField(text,L.award,warn,'award');
  f.start=dateField(text,L.start);
  for(const h of hits(text,L.duration)){const m=h.win.match(/(\d{1,5}|[一-鿿]{1,6}?)\s*(日曆天|工作天|天|日)/);if(m){const n=/^\d+$/.test(m[1])?Number(m[1]):cnNumber(m[1]);if(n>0){f.duration=n;f.durationUnit=m[2]==='工作天'?'工作天':'日曆天';break;}}}
  f.completeDate=dateField(text,L.completeDate);
  f.acceptDate=dateField(text,L.acceptDate);
  f.docDate=dateField(text,L.docDate);
  const no=text.match(/[一-鿿○〇]{1,12}字第\s*[A-Za-z0-9]+\s*號/);f.docNo=no?no[0].replace(/\s/g,''):'';if(f.docNo)conf.docNo='low';
  // 契約變更
  let amt=null;
  for(const h of hits(text,L.changeAmount)){const m=parseMoney(h.win.split('\n')[0]);if(m.value!=null&&m.value!==0){amt=m.value;if(m.arabic!=null&&m.chinese!=null&&Math.abs(m.arabic)!==m.chinese)warn.push({level:'error',field:'changeAmount',msg:'變更金額國字大寫與阿拉伯數字不一致'});
    const ctx=text.slice(Math.max(0,h.index-20),h.index+h.label.length+40);
    if(amt>0&&(h.label==='追減金額'||/追減|減帳|減少|減列|負/.test(ctx)&&!/追加(?!減)/.test(ctx)))amt=-amt;break;}}
  f.changeAmount=amt;
  for(const h of hits(text,L.extension)){const m=h.win.match(/(\d{1,4}|[一-鿿]{1,5}?)\s*(日曆天|天|日)/);if(m){const n=/^\d+$/.test(m[1])?Number(m[1]):cnNumber(m[1]);if(n>=0){f.extension=n;break;}}}
  // 保險
  for(const h of hits(text,L.insurancePeriod)){const d=findDates(text.slice(h.index,h.index+120));if(d.length>=2){f.insStart=d[0].iso;f.insEnd=d[1].iso;break;}}
  f.insuranceAmount=moneyField(text,L.insuranceAmount,warn,'insuranceAmount');
  f.premium=moneyField(text,L.premium,warn,'premium');
  f.settlement=moneyField(text,L.settlement,warn,'settlement');
  f.grant=moneyField(text,L.grant,warn,'grant');
  f.own=moneyField(text,L.own,warn,'own');
  f.actual=moneyField(text,L.actual,warn,'actual');
  f.result=textField(text,L.result).slice(0,60);
  for(const k of Object.keys(f))if(f[k]===''||f[k]==null){delete f[k];delete conf[k];}
  return {fields:f,warnings:warn,text,conf};
}

/* ---------- 單份文件檢核 ---------- */
function similar(a,b){a=squash(a);b=squash(b);if(!a||!b)return 0;if(a===b)return 1;if(a.includes(b)||b.includes(a))return Math.min(a.length,b.length)/Math.max(a.length,b.length)*0.5+0.5;
  const dp=Array(b.length+1).fill(0).map((_,i)=>i);for(let i=1;i<=a.length;i++){let prev=dp[0];dp[0]=i;for(let j=1;j<=b.length;j++){const t=dp[j];dp[j]=Math.min(dp[j]+1,dp[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=t;}}
  return 1-dp[b.length]/Math.max(a.length,b.length);}
const fmt=n=>Number(n).toLocaleString('zh-TW');
function checkDoc(doc,p,totals){
  const f=doc.fields||{},out=[...(doc.warnings||[])];
  const add=(level,msg,field)=>out.push({level,msg,field});
  if(f.taxId&&!taxIdValid(f.taxId))add('error',`統一編號 ${f.taxId} 檢查碼錯誤，可能辨識或填寫有誤`,'taxId');
  if(f.base&&f.award&&f.award>f.base)add('warn',`決標金額 ${fmt(f.award)} 高於底價 ${fmt(f.base)}`,'award');
  if(f.awardDate&&f.start&&f.start<f.awardDate)add('error','開工日期早於決標日期','start');
  if(f.insStart&&f.insEnd&&f.insEnd<f.insStart)add('error','保險迄日早於起日','insEnd');
  if(f.completeDate&&f.acceptDate&&f.acceptDate<f.completeDate)add('warn','驗收日期早於竣工日期','acceptDate');
  const need={award:['name','vendor','award','awardDate'],contract:['name','vendor','award'],start:['name','start'],insurance:['insStart','insEnd'],change:['docNo'],complete:['completeDate'],accept:['acceptDate'],settle:['settlement'],funding:['grant']}[doc.type]||[];
  const LBL=FIELD_LABEL;for(const k of need)if(f[k]==null)add('warn',`未辨識到「${LBL[k]}」，請人工確認或補填`,k);
  if(p){
    if(f.name&&p.name){const s=similar(f.name,p.name);if(s<0.6)add('error',`工程名稱與案件不符：文件「${f.name}」／案件「${p.name}」`,'name');else if(s<1)add('info','工程名稱與案件略有差異，請確認是否為同一工程','name');}
    if(f.vendor&&p.vendor&&similar(f.vendor,p.vendor.replace(/（示範）/,''))<0.7)add('error',`廠商名稱不符：文件「${f.vendor}」／案件「${p.vendor}」`,'vendor');
    if(f.taxId&&p.taxId&&f.taxId!==p.taxId)add('error',`統一編號不符：文件 ${f.taxId}／案件 ${p.taxId}`,'taxId');
    if(['award','contract'].includes(doc.type)){
      if(f.award!=null&&p.award&&f.award!==p.award)add('error',`決標金額不符：文件 ${fmt(f.award)}／案件 ${fmt(p.award)}`,'award');
      if(f.base!=null&&p.base&&f.base!==p.base)add('error',`底價不符：文件 ${fmt(f.base)}／案件 ${fmt(p.base)}`,'base');
      if(f.awardDate&&p.awardDate&&f.awardDate!==p.awardDate)add('error',`決標日期不符：文件 ${rocDate(f.awardDate)}／案件 ${rocDate(p.awardDate)}`,'awardDate');
      if(f.duration&&p.duration&&f.duration!==p.duration)add('error',`工期不符：文件 ${f.duration} 天／案件 ${p.duration} 天`,'duration');
      if(f.durationUnit==='工作天')add('warn','文件工期為「工作天」，本系統以日曆天計算，請換算後登錄','duration');
    }
    if(doc.type==='start'&&f.start&&p.start&&f.start!==p.start)add('error',`開工日期不符：文件 ${rocDate(f.start)}／案件 ${rocDate(p.start)}`,'start');
    if(doc.type==='insurance'&&totals){
      if(f.insStart&&p.start&&f.insStart>p.start)add('error',`保險起日 ${rocDate(f.insStart)} 晚於開工日 ${rocDate(p.start)}，開工後有未保期間`,'insStart');
      if(f.insEnd&&totals.completion&&f.insEnd<totals.completion)add('warn',`保險迄日 ${rocDate(f.insEnd)} 早於預定竣工 ${rocDate(totals.completion)}，請辦理續保或加保`,'insEnd');
    }
    if(doc.type==='change'&&f.docNo&&p.changes.some(c=>squash(c.document)===squash(f.docNo)))add('info',`文號 ${f.docNo} 已登錄於契約變更紀錄`,'docNo');
    if(doc.type==='settle'&&f.settlement!=null&&totals){if(f.settlement>totals.contract)add('error',`結算金額 ${fmt(f.settlement)} 超過變更後契約金額 ${fmt(totals.contract)}`,'settlement');if(p.settlement.amount!=null&&p.settlement.amount!==f.settlement)add('error',`結算金額與已登錄核定結算 ${fmt(p.settlement.amount)} 不一致`,'settlement');}
    if(doc.type==='complete'&&f.completeDate&&totals&&f.completeDate>totals.completion)add('error',`竣工日期 ${rocDate(f.completeDate)} 逾預定竣工 ${rocDate(totals.completion)}，可能涉及逾期違約金`,'completeDate');
    if(doc.type==='funding'&&f.grant!=null&&p.funding.grant&&f.grant!==p.funding.grant)add('error',`核定補助款不符：文件 ${fmt(f.grant)}／案件 ${fmt(p.funding.grant)}`,'grant');
  }
  return out;
}
const FIELD_LABEL={name:'工程名稱',caseNo:'標案案號',vendor:'廠商名稱',owner:'負責人',taxId:'統一編號',phone:'電話',address:'地址',awardDate:'決標日期',base:'底價',award:'決標 / 契約金額',start:'開工日期',duration:'工期（天）',durationUnit:'工期單位',completeDate:'竣工日期',acceptDate:'驗收日期',docDate:'發文日期',docNo:'文號',changeAmount:'變更增減金額',extension:'展延天數',insStart:'保險起日',insEnd:'保險迄日',insuranceAmount:'保險金額（保額）',premium:'保險費',settlement:'結算金額',grant:'核定補助款',own:'自籌款',actual:'實際支出',result:'驗收結果'};

/* ---------- 規則式與 AI 影像辨識結果交叉比對 ---------- */
// 同一份文件若啟用 AI 影像辨識，規則式與 AI 各自擷取的欄位若有出入，代表至少一邊可能辨識錯誤，應提示人工確認
function crossCheckFields(ruleF,aiF){
  const out=[],isoDate=/^\d{4}-\d{2}-\d{2}$/;
  for(const k of Object.keys(aiF||{})){
    if(ruleF[k]==null||aiF[k]==null)continue;
    const a=ruleF[k],b=aiF[k],lbl=FIELD_LABEL[k]||k;
    if(isoDate.test(String(a))&&isoDate.test(String(b))){if(a!==b)out.push({level:'warn',field:k,msg:`「${lbl}」規則式擷取為 ${rocDate(a)}，AI 擷取為 ${rocDate(b)}，兩者不同，請確認`});}
    else if(typeof a==='number'||typeof b==='number'){if(Number(a)!==Number(b))out.push({level:'warn',field:k,msg:`「${lbl}」規則式擷取為 ${Number(a).toLocaleString('zh-TW')}，AI 擷取為 ${Number(b).toLocaleString('zh-TW')}，兩者不同，請確認`});}
    else if(similar(String(a),String(b))<0.8)out.push({level:'warn',field:k,msg:`「${lbl}」規則式與 AI 擷取結果不同：「${a}」／「${b}」，請確認`});
  }
  return out;
}

/* ---------- 工程比對：辨識結果最可能屬於哪件工程 ---------- */
function matchProject(fields,projects,text=''){
  const st=squash(text);let best=null;for(const p of projects){let s=0;if(st&&p.name&&st.includes(squash(p.name)))s+=.45;if(fields.taxId&&fields.taxId===p.taxId)s+=.35;if(fields.name)s+=similar(fields.name,p.name)*.45;s=Math.min(s,1.5);if(fields.vendor)s+=similar(fields.vendor,p.vendor)*.25;if(fields.award&&fields.award===p.award)s+=.15;if(!best||s>best.score)best={id:p.id,name:p.name,score:Math.round(s*100)/100};}
  return best&&best.score>=0.4?best:null;
}

/* ---------- 文件齊備檢核 ---------- */
const STAGES=[
  {key:'award',label:'決標紀錄 / 決標公告',when:'決標後'},
  {key:'contract',label:'工程契約書',when:'簽約'},
  {key:'insurance',label:'工程保險單',when:'開工前'},
  {key:'start',label:'開工報告',when:'開工'},
  {key:'change',label:'契約變更核定文件',when:'有核定變更時',cond:p=>p.changes.some(c=>c.status==='approved')},
  {key:'complete',label:'竣工報告',when:'竣工'},
  {key:'accept',label:'驗收紀錄',when:'驗收'},
  {key:'settle',label:'結算驗收證明 / 結算明細',when:'結算'},
  {key:'funding',label:'經費核定 / 補助公文',when:'結案前',cond:p=>p.funding.grant>0}
];
function completeness(p){const docs=p.docs||[];return STAGES.filter(s=>!s.cond||s.cond(p)).map(s=>{const found=docs.filter(d=>d.type===s.key);let note='';if(s.key==='change'){const approved=p.changes.filter(c=>c.status==='approved');const missing=approved.filter(c=>!docs.some(d=>d.type==='change'&&d.fields?.docNo&&squash(d.fields.docNo)===squash(c.document)));note=missing.length?`尚有 ${missing.length} 筆核定變更未附對應文號文件`:'';return {...s,ok:found.length>0&&!missing.length,docs:found.map(d=>d.name),note};}return {...s,ok:found.length>0,docs:found.map(d=>d.name),note};});}

/* ---------- 案件自動檢核（首頁待辦） ---------- */
function audit(p,t,todayISO){
  const out=[],add=(level,msg)=>out.push({level,msg,id:p.id,name:p.name});const diff=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/864e5);
  if(p.settlement.closed)return out;
  if(p.taxId&&!taxIdValid(p.taxId))add('error',`統一編號 ${p.taxId} 檢查碼錯誤`);
  if(p.award>p.base&&p.base>0)add('warn','決標金額高於底價');
  const pend=p.changes.filter(c=>c.status==='pending').length;if(pend)add('warn',`${pend} 筆契約變更待核定`);
  if(!p.insurance.end)add('warn','尚未登錄工程保險');
  else{if(p.insurance.end<t.completion)add('warn',`保險迄日 ${rocDate(p.insurance.end)} 早於預定竣工 ${rocDate(t.completion)}`);const left=diff(p.insurance.end,todayISO);if(left>=0&&left<=14)add('warn',`保險將於 ${left} 天後到期`);if(left<0&&t.completion>=todayISO)add('error','保險已到期但工程尚未竣工');}
  if(p.start&&p.insurance.start&&p.insurance.start>p.start)add('error','保險起日晚於開工日');
  const toEnd=diff(t.completion,todayISO);
  if(t.completion&&toEnd<0&&!(p.docs||[]).some(d=>d.type==='complete'))add('error',`已逾預定竣工日 ${-toEnd} 天，尚無竣工報告`);
  else if(t.completion&&toEnd>=0&&toEnd<=14)add('info',`距預定竣工 ${toEnd} 天`);
  const comp=completeness(p),missing=comp.filter(c=>!c.ok);
  const stageNow=p.settlement.amount!==null?9:(p.docs||[]).some(d=>d.type==='accept')?7:(p.docs||[]).some(d=>d.type==='complete')?6:p.start&&p.start<=todayISO?4:2;
  const order=STAGES.map(s=>s.key);const due=missing.filter(c=>order.indexOf(c.key)<stageNow);
  if(due.length)add('warn','缺少文件：'+due.map(c=>c.label).join('、'));
  if(p.settlement.amount!==null&&t.balance<0)add('error',`經費不足 ${fmt(-t.balance)} 元`);
  if(p.settlement.amount!==null&&t.spendGap!==0)add('info','實際支出與決算尚未一致');
  for(const d of p.docs||[])for(const c of d.checks||[])if(c.level==='error')add('error',`文件「${d.name}」：${c.msg}`);
  return out;
}

const api={normalize,cnNumber,parseDate,findDates,rocDate,parseMoney,moneyCN,taxIdValid,classify,extract,checkDoc,matchProject,completeness,audit,similar,crossCheckFields,TYPES,TYPE_LABEL,FIELD_LABEL,STAGES};
if(typeof module!=='undefined')module.exports=api;else root.DocAI=api;
})(typeof window==='undefined'?globalThis:window);
