// 產生完整分析報告(資料處理 → 補值 → 描述性統計 → 模型訓練 → 結果),圖表皆附白話說明。
// 用法:node scripts/build_analysis_report.js
// 輸入(唯讀):data.csv、clean.csv、imputed.csv、autoresearch/loop-261224-1001/loop-results.tsv、git 舊版 impute_pima.js
// 輸出:report/pima_analysis_report.html(單一檔案,離線可開)
// 所有數字由本檔現場計算;關鍵值與先前紀錄核對,不符就中止。
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const { Progress } = require('./progress');
const root = path.resolve(__dirname, '..'), P = (...a) => path.join(root, ...a);
const pb = new Progress('分析報告', 8);

// ---------- 沿用既有腳本的函式(避免同一套算法寫兩份) ----------
const between = (file, from, to) => { const s = fs.readFileSync(P('scripts', file), 'utf8'), a = s.indexOf(from), b = s.indexOf(to); if (a < 0 || b < 0) throw new Error('找不到片段:' + file); return s.slice(a, b); };
const M = new Function('fs', between('auc_logistic.js', 'const K = 5', 'const sets = process.argv') + 'return { rng, load, fit, auc, K, LAMBDA };')(fs);
const E = new Function('fs', 'path', 'vm', 'P', between('eval_impute.js', 'function rng', "if (process.argv.includes('--guard'))").replace('const source =', 'let source =') + 'return { rows, cols, lines, run: (csv, src) => { const keep = source; if (src) source = src; try { return impute(csv); } finally { source = keep; } } };')(fs, path, vm, P);

// ---------- 小工具 ----------
const sum = a => a.reduce((x, y) => x + y, 0), mean = a => sum(a) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
const sorted = a => [...a].sort((x, y) => x - y);
const quant = (a, q) => { const s = sorted(a), p = (s.length - 1) * q, i = Math.floor(p); return s[i] + (s[Math.min(i + 1, s.length - 1)] - s[i]) * (p - i); };
const expect = (label, got, want) => { if (String(got) !== String(want)) throw new Error(`與先前紀錄不符:${label} 得到 ${got},應為 ${want}`); };
const f = (x, d = 2) => x.toFixed(d), pct = (x, d = 1) => (100 * x).toFixed(d) + '%';

// ---------- 1. 讀資料、統計清理與補值 ----------
const NAMES = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age'];
const ZH = ['懷孕次數', '口服葡萄糖耐受 2 小時血糖', '舒張壓 (mm Hg)', '手臂皮褶厚度 (mm)', '2 小時血清胰島素 (mu U/ml)', '身體質量指數 BMI', '糖尿病家族函數', '年齡'];
const read = (file, header) => fs.readFileSync(P(file), 'utf8').trim().split(/\r?\n/).slice(header ? 1 : 0).map(l => l.split(',').map(x => x === '' ? NaN : Number(x)));
const raw = read('pima-indians-diabetes.data.csv', false), clean = read('pima-indians-diabetes.clean.csv', true), imp = read('pima-indians-diabetes.imputed.csv', true);
const y = imp.map(r => r[8]), N = y.length, nPos = y.filter(v => v === 1).length;
const ZERO = [1, 2, 3, 4, 5];
const isMissing = (r, j) => Number.isNaN(r[j]) || (ZERO.includes(j) && r[j] === 0);
const obs = j => clean.filter(r => !isMissing(r, j)).map(r => r[j]);
const zeroCount = NAMES.map((_, j) => ZERO.includes(j) ? clean.filter(r => r[j] === 0).length : 0);
const blankCount = NAMES.map((_, j) => clean.filter(r => Number.isNaN(r[j])).length);
const filled = NAMES.map((_, j) => zeroCount[j] + blankCount[j]);
const outlierCells = [];
raw.forEach((r, i) => r.forEach((v, j) => { if (Number.isNaN(clean[i][j])) outlierCells.push([i + 1, NAMES[j], v]); }));
expect('補入格數', sum(filled), 655);
pb.tick('讀取資料');

// ---------- 2. 補值品質:遮蔽考試 ----------
const TARGET = [3, 4];
function maskTest(seed, src) { // 與 eval_impute.js 相同的遮蔽規則
  const rand = M.rng(seed), masked = E.rows.map(r => r.slice());
  const truth = TARGET.map(j => {
    const o = E.rows.map((r, i) => ({ i, v: Number(r[j]) })).filter(x => E.rows[x.i][j] !== '' && x.v !== 0);
    for (let k = o.length - 1; k > 0; k--) { const s = Math.floor(rand() * (k + 1)); [o[k], o[s]] = [o[s], o[k]]; }
    const spread = sd(o.map(x => x.v)), hidden = o.slice(0, Math.round(o.length * 0.2)), train = o.slice(hidden.length);
    hidden.forEach(x => { masked[x.i][j] = ''; });
    return { j, spread, hidden, median: quant(train.map(x => x.v), 0.5) };
  });
  masked.forEach(r => { r[8] = rand() < 0.5 ? '0' : '1'; });
  const res = E.run([E.lines[0], ...masked.map(r => r.join(','))].join('\n'), src);
  return truth.map(t => ({
    nrmse: Math.sqrt(mean(t.hidden.map(h => (res[h.i][t.j] - h.v) ** 2))) / t.spread,
    medianNrmse: Math.sqrt(mean(t.hidden.map(h => (t.median - h.v) ** 2))) / t.spread,
    points: t.hidden.map(h => [h.v, res[h.i][t.j]]),
  }));
}
const oldSrc = cp.execFileSync('git', ['show', '3277665:scripts/impute_pima.js'], { cwd: root, encoding: 'utf8' });
const HOLD = [901, 902, 903, 904, 905], WORK = [101, 102, 103, 104, 105];
const holdNew = HOLD.map(s => maskTest(s)); pb.tick('補值考試(新版,保留組)');
const holdOld = HOLD.map(s => maskTest(s, oldSrc)); pb.tick('補值考試(舊版,保留組)');
const workNew = WORK.map(s => maskTest(s)); pb.tick('補值考試(新版,工作組)');
const score = (runs, k, key = 'nrmse') => mean(runs.map(r => r[k][key]));
const both = (runs, key) => (score(runs, 0, key) + score(runs, 1, key)) / 2;
expect('保留組 NRMSE', f(both(holdNew), 5), '0.76901');
expect('工作組 NRMSE', f(both(workNew), 5), '0.81682');
const loop = fs.readFileSync(P('autoresearch', 'loop-261224-1001', 'loop-results.tsv'), 'utf8').trim().split(/\r?\n/).slice(2).map(l => l.split('\t')).map(c => ({ it: +c[0], v: +c[3], status: c[7] }));

