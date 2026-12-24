# 2026-12-24 重做清理:三規則 → missing
- 目的:使用者要求再做一次清理:SkinThickness=99、BMI 67 數值、Age 81 設為 missing。
- 指令:`node scripts/clean_three_rules.js`(progress.js);規則 BMI 沿用 12-17 的「67–68 之間」。
- 輸入:pima-indians-diabetes.data.csv(SHA-256 6bfe5d0f…154af,前後相同)
- 輸出:pima-indians-diabetes.clean_v2.csv;qc/cleaning_log/2026-12-24_0100_three_rules_set_missing.md
- 結果:3 格:原始第 178 列 BMI 67.1、第 460 列 Age 81、第 580 列 SkinThickness 99 → 空白。
- 與 clean.csv 比對:資料列數值差異 0 格;文字差異 167 格(僅數字寫法,如 31.0 vs 31)。clean.csv 未覆蓋。
- 問題與修正:第一版比對把表頭轉數字成 NaN,誤報「差異 9 格」並寫入 cleaning_log;已刪除該錯誤紀錄、修正腳本(去掉表頭、分數值/文字差異)後重跑。
- 另:今天稍早的 clean_skin99.csv(僅 99 一格)仍保留,與本檔用途不同。
- 下一步:是否以 clean_v2 取代 clean.csv、或重跑補值,需使用者決定。
