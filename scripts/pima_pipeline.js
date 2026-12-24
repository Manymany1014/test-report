// 【這個檔案在做什麼】最早的「一次跑完」流程:(1) 做一份 Insulin 全部 +2 的副本 (2) 寫 QC 報告
// (3) 把三種極端值清成缺值 (4) 做一個互動網頁報告。
// 【注意】執行它會覆蓋 clean.csv、qc_report.md 等既有檔案,不確定時不要隨便執行。
// Pima 資料流程:insulin+2 副本、QC、missing 清理、互動 HTML 報告
// 用法: node scripts/pima_pipeline.js   (於專案根目錄執行)
// 借用工具,設定專案根目錄。P(...) 是「從根目錄找檔案」的簡寫。
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const P = (...a) => path.join(root, ...a);
// 欄位名稱;DOC_RANGE=資料說明檔寫的各欄範圍;ZERO_IMPOSSIBLE=不可能為 0 的欄位。
const COLS = ['Pregnancies','Glucose','BloodPressure','SkinThickness','Insulin','BMI','DiabetesPedigreeFunction','Age','Outcome'];
const DOC_RANGE = { // KEEL header
  Pregnancies:[0,17], Glucose:[0,199], BloodPressure:[0,122], SkinThickness:[0,99],
  Insulin:[0,846], BMI:[0,67.1], DiabetesPedigreeFunction:[0.078,2.42], Age:[21,81], Outcome:[0,1] };
const ZERO_IMPOSSIBLE = ['Glucose','BloodPressure','SkinThickness','Insulin','BMI'];
// 取得現在時間,用在報告與紀錄檔名。
const stamp = new Date();
const pad = n => String(n).padStart(2,'0');
const dstr = `${stamp.getFullYear()}-${pad(stamp.getMonth()+1)}-${pad(stamp.getDate())}`;
const tstr = `${pad(stamp.getHours())}${pad(stamp.getMinutes())}`;
// 進度條,共 4 大步。
const { Progress } = require('./progress');
const pb = new Progress('Pima 流程', 4);

// ---------- 讀取 ----------
// 讀原始檔:rawRows 保留文字原樣,rows 轉成數字。
const rawText = fs.readFileSync(P('pima-indians-diabetes.data.csv'),'utf8').trim().split(/\r?\n/);
const rawRows = rawText.map(l => l.split(','));
const rows = rawRows.map(r => r.map(x => x === '' ? null : Number(x)));

// ---------- 1. insulin+2 副本 ----------
// 步驟 1:複製資料並把第 5 欄 Insulin 加 2(練習用的衍生檔,原始檔不動)。
const plus2 = rawRows.map(r => { const c = r.slice(); c[4] = String(Number(c[4]) + 2); return c.join(','); });
fs.writeFileSync(P('pima-indians-diabetes.insulin_plus_2.csv'), plus2.join('\n'));
pb.tick('insulin+2 副本');

// ---------- 統計工具 ----------
// q:百分位數。describe:回傳一欄的筆數、缺值數、平均、標準差、四分位數等。
const q = (s,p) => { const i=(s.length-1)*p, lo=Math.floor(i), hi=Math.ceil(i); return s[lo]+(s[hi]-s[lo])*(i-lo); };
function describe(vals) {
  const v = vals.filter(x => x !== null && !Number.isNaN(x));
  const n = v.length, miss = vals.length - n;
  if (!n) return { n:0, missing:miss };
  const s = v.slice().sort((a,b)=>a-b);
  const mean = v.reduce((a,b)=>a+b,0)/n;
  const sd = Math.sqrt(v.reduce((a,b)=>a+(b-mean)**2,0)/(n-1));
  return { n, missing:miss, mean, sd, min:s[0], q1:q(s,.25), median:q(s,.5), q3:q(s,.75), max:s[n-1] };
}
// col 取出一欄;f 控制小數位數。
const col = (data,j) => data.map(r => r[j]);
const f = (x,d=3) => x===undefined||x===null?'':(Number.isInteger(x)?String(x):x.toFixed(d));

