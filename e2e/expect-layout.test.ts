import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { setTimeout } from "node:timers/promises";
import {
  contentWidthToken,
  layoutProblems,
  openedPartProblems,
  openingFocusProblems,
} from "./expect-layout.ts";

// Each page sets its own width of content, narrower than the phone of the tests, so a rule is broken only where a page breaks it on purpose.
const contentWidth = 200;

/** Shows a page that holds the markup of a test, with the width of content as its token and the room of a scroll bar unless the test leaves them out. */
async function showPage(
  page: Page,
  body: string,
  {
    hasToken = true,
    hasGutter = true,
  }: { hasToken?: boolean; hasGutter?: boolean } = {},
): Promise<void> {
  const token = hasToken
    ? `:root { ${contentWidthToken}: ${String(contentWidth)}px; }`
    : "";
  const gutter = hasGutter ? ":root { scrollbar-gutter: stable; }" : "";
  await page.setContent(
    `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${token} ${gutter} body { margin: 0; font: 14px sans-serif; } * { box-sizing: border-box; } .card { background: #eee; }</style></head><body>${body}</body></html>`,
  );
}

/** Two tables with the columns of a list of prices, each with a style and with the code of a stock in its first cell. */
function twoTables(style: string, codes: readonly string[]): string {
  return codes
    .map(
      (code) =>
        `<table style="${style}"><thead><tr><th>Kode</th><th>Harga</th></tr></thead><tbody><tr><td>${code}</td><td>9.350</td></tr></tbody></table>`,
    )
    .join("");
}

// The tables of a test take the width of their columns from their own cells unless a style fixes it, so a code wider than the other moves the next column.
const codesOfDifferentWidths = ["BBCA", "BBCAWWWW"];

for (const javaScriptEnabled of [false, true]) {
  test.describe(`with JavaScript ${String(javaScriptEnabled)}`, () => {
    test.use({ javaScriptEnabled });
    test("waits for pending styles before inspecting row columns", async ({
      page,
    }) => {
      const stylesheet = "https://layout-check.test/rows.css";
      const { promise: stylesReleased, resolve: releaseStyles } =
        Promise.withResolvers<undefined>();
      await page.route(stylesheet, async (route) => {
        await stylesReleased;
        await route.fulfill({
          contentType: "text/css",
          body: ".row { display: grid; grid-template-columns: 120px 40px; }",
        });
      });
      try {
        await showPage(
          page,
          `<div data-layout="rows">${codesOfDifferentWidths.map((code) => `<div class="row"><span>${code}</span><span>1</span></div>`).join("")}</div>`,
        );
        await page.evaluate(async (address) => {
          await document.fonts.ready;
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = address;
          document.head.append(link);
        }, stylesheet);
        expect(
          await page
            .locator("link[rel=stylesheet]")
            .evaluate(
              (link) => link instanceof HTMLLinkElement && link.sheet === null,
            ),
        ).toBe(true);
        const [problems] = await Promise.all([
          layoutProblems(page),
          setTimeout(250).then(() => {
            releaseStyles(undefined);
          }),
        ]);
        expect(problems).toEqual([]);
      } finally {
        releaseStyles(undefined);
        await page.unrouteAll({ behavior: "wait" });
      }
    });
  });
}

/** Returns how far one edge or the width of the elements that a selector finds differs among them, so a test can check the state that its page sets up. */
async function spreadOf(
  page: Page,
  selector: string,
  measure: "left" | "right" | "top" | "bottom" | "width",
): Promise<number> {
  const values = await page
    .locator(selector)
    .evaluateAll(
      (elements, key) =>
        elements.map((element) => element.getBoundingClientRect()[key]),
      measure,
    );
  return Math.max(...values) - Math.min(...values);
}

// A column of the tests of parts has a padding on each side, and the columns of twoColumns also have a line on each side, so the content box of their first column runs from 15 to 135 pixels and that of the second from 165 to 285.
const columnWidth = 150;
const columnLine = 5;
const columnPadding = 10;

/** A table with one cell, which holds the code of a stock, at a width that a test sets. */
function codeTable(width: string): string {
  return `<table style="width: ${width}"><tbody><tr><td>BBCA</td></tr></tbody></table>`;
}

