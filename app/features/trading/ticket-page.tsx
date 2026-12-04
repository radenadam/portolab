import { requestMomentContext } from "~/request-moment-context.server";
import { readLessonTask } from "~/features/learning/read-lesson-task.server";
import { LessonTaskBanner } from "~/features/learning/lesson-task-banner";
import { activityPath } from "./activity-path";
import { smallestOrderLots } from "~/units/lots";
import { CompanyTile } from "~/features/market-data/stock-name";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { data, Link, useLocation, useNavigate } from "react-router";
import { readImpactAxis } from "./read-impact-axis";
import { databaseContext } from "~/database/database.server";
import { stockPath } from "~/features/market-data/stock-path";
import { trackedStockCodes } from "~/features/market-data/tracked-instruments";
import { formatNumber } from "~/formatting";
import { pageTitle } from "~/page-title";
import { m } from "~/paraglide/messages.js";
import { parseRecordId } from "~/value-parsers";
import {
  blankOrderForm,
  parseOrderSide,
  parseStockCode,
  readOrderForm,
  typedOrderForm,
} from "./order-form-fields";
import type { OrdersAnswer } from "./order-actions.server";
import { placeFromForm } from "./order-actions.server";
import { findTradingPlace } from "./find-trading-place.server";
import { readTradingPortfolio } from "./read-trading-portfolio.server";
import { readTicket } from "./read-ticket.server";
import { reloadsAfterEveryForm } from "./reloads-after-every-form";
import { TicketForm } from "./ticket-form";
import { TicketDone } from "./ticket-done";
import type { OrderId } from "./trading.schema";
import type { Route } from "./+types/ticket-page";
import styles from "./ticket.module.css";
import { ticketContextSearch } from "./ticket-context-search";
import { ticketBlock } from "./ticket-block";
import { orderFailureStatus } from "./order-failure-status";

function ticketAddress(params: { code: string; side: string }) {
  const code = parseStockCode(params.code, "code", trackedStockCodes);
  const side = parseOrderSide(params.side, "side");
  if (!code.ok || !side.ok) throw data(null, { status: 404 });
  return { code: code.value, side: side.value };
}

export function loader({ context, request, params, url }: Route.LoaderArgs) {
  const now = context.get(requestMomentContext);
  const { code, side } = ticketAddress(params);
  const { place, portfolio, source } = readTradingPortfolio(context, {
    request,
    url,
    classId: params.classId,
    now,
  });
  const ticket = readTicket(context.get(databaseContext), portfolio, {
    code,
    now,
    delayMinutes: source.delayMinutes,
  });
  const form = new FormData();
  for (const name of ["lots", "limit", "priceKind"]) {
    form.set(
      name,
      url.searchParams.get(name === "limit" ? "price" : name) ??
        {
          lots: formatNumber(smallestOrderLots),
          limit:
            ticket.quote === undefined ? "" : formatNumber(ticket.quote.price),
          priceKind: "market",
        }[name] ??
        "",
    );
  }
  const parsed = ticket.day.ok
    ? readOrderForm(form, {
        code,
        side,
        maximumLots: ticket.day.value.rules.maximumLots,
        placedAt: now,
        unknownPriceKind: m.trading_activity_unknown_choice_error,
      })
    : undefined;
  const fields =
    parsed?.ok === false
      ? parsed.failure
      : { ...blankOrderForm, ...typedOrderForm(form) };
  const placed = parseRecordId<OrderId>(
    url.searchParams.get("placed"),
    "placed",
  );
  const order = placed.ok
    ? portfolio.orders.find(
        (candidate) =>
          candidate.id === placed.value &&
          candidate.code === code &&
          candidate.side === side,
      )
    : undefined;
  return data(
    {
      classId: place.classId,
      task: readLessonTask(url),
      activity: activityPath(place.classId, place.owner.kind),
      portfolioKind: place.owner.kind,
      code,
      side,
      ticket,
      fields,
      order,
      now,
      restoreDraft: !["lots", "price", "priceKind"].some((name) =>
        url.searchParams.has(name),
      ),
      search: ticketContextSearch(url.searchParams),
    },
    {
      status: ticketStatus(ticket, {
        side,
        priceKind: fields.priceKind,
        invalid: parsed?.ok === false,
        hasOrder: order !== undefined,
      }),
    },
  );
}

function ticketStatus(
  ticket: ReturnType<typeof readTicket>,
  selection: Parameters<typeof ticketBlock>[1] & {
    invalid: boolean;
    hasOrder: boolean;
  },
): number {
  if (selection.hasOrder) return 200;
  if (!ticket.day.ok || ticket.quote === undefined) return 503;
  const block = ticketBlock(ticket, selection);
  if (block !== undefined) return orderFailureStatus(block);
  return selection.invalid ? 400 : 200;
}

