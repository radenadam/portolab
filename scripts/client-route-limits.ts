interface ClientRouteLimits {
  javascript: string;
  stylesheets: string;
}

// Decision 0069 records the measured allowances for the design pass.
const measuredRoutes: ReadonlyMap<string, ClientRouteLimits> = new Map([
  [
    "features/learning/learning-overlay",
    { javascript: "205.7 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/classes/class-page",
    { javascript: "250.4 kB", stylesheets: "31.9 kB" },
  ],
  [
    "features/classes/calendar-page",
    { javascript: "207.1 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/learning/learn-page",
    { javascript: "206.9 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/learning/price-guide-page",
    { javascript: "205.9 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/learning/lesson-page",
    { javascript: "205.9 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/learning/glossary-page",
    { javascript: "205.9 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/market-data/market-page",
    { javascript: "231.8 kB", stylesheets: "27.9 kB" },
  ],
  [
    "features/watchlist/watchlist-page",
    { javascript: "206 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/trading/activity-page",
    { javascript: "220 kB", stylesheets: "23.8 kB" },
  ],
  [
    "features/trading/demonstration-page",
    { javascript: "206.9 kB", stylesheets: "22.8 kB" },
  ],
  [
    "features/trading/demonstration-summary-page",
    { javascript: "235.8 kB", stylesheets: "28.7 kB" },
  ],
  [
    "features/trading/demonstration-activity-page",
    { javascript: "221.1 kB", stylesheets: "25.2 kB" },
  ],
  [
    "features/measures/demonstration-analysis-page",
    { javascript: "242.8 kB", stylesheets: "28.1 kB" },
  ],
  [
    "features/measures/measures-page",
    { javascript: "241.6 kB", stylesheets: "26.8 kB" },
  ],
  [
    "features/market-data/stock-page",
    { javascript: "230.7 kB", stylesheets: "26.6 kB" },
  ],
  [
    "features/trading/ticket-page",
    { javascript: "247 kB", stylesheets: "30.7 kB" },
  ],
  [
    "features/grading/class-portfolios-page",
    { javascript: "214.3 kB", stylesheets: "23.7 kB" },
  ],
  [
    "features/grading/workbook-route",
    { javascript: "205.9 kB", stylesheets: "21.5 kB" },
  ],
  [
    "features/grading/student-portfolio-page",
    { javascript: "236.8 kB", stylesheets: "29.2 kB" },
  ],
  [
    "features/grading/student-measures-page",
    { javascript: "243.5 kB", stylesheets: "28.6 kB" },
  ],
  [
    "features/grading/student-journal-page",
    { javascript: "221.7 kB", stylesheets: "25.6 kB" },
  ],
  [
    "features/classes/reset-password-page",
    { javascript: "206.5 kB", stylesheets: "21.5 kB" },
  ],
]);

export function clientRouteLimits(id: string): ClientRouteLimits {
  return (
    measuredRoutes.get(id) ?? {
      javascript: id === "root" ? "144.5 kB" : "200 kB",
      stylesheets: "20 kB",
    }
  );
}
