# 2026-12-17 11:00 安裝 karpathy/autoresearch
- 目的:依使用者要求安裝 https://github.com/karpathy/autoresearch.git 並說明用法。
- 安裝位置:`C:\Users\<USER>\Desktop\autoresearch`(專案資料夾之外,避免汙染本 git 儲存庫)。
- 指令:
  - `git clone https://github.com/karpathy/autoresearch.git autoresearch`
  - `uv sync`(約 10 分鐘以上,exit 0;torch==2.9.1+cu128)
  - 驗證:`uv run python -c "import torch..."` → torch 2.9.1+cu128、CUDA 可用、GPU = NVIDIA GeForce RTX 5060 Laptop (8151 MiB)
- 未執行:`uv run prepare.py`(會下載資料、訓練 tokenizer)、`uv run train.py`(約 5 分鐘訓練),尚未驗證能否在此 GPU/Windows 跑通。
- 風險:README 寫明在 H100 測試,僅支援單張 NVIDIA GPU;本機 8GB VRAM 可能需調小參數;Windows 另有 fork jsegov/autoresearch-win-rtx。
- 下一步:使用者決定是否執行 prepare.py 與 train.py。