// ---------- 3. 模型訓練 ----------
const S = new Function('rng', 'y', 'K', 'mean', 'fit', 'auc', between('auc_train_test.js', 'function shuffled', 'const main = split(42)') + 'return { split, evaluate };')(M.rng, y, M.K, mean, M.fit, M.auc);
const sp = S.split(42);
const scaler = ids => NAMES.map((_, j) => { const v = ids.map(i => imp[i][j]), m = mean(v); return [m, Math.sqrt(mean(v.map(x => (x - m) ** 2)))]; });
const designer = st => r => [1, ...st.map(([m, s], j) => (r[j] - m) / s)];
const design = designer(scaler(sp.train));
const Xtr = sp.train.map(i => design(imp[i])), ytr = sp.train.map(i => y[i]);
const Xte = sp.test.map(i => design(imp[i])), yte = sp.test.map(i => y[i]);
const prob = (w, x) => 1 / (1 + Math.exp(-sum(x.map((v, k) => v * w[k]))));
const logloss = (w, X, t) => -mean(X.map((x, i) => { const q = prob(w, x); return t[i] ? Math.log(q) : Math.log(1 - q); }));
function newtonHistory(X, t) { // 和 auc_logistic.js 的 fit 相同算法,但記下每一步
  const p = X[0].length; let w = new Array(p).fill(0); const hist = [w];
  for (let it = 0; it < 50; it++) {
    const g = new Array(p).fill(0), H = Array.from({ length: p }, () => new Array(p).fill(0));
    X.forEach((x, i) => { const q = prob(w, x); for (let a = 0; a < p; a++) { g[a] += (q - t[i]) * x[a]; for (let b = 0; b < p; b++) H[a][b] += q * (1 - q) * x[a] * x[b]; } });
    for (let a = 1; a < p; a++) { g[a] += M.LAMBDA * w[a]; H[a][a] += M.LAMBDA; }
    const A = H.map((r, i) => [...r, g[i]]); // 解 H·step = g
    for (let i = 0; i < p; i++) for (let k = 0; k < p; k++) if (k !== i) { const m = A[k][i] / A[i][i]; for (let j = i; j <= p; j++) A[k][j] -= m * A[i][j]; }
    const step = A.map((r, i) => r[p] / r[i]); w = w.map((v, k) => v - step[k]); hist.push(w);
    if (Math.max(...step.map(Math.abs)) < 1e-8) return hist;
  }
  throw new Error('未收斂');
}
const hist = newtonHistory(Xtr, ytr), w = hist[hist.length - 1];
M.fit(Xtr, ytr).forEach((v, k) => { if (Math.abs(v - w[k]) > 1e-6) throw new Error('權重與 fit() 不一致'); });
const curve = hist.map((wk, it) => ({ it, train: logloss(wk, Xtr, ytr), test: logloss(wk, Xte, yte) }));
pb.tick('訓練最終模型');

// 學習曲線:用不同數量的訓練資料重新訓練,每個數量隨機抽 20 次取平均
const sizes = [40, 70, 100, 150, 200, 300, 400, 500, sp.train.length];
const learn = sizes.map(n => {
  const runs = Array.from({ length: n === sp.train.length ? 1 : 20 }, (_, r) => {
    const rand = M.rng(500 + r), ids = [...sp.train];
    for (let k = ids.length - 1; k > 0; k--) { const s = Math.floor(rand() * (k + 1)); [ids[k], ids[s]] = [ids[s], ids[k]]; }
    const sub = ids.slice(0, n), d = designer(scaler(sub)), X = sub.map(i => d(imp[i])), t = sub.map(i => y[i]), wk = M.fit(X, t);
    return [logloss(wk, X, t), logloss(wk, sp.test.map(i => d(imp[i])), yte)];
  });
  return { n, train: mean(runs.map(r => r[0])), test: mean(runs.map(r => r[1])) };
});
pb.tick('學習曲線');

