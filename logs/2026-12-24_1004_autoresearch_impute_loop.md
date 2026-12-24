# 2026-12-24 10:04 autoresearch 迴圈:改善補值準確度(5 輪)
- 目的:依使用者同意的設定,降低 impute_pima.js 對 SkinThickness/Insulin 的遮蔽驗證 NRMSE。
- 分支:autoresearch/impute-nrmse(自 master f7fe419 分出,未 push、未合併)。
- 指令:
  - Verify:`node scripts/eval_impute.js`(遮蔽 20%,seed 101–105)
  - 複驗:`node scripts/eval_impute.js --holdout`(seed 901–905,不參與每輪取捨)
  - Guard:`node scripts/eval_impute.js --guard`
  - 每輪流程:修改 → commit → Verify → Guard → 變好保留,否則 git revert(5 輪皆保留)
- 輸入:pima-indians-diabetes.clean.csv(SHA-256 ddd5c5bc…73);原始檔 SHA-256 6bfe5d0f…154af 未變。
- 輸出:scripts/eval_impute.js、scripts/impute_pima.js(修改)、autoresearch/loop-261224-1001/loop-results.tsv、autoresearch/loop-261224-1001/handoff.json
- 結果:工作組 0.88536 → 0.81682;保留組 0.84453 → 0.76901。
  1) M 5→50:0.83875  2) Glucose/Insulin 預測變數取 log:0.83181  3) SkinThickness 原始尺度:0.82079  4) Age²、BMI² 項:0.81903  5) DPF 取 log:0.81682
  - 另一個 docs commit 6285175:更正清理紀錄中的方法說明(數值不變)。
- 補入值分布(mean, sd):SkinThickness 觀察 29.02,10.05;原版 28.15,7.92;新版 27.93,7.41。Insulin 觀察 155.55,118.78;原版 154.02,88.15;新版 156.40,84.73。
- 未做:未重新產生 imputed.csv(SHA-256 dbc9f680…02e6 不變)、未寫新的 cleaning_log(沒有產生任何資料檔);未跑 fork-and-flush。
- 問題:NRMSE 只衡量單點預測;平均多份補值使補入值變異偏小。兩組遮蔽取自同一份資料,非獨立資料驗證。
- 下一步:使用者決定是否合併分支、是否重新產生 imputed.csv(`node scripts/impute_pima.js`,會自動寫 cleaning_log)。
