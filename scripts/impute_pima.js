// 【這個檔案在做什麼】「補值」:把缺掉的格子填上合理的估計值。autoresearch 反覆改良的就是這個檔案。
// 【為什麼要補】很多分析方法不能有空格;直接刪掉有缺值的列,會損失將近一半的資料。
// 【兩種補法】
//   1. 缺很少的欄位:填中位數(排序後中間那個值)。簡單,且不受極端值影響。
//   2. 缺很多的 SkinThickness、Insulin:用 MICE,也就是「用其他欄位來推估這一欄」,重複很多次再平均。
// 【重要】補出來的是推估值,不是真的量到的數字。
// Pima 補值:少量缺值用中位數;SkinThickness / Insulin 用 MICE(鏈式迴歸多重插補)
// 用法(專案根目錄): node scripts/impute_pima.js
// 輸入: pima-indians-diabetes.clean.csv(唯讀);輸出: pima-indians-diabetes.imputed.csv + qc/cleaning_log/*_impute.md
// 借用工具:fs 讀寫檔案、path 組路徑。P(...) 是「從專案根目錄出發找檔案」的簡寫。
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), P = (...a) => path.join(root, ...a);
// COLS=全部欄位;ZERO_AS_MISSING=這些欄位的 0 在生理上不可能,視為缺值。
// MEDIAN_COLS=用中位數補;MICE_COLS=用 MICE 補。
const COLS = ['Pregnancies','Glucose','BloodPressure','SkinThickness','Insulin','BMI','DiabetesPedigreeFunction','Age','Outcome'];
const ZERO_AS_MISSING = ['Glucose','BloodPressure','SkinThickness','Insulin','BMI'];
const MEDIAN_COLS = ['Glucose','BloodPressure','BMI','Age']; // Age:clean.csv 中 1 格(81)已為 missing
const MICE_COLS = ['SkinThickness','Insulin'];
// PRED=拿來推估的欄位(前 8 欄)。
// 【為什麼不含 Outcome】Outcome 是「有沒有糖尿病」的答案。拿答案補值,之後用這份資料預測糖尿病就等於作弊。
const PRED = COLS.slice(0, 8);            // 預測變數不含 Outcome,避免用答案補值
// M=做幾份補值再平均(越多,隨機造成的誤差越小);ITERS=每份重複修正幾輪;
// SEED=亂數種子,固定它,每次執行結果才會一樣(可重現)。
const M = 50, ITERS = 10, SEED = 20261217;
// idx:由欄位名稱查出它是第幾欄。
const idx = c => COLS.indexOf(c);
const { Progress } = require('./progress');
const pb = new Progress('補值', 3 + M * ITERS); // 讀取、中位數、寫檔各 1 步 + MICE 每份每輪 1 步

// 以下是幾個自製的數學小工具(因為本機不能用 Python 的現成套件)。
// ---------- 工具 ----------
// rng:用種子產生一串「看起來隨機、但可重現」的 0~1 亂數。裡面的運算是固定公式,不需要看懂。
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// normal:把均勻亂數轉成常態分布(鐘形)亂數。
function normal(r) { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
// median=中位數。
function median(a) { const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; }
// mean=平均。
function mean(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
// solveInv:求反矩陣,解迴歸方程式時需要。
function solveInv(A) { // Gauss-Jordan 反矩陣
  const n = A.length, B = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => +(i === j))]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(B[k][i]) > Math.abs(B[p][i])) p = k;
    [B[i], B[p]] = [B[p], B[i]]; const d = B[i][i]; if (Math.abs(d) < 1e-12) throw new Error('奇異矩陣');
    for (let j = 0; j < 2 * n; j++) B[i][j] /= d;
    for (let k = 0; k < n; k++) if (k !== i) { const f = B[k][i]; if (f) for (let j = 0; j < 2 * n; j++) B[k][j] -= f * B[i][j]; }
  }
  return B.map(r => r.slice(n));
}
// chol:矩陣的「開根號」,用來產生彼此有關聯的亂數。
function chol(A) { const n = A.length, L = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j]; } return L; }

// ---------- 讀取 ----------
// 讀入清理版資料,切成一列一列。
const lines = fs.readFileSync(P('pima-indians-diabetes.clean.csv'), 'utf8').trim().split(/\r?\n/);
if (lines[0] !== COLS.join(',')) throw new Error('表頭不符');
// 轉成數字;空白記成 NaN(Not a Number,代表缺值)。
const raw = lines.slice(1).map(l => l.split(',').map(x => x === '' ? NaN : Number(x)));
const N = raw.length;
// 複製一份來修改,保留原本的 raw 不動。
const base = raw.map(r => r.slice());
// 記下每欄原本缺幾格(寫紀錄用)。
const missBefore = {}; COLS.forEach((c, j) => missBefore[c] = base.filter(r => Number.isNaN(r[j])).length);
// 把不可能的 0 改成缺值。
for (const c of ZERO_AS_MISSING) base.forEach(r => { if (r[idx(c)] === 0) r[idx(c)] = NaN; });
const missAfter = {}; COLS.forEach((c, j) => missAfter[c] = base.filter(r => Number.isNaN(r[j])).length);
// 記下補值前的平均,之後可以比較補值有沒有讓平均跑掉。
const obsMean = {}; COLS.forEach((c, j) => obsMean[c] = mean(base.map(r => r[j]).filter(x => !Number.isNaN(x))));
pb.tick('讀取 clean.csv');

