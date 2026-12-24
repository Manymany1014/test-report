// 補值遮蔽驗證:遮掉部分已知的 SkinThickness / Insulin,執行 impute_pima.js,比較補值與真值。
// 用法(專案根目錄):
//   node scripts/eval_impute.js            工作遮蔽組,stdout 只印平均 NRMSE(愈低愈好)
//   node scripts/eval_impute.js --holdout  保留遮蔽組(迴圈中不使用,結束後複驗)
//   node scripts/eval_impute.js --guard    檢查原始檔 SHA-256 不變、未遮蔽資料可完整補值
// impute_pima.js 在沙箱中執行:讀檔只給遮蔽後的 clean.csv,寫檔只留在記憶體,不動任何檔案。
// 【用考試來比喻】先把一部分「其實知道答案」的值蓋住,讓補值程式去猜,再對答案。猜得越準,分數(誤差)越低。
// 【為什麼需要】真正缺掉的值沒有答案,無法直接知道補得好不好,只能用這種方式測試。
// 【為什麼考卷固定】每次蓋住同樣的格子,改程式前後的分數才能公平比較;這個檔案在 autoresearch 過程中不可修改。
// Outcome 欄換成固定 seed 的隨機 0/1,避免用答案補值仍能得分。
// 借用工具。vm 可以在「隔離環境」裡執行另一段程式。
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const { Progress } = require('./progress');

const root = path.resolve(__dirname, '..'), P = (...a) => path.join(root, ...a);
// RAW_SHA=原始檔應有的指紋;TARGETS=要考的兩欄;FRACTION=蓋住 20%;
// WORK_SEEDS=平常打分用的 5 組蓋法;HOLDOUT_SEEDS=最後才用的另外 5 組(像沒看過的考卷,避免只是背題目)。
const RAW_SHA = '6bfe5d0f379d17a0e0819b996407e3c09bf80febd4287f2ed212190dfff154af';
const TARGETS = ['SkinThickness', 'Insulin'];
const FRACTION = 0.2;
const WORK_SEEDS = [101, 102, 103, 104, 105], HOLDOUT_SEEDS = [901, 902, 903, 904, 905];

// rng:固定種子的亂數產生器,保證每次蓋住的格子相同。
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 讀入補值程式的原始文字,以及清理版資料。
const source = fs.readFileSync(P('scripts', 'impute_pima.js'), 'utf8');
const lines = fs.readFileSync(P('pima-indians-diabetes.clean.csv'), 'utf8').trim().split(/\r?\n/);
const cols = lines[0].split(',');
const rows = lines.slice(1).map(l => l.split(','));

// impute:執行補值程式,但把它的「讀檔、寫檔」換成假的,資料只在記憶體裡流動。
// 【為什麼】這樣考試不會覆蓋真正的 imputed.csv,補值程式也偷看不到答案。
function impute(csvText) {
  let out = null;
  // 假的 fs:只准讀蓋過的資料;寫出的結果攔截到變數 out,不寫到硬碟。
  const fakeFs = {
    readFileSync(p) { if (path.basename(p) !== 'pima-indians-diabetes.clean.csv') throw new Error('評估中不允許讀取:' + p); return csvText; },
    writeFileSync(p, data) { if (path.basename(p) === 'pima-indians-diabetes.imputed.csv') out = data; },
  };
  // 假的進度條:什麼都不顯示,保持畫面乾淨。
  const silent = { Progress: class { tick() {} done() {} } };
  // 假的 require:只放行三個工具,其他一律拒絕。
  const fakeRequire = m => {
    if (m === 'fs') return fakeFs;
    if (m === 'path') return path;
    if (m === './progress') return silent;
    throw new Error('評估中不允許載入模組:' + m);
  };
  // 把補值程式包成一個函式,然後用假工具呼叫它。
  const wrapper = vm.runInThisContext(`(function (require, __dirname, console) {\n${source}\n})`, { filename: 'impute_pima.js' });
  wrapper(fakeRequire, P('scripts'), { log() {} });
  if (!out) throw new Error('impute_pima.js 沒有輸出 imputed.csv');
  const o = out.trim().split(/\r?\n/);
  if (o[0] !== lines[0] || o.length !== lines.length) throw new Error('輸出表頭或列數不符');
  return o.slice(1).map(l => l.split(',').map(x => x === '' ? NaN : Number(x)));
}

