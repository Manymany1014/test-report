// 【這個檔案在做什麼】把 QC 結果做成一個好讀的網頁(report/pima_qc_report.html)。
// 【關鍵設計】數字直接從原始檔重新計算,不用手抄;再和先前的文字版報告核對,不一致就停止,避免網頁寫錯數字。
// 產生 QC 網頁版(單一 HTML,離線可開)。用法:node scripts/build_qc_report.js
// 輸入:pima-indians-diabetes.data.csv(唯讀);輸出:report/pima_qc_report.html
// 數字由原始檔直接計算,並與既有 QC 報告(qc/*.md)的關鍵值核對,不一致即中止。
// 借用工具:讀寫檔、路徑、指紋、進度條。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Progress } = require('./progress');
const pb = new Progress('QC 網頁', 5);
const root = path.resolve(__dirname, '..'), P = (...a) => path.join(root, ...a);

// 讀原始檔並確認指紋,確保分析的是同一份資料。
const buf = fs.readFileSync(P('pima-indians-diabetes.data.csv'));
const sha = crypto.createHash('sha256').update(buf).digest('hex');
if (sha !== '6bfe5d0f379d17a0e0819b996407e3c09bf80febd4287f2ed212190dfff154af') throw new Error('原始檔 SHA-256 與 QC 報告記載不同:' + sha);
const text = buf.toString('utf8');
// 切成表格並轉成數字。
const rows = text.split(/\r?\n/).filter(l => l.trim()).map(l => l.split(','));
const data = rows.map(r => r.map(c => c.trim() === '' ? NaN : Number(c)));
const N = data.length;
pb.tick('讀取原始檔');

// 欄位名稱,以及「0 視為缺值」的欄位編號。
const NAMES = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age'];
const ZERO = [1, 2, 3, 4, 5];
// 基本統計工具:總和、平均、標準差、百分位數。
const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
const quant = (s, q) => { const p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i); };
const isZeroMiss = (v, j) => v === 0 && ZERO.includes(j);
// 逐欄算好所有統計量,存在 stats 備用。IQR 法:超出 Q1-1.5×IQR 或 Q3+1.5×IQR 的算離群值。
const stats = NAMES.map((name, j) => {
  const all = data.map(r => r[j]), v = all.filter(x => !isZeroMiss(x, j)).sort((a, b) => a - b);
  const m = mean(v), s = sd(v), n = v.length, q1 = quant(v, .25), q3 = quant(v, .75), lo = q1 - 1.5 * (q3 - q1), hi = q3 + 1.5 * (q3 - q1);
  return { name, j, v, n, zero: all.filter(x => x === 0).length, mean: m, sd: s, min: v[0], q1, med: quant(v, .5), q3, max: v[n - 1],
    skew: sum(v.map(x => ((x - m) / s) ** 3)) * n / ((n - 1) * (n - 2)), iqrOut: v.filter(x => x < lo || x > hi).length };
});
// 計算類別人數、每列缺幾欄、兩組缺值率。
const y = data.map(r => r[8]);
const pos = y.filter(v => v === 1).length;
const perRow = [0, 0, 0, 0, 0, 0];
data.forEach(r => perRow[ZERO.filter(j => r[j] === 0).length]++);
const byOutcome = j => [0, 1].map(c => { const g = data.filter(r => r[8] === c); return g.filter(r => r[j] === 0).length / g.length; });
// corr:相關係數。
function corr(a, b) {
  const p = data.filter(r => !isZeroMiss(r[a], a) && !isZeroMiss(r[b], b));
  const ma = mean(p.map(r => r[a])), mb = mean(p.map(r => r[b]));
  let ab = 0, aa = 0, bb = 0; p.forEach(r => { const x = r[a] - ma, z = r[b] - mb; ab += x * z; aa += x * x; bb += z * z; });
  return ab / Math.sqrt(aa * bb);
}
const outCorr = NAMES.map((n, j) => [n, corr(j, 8)]).sort((a, b) => b[1] - a[1]);
const pairs = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) pairs.push([NAMES[a], NAMES[b], corr(a, b)]);
pairs.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
// 自訂的生理合理範圍,找出需要人工複核的值。
const PLAUSIBLE = { Pregnancies: [0, 20], Glucose: [40, 400], BloodPressure: [30, 140], SkinThickness: [4, 80], Insulin: [1, 900], BMI: [12, 70], Age: [21, 100] };
const flagged = [];
data.forEach((r, i) => NAMES.forEach((nm, j) => { const b = PLAUSIBLE[nm]; if (b && !isZeroMiss(r[j], j) && (r[j] < b[0] || r[j] > b[1])) flagged.push([i + 1, nm, r[j], `${b[0]}–${b[1]}`]); }));
// 結構檢查:欄數、非數字、重複列、答案矛盾。
const badWidth = rows.filter(r => r.length !== 9).length, notNum = data.flat().filter(v => !Number.isFinite(v)).length;
const dupFull = N - new Set(data.map(r => r.join())).size;
const featMap = new Map(); data.forEach(r => { const k = r.slice(0, 8).join(); featMap.set(k, (featMap.get(k) || new Set()).add(r[8])); });
const conflict = [...featMap.values()].filter(s => s.size > 1).length;
pb.tick('計算');

