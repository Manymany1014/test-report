# Pima 原始資料 進階 QC 報告

- 產生時間:2026-12-24 00:39(本地時間)
- 輸入:`pima-indians-diabetes.data.csv`(唯讀,未修改)
- 腳本:`scripts/qc_pima_extended.js`(補充 `qc/qc_report.md` 未涵蓋的項目)
- 「合理範圍」門檻是本腳本自訂的寬鬆啟發式,**不是資料集原文**;超出者僅標記待人工判斷,未刪改。

## 1. 檔案格式
| 項目 | 結果 |
|---|---|
| 位元組數 | 23278 |
| UTF-8 BOM | 無 |
| 換行 | CRLF 0、LF 767、結尾換行 無 |
| 資料列數 | 768 |
| 空白行 | 0 |
| 儲存格前後含空白的列 | 0 |
| 非 ASCII 字元 | 無 |
| 欄位數≠9 的列 | 0 |
| 空白/非數值儲存格 | 0 |

## 2. 型別與精度
| 欄位 | 非整數筆數 | 最大小數位數 | 相異值個數 |
|---|---|---|---|
| Pregnancies | 0 | 0 | 17 |
| Glucose | 0 | 0 | 136 |
| BloodPressure | 0 | 0 | 47 |
| SkinThickness | 0 | 0 | 51 |
| Insulin | 0 | 0 | 186 |
| BMI | 676 | 1 | 248 |
| DiabetesPedigreeFunction | 768 | 3 | 517 |
| Age | 0 | 0 | 52 |
| Outcome | 0 | 0 | 2 |

預期:除 BMI、DiabetesPedigreeFunction 外皆為整數(推論,原文只標 real)。

## 3. 臨床合理範圍(非 0 值;自訂門檻)
| 欄位 | 門檻 | 疑似缺值(0) | 低於門檻 | 高於門檻 | 非 0 實際 min | 非 0 實際 max |
|---|---|---|---|---|---|---|
| Pregnancies | 0 – 20 | 0 | 0 | 0 | 0 | 17 |
| Glucose | 40 – 400 | 5 | 0 | 0 | 44 | 199 |
| BloodPressure | 30 – 140 | 35 | 1 | 0 | 24 | 122 |
| SkinThickness | 4 – 80 | 227 | 0 | 1 | 7 | 99 |
| Insulin | 1 – 900 | 374 | 0 | 0 | 14 | 846 |
| BMI | 12 – 70 | 11 | 0 | 0 | 18.2 | 67.1 |
| Age | 21 – 100 | 0 | 0 | 0 | 21 | 81 |

超出門檻的列(最多列 30 筆):
- 列598 BloodPressure=24(< 30)
- 列580 SkinThickness=99(> 80)

## 4. 隱性缺值(0)型態
每列疑似缺值欄位數(只算 Glucose、BloodPressure、SkinThickness、Insulin、BMI):
| 缺值欄位數 | 列數 | 比例 |
|---|---|---|
| 0 | 392 | 51.0% |
| 1 | 142 | 18.5% |
| 2 | 199 | 25.9% |
| 3 | 28 | 3.6% |
| 4 | 7 | 0.9% |

兩兩共同缺值(同一列同時為 0):
| 組合 | 列數 |
|---|---|
| SkinThickness&Insulin | 227 |
| BloodPressure&Insulin | 35 |
| BloodPressure&SkinThickness | 33 |
| Insulin&BMI | 10 |
| SkinThickness&BMI | 9 |
| BloodPressure&BMI | 7 |
| Glucose&Insulin | 4 |

各欄在 Outcome 0 / 1 之中的缺值比例(若差異大,缺值可能非隨機,補值需謹慎):
| 欄位 | Outcome=0 缺值率 | Outcome=1 缺值率 |
|---|---|---|
| Glucose | 0.6% | 0.7% |
| BloodPressure | 3.8% | 6.0% |
| SkinThickness | 27.8% | 32.8% |
| Insulin | 47.2% | 51.5% |
| BMI | 1.8% | 0.7% |

## 5. 跨欄一致性
| 檢查 | 筆數 | 備註 |
|---|---|---|
| Pregnancies > Age − 12(假設初經 ≥12 歲,啟發式) | 0 |  |
| SkinThickness=0 但 Insulin>0 | 0 |  |
| Glucose ≥200 但 Outcome=0(臨床上血糖偏高卻為陰性,僅供檢視,不必然是錯誤) | 0 |  |
| BMI=0 但 SkinThickness>0 | 2 |  |
| DiabetesPedigreeFunction ≤ 0 | 0 |  |
| SkinThickness=0 且 Insulin=0(共同缺值) | 227 | |

## 6. 重複
- 完全重複列:0
- 8 個特徵相同的列群(不含 Outcome):0 群
- 其中特徵相同但 Outcome 不同(標籤衝突):0 群

## 7. 分布(已排除疑似缺值的 0)
| 欄位 | n | mean | sd | min | Q1 | median | Q3 | max | 偏度 |
|---|---|---|---|---|---|---|---|---|---|
| Pregnancies | 768 | 3.85 | 3.37 | 0 | 1 | 3 | 6 | 17 | 0.90 |
| Glucose | 763 | 121.69 | 30.54 | 44 | 99 | 117 | 141 | 199 | 0.53 |
| BloodPressure | 733 | 72.41 | 12.38 | 24 | 64 | 72 | 80 | 122 | 0.13 |
| SkinThickness | 541 | 29.15 | 10.48 | 7 | 22 | 29 | 36 | 99 | 0.69 |
| Insulin | 394 | 155.55 | 118.78 | 14 | 76.25 | 125 | 190 | 846 | 2.17 |
| BMI | 757 | 32.46 | 6.92 | 18.2 | 27.5 | 32.3 | 36.6 | 67.1 | 0.59 |
| DiabetesPedigreeFunction | 768 | 0.47 | 0.33 | 0.078 | 0.24375 | 0.3725 | 0.62625 | 2.42 | 1.92 |
| Age | 768 | 33.24 | 11.76 | 21 | 24 | 29 | 41 | 81 | 1.13 |

偏度絕對值 >1 表示明顯右/左偏,建模時可考慮轉換。

## 8. 相關性(Pearson,成對排除疑似缺值)
與 Outcome:
| 欄位 | r |
|---|---|
| Glucose | 0.495 |
| BMI | 0.314 |
| Insulin | 0.303 |
| SkinThickness | 0.259 |
| Age | 0.238 |
| Pregnancies | 0.222 |
| DiabetesPedigreeFunction | 0.174 |
| BloodPressure | 0.171 |

特徵間絕對值最高前 5 組(共線性檢查):
| 欄位 A | 欄位 B | r |
|---|---|---|
| SkinThickness | BMI | 0.648 |
| Glucose | Insulin | 0.581 |
| Pregnancies | Age | 0.544 |
| BloodPressure | Age | 0.330 |
| BloodPressure | BMI | 0.289 |

## 9. 類別平衡
- Outcome=1:268(34.9%);Outcome=0:500(65.1%)。比例約 1:1.87,建模時需考慮不平衡(分層切分、評估用 AUC/PR 等)。
