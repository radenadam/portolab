import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { successValueForTest } from "../app/success-value-for-test.ts";
import type { Finding, ReviewerReport } from "./review-findings.ts";
import { reviewShardFileLimit } from "./review-limits.ts";
import type { ChangedFile } from "./review-lenses.ts";
import { readPanelPlan, readReviewerOutputs } from "./review-panel-outputs.ts";
import { planReview } from "./review-plan.ts";
import type { ReviewPlan } from "./review-plan.ts";
import type { ReviewShard } from "./review-shards.ts";
import { parseLatestReviewState } from "./review-state.ts";
import { runCommand } from "./run-command.ts";
import { summarizeReview } from "./summarize-review.ts";

const firstState = successValueForTest(
  parseLatestReviewState([], "reviews"),
  "No review has run",
);
const note: Omit<Finding, "id"> = {
  location: "docs/topic-1.md:1",
  lens: "docs",
  claim: "The guide omits a step.",
  basis: "The guide describes a form with an extra step.",
  scope: "change",
  siblings: [],
  rootCause: "",
};
const openFinding = { ...note, id: "1.1" };
const earlierHead = "a".repeat(40);
const reviewedHead = "b".repeat(40);
const measure = { milliseconds: 1234, turns: 3 };
let directory: string;
let environment: NodeJS.ProcessEnv;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), "portolab-review-artifacts-"));
  environment = {
    PANEL_PLAN: join(directory, "plan.json"),
    REVIEWER_OUTPUTS: directory,
    GITHUB_RUN_ATTEMPT: "2",
  };
});

afterEach(() => {
  rmSync(directory, { recursive: true, force: true });
});

function plannedReview(length: number): ReviewPlan {
  const files: ChangedFile[] = Array.from({ length }, (_file, index) => ({
    path: `docs/topic-${String(index + 1)}.md`,
    change: "modified",
  }));
  const plan = planReview(
    { ...firstState, head: earlierHead, round: 1, openFindings: [openFinding] },
    { since: earlierHead, commitScope: "author" },
    files,
  );
  writeFileSync(join(directory, "plan.json"), JSON.stringify(plan));
  return successValueForTest(
    readPanelPlan(environment),
    "The persisted plan should parse",
  );
}

function answerFor(shard: ReviewShard): ReviewerReport {
  return {
    readFiles: shard.files,
    lensChecks: shard.lenses.map((lens) => ({
      lens,
      checked: "Checked the guide.",
    })),
    findings: [],
    candidateStandards: [],
  };
}

function publish(
  shard: number,
  answer: ReviewerReport,
  options: { direct?: boolean; attempt?: string; run?: string } = {},
): void {
  const artifact = `reviewer-${options.attempt ?? "2"}-${String(shard)}.json`;
  const destination =
    options.direct === true ? directory : join(directory, artifact);
  mkdirSync(destination, { recursive: true });
  writeFileSync(
    join(destination, artifact),
    JSON.stringify({
      answer: JSON.stringify(answer),
      run: options.run ?? JSON.stringify(measure),
    }),
  );
}

function runPanelScript(script: string, inputs: NodeJS.ProcessEnv) {
  return runCommand(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      "Object.assign(process.env, JSON.parse(process.argv[2])); await import(process.argv[1]);",
      new URL(script, import.meta.url).href,
      JSON.stringify(inputs),
    ],
    { cwd: directory },
  );
}

test("rebuilds one report in shard order and gives the verifier the same finding IDs", () => {
  const plan = plannedReview(reviewShardFileLimit + 1);
  const [first, second] = plan.shards ?? [];
  if (first === undefined || second === undefined)
    throw new Error("The plan must have two shards.");
  publish(2, {
    ...answerFor(second),
    findings: [{ ...note, location: "docs/topic-51.md:1" }],
  });
  publish(1, {
    ...answerFor(first),
    findings: [note],
    candidateStandards: [
      { standard: "Name the form.", incident: "The guide calls it a page." },
    ],
  });
  const output = readReviewerOutputs(plan, environment);
  expect(output.problems).toEqual([]);
  expect(output.runs).toEqual([
    "The reviewer for shard 1 ran for 2 seconds in 3 turns.",
    "The reviewer for shard 2 ran for 2 seconds in 3 turns.",
  ]);
  expect(output.report?.findings.map(({ id }) => id)).toEqual([
    "2.1",
    "2.2",
    "1.1",
  ]);
  expect(output.report?.candidateStandards).toHaveLength(1);
  expect(output.report?.readFiles).toEqual(plan.files);
  const review = summarizeReview({
    plan,
    reviewedHead,
    report: output.report,
    verdicts: output.report?.findings.map(({ id, scope }) => ({
      id,
      scope,
      status: "refuted",
      evidence: "The guide includes the step.",
      siblings: [],
      duplicateOf: "",
    })),
    inputProblems: output.problems,
    runs: output.runs,
    jobResults: { plan: "success", reviewer: "success", verifier: "success" },
  });
  expect(review.passed).toBe(true);
  expect(review.state).toMatchObject({
    head: reviewedHead,
    round: 2,
    openFindings: [],
  });

  const script = runPanelScript("save-findings.ts", environment);
  expect(script).toEqual({ ok: true, value: { code: 0, stdout: "total=3\n" } });
  expect(readFileSync(join(directory, "review/findings.json"), "utf8")).toBe(
    JSON.stringify(
      {
        ...output.report,
        fixFiles: [],
        since: earlierHead,
      },
      null,
      2,
    ),
  );
});