// expect:把算出的值和既有報告的值對照,不同就丟出錯誤。這是「自我檢查」。
const expect = (label, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`與既有 QC 報告不符:${label} ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`); };
expect('0 的筆數', ZERO.map(j => stats[j].zero), [5, 35, 227, 374, 11]);
expect('每列缺值數', perRow.slice(0, 5), [392, 142, 199, 28, 7]);
expect('IQR 離群', stats.map(s => s.iqrOut), [4, 0, 14, 3, 24, 8, 29, 9]);
expect('待複核列', flagged.map(f => f.slice(0, 3)), [[580, 'SkinThickness', 99], [598, 'BloodPressure', 24]]);
expect('類別', [N - pos, pos], [500, 268]);
expect('Glucose 相關', corr(1, 8).toFixed(3), '0.495');
pb.tick('與既有報告核對');

// 以下是產生網頁片段的小工具:百分比、數字格式、表格、橫條。
const pct = x => (100 * x).toFixed(1) + '%';
const f = (x, d = 2) => Number(x.toFixed(d)).toString();
const table = (head, body, cls = '') => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const bar = (frac, cls, label) => `<div class="hbar"><span class="track"><i class="${cls}" style="width:${(100 * frac).toFixed(1)}%"></i></span><b>${label}</b></div>`;

// histogram 用 SVG(以文字描述的向量圖)畫直方圖:把數值分成一段一段,長條高度代表筆數。
// 直方圖:非缺值分布用藍色;該欄的 0(疑似缺值)在左側獨立一根警示色長條,兩者同一個筆數刻度。
function histogram(s) {
  const integerCol = s.v.every(Number.isInteger), range = s.max - s.min;
  const k = 24, step = integerCol ? Math.max(1, Math.ceil((range + 1) / k)) : range / k;
  const bins = integerCol ? Math.ceil((range + 1) / step) : k;
  const count = new Array(bins).fill(0);
  s.v.forEach(x => count[Math.min(bins - 1, Math.floor((x - s.min) / step))]++);
  const miss = ZERO.includes(s.j) ? s.zero : 0;
  const top = Math.max(miss, ...count), W = 320, H = 130, base = 108, left = 46, bw = (W - left - 4) / bins;
  const rect = (x, w, c, cls, tip) => { if (!c) return ''; const h = Math.max(2, c / top * 92); return `<rect class="${cls}" x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"/><rect class="hit" x="${x.toFixed(1)}" y="12" width="${w.toFixed(1)}" height="${base - 12}" data-tip="${tip}"/>`; };
  const digits = s.name === 'DiabetesPedigreeFunction' ? 2 : 1;
  let g = `<line class="axis" x1="0" x2="${W}" y1="${base}" y2="${base}"/>`;
  if (miss) g += rect(6, 20, miss, 'miss', `值為 0(疑似缺值):${miss} 筆`) + `<text x="16" y="122" text-anchor="middle">0</text>`;
  count.forEach((c, i) => {
    const a = s.min + i * step, b = integerCol ? a + step - 1 : a + step;
    const label = integerCol ? (step === 1 ? `${a}` : `${a}–${b}`) : `${f(a, digits)}–${f(b, digits)}`;
    g += rect(left + i * bw, Math.max(1, bw - 2), c, 'obs', `${label}:${c} 筆`);
  });
  g += `<text x="${left}" y="122">${s.min}</text><text x="${W - 4}" y="122" text-anchor="end">${s.max}</text><text x="0" y="9">最高 ${top} 筆</text>`;
  return `<figure><figcaption><code>${s.name}</code><span>${miss ? `<em>⚠ ${miss} 筆為 0</em> · ` : ''}n=${s.n}</span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${s.name} 分布">${g}</svg></figure>`;
}

