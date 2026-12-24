// 【這個檔案在做什麼】QC(品質檢查):只看不改,把資料的各種問題寫成一份報告。
// 【為什麼】分析前要先知道資料有什麼毛病,否則結論可能建立在錯誤的數字上。
// 進階 QC(唯讀):檔案格式、型別/精度、臨床合理範圍、跨欄一致性、缺值共現、重複特徵、相關性。
// 用法:node scripts/qc_pima_extended.js [輸入csv] [輸出md]
// 不修改原始資料。臨床合理範圍為本腳本自訂的啟發式門檻(非資料集原文),報告中會標明。
const fs = require('fs');
const path = require('path');
// 進度條。
const { Progress } = require('./progress');

// 決定輸入檔與輸出檔;指令沒有指定時就用預設值(|| 表示「前面沒有就用後面」)。
const ROOT = path.join(__dirname, '..');
const inFile = process.argv[2] || path.join(ROOT, 'pima-indians-diabetes.data.csv');
const _d = new Date(), _p = x => String(x).padStart(2, '0'), stamp = `${_d.getFullYear()}-${_p(_d.getMonth() + 1)}-${_p(_d.getDate())}`;
const outFile = process.argv[3] || path.join(ROOT, 'qc', `qc_raw_extended_${stamp}.md`);

// 欄位名稱;ZERO_IS_MISSING 是「0 代表沒量到」的欄位編號。
const NAMES = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age', 'Outcome'];
const ZERO_IS_MISSING = [1, 2, 3, 4, 5];
// 自訂「生理上可能」寬鬆界線(僅用於非 0 值;不是原文)。
// 自訂的「生理上合理」範圍。不是資料集官方定義,超出只標記、不刪除。
const PLAUSIBLE = {
  Glucose: [40, 400], BloodPressure: [30, 140], SkinThickness: [4, 80],
  Insulin: [1, 900], BMI: [12, 70], Age: [21, 100], Pregnancies: [0, 20],
};
const STEPS = 9;
// 總共 9 個檢查步驟,進度條以此計算。
const pb = new Progress('QC', STEPS);
// L 收集報告的每一行;w 是「寫一行」的簡寫。
const L = [];
const w = (s = '') => L.push(s);
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
// 幾個常用計算:百分比、平均、標準差、百分位數。
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const quantile = (s, q) => { const p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i); };

// 檢查 1:檔案本身。看編碼記號(BOM)、換行格式、空白行、多餘空格、非英數字元。這些常是讀檔出錯的原因。
// 1. 檔案層級
const buf = fs.readFileSync(inFile);
const text = buf.toString('utf8');
const hasBOM = buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF;
const crlf = (text.match(/\r\n/g) || []).length;
const lf = (text.match(/\n/g) || []).length - crlf;
const endsNL = /\n$/.test(text);
const rawLines = text.split(/\r?\n/);
const blank = rawLines.filter(l => l.trim() === '').length - (endsNL ? 1 : 0);
const wsCells = rawLines.filter(l => /\s,|,\s|^\s|\s$/.test(l)).length;
const nonAscii = /[^\x00-\x7F]/.test(text);
pb.tick('檔案格式');

// 檢查 2:切成表格,找出欄數不對或不是數字的格子。
// 2. 解析
const lines = rawLines.filter(l => l.trim() !== '');
const rows = lines.map(l => l.split(','));
const badWidth = rows.filter(r => r.length !== 9).length;
const notNum = [];
const data = rows.map((r, i) => r.map((c, j) => {
  const v = c.trim() === '' ? NaN : Number(c);
  if (!Number.isFinite(v)) notNum.push(`列${i + 1} 欄${j + 1}`);
  return v;
}));
const n = data.length;
pb.tick('解析');

// col:取出某一欄的所有值。
const col = j => data.map(r => r[j]);

// 檢查 3:型別與精度。例如懷孕次數出現小數就代表有問題。
// 3. 型別/精度
const typeRows = NAMES.map((nm, j) => {
  const c = col(j).filter(Number.isFinite);
  const nonInt = c.filter(v => !Number.isInteger(v)).length;
  const dec = Math.max(0, ...rows.map(r => ((r[j].split('.')[1]) || '').length));
  return { nm, nonInt, dec, uniq: new Set(c).size };
});
pb.tick('型別/精度');

