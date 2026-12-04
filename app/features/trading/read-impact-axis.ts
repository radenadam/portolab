import { m } from "~/paraglide/messages.js";
import { parseAnalysisAxis } from "~/features/measures/parse-analysis-axis";
import type { AnalysisAxis } from "~/features/measures/analysis-axes";

/** The axis of the impact of an order that the search of an address chooses, or none when the address names no axis or one that does not exist, so the ticket shows its own default. The ticket reads it from the address, so a switch of the axis changes the map at once without loading the ticket again. */
export function readImpactAxis(search: string): AnalysisAxis | undefined {
  const value = new URLSearchParams(search).get("impactAxis");
  if (value === null) return undefined;
  const axis = parseAnalysisAxis(value, m.trading_impact_ticket_axis_label());
  return axis.ok ? axis.value : undefined;
}
