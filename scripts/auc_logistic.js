// 【這個檔案在做什麼】用 8 個欄位預測「有沒有糖尿病」,並用 AUC 評估預測得好不好。
// 【AUC 是什麼】隨機抽一位患者和一位非患者,模型給患者較高分數的機率。0.5=跟丟銅板一樣,1=完美。
// 【交叉驗證】把資料分成 5 份,輪流用 4 份學習、1 份考試,避免「考自己背過的題目」。
// 邏輯斯迴歸預測 Outcome 的交叉驗證 AUC。
// 用法:node scripts/auc_logistic.js 名稱=資料.csv [名稱=資料.csv ...](唯讀,只印結果)
// 分層 5-fold、重複 10 次(seed 1–10);標準化參數只用訓練 fold 計算;L2 懲罰 λ=1(不含截距)。
// 各資料檔使用相同的 fold 分割,方便配對比較。
// fs 讀檔;Progress 進度條。
const fs = require('fs');
const { Progress } = require('./progress');
// 分成幾份、整個流程重複幾次、懲罰強度(限制權重不要太大,避免過度貼合資料)。
const K = 5, REPEATS = 10, LAMBDA = 1;

// 固定種子的亂數,讓每次分組都相同、結果可重現。
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// load:讀資料;有標題列就丟掉;確認是 768 列、9 欄、沒有缺值。
function load(file) {
  const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  if (/[A-Za-z]/.test(lines[0])) lines.shift();
  const d = lines.map(l => l.split(',').map(x => x === '' ? NaN : Number(x)));
  if (d.length !== 768 || d.some(r => r.length !== 9 || r.some(v => !Number.isFinite(v)))) throw new Error('資料需為 768×9 且無缺值:' + file);
  return d;
}
// solve:解一組聯立方程式。
function solve(A, b) { // Gauss 消去
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k;
    [M[i], M[p]] = [M[p], M[i]];
    for (let k = i + 1; k < n; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) x[i] = (M[i][n] - M[i].slice(i + 1, n).reduce((s, v, k) => s + v * x[i + 1 + k], 0)) / M[i][i];
  return x;
}
// fit:訓練「邏輯斯迴歸」。它算出每個欄位的權重,加總後換算成 0~1 的患病機率。
// 用牛頓法:從全 0 開始,反覆修正權重,直到幾乎不再變動。
function fit(X, y) { // Newton 法
  const p = X[0].length; let w = new Array(p).fill(0);
  for (let it = 0; it < 50; it++) {
    const g = new Array(p).fill(0), H = Array.from({ length: p }, () => new Array(p).fill(0));
    X.forEach((x, i) => {
      // q=目前模型認為這個人患病的機率。
      const q = 1 / (1 + Math.exp(-x.reduce((s, v, k) => s + v * w[k], 0)));
      for (let a = 0; a < p; a++) { g[a] += (q - y[i]) * x[a]; for (let b = 0; b < p; b++) H[a][b] += q * (1 - q) * x[a] * x[b]; }
    });
    // 懲罰項(L2):權重越大扣越多;第 0 個是基準值,不罰。
    for (let a = 1; a < p; a++) { g[a] += LAMBDA * w[a]; H[a][a] += LAMBDA; }
    const step = solve(H, g); w = w.map((v, k) => v - step[k]);
    if (Math.max(...step.map(Math.abs)) < 1e-8) return w;
  }
  throw new Error('邏輯斯迴歸未收斂');
}
// auc:把所有人依分數排序,看患者是否大多排在後面。同分者給相同的平均名次。
function auc(score, y) { // Mann-Whitney,同分取平均名次
  const o = score.map((s, i) => [s, y[i]]).sort((a, b) => a[0] - b[0]);
  let sumPos = 0, nPos = 0;
  for (let i = 0; i < o.length;) {
    let j = i; while (j < o.length && o[j][0] === o[i][0]) j++;
    for (let k = i; k < j; k++) if (o[k][1] === 1) { sumPos += (i + j + 1) / 2; nPos++; }
    i = j;
  }
  return (sumPos - nPos * (nPos + 1) / 2) / (nPos * (o.length - nPos));
}

