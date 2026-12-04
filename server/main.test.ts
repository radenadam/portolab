import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "vitest";
import { secondMilliseconds } from "../app/time-units.ts";

test("reports every invalid startup setting when the recording is also invalid", () => {
  const child = spawnSync(
    process.execPath,
    [
      join(import.meta.dirname, "..", "e2e", "serve-test-site.ts"),
      "--mode",
      "wrong",
      "--hot-reload-port",
      "0",
    ],
    {
      env: {
        ...process.env,
        PORT: "0",
        PRICE_SOURCE: "wrong",
        DATABASE_PATH: "",
        COMPANY_LOGOS_PATH: "",
        PORTOLAB_BROWSER_FIXTURE: "wrong",
      },
      encoding: "utf8",
      timeout: 10 * secondMilliseconds,
    },
  );
  if (child.error !== undefined) throw child.error;
  expect(child.signal).toBeNull();
  expect(child.status).toBe(1);
  for (const setting of [
    "--mode",
    "--hot-reload-port",
    "PORT",
    "PRICE_SOURCE",
    "DATABASE_PATH",
    "COMPANY_LOGOS_PATH",
    "PORTOLAB_BROWSER_FIXTURE",
  ]) {
    expect(child.stderr).toContain(`${setting} must be `);
  }
});