// 檢查 4:超出合理範圍的值,並記錄在第幾列。
// 4. 合理範圍(非 0 值)
const rangeRows = [];
const rangeDetail = [];
NAMES.forEach((nm, j) => {
  const b = PLAUSIBLE[nm]; if (!b) return;
  let below = 0, above = 0, zero = 0;
  data.forEach((r, i) => {
    const v = r[j];
    if (v === 0 && ZERO_IS_MISSING.includes(j)) { zero++; return; }
    if (v < b[0]) { below++; rangeDetail.push(`列${i + 1} ${nm}=${v}(< ${b[0]})`); }
    if (v > b[1]) { above++; rangeDetail.push(`列${i + 1} ${nm}=${v}(> ${b[1]})`); }
  });
  const nz = col(j).filter(v => !(v === 0 && ZERO_IS_MISSING.includes(j)));
  rangeRows.push({ nm, lo: b[0], hi: b[1], zero, below, above, min: Math.min(...nz), max: Math.max(...nz) });
});
pb.tick('合理範圍');

// 檢查 5:缺值的型態。一列缺幾欄、哪些欄常一起缺、有病與沒病兩組缺的比例是否不同(差很多代表缺值可能不是隨機的)。
// 5. 缺值(0)分析:每列缺值數、共現
const mi = data.map(r => ZERO_IS_MISSING.filter(j => r[j] === 0));
const perRow = {};
mi.forEach(m => { perRow[m.length] = (perRow[m.length] || 0) + 1; });
const co = {};
ZERO_IS_MISSING.forEach(a => ZERO_IS_MISSING.forEach(b => {
  if (a < b) co[`${NAMES[a]}&${NAMES[b]}`] = data.filter(r => r[a] === 0 && r[b] === 0).length;
}));
const missByOutcome = ZERO_IS_MISSING.map(j => {
  const m0 = data.filter(r => r[8] === 0), m1 = data.filter(r => r[8] === 1);
  return { nm: NAMES[j], r0: m0.filter(r => r[j] === 0).length / m0.length, r1: m1.filter(r => r[j] === 0).length / m1.length };
});
pb.tick('缺值型態');

// 檢查 6:欄位之間是否矛盾,例如懷孕次數和年齡不相稱。
// 6. 跨欄一致性
const consistency = [];
const preg_age = data.map((r, i) => [i, r[0], r[7]]).filter(([, p, a]) => p > a - 12);
consistency.push([`Pregnancies > Age − 12(假設初經 ≥12 歲,啟發式)`, preg_age.length, preg_age.slice(0, 10).map(([i, p, a]) => `列${i + 1}(Preg=${p},Age=${a})`).join('、')]);
const skin0ins0 = data.filter(r => r[3] === 0 && r[4] === 0).length;
const insNoSkin = data.filter(r => r[3] === 0 && r[4] > 0).length;
consistency.push(['SkinThickness=0 但 Insulin>0', insNoSkin, '']);
const highGlucoseNeg = data.filter(r => r[1] >= 200 && r[8] === 0).length;
consistency.push(['Glucose ≥200 但 Outcome=0(臨床上血糖偏高卻為陰性,僅供檢視,不必然是錯誤)', highGlucoseNeg, '']);
const bmi0Skin = data.filter(r => r[5] === 0 && r[3] > 0).length;
consistency.push(['BMI=0 但 SkinThickness>0', bmi0Skin, '']);
const dpfOut = data.filter(r => r[6] <= 0).length;
consistency.push(['DiabetesPedigreeFunction ≤ 0', dpfOut, '']);
pb.tick('跨欄一致性');

// 檢查 7:重複資料。也找「特徵完全相同但答案不同」的矛盾列。
// 7. 重複
const key = r => r.join(',');
const seen = new Map(); let dupFull = 0;
data.forEach((r, i) => { const k = key(r); if (seen.has(k)) dupFull++; else seen.set(k, i); });
const fkey = r => r.slice(0, 8).join(',');
const fmap = new Map(); data.forEach((r, i) => { const k = fkey(r); (fmap.get(k) || fmap.set(k, []).get(k)).push(i); });
const dupFeat = [...fmap.values()].filter(a => a.length > 1);
const conflict = dupFeat.filter(a => new Set(a.map(i => data[i][8])).size > 1);
pb.tick('重複');

