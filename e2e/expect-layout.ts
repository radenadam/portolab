import { expect, type Page } from "@playwright/test";
import { numberPattern } from "../app/number-pattern.ts";
import { waitForPageStyles } from "./wait-for-page-styles.ts";

/** The token in app/theme.css that holds the largest width of the content of a screen, which decision 0028 sets. */
export const contentWidthToken = "--width-content";

/** A rule of the layout of decision 0028 that a program can measure. */
export type LayoutRule =
  | "width"
  | "gutter"
  | "focus"
  | "content"
  | "reading"
  | "columns"
  | "parts"
  | "rows"
  | "tables"
  | "cells"
  | "numbers"
  | "codes"
  | "words"
  | "help";

/** A rule that the screen of a page breaks, with the sentence that says where and by how much. */
export interface LayoutProblem {
  rule: LayoutRule;
  text: string;
}

/** Returns the problem of a page that scrolls sideways, which a page wider than a phone does under the reader's thumb, or none. */
export async function sidewaysProblems(page: Page): Promise<LayoutProblem[]> {
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
  }));
  return widths.page > widths.screen
    ? [
        {
          rule: "width",
          text: `The page is ${String(widths.page)} pixels wide, but the screen is ${String(widths.screen)} pixels wide, so it scrolls sideways.`,
        },
      ]
    : [];
}

/** Returns the problem of a page that shows a focus ring when it opens, before the reader has done anything, such as a sheet that moves the focus to its close mark, or none. The page opens without input, so it waits until the app has run its effects, which move the focus. */
export async function openingFocusProblems(
  page: Page,
): Promise<LayoutProblem[]> {
  await page.waitForLoadState("networkidle");
  const ring = await page.evaluate(() => {
    const focused = document.querySelector(":focus-visible");
    if (focused === null || getComputedStyle(focused).outlineStyle === "none")
      return undefined;
    return focused.outerHTML.slice(0, focused.outerHTML.indexOf(">") + 1);
  });
  return ring === undefined
    ? []
    : [
        {
          rule: "focus",
          text: `The page opens with a focus ring on ${ring} before the reader has done anything.`,
        },
      ];
}

/** Returns the problem of a page that gives the room of its vertical scroll bar to its content when it does not scroll, so that the top bar and the content change their width between a long page and a short one, or none. A browser of a test can hide its scroll bars, so the rule reads the style that keeps the room instead of measuring it. */
async function gutterProblems(page: Page): Promise<LayoutProblem[]> {
  const gutter = await page.evaluate(
    () => getComputedStyle(document.documentElement).scrollbarGutter,
  );
  return gutter.startsWith("stable")
    ? []
    : [
        {
          rule: "gutter",
          text: `The page keeps no room for its scroll bar, because the scrollbar-gutter of its root is "${gutter}", so its top bar changes its width between a page that scrolls and one that does not.`,
        },
      ];
}

/**
 * Returns each rule of the layout of decision 0028 that the screen of a page breaks, after its styles and fonts load. The rules other than `width`, `gutter`, `numbers`, `codes`, and `help` skip each element that is itself hidden, or placed outside the flow with `position: absolute` or `fixed`. A part inside an element outside the flow that a rule finds by itself, such as a table or an element marked with `data-layout`, is still measured.
 * - `width`: the page never scrolls sideways.
 * - `focus`: the page opens without a focus ring, which `openingFocusProblems` checks apart from the other rules, because a page that a test has typed in shows its ring.
 * - `gutter`: the page keeps the room of its vertical scroll bar whether or not it scrolls.
 * - `content`: an element marked `data-layout="content"` is never wider than the token of the width of content, and it stands in the middle of the content box of its parent.
 * - `reading`: an element marked `data-layout="reading"` stands in the middle of the content box of its parent.
 * - `columns`: the children of `data-layout="columns"` that sit side by side end on one line, within 2 pixels. A child ends where the last of its parts with a ground or a line under it ends, so a column that stretches while its cards stay short still ends early.
 * - `parts`: a table, and an element marked with `data-layout`, ends inside the content box of each column that holds it, within 1 pixel, so it never crosses into the space beside its column or into the column next to it. A column is an element that shares more than 1 pixel of its height with another child of its parent, as the columns of a grid do. An element between the part and a column that clips what overflows it, such as a frame in which a table scrolls, limits the part to what that element shows. A part inside an element outside the flow, such as a sheet, is measured only against the columns inside that element.
 * - `rows`: the children of `data-layout="rows"` are rows that share one column template. In each row the check follows the items of every grid and of every flex container that does not wrap, down to the fifth level. An item without text, such as a bar, starts and ends at the same place in every row, within 1 pixel, and an item with text starts or ends at the same place, so text can align left or right.
 * - `tables`: tables in the same page or overlay with the same heads of their columns put each column at the same place, within 1 pixel. Tables that stand one above the other compare their columns on the screen, and tables side by side compare them from their own left edge.
 * - `cells`: no cell of a table holds more than its column shows.
 * - `numbers`: a number keeps its digits, unit, sign, and arrow on one line, including text split between inline elements.
 * - `codes`: the code of a stock or of the IHSG never breaks inside.
 * - `words`: a word of a label never breaks inside, which `inspectWords` checks.
 * - `help`: a "?" that opens help stands on the line of the last word before it, so it never stands alone on a line.
 */
