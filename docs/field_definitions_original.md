# Pima Indians Diabetes 欄位說明(原始英文原文)

- 來源:KEEL 版 names 檔 https://sci2s.ugr.es/keel/dataset/data/classification/pima-names.txt
- 取得日期:2026-12-24(以 curl 下載,以下為逐字引用,未修改)
- 對應資料檔:`pima-indians-diabetes.data.csv`(768 列 × 9 欄、無表頭;欄位順序同下列 1–8,第 9 欄為 Class/Outcome)

## 原文

```
Pima Indians Diabetes data set

1: Description.

From National Institute of Diabetes and Digestive and Kidney Diseases. Several constraints were placed on the selection of these instances from a larger database. In particular, all patients here are females at least 21 years old of Pima Indian heritage. 

The class label represents if the person has not diabetes (tested_negative) or the person has diabetes (tested_positive). 

Attribute information: 

1. Preg = Number of times pregnant 
2. Plas = Plasma glucose concentration a 2 hours in an oral glucose tolerance test 
3. Pres = Diastolic blood pressure (mm Hg) 
4. Skin = Triceps skin fold thickness (mm) 
5. Insu = 2-Hour serum insulin (mu U/ml) 
6. Mass = Body mass index (weight in kg/(height in m)^2) 
7. Pedi = Diabetes pedigree function 
8. Age = Age (years)

2: Type.			Classification	
3: Origin.			Real world
4: Instances.		768
5: Features.		8
6: Classes.			2	
7: Missing values.	No

8: Header.

@relation pima
@attribute Preg real [0.0, 17.0]
@attribute Plas real [0.0, 199.0]
@attribute Pres real [0.0, 122.0]
@attribute Skin real [0.0, 99.0]
@attribute Insu real [0.0, 846.0]
@attribute Mass real [0.0, 67.1]
@attribute Pedi real [0.078, 2.42]
@attribute Age real [21.0, 81.0]
@attribute Class {tested_negative, tested_positive}
@inputs Preg, Plas, Pres, Skin, Insu, Mass, Pedi, Age
@outputs Class
```

## 與資料檔的對照(中文欄名來自本專案,非原文)

| # | 原文縮寫 | 本專案欄名 |
|---|---|---|
| 1 | Preg | Pregnancies |
| 2 | Plas | Glucose |
| 3 | Pres | BloodPressure |
| 4 | Skin | SkinThickness |
| 5 | Insu | Insulin |
| 6 | Mass | BMI |
| 7 | Pedi | DiabetesPedigreeFunction |
| 8 | Age | Age |
| 9 | Class | Outcome |

## 原文沒寫的事
- 未標示 Plas(Glucose)與 Pedi 的單位。
- 原文寫 "Missing values. No";但實際資料中 Insulin 374、SkinThickness 227、BloodPressure 35、BMI 11、Glucose 5 筆為 0(對資料檔的觀察,非原文說明)。
- 原文 Class 為 tested_negative / tested_positive;CSV 中以 0/1 表示,此對應為慣例,非原文所寫。
