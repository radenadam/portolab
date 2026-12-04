import { requestMomentContext } from "~/request-moment-context.server";
import type { ReactNode } from "react";
import { data, useSearchParams } from "react-router";
import { databaseContext } from "~/database/database.server";
import { requireTaughtClass } from "~/features/classes/taught-class.server";
import { readPriceSourceDescription } from "~/features/market-data/price-source-context.server";
import { pageTitle } from "~/page-title";
import { m } from "~/paraglide/messages.js";
import type { Route } from "./+types/class-portfolios-page";
import { ClassPortfoliosView } from "./class-portfolios-view";
import { readClassPortfolios } from "./read-class-portfolios.server";
import { readStudentsView } from "./read-students-view";
import { parseStudentOptions } from "./parse-student-options";

export function meta(): Route.MetaDescriptors {
  return [{ title: pageTitle(m.grading_students_title()) }];
}

export function loader({ context, request, params, url }: Route.LoaderArgs) {
  const taughtClass = requireTaughtClass(context, url, params.classId);
  if (!parseStudentOptions(url.searchParams, "students").ok)
    throw data(null, { status: 404 });
  const source = readPriceSourceDescription(context);
  const now = context.get(requestMomentContext);
  const database = context.get(databaseContext);
  const portfolios = readClassPortfolios(database, taughtClass, {
    request,
    now,
    delayMinutes: source.delayMinutes,
  });
  const view = readStudentsView(portfolios, url.searchParams);
  if (!view.ok) throw data(null, { status: 404 });
  return data(
    { classId: taughtClass.id, portfolios },
    { status: view.value.queryFailure === undefined ? 200 : 400 },
  );
}

/** The list takes its measure, its filter, and its search from the address, so a switch changes the list at once without loading the class again. */
export default function ClassPortfoliosPage({
  loaderData,
}: Route.ComponentProps): ReactNode {
  const [search] = useSearchParams();
  const view = readStudentsView(loaderData.portfolios, search);
  // The loader answered an address with a choice that does not exist, and a link of the page writes only choices that exist.
  if (!view.ok) throw new Error(view.failure);
  return (
    <ClassPortfoliosView
      classId={loaderData.classId}
      quoteFailure={loaderData.portfolios.quoteFailure}
      {...view.value}
    />
  );
}