export function meta({ loaderData }: Route.MetaArgs): Route.MetaDescriptors {
  return [
    { title: pageTitle(m.trading_ticket_title({ code: loaderData.code })) },
  ];
}

export async function action({
  context,
  request,
  params,
  url,
}: Route.ActionArgs): Promise<
  Response | ReturnType<typeof data<OrdersAnswer>>
> {
  const now = context.get(requestMomentContext);
  const place = findTradingPlace(context, url, { classId: params.classId });
  const { code, side } = ticketAddress(params);
  const form = await request.formData();
  return placeFromForm(context, {
    form,
    place,
    now,
    code,
    side,
    ticketPath: `${stockPath(place.classId, code, side)}${ticketContextSearch(url.searchParams)}`,
  });
}

export const shouldRevalidate = reloadsAfterEveryForm;

export default function TicketPage({
  loaderData,
  actionData,
}: Route.ComponentProps): ReactNode {
  const { classId, code, side, ticket, order, now } = loaderData;
  const stockPagePath = stockPath(classId, code);
  const closePath = `${stockPagePath}${loaderData.search}`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const sideRef = useRef(side);
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    sideRef.current = side;
  }, [side]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    const narrow = window.matchMedia("(width < 73.75rem)");
    const resize = () => {
      if (dialog.open && dialog.matches(":modal") === narrow.matches) return;
      const children = [
        ...dialog.querySelectorAll<HTMLDialogElement>("dialog:modal"),
      ];
      // Help opened before hydration must survive the ticket's change to modal mode.
      const popovers = [
        ...dialog.querySelectorAll<HTMLElement>("[popover]:popover-open"),
      ];
      const focused = document.activeElement;
      for (const child of [...children].reverse()) child.close();
      dialog.close();
      if (narrow.matches) dialog.showModal();
      else dialog.show();
      // A reopened parent can take Escape from its children, so keep them last without another entrance animation.
      for (const child of children) {
        child.showModal();
        for (const animation of child.getAnimations()) animation.finish();
      }
      for (const popover of popovers) popover.showPopover();
      if (focused instanceof HTMLElement && dialog.contains(focused))
        focused.focus({ preventScroll: true });
      // A sheet takes the focus itself instead of its first control, so the close mark shows no ring before the reader has done anything.
      else if (narrow.matches) dialog.focus({ preventScroll: true });
    };
    resize();
    narrow.addEventListener("change", resize);
    return () => {
      narrow.removeEventListener("change", resize);
      dialog.close();
      queueMicrotask(() => {
        document
          .querySelector<HTMLElement>(`[data-stock-trade="${sideRef.current}"]`)
          ?.focus({ preventScroll: true });
      });
    };
  }, []);
  return (
    <div className={styles["column"]}>
      <dialog
        open
        ref={dialogRef}
        className={styles["ticket"]}
        tabIndex={-1}
        aria-labelledby="ticket-title"
        data-side={side}
        onCancel={(event) => {
          event.preventDefault();
          void navigate(closePath, { preventScrollReset: true });
        }}
      >
        <header className={styles["head"]}>
          <CompanyTile code={code} small />
          <h2 id="ticket-title">
            <span className={styles["desktopTitle"]}>
              {m.trading_ticket_title({ code })}
            </span>
            <span className={styles["buyTitle"]}>
              {m.trading_ticket_side_title({
                side: m.trading_buy_label(),
                code,
              })}
            </span>
            <span className={styles["sellTitle"]}>
              {m.trading_ticket_side_title({
                side: m.trading_sell_label(),
                code,
              })}
            </span>
          </h2>
          <Link
            to={closePath}
            preventScrollReset
            aria-label={m.trading_ticket_close_link()}
            className={styles["close"]}
          >
            ×
          </Link>
        </header>
        {loaderData.task !== undefined && (
          <div className={styles["learning"]}>
            <LessonTaskBanner classId={classId} task={loaderData.task} />
          </div>
        )}
        {order === undefined ? (
          <TicketForm
            key={`${side}:${JSON.stringify(actionData?.fields ?? loaderData.fields)}`}
            code={code}
            portfolioKind={loaderData.portfolioKind}
            side={side}
            classId={classId}
            search={loaderData.search}
            ticket={ticket}
            fields={actionData?.fields ?? loaderData.fields}
            rejection={actionData?.rejection}
            limitSteps={actionData?.limitSteps}
            restoreDraft={actionData === undefined && loaderData.restoreDraft}
            impactAxis={readImpactAxis(location.search)}
          />
        ) : (
          <TicketDone
            order={order}
            now={now}
            activity={loaderData.activity}
            closePath={closePath}
            task={loaderData.task}
            available={ticket.available}
          />
        )}
      </dialog>
      <span className={styles["backdrop"]} aria-hidden="true" />
    </div>
  );
}