export async function layoutProblems(page: Page): Promise<LayoutProblem[]> {
  await waitForPageStyles(page);
  return [
    ...(await sidewaysProblems(page)),
    ...(await gutterProblems(page)),
    ...(await page.evaluate(inspectLayout, {
      widthToken: contentWidthToken,
      numberSource: numberPattern.source,
    })),
    ...(await page.evaluate(inspectWords, null)),
  ];
}

/**
 * Returns each word of a label that breaks inside across lines, in the part that a selector names or in the whole page. A label never breaks inside a word, and a value that does not fit beside its label moves below it instead. A name or another text that a person wrote, which `NumberText` marks with `data-text-value`, may wrap anywhere, because it can be one word longer than its line. A break after a hyphen or a slash is a break between two words.
 *
 * Playwright sends this function to the browser as its source, so it holds every helper that it calls.
 */
function inspectWords(selector: string | null): LayoutProblem[] {
  // The text of a label, which leaves out drawings, fields, and names.
  function labelParent(node: Node): Element | undefined {
    const parent = node.parentElement;
    if (
      !(node instanceof Text) ||
      parent?.closest(
        "svg, script, style, select, textarea, [data-text-value]",
      ) !== null ||
      !parent.checkVisibility({ checkVisibilityCSS: true })
    )
      return undefined;
    return parent;
  }
  function breaksInside(node: Text, start: number, end: number): boolean {
    const boxes: DOMRect[] = [];
    for (let index = start; index < end; index += 1) {
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const box = range.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) boxes.push(box);
    }
    return (
      boxes.length > 1 &&
      Math.min(...boxes.map((box) => box.bottom)) <=
        Math.max(...boxes.map((box) => box.top))
    );
  }
  const problems: LayoutProblem[] = [];
  const root =
    selector === null ? document.body : document.querySelector(selector);
  if (root === null) return problems;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = labelParent(node);
    if (parent === undefined || !(node instanceof Text)) continue;
    for (const match of node.data.matchAll(/[^\s/\u2010-]{2,}/gu)) {
      // A number or the code of a stock has a rule of its own.
      if (
        /\d|^\p{Lu}{4}$/u.test(match[0]) ||
        !breaksInside(node, match.index, match.index + match[0].length)
      )
        continue;
      const text = parent.textContent.replaceAll(/\s+/g, " ").trim();
      problems.push({
        rule: "words",
        text: `The word "${match[0]}" in <${parent.tagName.toLowerCase()}> "${text.slice(0, 30)}" breaks across lines.`,
      });
    }
  }
  return problems;
}

/** The most stops of a chart that `openedPartProblems` walks, from its first stop, before it checks its last stop, so a chart of a year of days takes a bounded time. */
const walkedStops = 40;

/**
 * Returns each word of a label that breaks inside in the parts that a reader opens on a page, which the page as it loads hides: each popover that a visible button opens, each closed section of the main part, and the tooltip of each stop of each chart that a keyboard moves as a slider. It closes each part again before it opens the next. The browser runs the whole walk at once, because a walk with a request for each stop would take longer than a walk of every page may.
 */
