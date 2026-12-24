# 2026-12-24 10:25 採用最終補值模型
- 目的:使用者「我選用最終模型的結果」。
- 指令:`cp pima-indians-diabetes.imputed.csv pima-indians-diabetes.imputed_v1.csv`;`node scripts/impute_pima.js`(分支 autoresearch/impute-nrmse,commit 6285175);附加逐格變更表;`node scripts/auc_train_test.js final=pima-indians-diabetes.imputed.csv`、`node scripts/auc_logistic.js final=pima-indians-diabetes.imputed.csv`
- 輸出:imputed.csv(SHA-256 2942d4ca…9995)、imputed_v1.csv(dbc9f680…02e6)、qc/cleaning_log/2026-12-24_1025_impute.md(655 格)、CLAUDE.md 補值說明更新。
- 結果:CV AUC 0.8347(5-fold×10);train CV 0.8275;test AUC 0.8619(seed 42);100 次切分 test 平均 0.8348。原始檔 SHA-256 未變。
- 未做:report/pima_report_all.html 與 pima_report.html 的補值檢視仍是舊版;未 commit 本次變更、未合併分支。
- 下一步:是否重建 HTML 報告、合併分支。
