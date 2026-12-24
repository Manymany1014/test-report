# 資料清理紀錄(三規則 → missing)

- 時間:2026-12-24 0100
- 輸入:`pima-indians-diabetes.data.csv`(原始檔不修改;SHA-256 6bfe5d0f379d17a0e0819b996407e3c09bf80febd4287f2ed212190dfff154af,處理前後相同)
- 輸出:`pima-indians-diabetes.clean_v2.csv`(含表頭,missing 為空白)
- 腳本:`scripts/clean_three_rules.js`
- 規則(依使用者指示):SkinThickness = 99;BMI 在 67 – 68 之間;Age = 81 → missing
- 檔案列號含輸出檔表頭列(第 2 列為第一筆資料);「原始資料列」為原始檔列號(無表頭)。

| 輸出檔列號 | 原始資料列 | 欄位 | 原值 | 新值 | 規則 |
|---|---|---|---|---|---|
| 179 | 178 | BMI | 67.1 | (missing) | BMI 在 67 – 68 之間 |
| 461 | 460 | Age | 81 | (missing) | Age = 81 |
| 581 | 580 | SkinThickness | 99 | (missing) | SkinThickness = 99 |

共 3 個儲存格被設為 missing。其餘資料(含 0 值)未改動。
與 12-17 版 `pima-indians-diabetes.clean.csv` 比對(資料列 768 列,不含表頭):數值差異 0 格;文字差異 167 格(本檔保留原始檔的數字寫法如 31.0、0.420,clean.csv 寫成 31、0.42,僅格式不同);位元組不同。clean.csv 未被覆蓋。