/** The style of each container that places two columns side by side: a grid, and a flex container that does not wrap. */
const containerStyles = {
  grid: `display: grid; grid-template-columns: ${String(columnWidth)}px ${String(columnWidth)}px`,
  flex: "display: flex",
};

/** Two columns side by side in a container, which hold the markup of a test. */
function twoColumns(
  container: keyof typeof containerStyles,
  [first, second]: readonly [string, string],
): string {
  const style = `border-inline: ${String(columnLine)}px solid #ccc; padding: 0 ${String(columnPadding)}px; width: ${String(columnWidth)}px; flex: none`;
  return `<div style="${containerStyles[container]}"><div class="first" style="${style}">${first}</div><div class="second" style="${style}">${second}</div></div>`;
}

/** Returns the edges of the first element that a selector finds, so a test can check where a part or a column stands. */
async function edgesOf(
  page: Page,
  selector: string,
): Promise<{ left: number; right: number; top: number }> {
  return page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, top: box.top };
    });
}

test("accepts a page that keeps every rule of the layout", async ({ page }) => {
  await showPage(
    page,
    `<main data-layout="content" style="max-width: var(${contentWidthToken}); margin: 0 auto">
      <div data-layout="columns" style="display: grid; grid-template-columns: 1fr 1fr; align-items: stretch">
        <section class="card" style="height: 60px">A</section>
        <section class="card">B${codeTable("100%")}</section>
      </div>
      <div data-layout="rows">
        <div style="display: grid; grid-template-columns: 60px 1fr 40px"><span>BBCA</span><span style="background: #00f; height: 4px"></span><span>1</span></div>
        <div style="display: grid; grid-template-columns: 60px 1fr 40px"><span>ITMGWW</span><span style="background: #00f; height: 4px"></span><span>22</span></div>
      </div>
      <article data-layout="reading" style="max-width: 120px; margin: 0 auto">Pelajaran</article>
      ${twoTables("table-layout: fixed; width: 100%", codesOfDifferentWidths)}
    </main>`,
  );
  expect(await layoutProblems(page)).toEqual([]);
});

test("rejects a page that scrolls sideways", async ({ page }) => {
  await showPage(page, `<div style="width: 2000px">Lebar</div>`);
  const screenWidth = page.viewportSize()?.width;
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "width",
      text: `The page is 2000 pixels wide, but the screen is ${String(screenWidth)} pixels wide, so it scrolls sideways.`,
    },
  ]);
});

test("rejects a page that gives the room of its scroll bar to its content when it does not scroll", async ({
  page,
}) => {
  await showPage(page, "<p>Jadwal kuliah</p>", { hasGutter: false });
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "gutter",
      text: 'The page keeps no room for its scroll bar, because the scrollbar-gutter of its root is "auto", so its top bar changes its width between a page that scrolls and one that does not.',
    },
  ]);
});

test("rejects content wider than the token of the width of content", async ({
  page,
}) => {
  await showPage(
    page,
    `<main data-layout="content" style="width: 300px; margin: 0 auto">Isi</main>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "content",
      text: `The content <main> "Isi" is 300 pixels wide, more than the ${String(contentWidth)} pixels of ${contentWidthToken}.`,
    },
  ]);
});

test("rejects content that marks itself without a token of the width of content", async ({
  page,
}) => {
  await showPage(page, `<main data-layout="content">Isi</main>`, {
    hasToken: false,
  });
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "content",
      text: `The page marks content with data-layout="content", but it defines no token ${contentWidthToken} for the largest width of content.`,
    },
  ]);
});

for (const kind of ["content", "reading"] as const) {
  test(`rejects a ${kind === "content" ? "content" : "reading column"} that stands away from the middle of its parent`, async ({
    page,
  }) => {
    await showPage(
      page,
      `<div style="width: 360px; border-left: 20px solid #ccc; padding: 0 10px"><main data-layout="${kind}" style="width: ${String(contentWidth)}px; margin-left: 20px">Isi</main></div>`,
    );
    // The parent shows 320 pixels inside its line and its padding, so the 200 pixels of content leave 20 on the left and 100 on the right.
    expect(await layoutProblems(page)).toEqual([
      {
        rule: kind,
        text: `The ${kind === "content" ? "content" : "reading column"} <main> "Isi" is not in the middle of its parent, because the space on its left and the space on its right differ by 80 pixels.`,
      },
    ]);
  });
}

test("rejects columns side by side that end apart", async ({ page }) => {
  await showPage(
    page,
    `<div data-layout="columns" style="display: grid; grid-template-columns: 1fr 1fr; align-items: start">
      <section class="card" style="height: 100px">A</section>
      <section class="card" style="height: 60px">B</section>
    </div>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "columns",
      text: `The columns <section> "A" and <section> "B" of <div> "A B" end 40 pixels apart.`,
    },
  ]);
});

