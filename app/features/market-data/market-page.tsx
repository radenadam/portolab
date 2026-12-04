import { readMarketFilters } from "./read-market-filters";
import { readLessonTask } from "~/features/learning/read-lesson-task.server";
import type { ReactNode } from "react";
import { data, useSearchParams } from "react-router";
import { requireReaderClass } from "~/features/classes/require-reader-class.server";
import { pageTitle } from "~/page-title";
import { m } from "~/paraglide/messages.js";
import type { Route } from "./+types/market-page";
import { MarketView } from "./market-view";
import { readMarket } from "./read-market.server";
import { readMarketMap } from "./read-market-map.server";
import { requireUser } from "~/features/accounts/current-session.server";
import { databaseContext } from "~/database/database.server";
import { watchedCodes } from "~/features/watchlist/watchlist-store.server";
import { marketMomentContext } from "./market-moment-context.server";

export function meta(): Route.MetaDescriptors {
  return [{ title: pageTitle(m.market_data_page_title()) }];
}

export function loader({ context, params, url, request }: Route.LoaderArgs) {
  const now = context.get(marketMomentContext) ?? new Date();
  const classId = requireReaderClass(context, url, params.classId);
  const reader = requireUser(context, url);
  const { failures } = readMarketFilters(url.searchParams);
  return data(
    {
      classId,
      watchedCodes: watchedCodes(context.get(databaseContext), reader.id),
      task: readLessonTask(url),
      ...readMarket(context, now),
      map: readMarketMap(context, {
        request,
        url,
        classId: params.classId,
        now,
      }),
      loadedSearch: url.search,
    },
    {
      status: Object.values(failures).some((failure) => failure !== undefined)
        ? 400
        : 200,
    },
  );
}

/** The page takes its filters from the address, because a switch of the view changes the address without loading the data again. The form starts again from the address whenever the page loads its data again, such as after a search or a step back in history. */
export default function MarketPage({
  loaderData,
}: Route.ComponentProps): ReactNode {
  const [search] = useSearchParams();
  const { loadedSearch, ...data } = loaderData;
  return (
    <MarketView key={loadedSearch} {...data} {...readMarketFilters(search)} />
  );
}
