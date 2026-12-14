# Git hooks

Run once after clone (enables commit-msg hook that strips Cursor co-author trailers):

```powershell
git config core.hooksPath .githooks
```

On Windows, Git for Windows runs these hooks via `sh`.

### Clean co-authors already on GitHub

Older commits may still show `cursoragent` until history is rewritten (changes all commit SHAs). After backup, from the repo root:

```powershell
git filter-branch -f --msg-filter "grep -vi cursoragent@cursor.com | grep -vi '^[Mm]ade-with: [Cc]ursor'" -- --all
git push --force-with-lease --all
```

Only do this if you are sure no one else depends on the current SHAs.