// 檢查 8:每欄的分布,以及欄位之間的相關係數。
// 8. 分布與相關(排除疑似缺值的 0)
const dist = NAMES.slice(0, 8).map((nm, j) => {
  const v = col(j).filter(x => !(x === 0 && ZERO_IS_MISSING.includes(j)));
  const s = [...v].sort((a, b) => a - b), m = mean(v), s_ = sd(v);
  const skew = v.reduce((t, x) => t + ((x - m) / s_) ** 3, 0) * v.length / ((v.length - 1) * (v.length - 2));
  const q1 = quantile(s, .25), q3 = quantile(s, .75);
  return { nm, n: v.length, mean: m, sd: s_, min: s[0], q1, med: quantile(s, .5), q3, max: s[s.length - 1], skew };
});
// corr:Pearson 相關係數,只用兩欄都有值的列。
function corr(a, b) {
  const p = a.map((x, i) => [x, b[i]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const ma = mean(p.map(q => q[0])), mb = mean(p.map(q => q[1]));
  let sab = 0, saa = 0, sbb = 0; p.forEach(([x, y]) => { sab += (x - ma) * (y - mb); saa += (x - ma) ** 2; sbb += (y - mb) ** 2; });
  return sab / Math.sqrt(saa * sbb);
}
const cleanCol = j => col(j).map(x => (x === 0 && ZERO_IS_MISSING.includes(j) ? NaN : x));
const corrPairs = [];
for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) corrPairs.push([NAMES[a], NAMES[b], corr(cleanCol(a), cleanCol(b))]);
corrPairs.sort((x, y) => Math.abs(y[2]) - Math.abs(x[2]));
const outCorr = NAMES.slice(0, 8).map((nm, j) => [nm, corr(cleanCol(j), col(8))]);
const out1 = data.filter(r => r[8] === 1).length;
pb.tick('分布/相關');

// 以下把所有結果組成 Markdown 格式的報告(# 是標題,| 用來畫表格)。
// 9. 輸出
w('# Pima 原始資料 進階 QC 報告');
w();
w(`- 產生時間:${stamp} ${_p(_d.getHours())}:${_p(_d.getMinutes())}(本地時間)`);
w(`- 輸入:\`${path.relative(ROOT, inFile)}\`(唯讀,未修改)`);
w('- 腳本:`scripts/qc_pima_extended.js`(補充 `qc/qc_report.md` 未涵蓋的項目)');
w('- 「合理範圍」門檻是本腳本自訂的寬鬆啟發式,**不是資料集原文**;超出者僅標記待人工判斷,未刪改。');
w();
w('## 1. 檔案格式');
w('| 項目 | 結果 |'); w('|---|---|');
w(`| 位元組數 | ${buf.length} |`);
w(`| UTF-8 BOM | ${hasBOM ? '有' : '無'} |`);
w(`| 換行 | CRLF ${crlf}、LF ${lf}、結尾換行 ${endsNL ? '有' : '無'} |`);
w(`| 資料列數 | ${n} |`);
w(`| 空白行 | ${blank} |`);
w(`| 儲存格前後含空白的列 | ${wsCells} |`);
w(`| 非 ASCII 字元 | ${nonAscii ? '有' : '無'} |`);
w(`| 欄位數≠9 的列 | ${badWidth} |`);
w(`| 空白/非數值儲存格 | ${notNum.length}${notNum.length ? '(' + notNum.slice(0, 5).join('、') + ')' : ''} |`);
w();
w('## 2. 型別與精度');
w('| 欄位 | 非整數筆數 | 最大小數位數 | 相異值個數 |'); w('|---|---|---|---|');
typeRows.forEach(t => w(`| ${t.nm} | ${t.nonInt} | ${t.dec} | ${t.uniq} |`));
w();
w('預期:除 BMI、DiabetesPedigreeFunction 外皆為整數(推論,原文只標 real)。');
w();
w('## 3. 臨床合理範圍(非 0 值;自訂門檻)');
w('| 欄位 | 門檻 | 疑似缺值(0) | 低於門檻 | 高於門檻 | 非 0 實際 min | 非 0 實際 max |'); w('|---|---|---|---|---|---|---|');
rangeRows.forEach(r => w(`| ${r.nm} | ${r.lo} – ${r.hi} | ${r.zero} | ${r.below} | ${r.above} | ${r.min} | ${r.max} |`));
w();
if (rangeDetail.length) { w('超出門檻的列(最多列 30 筆):'); rangeDetail.slice(0, 30).forEach(d => w(`- ${d}`)); } else w('沒有非 0 值超出自訂門檻。');
w();
w('## 4. 隱性缺值(0)型態');
w('每列疑似缺值欄位數(只算 Glucose、BloodPressure、SkinThickness、Insulin、BMI):');
w('| 缺值欄位數 | 列數 | 比例 |'); w('|---|---|---|');
Object.keys(perRow).sort().forEach(k => w(`| ${k} | ${perRow[k]} | ${pct(perRow[k], n)} |`));
w();
w('兩兩共同缺值(同一列同時為 0):');
w('| 組合 | 列數 |'); w('|---|---|');
Object.entries(co).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => w(`| ${k} | ${v} |`));
w();
w('各欄在 Outcome 0 / 1 之中的缺值比例(若差異大,缺值可能非隨機,補值需謹慎):');
w('| 欄位 | Outcome=0 缺值率 | Outcome=1 缺值率 |'); w('|---|---|---|');
missByOutcome.forEach(m => w(`| ${m.nm} | ${(m.r0 * 100).toFixed(1)}% | ${(m.r1 * 100).toFixed(1)}% |`));
w();
w('## 5. 跨欄一致性');
w('| 檢查 | 筆數 | 備註 |'); w('|---|---|---|');
consistency.forEach(c => w(`| ${c[0]} | ${c[1]} | ${c[2]} |`));
w(`| SkinThickness=0 且 Insulin=0(共同缺值) | ${skin0ins0} | |`);
w();
w('## 6. 重複');
w(`- 完全重複列:${dupFull}`);
w(`- 8 個特徵相同的列群(不含 Outcome):${dupFeat.length} 群`);
w(`- 其中特徵相同但 Outcome 不同(標籤衝突):${conflict.length} 群`);
w();
w('## 7. 分布(已排除疑似缺值的 0)');
w('| 欄位 | n | mean | sd | min | Q1 | median | Q3 | max | 偏度 |'); w('|---|---|---|---|---|---|---|---|---|---|');
dist.forEach(d => w(`| ${d.nm} | ${d.n} | ${d.mean.toFixed(2)} | ${d.sd.toFixed(2)} | ${d.min} | ${d.q1} | ${d.med} | ${d.q3} | ${d.max} | ${d.skew.toFixed(2)} |`));
w();
w('偏度絕對值 >1 表示明顯右/左偏,建模時可考慮轉換。');
w();
w('## 8. 相關性(Pearson,成對排除疑似缺值)');
w('與 Outcome:'); w('| 欄位 | r |'); w('|---|---|');
outCorr.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).forEach(([k, v]) => w(`| ${k} | ${v.toFixed(3)} |`));
w();
w('特徵間絕對值最高前 5 組(共線性檢查):'); w('| 欄位 A | 欄位 B | r |'); w('|---|---|---|');
corrPairs.slice(0, 5).forEach(([a, b, r]) => w(`| ${a} | ${b} | ${r.toFixed(3)} |`));
w();
w('## 9. 類別平衡');
w(`- Outcome=1:${out1}(${pct(out1, n)});Outcome=0:${n - out1}(${pct(n - out1, n)})。比例約 1:${((n - out1) / out1).toFixed(2)},建模時需考慮不平衡(分層切分、評估用 AUC/PR 等)。`);
pb.done('寫出報告');

// 寫出報告檔。
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, L.join('\n') + '\n');
console.log('輸出:' + outFile);
