import { expect, test } from "vitest";
import { successValueForTest } from "../app/success-value-for-test.ts";
import {
  reviewMatrixJobLimit,
  reviewRoundLimit,
  reviewShardFileLimit,
} from "./review-limits.ts";
import { chooseLenses } from "./review-lenses.ts";
import type { ChangedFile } from "./review-lenses.ts";
import { parseReviewPlan, planReview } from "./review-plan.ts";
import { parseLatestReviewState } from "./review-state.ts";
import {
  parseShardNumber,
  reviewMatrix,
  shardReview,
} from "./review-shards.ts";

const beforeFirstRound = successValueForTest(
  parseLatestReviewState([], "reviews"),
  "No review has run",
);

function changedFiles(length: number): ChangedFile[] {
  return Array.from({ length }, (_entry, index) => ({
    path: `docs/topic-${String(index + 1)}.md`,
    change: "modified",
  }));
}

test("keeps one reviewer at the file limit and splits the design pass into bounded shares", () => {
  for (const length of [
    1,
    reviewShardFileLimit,
    reviewShardFileLimit + 1,
    471,
  ]) {
    const files = changedFiles(length);
    const shards = shardReview(files);
    expect(shards).toHaveLength(Math.ceil(length / reviewShardFileLimit));
    expect(shards.flatMap((shard) => shard.files)).toEqual(
      files.map(({ path }) => path),
    );
    expect(
      shards.every((shard) => shard.files.length <= reviewShardFileLimit),
    ).toBe(true);
  }
  expect(shardReview([])).toEqual([]);
});

test("gives each shard its own lenses and charges a combined merge and finding fix once each", () => {
  const author: ChangedFile = {
    path: "scripts/cleanup.ts",
    change: "modified",
  };
  const product: ChangedFile = { path: "app/root.tsx", change: "modified" };
  const mergeFiles = [...changedFiles(reviewShardFileLimit), product];
  const previous = {
    ...beforeFirstRound,
    round: reviewRoundLimit,
    openFindings: [
      {
        id: "1.1",
        lens: "craft" as const,
        location: author.path,
        claim: "The file repeats a check.",
        basis: "AGENTS.md requires reuse.",
        siblings: [],
        rootCause: "",
        scope: "change" as const,
      },
    ],
  };
  const plan = planReview(
    previous,
    {
      since: "a".repeat(40),
      commitScope: "fixes-and-merges",
      authorFiles: [author],
      mergeFiles,
    },
    [author, ...mergeFiles],
  );
  expect(plan).toMatchObject({
    kind: "review",
    round: reviewRoundLimit + 2,
    mergeRounds: 1,
    checkRounds: 1,
    fixFiles: [author.path],
    shards: [
      {
        files: mergeFiles.slice(0, -1).map(({ path }) => path),
        lenses: chooseLenses(mergeFiles.slice(0, -1)),
      },
      { files: [product.path], lenses: chooseLenses([product]) },
    ],
  });
});

test("rejects an oversized shard, duplicate or missing file assignments, and missing lenses", () => {
  const plan = planReview(
    beforeFirstRound,
    { since: undefined, commitScope: "author" },
    changedFiles(reviewShardFileLimit + 1),
  );
  const [first, last] = plan.shards ?? [];
  if (first === undefined || last === undefined)
    throw new Error("The plan must have two shards.");
  expect(parseReviewPlan(plan, "plan.json")).toEqual({ ok: true, value: plan });
  for (const shards of [
    [],
    [first],
    [first, first],
    [last, first],
    [{ ...first, files: plan.files }],
    [first, { ...last, files: first.files.slice(0, 1) }],
    [
      { ...first, lenses: ["docs"] },
      { ...last, lenses: ["docs"] },
    ],
    [first, { ...last, lenses: ["docs", "docs"] }],
  ]) {
    expect(parseReviewPlan({ ...plan, shards }, "plan.json").ok).toBe(false);
  }
});

test("emits one matrix entry for each shard up to the GitHub job limit and refuses larger plans", () => {
  const shards = shardReview(
    changedFiles(reviewShardFileLimit * reviewMatrixJobLimit + 1),
  );
  expect(reviewMatrix(shards).ok).toBe(false);
  expect(reviewMatrix(shards.slice(0, -1))).toEqual({
    ok: true,
    value: Array.from(
      { length: reviewMatrixJobLimit },
      (_entry, index) => index + 1,
    ),
  });
});

test("reads the matrix shard number and refuses malformed values or numbers out of range", () => {
  expect(parseShardNumber("1", "SHARD_NUMBER")).toEqual({ ok: true, value: 1 });
  expect(
    parseShardNumber(String(reviewMatrixJobLimit), "SHARD_NUMBER"),
  ).toEqual({ ok: true, value: reviewMatrixJobLimit });
  for (const value of [
    "0",
    "01",
    "1.5",
    String(reviewMatrixJobLimit + 1),
    1,
    undefined,
  ]) {
    expect(parseShardNumber(value, "SHARD_NUMBER").ok).toBe(false);
  }
});
