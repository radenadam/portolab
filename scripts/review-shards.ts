import { fail, succeed } from "../app/result.ts";
import type { Result } from "../app/result.ts";
import { countOf, listOfWords } from "../app/sentences.ts";
import { describeValue, isRecord } from "../app/value-shapes.ts";
import { notAnObject, parseListField, parseStringsAt } from "./json.ts";
import { chooseLenses, parseLens } from "./review-lenses.ts";
import type { ChangedFile, Lens } from "./review-lenses.ts";
import { reviewMatrixJobLimit, reviewShardFileLimit } from "./review-limits.ts";
import type { ReviewerReport } from "./review-findings.ts";

export interface ReviewShard {
  files: string[];
  lenses: Lens[];
}

/** Keeps adjacent paths together, so a reviewer can follow related changes without reading another shard's diff. */
export function shardReview(files: readonly ChangedFile[]): ReviewShard[] {
  const shards: ReviewShard[] = [];
  for (let start = 0; start < files.length; start += reviewShardFileLimit) {
    const share = files.slice(start, start + reviewShardFileLimit);
    shards.push({
      files: share.map(({ path }) => path),
      lenses: chooseLenses(share),
    });
  }
  return shards;
}

/** The matrix carries only numbers, so the list of files can travel as an output file. */
export function reviewMatrix(
  shards: readonly ReviewShard[],
): Result<number[], string> {
  if (shards.length > reviewMatrixJobLimit) {
    return fail(
      `The review needs ${String(shards.length)} reviewer shards, but GitHub Actions can start only ${String(reviewMatrixJobLimit)} jobs in one matrix. Split the change across pull requests.`,
    );
  }
  return succeed(shards.map((_shard, index) => index + 1));
}

export function parseReviewAssignment(
  value: unknown,
  source: string,
  reviewsFiles: boolean,
): Result<ReviewShard & { shards: ReviewShard[] | undefined }, string> {
  if (!isRecord(value)) return notAnObject(source, value);
  const lenses = parseListField(value, source, {
    field: "lenses",
    itemName: "lens",
    parseItem: parseLens,
  });
  if (!lenses.ok) return lenses;
  const files = parseStringsAt(value, source, {
    keys: ["files"],
    mayBeEmpty: true,
  });
  if (!files.ok) return files;
  const hasFiles = files.value.length > 0;
  if (reviewsFiles !== hasFiles) {
    return fail(
      `${source} must have files under review exactly when its kind is review.`,
    );
  }
  const combined = { files: files.value, lenses: lenses.value };
  const shards =
    value["shards"] === undefined
      ? succeed(undefined)
      : parseReviewShards(value["shards"], source, combined);
  return shards.ok ? succeed({ ...combined, shards: shards.value }) : shards;
}

function parseReviewShards(
  value: unknown,
  source: string,
  expected: ReviewShard,
): Result<ReviewShard[], string> {
  const shards = parseListField({ shards: value }, source, {
    field: "shards",
    itemName: "shard",
    parseItem: parseShard,
  });
  if (!shards.ok) return shards;
  const assignedFiles = shards.value.flatMap((shard) => shard.files);
  const files = new Set(assignedFiles);
  const lenses = new Set(shards.value.flatMap((shard) => shard.lenses));
  if (
    files.size !== expected.files.length ||
    assignedFiles.length !== expected.files.length ||
    expected.files.some((file, index) => file !== assignedFiles[index])
  ) {
    return fail(
      `${source} must assign each file under review to exactly one shard.`,
    );
  }
  if (
    lenses.size !== expected.lenses.length ||
    new Set(expected.lenses).size !== expected.lenses.length ||
    expected.lenses.some((lens) => !lenses.has(lens))
  ) {
    return fail(
      `${source} must assign all the planned lenses across its shards.`,
    );
  }
  return shards;
}

function parseShard(
  value: unknown,
  source: string,
): Result<ReviewShard, string> {
  const files = parseStringsAt(value, source, {
    keys: ["files"],
    mayBeEmpty: false,
  });
  if (!files.ok) return files;
  if (files.value.length > reviewShardFileLimit) {
    return fail(
      `${source} must have at most ${String(reviewShardFileLimit)} files, but it has ${String(files.value.length)}.`,
    );
  }
  const lenses = parseListField(value, source, {
    field: "lenses",
    itemName: "lens",
    parseItem: parseLens,
  });
  if (!lenses.ok) return lenses;
  if (
    lenses.value.length === 0 ||
    new Set(lenses.value).size !== lenses.value.length
  ) {
    return fail(
      `${source} must have a lens at least once and each lens at most once.`,
    );
  }
  return succeed({ files: files.value, lenses: lenses.value });
}

export function parseShardNumber(
  value: unknown,
  source: string,
): Result<number, string> {
  if (
    typeof value === "string" &&
    /^[1-9]\d*$/.test(value) &&
    Number(value) <= reviewMatrixJobLimit
  ) {
    return succeed(Number(value));
  }
  return fail(
    `${source} must be a shard number from 1 to ${String(reviewMatrixJobLimit)}, but it is ${describeValue(value)}.`,
  );
}

/** Checks each shard before combining answers, because a lens or file named by the wrong reviewer cannot cover another reviewer's work. */
export function shardCoverageProblem(
  shard: ReviewShard,
  report: ReviewerReport,
  name: string,
): string | undefined {
  const read = new Set(report.readFiles);
  const checked = new Set(report.lensChecks.map(({ lens }) => lens));
  const unread = shard.files.filter((file) => !read.has(file));
  const unchecked = shard.lenses.filter((lens) => !checked.has(lens));
  const assignedFiles = new Set(shard.files);
  const assignedLenses = new Set(shard.lenses);
  const extraFiles = report.readFiles.filter(
    (file) => !assignedFiles.has(file),
  );
  const extraLenses = [...checked].filter((lens) => !assignedLenses.has(lens));
  const gaps: string[] = [];
  if (unread.length > 0) {
    gaps.push(
      `did not name ${countOf(unread.length, "assigned file", "assigned files")} as read (${listOfWords(unread)})`,
    );
  }
  if (unchecked.length > 0) {
    gaps.push(`did not give a check for ${listOfWords(unchecked)}`);
  }
  if (extraFiles.length > 0 || extraLenses.length > 0) {
    gaps.push("named files or lenses outside its assignment");
  }
  if (
    read.size !== report.readFiles.length ||
    checked.size !== report.lensChecks.length
  ) {
    gaps.push("repeated files or lens checks");
  }
  return gaps.length === 0 ? undefined : `The ${name} ${listOfWords(gaps)}.`;
}
