# 0073. The reviewer runs on Sonnet at high effort

- Status: Accepted. [Decision 0074](0074-the-reviewer-returns-to-opus-at-medium-effort.md) sets which model and which effort the reviewer uses.
- Date: 2026-12-04

## Context

Decision 0017 runs the reviewer and the verifier on Claude Opus, and the workflow set no effort for either, so each ran at the default effort of the model. The maintainer chose to try Claude Sonnet 5.5 at high effort for the reviewer, because most of its work is to check a change against written standards, and to run the verifier on Opus at medium effort.

Decision 0017 rejected Sonnet after #65 and #66, where Sonnet 5.5 at its default effort answered after 9 to 21 seconds, saw only the start of each long diff, and never opened the lens definitions. Two things differ now. The reviewer must name each file under review that it read and say what it checked through each lens, and the round fails when one is missing, so an empty review no longer passes. It also runs at high effort.

## Decision

- The reviewer runs on Claude Sonnet 5.5 at high effort.
- The verifier runs on Claude Opus 5.5 at medium effort.

The review states the duration and the turns of each agent, as AGENTS.md requires. The first pull requests after this one compare those figures and the verified findings with the rounds before it. When the reviewer again answers without reading what it names, or the verifier refutes most of its findings, the reviewer returns to Opus.

## Consequences

- A round costs less of the maintainer's usage, because Sonnet costs less than Opus for the same reading.
- Rule decided here: which model and which effort each agent of the panel uses. Decision 0017 records this in its status line.

## Alternatives

- **Keep Opus for the reviewer at medium effort.** This was the first version of this change. The maintainer chose to measure Sonnet first.
- **Run the reviewer on OpenAI's Sol through the Codex action.** That action signs in only with an OpenAI API key, which is billed per token, apart from any subscription. The maintainer has not chosen to pay for one.