// ---------- 2. QC(對原始資料,唯讀) ----------
// 步驟 2:QC。把報告一行行放進 qc 陣列,最後合併寫出。
const qc = [];
qc.push(`# Pima 資料 QC 報告`, '', `- 產生時間:${dstr} ${tstr.slice(0,2)}:${tstr.slice(2)}`,
  `- 輸入:\`pima-indians-diabetes.data.csv\`(唯讀,未修改)`, `- 腳本:\`scripts/pima_pipeline.js\``, '');
// 結構檢查:欄數、非數字、重複列。
const badCols = rawRows.filter(r => r.length !== 9).length;
const nonNum = rows.flat().filter(x => x === null || Number.isNaN(x)).length;
const dupRows = rawText.length - new Set(rawText).size;
qc.push('## 1. 結構', `- 列數:${rows.length}(原始說明:768)`, `- 欄位數非 9 的列:${badCols}`,
  `- 空白或非數值儲存格:${nonNum}`, `- 完全重複的列:${dupRows}`, '');
qc.push('## 2. 缺值', `- 真正的空值/NA:${nonNum}。原始說明稱無缺值,但下表顯示多欄以 0 代替缺值(生理上不可能為 0)。`, '',
  '| 欄位 | 值為 0 的筆數 | 比例 | 生理上 0 是否合理 |','|---|---|---|---|');
// 計算每欄有幾個 0,並標示 0 是否合理。
const zeroInfo = {};
COLS.forEach((c,j) => {
  const z = col(rows,j).filter(x => x === 0).length; zeroInfo[c] = z;
  const ok = ZERO_IMPOSSIBLE.includes(c) ? '否(疑似缺值)' : '是';
  qc.push(`| ${c} | ${z} | ${(z/rows.length*100).toFixed(1)}% | ${ok} |`);
});
qc.push('');
qc.push('## 3. 數值範圍(對照 KEEL header 所列原始範圍)','',
  '| 欄位 | 實際 min | 實際 max | 文件範圍 | 超出範圍筆數 |','|---|---|---|---|---|');
// 檢查是否超出資料說明的範圍。
COLS.forEach((c,j) => {
  const d = describe(col(rows,j)); const [lo,hi] = DOC_RANGE[c];
  const out = col(rows,j).filter(x => x < lo || x > hi).length;
  qc.push(`| ${c} | ${f(d.min)} | ${f(d.max)} | ${lo} – ${hi} | ${out} |`);
});
qc.push('', '注意:文件範圍的下限包含 0,因此 0 值不會被判為「超出範圍」,需看第 2 節。', '');
qc.push('## 4. 離群值(IQR 法,1.5×IQR;僅供參考,未修改任何資料)','',
  '| 欄位 | 下界 | 上界 | 離群筆數 | 最大離群值 |','|---|---|---|---|---|');
// 離群值:IQR 法。IQR=Q3-Q1(中間一半資料的寬度),離兩端超過 1.5 倍就算離群。
COLS.slice(0,8).forEach((c,j) => {
  const s = col(rows,j).filter(x=>x!==0 || !ZERO_IMPOSSIBLE.includes(c)).sort((a,b)=>a-b);
  const q1=q(s,.25), q3=q(s,.75), iqr=q3-q1, lo=q1-1.5*iqr, hi=q3+1.5*iqr;
  const o = s.filter(x=>x<lo||x>hi);
  qc.push(`| ${c} | ${f(lo)} | ${f(hi)} | ${o.length} | ${o.length?f(Math.max(...o)):''} |`);
});
qc.push('', '(對 Glucose、BloodPressure、SkinThickness、Insulin、BMI 計算時已先排除 0 值。)', '');
// 兩類人數。
const oc = col(rows,8); const n1 = oc.filter(x=>x===1).length, n0 = oc.filter(x=>x===0).length;
qc.push('## 5. 類別分布', `- Outcome=0:${n0};Outcome=1:${n1}(原始說明:500 / 268)`, `- 非 0/1 的值:${oc.length-n0-n1}`, '');
// 使用者特別關心的三種極端值各有幾筆。
// 這裡 BMI 用「小於 68」,clean_three_rules.js 用「小於等於 68」;資料中沒有剛好 68 的值,所以結果相同。
const specials = {
  'SkinThickness = 99': rows.filter(r=>r[3]===99).length,
  'BMI 介於 67 – 68': rows.filter(r=>r[5]>=67 && r[5]<68).length,
  'Age = 81': rows.filter(r=>r[7]===81).length };
