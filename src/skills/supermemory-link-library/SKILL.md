---
name: supermemory-link-library
description: Manage the rotating link library of special knowledge. Use when the user wants to search, save, or forget stable references, reusable patterns, or engineering notes that should keep rotating through the coding workflow.
allowed-tools: Bash(node:*)
---

# Supermemory Link Library

Use the link library when the user wants the strongest reusable references to stay in rotation.

## Search

```bash
node ~/.codex/supermemory/link-library.js search "query"
```

## Save

```bash
node ~/.codex/supermemory/link-library.js save "content"
```

## Forget

```bash
node ~/.codex/supermemory/link-library.js forget "content"
```

## What to store

- durable coding patterns
- repo-specific conventions
- verified architecture notes
- reusable fix patterns
- prompts or reminders that should keep improving future edits

Keep the output short and direct. The library is for high-value references, not noisy session logs.
