# 0075. Review agents read the change themselves

- Status: Accepted
- Date: 2026-12-05

## Context

Decision 0074 moved the reviewer back to Opus because on #345, a change of 471 files, the Sonnet reviewer named almost none of the files that it had to read. The Opus reviewer then failed the same round in the same way. The answers of both agents give the cause. Each split the diff of 1.76 MB among helper agents that it started in the background, five for Sonnet and ten for Opus, and each had to give its answer before any helper reported back. So both answered that no lens was checked, and the Opus round cost USD 3.48 for no review. The flag `--allowedTools` lets a listed tool run without asking, but it does not deny the tools that it leaves out, so the agents could start helpers.

Sonnet did not skim, so the premise of decision 0074 was wrong.

## Decision

- The reviewer runs on Claude Sonnet 5.5 at high effort again, as decision 0073 chose, and returns to Opus at medium effort when it does not deliver.
- The reviewer and the verifier run with `--disallowedTools "Agent,Task"`, so each reads the change itself and no helper outlives its session.
- A change too large for one agent is split among several reviewer jobs, as #348 records.

## Consequences

- A round no longer spends usage on helpers whose work is lost.
- Rules decided here: which model and which effort the reviewer uses, and which tools a review agent may not use. Decision 0074 records this in its status line.

## Alternatives

- **Let the reviewer start helpers and wait for them.** The action ends the session with the answer of the main agent, so it cannot wait, and the helpers would also run outside the read-only jobs that AGENTS.md requires for each agent.