qc.push('## 6. 使用者指定關注的極端值', ...Object.entries(specials).map(([k,v])=>`- ${k}:${v} 筆`), '');
qc.push('## 7. 結論與建議',
  '- 資料結構完整(無空白、無重複、欄位數正確)。',
  `- 最主要問題是 0 代替缺值:${ZERO_IMPOSSIBLE.map(c=>`${c} ${zeroInfo[c]} 筆`).join('、')}。`,
  '- 是否把這些 0 轉為 missing 需由使用者決定;本次未動,只依指示處理第 6 節的三個極端值。', '');
fs.writeFileSync(P('qc','qc_report.md'), qc.join('\n'));
pb.tick('QC 報告');

// ---------- 3. 清理:指定極端值設為 missing ----------
// 步驟 3:清理。複製資料,把三種值設為 null(缺值),並記下改了哪些格。
const clean = rows.map(r => r.slice());
const changes = [];
clean.forEach((r,i) => {
  if (r[3] === 99) { changes.push([i+2,'SkinThickness',r[3]]); r[3] = null; }
  if (r[5] >= 67 && r[5] < 68) { changes.push([i+2,'BMI',r[5]]); r[5] = null; }
  if (r[7] === 81) { changes.push([i+2,'Age',r[7]]); r[7] = null; }
});
// 寫出 clean.csv。
const cleanCsv = [COLS.join(','), ...clean.map(r => r.map(x => x===null?'':x).join(','))].join('\n');
fs.writeFileSync(P('pima-indians-diabetes.clean.csv'), cleanCsv);

// 寫清理紀錄。
const logDir = P('qc','cleaning_log'); fs.mkdirSync(logDir,{recursive:true});
const clog = ['# 資料清理紀錄', '', `- 時間:${dstr} ${tstr.slice(0,2)}:${tstr.slice(2)}`,
  '- 輸入:`pima-indians-diabetes.data.csv`(原始檔不修改)', '- 輸出:`pima-indians-diabetes.clean.csv`(含表頭,missing 為空白)',
  '- 規則(依使用者指示):SkinThickness = 99 → missing;BMI 值在 67 – 68 之間 → missing;Age = 81 → missing',
  '- 原始資料以檔案列號計(含 clean 檔的表頭列,第 2 列為第一筆資料)', '',
  '| 檔案列號 | 欄位 | 原值 | 新值 |','|---|---|---|---|', ...changes.map(c=>`| ${c[0]} | ${c[1]} | ${c[2]} | (missing) |`),
  '', `共 ${changes.length} 個儲存格被設為 missing。其餘資料(含其他欄位的 0 值)未改動。`, ''];
fs.writeFileSync(path.join(logDir,`${dstr}_${tstr}_set_missing.md`), clog.join('\n'));
pb.tick('clean.csv 與清理紀錄');

