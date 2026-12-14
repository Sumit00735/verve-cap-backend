# Git hooks

Run once after clone (enables commit-msg hook that strips Cursor co-author trailers):

```powershell
git config core.hooksPath .githooks
```

On Windows, Git for Windows runs these hooks via `sh`.