// ---------- 4. 結果指標 ----------
const pte = Xte.map(x => prob(w, x));
const testAUC = M.auc(pte, yte);
const cv = Array.from({ length: M.K }, (_, k) => S.evaluate(imp, sp.train.filter(i => sp.fold.get(i) !== k), sp.train.filter(i => sp.fold.get(i) === k)));
const many = Array.from({ length: 100 }, (_, k) => { const p = S.split(k + 1); return S.evaluate(imp, p.train, p.test); });
const repeated = Array.from({ length: 10 }, (_, rep) => { // 與 auc_logistic.js 相同:全部資料 5-fold,重複 10 次
  const rand = M.rng(rep + 1), fold = new Array(N);
  for (const c of [0, 1]) { const ids = y.map((v, i) => i).filter(i => y[i] === c); for (let k = ids.length - 1; k > 0; k--) { const s = Math.floor(rand() * (k + 1)); [ids[k], ids[s]] = [ids[s], ids[k]]; } ids.forEach((i, k) => { fold[i] = k % M.K; }); }
  return mean(Array.from({ length: M.K }, (_, k) => S.evaluate(imp, y.map((_, i) => i).filter(i => fold[i] !== k), y.map((_, i) => i).filter(i => fold[i] === k))));
});
expect('CV AUC', f(mean(repeated), 4), '0.8347');
expect('train CV AUC', f(mean(cv), 4), '0.8275');
expect('test AUC', f(testAUC, 4), '0.8619');
expect('100 次切分', f(mean(many), 4), '0.8348');
const tp = pte.filter((p, i) => p >= 0.5 && yte[i] === 1).length, fp = pte.filter((p, i) => p >= 0.5 && yte[i] === 0).length;
const posT = yte.filter(v => v === 1).length, negT = yte.length - posT, fn = posT - tp, tn = negT - fp;
const acc = (tp + tn) / yte.length, sens = tp / posT, spec = tn / negT, prec = tp / (tp + fp);
const brier = mean(pte.map((p, i) => (p - yte[i]) ** 2));
const roc = [1.0001, ...sorted(pte).reverse()].map(t => [pte.filter((p, i) => p >= t && yte[i] === 0).length / negT, pte.filter((p, i) => p >= t && yte[i] === 1).length / posT]);
const byP = pte.map((p, i) => [p, yte[i]]).sort((a, b) => a[0] - b[0]);
const calib = Array.from({ length: 5 }, (_, k) => { const g = byP.slice(Math.round(k * byP.length / 5), Math.round((k + 1) * byP.length / 5)); return { p: mean(g.map(x => x[0])), o: mean(g.map(x => x[1])), n: g.length }; });
pb.tick('評估指標');