test("rejects a column that stretches while its cards end early", async ({
  page,
}) => {
  await showPage(
    page,
    `<div data-layout="columns" style="display: grid; grid-template-columns: 1fr 1fr; align-items: stretch">
      <div><section class="card" style="height: 60px">A</section></div>
      <section class="card" style="height: 100px">B</section>
    </div>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "columns",
      text: `The columns <div> "A" and <section> "B" of <div> "A B" end 40 pixels apart.`,
    },
  ]);
});

test("accepts a column whose shorter panel stays in view while the page scrolls, and rejects the same panel when it does not stick", async ({
  page,
}) => {
  for (const position of ["sticky", "static"]) {
    await showPage(
      page,
      `<div data-layout="columns" style="display: grid; grid-template-columns: 1fr 1fr; align-items: stretch">
        <section class="card" style="height: 100px">A</section>
        <div style="display: flex"><section class="card" style="height: 60px; align-self: flex-start; position: ${position}; top: 0">B</section></div>
      </div>`,
    );
    expect(await layoutProblems(page), position).toEqual(
      position === "sticky"
        ? []
        : [
            {
              rule: "columns",
              text: `The columns <section> "A" and <div> "B" of <div> "A B" end 40 pixels apart.`,
            },
          ],
    );
  }
});

test("accepts columns that stand one above the other", async ({ page }) => {
  await showPage(
    page,
    `<div data-layout="columns" style="display: grid; grid-template-columns: 1fr">
      <section class="card" style="height: 100px">A</section>
      <section class="card" style="height: 60px">B</section>
    </div>`,
  );
  expect(await spreadOf(page, "section", "top")).toBeGreaterThan(2);
  expect(await layoutProblems(page)).toEqual([]);
});

test("accepts parts that a screen hides or places outside the flow, which end apart", async ({
  page,
}) => {
  await showPage(
    page,
    `<div data-layout="columns" style="display: grid; grid-template-columns: 1fr 1fr 1fr; position: relative">
      <section class="card" style="height: 100px">A</section>
      <section class="card" style="height: 100px">B</section>
      <section class="card" style="height: 40px; visibility: hidden">C</section>
      <section class="card" style="height: 40px; position: absolute; top: 0">D</section>
      <section class="card" style="height: 40px; position: fixed; top: 0">E</section>
    </div>`,
  );
  expect(await spreadOf(page, "section", "bottom")).toBeGreaterThan(2);
  expect(await layoutProblems(page)).toEqual([]);
});

test("rejects a table that crosses into the column beside it in a grid", async ({
  page,
}) => {
  await showPage(page, twoColumns("grid", [codeTable("180px"), "B"]));
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "parts",
      text: `The part <table> "BBCA" crosses the right edge of the content box of its column <div> "BBCA" by 60.0 pixels.`,
    },
  ]);
});

test("rejects a part marked with data-layout that crosses into the column beside it in a flex container", async ({
  page,
}) => {
  await showPage(
    page,
    twoColumns("flex", [
      "A",
      `<div data-layout="rows" style="margin-left: -30px"><div>BBCA</div></div>`,
    ]),
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "parts",
      text: `The part <div> "BBCA" crosses the left edge of the content box of its column <div> "BBCA" by 30.0 pixels.`,
    },
  ]);
});

test("rejects a table that crosses into the space beside its column but not into the column beside it", async ({
  page,
}) => {
  await showPage(page, twoColumns("grid", [codeTable("125px"), "B"]));
  expect((await edgesOf(page, "table")).right).toBeLessThan(
    (await edgesOf(page, ".second")).left,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "parts",
      text: `The part <table> "BBCA" crosses the right edge of the content box of its column <div> "BBCA" by 5.0 pixels.`,
    },
  ]);
});

test("rejects a table that crosses into a column which spans the rows of the column that holds it", async ({
  page,
}) => {
  await showPage(
    page,
    `<div style="display: grid; grid-template-areas: 'header aside' 'main aside'; grid-template-columns: ${String(columnWidth)}px ${String(columnWidth)}px">
      <header style="grid-area: header">Portofolio</header>
      <div class="main" style="grid-area: main; padding: 0 ${String(columnPadding)}px">${codeTable("180px")}</div>
      <aside style="grid-area: aside; height: 200px">Tiket</aside>
    </div>`,
  );
  expect((await edgesOf(page, ".main")).top).toBeGreaterThan(
    (await edgesOf(page, "aside")).top,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "parts",
      text: `The part <table> "BBCA" crosses the right edge of the content box of its column <div> "BBCA" by 50.0 pixels.`,
    },
  ]);
});

test("rejects a table whose frame that scrolls is itself wider than its column", async ({
  page,
}) => {
  await showPage(
    page,
    twoColumns("grid", [
      `<div style="display: flex; flex-direction: column; align-items: flex-start"><div class="frame" style="overflow-x: auto">${codeTable("180px")}</div></div>`,
      "B",
    ]),
  );
  expect((await edgesOf(page, ".frame")).right).toBeGreaterThan(
    (await edgesOf(page, ".first")).right,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "parts",
      text: `The part <table> "BBCA" crosses the right edge of the content box of its column <div> "BBCA" by 60.0 pixels.`,
    },
  ]);
});

test("rejects a table that ends inside its own column, whose grid crosses the column that holds the grid", async ({
  page,
}) => {
  await showPage(
    page,
    twoColumns("grid", [
      `<div style="display: grid; grid-template-columns: 1fr 1fr"><div class="inner">${codeTable("150px")}</div><div>x</div></div>`,
      "B",
    ]),
  );
  expect((await edgesOf(page, "table")).right).toBeLessThanOrEqual(
    (await edgesOf(page, ".inner")).right,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "parts",
      text: `The part <table> "BBCA" crosses the right edge of the content box of its column <div> "BBCAx" by 30.0 pixels.`,
    },
  ]);
});

// Each table reaches past the left edge of the column beside its own. But a frame that scrolls keeps what the screen shows of its table inside its column, and an element outside the flow, such as a sheet, lies over the columns on purpose.
const tablesOverTheColumnBeside = [
  {
    place: "that scrolls in a frame inside its column",
    column: `<div style="overflow-x: auto">${codeTable("300px")}</div>`,
  },
  {
    place:
      "inside an element outside the flow that lies over the column beside it",
    column: `<div style="position: relative">A<div style="position: absolute; top: 0; left: 0; width: 280px">${codeTable("100%")}</div></div>`,
  },
];

for (const { place, column } of tablesOverTheColumnBeside) {
  test(`accepts a table ${place}`, async ({ page }) => {
    await showPage(page, twoColumns("grid", [column, "B"]));
    expect((await edgesOf(page, "table")).right).toBeGreaterThan(
      (await edgesOf(page, ".second")).left,
    );
    expect(await layoutProblems(page)).toEqual([]);
  });
}

test("rejects rows whose bar moves from row to row", async ({ page }) => {
  await showPage(
    page,
    `<div data-layout="rows">
      <div style="display: flex"><span>BBCA</span><span style="background: #00f; width: 40px; height: 4px"></span></div>
      <div style="display: flex"><span>BBCAWW</span><span style="background: #00f; width: 40px; height: 4px"></span></div>
    </div>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "rows",
      text: expect.stringMatching(
        /^The rows of <div> "BBCA BBCAWW" do not share one column template, because the item <span> "" moves \d+\.\d pixels from row to row\.$/,
      ),
    },
  ]);
});