export async function openedPartProblems(page: Page): Promise<LayoutProblem[]> {
  // The walk runs in the browser, which needs the check of words beside it.
  await page.evaluate(
    `window.inspectWordsOfCheck = ${inspectWords.toString()}`,
  );
  return page.evaluate(inspectOpenedParts, walkedStops);
}

// Playwright sends this function to the browser as its source, so it holds every helper that it calls but `inspectWords`, which `openedPartProblems` gives the window first.
async function inspectOpenedParts(mostStops: number): Promise<LayoutProblem[]> {
  const words = (
    window as unknown as {
      inspectWordsOfCheck: (selector: string | null) => LayoutProblem[];
    }
  ).inspectWordsOfCheck;
  const problems = new Map<string, LayoutProblem>();
  function note(selector: string): void {
    for (const problem of words(selector)) problems.set(problem.text, problem);
  }
  async function nextFrame(): Promise<void> {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        resolve();
      });
    });
  }
  const popovers = new Set(
    [...document.querySelectorAll("[popovertarget]")]
      .filter((button) => button.checkVisibility())
      .map((button) => button.getAttribute("popovertarget") ?? ""),
  );
  for (const id of popovers) {
    const popover = document.getElementById(id);
    if (popover === null || popover.matches(":popover-open")) continue;
    popover.showPopover();
    await nextFrame();
    note(`[id="${id}"]`);
    popover.hidePopover();
  }
  const sections = [
    ...document.querySelectorAll("main details:not([open])"),
  ].filter((section) => section.checkVisibility());
  for (const section of sections) {
    section.setAttribute("data-opened-part", "");
    section.setAttribute("open", "");
    await nextFrame();
    note("[data-opened-part]");
    section.removeAttribute("open");
    section.removeAttribute("data-opened-part");
  }
  const sliders = [
    ...document.querySelectorAll<HTMLElement>("main [role=slider]"),
  ].filter((slider) => slider.checkVisibility());
  for (const slider of sliders) {
    slider.parentElement?.setAttribute("data-opened-chart", "");
    slider.focus();
    const press = (key: string): void => {
      slider.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true }),
      );
    };
    press("Home");
    await nextFrame();
    const stops = Number(slider.getAttribute("aria-valuemax") ?? "0");
    for (let stop = 0; stop <= Math.min(stops, mostStops); stop += 1) {
      note("[data-opened-chart]");
      press(stop < mostStops ? "ArrowRight" : "End");
      await nextFrame();
    }
    note("[data-opened-chart]");
    slider.parentElement?.removeAttribute("data-opened-chart");
    slider.blur();
  }
  return [...problems.values()];
}