// ---------- 畫圖工具(SVG) ----------
const W = 640, H = 300, L = 56, R = 16, T = 14, B = 44, iw = W - L - R, ih = H - T - B;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function frame(xr, yr, xt, yt, xl, yl, body, xf = v => v, yf = v => v) {
  const X = v => L + (v - xr[0]) / (xr[1] - xr[0]) * iw, Y = v => T + ih - (v - yr[0]) / (yr[1] - yr[0]) * ih;
  let g = '';
  yt.forEach(v => { g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${yf(v)}</text>`; });
  xt.forEach(v => { g += `<text x="${X(v)}" y="${T + ih + 16}" text-anchor="middle">${xf(v)}</text>`; });
  g += `<line class="ax" x1="${L}" x2="${W - R}" y1="${T + ih}" y2="${T + ih}"/><text x="${L + iw / 2}" y="${H - 6}" text-anchor="middle">${xl}</text><text transform="translate(13,${T + ih / 2}) rotate(-90)" text-anchor="middle">${yl}</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(yl + ' 對 ' + xl)}">${g}${body(X, Y)}</svg>`;
}
const line = (pts, c, X, Y, tip, dots = true) => `<polyline class="ln s${c}" points="${pts.map(p => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}"/>` + (dots ? pts.map(p => `<circle class="d s${c}" cx="${X(p[0])}" cy="${Y(p[1])}" r="4"/><circle class="hit" cx="${X(p[0])}" cy="${Y(p[1])}" r="11" data-tip="${esc(tip(p))}"/>`).join('') : '');
const range = (lo, hi, n) => Array.from({ length: n + 1 }, (_, i) => +(lo + (hi - lo) * i / n).toFixed(6));
const legend = items => `<div class="legend">${items.map(([c, t]) => `<span><i class="b${c}"></i>${t}</span>`).join('')}</div>`;
const table = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
// 每一張圖表都是一個「圖表區塊」:標題、圖或表、怎麼看、看出什麼
let figNo = 0, tabNo = 0;
const block = (kind, title, content, how, what) => `<section class="fig"><h3>${kind === '圖' ? `圖 ${++figNo}` : `表 ${++tabNo}`}　${title}</h3>${content}<div class="explain"><p><b>怎麼看</b>${how}</p><p><b>看出什麼</b>${what}</p></div></section>`;
function histChart(j) { // 補值前(觀察值)與補入值的分布,各自用百分比
  const a = obs(j), b = imp.filter((_, i) => isMissing(clean[i], j)).map(r => r[j]), lo = Math.min(...a, ...b), hi = Math.max(...a, ...b), n = 24, step = (hi - lo) / n;
  const count = v => { const c = new Array(n).fill(0); v.forEach(x => c[Math.min(n - 1, Math.floor((x - lo) / step))]++); return c.map(k => k / v.length * 100); };
  const A = count(a), Bc = count(b), top = Math.ceil(Math.max(...A, ...Bc) / 10) * 10;
  return frame([lo, hi], [0, top], range(lo, hi, 4), range(0, top, 4), `${NAMES[j]}(${ZH[j]})`, '占該組的百分比', (X, Y) => A.map((v, i) => {
    const x = X(lo + i * step), bw = (iw / n - 3) / 2, at = f(lo + i * step, 0) + '–' + f(lo + (i + 1) * step, 0);
    return [[v, 1, x + 1, '實際量到'], [Bc[i], 2, x + 2 + bw, '補進去的']].map(([val, c, px, nm]) => `<rect class="b${c}" x="${px}" y="${Y(val)}" width="${bw}" height="${Y(0) - Y(val)}"/><rect class="hit" x="${px}" y="${T}" width="${bw}" height="${ih}" data-tip="${nm} ${at}:${f(val, 1)}%"/>`).join('');
  }).join(''), v => f(v, 0), v => v + '%');
}
function scatter(k) {
  const pts = holdNew[0][k].points, unit = k === 0 ? 10 : 100, hi = Math.ceil(Math.max(...pts.flat()) / unit) * unit;
  return frame([0, hi], [0, hi], range(0, hi, 5), range(0, hi, 5), '真正的值(考試時蓋住的答案)', '模型猜的值', (X, Y) => `<line class="ref" x1="${X(0)}" y1="${Y(0)}" x2="${X(hi)}" y2="${Y(hi)}"/>` + pts.map(p => `<circle class="pt" cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" data-tip="真值 ${p[0]},猜 ${p[1]}"/>`).join(''), v => f(v, 0), v => f(v, 0));
}

// ---------- 圖表內容 ----------
const describe = (rows, j) => { const v = rows; return [v.length, f(mean(v)), f(sd(v)), f(Math.min(...v), j === 6 ? 3 : 1), f(quant(v, 0.5), j === 6 ? 3 : 1), f(Math.max(...v), j === 6 ? 3 : 1)]; };
const flow = `<ol class="flow"><li><b>原始資料</b><span>${N} 人、8 個檢查項目 + 是否有糖尿病</span></li><li><b>清理</b><span>${outlierCells.length} 個極端值改為空白</span></li><li><b>補值</b><span>空白與不合理的 0 共 ${sum(filled)} 格補上估計值</span></li><li><b>分組</b><span>${sp.train.length} 人訓練、${sp.test.length} 人考試</span></li><li><b>模型</b><span>邏輯斯迴歸,輸出患病機率</span></li></ol>`;
const sections = [];
sections.push(`<h2 id="s1">1. 資料處理</h2><p>原始檔永遠不修改,每一步都另存新檔。</p>${flow}` +
  block('表', '清理時改為空白的極端值', table(['第幾人', '欄位', '原本的值'], outlierCells.map(r => [r[0], r[1], r[2]])), '每一列是一個被改掉的格子。「第幾人」是它在原始檔的第幾列。', `只有 ${outlierCells.length} 格。這三個值是依使用者指定的規則處理,因為明顯偏離其他人。`) +
  block('表', '每個欄位要補幾格', table(['欄位', '意思', '值為 0', '原本空白', '需補合計', '占全部', '補法'], NAMES.map((n, j) => [n, ZH[j], zeroCount[j], blankCount[j], filled[j], pct(filled[j] / N), filled[j] === 0 ? '不需要' : TARGET.includes(j) ? 'MICE(用其他欄推估)' : '中位數'])), '血糖、血壓、BMI 這類數值不可能是 0,所以 0 其實代表「沒量到」。懷孕次數的 0 是合理的,不算缺值。', `缺最多的是 Insulin(${pct(filled[4] / N)})和 SkinThickness(${pct(filled[3] / N)})。如果直接刪掉有缺值的人,會少掉約一半資料,所以改用補值。「0 代表缺值」是依生理常理的判斷,資料集原文寫的是沒有缺值。`));

sections.push(`<h2 id="s2">2. 補值</h2><p>缺得少的欄位填<b>中位數</b>(排序後最中間的值)。缺得多的兩欄用 <b>MICE</b>:先看有量到的人,學會「其他檢查值與這一欄的關係」,再替沒量到的人推估,重複 50 份取平均。</p>` +
  block('表', '中位數補值實際填入的數字', table(['欄位', '填入的中位數', '補了幾格'], [1, 2, 5, 7].map(j => [NAMES[j], f(quant(obs(j), 0.5), 1), filled[j]])), '缺這一欄的人,一律填上表中的數字。', '這個方法簡單,缺的人少時影響有限。') +
  block('圖', 'SkinThickness:量到的值與補進去的值', legend([[1, '實際量到'], [2, '補進去的']]) + histChart(3), '橫軸是數值,長條越高代表落在這個範圍的人越多。藍色是真正量到的,橘色是推估的。', `兩者中心接近,但橘色比較集中(標準差 ${f(sd(imp.filter((_, i) => isMissing(clean[i], 3)).map(r => r[3])))},量到的是 ${f(sd(obs(3)))})。推估值本來就會比真實情況整齊。`) +
  block('圖', 'Insulin:量到的值與補進去的值', legend([[1, '實際量到'], [2, '補進去的']]) + histChart(4), '看法同上一張。', `少數人的胰島素特別高(長長的右尾),補值很難猜到這些人。補入值標準差 ${f(sd(imp.filter((_, i) => isMissing(clean[i], 4)).map(r => r[4])))},量到的是 ${f(sd(obs(4)))}。`) +
  block('圖', '補值改良過程(autoresearch 訓練曲線)', frame([0, 5], [0.8, 0.9], range(0, 5, 5), range(0.8, 0.9, 5), '第幾次改良(0 = 改良前)', '補值誤差 NRMSE', (X, Y) => line(loop.map(p => [p.it, p.v]), 1, X, Y, p => `第 ${p[0]} 次:${p[1]}`), v => v, v => f(v, 2)), '每個點是一次改良後的「考試分數」。考法是把已知的值蓋住讓程式猜。誤差越低越好,所以線往下是進步。', `誤差從 ${f(loop[0].v, 3)} 降到 ${f(loop[loop.length - 1].v, 3)},${loop.length - 1} 次改良都保留。第 1 次(把補值份數由 5 增為 50)貢獻最大。注意縱軸從 0.80 開始,不是 0。`) +
  block('表', '補值誤差比較(保留組考卷,越低越好)', table(['補法', 'SkinThickness', 'Insulin', '平均'], [['只填中位數', f(score(holdNew, 0, 'medianNrmse'), 3), f(score(holdNew, 1, 'medianNrmse'), 3), f(both(holdNew, 'medianNrmse'), 3)], ['改良前的 MICE', f(score(holdOld, 0), 3), f(score(holdOld, 1), 3), f(both(holdOld), 3)], ['<b>改良後的 MICE(最終)</b>', f(score(holdNew, 0), 3), f(score(holdNew, 1), 3), f(both(holdNew), 3)]]), 'NRMSE 是「平均猜錯幾個標準差」。接近 1 代表和每次都猜同一個數差不多;0 代表完全猜中。保留組是改良過程中沒有拿來做取捨的考卷。', `最終版比只填中位數低 ${pct(1 - both(holdNew) / both(holdNew, 'medianNrmse'))},比改良前低 ${pct(1 - both(holdNew) / both(holdOld))}。但誤差仍不小,補值只是估計,不能當成真的量測值。`) +
  [0, 1].map(k => block('圖', `${NAMES[TARGET[k]]} 猜得準不準(一組考卷)`, scatter(k), '每個點是一個被蓋住答案的人。橫向是真正的值,縱向是模型猜的值。虛線代表「完全猜對」,點越靠近虛線越準。', '模型抓得到大致方向,但真值很高的人常被猜低,真值很低的人常被猜高,也就是猜得偏保守。')).join(''));

const statRows = NAMES.map((n, j) => { const a = describe(obs(j), j), b = describe(imp.map(r => r[j]), j); return [[n, '補值前', ...a], ['', '補值後', ...b]]; }).flat();
const d = j => { const a = imp.filter(r => r[8] === 0).map(r => r[j]), b = imp.filter(r => r[8] === 1).map(r => r[j]); return { a: mean(a), b: mean(b), d: (mean(b) - mean(a)) / Math.sqrt(((a.length - 1) * sd(a) ** 2 + (b.length - 1) * sd(b) ** 2) / (a.length + b.length - 2)) }; };
const ds = NAMES.map((n, j) => ({ n, j, ...d(j) })).sort((a, b) => b.d - a.d);
const corr = (a, b) => { const x = imp.map(r => r[a]), z = imp.map(r => r[b]), mx = mean(x), mz = mean(z); return sum(x.map((v, i) => (v - mx) * (z[i] - mz))) / Math.sqrt(sum(x.map(v => (v - mx) ** 2)) * sum(z.map(v => (v - mz) ** 2))); };
const idx9 = [0, 1, 2, 3, 4, 5, 6, 7, 8], label9 = [...NAMES.map(n => n.slice(0, 7)), 'Outcome'];
let top = { r: 0 }; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) { const r = corr(a, b); if (Math.abs(r) > Math.abs(top.r)) top = { r, a, b }; }
const heat = `<div class="scroll"><table class="heat"><thead><tr><th></th>${label9.map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${idx9.map(a => `<tr><td>${label9[a]}</td>${idx9.map(b => { const r = corr(a, b); return `<td style="background:color-mix(in srgb,var(${r >= 0 ? '--s1' : '--s2'}) ${Math.round(Math.abs(r) * 70)}%,transparent)">${f(r)}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
sections.push(`<h2 id="s3">3. 描述性統計</h2><p>描述性統計是用幾個數字說明「資料大概長什麼樣子」。</p>` +
  block('表', '類別人數', table(['是否有糖尿病', '人數', '比例'], [['沒有 (Outcome=0)', N - nPos, pct((N - nPos) / N)], ['有 (Outcome=1)', nPos, pct(nPos / N)]]), '兩組各有多少人。', `沒病的人約是有病的 ${f((N - nPos) / nPos, 1)} 倍。如果模型永遠猜「沒病」,也有 ${pct((N - nPos) / N)} 的正確率,所以後面不能只看正確率。`) +
  block('表', '每個欄位的摘要(補值前與補值後)', table(['欄位', '版本', '人數', '平均', '標準差', '最小', '中位數', '最大'], statRows), '平均和中位數代表「典型的值」;標準差代表大家差異多大;最小與最大是範圍。「補值前」只算有量到的人。', '中位數補的欄位幾乎沒變;Insulin 與 SkinThickness 的標準差在補值後變小,原因是補入值比較集中。') +
  block('表', '有病和沒病的人差多少(補值後)', table(['欄位', '沒病的平均', '有病的平均', '差異大小 (Cohen\'s d)'], ds.map(x => [x.n, f(x.a), f(x.b), f(x.d)])), 'Cohen\'s d 是兩組平均相差幾個標準差,讓單位不同的欄位能互相比較。常見的粗略參考是 0.2 小、0.5 中、0.8 大。', `差最多的是 ${ds[0].n}(d=${f(ds[0].d)}),其次是 ${ds[1].n}(d=${f(ds[1].d)});差最少的是 ${ds[7].n}。這裡只描述差異大小,沒有做顯著性檢定。`) +
  block('圖', '欄位之間的相關係數(熱圖)', heat, '每格是兩個欄位的相關係數 r,介於 -1 到 1。藍色代表一起變大,橘色代表一大一小,顏色越深關係越強。對角線是自己跟自己,固定為 1。', `和 Outcome 關係最強的是 Glucose(r=${f(corr(1, 8))})。特徵之間最相關的是 ${NAMES[top.a]} 與 ${NAMES[top.b]}(r=${f(top.r)})。相關不代表誰造成誰。`));

const names9 = ['基準值', ...NAMES], wmax = Math.max(...w.slice(1).map(Math.abs));
const order = w.map((v, k) => [names9[k], v]).slice(1).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
const lossMax = Math.ceil(Math.max(...curve.map(c => c.test), ...curve.map(c => c.train)) * 10) / 10;
const lcAll = learn.flatMap(l => [l.train, l.test]), lc = [Math.floor(Math.min(...lcAll) * 10) / 10, Math.ceil(Math.max(...lcAll) * 10) / 10];
const last = curve[curve.length - 1], gap = learn[learn.length - 1].test - learn[learn.length - 1].train;
sections.push(`<h2 id="s4">4. 模型訓練</h2><p><b>邏輯斯迴歸</b>替每個檢查項目找一個「權重」,把加權後的總分換算成 0% 到 100% 的患病機率。「訓練」就是用 ${sp.train.length} 個人的資料找出最合適的權重;另外 ${sp.test.length} 人完全不參與,留著考試。</p><p>誤差用 <b>log loss</b> 表示:模型給的機率離實際結果越遠,扣分越重。越低越好。一開始每個人都猜 50%,log loss 約 0.693。</p>` +
  block('圖', '模型訓練曲線:每一步的誤差', legend([[1, '訓練資料'], [2, '測試資料']]) + frame([0, curve.length - 1], [0.3, lossMax], curve.map(c => c.it), range(0.3, lossMax, 4), '訓練第幾步', '誤差 log loss', (X, Y) => line(curve.map(c => [c.it, c.train]), 1, X, Y, p => `第 ${p[0]} 步 訓練誤差 ${f(p[1], 4)}`) + line(curve.map(c => [c.it, c.test]), 2, X, Y, p => `第 ${p[0]} 步 測試誤差 ${f(p[1], 4)}`), v => v, v => f(v, 2)), '橫軸是模型修正權重的次數,縱軸是誤差。線往下代表越學越好,變平代表學完了。注意縱軸從 0.30 開始。', `誤差在前 2 步下降最多,之後幾乎不變,第 ${curve.length - 1} 步停止(權重變化小於 0.00000001)。這種模型用牛頓法求解,所以只需要很少步。`) +
  block('表', '每一步的誤差值', table(['第幾步', '訓練誤差', '測試誤差'], curve.map(c => [c.it, f(c.train, 5), f(c.test, 5)])), '就是上圖每個點的實際數字。', `最後訓練誤差 ${f(last.train, 4)},測試誤差 ${f(last.test, 4)}。`) +
  block('圖', '學習曲線:訓練資料越多,誤差怎麼變', legend([[1, '訓練資料'], [2, '測試資料']]) + frame([0, sp.train.length], lc, range(0, 600, 6), range(lc[0], lc[1], 5), '拿來訓練的人數', '誤差 log loss', (X, Y) => line(learn.map(l => [l.n, l.train]), 1, X, Y, p => `${p[0]} 人 訓練誤差 ${f(p[1], 4)}`) + line(learn.map(l => [l.n, l.test]), 2, X, Y, p => `${p[0]} 人 測試誤差 ${f(p[1], 4)}`), v => v, v => f(v, 2)), '每個點是用不同人數重新訓練一次(人數少時抽 20 次取平均)。兩條線距離很大,表示模型只是背下訓練資料;距離小,表示學到的規律能用在新的人身上。', `人少時兩條線差很遠,人越多越靠近。用全部 ${sp.train.length} 人時,測試誤差比訓練誤差${gap >= 0 ? '高' : '低'} ${f(Math.abs(gap), 3)}。${gap < 0 ? '測試誤差通常應該比訓練誤差高一些;這次反而較低,代表這 154 位考生剛好比較好猜(和測試集 AUC 高於 100 次平均一致),不代表模型在新資料上會更準。' : ''}`) +
  block('圖', '模型認為哪些項目重要(權重)', `<div class="weights">${order.map(([n, v]) => `<div><span>${n}</span><span class="track"><i class="b${v >= 0 ? 1 : 2}" style="width:${(Math.abs(v) / wmax * 100).toFixed(1)}%"></i></span><b>${v >= 0 ? '+' : ''}${f(v, 3)}</b></div>`).join('')}</div>`, '長條越長,這個項目對預測的影響越大。藍色(正數)代表數值越高,患病機率越高;橘色(負數)代表相反。各欄位已先調成同樣的尺度。', `影響最大的是 ${order[0][0]},其次是 ${order[1][0]}。欄位之間有關聯時權重會互相分攤,所以權重小不代表該項目和糖尿病無關,也不能解讀成因果。`));

sections.push(`<h2 id="s5">5. 最後訓練結果</h2><p><b>AUC</b>:隨機抽一位患者和一位非患者,模型給患者較高機率的可能性。0.5 等於亂猜,1 是完美。</p>` +
  `<div class="tiles"><div><b>${f(mean(repeated), 3)}</b><span>交叉驗證 AUC(建議引用)</span></div><div><b>${f(testAUC, 3)}</b><span>測試集 AUC(單一次切分)</span></div><div><b>${pct(acc)}</b><span>測試集正確率</span></div></div>` +
  block('圖', 'ROC 曲線(測試集)', frame([0, 1], [0, 1], range(0, 1, 5), range(0, 1, 5), '沒病的人被誤判為有病的比例', '有病的人被找出來的比例', (X, Y) => `<line class="ref" x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}"/>` + line(roc, 1, X, Y, null, false), v => pct(v, 0), v => pct(v, 0)), '判定「有病」的門檻越寬鬆,能找到越多患者,但誤判也越多。曲線越靠近左上角越好;虛線是亂猜。', `曲線下面積就是 AUC = ${f(testAUC, 3)},明顯高於亂猜的虛線。`) +
  block('表', '混淆矩陣(門檻 50%)', table(['', '模型判定沒病', '模型判定有病', '合計'], [['實際沒病', tn, fp, negT], ['實際有病', fn, tp, posT]]), '列是真實情況,欄是模型的判斷。左上和右下是猜對的人數。', `${yte.length} 人中猜對 ${tn + tp} 人。有 ${fn} 位患者被漏掉,${fp} 位健康的人被誤判。`) +
  block('表', '常用指標(測試集,門檻 50%)', table(['指標', '數值', '白話意思'], [['正確率', pct(acc), '全部人中猜對的比例'], ['敏感度', pct(sens), '真正的患者被找出來的比例'], ['特異度', pct(spec), '健康的人被正確判定的比例'], ['精確率', pct(prec), '模型說有病的人中,真的有病的比例'], ['log loss', f(last.test, 4), '機率的誤差,越低越好'], ['Brier 分數', f(brier, 4), '機率與實際結果差距的平方平均,越低越好']]), '每一列是一種評分方式。', `敏感度(${pct(sens)})明顯低於特異度(${pct(spec)}),也就是漏掉患者的情況比誤判多。若用途是篩檢,可以把門檻調低,代價是誤判增加。全部猜「沒病」的正確率是 ${pct(negT / yte.length)}。`) +
  block('圖', '模型說的機率可信嗎(校準圖)', frame([0, 1], [0, 1], range(0, 1, 5), range(0, 1, 5), '模型平均預測的患病機率', '實際患病比例', (X, Y) => `<line class="ref" x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}"/>` + line(calib.map(c => [c.p, c.o, c.n]), 1, X, Y, p => `預測 ${pct(p[0])},實際 ${pct(p[1])}(${p[2]} 人)`), v => pct(v, 0), v => pct(v, 0)), '把測試的人依預測機率分成 5 組,比較「模型說的」和「實際發生的」。點落在虛線上代表機率很準。', `各組大致沿著虛線上升。每組只有約 ${calib[0].n} 人,點的上下跳動有一部分是人數少造成的。`) +
  block('圖', '換不同的考試名單,分數會差多少(100 次)', (() => { const lo = 0.72, hi = 0.94, n = 22, c = new Array(n).fill(0); many.forEach(v => c[Math.max(0, Math.min(n - 1, Math.floor((v - lo) / 0.01)))]++); const mx = Math.ceil(Math.max(...c) / 5) * 5; return frame([lo, hi], [0, mx], range(lo, hi, 11), range(0, mx, 5), '測試集 AUC', '出現次數(共 100 次)', (X, Y) => c.map((v, i) => `<rect class="b1" x="${X(lo + i * 0.01) + 1}" y="${Y(v)}" width="${iw / n - 2}" height="${Y(0) - Y(v)}"/><rect class="hit" x="${X(lo + i * 0.01)}" y="${T}" width="${iw / n}" height="${ih}" data-tip="AUC ${f(lo + i * 0.01)}–${f(lo + (i + 1) * 0.01)}:${v} 次"/>`).join('') + `<line class="ref" x1="${X(testAUC)}" x2="${X(testAUC)}" y1="${T}" y2="${T + ih}"/><text x="${X(testAUC) + 4}" y="${T + 10}">本次 ${f(testAUC, 3)}</text>`, v => f(v, 2)); })(), '把「誰拿來訓練、誰拿來考試」重抽 100 次,每次各訓練一個模型。長條顯示分數落在哪裡。', `平均是 ${f(mean(many), 3)},95% 落在 ${f(quant(many, 0.025), 3)} 到 ${f(quant(many, 0.975), 3)}。本次的 ${f(testAUC, 3)} 高於平均,有運氣成分。`) +
  block('表', 'AUC 總整理', table(['算法', 'AUC', '變動幅度(標準差)'], [['全部資料 5 份交叉驗證,重複 10 次', f(mean(repeated), 4), f(sd(repeated), 4)], ['訓練集內 5 份交叉驗證', f(mean(cv), 4), f(sd(cv), 4)], ['測試集(seed 42)', f(testAUC, 4), '單一次,無'], ['100 種切分的測試平均', f(mean(many), 4), f(sd(many), 4)]]), '交叉驗證是把資料分 5 份,輪流 4 份學習、1 份考試。各列的標準差算法不同,不宜直接互比。', `四種算法落在 ${f(Math.min(mean(repeated), mean(cv), mean(many), testAUC), 3)} 到 ${f(Math.max(mean(repeated), mean(cv), mean(many), testAUC), 3)}。建議報告寫 AUC 約 0.83。`));

const summary = `<div class="lead"><p><b>一句話結論:</b>用 8 項檢查值預測糖尿病,交叉驗證 AUC 約 ${f(mean(repeated), 2)},有明顯的辨別能力,但以 50% 為門檻時仍會漏掉約 ${pct(1 - sens, 0)} 的患者,不能當作診斷工具。</p></div>`;
const limits = `<h2 id="s6">6. 限制</h2><ul><li>補值在分訓練與測試之前,就用全部資料做完了(沒有用到是否患病的答案),所以測試集並非完全獨立,分數可能略偏樂觀。</li><li>只有一份資料,沒有用其他醫院或族群驗證。資料對象是 21 歲以上的 Pima 印地安女性,不能直接套用到其他人。</li><li>Insulin 約一半是補出來的,相關分析要保守解讀。</li><li>補值方法是自行實作,沒有和標準套件交叉比對。</li><li>只試了邏輯斯迴歸一種模型。</li></ul><p class="note">產生方式:<code>node scripts/build_analysis_report.js</code>。模型設定:L2 懲罰 λ=${M.LAMBDA},分層 80/20 切分 seed 42。</p>`;
const css = `:root{color-scheme:light;--bg:#f6f8f8;--card:#fff;--ink:#17252a;--muted:#586a70;--line:#dce4e6;--s1:#257de0;--s2:#f47230}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){color-scheme:dark;--bg:#111516;--card:#191919;--ink:#eef2f3;--muted:#9fadb1;--line:#313a3d;--s1:#338ced;--s2:#e76624}}
:root[data-theme="dark"]{color-scheme:dark;--bg:#111516;--card:#191919;--ink:#eef2f3;--muted:#9fadb1;--line:#313a3d;--s1:#338ced;--s2:#e76624}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.75 system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif;font-variant-numeric:tabular-nums}
main{max-width:860px;margin:0 auto;padding:32px 16px 64px}h1{font-size:27px;margin:0 0 6px;text-wrap:balance}h2{font-size:21px;margin:44px 0 8px;border-bottom:2px solid var(--line);padding-bottom:4px}h3{font-size:16px;margin:0 0 10px}
nav{display:flex;flex-wrap:wrap;gap:4px 16px;margin:12px 0;font-size:14px}a{color:var(--s1)}.note{color:var(--muted);font-size:13px}
.lead{background:var(--card);border-left:4px solid var(--s1);padding:6px 16px;margin:16px 0}
.fig{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:14px 16px;margin:18px 0}
.explain{border-top:1px dashed var(--line);margin-top:10px;padding-top:6px}.explain p{margin:6px 0}.explain b{display:inline-block;margin-right:10px;color:var(--s1)}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13.5px}th,td{padding:5px 9px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}th:first-child,td:first-child{text-align:left}th{color:var(--muted)}.heat td{text-align:center}
svg{width:100%;height:auto;display:block}svg text{fill:var(--muted);font-size:11.5px}.gl{stroke:var(--line)}.ax{stroke:var(--muted)}.ref{stroke:var(--muted);stroke-width:1.5;stroke-dasharray:5 4}
.ln{fill:none;stroke-width:2}.ln.s1{stroke:var(--s1)}.ln.s2{stroke:var(--s2)}.d.s1{fill:var(--s1)}.d.s2{fill:var(--s2)}.d{stroke:var(--card);stroke-width:2}
rect.b1{fill:var(--s1)}rect.b2{fill:var(--s2)}i.b1{background:var(--s1)}i.b2{background:var(--s2)}.pt{fill:var(--s1);fill-opacity:.6}.hit{fill:transparent}
.legend{display:flex;gap:18px;font-size:13px;color:var(--muted)}.legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px}
.flow{list-style:none;padding:0;display:grid;gap:6px}.flow li{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:8px 14px;display:flex;gap:14px;flex-wrap:wrap}.flow li b{min-width:5em}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}.tiles div{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px 14px}.tiles b{display:block;font-size:28px}.tiles span{font-size:13px;color:var(--muted)}
.weights>div{display:grid;grid-template-columns:minmax(120px,210px) 1fr 58px;gap:10px;align-items:center;font-size:13px}.weights span:first-child{overflow-wrap:anywhere}.track i{display:block;height:11px;border-radius:0 4px 4px 0}
#tip{position:fixed;display:none;pointer-events:none;background:var(--ink);color:var(--card);padding:4px 9px;border-radius:5px;font-size:12px;z-index:5}`;
const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pima 糖尿病預測分析報告</title>
<meta name="claude:search" content="Pima Indians Diabetes 資料的完整分析報告:資料清理、補值、描述性統計、邏輯斯迴歸訓練曲線與結果評估。每張圖表附白話說明,適合初學者閱讀。">
<style>${css}</style></head><body><main>
<h1>Pima 糖尿病預測分析報告</h1>
<p class="note">從資料處理、補值、描述性統計,到模型訓練與最後結果。每張圖表下方都有「怎麼看」和「看出什麼」。</p>
${summary}
<nav><a href="#s1">資料處理</a><a href="#s2">補值</a><a href="#s3">描述性統計</a><a href="#s4">模型訓練</a><a href="#s5">訓練結果</a><a href="#s6">限制</a></nav>
${sections.join('\n')}
${limits}
</main><div id="tip"></div>
<script>
const tip=document.getElementById('tip');
function show(e){const t=e.target.dataset&&e.target.dataset.tip;if(!t){tip.style.display='none';return}tip.textContent=t;tip.style.display='block';tip.style.left=Math.max(4,Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8))+'px';tip.style.top=Math.max(8,e.clientY-34)+'px'}
addEventListener('pointermove',show);addEventListener('pointerdown',show);addEventListener('scroll',()=>tip.style.display='none');
</script></body></html>`;
if (/NaN|undefined|Infinity/.test(sections.join(''))) throw new Error('報告內容含 NaN/undefined');
fs.writeFileSync(P('report', 'pima_analysis_report.html'), html);
pb.done('寫出 report/pima_analysis_report.html');
console.log(`圖 ${figNo}、表 ${tabNo};CV AUC ${f(mean(repeated), 4)} test AUC ${f(testAUC, 4)};訓練步數 ${curve.length - 1};loss ${f(last.train, 4)}/${f(last.test, 4)};acc ${pct(acc)} sens ${pct(sens)} spec ${pct(spec)}`);
console.log('curve', curve.map(c => `${f(c.train, 3)}/${f(c.test, 3)}`).join(' '));
console.log('learn', learn.map(l => `${l.n}:${f(l.train, 3)}/${f(l.test, 3)}`).join(' '));
console.log('calib', calib.map(c => `${f(c.p)}/${f(c.o)}`).join(' '));
console.log('median/old/new', f(both(holdNew, 'medianNrmse'), 3), f(both(holdOld), 3), f(both(holdNew), 3));
