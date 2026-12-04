import { marketMapCorners } from "./market-map-corners";
import { marketIndex } from "./tracked-instruments";
import { marketMapRangeText } from "./market-map-range-text";
import { marketMapPoints } from "./market-map-points";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ViewLink } from "~/view-link";
import { RiskMap } from "~/charts/risk-map";
import { RiskMapLegend } from "~/charts/risk-map-legend";
import { MapCorners, mapCornerLabels } from "~/charts/map-corners";
import { NumberText } from "~/number-text";
import { ChangeText } from "~/change-text";
import { formatSignedPercent, formatList } from "~/formatting";
import { marketChangeRequirement } from "./market-change-requirement";
import { m } from "~/paraglide/messages.js";
import { cumulativeReturn } from "~/units/cumulative-return";
import type { ClassId } from "~/features/classes/classes.schema";
import { pathReturningTo } from "~/features/accounts/path-returning-to";
import { withLessonTask } from "~/features/learning/lesson-task";
import type { LessonTask } from "~/features/learning/lesson-task";
import type { readMarket } from "./read-market.server";
import type { MarketRangeMap } from "./market-map-of-range";
import type { MarketRow } from "./filter-market-rows";
import { marketRangeOptions, marketAxisOptions } from "./market-filters";
import type { MarketFilters } from "./market-filters";
import { marketSearch } from "./market-search";
import { stockPath } from "./stock-path";
import { QuoteTime } from "./quote-time";
import { OtherQuoteTimes } from "./other-quote-times";
import styles from "./market-map.module.css";