// --guard 模式是「安全檢查」:原始檔沒被改、能完整補完、已量到的值沒被更動。任一項失敗就回報錯誤。
if (process.argv.includes('--guard')) {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(P('pima-indians-diabetes.data.csv'))).digest('hex');
  if (sha !== RAW_SHA) { console.error('原始檔 SHA-256 已改變:' + sha); process.exit(1); }
  const res = impute(lines.join('\n'));
  if (res.some(r => r.length !== cols.length || r.some(v => !Number.isFinite(v)))) { console.error('補值結果含缺值或非數值'); process.exit(1); }
  // 觀察到的目標值不得被改動
  rows.forEach((r, i) => TARGETS.forEach(c => { const j = cols.indexOf(c), v = Number(r[j]); if (r[j] !== '' && v !== 0 && res[i][j] !== v) { console.error(`觀察值被改動:列 ${i + 1} ${c}`); process.exit(1); } }));
  console.log('OK');
  process.exit(0);
}

// 以下是打分模式。--holdout 使用保留的考卷。
const holdout = process.argv.includes('--holdout');
const seeds = holdout ? HOLDOUT_SEEDS : WORK_SEEDS;
const pb = new Progress(holdout ? '遮蔽驗證(保留組)' : '遮蔽驗證', seeds.length);
const sums = TARGETS.map(() => 0);

// 每組蓋法各考一次。
for (const seed of seeds) {
  const rand = rng(seed);
  const masked = rows.map(r => r.slice());
  // 對每個目標欄:挑出有真值的列,打亂順序,取前 20% 蓋起來,並記住正確答案。
  // sd(標準差)用來把誤差換算成相對大小,兩個單位不同的欄位才能平均。
  const truth = TARGETS.map(c => {
    const j = cols.indexOf(c);
    const obs = rows.map((r, i) => ({ i, v: Number(r[j]) })).filter(o => rows[o.i][j] !== '' && o.v !== 0);
    for (let k = obs.length - 1; k > 0; k--) { const s = Math.floor(rand() * (k + 1)); [obs[k], obs[s]] = [obs[s], obs[k]]; }
    const mean = obs.reduce((a, o) => a + o.v, 0) / obs.length;
    const sd = Math.sqrt(obs.reduce((a, o) => a + (o.v - mean) ** 2, 0) / (obs.length - 1));
    const hidden = obs.slice(0, Math.round(obs.length * FRACTION));
    hidden.forEach(o => { masked[o.i][j] = ''; });
    return { j, sd, hidden };
  });
  // 把 Outcome 換成隨機的 0/1。就算補值程式偷用答案欄,也得不到好處。
  const oc = cols.indexOf('Outcome');
  masked.forEach(r => { r[oc] = rand() < 0.5 ? '0' : '1'; });
  // 執行補值。
  const res = impute([lines[0], ...masked.map(r => r.join(','))].join('\n'));
  // NRMSE = 均方根誤差 ÷ 標準差。意思是「平均猜錯幾個標準差」,越小越好;約 1 代表和亂猜平均差不多。
  truth.forEach((t, k) => {
    const mse = t.hidden.reduce((a, o) => a + (res[o.i][t.j] - o.v) ** 2, 0) / t.hidden.length;
    if (!Number.isFinite(mse)) throw new Error('誤差非有限數值');
    sums[k] += Math.sqrt(mse) / t.sd;
  });
  pb.tick(`seed ${seed}`);
}

// 印出各欄分數;最後一行只印一個總平均,autoresearch 就是讀這個數字決定保留或還原修改。
const per = sums.map(s => s / seeds.length);
console.error(TARGETS.map((c, k) => `${c}=${per[k].toFixed(5)}`).join(' '));
console.log((per.reduce((a, b) => a + b, 0) / per.length).toFixed(5));
