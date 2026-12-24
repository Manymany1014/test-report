# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 專案狀態
已有資料處理流程:原始資料 → 清理(0 視為缺值)→ 補值,並有 QC 與 HTML 報告。尚無建置/測試設定(純 Node.js 腳本,無 package.json)。

## 執行 Log(必須遵守)
- 每次執行任務都要在 `logs/` 建立 log 紀錄,檔名 `YYYY-MM-DD_HHMM_<主題>.md`。
- 內容:日期時間、目的、執行的指令/腳本、輸入/輸出檔案路徑、結果摘要、問題、下一步待辦。
- 開始新任務或重新執行時,先讀 `logs/` 中最新的 log 以銜接進度。
- log 需足以重現:記錄完整指令、參數、使用的檔案版本與執行結果,讓下次能直接重新執行並接續。

## 進度條(必須遵守)
- 所有執行都要顯示進度條。專案內腳本一律引入 `scripts/progress.js`(顯示步驟、百分比、已完成/總數、耗時)。
- 非 TTY 環境(如 Claude Code 的 Bash 工具)每 10% 輸出一行;無法估計總量時明說,不編造百分比。

## 回應原則
- 任何回應都必須有證據且正確,不可編造;欄位定義等事實須引用來源(見 `docs/field_definitions.md`)。

## 清理紀錄(必須遵守)
- 只要修改、清理、補值或衍生處理原始資料(含任何會改變儲存格值的步驟),都必須在 `qc/cleaning_log/` 留下紀錄,檔名 `YYYY-MM-DD_HHMM_<主題>.md`。
- 內容:時間、輸入/輸出檔、規則(依誰的指示)、逐格變更表(檔案列號、欄位、原值、新值)、變更總數、未改動的說明。
- 原始檔 `pima-indians-diabetes.data.csv` 本身不得修改;處理結果一律輸出為新檔。純檢查(QC)不改資料,結果放 `qc/` 根目錄,不放 `cleaning_log/`。
- 腳本若會產生清理/補值檔,必須自動寫此紀錄(如 `impute_pima.js`)。

## 資料與目錄
- `pima-indians-diabetes.data.csv`:原始資料,768 列 × 9 欄、無表頭,**不得修改**。
- `pima-indians-diabetes.insulin_plus_2.csv`:Insulin 全部 +2 的副本。
- `pima-indians-diabetes.clean.csv`:清理版(含表頭,missing 為空白)。
- `pima-indians-diabetes.clean_skin99.csv`:只把 SkinThickness=99(原始第 580 筆)設為 missing 的清理版;`node scripts/clean_skin99.js`,紀錄見 `qc/cleaning_log/*_skin99_set_missing.md`。
- `pima-indians-diabetes.clean_v2.csv`:三規則(SkinThickness=99、BMI 67–68、Age=81 → missing)重跑版,數值與 clean.csv 完全相同,僅保留原始檔數字寫法;`node scripts/clean_three_rules.js`。
- `pima-indians-diabetes.imputed.csv`:補值版(由 clean.csv 產生,0 與 missing 已補)。Glucose=117、BloodPressure=72、BMI=32.3、Age=29 用中位數;SkinThickness、Insulin 用自行實作的 MICE(不含 Outcome,seed 20261217+m,M=50;2026-12-24 起採 autoresearch 後的模型:Insulin 取 log、SkinThickness 原始尺度,詳見 cleaning_log)。舊版備份為 `pima-indians-diabetes.imputed_v1.csv`。評估:`scripts/eval_impute.js`(遮蔽 NRMSE)、`scripts/auc_logistic.js`、`scripts/auc_train_test.js`(AUC)。補值屬推估,MICE 未與 sklearn/R mice 交叉驗證。
- `qc/`:QC 結果;`qc/cleaning_log/`:每次修改/清理原始資料時必須在此留下紀錄。
- `report/pima_report_all.html`:互動式描述性統計報告(原始/原始0視為缺值/清理/補值四種檢視、Outcome 篩選、單一檔案離線可開);同資料表輸出於 `report/pima_report_all_stats.csv`、`_corr.csv`、`_group_compare.csv`;產生:`node scripts/build_report_all.js`(範本 `scripts/report_all_template.html`)。
- `report/pima_report.html`:互動式描述性統計報告;`scripts/pima_pipeline.js`:產生以上全部檔案(`node scripts/pima_pipeline.js`)。
- `scripts/impute_pima.js`:補值,`node scripts/impute_pima.js`(輸入 clean.csv,輸出 imputed.csv 並寫 `qc/cleaning_log/*_impute.md`)。
- `scripts/progress.js`:共用進度條。
- `autoresearch/`:uditgoenka/autoresearch 的 clone(skill 已複製到 ~/.claude;hooks 刻意未安裝)。
- `.env` 已列入 .gitignore。
- 環境:本機 Windows 應用程式控制原則封鎖 python(os error 4551),腳本一律用 Node.js,勿用 python/uv。

## 欄位定義(Pima Indians Diabetes,詳見 docs/field_definitions.md;英文原文逐字見 docs/field_definitions_original.md)
欄位順序(原文縮寫 → 本專案欄名,括號為原文範圍):
1. Preg → Pregnancies:Number of times pregnant(0–17)
2. Plas → Glucose:Plasma glucose concentration a 2 hours in an oral glucose tolerance test(0–199)
3. Pres → BloodPressure:Diastolic blood pressure (mm Hg)(0–122)
4. Skin → SkinThickness:Triceps skin fold thickness (mm)(0–99)
5. Insu → Insulin:2-Hour serum insulin (mu U/ml)(0–846)
6. Mass → BMI:Body mass index (weight in kg/(height in m)^2)(0–67.1)
7. Pedi → DiabetesPedigreeFunction:Diabetes pedigree function(0.078–2.42)
8. Age → Age:Age (years)(21–81)
9. Class → Outcome:tested_negative / tested_positive,CSV 以 0/1 表示(1=陽性;此對應為慣例,非原文所寫)

來源:KEEL names 檔(2026-12-24 已取回原文);對象為 21 歲以上 Pima 印地安女性。
原文沒寫的事,不可當作原文引用:Glucose 與 Pedi 的單位;"0 代表缺值"(原文反而寫 Missing values: No)。實際資料中 Insulin 374、SkinThickness 227、BloodPressure 35、BMI 11、Glucose 5 筆為 0,疑似缺值(對資料的觀察)。Pregnancies 的 0(111 筆)為合理值。
