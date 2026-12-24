// 【這個檔案在做什麼】依三條規則把可疑的極端值清成空白,另存 clean_v2.csv,並和舊的 clean.csv 比對。
// 【規則】SkinThickness = 99、BMI 介於 67~68、Age = 81。這是使用者指定的值。
// 【怎麼執行】node scripts/clean_three_rules.js
// 清理(三條規則):SkinThickness=99、BMI 介於 67–68、Age=81 → missing(空白)。node scripts/clean_three_rules.js
// 輸入:pima-indians-diabetes.data.csv(唯讀);輸出:pima-indians-diabetes.clean_v2.csv(含表頭);並寫 qc/cleaning_log。
// 借用工具:fs 讀寫檔案、path 組路徑、crypto 算指紋。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { Progress } = require('./progress');
const R = path.join(__dirname, '..');
const NAMES = ['Pregnancies', 'Glucose', 'BloodPressure', 'SkinThickness', 'Insulin', 'BMI', 'DiabetesPedigreeFunction', 'Age', 'Outcome'];
// 把三條規則寫成一份清單。col=欄位編號(從 0 起),desc=文字說明,test=判斷某個值是否符合的函式。
// 這樣寫的好處:要增減規則,只改這份清單就好。
const RULES = [
  { col: 3, desc: 'SkinThickness = 99', test: v => v === 99 },
  { col: 5, desc: 'BMI 在 67 – 68 之間', test: v => v >= 67 && v <= 68 },
  { col: 7, desc: 'Age = 81', test: v => v === 81 },
];
// 計算檔案的 SHA-256 指紋,用來確認檔案內容有沒有改變。
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// inF=輸入(原始檔),outF=輸出新檔,oldF=之前的清理版(拿來比對)。
const inF = path.join(R, 'pima-indians-diabetes.data.csv'), outF = path.join(R, 'pima-indians-diabetes.clean_v2.csv'), oldF = path.join(R, 'pima-indians-diabetes.clean.csv');
const before = sha(inF);
const lines = fs.readFileSync(inF, 'utf8').split(/\r?\n/).filter(l => l.trim() !== '');
const pb = new Progress('三規則清理', lines.length + 2);
const changes = [];
// 逐列處理。
const out = lines.map((l, i) => {
  const c = l.split(',');
  if (c.length !== 9) throw new Error(`第 ${i + 1} 列欄位數 ${c.length}`);
  // 三條規則各試一次;符合就記錄下來,並把該格清空。
  RULES.forEach(r => { if (r.test(Number(c[r.col]))) { changes.push({ line: i + 2, raw: i + 1, name: NAMES[r.col], old: c[r.col], rule: r.desc }); c[r.col] = ''; } });
  pb.tick(i === lines.length - 1 ? '處理完畢' : '', 1);
  return c.join(',');
});
// 寫出清理後的檔案。
fs.writeFileSync(outF, NAMES.join(',') + '\n' + out.join('\n'));
pb.tick('寫出清理檔');
// 確認原始檔沒被改動。
if (sha(inF) !== before) throw new Error('原始檔被改動!');
// parse:讀檔、去掉標題列、切成儲存格,方便逐格比較。
const parse = f => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter(Boolean).slice(1).map(l => l.split(',')); // 去掉表頭
const a = parse(outF), b = parse(oldF);
// num:把文字轉成數字再比。
// 【為什麼】"31.0" 和 "31" 文字不同但數值相同,要分開計算,才不會誤報差異。
const num = x => x === '' ? null : Number(x);
// 逐格比較:textDiff 是文字不同的格數,diff 是數值真的不同的格數。
let diff = 0, textDiff = 0; a.forEach((r, i) => r.forEach((v, j) => { if (v !== b[i][j]) textDiff++; if (num(v) !== num(b[i][j])) diff++; }));
const sameBytes = sha(outF) === sha(oldF);
const d = new Date(), p = x => String(x).padStart(2, '0');
const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
const logF = path.join(R, 'qc', 'cleaning_log', `${stamp}_three_rules_set_missing.md`);
// 寫清理紀錄:逐格列出原值 → 空白。
fs.writeFileSync(logF, [
  '# 資料清理紀錄(三規則 → missing)', '',
  `- 時間:${stamp.replace('_', ' ')}`,
  '- 輸入:`pima-indians-diabetes.data.csv`(原始檔不修改;SHA-256 ' + before + ',處理前後相同)',
  '- 輸出:`pima-indians-diabetes.clean_v2.csv`(含表頭,missing 為空白)',
  '- 腳本:`scripts/clean_three_rules.js`',
  '- 規則(依使用者指示):' + RULES.map(r => r.desc).join(';') + ' → missing',
  '- 檔案列號含輸出檔表頭列(第 2 列為第一筆資料);「原始資料列」為原始檔列號(無表頭)。', '',
  '| 輸出檔列號 | 原始資料列 | 欄位 | 原值 | 新值 | 規則 |', '|---|---|---|---|---|---|',
  ...changes.map(c => `| ${c.line} | ${c.raw} | ${c.name} | ${c.old} | (missing) | ${c.rule} |`), '',
  `共 ${changes.length} 個儲存格被設為 missing。其餘資料(含 0 值)未改動。`,
  `與 12-17 版 \`pima-indians-diabetes.clean.csv\` 比對(資料列 ${a.length} 列,不含表頭):數值差異 ${diff} 格;文字差異 ${textDiff} 格(本檔保留原始檔的數字寫法如 31.0、0.420,clean.csv 寫成 31、0.42,僅格式不同);位元組${sameBytes ? '完全相同' : '不同'}。clean.csv 未被覆蓋。`, ''].join('\n'));
// 在畫面上印出結果摘要。
pb.done('完成');
console.log(`變更 ${changes.length} 格;與 clean.csv 數值差異 ${diff} 格、文字差異 ${textDiff} 格;位元組相同=${sameBytes}`);
console.log(changes.map(c => `  原始第 ${c.raw} 列 ${c.name}: ${c.old} → missing`).join('\n'));
console.log('紀錄:' + logF);