// ---------- 1. 中位數 ----------
// 步驟 1:中位數補值。先用有值的格子算中位數,再填進缺的格子。
const medians = {};
for (const c of MEDIAN_COLS) { const j = idx(c); medians[c] = median(base.map(r => r[j]).filter(x => !Number.isNaN(x))); base.forEach(r => { if (Number.isNaN(r[j])) r[j] = medians[c]; }); }

pb.tick('中位數補值');
// 步驟 2:MICE。
// 「線性迴歸」:找出一組權重,讓「各欄位乘上權重再相加」盡量接近要推估的值。
// 流程:先暫時填中位數 → 用其他欄推估 SkinThickness → 再推估 Insulin → 重複數輪,估計值互相修正。
// ---------- 2. MICE ----------
// 只有 Insulin 取 log(右偏,避免負值),SkinThickness 用原始尺度;每輪對缺值格做「含參數不確定性的隨機迴歸」抽樣;M 份取平均
const tIdx = MICE_COLS.map(idx);
// Insulin 的分布嚴重右偏(少數人特別高),先取 log 壓縮後建模較準;fwd 是取 log,inv_ 是還原。
// SkinThickness 沒那麼偏,直接用原值(autoresearch 第 3 輪發現這樣誤差較小)。
const fwd = j => j === idx('Insulin') ? Math.log : v => v, inv_ = j => j === idx('Insulin') ? Math.exp : v => v; // 只有 Insulin 取 log
// isMiss 記住哪些格子是缺的;lo / hi 是實際量到的最小與最大值,補值不允許超出這個範圍。
const isMiss = base.map(r => tIdx.map(j => Number.isNaN(r[j])));
const lo = tIdx.map(j => Math.min(...base.map(r => r[j]).filter(x => !Number.isNaN(x))));
const hi = tIdx.map(j => Math.max(...base.map(r => r[j]).filter(x => !Number.isNaN(x))));
// sums 累加每一份的補值,最後除以 M 得到平均。
const sums = base.map(() => tIdx.map(() => 0));
// 外層迴圈:做 M 份獨立的補值。
for (let m = 0; m < M; m++) {
  const rand = rng(SEED + m);
  const X = base.map(r => r.slice());
  // 起始值:缺的格子先填中位數,迴歸才有完整資料可算。
  tIdx.forEach((j, t) => { const obs = X.filter((r, i) => !isMiss[i][t]).map(r => r[j]); const med = median(obs); X.forEach((r, i) => { if (isMiss[i][t]) r[j] = med; }); });
  // 內層迴圈:重複修正 ITERS 輪。
  for (let it = 0; it < ITERS; it++) {
    tIdx.forEach((j, t) => {
      // preds=用來推估的欄位(排除自己);rowsObs=這欄「真的有量到」的列,只用它們來學規律。
      const preds = PRED.map(idx).filter(k => k !== j);
      const rowsObs = X.map((_, i) => i).filter(i => !isMiss[i][t]);
      // design:把一列資料變成迴歸的輸入。偏斜的欄位取 log;
      // 另加 Age 和 BMI 的平方項,讓模型能表現「不是直線」的關係。減一個數再除以 10 是讓數字大小適中。
      const design = i => [1, ...preds.map(k => k === idx('Glucose') || k === idx('Insulin') || k === idx('DiabetesPedigreeFunction') ? Math.log(X[i][k]) : X[i][k]), ((X[i][idx('Age')] - 33) / 10) ** 2, ((X[i][idx('BMI')] - 32) / 10) ** 2]; // Age、BMI 平方項(置中)
      const p = preds.length + 3;
      // 組出迴歸需要的兩個矩陣(數學上的 X'X 和 X'y)。
      const XtX = Array.from({ length: p }, () => new Array(p).fill(0)), Xty = new Array(p).fill(0);
      for (const i of rowsObs) { const d = design(i), y = fwd(j)(X[i][j]); for (let a = 0; a < p; a++) { Xty[a] += d[a] * y; for (let b = 0; b < p; b++) XtX[a][b] += d[a] * d[b]; } }
      // beta=算出來的迴歸權重。
      const inv = solveInv(XtX), beta = inv.map(r => r.reduce((s, v, k) => s + v * Xty[k], 0));
      // rss=殘差平方和:預測值與真值差多少。
      let rss = 0; for (const i of rowsObs) { const d = design(i); rss += (fwd(j)(X[i][j]) - d.reduce((s, v, k) => s + v * beta[k], 0)) ** 2; }
      // 以下刻意加入合理的隨機性。
      // 【為什麼】權重本身也是估出來的,有不確定性;若每次都填「最可能的值」,補出來的資料會過度整齊。
      const df = rowsObs.length - p; let chi = 0; for (let k = 0; k < df; k++) chi += normal(rand) ** 2;
      const sig2 = rss / chi;                                   // σ² 的後驗抽樣
      const L = chol(inv.map(r => r.map(v => v * sig2))), z = beta.map(() => normal(rand));
      const bStar = beta.map((b, a) => b + L[a].reduce((s, v, k) => s + v * z[k], 0)); // β 的後驗抽樣
      // 用抽到的權重預測缺值格,再加一點雜訊,最後限制在 lo~hi 之間。
      X.forEach((r, i) => { if (isMiss[i][t]) { const d = design(i); const v = inv_(j)(d.reduce((s, x, k) => s + x * bStar[k], 0) + Math.sqrt(sig2) * normal(rand)); r[j] = Math.min(hi[t], Math.max(lo[t], v)); } });
    });
    pb.tick(`MICE 第 ${m + 1}/${M} 份,第 ${it + 1}/${ITERS} 輪`);
  }
  // 把這一份的結果累加起來。
  X.forEach((r, i) => tIdx.forEach((j, t) => { sums[i][t] += r[j]; }));
}
// 最後取 M 份的平均,四捨五入到小數 1 位。
base.forEach((r, i) => tIdx.forEach((j, t) => { if (isMiss[i][t]) r[j] = Math.round(sums[i][t] / M * 10) / 10; }));

