import { mkdirSync, writeFileSync } from "node:fs";
import { exitWithFailure } from "../app/exit-with-failure.server.ts";
import { readPanelPlan, readReviewerOutputs } from "./review-panel-outputs.ts";
import { writeScriptFailure } from "./write-script-failure.ts";

// The reviewer's answer depends on the plan, because only a review round has one.
const plan = readPanelPlan(process.env);
if (!plan.ok) {
  exitWithFailure([plan.failure], writeScriptFailure);
}
const { report, problems } = readReviewerOutputs(plan.value, process.env);
if (report === undefined) {
  exitWithFailure(problems, writeScriptFailure);
}
// The verifier reads the findings from this file. The review job builds the same report from the outputs of the jobs, so it never trusts this file.
mkdirSync("review", { recursive: true });
writeFileSync(
  "review/findings.json",
  JSON.stringify(
    { ...report, fixFiles: plan.value.fixFiles, since: plan.value.since },
    null,
    2,
  ),
);
process.stdout.write(`total=${String(report.findings.length)}\n`);
