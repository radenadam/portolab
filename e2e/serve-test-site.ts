import { sampleMomentForTest } from "../app/features/sample-class/sample-prices-for-test.server.ts";
import { succeed } from "../app/result.ts";
import { parseChoice } from "../app/value-parsers.ts";
import { main } from "../server/main.ts";
import { browserMoment } from "./browser-moment.ts";

await main((environment) => {
  const fixture = parseChoice(
    environment["PORTOLAB_BROWSER_FIXTURE"],
    "PORTOLAB_BROWSER_FIXTURE",
    ["shared", "sample"],
  );
  if (!fixture.ok) return fixture;
  return succeed(
    fixture.value === "shared" ? browserMoment : sampleMomentForTest,
  );
});
