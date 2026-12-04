import { join } from "node:path";
import { existsSync } from "node:fs";
import { fail, failuresOf, succeed } from "../app/result.ts";
import type { Result } from "../app/result.ts";
import { describeValue } from "../app/value-shapes.ts";
import { describeAgentRun, parseAgentRun } from "./agent-run.ts";
import {
  parseJsonWith,
  parseOptionalJsonWith,
  parseStringAt,
  parseTextAt,
  readJsonFile,
} from "./json.ts";
import { parseReviewerReport } from "./review-findings.ts";
import type { ReviewerReport, RoundReport } from "./review-findings.ts";
import { buildRoundReport, parseReviewPlan } from "./review-plan.ts";
import type { ReviewPlan } from "./review-plan.ts";
import { shardCoverageProblem } from "./review-shards.ts";

/** The final job can run newer code with the outputs of a workflow from an older head. */
export function readPanelPlan(
  environment: NodeJS.ProcessEnv,
): Result<ReviewPlan, string> {
  if (environment["PLAN"] !== undefined) {
    return parseJsonWith(environment["PLAN"], "PLAN", parseReviewPlan);
  }
  const download = environment["PLAN_DOWNLOAD_RESULT"];
  if (download !== undefined && download !== "success") {
    return fail(
      "The step that downloads the plan did not succeed. Its log names the reason.",
    );
  }
  const path = parseTextAt(environment, "The workflow environment", [
    "PANEL_PLAN",
  ]);
  if (!path.ok) return path;
  const plan = readJsonFile(path.value, parseReviewPlan);
  return plan.ok && plan.value.shards === undefined
    ? fail(`${path.value} must name its reviewer shards.`)
    : plan;
}

interface ReviewerOutputs {
  report: RoundReport | undefined;
  runs: string[];
  problems: string[];
}

export function readReviewerOutputs(
  plan: ReviewPlan,
  environment: NodeJS.ProcessEnv,
): ReviewerOutputs {
  if (plan.kind !== "review") {
    return {
      report: buildRoundReport(plan, undefined),
      runs: [],
      problems: [],
    };
  }
  if (plan.shards === undefined) {
    return legacyReviewerOutput(plan, environment);
  }
  const directory = parseTextAt(environment, "The workflow environment", [
    "REVIEWER_OUTPUTS",
  ]);
  const attempt = parseRunAttempt(
    environment["GITHUB_RUN_ATTEMPT"],
    "GITHUB_RUN_ATTEMPT",
  );
  if (!directory.ok || !attempt.ok) {
    return {
      report: undefined,
      runs: [],
      problems: failuresOf([directory, attempt]),
    };
  }
  const combined: ReviewerReport = {
    findings: [],
    candidateStandards: [],
    readFiles: [],
    lensChecks: [],
  };
  const runs: string[] = [];
  const problems: string[] = [];
  for (const [index, shard] of plan.shards.entries()) {
    const number = String(index + 1);
    const name =
      plan.shards.length === 1 ? "reviewer" : `reviewer for shard ${number}`;
    const artifact = `reviewer-${attempt.value}-${number}.json`;
    const output = readShardOutput(directory.value, artifact);
    if (!output.ok) {
      problems.push(`The ${name}'s output cannot be read. ${output.failure}`);
      continue;
    }
    const measure = parseJsonWith(
      output.value.run,
      `The ${name}'s measure`,
      parseAgentRun,
    );
    const answer = parseJsonWith(
      output.value.answer,
      `The ${name}'s answer`,
      parseReviewerReport,
    );
    problems.push(...failuresOf([measure, answer]));
    if (measure.ok) runs.push(describeAgentRun(name, measure.value));
    if (!answer.ok) continue;
    const gap = shardCoverageProblem(shard, answer.value, name);
    if (gap !== undefined) {
      problems.push(gap);
      continue;
    }
    combined.findings.push(...answer.value.findings);
    combined.candidateStandards.push(...answer.value.candidateStandards);
    combined.readFiles.push(...answer.value.readFiles);
    combined.lensChecks.push(...answer.value.lensChecks);
  }
  return {
    report:
      problems.length === 0 ? buildRoundReport(plan, combined) : undefined,
    runs,
    problems,
  };
}

function parseRunAttempt(
  value: unknown,
  source: string,
): Result<string, string> {
  return typeof value === "string" && /^[1-9]\d*$/.test(value)
    ? succeed(value)
    : fail(
        `${source} must be the workflow run attempt number, but it is ${describeValue(value)}.`,
      );
}

function readShardOutput(
  directory: string,
  artifact: string,
): Result<ShardOutput, string> {
  // The download action puts a lone artifact directly in its destination and multiple artifacts in separate directories.
  const direct = join(directory, artifact);
  const nested = join(directory, artifact, artifact);
  if (existsSync(nested)) return readJsonFile(nested, parseShardOutput);
  if (existsSync(direct)) return readJsonFile(direct, parseShardOutput);
  return fail(`The artifact ${artifact} is missing.`);
}

interface ShardOutput {
  answer: string;
  run: string;
}

function parseShardOutput(
  value: unknown,
  source: string,
): Result<ShardOutput, string> {
  const answer = parseStringAt(value, source, ["answer"]);
  if (!answer.ok) return answer;
  const run = parseStringAt(value, source, ["run"]);
  return run.ok ? succeed({ answer: answer.value, run: run.value }) : run;
}

function legacyReviewerOutput(
  plan: ReviewPlan,
  environment: NodeJS.ProcessEnv,
): ReviewerOutputs {
  const answer = parseOptionalJsonWith(
    environment["REVIEWER_OUTPUT"],
    "REVIEWER_OUTPUT",
    parseReviewerReport,
  );
  const measure = parseOptionalJsonWith(
    environment["REVIEWER_RUN"],
    "REVIEWER_RUN",
    parseAgentRun,
  );
  return {
    report:
      answer.ok && answer.value !== undefined
        ? buildRoundReport(plan, answer.value)
        : undefined,
    runs:
      measure.ok && measure.value !== undefined
        ? [describeAgentRun("reviewer", measure.value)]
        : [],
    problems: failuresOf([answer, measure]),
  };
}
