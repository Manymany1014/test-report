# 下載 jbrownlee Pima 原始資料

- 日期:2026-12-23
- 目的:下載 https://raw.githubusercontent.com/jbrownlee/Datasets/master/pima-indians-diabetes.data.csv
- 指令:`mkdir -p downloads/jbrownlee && curl -L --fail --progress-bar -o downloads/jbrownlee/pima-indians-diabetes.data.csv <URL>`(curl 內建進度條,100%)
- 輸出:`downloads/jbrownlee/pima-indians-diabetes.data.csv`(23278 bytes)
- 為避免覆蓋「不得修改」的原始檔,下載到獨立目錄。
- 驗證:與根目錄 `pima-indians-diabetes.data.csv` 的 SHA-256 相同(6bfe5d0f...ff154af),位元組數 23278 相同。
  - `wc -l` 顯示 767,表示末行沒有換行字元;資料為 768 列。
- 問題:無。
- 下一步:無;若需要可刪除 downloads/(內容與原始檔重複)。

## 更新(2026-12-24)
- 使用者要求放在專案根目錄:根目錄的 pima-indians-diabetes.data.csv 與下載檔 `cmp` 逐位元組相同,故未覆蓋(git 無變更);已刪除重複的 downloads/。