export function MarketMap({
  rows,
  map,
  reference,
  filters,
  classId,
  task,
  sharedTime,
  quotes,
  failed,
}: {
  rows: readonly MarketRow[];
  map: MarketRangeMap;
  reference: ReturnType<typeof readMarket>["marketReference"];
  filters: MarketFilters;
  classId: ClassId;
  task: LessonTask | undefined;
  sharedTime: Date | undefined;
  quotes: ReturnType<typeof readMarket>["quotes"];
  failed: ReadonlySet<string>;
}): ReactNode {
  const { axis, riskLabel, returnLabel, points, market, omitted, returnPath } =
    marketMapPoints({ rows, map, reference, filters, classId, task });
  const corners = marketMapCorners();
  const quoteByCode = new Map(quotes.map((quote) => [quote.code, quote]));
  const held = new Set(map.heldCodes);
  const heldQuotes = quotes.filter((quote) => held.has(quote.code));
  const pointNote = (key: string): ReactNode => {
    if (key === "portfolio")
      return <OtherQuoteTimes quotes={heldQuotes} sharedTime={sharedTime} />;
    const quote = quoteByCode.get(key);
    return (
      <>
        {quote !== undefined && (
          <QuoteTime quotedAt={quote.quotedAt} sharedTime={sharedTime} below />
        )}
        {failed.has(key) && (
          <span className={styles["missed"]}>
            {m.market_data_missed_label()}
          </span>
        )}
      </>
    );
  };
  return (
    <section
      className={styles["panel"]}
      aria-labelledby="market-map-title"
      data-layout="panel"
    >
      <div className={styles["header"]}>
        <h2 id="market-map-title">{m.market_data_map_title()}</h2>
        <nav
          className={styles["ranges"]}
          aria-label={m.market_data_map_range_label()}
        >
          {marketRangeOptions().map(({ value, label }) => (
            <ViewLink
              key={value}
              to={`${marketSearch({ ...filters, mapRange: value }, task)}#market-map-title`}
              aria-current={filters.mapRange === value ? "true" : undefined}
            >
              {label}
            </ViewLink>
          ))}
        </nav>
        <nav
          className={styles["axis"]}
          aria-label={m.market_data_map_axis_label()}
        >
          {marketAxisOptions().map(({ value, label }) => (
            <ViewLink
              key={value}
              to={`${marketSearch({ ...filters, axis: value }, task)}#market-map-title`}
              aria-current={filters.axis === value ? "true" : undefined}
            >
              {label}
            </ViewLink>
          ))}
        </nav>
      </div>
      <div className={styles["keys"]}>
        <RiskMapLegend
          items={[
            { kind: "held", name: m.market_data_map_held_label() },
            { kind: "other", name: m.market_data_map_other_label() },
            ...(map.portfolio === undefined
              ? []
              : [
                  {
                    kind: "own" as const,
                    name: m.market_data_map_portfolio_label(),
                  },
                ]),
            { kind: "market", name: marketIndex.code },
          ]}
        />
        <p>
          {m.market_data_map_vertical_notice({
            range: marketMapRangeText(filters.mapRange),
          })}
        </p>
      </div>
      {market === undefined ? (
        <p>
          <NumberText>
            {reference.ok
              ? m.market_data_map_no_change_notice({
                  code: marketIndex.code,
                  requirement: marketChangeRequirement(map.from),
                })
              : reference.failure}
          </NumberText>
        </p>
      ) : (
        <RiskMap
          market={market}
          points={points}
          across={axis}
          up={{ style: "change", toValue: cumulativeReturn }}
          labelledBy="market-map-title"
          coloredValues
          pointNote={pointNote}
          levelLabel={m.app_map_value_part({
            name: marketIndex.code,
            value: formatSignedPercent(market.up).text,
          })}
          annotations={{
            labels: mapCornerLabels(corners),
            drawing: (placed) => (
              <MapCorners corners={corners} placed={placed} />
            ),
          }}
        />
      )}
      <details className={styles["details"]}>
        <summary>{m.market_data_map_points_label()}</summary>
        <p>{m.market_data_map_weights_notice()}</p>
        {map.portfolioFailure !== undefined && map.heldCodes.length > 0 && (
          <p>
            <NumberText>{map.portfolioFailure}</NumberText>
          </p>
        )}
        <table className={styles["table"]}>
          <thead className={styles["head"]}>
            <tr>
              <th scope="col">{m.market_data_stock_label()}</th>
              <th scope="col">{riskLabel}</th>
              <th scope="col">{returnLabel}</th>
            </tr>
          </thead>
          <tbody>
            {[...(market === undefined ? [] : [market]), ...points].map(
              (item) => {
                return (
                  <tr key={item.key}>
                    <th scope="row">
                      {item.href === undefined ? (
                        item.name
                      ) : (
                        <Link className={styles["link"]} to={item.href}>
                          {item.name}
                        </Link>
                      )}
                    </th>
                    <td>
                      <NumberText>{axis.format(item.across)}</NumberText>
                    </td>
                    <td>
                      <ChangeText
                        colored
                        change={formatSignedPercent(item.up)}
                      />
                      {pointNote(item.key)}
                    </td>
                  </tr>
                );
              },
            )}
          </tbody>
        </table>
      </details>
      <MarketMapOmissions
        omitted={omitted}
        classId={classId}
        returnPath={returnPath}
        task={task}
      />
    </section>
  );
}

function MarketMapOmissions({
  omitted,
  classId,
  returnPath,
  task,
}: {
  omitted: ReturnType<typeof marketMapPoints>["omitted"];
  classId: ClassId;
  returnPath: string;
  task: LessonTask | undefined;
}): ReactNode {
  if (omitted.length === 0) return null;
  const reasons = new Map<string, string[]>();
  for (const { row, reason } of omitted) {
    const codes = reasons.get(reason) ?? [];
    codes.push(row.code);
    reasons.set(reason, codes);
  }
  return (
    <div className={styles["omitted"]}>
      <h3>{m.market_data_map_omitted_title()}</h3>
      <ul>
        {omitted.map(({ row }) => (
          <li key={row.code}>
            <Link
              className={styles["link"]}
              to={withLessonTask(
                pathReturningTo(stockPath(classId, row.code), returnPath),
                task,
              )}
            >
              {row.code}
            </Link>
          </li>
        ))}
      </ul>
      <details>
        <summary>{m.market_data_map_omissions_label()}</summary>
        <dl>
          {[...reasons].map(([reason, codes]) => (
            <div key={reason}>
              <dt>{formatList(codes, "conjunction")}</dt>
              <dd>
                <NumberText>{reason}</NumberText>
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
