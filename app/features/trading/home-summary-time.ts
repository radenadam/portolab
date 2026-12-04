export const homeSummaryTimeField = "shownAt";

export interface HomeSummaryFailure {
  before: string;
  quoted?: string | undefined;
  after?: string | undefined;
}

// Date.toISOString writes at most this many characters, including an extended year.
export const homeSummaryTimeMaximumLength = 27;
