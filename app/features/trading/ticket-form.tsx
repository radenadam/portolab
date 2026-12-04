import type { PortfolioKind } from "./portfolio-store.server";
import { useIsInBrowser } from "~/use-is-in-browser";
import { TicketKind } from "./ticket-kind";
import { ChangeText } from "~/change-text";
import { quoteChange } from "~/features/market-data/quote-change";
import { TicketPrice } from "./ticket-price";
import { TicketLots } from "./ticket-lots";
import { TicketBreakdown } from "./ticket-breakdown";
import { TicketImpact } from "./ticket-impact";
import { useTicketDraft } from "./use-ticket-draft";
import type { TicketDraft } from "./use-ticket-draft";
import type { ReactNode } from "react";
import { Form, useNavigate } from "react-router";
import { pathWithQuery } from "~/path-with-query";
import { CompanyTile } from "~/features/market-data/stock-name";
import {
  formatMarketTime,
  formatRupiah,
  formatSignedPercent,
} from "~/formatting";
import { SubmitButton } from "~/form";
import { NumberText } from "~/number-text";
import { m } from "~/paraglide/messages.js";
import { lotCount } from "./count-parts";
import type { OrderSide } from "./order";
import type { OrderRejection } from "./order-actions.server";
import { sideOptions, orderSideLabel } from "./order-form-fields";
import type { OrderFormFields } from "./order-form-fields";
import { orderFailureText } from "./order-failure-text";
import type { readTicket } from "./read-ticket.server";
import styles from "./ticket.module.css";
import type { Rupiah } from "~/units/rupiah";
import type { AnalysisAxis } from "~/features/measures/analysis-axes";
import type { ClassId } from "~/features/classes/classes.schema";
import { stockPath } from "~/features/market-data/stock-path";

export function TicketForm({
  code,
  side: initialSide,
  classId,
  search,
  ticket,
  fields,
  rejection,
  limitSteps,
  restoreDraft,
  impactAxis,
  portfolioKind = "membership",
}: {
  code: string;
  side: OrderSide;
  classId: ClassId;
  search: string;
  ticket: ReturnType<typeof readTicket>;
  fields: OrderFormFields;
  rejection: OrderRejection | undefined;
  limitSteps: readonly Rupiah[] | undefined;
  restoreDraft: boolean;
  impactAxis?: AnalysisAxis | undefined;
  portfolioKind?: PortfolioKind;
}): ReactNode {
  const { day, quote } = ticket;
  if (!day.ok) return <p>{orderFailureText(day.failure, portfolioKind)}</p>;
  if (quote === undefined)
    return (
      <div className={styles["done"]}>
        <p>{ticket.quoteNotice}</p>
        <p>{m.trading_no_price_order_notice({ code })}</p>
      </div>
    );
  return (
    <TicketFields
      code={code}
      portfolioKind={portfolioKind}
      side={initialSide}
      classId={classId}
      search={search}
      ticket={{ ...ticket, day, quote }}
      fields={fields}
      rejection={rejection}
      limitSteps={limitSteps}
      restoreDraft={restoreDraft}
      impactAxis={impactAxis}
    />
  );
}

