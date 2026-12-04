import type { ReactNode } from "react";
import { formatMarketTime } from "~/formatting";
import { NumberText } from "~/number-text";
import { m } from "~/paraglide/messages.js";

/** Each formatted moment keeps its clock and WIB together inside the translated sentence. */
export function TicketSchedule({
  tradesFrom,
  expiresAt,
}: {
  tradesFrom: Date;
  expiresAt: Date;
}): ReactNode {
  return (
    <NumberText>
      {m.trading_ticket_schedule_notice({
        start: formatMarketTime(tradesFrom),
        end: formatMarketTime(expiresAt),
      })}
    </NumberText>
  );
}