// ---------- 4. 互動 HTML 報告 ----------
// 步驟 4:先把「原始/清理」×「全部/無病/有病」的統計算好,放進網頁。
const stats = {};
for (const [name,data] of [['raw',rows],['clean',clean]]) {
  stats[name] = {};
  for (const grp of ['all','0','1']) {
    const sub = grp==='all'?data:data.filter(r=>String(r[8])===grp);
    stats[name][grp] = COLS.map((c,j)=>describe(col(sub,j)));
  }
}
// payload:要塞進網頁的所有資料。
const payload = { cols:COLS, raw:rows, clean, stats, doc:DOC_RANGE, generated:`${dstr} ${tstr.slice(0,2)}:${tstr.slice(2)}`, changes: changes.length };
// 以下到檔案接近尾端的反引號字串,是整個網頁的內容。
const html = `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>Pima 糖尿病資料描述性統計報告</title>
${/*
   【外觀(CSS)】設定字型、表格框線、卡片排版與滑鼠提示的樣子。
*/''}<style>
body{font-family:system-ui,"Microsoft JhengHei",sans-serif;margin:24px;color:#222;max-width:1100px}
h1{font-size:22px}h2{font-size:17px;margin-top:28px}
.ctl{display:flex;gap:16px;flex-wrap:wrap;align-items:center;padding:10px 12px;background:#f3f4f6;border-radius:8px}
table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #ddd;padding:5px 8px;text-align:right}
th:first-child,td:first-child{text-align:left}th{background:#f9fafb;cursor:pointer}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
.card{border:1px solid #e5e7eb;border-radius:8px;padding:8px}.card h3{margin:0 0 4px;font-size:14px}
svg text{font-size:10px;fill:#555}.note{font-size:12px;color:#666}
#tip{position:fixed;background:#111;color:#fff;padding:3px 7px;border-radius:4px;font-size:12px;pointer-events:none;display:none}
.miss{color:#b45309}
</style></head><body>
${/*
   【網頁內容】標題、控制選項(資料版本、分組、組距數),以及各區塊的空位;空位由後面的程式填入。
*/''}<h1>Pima Indians Diabetes 描述性統計報告</h1>
<p class="note">產生時間 <span id="gen"></span>。資料來源與欄位定義見 docs/field_definitions.md。報告為離線單檔,可直接以瀏覽器開啟。</p>
<div class="ctl">
 <label>資料版本 <select id="ver"><option value="raw">原始資料(未修改)</option><option value="clean">清理後(極端值設為 missing)</option></select></label>
 <label>分組 <select id="grp"><option value="all">全部</option><option value="0">Outcome = 0</option><option value="1">Outcome = 1(陽性)</option></select></label>
 <label><input type="checkbox" id="byout"> 直方圖依 Outcome 疊圖</label>
 <label>組距數 <input type="range" id="bins" min="5" max="40" value="20"><span id="binv">20</span></label>
</div>
<h2>描述性統計表(點欄標題排序)</h2><div id="tbl"></div>
<p class="note">0 值在 Glucose、BloodPressure、SkinThickness、Insulin、BMI 生理上不合理,多半代表缺值;原始版統計仍把它們計入。清理後版本只把 SkinThickness=99、BMI 67.x、Age=81 設為 missing(共 <span id="chg"></span> 格)。</p>
<h2>各欄位分布</h2><div class="grid" id="hist"></div>
<h2>箱形圖</h2><div id="box"></div>
<h2>Outcome 分布</h2><div id="out"></div>
<h2>相關係數矩陣(成對刪除 missing)</h2><div id="cor"></div>
<div id="tip"></div>
${/*
   【網頁的互動程式】它在瀏覽器裡執行。D 是嵌入的資料;$ 是「依選擇器找網頁元素」的簡寫。
*/''}<script>
const D=${JSON.stringify(payload)};
const $=s=>document.querySelector(s);
const fm=(x,d=2)=>x==null||x!==x?'':(Number.isInteger(x)?x:x.toFixed(d));
const tip=$('#tip');
${/*
   滑鼠提示框:顯示與隱藏。
*/''}function showTip(e,t){tip.style.display='block';tip.textContent=t;tip.style.left=e.clientX+12+'px';tip.style.top=e.clientY+12+'px'}
function hideTip(){tip.style.display='none'}
${/*
   記住目前依哪欄排序,並依下拉選單取得資料。
*/''}let sortCol=null,sortDir=1;
function data(){return D[$('#ver').value]}
function rowsOf(g){const d=data();return g==='all'?d:d.filter(r=>String(r[8])===g)}
${/*
   table:畫描述統計表;點欄標題可以排序。
*/''}function table(){
 const st=D.stats[$('#ver').value][$('#grp').value];
 const hdr=['欄位','n','missing','mean','sd','min','Q1','median','Q3','max'];
 let idx=D.cols.map((_,i)=>i);
 if(sortCol!==null&&sortCol>0){const k=['','n','missing','mean','sd','min','q1','median','q3','max'][sortCol];idx.sort((a,b)=>sortDir*((st[a][k]??-1)-(st[b][k]??-1)))}
 let h='<table><tr>'+hdr.map((x,i)=>'<th data-i="'+i+'">'+x+'</th>').join('')+'</tr>';
 for(const i of idx){const s=st[i];h+='<tr><td>'+D.cols[i]+'</td><td>'+s.n+'</td><td class="'+(s.missing?'miss':'')+'">'+s.missing+'</td>'+['mean','sd','min','q1','median','q3','max'].map(k=>'<td>'+fm(s[k])+'</td>').join('')+'</tr>'}
 $('#tbl').innerHTML=h+'</table>';
 document.querySelectorAll('#tbl th').forEach(t=>t.onclick=()=>{const i=+t.dataset.i;sortDir=sortCol===i?-sortDir:1;sortCol=i;table()});
}
function vals(rs,j){return rs.map(r=>r[j]).filter(x=>x!==null)}
${/*
   hist:畫每一欄的直方圖,可依有無糖尿病疊在一起比較。
*/''}function hist(){
 const nb=+$('#bins').value,by=$('#byout').checked,W=320,H=170,m={l:34,r:8,t:8,b:24};
 let out='';
 D.cols.slice(0,8).forEach((c,j)=>{
  const all=vals(data(),j),lo=Math.min(...all),hi=Math.max(...all),w=(hi-lo)/nb||1;
  const groups=by?[['0',rowsOf('0'),'#3b82f6'],['1',rowsOf('1'),'#ef4444']]:[['all',rowsOf('all'),'#6366f1']];
  const bins=groups.map(g=>{const b=new Array(nb).fill(0);vals(g[1],j).forEach(x=>{b[Math.min(nb-1,Math.floor((x-lo)/w))]++});return b});
  const mx=Math.max(...bins.flat(),1),pw=(W-m.l-m.r)/nb,ph=H-m.t-m.b;
  let s='<svg width="'+W+'" height="'+H+'">';
  bins.forEach((b,gi)=>b.forEach((v,i)=>{const hh=v/mx*ph;s+='<rect x="'+(m.l+i*pw+(by?gi*pw/2:0))+'" y="'+(m.t+ph-hh)+'" width="'+(pw*(by?.5:1)-1)+'" height="'+hh+'" fill="'+groups[gi][2]+'" opacity=".85" data-t="'+c+' ['+fm(lo+i*w)+', '+fm(lo+(i+1)*w)+') '+(by?'Outcome='+groups[gi][0]+' ':'')+'n='+v+'"/>'}));
  s+='<line x1="'+m.l+'" x2="'+(W-m.r)+'" y1="'+(m.t+ph)+'" y2="'+(m.t+ph)+'" stroke="#999"/>';
  s+='<text x="'+m.l+'" y="'+(H-8)+'">'+fm(lo)+'</text><text x="'+(W-m.r)+'" y="'+(H-8)+'" text-anchor="end">'+fm(hi)+'</text><text x="2" y="'+(m.t+8)+'">'+mx+'</text></svg>';
  out+='<div class="card"><h3>'+c+'</h3>'+s+'</div>';
 });
 $('#hist').innerHTML=out;
 document.querySelectorAll('#hist rect').forEach(r=>{r.onmousemove=e=>showTip(e,r.dataset.t);r.onmouseleave=hideTip});
}
${/*
   box:畫箱形圖。線=最小到最大,框=中間 50%,框內粗線=中位數。
*/''}function box(){
 let s='<svg width="1000" height="'+(D.cols.length*0+8*34+10)+'">';
 D.cols.slice(0,8).forEach((c,j)=>{
  const st=D.stats[$('#ver').value][$('#grp').value][j],all=vals(data(),j),sc=Math.max(...all)||1,x=v=>150+v/sc*800,y=20+j*34;
  s+='<text x="0" y="'+(y+4)+'" style="font-size:12px">'+c+'</text><line x1="'+x(st.min)+'" x2="'+x(st.max)+'" y1="'+y+'" y2="'+y+'" stroke="#888"/>'
   +'<rect x="'+x(st.q1)+'" y="'+(y-9)+'" width="'+Math.max(1,x(st.q3)-x(st.q1))+'" height="18" fill="#c7d2fe" stroke="#4f46e5" data-t="'+c+': min '+fm(st.min)+', Q1 '+fm(st.q1)+', median '+fm(st.median)+', Q3 '+fm(st.q3)+', max '+fm(st.max)+'"/>'
   +'<line x1="'+x(st.median)+'" x2="'+x(st.median)+'" y1="'+(y-9)+'" y2="'+(y+9)+'" stroke="#4f46e5" stroke-width="2"/>';
 });
 $('#box').innerHTML=s+'</svg><p class="note">各欄位依自己的最大值縮放,不同欄位間不可比較長度。</p>';
 document.querySelectorAll('#box rect').forEach(r=>{r.onmousemove=e=>showTip(e,r.dataset.t);r.onmouseleave=hideTip});
}
${/*
   outc:兩類人數與百分比。
*/''}function outc(){
 const d=data(),n0=d.filter(r=>r[8]===0).length,n1=d.filter(r=>r[8]===1).length,t=n0+n1;
 $('#out').innerHTML='<table><tr><th>Outcome</th><th>n</th><th>%</th></tr><tr><td>0</td><td>'+n0+'</td><td>'+fm(n0/t*100,1)+'</td></tr><tr><td>1(陽性)</td><td>'+n1+'</td><td>'+fm(n1/t*100,1)+'</td></tr></table>';
}
${/*
   cor:相關係數矩陣;顏色越深代表關係越強,藍紫為正、紅為負。
*/''}function cor(){
 const d=data(),k=9;let h='<table><tr><th></th>'+D.cols.map(c=>'<th>'+c.slice(0,8)+'</th>').join('')+'</tr>';
 for(let a=0;a<k;a++){h+='<tr><td>'+D.cols[a]+'</td>';for(let b=0;b<k;b++){
  const p=d.filter(r=>r[a]!==null&&r[b]!==null),n=p.length,ma=p.reduce((s,r)=>s+r[a],0)/n,mb=p.reduce((s,r)=>s+r[b],0)/n;
  let sab=0,saa=0,sbb=0;p.forEach(r=>{sab+=(r[a]-ma)*(r[b]-mb);saa+=(r[a]-ma)**2;sbb+=(r[b]-mb)**2});
  const v=sab/Math.sqrt(saa*sbb),al=Math.abs(v);
  h+='<td style="background:'+(v>=0?'rgba(79,70,229,':'rgba(220,38,38,')+al.toFixed(2)+')">'+fm(v)+'</td>'}h+='</tr>'}
 $('#cor').innerHTML=h+'</table><p class="note">未排除 0 值(原始版);0 代替缺值會影響相關係數。</p>';
}
${/*
   all:任何選項改變時,把所有圖表重畫一次。
*/''}function all(){table();hist();box();outc();cor();$('#binv').textContent=$('#bins').value}
['ver','grp','byout','bins'].forEach(i=>$('#'+i).addEventListener('input',all));
$('#gen').textContent=D.generated;$('#chg').textContent=D.changes;all();
</script></body></html>`;
// 把網頁寫成檔案,最後在畫面印出摘要。
fs.mkdirSync(P('report'),{recursive:true});
fs.writeFileSync(P('report','pima_report.html'), html);
pb.done('HTML 報告完成');
console.log(JSON.stringify({rows:rows.length,changes,specials,zeroInfo,dupRows,nonNum},null,1));
