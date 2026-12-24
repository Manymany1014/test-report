// 【這個檔案在做什麼】先切出 20% 當「期末考」完全不碰,其餘 80% 訓練;最後才在那 20% 上評分。
// 【為什麼】交叉驗證常用來挑選方法;另外保留一份沒用過的資料,成績比較誠實。
// 【重要】模型的程式直接沿用 auc_logistic.js,避免同一件事寫兩份、改了一邊忘了另一邊。
// 訓練/測試切分的 AUC:分層 80/20;CV AUC 只在訓練集做(5-fold),test AUC 用全部訓練集擬合後在測試集評估。
// 用法:node scripts/auc_train_test.js 名稱=資料.csv [...](唯讀,只印結果)
// 主要切分 seed=42;另以 seed 1–100 重複切分,顯示 test AUC 隨切分的變動。模型函式取自 auc_logistic.js。
const fs = require('fs'), path = require('path');
const { Progress } = require('./progress');
// 讀取 auc_logistic.js 的文字,只擷取中間「定義函式」那一段,拿來重複使用。
const src = fs.readFileSync(path.join(__dirname, 'auc_logistic.js'), 'utf8');
const lib = src.slice(src.indexOf('const K = 5'), src.indexOf('const sets = process.argv'));
const { rng, load, fit, auc, K } = new Function('fs', lib + 'return { rng, load, fit, auc, K };')(fs);

// 讀入要比較的資料版本。
const sets = process.argv.slice(2).map(a => { const i = a.indexOf('='); return { name: a.slice(0, i), data: load(a.slice(i + 1)) }; });
const y = sets[0].data.map(r => r[8]);
// 平均與標準差。
const mean = a => a.reduce((s, x) => s + x, 0) / a.length, sd = a => Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1));
// shuffled:把一串編號洗牌。
function shuffled(ids, rand) { const a = ids.slice(); for (let k = a.length - 1; k > 0; k--) { const s = Math.floor(rand() * (k + 1)); [a[k], a[s]] = [a[s], a[k]]; } return a; }
// split:依種子切成 測試 20% 與 訓練 80%,患者與非患者分別按比例切;訓練部分再分成 5 份。
function split(seed) {
  const rand = rng(seed), test = new Set(), fold = new Map();
  for (const c of [0, 1]) {
    const ids = shuffled(y.map((v, i) => i).filter(i => y[i] === c), rand), n = Math.round(ids.length * 0.2);
    ids.slice(0, n).forEach(i => test.add(i));
    ids.slice(n).forEach((i, k) => fold.set(i, k % K));
  }
  return { test: [...test], train: [...fold.keys()], fold };
}
// evaluate:用 trainIds 訓練,在 evalIds 上算 AUC。
function evaluate(data, trainIds, evalIds) {
  const train = trainIds.map(i => data[i]);
  const st = Array.from({ length: 8 }, (_, j) => { const m = mean(train.map(r => r[j])); return [m, Math.sqrt(mean(train.map(r => (r[j] - m) ** 2)))]; });
  const design = r => [1, ...st.map(([m, s], j) => (r[j] - m) / s)];
  const w = fit(train.map(design), train.map(r => r[8]));
  return auc(evalIds.map(i => design(data[i]).reduce((s, v, k) => s + v * w[k], 0)), evalIds.map(i => y[i]));
}

// 主要切分固定用種子 42(常見的慣例數字,沒有特別意義)。
const main = split(42), pb = new Progress('train/test AUC', sets.length * 2);
console.log(`訓練 ${main.train.length} 列、測試 ${main.test.length} 列(陽性 ${main.test.filter(i => y[i] === 1).length})`);
console.log('資料\ttrain CV AUC(SD)\ttest AUC\t100 次切分 test 平均(SD)\t2.5–97.5 百分位');
for (const s of sets) {
  // CV AUC:只在訓練資料裡面做 5 次輪流考試。
  const cv = Array.from({ length: K }, (_, f) => evaluate(s.data, main.train.filter(i => main.fold.get(i) !== f), main.train.filter(i => main.fold.get(i) === f)));
  // test AUC:用全部訓練資料學習,在保留的測試資料考一次。
  const t = evaluate(s.data, main.train, main.test);
  pb.tick(`${s.name} seed 42`);
  // 再換 100 種切法,看分數會飄多少。單次切分的結果可能只是運氣。
  const many = Array.from({ length: 100 }, (_, k) => { const p = split(k + 1); return evaluate(s.data, p.train, p.test); }).sort((a, b) => a - b);
  pb.tick(`${s.name} 100 次切分`);
  console.log([s.name, `${mean(cv).toFixed(4)}(${sd(cv).toFixed(4)})`, t.toFixed(4), `${mean(many).toFixed(4)}(${sd(many).toFixed(4)})`, `${many[2].toFixed(3)}–${many[97].toFixed(3)}`].join('\t'));
}
