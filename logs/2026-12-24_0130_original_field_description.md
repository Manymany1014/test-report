# 2026-12-24 01:30 查原始欄位說明(引用原文)
- 目的:使用者要求提供原始資料欄位說明原文,不可推測。
- 指令:
  - `curl -m 30 https://sci2s.ugr.es/keel/dataset/data/classification/pima-names.txt` -> 成功,取得原文(KEEL 版,內容為 NIDDK 說明)。
  - `curl https://www2.stat.duke.edu/courses/Fall00/sta290/datasets/pima.info` -> 連線逾時(exit 28),本次未能重新取得。
  - `curl https://archive.ics.uci.edu/ml/machine-learning-databases/pima-indians-diabetes/pima-indians-diabetes.names` -> HTTP 404。
  - UCI static/public/34/diabetes.zip -> 取得但是另一份資料集(Diabetes,非 Pima),不採用。
- 結果:欄位原文見 KEEL names 檔;docs/field_definitions.md 的欄位表與其一致。
- 注意:KEEL 版 Class 為 tested_negative / tested_positive;原文未寫 Glucose 單位。docs 中 "Missing: None"、類別 500/268、"at least 200 mg/dl" 等出自 Duke 檔(前次已核對,本次無法重連複驗)。
- 暫存檔在 $CLAUDE_JOB_DIR/tmp,未寫入專案資料檔。