function TicketFields(
  props: Parameters<typeof useTicketDraft>[0] & {
    portfolioKind: PortfolioKind;
    rejection: OrderRejection | undefined;
    limitSteps: readonly Rupiah[] | undefined;
    impactAxis: AnalysisAxis | undefined;
  },
): ReactNode {
  const isInBrowser = useIsInBrowser();
  const navigate = useNavigate();
  const { formRef, ...draft } = useTicketDraft(props);
  const { values, side, action, amounts, count, ticket } = draft;
  const { quote } = ticket;
  const block = ticketBlock(draft, props.portfolioKind);
  const failure = ticketFailures(draft, props.rejection);
  const notice = block ?? failure.general;
  return (
    <Form
      ref={formRef}
      method="post"
      action={action}
      className={styles["form"]}
      data-side={side}
      data-ticket-ready={isInBrowser}
    >
      <input
        type="hidden"
        name="seenTotal"
        value={block === undefined ? (amounts?.total ?? "") : ""}
      />
      <div className={styles["phoneQuote"]}>
        <CompanyTile code={props.code} small />
        <strong>
          <NumberText>{formatRupiah(quote.price)}</NumberText>
        </strong>
        <ChangeText colored change={formatSignedPercent(quoteChange(quote))} />
        <span className={styles["muted"]}>
          <NumberText whole>
            {m.trading_ticket_quote_notice({
              time: formatMarketTime(quote.quotedAt),
            })}
          </NumberText>
        </span>
      </div>
      {ticket.quoteNotice !== undefined && (
        <p className={styles["muted"]}>
          <NumberText>{ticket.quoteNotice}</NumberText>
        </p>
      )}
      {notice !== undefined && (
        <p role="alert" className={styles["issue"]}>
          <NumberText>{notice}</NumberText>
        </p>
      )}
      <nav className={styles["segments"]} aria-label={m.trading_side_label()}>
        {sideOptions().map(({ value, label }) => {
          const destination = `${stockPath(props.classId, props.code, value)}${props.search}`;
          return (
            <a
              key={value}
              href={pathWithQuery(destination, {
                lots: values.lots,
                price: values.limit,
                priceKind: values.priceKind,
              })}
              aria-current={side === value ? "true" : undefined}
              data-side={value}
              onClick={(event) => {
                event.preventDefault();
                draft.chooseSide(value, event.currentTarget.closest("form"));
                void navigate(destination, {
                  preventScrollReset: true,
                });
              }}
            >
              {label}
            </a>
          );
        })}
      </nav>
      <TicketKind draft={draft} canPlace={block === undefined} />
      <TicketPrice
        draft={draft}
        steps={draft.unchanged ? props.limitSteps : undefined}
      />
      <TicketLots draft={draft} rejection={failure.lots} />
      {block === undefined && (
        <>
          <TicketBreakdown draft={draft} />
          <TicketImpact
            draft={draft}
            code={props.code}
            axis={props.impactAxis}
            portfolioKind={props.portfolioKind}
          />
        </>
      )}
      <section className={styles["section"]}>
        <label className={styles["label"]} htmlFor="ticket-reason">
          {m.trading_reason_label()}
        </label>
        <textarea
          className={styles["reason"]}
          id="ticket-reason"
          name="reason"
          rows={3}
          placeholder={reasonPlaceholder(side, props.code)}
          value={values.reason}
          onChange={(event) => {
            draft.change(
              "reason",
              event.target.value,
              event.currentTarget.form,
            );
          }}
          aria-invalid={values.reasonFailure !== undefined}
          aria-describedby="ticket-reason-hint ticket-reason-failure"
        />
        <p id="ticket-reason-hint" className={styles["muted"]}>
          {m.trading_reason_hint()}
        </p>
        <p
          id="ticket-reason-failure"
          className={styles["issue"]}
          hidden={values.reasonFailure === undefined}
        >
          {values.reasonFailure}
        </p>
      </section>
      <footer className={styles["confirm"]} data-side={side}>
        <SubmitButton
          className={styles["submit"]}
          disabled={block !== undefined}
          label={
            block === undefined && amounts !== undefined && count !== undefined
              ? m.trading_ticket_confirm_label({
                  side: orderSideLabel(side),
                  lots: lotCount(count),
                  total: formatRupiah(amounts.total),
                })
              : m.trading_place_label()
          }
        />
      </footer>
    </Form>
  );
}

function ticketBlock(
  draft: TicketDraft,
  portfolioKind: PortfolioKind,
): string | undefined {
  const { side, ticket, values } = draft;
  const buyable = ticket.buyable;
  if (side === "buy" && buyable?.ok === false)
    return orderFailureText(buyable.failure, portfolioKind);
  if (side === "sell" && ticket.saleBlock !== undefined)
    return orderFailureText(
      { ...ticket.saleBlock, lots: draft.count ?? ticket.saleBlock.lots },
      portfolioKind,
    );
  if (values.priceKind === "limit" && ticket.range?.ok === false)
    return orderFailureText(ticket.range.failure, portfolioKind);
  return undefined;
}

function ticketFailures(
  draft: TicketDraft,
  rejection: OrderRejection | undefined,
) {
  const submitted = draft.unchanged ? rejection : undefined;
  const lots = submitted?.field === "lots" ? submitted : undefined;
  return { lots, general: lots === undefined ? submitted?.text : undefined };
}

function reasonPlaceholder(side: OrderSide, code: string): string {
  switch (side) {
    case "buy":
      return m.trading_ticket_buy_reason_hint({ code });
    case "sell":
      return m.trading_ticket_sell_reason_hint({ code });
  }
}
