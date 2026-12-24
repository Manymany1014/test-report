# 2026-12-24 01:00 Insulin +2 副本(驗證既有檔)

## 目的
使用者要求:複製 pima-indians-diabetes.data.csv,並把 Insulin 全部加 2。

## 發現
`pima-indians-diabetes.insulin_plus2.csv` 已存在(12/17 由 scripts/pima_pipeline.js 產生,23,280 bytes),故未重新產生、未覆蓋。

## 驗證(node 內聯腳本,逐列比對)
- 條件:以原始檔每列的第 5 欄(Insulin)+2、其他欄位不變,與 plus2 檔比對。
- 結果:768 列,不符 0 列。範例:`6,148,72,35,0,33.6,0.627,50,1` -> `6,148,72,35,2,33.6,0.627,50,1`。
- 原始檔 Insulin=0 的有 374 列;依「全部 +2」字面處理,這些變成 2(0 疑似缺值,補 2 後不再是 0,分析時需留意)。

## 未動
原始檔 pima-indians-diabetes.data.csv 未修改(未寫入),故無 cleaning_log。

## 下一步
若要重新產生或另存新檔名,告知即可。
