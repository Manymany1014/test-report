// 【這個檔案在做什麼】讀「原始、清理、補值」三個版本的資料,做出一個可以用瀏覽器開的互動統計報告,並另存三個統計表 CSV。
// 【怎麼運作】版面和畫圖的程式寫在 report_all_template.html;本檔負責把資料塞進那個範本。
// 【怎麼執行】node scripts/build_report_all.js
// 產生互動式描述性統計報告(涵蓋原始/清理/補值三個版本):node scripts/build_report_all.js
// 唯讀三個 CSV,輸出 report/pima_report_all.html(單一檔案,資料內嵌,無外部相依)。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Progress } = require('./progress');
const R = path.join(__dirname, '..');
// 欄位的英文名稱與中文說明,順序要和資料檔相同。
const NAMES = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age', 'Outcome'];
const ZH = ['懷孕次數', '口服葡萄糖耐受試驗 2 小時血漿葡萄糖', '舒張壓 mm Hg', '三頭肌皮褶厚度 mm', '2 小時血清胰島素 mu U/ml', 'BMI kg/m²', '糖尿病家族函數', '年齡(歲)', '糖尿病陽性(1=是)'];
const pb = new Progress('建置報告', 6);
// load:讀一個 CSV,轉成「數字的二維表格」。header=true 表示第一行是標題,要先拿掉。
function load(file, header) {
  const lines = fs.readFileSync(path.join(R, file), 'utf8').split(/\r?\n/).filter(l => l.trim() !== '');
  if (header) { if (lines[0].split(',').join() !== NAMES.join()) throw new Error(file + ' 表頭與預期不符'); lines.shift(); }
  // 逐列檢查欄數;空白格轉成 null(代表缺值);不是數字就中止。
  return lines.map((l, i) => { const c = l.split(','); if (c.length !== 9) throw new Error(`${file} 第 ${i + 1} 筆欄位數 ${c.length}`);
    return c.map(x => { if (x.trim() === '') return null; const v = Number(x); if (!Number.isFinite(v)) throw new Error(`${file} 第 ${i + 1} 筆非數值`); return v; }); });
}
// 讀原始檔的位元組,稍後用來算指紋,寫進報告讓讀者查證。
const rawBuf = fs.readFileSync(path.join(R, 'pima-indians-diabetes.data.csv'));
const raw = load('pima-indians-diabetes.data.csv', false); pb.tick('原始檔');
const clean = load('pima-indians-diabetes.clean.csv', true); pb.tick('清理版');
const imputed = load('pima-indians-diabetes.imputed.csv', true); pb.tick('補值版');
// 三個版本的列數必須一樣,否則無法互相比較。
if (!(raw.length === clean.length && clean.length === imputed.length)) throw new Error('三檔列數不一致');
const d = new Date(), p = x => String(x).padStart(2, '0');
// 把所有要放進網頁的資料打包成一個物件。
const data = { names: NAMES, zh: ZH, raw, clean, imputed, meta: { rows: raw.length, generated: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`, sha_raw: crypto.createHash('sha256').update(rawBuf).digest('hex') } };
pb.tick('組裝資料');
// 讀取網頁範本。
const tpl = fs.readFileSync(path.join(__dirname, 'report_all_template.html'), 'utf8');
// 把範本裡預留的位置換成實際資料。把 < 換成 \u003c 是安全措施,避免資料內容被瀏覽器當成網頁標籤。
const html = tpl.replace('__DATA__', () => JSON.stringify(data).replace(/</g, '\\u003c'));
fs.mkdirSync(path.join(R, 'report'), { recursive: true });
const out = path.join(R, 'report', 'pima_report_all.html');
// 寫出最後的單一 HTML 檔。資料都包在裡面,所以離線也能開。
fs.writeFileSync(out, html); pb.tick('HTML');
// 報告用到的資料表,一併輸出為 CSV 放在 report/
// 以下另外算統計表。views 是四種「看資料的角度」,其中第二種是把五個欄位的 0 當缺值。
const views = { raw: ['原始檔(0 原樣)', raw], raw_zero_as_missing: ['原始檔(5 欄的 0 視為缺值)', raw.map(r => r.map((v, j) => ([1, 2, 3, 4, 5].includes(j) && v === 0) ? null : v))], clean: ['清理版 clean.csv', clean], imputed: ['補值版 imputed.csv', imputed] };
// mean=平均;qt=百分位數(例如 0.5 就是中位數);sd=標準差(資料分散程度)。
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const qt = (s, p) => { const k = (s.length - 1) * p, i = Math.floor(k); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (k - i); };
const sd = a => Math.sqrt(a.reduce((t, x) => t + (x - mean(a)) ** 2, 0) / (a.length - 1));
// st:算一欄的 筆數、0 的個數、平均、標準差、最小、Q1、中位數、Q3、最大、偏度(分布歪斜程度)。
function st(v) { const n = v.length, s = [...v].sort((a, b) => a - b), m = mean(v), d = sd(v);
  const sk = v.reduce((t, x) => t + ((x - m) / d) ** 3, 0) * n / ((n - 1) * (n - 2));
  return [n, v.filter(x => x === 0).length, m, d, s[0], qt(s, .25), qt(s, .5), qt(s, .75), s[n - 1], sk]; }
const r6 = x => (typeof x === 'number' && !Number.isInteger(x)) ? +x.toFixed(6) : x;
// csv:把表格轉成 CSV 文字。開頭的 \uFEFF 讓 Excel 正確辨認中文。
const csv = rows => '\uFEFF' + rows.map(r => r.map(r6).join(',')).join('\n') + '\n';
const rep = path.join(R, 'report');
// 三張表:A=描述性統計,C=欄位兩兩相關,G=依有無糖尿病分組比較。
let A = [['version', 'column', 'n', 'missing', 'zeros', 'mean', 'sd', 'min', 'q1', 'median', 'q3', 'max', 'skewness']];
let C = [['version', 'col_a', 'col_b', 'pearson_r', 'n_pairs']];
for (const [k, [, rows]] of Object.entries(views)) {
  NAMES.forEach((nm, j) => { const v = rows.map(r => r[j]).filter(x => x != null); const t = st(v); A.push([k, nm, t[0], rows.length - t[0], ...t.slice(1)]); });
  // Pearson 相關係數 r:介於 -1 到 1,越接近 ±1 代表兩欄越一起變動。只用兩欄都有值的列。
  for (let a = 0; a < 9; a++) for (let b = a + 1; b < 9; b++) { const p = rows.filter(r => r[a] != null && r[b] != null), xa = p.map(r => r[a]), xb = p.map(r => r[b]), ma = mean(xa), mb = mean(xb);
    let sab = 0, saa = 0, sbb = 0; p.forEach((r, i) => { sab += (xa[i] - ma) * (xb[i] - mb); saa += (xa[i] - ma) ** 2; sbb += (xb[i] - mb) ** 2; });
    C.push([k, NAMES[a], NAMES[b], sab / Math.sqrt(saa * sbb), p.length]); }
}
let G = [['version', 'column', 'n_outcome0', 'n_outcome1', 'mean_outcome0', 'mean_outcome1', 'sd_outcome0', 'sd_outcome1', 'diff_1_minus_0', 'cohens_d']];
for (const [k, [, rows]] of Object.entries(views)) for (let j = 0; j < 8; j++) {
  const a = rows.filter(r => r[8] === 0).map(r => r[j]).filter(x => x != null), b = rows.filter(r => r[8] === 1).map(r => r[j]).filter(x => x != null);
  // Cohen's d:兩組平均相差幾個標準差。用來比較不同單位欄位的差異大小。
  const ps = Math.sqrt(((a.length - 1) * sd(a) ** 2 + (b.length - 1) * sd(b) ** 2) / (a.length + b.length - 2));
  G.push([k, NAMES[j], a.length, b.length, mean(a), mean(b), sd(a), sd(b), mean(b) - mean(a), (mean(b) - mean(a)) / ps]); }
// 把三張表寫成檔案。
fs.writeFileSync(path.join(rep, 'pima_report_all_stats.csv'), csv(A));
fs.writeFileSync(path.join(rep, 'pima_report_all_corr.csv'), csv(C));
fs.writeFileSync(path.join(rep, 'pima_report_all_group_compare.csv'), csv(G));
pb.done('寫出');
console.log(out, (html.length / 1024).toFixed(0) + ' KB');
console.log('另輸出:report/pima_report_all_stats.csv、_corr.csv、_group_compare.csv');
