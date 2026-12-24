# 2026-12-24 01:10 改檔名 insulin_plus2 -> insulin_plus_2

- 目的:使用者指出檔名有錯,選定新名 `pima-indians-diabetes.insulin_plus_2.csv`。
- 指令:`mv pima-indians-diabetes.insulin_plus2.csv pima-indians-diabetes.insulin_plus_2.csv`;`sed -i 's/insulin_plus2\.csv/insulin_plus_2.csv/' scripts/pima_pipeline.js CLAUDE.md`
- 內容未變(僅更名)。原始檔未動,無 cleaning_log。
- 舊 log(12-15、12-17、12-24_0100)仍寫舊名,屬歷史紀錄,未改。
- 下一步:無。重跑 pipeline 會產生新檔名。