test("writes only the matrix job's assigned paths and lenses for the reviewer", () => {
  const plan = plannedReview(reviewShardFileLimit + 1);
  const assigned = plan.shards?.[1];
  if (assigned === undefined) throw new Error("The plan must have two shards.");
  cpSync(resolve(".claude/agents"), join(directory, ".claude/agents"), {
    recursive: true,
  });
  const prepared = successValueForTest(
    runPanelScript("write-review-files.ts", {
      ...environment,
      SHARD_NUMBER: "2",
    }),
    "The assigned shard should be ready for review",
  );
  expect(readFileSync(join(directory, "review/files.txt"), "utf8")).toBe(
    assigned.files.join("\n") + "\n",
  );
  expect(prepared.stdout).toContain(
    "lenses=consistency, docs, and standards\n",
  );
  expect(prepared.stdout).toContain("product=false\n");
  expect(
    runPanelScript("write-review-files.ts", {
      ...environment,
      SHARD_NUMBER: "3",
    }).ok,
  ).toBe(false);
});

test("retains the single reviewer measure and accepts the lone artifact at the download root", () => {
  const plan = plannedReview(1);
  const [shard] = plan.shards ?? [];
  if (shard === undefined) throw new Error("The plan must have a shard.");
  publish(1, answerFor(shard), { direct: true });
  expect(readReviewerOutputs(plan, environment)).toMatchObject({
    runs: ["The reviewer ran for 2 seconds in 3 turns."],
    problems: [],
    report: { readFiles: plan.files },
  });
});

test("fails each missing file and lens in its own shard and preserves the earlier state", () => {
  const plan = plannedReview(reviewShardFileLimit + 1);
  const [first, second] = plan.shards ?? [];
  if (first === undefined || second === undefined)
    throw new Error("The plan must have two shards.");
  const firstAnswer = answerFor(first);
  publish(1, {
    ...firstAnswer,
    readFiles: [...first.files.slice(1), ...second.files],
  });
  publish(2, { ...answerFor(second), lensChecks: [] });
  const output = readReviewerOutputs(plan, environment);
  expect(output.report).toBeUndefined();
  expect(output.problems).toEqual([
    "The reviewer for shard 1 did not name 1 assigned file as read (docs/topic-1.md) and named files or lenses outside its assignment.",
    "The reviewer for shard 2 did not give a check for consistency, docs, and standards.",
  ]);
  const review = summarizeReview({
    plan,
    reviewedHead,
    report: output.report,
    verdicts: undefined,
    inputProblems: output.problems,
    runs: output.runs,
    jobResults: { plan: "success", reviewer: "failure", verifier: "skipped" },
  });
  expect(review.passed).toBe(false);
  expect(review.body).toContain(
    "The reviewer for shard 2 ran for 2 seconds in 3 turns.",
  );
  expect(review.body).toContain(
    'the reviewer job ended with the result "failure"',
  );
  expect(review.state).toEqual({ ...plan.previous, round: 2 });
});

test("reports a missing current artifact and a malformed measure even if another attempt has a valid answer", () => {
  const plan = plannedReview(reviewShardFileLimit + 1);
  const [first, second] = plan.shards ?? [];
  if (first === undefined || second === undefined)
    throw new Error("The plan must have two shards.");
  publish(1, answerFor(first), { direct: true, run: "{}" });
  publish(2, answerFor(second), { attempt: "1" });
  const output = readReviewerOutputs(plan, environment);
  expect(output.report).toBeUndefined();
  expect(output.problems).toEqual([
    "The reviewer for shard 1's measure must give the duration as a whole number of milliseconds from 0, but it is missing.",
    "The reviewer for shard 2's output cannot be read. The artifact reviewer-2-2.json is missing.",
  ]);
});

test("reads older job outputs only for a legacy plan and rejects an artifact plan without shards", () => {
  const plan = plannedReview(1);
  const [shard] = plan.shards ?? [];
  if (shard === undefined) throw new Error("The plan must have a shard.");
  const previous = { ...plan, shards: undefined };
  const oldEnvironment = {
    PLAN: JSON.stringify(previous),
    REVIEWER_OUTPUT: JSON.stringify(answerFor(shard)),
    REVIEWER_RUN: JSON.stringify(measure),
  };
  expect(
    readReviewerOutputs(
      successValueForTest(
        readPanelPlan(oldEnvironment),
        "The older plan should parse",
      ),
      oldEnvironment,
    ),
  ).toMatchObject({
    runs: ["The reviewer ran for 2 seconds in 3 turns."],
    problems: [],
    report: { readFiles: plan.files },
  });
  writeFileSync(resolve(directory, "plan.json"), JSON.stringify(previous));
  expect(readPanelPlan(environment).ok).toBe(false);
});

test("refuses a plan left by an unsuccessful download", () => {
  plannedReview(1);
  expect(
    readPanelPlan({ ...environment, PLAN_DOWNLOAD_RESULT: "failure" }),
  ).toEqual({
    ok: false,
    failure:
      "The step that downloads the plan did not succeed. Its log names the reason.",
  });
});
