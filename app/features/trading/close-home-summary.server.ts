import type { Database } from "~/database/database.server";
import type { JoinedClass } from "~/features/classes/class-store.server";
import { dismissHomeSince } from "~/features/classes/home-dismissal.server";
import { m } from "~/paraglide/messages.js";
import { fail, succeed } from "~/result";
import type { Result } from "~/result";
import { homeSummaryTimeField } from "./home-summary-time";
import type { HomeSummaryFailure } from "./home-summary-time";
import { parseHomeSummaryTime } from "./parse-home-summary-time";

export function closeHomeSummary(
  database: Database,
  form: FormData,
  {
    membershipId,
    joinedAt,
    now,
  }: Pick<JoinedClass, "membershipId" | "joinedAt"> & { now: Date },
): Result<void, HomeSummaryFailure> {
  // The field value can wrap inside a word, so the response keeps it apart from the words of the error.
  const writtenValueSlot = "\uE010";
  let quoted: string | undefined;
  const shownAt = parseHomeSummaryTime(
    form.get(homeSummaryTimeField),
    m.trading_home_since_visit_title(),
    {
      joinedAt,
      now,
      markWrittenValue(written) {
        quoted = written;
        return writtenValueSlot;
      },
    },
  );
  if (!shownAt.ok) {
    const [before = "", after] = shownAt.failure.split(writtenValueSlot);
    return fail({ before, quoted, after });
  }
  dismissHomeSince(database, membershipId, shownAt.value);
  return succeed(undefined);
}
