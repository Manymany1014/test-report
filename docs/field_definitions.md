# Pima Indians Diabetes 欄位定義

資料檔 `pima-indians-diabetes.data.csv`:768 列 × 9 欄,**無表頭**,欄位順序如下。

## 來源(皆已實際開啟核對)
- UCI 原始說明(Duke 鏡像):https://www2.stat.duke.edu/courses/Fall00/sta290/datasets/pima.info
- KEEL 版 names 檔(含各欄範圍):https://sci2s.ugr.es/keel/dataset/data/classification/pima-names.txt
- 資料檔:https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv

| # | 本專案欄名 | 原始縮寫(KEEL) | 原文定義 | 原始範圍(KEEL header) |
|---|---|---|---|---|
| 1 | Pregnancies | Preg | Number of times pregnant | 0 – 17 |
| 2 | Glucose | Plas | Plasma glucose concentration a 2 hours in an oral glucose tolerance test | 0 – 199 |
| 3 | BloodPressure | Pres | Diastolic blood pressure (mm Hg) | 0 – 122 |
| 4 | SkinThickness | Skin | Triceps skin fold thickness (mm) | 0 – 99 |
| 5 | Insulin | Insu | 2-Hour serum insulin (mu U/ml) | 0 – 846 |
| 6 | BMI | Mass | Body mass index (weight in kg/(height in m)^2) | 0 – 67.1 |
| 7 | DiabetesPedigreeFunction | Pedi | Diabetes pedigree function | 0.078 – 2.42 |
| 8 | Age | Age | Age (years) | 21 – 81 |
| 9 | Outcome | Class | Class variable (0 or 1);1 = tested positive for diabetes | 0 / 1 |

## 原始說明的重點
- 對象:皆為 21 歲以上、Pima 印地安血統的女性;居住於美國亞利桑那州 Phoenix 附近。
- 類別分布:0 = 500 筆,1 = 268 筆。
- 原始說明聲稱 Missing Attribute Values: None;但實際上多個欄位以 **0** 表示缺值(見 qc 報告),這是對資料的觀察,不是原文說明。
- 葡萄糖單位:原文欄位定義未標單位;同一份說明在診斷標準處寫 "at least 200 mg/dl",據此推測為 mg/dl,但屬推論。
- Diabetes pedigree function:原文僅稱為函數,無單位定義。
- 欄名 Pregnancies 等為常見重新命名,非原始縮寫。
