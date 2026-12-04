import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

/** A browser can return several rectangles for one line of text. */
export async function expectNumbersOnOneLine(numbers: Locator): Promise<void> {
  const lines = await numbers.evaluateAll((elements) =>
    elements.map((element) => {
      const text = document.createRange();
      text.selectNodeContents(element);
      return new Set(Array.from(text.getClientRects(), ({ top }) => top)).size;
    }),
  );
  expect(lines.length).toBeGreaterThan(0);
  expect(lines).toEqual(lines.map(() => 1));
}
