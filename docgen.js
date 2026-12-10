(function(root){
'use strict';
/* 自動產生文件範本：輸出 A4 HTML，可列印 / 存 PDF / 下載 Word */
const A=typeof module!=='undefined'?require('./docai.js'):root.DocAI;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const B='<span class="blank">&nbsp;</span>';
const v=x=>x===''||x==null?B:E(x);
const d=iso=>iso?E(A.rocDate(iso)):'<span class="blank">　　年　　月　　日</span>';
const m=n=>n==null||n===''?B:`新臺幣 ${Number(n).toLocaleString('zh-TW')} 元`;
const mc=n=>n==null||n===''?B:`${E(A.moneyCN(n))}（${Number(n).toLocaleString('zh-TW')} 元）`;
function row(...cells){return '<tr>'+cells.map(c=>Array.isArray(c)?`<th>${c[0]}</th>`:`<td${c&&c.span?` colspan="${c.span}"`:''}>${c&&c.html!=null?c.html:c}</td>`).join('')+'</tr>';}
const th=x=>[x];const sp=(html,span)=>({html,span});
function sign(S,extra=[]){const cols=[...extra,['承辦人',S.handler],['總務主任',S.general],['會計主任',S.accountant],['校長',S.principal]];return `<table class="sign"><tr>${cols.map(c=>`<th>${E(c[0])}</th>`).join('')}</tr><tr>${cols.map(c=>`<td>${c[1]?`<span class="who">${E(c[1])}</span>`:''}</td>`).join('')}</tr></table>`;}
function head(S,title,p){return `<div class="org">${E(S.school||'（機關名稱）')}</div><h1>${E(title)}</h1>${p?`<div class="meta">工程編號：${E(p.id)}　　製表日期：${E(A.rocDate(S.today))}</div>`:''}`;}
const foot='<p class="note">本文件由校務工程室依系統登錄資料自動產生，屬參考格式；送出前請依機關規定格式與核定文件核對內容。</p>';
function base(p,t){return row(th('工程名稱'),sp(E(p.name),3))+row(th('承攬廠商'),v(p.vendor),th('統一編號'),v(p.taxId))+row(th('負責人'),v(p.owner),th('電話'),v(p.phone))+row(th('廠商地址'),sp(v(p.address),3));}

const TEMPLATES=[
{key:'start',label:'開工報告表',desc:'依開工日期與契約工期，自動計算預定竣工日期',
 need:p=>p.start?'':'需先登錄開工日期',
 render(p,t,S){return head(S,'工程開工報告表',p)+`<table>${base(p,t)}${row(th('決標日期'),d(p.awardDate),th('契約金額'),m(p.award))}${row(th('開工日期'),d(p.start),th('契約工期'),`${p.duration} 日曆天（${p.countStart?'開工當日起算':'開工翌日起算'}）`)}${row(th('預定竣工日期'),d(t.original),th('工程保險'),p.insurance.end?`${d(p.insurance.start)}至${d(p.insurance.end)}`:B)}${row(th('工地負責人'),B,th('品管人員'),B)}${row(th('說明'),sp('本工程已依契約規定於上述日期開工，檢附相關文件報請備查。',3))}</table>${sign(S,[['廠商（簽章）','']])}${foot}`;}},
{key:'change',label:'契約變更簽辦單',desc:'選擇一筆契約變更，產生追加減與展延簽辦內容',
 need:p=>p.changes.length?'':'需先登錄至少一筆契約變更',options:p=>p.changes.map((c,i)=>({value:i,label:`${c.date}　${c.amount>0?'+':''}${c.amount.toLocaleString()} 元／展延 ${c.days} 天（${c.status==='approved'?'已核定':'待核定'}）`})),
 render(p,t,S,o={}){const c=p.changes[o.option??0];const before=p.award+p.changes.filter(x=>x.status==='approved'&&x!==c).reduce((s,x)=>s+x.amount,0);const after=before+c.amount;const ext=p.changes.filter(x=>x.status==='approved'&&x!==c).reduce((s,x)=>s+x.days,0);const compBefore=t.original?addDays(t.original,ext):'';const compAfter=compBefore?addDays(compBefore,c.days):'';
  return head(S,'工程契約變更簽辦單',p)+`<table>${base(p,t)}${row(th('變更日期'),d(c.date),th('核定文號'),v(c.document))}${row(th('原契約金額'),sp(mc(p.award),3))}${row(th('本次前契約金額'),sp(mc(before),3))}${row(th(c.amount<0?'本次追減金額':'本次追加金額'),sp(mc(Math.abs(c.amount)),3))}${row(th('變更後契約金額'),sp(`<strong>${mc(after)}</strong>`,3))}${row(th('本次展延工期'),`${c.days} 日曆天`,th('變更後竣工日'),d(compAfter))}${row(th('變更理由'),sp('<div class="area"></div>',3))}${row(th('擬辦'),sp(`一、本工程擬辦理契約變更${c.amount?`${c.amount<0?'追減':'追加'}${E(A.moneyCN(Math.abs(c.amount)))}`:''}${c.days?`，並展延工期 ${c.days} 日曆天`:''}，變更後契約總價為${E(A.moneyCN(after))}。<br>二、${c.amount>0?'追加經費擬由本案補助款／自籌款支應，請會計室協助確認預算。':'經費無須另行籌措。'}<br>三、奉核後依規定與廠商辦理契約變更並修正契約。`,3))}</table>${sign(S)}${foot}`;}},
{key:'complete',label:'竣工報告表',desc:'彙整原定與變更後竣工日期，供廠商報竣',
 need:p=>p.start?'':'需先登錄開工日期',
 render(p,t,S){const doc=(p.docs||[]).find(x=>x.type==='complete');const actual=doc?.fields?.completeDate||'';return head(S,'工程竣工報告表',p)+`<table>${base(p,t)}${row(th('開工日期'),d(p.start),th('契約工期'),`${p.duration} 日曆天`)}${row(th('核定展延'),`${t.extension} 日曆天`,th('原預定竣工'),d(t.original))}${row(th('變更後預定竣工'),d(t.completion),th('實際竣工日期'),d(actual))}${row(th('逾期情形'),sp(actual?(actual>t.completion?`逾期 ${Math.round((Date.parse(actual)-Date.parse(t.completion))/864e5)} 日曆天，請依契約計算逾期違約金。`:'未逾期。'):B,3))}${row(th('變更後契約金額'),sp(mc(t.contract),3))}${row(th('說明'),sp('本工程已全部完工，請派員辦理竣工確認及驗收。',3))}</table>${sign(S,[['廠商（簽章）',''],['監造單位','']])}${foot}`;}},
{key:'accept',label:'驗收紀錄',desc:'驗收紀錄表格，帶入契約、工期與文件資料',
 need:()=>'',
 render(p,t,S){const ac=(p.docs||[]).find(x=>x.type==='accept'||x.type==='settle')?.fields||{};const cp=(p.docs||[]).find(x=>x.type==='complete')?.fields||{};return head(S,'工程驗收紀錄',p)+`<table>${base(p,t)}${row(th('契約金額'),sp(mc(t.contract),3))}${row(th('開工日期'),d(p.start),th('預定竣工日期'),d(t.completion))}${row(th('實際竣工日期'),d(cp.completeDate),th('驗收日期'),d(ac.acceptDate))}${row(th('驗收地點'),sp(E(S.school||''),3))}${row(th('驗收經過'),sp('<div class="area"></div>',3))}${row(th('驗收結果'),sp(`☐ 符合契約規定　☐ 部分不符，限期 ____ 日內改善　☐ 不符，需複驗<br>${ac.result?'系統辨識結果：'+E(ac.result):''}`,3))}</table><table class="sign"><tr><th>主驗人</th><th>會驗人</th><th>協驗人</th><th>廠商代表</th><th>監造單位</th><th>紀錄</th></tr><tr><td></td><td></td><td></td><td></td><td></td><td>${S.handler?`<span class="who">${E(S.handler)}</span>`:''}</td></tr></table>${foot}`;}},
{key:'settle',label:'結算驗收證明書',desc:'帶入核定結算與變更紀錄，國字大寫自動轉換',
 need:p=>p.settlement.amount==null?'需先登錄核定結算金額':'',
 render(p,t,S){const ac=(p.docs||[]).find(x=>x.type==='accept'||x.type==='settle')?.fields||{};const cp=(p.docs||[]).find(x=>x.type==='complete')?.fields||{};const changes=p.changes.filter(c=>c.status==='approved');return head(S,'結算驗收證明書',p)+`<table>${base(p,t)}${row(th('原契約金額'),sp(mc(p.award),3))}${row(th('契約變更'),sp(changes.length?changes.map((c,i)=>`${i+1}. ${E(A.rocDate(c.approvedDate))} ${E(c.document)}：${c.amount<0?'追減':'追加'} ${Math.abs(c.amount).toLocaleString()} 元${c.days?`，展延 ${c.days} 天`:''}`).join('<br>'):'無',3))}${row(th('變更後契約金額'),sp(mc(t.contract),3))}${row(th('結算金額'),sp(`<strong>${mc(p.settlement.amount)}</strong>`,3))}${row(th('竣工日期'),d(cp.completeDate),th('驗收日期'),d(ac.acceptDate))}${row(th('結算核定日期'),d(p.settlement.date),th('核定承辦'),v(p.settlement.handler))}${row(th('驗收結果'),sp('經驗收結果符合契約規定，特此證明。',3))}</table>${sign(S,[['主驗人','']])}${foot}`;}},
{key:'funding',label:'經費結報表',desc:'補助款、自籌款、決算與餘款自動核算',
 need:p=>p.settlement.amount==null?'需先登錄核定結算金額':'',
 render(p,t,S){const extra=p.fees.filter(f=>!f.included);const remainGrant=p.funding.grant-p.funding.used;return head(S,'工程經費結報表',p)+`<table>${row(th('工程名稱'),sp(E(p.name),3))}${row(th('核定補助款'),m(p.funding.grant),th('學校自籌款'),m(p.funding.own))}${row(th('經費合計'),sp(m(t.available),3))}${row(th('工程結算金額'),sp(m(p.settlement.amount),3))}${extra.map(f=>row(th(E(f.name)),sp(m(f.amount),3))).join('')}${row(th('工程決算金額'),sp(`<strong>${mc(t.final)}</strong>`,3))}${row(th('實際支出'),m(p.funding.actual),th('實際使用補助款'),m(p.funding.used))}${row(th('經費差額'),sp(`${m(t.balance)}${t.balance<0?'（經費不足）':''}`,3))}${row(th('補助款賸餘'),sp(`${m(remainGrant)}${remainGrant>0?'，請依規定繳回或依核定用途辦理':''}`,3))}${row(th('支出核對'),sp(t.spendGap===0?'實際支出與決算一致':`實際支出與決算差 ${Number(t.spendGap).toLocaleString()} 元，請核對`,3))}${row(th('說明'),sp(E(p.settlement.note)||'<div class="area"></div>',3))}</table>${sign(S)}${foot}`;}},
{key:'checklist',label:'文件檢核表',desc:'自動比對各階段應備文件與檢核結果',
 need:()=>'',
 render(p,t,S){const comp=A.completeness(p),issues=A.audit(p,t,S.today);return head(S,'工程文件檢核表',p)+`<table>${row(th('工程名稱'),sp(E(p.name),3))}${row(th('承攬廠商'),v(p.vendor),th('變更後契約'),m(t.contract))}</table><table class="list"><tr><th>階段</th><th>應備文件</th><th>狀態</th><th>系統比對文件 / 說明</th></tr>${comp.map(c=>`<tr><td>${E(c.when)}</td><td>${E(c.label)}</td><td class="c">${c.ok?'✔ 已備':'✘ 缺'}</td><td>${E(c.docs.join('、'))}${c.note?`<br>${E(c.note)}`:''}</td></tr>`).join('')}</table><h2>自動檢核結果</h2>${issues.length?`<ol>${issues.map(i=>`<li>【${{error:'錯誤',warn:'注意',info:'提醒'}[i.level]}】${E(i.msg)}</li>`).join('')}</ol>`:'<p>未發現異常。</p>'}${sign(S)}${foot}`;}},
{key:'summary',label:'工程履約總表',desc:'一頁彙整工程主檔、變更、保險與經費',
 need:()=>'',
 render(p,t,S){return head(S,'工程履約總表',p)+`<table>${base(p,t)}${row(th('決標日期'),d(p.awardDate),th('底價'),m(p.base))}${row(th('決標金額'),m(p.award),th('變更後契約'),m(t.contract))}${row(th('開工日期'),d(p.start),th('工期'),`${p.duration} 日曆天＋展延 ${t.extension} 天`)}${row(th('原預定竣工'),d(t.original),th('變更後竣工'),d(t.completion))}${row(th('保險期間'),p.insurance.end?`${d(p.insurance.start)}至${d(p.insurance.end)}`:B,th('保額'),m(p.insurance.amount))}${row(th('核定結算'),m(p.settlement.amount),th('決算'),m(t.final))}${row(th('補助 / 自籌'),`${m(p.funding.grant)} / ${m(p.funding.own)}`,th('經費差額'),m(t.balance))}</table><table class="list"><tr><th>#</th><th>變更日期</th><th>增減金額</th><th>展延</th><th>文號</th><th>狀態</th></tr>${p.changes.map((c,i)=>`<tr><td>${i+1}</td><td>${E(A.rocDate(c.date))}</td><td class="r">${c.amount.toLocaleString()}</td><td>${c.days} 天</td><td>${E(c.document)}</td><td>${c.status==='approved'?'已核定':'待核定'}</td></tr>`).join('')||'<tr><td colspan="6">無契約變更</td></tr>'}</table>${sign(S)}${foot}`;}}
];
function addDays(iso,n){const x=new Date(iso+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10);}
const CSS=`@page{size:A4;margin:18mm 16mm}body{font-family:"DFKai-SB","BiauKai","標楷體","Microsoft JhengHei",serif;color:#000;font-size:12pt;line-height:1.6;margin:0}
.page{max-width:180mm;margin:0 auto}.org{text-align:center;font-size:14pt}h1{text-align:center;font-size:20pt;letter-spacing:4px;margin:4px 0 6px}h2{font-size:13pt;margin:14px 0 6px}.meta{text-align:right;font-size:10pt;margin-bottom:6px}
table{width:100%;border-collapse:collapse;margin-bottom:10px;page-break-inside:auto}th,td{border:1px solid #000;padding:6px 8px;vertical-align:top;text-align:left}th{width:18%;background:#f2f2f2;font-weight:normal;white-space:nowrap}
.list th{width:auto}.c{text-align:center;white-space:nowrap}.r{text-align:right}.sign th{text-align:center;width:auto}.sign td{height:60px;text-align:center;vertical-align:bottom}.who{font-size:10pt;color:#444}
.blank{display:inline-block;min-width:110px;border-bottom:1px solid #000}.area{min-height:70px}.note{font-size:9pt;color:#555;margin-top:8px}ol{margin:4px 0 10px 1.4em;padding:0}`;
function page(html,title){return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${E(title)}</title><style>${CSS}</style></head><body><div class="page">${html}</div></body></html>`;}
function word(html,title){return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${E(title)}</title><!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]--><style>${CSS}@page Section1{size:595.3pt 841.9pt;margin:51pt 45pt}div.Section1{page:Section1}</style></head><body><div class="Section1">${html}</div></body></html>`;}
function generate(key,p,t,S,o){const tp=TEMPLATES.find(x=>x.key===key);if(!tp)throw Error('未知範本');const why=tp.need(p);if(why)throw Error(why);return tp.render(p,t,S,o);}
const api={TEMPLATES,generate,page,word,CSS};
if(typeof module!=='undefined')module.exports=api;else root.DocGen=api;
})(typeof window==='undefined'?globalThis:window);
