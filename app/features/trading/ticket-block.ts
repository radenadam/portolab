import type { Lots } from "~/units/lots";
import type { OrderSide } from "./order";
import type { readTicket } from "./read-ticket.server";

export function ticketBlock(
  ticket: ReturnType<typeof readTicket>,
  {
    side,
    priceKind,
    count,
  }: { side: OrderSide; priceKind: string; count?: Lots | undefined },
) {
  if (side === "buy" && ticket.buyable?.ok === false)
    return ticket.buyable.failure;
  if (side === "sell" && ticket.saleBlock !== undefined)
    return { ...ticket.saleBlock, lots: count ?? ticket.saleBlock.lots };
  if (priceKind === "limit" && ticket.range?.ok === false)
    return ticket.range.failure;
  return undefined;
}
