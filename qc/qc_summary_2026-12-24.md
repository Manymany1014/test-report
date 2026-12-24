# Pima 原始資料 QC 結果摘要

- 日期:2026-12-24
- 輸入:`pima-indians-diabetes.data.csv`(唯讀;SHA-256 `6bfe5d0f379d17a0e0819b996407e3c09bf80febd4287f2ed212190dfff154af`,檢查前後相同,未修改)
- 完整報告:`qc/qc_raw_extended_2026-12-24.md`;腳本:`scripts/qc_pima_extended.js`
- 既有基礎報告:`qc/qc_report.md`(12-17,結構/0 值/文件範圍/IQR/類別分布)

## 結論
資料格式乾淨,沒有真正的空值,但有大量用 0 代替的隱性缺值。

## 1. 遺漏值
- 真正空值/NA:0。
- 疑似缺值(0 在生理上不可能):

| 欄位 | 0 的筆數 |
|---|---|
| Insulin | 374 |
| SkinThickness | 227 |
| BloodPressure | 35 |
| BMI | 11 |
| Glucose | 5 |

- 每列缺值欄位數:0 欄 392 列、1 欄 142 列、2 欄 199 列、3 欄 28 列、4 欄 7 列。
- SkinThickness 與 Insulin 同時為 0:227 列。
- 缺值率在 Outcome 0/1 之間差異不大(Insulin 47.2% vs 51.5%);僅看比例,未做統計檢定。
- Pregnancies 的 0(111 筆)為合理值。

## 2. 數值範圍
- 所有欄位落在資料集原文範圍內(原文下限含 0,故 0 不算超出)。
- 自訂寬鬆生理門檻(非原文)下,非 0 值僅 2 筆待人工複核:
  - 列 598:BloodPressure = 24
  - 列 580:SkinThickness = 99

## 3. 其他檢查
- 格式:LF、無 BOM、無空白行、無非 ASCII、768 列 × 9 欄、無非數值儲存格;結尾無換行。
- 型別:僅 BMI、DiabetesPedigreeFunction 有小數,其餘為整數。
- 重複:完全重複列 0;特徵相同但標籤不同 0。
- 跨欄一致性:Pregnancies > Age−12 為 0;Glucose ≥200 且 Outcome=0 為 0;BMI=0 但 SkinThickness>0 為 2 列。
- 分布:Insulin 偏度 2.17、DiabetesPedigreeFunction 偏度 1.92(右偏明顯)。
- 相關:與 Outcome 最高為 Glucose(r=0.495);特徵間最高為 SkinThickness–BMI(r=0.648)。
- 類別:Outcome=1 為 268(34.9%),Outcome=0 為 500(65.1%);分層切分。

## 限制
- 合理範圍門檻為自訂啟發式,非資料集原文。
- 缺值機制(MCAR/MAR)未做統計檢定。
