# 2026-12-24 10:57 全部腳本加上教學註解
- 目的:使用者(程式小白)要求 scripts/ 內所有程式碼加上清楚的教學註解。
- 範圍:scripts/ 的 11 個 .js 與 report_all_template.html;未含 autoresearch/(第三方下載的專案)。程式語言為 JavaScript,非 Python。
- 做法:只插入註解行($CLAUDE_JOB_DIR/tmp/annotate.js);網頁字串內用 ${/* */''} 不影響輸出。原檔備份在 $CLAUDE_JOB_DIR/tmp/orig(工作刪除後即消失)。
- 驗證:node --check 通過;改前/改後各在副本跑 11 次執行並比對 29 個檔案。僅 pima_report_all.html 與其輸出訊息不同:範本註解隨網頁輸出(檔案約多 2 KB),去掉註解與產生時間後相同。
- 過程問題:第一次因換行格式判斷錯誤未寫入;第二次 eval_impute.js 行號錯誤中止,還原後重做。
- 新增:scripts/新手導讀.md
- 原始檔 SHA-256 6bfe5d0f…154af、imputed.csv 2942d4ca…9995 未變。未 commit。
- 發現(未修):report_all_template.html 區塊 7「資料不足」分支使用尚未宣告的 base,目前資料不會觸發。
