# Pima 資料 QC 報告

- 產生時間:2026-12-17 12:09
- 輸入:`pima-indians-diabetes.data.csv`(唯讀,未修改)
- 腳本:`scripts/pima_pipeline.js`

## 1. 結構
- 列數:768(原始說明:768)
- 欄位數非 9 的列:0
- 空白或非數值儲存格:0
- 完全重複的列:0

## 2. 缺值
- 真正的空值/NA:0。原始說明稱無缺值,但下表顯示多欄以 0 代替缺值(生理上不可能為 0)。

| 欄位 | 值為 0 的筆數 | 比例 | 生理上 0 是否合理 |
|---|---|---|---|
| Pregnancies | 111 | 14.5% | 是 |
| Glucose | 5 | 0.7% | 否(疑似缺值) |
| BloodPressure | 35 | 4.6% | 否(疑似缺值) |
| SkinThickness | 227 | 29.6% | 否(疑似缺值) |
| Insulin | 374 | 48.7% | 否(疑似缺值) |
| BMI | 11 | 1.4% | 否(疑似缺值) |
| DiabetesPedigreeFunction | 0 | 0.0% | 是 |
| Age | 0 | 0.0% | 是 |
| Outcome | 500 | 65.1% | 是 |

## 3. 數值範圍(對照 KEEL header 所列原始範圍)

| 欄位 | 實際 min | 實際 max | 文件範圍 | 超出範圍筆數 |
|---|---|---|---|---|
| Pregnancies | 0 | 17 | 0 – 17 | 0 |
| Glucose | 0 | 199 | 0 – 199 | 0 |
| BloodPressure | 0 | 122 | 0 – 122 | 0 |
| SkinThickness | 0 | 99 | 0 – 99 | 0 |
| Insulin | 0 | 846 | 0 – 846 | 0 |
| BMI | 0 | 67.100 | 0 – 67.1 | 0 |
| DiabetesPedigreeFunction | 0.078 | 2.420 | 0.078 – 2.42 | 0 |
| Age | 21 | 81 | 21 – 81 | 0 |
| Outcome | 0 | 1 | 0 – 1 | 0 |

注意:文件範圍的下限包含 0,因此 0 值不會被判為「超出範圍」,需看第 2 節。

## 4. 離群值(IQR 法,1.5×IQR;僅供參考,未修改任何資料)

| 欄位 | 下界 | 上界 | 離群筆數 | 最大離群值 |
|---|---|---|---|---|
| Pregnancies | -6.500 | 13.500 | 4 | 17 |
| Glucose | 36 | 204 | 0 |  |
| BloodPressure | 40 | 104 | 14 | 122 |
| SkinThickness | 1 | 57 | 3 | 99 |
| Insulin | -94.375 | 360.625 | 24 | 846 |
| BMI | 13.850 | 50.250 | 8 | 67.100 |
| DiabetesPedigreeFunction | -0.330 | 1.200 | 29 | 2.420 |
| Age | -1.500 | 66.500 | 9 | 81 |

(對 Glucose、BloodPressure、SkinThickness、Insulin、BMI 計算時已先排除 0 值。)

## 5. 類別分布
- Outcome=0:500;Outcome=1:268(原始說明:500 / 268)
- 非 0/1 的值:0

## 6. 使用者指定關注的極端值
- SkinThickness = 99:1 筆
- BMI 介於 67 – 68:1 筆
- Age = 81:1 筆

## 7. 結論與建議
- 資料結構完整(無空白、無重複、欄位數正確)。
- 最主要問題是 0 代替缺值:Glucose 5 筆、BloodPressure 35 筆、SkinThickness 227 筆、Insulin 374 筆、BMI 11 筆。
- 是否把這些 0 轉為 missing 需由使用者決定;本次未動,只依指示處理第 6 節的三個極端值。
