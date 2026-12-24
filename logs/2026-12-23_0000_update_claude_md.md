# 2026-12-23 更新 CLAUDE.md
- 目的:使用者要求「更新 CLAUDE.md」,讓內容反映目前專案實況。
- 依據:讀 logs/2026-12-17_1135_impute_pima.md、1100/1055(autoresearch)、1028(.gitignore)、1145(進度條)、1210(最新)與 scripts/ 實際檔案。
- 變更(CLAUDE.md):
  - 「專案狀態」:由「空專案」改為已有清理→補值流程;無建置/測試設定。
  - 「資料與目錄」新增:imputed.csv(補值方法與限制)、scripts/impute_pima.js、scripts/progress.js、autoresearch/、.env 已 gitignore、python 被封鎖須用 Node.js。
- 未動:原始資料與其他檔案;未 commit。
- 注意:autoresearch/ 一節依 12-17 log;1055 log 寫安裝在 Desktop 外層、現在實際在專案內(git status 顯示 autoresearch/ 未追蹤),位置以現況為準。
- 下一步:決定是否用 imputed.csv 重產報告;commit。
