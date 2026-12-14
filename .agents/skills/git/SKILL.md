---
name: git
description: >-
  Safe Git workflow guidance for this group project. Use when inspecting
  repository state, syncing branches, reviewing changes, handling conflicts, or
  preparing commits.
---

# Git workflow

Protect local work and make repository changes deliberate. Before any operation
that changes the working tree or branch, inspect the current branch, upstream,
and working-tree status.

## Inspect before changing

- Check `git status --short --branch` and relevant recent history first.
- Review the exact diff before staging or committing; distinguish task changes
  from pre-existing user changes.
- Confirm the current branch and remote before fetching, merging, rebasing, or
  pushing.
- Do not assume the repository is clean or that `main` is the intended target.

## Syncing and branches

- Fetch before comparing local work with a remote.
- If the local branch is simply behind its upstream and the working tree is
  clean, prefer a fast-forward update.
- Do not rewrite shared history or force-push unless explicitly requested and
  the target branch and consequences are clear.
- Do not discard local changes with reset, checkout, clean, or restore commands.
  Preserve them; if they conflict with the requested work, ask before proceeding.
- When a merge or rebase has conflicts, inspect each conflict and preserve both
  sides where appropriate. Do not select a side automatically.

## Commits

- Create a commit only when requested. Stage only files relevant to that request.
- Review the staged diff and verify no credentials, tokens, private data,
  generated artifacts, or unrelated files are included.
- Follow the repository's existing commit-message conventions.
- Do not amend or reorder existing commits unless explicitly requested.

## Completion

After a Git operation, report the resulting branch and whether the working tree is
clean. If an operation cannot safely continue, state what is blocking it instead
of attempting a destructive workaround.