const zeroOrder = [4, 3, 2, 5, 1];
const zeroCells = sum(ZERO.map(j => stats[j].zero));
// 以下整段反引號字串就是網頁本身:style 控制外觀,main 是內容,script 是滑鼠提示的互動。
// 其中 ${ } 的位置會被換成上面算好的數字。
const html = `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pima 原始資料 QC 報告</title>
<meta name="claude:search" content="Pima Indians Diabetes 原始資料的品質檢查(QC)報告網頁。呈現結構檢查、以 0 代替的缺值、數值範圍與離群值、各欄直方圖、相關性與類別比例。以表格和長條圖閱讀,滑過長條可看筆數。">
${/*
   【網頁外觀(CSS)】每一行是「選到哪些元素 { 給它什麼樣式 }」。開頭的 --名稱 是可重複使用的顏色設定,深色模式只要換掉它們。
*/''}<style>
/* 版面:單欄報告;結論與四個關鍵數字在前,缺值為主角,其後為細節表格 */
:root{color-scheme:light;--bg:#f6f8f8;--card:#fff;--ink:#17252a;--muted:#586a70;--line:#dce4e6;--obs:#257de0;--miss:#fbb315;--miss-ink:#805500;
--body:system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif;--mono:ui-monospace,Consolas,monospace}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){color-scheme:dark;--bg:#111516;--card:#191919;--ink:#eef2f3;--muted:#9fadb1;--line:#313a3d;--obs:#338ced;--miss-ink:#fbb315}}
:root[data-theme="dark"]{color-scheme:dark;--bg:#111516;--card:#191919;--ink:#eef2f3;--muted:#9fadb1;--line:#313a3d;--obs:#338ced;--miss-ink:#fbb315}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 var(--body);font-variant-numeric:tabular-nums}
main{max-width:920px;margin:0 auto;padding:32px 16px 56px}
h1{font-size:28px;margin:0 0 4px;text-wrap:balance}h2{font-size:19px;margin:36px 0 10px}
p{max-width:65ch;margin:6px 0}.meta,.note{color:var(--muted);font-size:13px}
code{font-family:var(--mono);font-size:.92em}
.lead{border-left:4px solid var(--miss);background:var(--card);padding:12px 16px;margin:20px 0}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:12px 14px}
.tile b{display:block;font-size:28px;line-height:1.2}.tile span{color:var(--muted);font-size:13px}
.scroll{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:6px}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{padding:7px 12px;text-align:right;border-bottom:1px solid var(--line);white-space:nowrap}
th:first-child,td:first-child{text-align:left}th{color:var(--muted);font-weight:600;font-size:13px}
tbody tr:last-child td{border-bottom:0}
.hbar{display:flex;align-items:center;gap:8px;min-width:190px}.track{flex:1;height:10px;display:block}
.track i{display:block;height:100%;border-radius:0 4px 4px 0}.hbar b{font-weight:500;min-width:48px}
i.obs{background:var(--obs)}i.miss{background:var(--miss)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:12px}
figure{margin:0;background:var(--card);border:1px solid var(--line);border-radius:6px;padding:10px 12px}
figcaption{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;font-size:13px;color:var(--muted)}
figcaption code{color:var(--ink)}figcaption em{color:var(--miss-ink);font-style:normal;font-weight:600}
svg{width:100%;height:auto;display:block}svg text{fill:var(--muted);font:10px var(--body)}
rect.obs{fill:var(--obs)}rect.miss{fill:var(--miss)}rect.hit{fill:transparent}rect.hit:hover{fill:var(--ink);opacity:.08}.axis{stroke:var(--line)}
#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--card);padding:4px 8px;border-radius:4px;font-size:12px;display:none;z-index:2}
</style>
</head>
<body>
${/*
   【網頁內容(HTML)】h1、h2 是標題,p 是段落,table 是表格。
*/''}<main>
<h1>Pima 原始資料 QC 報告</h1>
<p class="meta">檔案 <code>pima-indians-diabetes.data.csv</code> · ${N} 列 × 9 欄 · SHA-256 <code>${sha.slice(0, 8)}…${sha.slice(-5)}</code> · 只讀取,未修改</p>
<div class="lead"><strong>檔案格式乾淨,沒有空白儲存格;主要問題是多個欄位用 0 代替缺值。</strong><br>「0 代表缺值」是依生理常理的判斷,資料集原文寫的是沒有缺值。</div>
<div class="tiles">
<div class="tile"><b>${zeroCells}</b><span>疑似缺值儲存格(5 個欄位)</span></div>
<div class="tile"><b>${perRow[0]}</b><span>列在這 5 欄完全沒有 0(${pct(perRow[0] / N)})</span></div>
<div class="tile"><b>${flagged.length}</b><span>筆數值超出自訂生理門檻,待人工複核</span></div>
<div class="tile"><b>${pct(pos / N)}</b><span>Outcome=1(${pos} 筆;Outcome=0 有 ${N - pos} 筆)</span></div>
</div>

<h2>疑似缺值(值為 0)</h2>
${table(['欄位', '比例(全部列)', '筆數', 'Outcome=0 缺值率', 'Outcome=1 缺值率'], zeroOrder.map(j => { const b = byOutcome(j); return [`<code>${NAMES[j]}</code>`, bar(stats[j].zero / N, 'miss', pct(stats[j].zero / N)), stats[j].zero, pct(b[0]), pct(b[1])]; }))}
<p class="note"><code>SkinThickness</code> 為 0 的 ${stats[3].zero} 列,<code>Insulin</code> 也全是 0。<code>Pregnancies</code> 的 0(${stats[0].zero} 筆)是合理值。兩組缺值率只比較比例,未做統計檢定。</p>
<h2>每一列缺了幾欄</h2>
${table(['缺值欄位數', '比例', '列數'], perRow.slice(0, 5).map((c, k) => [`${k} 欄`, bar(c / N, 'obs', pct(c / N)), c]))}

<h2>各欄分布</h2>
<p class="note">藍色是觀察值;黃色是值為 0 的疑似缺值,獨立畫在左側。每張圖的高度刻度各自獨立。滑過長條可看筆數。</p>
<div class="grid">${stats.map(histogram).join('')}</div>
<h2>描述性統計(已排除疑似缺值)</h2>
${table(['欄位', 'n', 'mean', 'sd', 'min', 'Q1', 'median', 'Q3', 'max', '偏度'], stats.map(s => [`<code>${s.name}</code>`, s.n, f(s.mean), f(s.sd), s.min, f(s.q1, 5), f(s.med, 5), f(s.q3, 5), s.max, s.skew.toFixed(2)]))}

<h2>範圍與離群值</h2>
<p>所有值都在資料集原文範圍內。原文下限包含 0,所以 0 不會被判為超出。</p>
${table(['列號', '欄位', '值', '自訂門檻(非原文)'], flagged.map(r => [r[0], `<code>${r[1]}</code>`, r[2], r[3]]))}
<p class="note">IQR 法(1.5×IQR)的離群筆數,僅供參考:</p>
${table(['欄位', '離群筆數'], [...stats].sort((a, b) => b.iqrOut - a.iqrOut).map(s => [`<code>${s.name}</code>`, s.iqrOut]))}

<h2>相關性(Pearson,成對排除疑似缺值)</h2>
${table(['欄位', '與 Outcome 的相關', 'r'], outCorr.map(([n, r]) => [`<code>${n}</code>`, bar(Math.abs(r), 'obs', ''), r.toFixed(3)]))}
<p class="note">特徵之間絕對值最高的 5 組:</p>
${table(['欄位 A', '欄位 B', 'r'], pairs.slice(0, 5).map(p => [`<code>${p[0]}</code>`, `<code>${p[1]}</code>`, p[2].toFixed(3)]))}

<h2>結構與格式</h2>
${table(['檢查', '結果'], [['欄位數不是 9 的列', badWidth], ['空白或非數值儲存格', notNum], ['完全重複的列', dupFull], ['特徵相同但 Outcome 不同的群', conflict], ['UTF-8 BOM', buf[0] === 0xEF ? '有' : '無'], ['非 ASCII 字元', /[^\x00-\x7F]/.test(text) ? '有' : '無']])}

<h2>限制</h2>
<p>這份只檢查原始檔,清理版與補值版沒有做過同樣的 QC。缺值是否隨機沒有做統計檢定。生理門檻是自訂的寬鬆啟發式。</p>
<p class="note">資料來源:KEEL Pima Indians Diabetes。產生腳本 <code>scripts/build_qc_report.js</code>;文字版見 <code>qc/</code>。</p>
</main>
<div id="tip"></div>
${/*
   【互動】滑鼠移到長條上時,顯示筆數的小框。
*/''}<script>
const tip=document.getElementById('tip');
function show(e){const t=e.target.dataset&&e.target.dataset.tip;if(!t){tip.style.display='none';return;}tip.textContent=t;tip.style.display='block';
tip.style.left=Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8)+'px';tip.style.top=Math.max(8,e.clientY-32)+'px';}
addEventListener('pointermove',show);addEventListener('pointerdown',show);addEventListener('scroll',()=>tip.style.display='none');
</script>
</body>
</html>
`;
pb.tick('組版');
// 建立資料夾(若不存在),寫出網頁。
fs.mkdirSync(P('report'), { recursive: true });
fs.writeFileSync(P('report', 'pima_qc_report.html'), html);
pb.done('寫出 report/pima_qc_report.html');