// 保險檢查:不應該再有任何缺值。
if (base.some(r => r.some(Number.isNaN))) throw new Error('仍有缺值');
// 寫出補值後的檔案(新檔,不動清理版)。
fs.writeFileSync(P('pima-indians-diabetes.imputed.csv'), [COLS.join(','), ...base.map(r => r.join(','))].join('\n'));

pb.tick('寫入 imputed.csv');
// ---------- 3. 紀錄 ----------
// 步驟 3:寫補值紀錄,說明每一欄補了幾格、用什麼方法、平均有沒有改變。
const now = new Date(), pad = n => String(n).padStart(2, '0');
const d = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, t = `${pad(now.getHours())}${pad(now.getMinutes())}`;
const rows = [...ZERO_AS_MISSING, 'Age'].map(c => `| ${c} | ${missBefore[c]} | ${missAfter[c]} | ${MEDIAN_COLS.includes(c) ? '中位數' : 'MICE'} | ${obsMean[c].toFixed(2)} → ${mean(base.map(r => r[idx(c)])).toFixed(2)} |`);
const log = ['# 補值紀錄', '', `- 時間:${d} ${t.slice(0, 2)}:${t.slice(2)}`,
  '- 輸入:`pima-indians-diabetes.clean.csv`(唯讀);輸出:`pima-indians-diabetes.imputed.csv`',
  '- 腳本:`scripts/impute_pima.js`(`node scripts/impute_pima.js`)',
  `- 步驟 1:${ZERO_AS_MISSING.join('、')} 的 0 視為 missing。`,
  `- 步驟 2:${MEDIAN_COLS.join('、')} 以中位數補值(${MEDIAN_COLS.map(c => `${c}=${medians[c]}`).join(',')})。`,
  `- 步驟 3:${MICE_COLS.join('、')} 以 MICE 補值:Insulin 對 log(Insulin)、SkinThickness 對原始值做線性迴歸;預測變數為其餘 7 欄(不含 Outcome),其中 Glucose、Insulin、DiabetesPedigreeFunction 取 log,另加 Age、BMI 置中平方項;每輪從 β、σ² 後驗抽樣再加殘差雜訊;${ITERS} 輪、${M} 份資料取平均、seed=${SEED}+m;結果限制在觀察值範圍內、取到小數 1 位。`,
  '- 自行實作原因:本機 Python 被應用程式控制原則封鎖(os error 4551),無法使用 scikit-learn。此實作未與標準套件(R mice / sklearn)交叉驗證。', '',
  '| 欄位 | clean.csv 原有 missing | 0 轉 missing 後 missing | 補值方法 | 平均(觀察值 → 補值後) |', '|---|---|---|---|---|', ...rows, '',
  `- 補值後總缺值:0;列數:${N}。`, '- 注意:補值屬推估,Insulin 約 49%、SkinThickness 約 30% 為補入值,分析時宜與未補值版本(clean.csv)比較。', ''];
fs.writeFileSync(P('qc', 'cleaning_log', `${d}_${t}_impute.md`), log.join('\n'));
pb.done('完成,已寫入補值紀錄');
console.log(log.join('\n'));
