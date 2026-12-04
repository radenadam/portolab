import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { exitWithFailure } from "../app/exit-with-failure.server.ts";
import { failuresOf, succeed } from "../app/result.ts";
import type { Result } from "../app/result.ts";
import { parseJsonWith, parseTextAt } from "./json.ts";
import {
  containedHead,
  readChangedFiles,
  readReviewChangesSince,
} from "./review-history.ts";
import { parseBranchName, parsePullRequestNumber } from "./review-inputs.ts";
import { describeReviewScope, planReview } from "./review-plan.ts";
import type { ReviewHistory } from "./review-plan.ts";
import type { ChangedFile } from "./review-lenses.ts";
import { parseLatestReviewState } from "./review-state.ts";
import { runCommand } from "./run-command.ts";
import { writeScriptFailure } from "./write-script-failure.ts";
import { reviewMatrix } from "./review-shards.ts";

const pullRequest = parsePullRequestNumber(
  process.env["PULL_REQUEST"],
  "PULL_REQUEST",
);
const baseBranch = parseBranchName(process.env["BASE_REF"], "BASE_REF");
const runnerTemp = parseTextAt(process.env, "The workflow environment", [
  "RUNNER_TEMP",
]);
if (!pullRequest.ok || !baseBranch.ok || !runnerTemp.ok) {
  exitWithFailure(
    failuresOf([pullRequest, baseBranch, runnerTemp]),
    writeScriptFailure,
  );
}
const base = `origin/${baseBranch.value}`;

const reviews = runCommand("gh", [
  "api",
  `repos/{owner}/{repo}/pulls/${pullRequest.value}/reviews`,
  "--paginate",
  "--slurp",
]);
const previous = reviews.ok
  ? parseJsonWith(
      reviews.value.stdout,
      `The reviews of pull request ${pullRequest.value} from gh`,
      parseLatestReviewState,
    )
  : reviews;
const wholeChange = readChangedFiles([`${base}...HEAD`]);
if (!previous.ok || !wholeChange.ok) {
  exitWithFailure(failuresOf([previous, wholeChange]), writeScriptFailure);
}

const since =
  previous.value.head === undefined
    ? succeed(undefined)
    : containedHead(previous.value.head);
if (!since.ok) {
  exitWithFailure([since.failure], writeScriptFailure);
}
const changes = readChangesSince(since.value, wholeChange.value);
if (!changes.ok) {
  exitWithFailure([changes.failure], writeScriptFailure);
}
const plan = planReview(
  previous.value,
  changes.value.history,
  changes.value.files,
);

const matrix = reviewMatrix(plan.shards ?? []);
if (!matrix.ok) {
  exitWithFailure([matrix.failure], writeScriptFailure);
}
// Lists of changed files can exceed the size of an environment variable.
writeFileSync(join(runnerTemp.value, "plan.json"), JSON.stringify(plan));
const outputs = [
  `kind=${plan.kind}`,
  `round=${String(plan.round)}`,
  `matrix=${JSON.stringify({ shard: matrix.value })}`,
  `scope=${plan.kind === "review" ? describeReviewScope(plan, base) : ""}`,
];
process.stdout.write(`${outputs.join("\n")}\n`);

function readChangesSince(
  since: string | undefined,
  files: ChangedFile[],
): Result<{ files: ChangedFile[]; history: ReviewHistory }, string> {
  if (since === undefined) {
    return succeed({ files, history: { since, commitScope: "author" } });
  }
  const changes = readReviewChangesSince(since, {
    base,
    paths: files.map(({ path }) => path),
  });
  return changes.ok
    ? succeed({
        files: changes.value.files,
        history: { since, ...changes.value },
      })
    : changes;
}
