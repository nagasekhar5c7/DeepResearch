# no-mistakes — workflow guide

How to take a change from a fresh local feature branch through the `no-mistakes`
gate to a PR. Distilled from real runs, including the pitfalls and their fixes.

> **Key mental model:** a pipeline run is **started by _pushing_ the branch to
> the `no-mistakes` git remote** — not by `axi run`. `axi run` only *drives* a
> run that already exists.

---

## One-time setup (per repo)

```bash
no-mistakes init                 # registers repo, adds the 'no-mistakes' git remote
git push no-mistakes main        # seed the BASE branch into the gate mirror (critical)
```

Skipping the `main` push is why `axi run` errors with
`no previous run for branch ...` — the gate has no base branch to diff against.

---

## Per feature — start to PR

### 1. Branch off main (never work on main)
```bash
git checkout main && git pull
git checkout -b feat/my-thing
```

### 2. Do the work, then commit
The gate validates **committed history**, not your working tree.
```bash
# ...edit files...
git add <your files>             # stage ONLY this feature's files
git commit -m "feat: my thing"
```

### 3. Start the pipeline = push to the gate remote
```bash
git push no-mistakes feat/my-thing
```
Prints `* Pipeline started`. **This is the trigger.** `axi run` alone does not
start a run.

### 4. Drive it
```bash
no-mistakes axi run --yes --intent "<what you set out to build — goal, key decisions, tradeoffs>"
```
- `--yes` = auto-resolve every gate (fix findings → accept). Blocks until a gate
  that needs you, `checks-passed`, or a final outcome.
- Drop `--yes` to stop at each gate and decide manually:
  ```bash
  no-mistakes axi respond --action approve            # accept step as-is
  no-mistakes axi respond --action fix --findings r1,r2
  no-mistakes axi respond --action skip               # skip step
  ```

### 5. Sync local — the pipeline rewrites your branch
Rebase + review auto-fixes + doc commits land on the branch, so your local copy
is now behind. Re-sync before doing more work:
```bash
git fetch no-mistakes
git reset --hard no-mistakes/feat/my-thing
```

### 6. Finish
Steps run: review → test → document → lint → push → pr → ci. Outcomes:
- `checks-passed` — PR is green and **ready to merge** (you merge it).
- `passed` — already merged/closed.
- `failed` / `cancelled` — read the output, fix on the same branch, re-drive.

---

## Inspect / control (any time, 2nd terminal)
```bash
no-mistakes axi                       # home: branch, active runs, next step
no-mistakes axi status                # step-by-step detail of the active run
no-mistakes axi logs --step review --full   # full log of one step
no-mistakes axi abort                 # cancel the current-branch run
no-mistakes rerun                     # re-run the pipeline for the current branch
```
Pipeline steps: `intent, rebase, review, test, document, lint, push, pr, ci`.

---

## Gotchas (and fixes)

| Symptom | Cause | Fix |
|---|---|---|
| `axi run` → `no previous run for branch` | base `main` not in gate mirror / run never started | `git push no-mistakes main`, then start the run by pushing the feature branch |
| `uncommitted changes in the working tree` | unrelated edits in other folders | `git stash -u` them, or keep the tree clean; commit only the feature's files |
| push rejected: `non-fast-forward` / `fetch first` | pipeline rewrote the branch; local is behind | sync: `git fetch no-mistakes && git reset --hard no-mistakes/<branch>` |
| run dies with `daemon shutting down` | `no-mistakes update` (or restart) while a run is live | don't update mid-run; recover with `no-mistakes rerun` |
| CI step hangs for hours | no `.github/workflows` → GitHub reports no checks; CI step waits for merge | add a CI workflow, or merge the PR to satisfy it |

---

## Cheat sheet

```bash
# one-time
no-mistakes init && git push no-mistakes main

# every feature
git checkout -b feat/x
# ...work...
git add . && git commit -m "feat: x"
git push no-mistakes feat/x                       # START the run
no-mistakes axi run --yes --intent "goal + decisions"
git fetch no-mistakes && git reset --hard no-mistakes/feat/x   # re-sync
# merge the green PR
```
