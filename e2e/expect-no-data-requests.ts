import { expect } from "@playwright/test";
import type { Page, Request } from "@playwright/test";

export async function expectNoDataRequests(
  page: Page,
  operation: () => Promise<void>,
): Promise<void> {
  const requests: string[] = [];
  function record(request: Request): void {
    if (new URL(request.url()).pathname.endsWith(".data")) {
      requests.push(request.url());
    }
  }
  page.on("request", record);
  try {
    await operation();
    expect(requests).toEqual([]);
  } finally {
    page.off("request", record);
  }
}
