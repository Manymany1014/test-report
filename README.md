# Pima 糖尿病預測分析報告

下載 `index.html` 後用瀏覽器開啟即可閱讀。

內容:資料處理、補值、描述性統計、模型訓練曲線與結果,每張圖表附白話說明。

資料來源:KEEL Pima Indians Diabetes。

## 網頁版(開啟 GitHub Pages 後)

- 分析報告:https://manymany1014.github.io/test-report/
- 互動式描述性統計:https://manymany1014.github.io/test-report/interactive.html

## 專案檔案

- `scripts/`:程式(附中文教學註解),入門見 `scripts/新手導讀.md`
- `pima-indians-diabetes.*.csv`:原始與處理後資料
- `qc/`:品質檢查與清理紀錄
- `report/`:各種報告
- `logs/`:執行紀錄
- `autoresearch/loop-261224-1001/`:補值改良紀錄

在專案根目錄用 Node.js 執行,例如 `node scripts/auc_logistic.js final=pima-indians-diabetes.imputed.csv`。
