# 0076. Large reviews run in bounded file shards

- Status: Accepted
- Date: 2026-12-04

## Context

[Issue #348](https://github.com/radenadam/portolab/issues/348) records two attempts to review the 471 files of #345. Sonnet at high effort answered in 37 seconds and 17 turns. Opus at medium effort answered in 42 seconds and 16 turns. Both answers omitted almost every file. The coverage check caught both failures. The plan assigned the entire diff to one session, so switching models left the same amount of reading and reporting for one reviewer. Each reviewer split that work among helper agents that could not report back in time, which [decision 0075](0075-review-agents-read-the-change-themselves.md) now prevents, so the split has to happen in the plan.

## Measurements

Every Sonnet review before #345 completed its coverage. The two rounds of #335 covered 4 and 1 files, the two rounds of #337 covered 50 and 15 files, and the three rounds of #342 covered 60, 3, and 1 files, as their review comments state. The largest completed review covered 60 files.

These review comments were also read with `gh api repos/radenadam/portolab/pulls/<number>/reviews --paginate`. A reviewer completed coverage when the verdict reached the findings. The reviewer time is rounded as it appears in the comment.

| Review                                                                                       | Files | Reviewer time | Turns | Coverage   |
| -------------------------------------------------------------------------------------------- | ----: | ------------: | ----: | ---------- |
| [#335, round 1](https://github.com/radenadam/portolab/pull/335#pullrequestreview-6184429201) |     4 |    46 seconds |    10 | Complete   |
| [#342, round 1](https://github.com/radenadam/portolab/pull/342#pullrequestreview-6186403070) |    60 |     2 minutes |     8 | Complete   |
| [#346, round 1](https://github.com/radenadam/portolab/pull/346#pullrequestreview-6191237236) |     4 |    26 seconds |     6 | Complete   |
| [#345, round 1](https://github.com/radenadam/portolab/pull/345#pullrequestreview-6190928610) |   471 |    37 seconds |    17 | Incomplete |
| [#345, round 2](https://github.com/radenadam/portolab/pull/345#pullrequestreview-6191737848) |   471 |    42 seconds |    16 | Incomplete |

## Decision

Use batches of at most 50 files. Reviews of 50 and 60 files completed, so 50 stays below the largest size that has worked. A limit of 50 leaves room for the amount of change in each file to vary. The 471-file design pass now plans ten reviewers. A change of up to 50 files still starts one.

The plan partitions the selected paths in their existing order and chooses lenses for each shard from those files. This keeps paths from the same part of the repository close. A matrix starts one read-only job per shard. Only a shard with the product lens installs Chromium. The same partition applies when a round reviews only manual merge resolutions. The planner charges the review before splitting its files, so all shard jobs together spend one review allowance. The verifier still uses the finding-check allowance when the plan requires it.

GitHub combines same-named matrix outputs, so the workflow passes reviewer answers and measures in immutable output artifacts. The planner publishes its plan by artifact ID. Each reviewer publishes one raw JSON output under a name that includes the workflow attempt and shard number. An upload fails when that name already exists. The verifier and the required review job download the outputs independently and check the files and lenses against each shard's own assignment before they combine reports. They number new findings in shard order and then append the open findings. The verifier therefore gets one stable set of findings, including duplicates that it can resolve across shards. Missing or malformed outputs and an unsuccessful matrix fail the round. Its posted review names each available reviewer measure by shard when several reviewers ran.

The [GitHub Actions matrix limit](https://docs.github.com/en/actions/reference/limits) bounds the fan-out. A plan that exceeds that platform limit fails with the number of reviewers it needs. Output from another workflow attempt cannot fill a missing shard, so rerunning a split review on the same head requires rerunning all jobs.

## Alternatives

- **Raise the model effort or change models.** The two attempts on #345 reached the same coverage failure with different models.
- **Split by lens.** Several reviewers would reread the same file and a single broad lens could still get all 471 paths.
- **Block changes above 50 files.** A change that spans features would have to become a chain of pull requests. A reviewer can cover each batch within the same round.
- **Use diff length as the first limit.** The completed reviews supply file counts and the coverage check expects whole files. A file can still have a diff that takes several reads. Per-agent durations and turns let later rounds show when a file count alone gives an uneven share.
