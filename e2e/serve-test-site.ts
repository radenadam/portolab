import { sampleMomentForTest } from "../app/features/sample-class/sample-prices-for-test.server.ts";
import { exitWithFailure } from "../app/exit-with-failure.server.ts";
import { parseChoice } from "../app/value-parsers.ts";
import { main } from "../server/main.ts";
import { browserMoment } from "./browser-moment.ts";

const fixture = parseChoice(
  process.env["PORTOLAB_BROWSER_FIXTURE"],
  "PORTOLAB_BROWSER_FIXTURE",
  ["shared", "sample"],
);
if (!fixture.ok)
  exitWithFailure([fixture.failure], (message) =>
    process.stderr.write(`${message}\n`),
  );
await main(fixture.value === "shared" ? browserMoment : sampleMomentForTest);
