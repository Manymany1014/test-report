// 【這個檔案在做什麼】把原始資料中 SkinThickness(皮褶厚度)= 99 的格子清成空白(代表缺值),另存新檔。
// 【為什麼】99 mm 明顯偏離其他人(其餘最大值約 63),使用者指示當作缺值。原始檔絕不修改,結果一律存成新檔。
// 【怎麼執行】node scripts/clean_skin99.js
// 清理:僅將 SkinThickness = 99 設為 missing(空白)。node scripts/clean_skin99.js
// 輸入:pima-indians-diabetes.data.csv(唯讀);輸出:pima-indians-diabetes.clean_skin99.csv(含表頭);並寫 qc/cleaning_log。
// require 是「借用工具箱」。fs=讀寫檔案,path=組合檔案路徑,crypto=計算指紋(雜湊值)。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Progress } = require('./progress');
// __dirname 是本檔所在資料夾(scripts),再往上一層 '..' 就是專案根目錄。
const R = path.join(__dirname, '..');
// 九個欄位的名稱,順序和資料檔一致。原始檔沒有標題列,所以要自己寫。
const NAMES = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age', 'Outcome'];
// 要檢查的欄位編號。編號從 0 起算,所以 3 是第 4 欄 SkinThickness。
const COL = 3; // SkinThickness
// sha:算出檔案的 SHA-256「指紋」。檔案只要改一個字,指紋就完全不同,可以用來證明沒被動過。
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const inF = path.join(R, 'pima-indians-diabetes.data.csv'), outF = path.join(R, 'pima-indians-diabetes.clean_skin99.csv');
// 處理前先記下原始檔指紋。
const before = sha(inF);
// 讀入整個檔案,依換行切成一列一列(\r?\n 同時支援 Windows 與其他系統的換行),並丟掉空白列。
const lines = fs.readFileSync(inF, 'utf8').split(/\r?\n/).filter(l => l.trim() !== '');
const pb = new Progress('清理 SkinThickness=99', lines.length + 2);
const changes = [];
// map:把每一列各處理一次,組成新的陣列。l=這一列文字,i=第幾列(從 0 起)。
const out = lines.map((l, i) => {
  // 用逗號切開,得到 9 個儲存格。
  const c = l.split(',');
  // 欄數不對就立刻中止。寧可停下來,也不要默默產生錯誤的資料。
  if (c.length !== 9) throw new Error(`第 ${i + 1} 列欄位數 ${c.length}`);
  // 如果這格是 99:記下位置和原值(之後寫紀錄用),再把它改成空白。
  if (Number(c[COL]) === 99) { changes.push({ line: i + 2, raw: i + 1, old: c[COL] }); c[COL] = ''; } // 檔案列號含表頭,與既有 cleaning_log 慣例相同
  // 每 50 列更新一次進度條;最後一列時把剩下的步數補齊。
  if (i % 50 === 0 || i === lines.length - 1) pb.tick('處理資料列', i === lines.length - 1 ? lines.length - Math.floor((lines.length - 1) / 50) * 50 : 50);
  return c.join(',');
});
// 寫出新檔:第一行是欄位名稱,後面接資料。
fs.writeFileSync(outF, NAMES.join(',') + '\n' + out.join('\n'));
pb.tick('寫出清理檔');
// 再算一次原始檔指紋,確認它真的沒有被改到。
if (sha(inF) !== before) throw new Error('原始檔被改動!');
// 用現在時間組出紀錄檔的檔名;padStart(2,'0') 是讓 9 變成 09。
const d = new Date(), p = x => String(x).padStart(2, '0');
const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
const logF = path.join(R, 'qc', 'cleaning_log', `${stamp}_skin99_set_missing.md`);
fs.mkdirSync(path.dirname(logF), { recursive: true });
// 寫「清理紀錄」:什麼時候、依什麼規則、哪一格從什麼改成什麼。
// 【為什麼】之後任何人都能查證資料被怎麼處理過,也能重做一次。
fs.writeFileSync(logF, [
  '# 資料清理紀錄(SkinThickness = 99 → missing)', '',
  `- 時間:${stamp.replace('_', ' ')}`,
  '- 輸入:`pima-indians-diabetes.data.csv`(原始檔不修改;SHA-256 ' + before + ',處理前後相同)',
  '- 輸出:`pima-indians-diabetes.clean_skin99.csv`(含表頭,missing 為空白)',
  '- 腳本:`scripts/clean_skin99.js`',
  '- 規則(依使用者指示):僅 SkinThickness(第 4 欄)= 99 → missing;其他欄位的 99(如 Glucose、Insulin)不屬此規則,未改動。',
  '- 檔案列號含輸出檔表頭列(第 2 列為第一筆資料);「原始資料列」為原始檔列號(無表頭)。', '',
  '| 輸出檔列號 | 原始資料列 | 欄位 | 原值 | 新值 |', '|---|---|---|---|---|',
  ...changes.map(c => `| ${c.line} | ${c.raw} | SkinThickness | ${c.old} | (missing) |`), '',
  `共 ${changes.length} 個儲存格被設為 missing。其餘資料(含 0 值)未改動。`,
  '與既有 `pima-indians-diabetes.clean.csv` 的關係:clean.csv 另外還把 BMI 67.1、Age 81 設為 missing,且未被本次覆蓋。', ''].join('\n'));
// 收尾:進度條拉滿,印出改了幾格、檔案存在哪裡。
pb.done('完成');
console.log(`SkinThickness=99 → missing:${changes.length} 格;輸出 ${outF};紀錄 ${logF}`);