test("rejects rows whose text moves at both of its edges", async ({ page }) => {
  await showPage(
    page,
    `<div data-layout="rows">
      <div style="display: flex; gap: 8px"><span style="width: 40px">A</span><span>9.350</span><span style="width: 30px">B</span></div>
      <div style="display: flex; gap: 8px"><span style="width: 60px">A</span><span>9.350</span><span style="width: 30px">B</span></div>
    </div>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "rows",
      text: `The rows of <div> "A9.350B A9.350B" do not share one column template, because the item <span> "9.350" moves 20.0 pixels from row to row.`,
    },
  ]);
});

test("accepts rows whose text aligns at one edge of its column", async ({
  page,
}) => {
  await showPage(
    page,
    `<div data-layout="rows">
      <div style="display: grid; grid-template-columns: 80px 80px"><span>BBCA</span><span style="justify-self: end">9.350</span></div>
      <div style="display: grid; grid-template-columns: 80px 80px"><span>BBCAWW</span><span style="justify-self: end">350</span></div>
    </div>`,
  );
  expect(await spreadOf(page, "span:nth-child(2)", "left")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
});

test("accepts rows whose items wrap like words", async ({ page }) => {
  await showPage(
    page,
    `<div data-layout="rows">
      <div style="display: flex; flex-wrap: wrap"><span>BBCA</span><span style="background: #00f; width: 40px; height: 4px"></span></div>
      <div style="display: flex; flex-wrap: wrap"><span>BBCAWW</span><span style="background: #00f; width: 40px; height: 4px"></span></div>
    </div>`,
  );
  expect(await spreadOf(page, "span:nth-child(2)", "left")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
});

test("accepts rows whose phrase of words holds parts of different widths", async ({
  page,
}) => {
  await showPage(
    page,
    `<div data-layout="rows">
      <div style="display: grid; grid-template-columns: 120px"><span style="display: flex"><b>▲</b>+0,81%</span></div>
      <div style="display: grid; grid-template-columns: 120px"><span style="display: flex"><b>▼▼</b>-12,50%</span></div>
    </div>`,
  );
  expect(await spreadOf(page, "b", "width")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
});

/** A row whose bar stands at a level of its nesting, at a distance from the start of its grid, inside grids that hold one item each. */
function rowWithBarAtLevel(level: number, barStart: number): string {
  let row = `<div style="display: grid; grid-template-columns: ${String(barStart)}px 40px"><span>A</span><span class="bar" style="background: #00f; height: 4px"></span></div>`;
  for (let wrapper = 1; wrapper < level; wrapper += 1) {
    row = `<div style="display: grid">${row}</div>`;
  }
  return row;
}

test("rejects rows whose bar moves at the fifth level of a row", async ({
  page,
}) => {
  await showPage(
    page,
    `<div data-layout="rows">${rowWithBarAtLevel(5, 60)}${rowWithBarAtLevel(5, 80)}</div>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "rows",
      text: `The rows of <div> "AA" do not share one column template, because the item <span> "" moves 20.0 pixels from row to row.`,
    },
  ]);
});

