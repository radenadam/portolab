import { mkdirSync, writeFileSync } from "node:fs";
import { exitWithFailure } from "../app/exit-with-failure.server.ts";
import { failuresOf } from "../app/result.ts";
import { listOfWords } from "../app/sentences.ts";
import { readLensTools } from "./review-inputs.ts";
import { readPanelPlan } from "./review-panel-outputs.ts";
import { parseShardNumber } from "./review-shards.ts";
import { writeScriptFailure } from "./write-script-failure.ts";

const plan = readPanelPlan(process.env);
const number = parseShardNumber(process.env["SHARD_NUMBER"], "SHARD_NUMBER");
if (!plan.ok || !number.ok) {
  exitWithFailure(failuresOf([plan, number]), writeScriptFailure);
}
const shard = plan.value.shards?.[number.value - 1];
if (shard === undefined) {
  exitWithFailure(
    [`The plan has no reviewer shard ${String(number.value)}.`],
    writeScriptFailure,
  );
}
const tools = readLensTools(shard.lenses);
if (!tools.ok) {
  exitWithFailure([tools.failure], writeScriptFailure);
}

// The reviewer reads the list from this file, one path on each line.
mkdirSync("review", { recursive: true });
writeFileSync("review/files.txt", `${shard.files.join("\n")}\n`);
process.stdout.write(
  [
    `lenses=${listOfWords(shard.lenses)}`,
    `tools=${tools.value}`,
    `product=${String(shard.lenses.includes("product"))}`,
    "",
  ].join("\n"),
);
