# 0074. The reviewer returns to Opus at medium effort

- Status: Accepted. [Decision 0075](0075-review-agents-read-the-change-themselves.md) sets which model and which effort the reviewer uses, and which tools a review agent may not use.
- Date: 2026-12-05

## Context

Decision 0073 moved the reviewer to Claude Sonnet 5.5 at high effort and said that it returns to Opus when it again answers without reading what it names. On #335, #337, and #342 it reviewed rounds of 4, 1, 50, 15, 60, 3, and 1 files and named each one. On #345, a change of 471 files, it answered after 37 seconds in 17 turns and named almost none of them, so the job failed the round as unread.

## Decision

The reviewer runs on Claude Opus 5.5 at medium effort, like the verifier.

## Consequences

- A round costs more of the maintainer's usage than a round on Sonnet.
- Rule decided here: which model and which effort the reviewer uses. Decision 0073 records this in its status line.

## Alternatives

- **Keep Sonnet and split large changes.** The design pass cannot be split without a long chain of dependent pull requests, and a reviewer that skims a large change can skim a smaller one too.
