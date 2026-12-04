import type { OrderFailure } from "./order";

// A failure that the order causes is a wrong value. A record or a price that Portolab lacks keeps it from taking any such order for now.
const statuses: Record<OrderFailure["kind"], number> = {
  missingRules: 503,
  missingCosts: 503,
  missingUniverse: 503,
  noPrice: 503,
  noPriceHistory: 503,
  noReferenceClose: 503,
  outsideUniverse: 400,
  tooFewReturns: 400,
  outsideLimits: 400,
  offTick: 400,
  notEnoughCash: 400,
  notEnoughShares: 400,
};

export function orderFailureStatus(failure: OrderFailure): number {
  return statuses[failure.kind];
}