// Playwright sends this function to the browser as its source, so it holds every helper that it calls.
function inspectLayout({
  widthToken,
  numberSource,
}: {
  widthToken: string;
  numberSource: string;
}): LayoutProblem[] {
  const problems: LayoutProblem[] = [];

  function nameOf(element: Element): string {
    const text = element.textContent.replaceAll(/\s+/g, " ").trim();
    return `<${element.tagName.toLowerCase()}> "${text.slice(0, 30)}"`;
  }
  function isOutsideFlow(element: Element): boolean {
    return ["absolute", "fixed"].includes(getComputedStyle(element).position);
  }
  function isShown(element: Element): boolean {
    const box = element.getBoundingClientRect();
    return (
      element.checkVisibility({ visibilityProperty: true }) &&
      !isOutsideFlow(element) &&
      box.width > 0 &&
      box.height > 0
    );
  }
  function shownChildren(element: Element): Element[] {
    return Array.from(element.children).filter(isShown);
  }
  function spread(values: readonly number[]): number {
    return Math.max(...values) - Math.min(...values);
  }
  function marked(kind: string): Element[] {
    return Array.from(
      document.querySelectorAll(`[data-layout="${kind}"]`),
    ).filter(isShown);
  }
  function pixels(value: number): string {
    return String(Math.round(value));
  }
  // A rule that allows 1 pixel reports what it found to a tenth of a pixel, so a distance just past the rule never reads as 1 pixel.
  function tenthsOfPixels(value: number): string {
    return value.toFixed(1);
  }

  interface Span {
    left: number;
    right: number;
  }
  // An element clips what overflows it at the inside of its borders.
  function paddingSpan(element: Element): Span {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      left: box.left + parseFloat(style.borderLeftWidth),
      right: box.right - parseFloat(style.borderRightWidth),
    };
  }
  function contentSpan(element: Element): Span {
    const inside = paddingSpan(element);
    const style = getComputedStyle(element);
    return {
      left: inside.left + parseFloat(style.paddingLeft),
      right: inside.right - parseFloat(style.paddingRight),
    };
  }

  function checkMiddle(element: Element, what: string, rule: LayoutRule): void {
    const parent = element.parentElement;
    if (parent === null) {
      return;
    }
    const box = element.getBoundingClientRect();
    const inside = contentSpan(parent);
    const left = box.left - inside.left;
    const right = inside.right - box.right;
    if (Math.abs(left - right) > 2) {
      problems.push({
        rule,
        text: `The ${what} ${nameOf(element)} is not in the middle of its parent, because the space on its left and the space on its right differ by ${pixels(Math.abs(left - right))} pixels.`,
      });
    }
  }

  function tokenWidth(): number {
    const probe = document.createElement("div");
    probe.style.position = "absolute";
    probe.style.width = `var(${widthToken})`;
    document.body.append(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  }

  function checkContents(): void {
    const contents = marked("content");
    if (contents.length === 0) {
      return;
    }
    const largestWidth = tokenWidth();
    if (largestWidth === 0) {
      problems.push({
        rule: "content",
        text: `The page marks content with data-layout="content", but it defines no token ${widthToken} for the largest width of content.`,
      });
      return;
    }
    for (const content of contents) {
      const width = content.getBoundingClientRect().width;
      if (width > largestWidth + 0.5) {
        problems.push({
          rule: "content",
          text: `The content ${nameOf(content)} is ${pixels(width)} pixels wide, more than the ${pixels(largestWidth)} pixels of ${widthToken}.`,
        });
      }
      checkMiddle(content, "content", "content");
    }
  }

  function checkReading(): void {
    for (const reading of marked("reading")) {
      checkMiddle(reading, "reading column", "reading");
    }
  }

  function hasGround(element: Element): boolean {
    const style = getComputedStyle(element);
    const isClear = ["", "transparent", "rgba(0, 0, 0, 0)"].includes(
      style.backgroundColor,
    );
    const hasLineUnder =
      parseFloat(style.borderBottomWidth) > 0 &&
      style.borderBottomStyle !== "none";
    return !isClear || hasLineUnder;
  }
  // A panel that stays in view while the page scrolls, such as the docked order ticket, moves along its whole column, so the column ends where its track ends and not where the panel ends.
  function holdsStickyPart(children: readonly Element[]): boolean {
    return children.some(
      (child) => getComputedStyle(child).position === "sticky",
    );
  }
  function footOf(element: Element): number {
    const children = shownChildren(element);
    if (
      hasGround(element) ||
      children.length === 0 ||
      holdsStickyPart(children)
    ) {
      return element.getBoundingClientRect().bottom;
    }
    return Math.max(...children.map(footOf));
  }
  function linesOf(columns: Element): Element[][] {
    const lines: { top: number; items: Element[] }[] = [];
    for (const child of shownChildren(columns)) {
      const top = child.getBoundingClientRect().top;
      const line = lines.find(
        (candidate) => Math.abs(candidate.top - top) <= 2,
      );
      if (line === undefined) {
        lines.push({ top, items: [child] });
      } else {
        line.items.push(child);
      }
    }
    return lines.map((line) => line.items);
  }
  function checkColumns(): void {
    for (const columns of marked("columns")) {
      for (const items of linesOf(columns).filter((line) => line.length > 1)) {
        const feet = items.map(footOf);
        if (spread(feet) > 2) {
          problems.push({
            rule: "columns",
            text: `The columns ${items.map(nameOf).join(" and ")} of ${nameOf(columns)} end ${pixels(spread(feet))} pixels apart.`,
          });
        }
      }
    }
  }

  function isColumn(element: Element): boolean {
    const parent = element.parentElement;
    if (parent === null || !isShown(element)) {
      return false;
    }
    const box = element.getBoundingClientRect();
    return shownChildren(parent).some((sibling) => {
      const siblingBox = sibling.getBoundingClientRect();
      return (
        sibling !== element &&
        box.top < siblingBox.bottom - 1 &&
        siblingBox.top < box.bottom - 1
      );
    });
  }
  function checkPart(part: Element): void {
    const box = part.getBoundingClientRect();
    let shown: Span = { left: box.left, right: box.right };
    for (
      let holder = part.parentElement;
      holder !== null;
      holder = holder.parentElement
    ) {
      if (isColumn(holder)) {
        const inside = contentSpan(holder);
        const beyondLeft = inside.left - shown.left;
        const beyondRight = shown.right - inside.right;
        const distance = Math.max(beyondLeft, beyondRight);
        if (distance > 1) {
          problems.push({
            rule: "parts",
            text: `The part ${nameOf(part)} crosses the ${beyondRight >= beyondLeft ? "right" : "left"} edge of the content box of its column ${nameOf(holder)} by ${tenthsOfPixels(distance)} pixels.`,
          });
          return;
        }
      }
      if (getComputedStyle(holder).overflowX !== "visible") {
        const clip = paddingSpan(holder);
        shown = {
          left: Math.max(shown.left, clip.left),
          right: Math.min(shown.right, clip.right),
        };
      }
      // A part inside an element outside the flow, such as a sheet, lies over the columns around that element instead of inside them.
      if (isOutsideFlow(holder)) {
        return;
      }
    }
  }
  function checkParts(): void {
    for (const part of document.querySelectorAll("table, [data-layout]")) {
      if (isShown(part)) {
        checkPart(part);
      }
    }
  }

  function isContainer(element: Element): boolean {
    return /^(inline-)?(grid|flex)$/.test(getComputedStyle(element).display);
  }
  function hasNoText(element: Element): boolean {
    return (
      element.tagName.toLowerCase() === "svg" ||
      element.textContent.trim() === ""
    );
  }
  // A flex container that holds one phrase, such as a change with its arrow, is one item, so the check does not look inside it. A grid always holds columns.
  function isPhrase(element: Element): boolean {
    if (getComputedStyle(element).display.includes("grid")) {
      return false;
    }
    const hasOwnWords = Array.from(element.childNodes).some(
      (node) =>
        node.nodeType === Node.TEXT_NODE &&
        (node.textContent ?? "").trim() !== "",
    );
    const children = Array.from(element.children);
    const holdsOnePhrase =
      !children.some(isContainer) &&
      children.filter((child) => !hasNoText(child)).length <= 1;
    return hasOwnWords || holdsOnePhrase;
  }
  // The items of a flex container that wraps flow like words, so they are not compared, but their own columns are.
  function wraps(element: Element): boolean {
    const style = getComputedStyle(element);
    return style.display.includes("flex") && style.flexWrap !== "nowrap";
  }
  // Below the fifth level of a row lie the parts of one item, such as the arrow and the number of a change, so the check compares no deeper, as the check of the prototype did.
  const rowLevels = 5;
  interface RowItem {
    element: Element;
    lefts: number[];
    rights: number[];
  }
  function collectItems(
    row: Element,
    path: string,
    items: Map<string, RowItem>,
  ): void {
    for (const [index, item] of shownChildren(row).entries()) {
      const itemPath = `${path}/${String(index)}${item.tagName}`;
      if (!wraps(row)) {
        const box = item.getBoundingClientRect();
        const found = items.get(itemPath) ?? {
          element: item,
          lefts: [],
          rights: [],
        };
        found.lefts.push(box.left);
        found.rights.push(box.right);
        items.set(itemPath, found);
      }
      const isColumns =
        isContainer(item) && !hasNoText(item) && !isPhrase(item);
      // A path holds one part for each level of the row.
      const level = itemPath.split("/").length - 1;
      if (level < rowLevels && isColumns) {
        collectItems(item, itemPath, items);
      }
    }
  }
  function moves({ element, lefts, rights }: RowItem): boolean {
    const leftMoves = spread(lefts) > 1;
    const rightMoves = spread(rights) > 1;
    return hasNoText(element)
      ? leftMoves || rightMoves
      : leftMoves && rightMoves;
  }
  function checkRows(): void {
    for (const list of marked("rows")) {
      const items = new Map<string, RowItem>();
      for (const row of shownChildren(list)) {
        collectItems(row, "", items);
      }
      const moved = Array.from(items.values()).find(
        (item) => item.lefts.length > 1 && moves(item),
      );
      if (moved !== undefined) {
        const distance = Math.max(spread(moved.lefts), spread(moved.rights));
        problems.push({
          rule: "rows",
          text: `The rows of ${nameOf(list)} do not share one column template, because the item ${nameOf(moved.element)} moves ${tenthsOfPixels(distance)} pixels from row to row.`,
        });
      }
    }
  }

  function headsOf(table: Element): Element[] {
    return Array.from(table.querySelectorAll("thead th"));
  }
  function headText(head: Element): string {
    return head.textContent.replaceAll(/\s+/g, " ").trim();
  }
  function checkTablePair(first: Element, second: Element): void {
    const overlay = "dialog, [popover]";
    if (first.closest(overlay) !== second.closest(overlay)) return;
    const firstHeads = headsOf(first);
    const secondHeads = headsOf(second);
    const names = firstHeads.map(headText).join(", ");
    if (
      firstHeads.length === 0 ||
      names !== secondHeads.map(headText).join(", ")
    ) {
      return;
    }
    const firstBox = first.getBoundingClientRect();
    const secondBox = second.getBoundingClientRect();
    const isStacked =
      firstBox.left < secondBox.right && secondBox.left < firstBox.right;
    const firstStart = isStacked ? 0 : firstBox.left;
    const secondStart = isStacked ? 0 : secondBox.left;
    for (const [column, head] of firstHeads.entries()) {
      const otherHead = secondHeads[column] ?? head;
      const distance = Math.abs(
        head.getBoundingClientRect().left -
          firstStart -
          (otherHead.getBoundingClientRect().left - secondStart),
      );
      if (distance > 1) {
        problems.push({
          rule: "tables",
          text: `Two tables with the columns ${names} start the column "${headText(head)}" ${tenthsOfPixels(distance)} pixels apart.`,
        });
        return;
      }
    }
  }
  function checkTables(): void {
    const tables = Array.from(document.querySelectorAll("table")).filter(
      isShown,
    );
    for (const [index, first] of tables.entries()) {
      for (const second of tables.slice(index + 1)) {
        checkTablePair(first, second);
      }
    }
  }

  function checkCells(): void {
    for (const cell of document.querySelectorAll("td, th")) {
      if (!isShown(cell)) continue;
      const cellEdge = paddingSpan(cell);
      // A child can clip its text and still draw beyond its cell if the child's own box is wider than the cell.
      const escaped = shownChildren(cell).some((child) => {
        const span = paddingSpan(child);
        return span.left < cellEdge.left - 1 || span.right > cellEdge.right + 1;
      });
      if (escaped || cell.scrollWidth > cell.clientWidth + 1) {
        problems.push({
          rule: "cells",
          text: `The cell ${nameOf(cell)} holds more than its column shows.`,
        });
      }
    }
  }

  function numberGroupOf(node: Text): Element | undefined {
    let parent = node.parentElement;
    if (parent?.closest("svg, script, style, select, textarea") !== null)
      return undefined;
    if (!parent.checkVisibility({ checkVisibilityCSS: true })) return undefined;
    const range = document.createRange();
    range.selectNodeContents(node);
    if (range.getBoundingClientRect().height === 0) return undefined;
    while (
      parent.parentElement !== null &&
      ["inline", "contents"].includes(getComputedStyle(parent).display)
    )
      parent = parent.parentElement;
    return parent;
  }

  function numberTextGroups(): Map<Element, Text[]> {
    const groups = new Map<Element, Text[]>();
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!(node instanceof Text)) continue;
      const parent = numberGroupOf(node);
      if (parent === undefined) continue;
      const nodes = groups.get(parent) ?? [];
      nodes.push(node);
      groups.set(parent, nodes);
    }
    return groups;
  }

  function characterBoxes(node: Text, start: number, end: number): DOMRect[] {
    const boxes: DOMRect[] = [];
    for (
      let index = Math.max(0, start);
      index < Math.min(node.length, end);
      index += 1
    ) {
      if (/\s/u.test(node.data[index] ?? "")) continue;
      const range = document.createRange();
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      boxes.push(range.getBoundingClientRect());
    }
    return boxes;
  }

  function numberBreaks(
    nodes: readonly Text[],
    start: number,
    end: number,
  ): boolean {
    const boxes: DOMRect[] = [];
    let offset = 0;
    for (const node of nodes) {
      boxes.push(...characterBoxes(node, start - offset, end - offset));
      offset += node.length;
    }
    return (
      Math.min(...boxes.map((box) => box.bottom)) <=
      Math.max(...boxes.map((box) => box.top))
    );
  }

  function checkNumbers(): void {
    for (const [element, nodes] of numberTextGroups()) {
      const text = nodes
        .map((node) =>
          node.parentElement?.closest("[data-text-value]") === null
            ? node.data
            : "\uFFFC".repeat(node.length),
        )
        .join("");
      for (const match of text.matchAll(new RegExp(numberSource, "gu"))) {
        if (numberBreaks(nodes, match.index, match.index + match[0].length))
          problems.push({
            rule: "numbers",
            text: `The number "${match[0]}" in ${nameOf(element)} breaks across lines.`,
          });
      }
    }
  }

  // IDX writes the code of every stock in four capital letters, and the code of the IHSG takes the same form.
  function checkCodes(): void {
    for (const [element, nodes] of numberTextGroups()) {
      const text = nodes.map((node) => node.data).join("");
      for (const match of text.matchAll(
        /(?<![\p{L}\p{N}_])\p{Lu}{4}(?![\p{L}\p{N}_])/gu,
      )) {
        if (numberBreaks(nodes, match.index, match.index + match[0].length))
          problems.push({
            rule: "codes",
            text: `The code "${match[0]}" in ${nameOf(element)} breaks inside.`,
          });
      }
    }
  }

  function blockOf(element: Element): Element | null {
    let block = element.parentElement;
    while (
      block !== null &&
      ["inline", "contents"].includes(getComputedStyle(block).display)
    )
      block = block.parentElement;
    return block;
  }

  // The box of the last letter of visible text before an element in its block, outside controls and popovers.
  function lastLetterBefore(element: Element): DOMRect | undefined {
    const block = blockOf(element);
    if (block === null) return undefined;
    let last: DOMRect | undefined;
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (
      let node = walker.nextNode();
      node !== null;
      node = walker.nextNode()
    ) {
      if (
        element.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING
      )
        break;
      const parent = node.parentElement;
      if (
        !(node instanceof Text) ||
        parent?.closest("button, [popover]") !== null ||
        !parent.checkVisibility()
      )
        continue;
      const end = node.data.trimEnd().length;
      if (end > 0) last = characterBoxes(node, end - 1, end)[0] ?? last;
    }
    return last;
  }

  // A "?" is a button, and a browser may break a line before a button even where a space cannot break, so the last word before it must share its line.
  function checkHelp(): void {
    for (const button of document.querySelectorAll("button")) {
      if (button.textContent.trim() !== "?" || !button.checkVisibility())
        continue;
      const last = lastLetterBefore(button);
      if (last === undefined) continue;
      const mark = button.getBoundingClientRect();
      const middle = (mark.top + mark.bottom) / 2;
      if (middle < last.top || middle > last.bottom)
        problems.push({
          rule: "help",
          text: `The "?" of ${button.getAttribute("aria-label") ?? nameOf(button)} stands on a line apart from the word before it.`,
        });
    }
  }

  checkContents();
  checkReading();
  checkColumns();
  checkParts();
  checkRows();
  checkTables();
  checkCells();
  checkNumbers();
  checkCodes();
  checkHelp();
  return problems;
}

export async function expectLayout(page: Page): Promise<void> {
  expect(await layoutProblems(page)).toEqual([]);
}
