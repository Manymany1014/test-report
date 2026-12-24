# 2026-12-15 15:00 Pima 完整流程重做
- 目的:依今天 10:12–12:06 操作紀錄,在本資料夾重做全流程(原檔案不在此資料夾)。
- 指令:
  - `curl -sSL -o pima-indians-diabetes.data.csv https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv`(768 列)
  - `node scripts/pima_pipeline.js`
- 輸出:insulin_plus2.csv、clean.csv、docs/field_definitions.md、qc/qc_report.md、qc/cleaning_log/2026-12-15_*_set_missing.md、report/pima_report.html
- 結果:無重複/空白;0 值筆數 Glucose 5、BloodPressure 35、SkinThickness 227、Insulin 374、BMI 11;設為 missing:BMI 67.1(檔案列 179)、Age 81(列 461)、SkinThickness 99(列 581)。
- 驗證:報告 JS 以 stub DOM 在 node 執行 6 種組合無錯、無 NaN;未在真實瀏覽器開啟(內建瀏覽器無法開本機檔)。
- 問題:BMI「67」解讀為 67–68 區間,僅 1 筆(67.1);insulin+2 對全部列(含 0)加 2。
- 下一步:決定是否把其他欄位的 0 轉為 missing。