test("accepts rows whose bar moves below the fifth level of a row", async ({
  page,
}) => {
  await showPage(
    page,
    `<div data-layout="rows">${rowWithBarAtLevel(6, 60)}${rowWithBarAtLevel(6, 80)}</div>`,
  );
  expect(await spreadOf(page, ".bar", "left")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
});

test("rejects tables with the same columns that stand one above the other with the columns apart", async ({
  page,
}) => {
  await showPage(page, twoTables("", codesOfDifferentWidths));
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "tables",
      text: expect.stringMatching(
        /^Two tables with the columns Kode, Harga start the column "Harga" \d+\.\d pixels apart\.$/,
      ),
    },
  ]);
});

test("accepts tables with the same columns that stand one above the other with the columns together", async ({
  page,
}) => {
  await showPage(
    page,
    twoTables("table-layout: fixed; width: 300px", codesOfDifferentWidths),
  );
  expect(await layoutProblems(page)).toEqual([]);
});

test("accepts tables with the same columns side by side that start each column at the same place from their own left edge", async ({
  page,
}) => {
  await showPage(
    page,
    `<div style="display: flex; gap: 8px">${twoTables("table-layout: fixed; width: 150px", ["BBCA", "ITMG"])}</div>`,
  );
  expect(await spreadOf(page, "th:nth-child(2)", "left")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
});

test("rejects tables with the same columns side by side whose columns start apart from their own left edge", async ({
  page,
}) => {
  await showPage(
    page,
    `<div style="display: flex; gap: 8px">${twoTables("", codesOfDifferentWidths)}</div>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "tables",
      text: expect.stringMatching(
        /^Two tables with the columns Kode, Harga start the column "Harga" \d+\.\d pixels apart\.$/,
      ),
    },
  ]);
});

test("compares tables within their own open overlay", async ({ page }) => {
  await showPage(
    page,
    twoTables("", ["BBCA"]) +
      '<div id="values" popover>' +
      twoTables("", ["BBCAWWWW"]) +
      "</div>",
  );
  await page.locator("#values").evaluate((popover: HTMLElement) => {
    popover.showPopover();
  });
  await expect(page.locator("#values table")).toBeVisible();
  expect(await spreadOf(page, "th:nth-child(2)", "left")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
  await page.locator("#values").evaluate(
    (popover, table) => {
      popover.insertAdjacentHTML("beforeend", table);
    },
    twoTables("", ["BBCA"]),
  );
  expect(await layoutProblems(page)).toMatchObject([{ rule: "tables" }]);
});

test("checks the alignment of table columns after opening their details", async ({
  page,
}) => {
  await showPage(
    page,
    twoTables("", ["BBCA"]) +
      "<details><summary>Values</summary>" +
      twoTables("", ["BBCAWWWW"]) +
      "</details>",
  );
  await expect(page.locator("details table")).toBeHidden();
  expect(await layoutProblems(page)).toEqual([]);
  await page.getByText("Values", { exact: true }).click();
  expect(await layoutProblems(page)).toMatchObject([{ rule: "tables" }]);
});

test("accepts tables with other columns whose columns stand apart", async ({
  page,
}) => {
  await showPage(
    page,
    `${twoTables("", ["BBCA"])}<table><thead><tr><th>Kode</th><th>Nilai</th></tr></thead><tbody><tr><td>BBCAWWWW</td><td>9.350</td></tr></tbody></table>`,
  );
  expect(await spreadOf(page, "th:nth-child(2)", "left")).toBeGreaterThan(1);
  expect(await layoutProblems(page)).toEqual([]);
});

test("rejects a cell that holds more than its column shows", async ({
  page,
}) => {
  await showPage(
    page,
    `<table style="table-layout: fixed; width: 100px"><tbody><tr><td style="overflow: hidden; white-space: nowrap">BBCAWWWWWWWWWWWWWWWWWWWW</td></tr></tbody></table>`,
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "cells",
      text: `The cell <td> "BBCAWWWWWWWWWWWWWWWWWWWW" holds more than its column shows.`,
    },
  ]);
});

test("rejects a time zone wrapped after a protected date and clock", async ({
  page,
}) => {
  await showPage(
    page,
    '<p style="width: min-content"><span data-number style="white-space: nowrap">Nov 18, 2026, 10:15 PM</span> WIB</p>',
  );
  expect(await layoutProblems(page)).toContainEqual({
    rule: "numbers",
    text: 'The number "Nov 18, 2026, 10:15 PM WIB" in <p> "Nov 18, 2026, 10:15 PM WIB" breaks across lines.',
  });
});

test("rejects a clipped cell child that extends over a sibling column", async ({
  page,
}) => {
  await showPage(
    page,
    '<table style="display: block"><tbody style="display: block"><tr style="display: grid; grid-template-columns: 70px 90px"><td style="overflow:hidden"><div style="width: 90px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis">Bank Central Asia Tbk</div></td><td>123</td></tr></tbody></table>',
  );
  expect(await layoutProblems(page)).toContainEqual({
    rule: "cells",
    text: 'The cell <td> "Bank Central Asia Tbk" holds more than its column shows.',
  });
});

for (const [name, text, visible] of [
  ["digits", "498.000.000.000", "498.000.000.000"],
  ["currency", "Rp 498.000.000.000", "Rp 498.000.000.000"],
  ["sign", "±128.000", "±128.000"],
  ["unit", "128.000 byte", "128.000 byte"],
  ["monthly return unit", "60 monthly returns", "60 monthly returns"],
  [
    "Indonesian monthly return unit",
    "60 imbal hasil bulanan",
    "60 imbal hasil bulanan",
  ],
  [
    "arrow",
    '<span aria-hidden="true">▲ </span>+Rp 3.259.000.000',
    "▲ +Rp 3.259.000.000",
  ],
  ["date", "18 Nov 2026, 22.15 WIB", "18 Nov 2026, 22.15 WIB"],
  [
    "date in English",
    "Nov 18, 2026, 10:15 PM WIB",
    "Nov 18, 2026, 10:15 PM WIB",
  ],
  ["time of day", "22.15 WIB", "22.15 WIB"],
] as const) {
  test(`rejects a number that breaks at its ${name}`, async ({ page }) => {
    await showPage(
      page,
      `<p style="width: 40px; overflow-wrap: anywhere">${text}</p>`,
    );
    const heightInTextSizes = await page
      .locator("p")
      .evaluate(
        (element) =>
          element.getBoundingClientRect().height /
          parseFloat(getComputedStyle(element).fontSize),
      );
    expect(heightInTextSizes).toBeGreaterThan(2);
    expect(
      (await layoutProblems(page)).filter(({ rule }) => rule === "numbers"),
    ).toEqual([
      {
        rule: "numbers",
        text: `The number "${visible}" in <p> "${visible}" breaks across lines.`,
      },
    ]);
  });
}

test("accepts a number that moves as one piece within wrapping prose", async ({
  page,
}) => {
  await showPage(
    page,
    '<p style="width: 150px">Harga <span style="white-space: nowrap">▲ +Rp 3.259.000</span> untuk saham.</p>',
  );
  expect(await layoutProblems(page)).toEqual([]);
});

test("ignores numbers in hidden help and SVG marks", async ({ page }) => {
  await showPage(
    page,
    '<p hidden style="width: 20px">128.000 byte</p><details><summary>Buka</summary><p style="width: 20px">128.000 byte</p></details><svg><text>128.000</text></svg>',
  );
  expect(await layoutProblems(page)).toEqual([]);
});

test("accepts a wrapping digit-only name beside a quantity", async ({
  page,
}) => {
  await showPage(
    page,
    `<p style="width: 160px; overflow-wrap: anywhere"><span data-text-value="">${"8".repeat(100)}</span> <span style="white-space: nowrap">Rp 1.000</span></p>`,
  );
  expect(await layoutProblems(page)).toEqual([]);
});

test("still rejects a broken quantity beside a wrapping digit-only name", async ({
  page,
}) => {
  await showPage(
    page,
    `<p style="width: 40px; overflow-wrap: anywhere"><span data-text-value="">${"8".repeat(100)}</span> Rp 498.000.000.000</p>`,
  );
  const problems = await layoutProblems(page);
  expect(problems.filter(({ rule }) => rule === "numbers")).toHaveLength(1);
  expect(problems[0]?.text).toContain('The number "Rp 498.000.000.000"');
});

test("rejects the code of a stock that breaks inside, and accepts codes that wrap as words", async ({
  page,
}) => {
  await showPage(
    page,
    '<p style="width: 20px; overflow-wrap: anywhere">ANTM</p><p style="width: 60px">Saham ANTM dan BBCA</p>',
  );
  expect(await layoutProblems(page)).toEqual([
    { rule: "codes", text: 'The code "ANTM" in <p> "ANTM" breaks inside.' },
  ]);
});

test("rejects a question mark that stands on a line apart from the word before it", async ({
  page,
}) => {
  await showPage(
    page,
    '<div style="display: flex; flex-direction: column"><span>Imbal hasil harapan</span><button type="button" aria-label="Apa itu Imbal hasil harapan?">?</button></div>',
  );
  expect(await layoutProblems(page)).toEqual([
    {
      rule: "help",
      text: 'The "?" of Apa itu Imbal hasil harapan? stands on a line apart from the word before it.',
    },
  ]);
});

test("accepts a question mark that a slot binds to the word before it at every width", async ({
  page,
}) => {
  for (const width of [90, 120, 150, 180]) {
    await showPage(
      page,
      `<p style="width: ${String(width)}px">Semua ukuran per bulan dari BI-Rate 5,75%.<span style="white-space: nowrap">⁠<button type="button" style="display: inline-grid; width: 20px; padding: 0">?</button></span></p>`,
    );
    expect(await layoutProblems(page)).toEqual([]);
  }
});

test("rejects a page that opens with a focus ring on a control, and accepts one whose dialog takes the focus itself", async ({
  page,
}) => {
  await page.setContent(
    '<!doctype html><html><head><style>:focus-visible { outline: 2px solid blue; } dialog:focus-visible { outline: none; }</style></head><body><dialog open tabindex="-1"><a href="#close">×</a></dialog><script>document.querySelector("a").focus();</script></body></html>',
  );
  expect(await openingFocusProblems(page)).toEqual([
    {
      rule: "focus",
      text: 'The page opens with a focus ring on <a href="#close"> before the reader has done anything.',
    },
  ]);
  await page.setContent(
    '<!doctype html><html><head><style>:focus-visible { outline: 2px solid blue; } dialog:focus-visible { outline: none; }</style></head><body><dialog open tabindex="-1"><a href="#close">×</a></dialog><script>document.querySelector("dialog").focus();</script></body></html>',
  );
  expect(await openingFocusProblems(page)).toEqual([]);
});

test("rejects a word of a label that breaks inside, and accepts a name that wraps anywhere and words that wrap at a hyphen or a slash", async ({
  page,
}) => {
  await showPage(
    page,
    '<p style="display: flex; width: 120px"><span style="overflow-wrap: anywhere">Pesanan terakhir</span><span style="white-space: nowrap">18 Nov 2026, 15.48</span></p><p style="width: 60px; overflow-wrap: anywhere"><span data-text-value="">Kinasihwijayakusuma</span></p><p style="width: 70px">Untung-rugi beta/risiko</p>',
  );
  expect(
    (await layoutProblems(page)).filter(({ rule }) => rule === "words"),
  ).toEqual([
    {
      rule: "words",
      text: 'The word "Pesanan" in <span> "Pesanan terakhir" breaks across lines.',
    },
    {
      rule: "words",
      text: 'The word "terakhir" in <span> "Pesanan terakhir" breaks across lines.',
    },
  ]);
});

test("accepts a value that moves below its label instead of breaking the label", async ({
  page,
}) => {
  await showPage(
    page,
    '<p style="display: flex; flex-wrap: wrap; width: 120px"><span style="overflow-wrap: anywhere">Pesanan terakhir</span><span style="margin-inline-start: auto; white-space: nowrap">18 Nov 2026, 15.48</span></p>',
  );
  expect(await layoutProblems(page)).toEqual([]);
});

test("rejects a word that breaks in a popover, an opened section, or the tooltip of a stop of a chart, which the page hides as it loads", async ({
  page,
}) => {
  const broken = (text: string) =>
    `<span style="display: inline-block; width: 30px; overflow-wrap: anywhere">${text}</span>`;
  await showPage(
    page,
    `<main><button type="button" popovertarget="card">?</button><div id="card" popover>${broken("Simpangan")}</div><details><summary>Tabel titik</summary>${broken("Volatilitas")}</details><div><div role="slider" tabindex="0" style="height: 20px" aria-valuemin="0" aria-valuemax="2" aria-valuenow="0"></div><p class="tip"></p></div></main><script>
      const slider = document.querySelector("[role=slider]");
      const tip = document.querySelector(".tip");
      let stop = 0;
      const show = () => { tip.innerHTML = stop === 2 ? '${broken("Terakhir")}' : "Beta"; slider.setAttribute("aria-valuenow", String(stop)); };
      slider.addEventListener("keydown", (event) => {
        if (event.key === "Home") stop = 0;
        if (event.key === "ArrowRight") stop = Math.min(2, stop + 1);
        if (event.key === "End") stop = 2;
        show();
      });
    </script>`,
  );
  expect(await layoutProblems(page)).toEqual([]);
  expect((await openedPartProblems(page)).map(({ text }) => text)).toEqual([
    'The word "Simpangan" in <span> "Simpangan" breaks across lines.',
    'The word "Volatilitas" in <span> "Volatilitas" breaks across lines.',
    'The word "Terakhir" in <span> "Terakhir" breaks across lines.',
  ]);
  expect(
    await page.evaluate(() => ({
      open: document.querySelector("#card")?.matches(":popover-open"),
      details: document.querySelector("details")?.open,
    })),
  ).toEqual({ open: false, details: false });
});