// 從指令讀取「名稱=檔案」,可以一次比較多個版本。
const sets = process.argv.slice(2).map(a => { const i = a.indexOf('='); return { name: a.slice(0, i), data: load(a.slice(i + 1)), aucs: [], folds: [] }; });
if (!sets.length) throw new Error('請指定 名稱=資料.csv');
// y 是正確答案(Outcome)。各檔案的答案必須一致才能比較。
const y = sets[0].data.map(r => r[8]);
if (sets.some(s => s.data.some((r, i) => r[8] !== y[i]))) throw new Error('各檔 Outcome 不一致');

// 重複 10 次,降低「剛好分得好或不好」的運氣成分。
const pb = new Progress('AUC 交叉驗證', REPEATS * sets.length);
for (let rep = 1; rep <= REPEATS; rep++) {
  const rand = rng(rep), fold = new Array(y.length);
  // 分層分組:患者與非患者分開洗牌再平均分配,讓每一份的患病比例相近。
  for (const c of [0, 1]) {
    const idx = y.map((v, i) => [v, i]).filter(([v]) => v === c).map(([, i]) => i);
    for (let k = idx.length - 1; k > 0; k--) { const s = Math.floor(rand() * (k + 1)); [idx[k], idx[s]] = [idx[s], idx[k]]; }
    idx.forEach((i, k) => { fold[i] = k % K; });
  }
  for (const set of sets) {
    const score = new Array(y.length);
    for (let f = 0; f < K; f++) {
      // 標準化:每欄減平均、除以標準差,讓不同單位的欄位可以公平比較。
      // 平均和標準差只用訓練資料計算,不能偷看考試資料。
      const train = set.data.filter((_, i) => fold[i] !== f);
      const stats = Array.from({ length: 8 }, (_, j) => { const m = train.reduce((s, r) => s + r[j], 0) / train.length; return [m, Math.sqrt(train.reduce((s, r) => s + (r[j] - m) ** 2, 0) / train.length)]; });
      const design = r => [1, ...stats.map(([m, s], j) => (r[j] - m) / s)];
      // 用訓練資料學出權重,再替考試那一份打分數。
      const w = fit(train.map(design), train.map(r => r[8]));
      set.data.forEach((r, i) => { if (fold[i] === f) score[i] = design(r).reduce((s, v, k) => s + v * w[k], 0); });
    }
    // 每一份各算一次 AUC,再平均。
    let total = 0;
    for (let f = 0; f < K; f++) { const ids = y.map((_, i) => i).filter(i => fold[i] === f); const a = auc(ids.map(i => score[i]), ids.map(i => y[i])); set.folds.push(a); total += a; } // 每個 fold 各算一次 AUC 再平均
    set.aucs.push(total / K);
    pb.tick(`${set.name} 第 ${rep} 次`);
  }
}
pb.done();
// 輸出結果表格:\t 是定位鍵,用來對齊欄位。
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, sd = a => Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1));
console.log('資料\tAUC 平均\t重複間 SD\t與第一組差\t高於第一組次數');
sets.forEach(s => { const d = s.aucs.map((v, i) => v - sets[0].aucs[i]); console.log([s.name, mean(s.aucs).toFixed(4), sd(s.aucs).toFixed(4), mean(d).toFixed(4), `${d.filter(v => v > 0).length}/${REPEATS}`].join('\t')); });
console.log('\n資料\t全部 fold 平均\tfold 間 SD\tmin\tmax\t第 1 次重複的 5 個 fold');
sets.forEach(s => console.log([s.name, mean(s.folds).toFixed(4), sd(s.folds).toFixed(4), Math.min(...s.folds).toFixed(4), Math.max(...s.folds).toFixed(4), s.folds.slice(0, K).map(v => v.toFixed(3)).join(' ')].join('\t')));
