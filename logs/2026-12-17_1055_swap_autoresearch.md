# 2026-12-17 10:55 改裝 uditgoenka/autoresearch
- 目的:停止並卸載 karpathy/autoresearch,改安裝 https://github.com/uditgoenka/autoresearch.git。
- 卸載:確認 remote 為 karpathy/autoresearch 後,`rm -rf C:\Users\<USER>\Desktop\autoresearch`(含 .venv)。uv 全域快取未清除。
- 安裝:
  - `git clone https://github.com/uditgoenka/autoresearch.git` → `C:\Users\<USER>\Desktop\autoresearch`
  - 手動複製(README Option C 全域版):`.claude/skills/autoresearch` → `~/.claude/skills/autoresearch`;`.claude/commands/autoresearch/`(13 個子指令)與 `autoresearch.md` → `~/.claude/commands/`
- 刻意未做:`scripts/install.sh --claude --global`,因它會改寫全域 `~/.claude/settings.json` 註冊多個 hooks(PreToolUse 攔截 Write/Bash/Read 等、UserPromptSubmit 等)。hooks 未安裝。
- 驗證:檔案已複製;尚未重啟 Claude Code,未實際執行 /autoresearch。
- 下一步:重啟 Claude Code 後才能使用;決定是否安裝 hooks。
