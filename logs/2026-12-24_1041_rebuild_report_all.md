# 2026-12-24 10:41 重建 pima_report_all.html
- 目的:使用者要求以最終模型的 imputed.csv 重建報告。
- 指令:`node scripts/build_report_all.js`
- 輸入:data.csv(SHA-256 6bfe5d0f…154af)、clean.csv、imputed.csv(2942d4ca…9995),皆唯讀。
- 輸出(覆蓋):report/pima_report_all.html、pima_report_all_stats.csv、_corr.csv、_group_compare.csv
- 結果:HTML 內嵌補值資料與 imputed.csv 逐格一致;補值版 SkinThickness mean 28.70 / sd 9.35,Insulin mean 155.96 / sd 103.54。
- 下一步:未 commit、未合併分支。
