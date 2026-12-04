import { estimatedLabelWidth } from "./estimated-label-width";
import { expect, test } from "vitest";
import { plotFraction } from "~/units/plot-fraction";
import { crowdedMapForTest } from "./crowded-map-for-test";
import { keptNameRoom, placeMapLabels } from "./map-labels";
import type { LabelledMark, LabelPlace, MapLabels } from "./map-labels";

// Every length is in sizes of the text of the labels. A text of the tests is 0.6 of that size wide for each character.
function widthOf(text: string): number {
  return text.length * 0.6;
}

function mark(
  key: string,
  at: { x: number; y: number },
  outerRadius = 0.5,
): LabelledMark {
  return {
    key,
    position: { x: plotFraction(at.x), y: plotFraction(at.y) },
    outerRadius,
  };
}

function names(...keys: string[]): { key: string; text: string }[] {
  return keys.map((key) => ({ key, text: key }));
}

function others(keys: string[]): MapLabels {
  return { kept: [], lines: [], others: names(...keys) };
}

function fixedLabel(places: readonly LabelPlace[]): MapLabels {
  return { kept: [], others: [], lines: [{ key: "zero", text: "W", places }] };
}

const size = { width: 20, height: 10 };

// A label stands 0.42 from the edge of its mark, and its baseline lies 0.375 below the middle of the mark, so the middle of its letters, which reach 1 above the baseline and 0.25 below it, meets the middle of the mark.
const beside = 0.5 + 0.42;
const middle = 0.375;

test("adds values only after every required name has a place and leaves crowded values out", () => {
  const marks = [
    mark("portfolio", { x: 0.25, y: 0.5 }),
    mark("BBCA", { x: 0.7, y: 0.5 }),
  ];
  const labels: MapLabels = {
    kept: [
      { key: "portfolio", text: "Portfolio", value: "+1.50%" },
      { key: "BBCA", text: "BBCA", value: "+2.00%" },
    ],
    lines: [],
    others: [],
  };
  const narrow = placeMapLabels(labels, {
    size: { width: 14, height: 10 },
    marks,
    widthOf,
  });
  expect([...narrow.points.keys()]).toEqual(["portfolio", "BBCA"]);
  expect(narrow.values.size).toBeLessThan(2);
  const wide = placeMapLabels(labels, {
    size: { width: 80, height: 30 },
    marks,
    widthOf,
  });
  expect([...wide.values]).toEqual(["portfolio", "BBCA"]);
});

test("places the name of a point to the right of its mark, where its letters face the middle of the mark", () => {
  const point = mark("BBCA", { x: 0.5, y: 0.5 });
  expect(
    placeMapLabels(others(["BBCA"]), { size, marks: [point], widthOf }),
  ).toEqual({
    points: new Map([
      ["BBCA", { at: point.position, dx: beside, dy: middle, anchor: "start" }],
    ]),
    lines: new Map(),
    wideLines: new Set(),
    values: new Set(),
  });
});

test("places the name of a point at the right edge of the plot to the left of its mark, so it stays inside the plot", () => {
  const point = mark("BBCA", { x: 0.98, y: 0.5 });
  expect(
    placeMapLabels(others(["BBCA"]), { size, marks: [point], widthOf }).points,
  ).toEqual(
    new Map([
      ["BBCA", { at: point.position, dx: -beside, dy: middle, anchor: "end" }],
    ]),
  );
});

test("adds the value of a name that ends before its mark at the start of the label, so the value never covers the mark", () => {
  const point = mark("BBCA", { x: 0.9, y: 0.5 });
  const placed = placeMapLabels(
    {
      kept: [],
      lines: [],
      others: [{ key: "BBCA", text: "BBCA", value: "-3.35%" }],
    },
    { size, marks: [point], widthOf },
  );
  expect(placed.values).toEqual(new Set(["BBCA"]));
  expect(placed.points).toEqual(
    new Map([
      ["BBCA", { at: point.position, dx: -beside, dy: middle, anchor: "end" }],
    ]),
  );
});

test("places a name where it lies nearer to its own point than to any other point, so it never reads as the name of another point", () => {
  // The points stand 2 apart, so a name to the right of the first would lie nearer to the second.
  const first = mark("BBCA", { x: 0.5, y: 0.5 });
  const second = mark("TLKM", { x: 0.6, y: 0.5 });
  const placed = placeMapLabels(others(["BBCA", "TLKM"]), {
    size,
    marks: [first, second],
    widthOf,
  }).points;
  expect(placed.get("BBCA")).toEqual({
    at: first.position,
    dx: -beside,
    dy: middle,
    anchor: "end",
  });
  expect(placed.get("TLKM")).toEqual({
    at: second.position,
    dx: beside,
    dy: middle,
    anchor: "start",
  });
});

test("keeps a gap between two names, so a name moves away from a name beside it that it would only touch", () => {
  // The points stand 1.25 apart, one above the other, so their names to the right would only touch instead of keeping a gap.
  const upper = mark("BBCA", { x: 0.2, y: 0.5 }, 0.3);
  const lower = mark("BBRI", { x: 0.2, y: 0.625 }, 0.3);
  const placed = placeMapLabels(others(["BBCA", "BBRI"]), {
    size,
    marks: [upper, lower],
    widthOf,
  }).points;
  const first = placed.get("BBCA");
  const second = placed.get("BBRI");
  if (first === undefined || second === undefined) {
    throw new Error("Both names have room beside their points.");
  }
  const firstBox = boxOf(first, widthOf("BBCA"), size);
  const secondBox = boxOf(second, widthOf("BBRI"), size);
  const across = Math.max(
    firstBox.left - secondBox.right,
    secondBox.left - firstBox.right,
  );
  const down = Math.max(
    firstBox.top - secondBox.bottom,
    secondBox.top - firstBox.bottom,
  );
  expect(across >= 0.67 || down >= 0.25).toBe(true);
});

/** Small marks around a center, with a gap for the point at the center. */
function gridAround(
  key: string,
  center: { x: number; y: number },
): LabelledMark[] {
  const marks: LabelledMark[] = [];
  for (let row = -7; row <= 7; row += 1) {
    for (let column = -6; column <= 6; column += 1) {
      if (row !== 0 || column !== 0) {
        marks.push(
          mark(
            `${key}${String(row)}${String(column)}`,
            {
              x: center.x + (column * 0.6) / size.width,
              y: center.y + (row * 0.6) / size.height,
            },
            0.2,
          ),
        );
      }
    }
  }
  return marks;
}

test("leaves out both priority and other names when every place covers a mark", () => {
  // A grid of small marks surrounds each of the two points closely on every side, so every place beside either point covers a mark.
  const marks: LabelledMark[] = [];
  for (const [key, center] of [
    ["portfolio", { x: 0.3, y: 0.5 }],
    ["BBCA", { x: 0.7, y: 0.5 }],
  ] as const) {
    marks.push(mark(key, center, 0.3), ...gridAround(key, center));
  }
  const placed = placeMapLabels(
    { kept: names("portfolio"), lines: [], others: names("BBCA") },
    { size, marks, widthOf },
  ).points;
  expect([...placed.keys()]).toEqual([]);
});

test("keeps a holding's name nearer its own point by using the gutter when its large mark has no clear place beside it inside the plot", () => {
  const held = mark("BBCA", { x: 0.06, y: 0.5 }, 1.04);
  const nearby = mark("BBRI", { x: 0.14, y: 0.5 });
  const marks = [held, nearby];
  const labels = { kept: names("BBCA"), lines: [], others: names("BBRI") };
  const placed = placeMapLabels(labels, { size, marks, widthOf }).points;
  const place = placed.get(held.key);
  if (place === undefined) {
    throw new Error("The holding keeps its name.");
  }
  const box = boxOf(place, widthOf(held.key), size);
  expect(box.left).toBeLessThan(0);
  expect(box.left).toBeGreaterThanOrEqual(-keptNameRoom);
  expect(
    distance(box, { x: held.position.x * size.width, y: size.height / 2 }),
  ).toBeLessThan(
    distance(box, { x: nearby.position.x * size.width, y: size.height / 2 }),
  );
});

test("places the label of a line at the first of its places that clears every mark and every label placed before it, and leaves it out where none does", () => {
  const places: LabelPlace[] = [0.1, 0.4, 0.65].map((across) => ({
    at: { x: plotFraction(across), y: plotFraction(0.5) },
    dx: 0,
    dy: 0,
    anchor: "start",
  }));
  const label = { key: "level", text: "IHSG 0,70%", places };
  // A mark covers the first place, and the name of the reader, which takes its place first, covers the second.
  const covering = mark("BBCA", { x: 0.15, y: 0.47 });
  const own = mark("portfolio", { x: 0.25, y: 0.5 });
  const placed = placeMapLabels(
    { kept: names("portfolio"), lines: [label], others: [] },
    { size, marks: [covering, own], widthOf },
  );
  expect(placed.points.get("portfolio")).toMatchObject({ anchor: "start" });
  expect(placed.lines).toEqual(new Map([["level", places[2]]]));
  expect(
    placeMapLabels(
      {
        kept: [],
        lines: [{ ...label, places: places.slice(0, 1) }],
        others: [],
      },
      { size, marks: [covering], widthOf },
    ).lines,
  ).toEqual(new Map());
});

test("takes the wide texts of fixed labels together where each fills at most 0.4 of the width of the plot, and a short text where its wide text has no clear place", () => {
  // The wide text is 20 characters, 12 sizes of text wide, so it fits a plot 30 wide and not a plot 29 wide.
  const corner = {
    key: "corner0",
    text: "Tenang",
    wideText: "Lebih tenang, untung",
    places: [
      {
        at: { x: plotFraction(1), y: plotFraction(0) },
        dx: -0.25,
        dy: 1.25,
        anchor: "end" as const,
      },
    ],
  };
  const labels = { kept: [], lines: [corner], others: [] };
  for (const [width, isWide] of [
    [30, true],
    [29, false],
  ] as const) {
    const placed = placeMapLabels(labels, {
      size: { width, height: 10 },
      marks: [],
      widthOf,
    });
    expect(placed.lines.has("corner0")).toBe(true);
    expect(placed.wideLines.has("corner0")).toBe(isWide);
  }
  // A second corner whose wide text of 24 characters needs a plot 36 wide keeps both corners short in a plot 30 wide.
  const other = {
    ...corner,
    key: "corner2",
    wideText: "Lebih bergejolak, untung",
    places: [
      {
        at: { x: plotFraction(1), y: plotFraction(1) },
        dx: -0.25,
        dy: -0.5,
        anchor: "end" as const,
      },
    ],
  };
  const together = placeMapLabels(
    { kept: [], lines: [corner, other], others: [] },
    { size: { width: 30, height: 10 }, marks: [], widthOf },
  );
  expect(together.lines.size).toBe(2);
  expect(together.wideLines.size).toBe(0);
  // A mark 8 sizes of text from the right edge covers the wide text of 12 and leaves room for the short text of 3.6, so the label takes its short text.
  const blocking = mark("BBCA", { x: (30 - 8) / 30, y: 0.12 });
  const crowded = placeMapLabels(labels, {
    size: { width: 30, height: 10 },
    marks: [blocking],
    widthOf,
  });
  expect(crowded.lines.has("corner0")).toBe(true);
  expect(crowded.wideLines.has("corner0")).toBe(false);
});

test("refuses a label of a point that the map has no mark of", () => {
  expect(() =>
    placeMapLabels(others(["BBCA"]), { size, marks: [], widthOf }),
  ).toThrow("The map has a label of BBCA but no mark of it.");
});

test("keeps a fixed label clear of the outline above and below a kept name", () => {
  const point = mark("portfolio", { x: 0.3, y: 0.4 });
  // These baselines leave the letter boxes apart but make their outlines overlap.
  const places: LabelPlace[] = [middle + 1.55, middle + 3].map((dy) => ({
    at: point.position,
    dx: beside,
    dy,
    anchor: "start",
  }));
  const labels = { ...fixedLabel(places), kept: names("portfolio") };
  const placed = placeMapLabels(labels, { size, marks: [point], widthOf });
  expect(placed.lines.get("zero")).toEqual(places[1]);
});

test("keeps a fixed label outside the selection ring before the reader selects its point", () => {
  const point = mark("BBCA", { x: 0.4, y: 0.45 });
  const places: LabelPlace[] = [0.3, 0.1].map((across) => ({
    at: { x: plotFraction(across), y: plotFraction(0.5) },
    dx: 0,
    dy: 0,
    anchor: "start",
  }));
  const labels = fixedLabel(places);
  expect(
    placeMapLabels(labels, { size, marks: [point], widthOf }).lines.get("zero"),
  ).toEqual(places[0]);
  expect(
    placeMapLabels(labels, {
      size,
      marks: [{ ...point, selectionRadius: 1.5 }],
      widthOf,
    }).lines.get("zero"),
  ).toEqual(places[1]);
});

test("keeps a server label clear of points that move through an offset from either edge as the plot grows", () => {
  for (const edge of ["left", "right"] as const) {
    const fromLeft = edge === "left";
    const point = mark("BBCA", { x: fromLeft ? 0.2 : 0.8, y: 0.5 });
    const places: LabelPlace[] = [
      {
        at: { x: plotFraction(fromLeft ? 0 : 1), y: plotFraction(0.5) },
        dx: fromLeft ? 5 : -5,
        dy: 0,
        anchor: fromLeft ? "start" : "end",
      },
      {
        at: { x: plotFraction(0.5), y: plotFraction(0.5) },
        dx: fromLeft ? 1 : -1,
        dy: 0,
        anchor: fromLeft ? "start" : "end",
      },
    ];
    const labels = fixedLabel(places);
    expect(
      placeMapLabels(labels, { size, marks: [point], widthOf }).lines.get(
        "zero",
      ),
    ).toEqual(places[0]);
    expect(
      placeMapLabels(labels, {
        size,
        marks: [point],
        widthOf,
        canGrow: true,
      }).lines.get("zero"),
    ).toEqual(places[1]);
  }
});

test("keeps fixed labels apart from names placed before and after them at every larger plot width", () => {
  const point = mark("BBCA", { x: 0.2, y: 0.2 });
  const places: LabelPlace[] = [0, 0.8].map((across) => ({
    at: { x: plotFraction(across), y: plotFraction(0.3) },
    dx: across === 0 ? 7 : 0,
    dy: 0.6,
    anchor: "start",
  }));
  for (const isKept of [true, false]) {
    const pointNames = names("BBCA").map((label) => ({
      ...label,
      value: "+12%",
    }));
    const labels: MapLabels = {
      ...fixedLabel(places),
      kept: isKept ? pointNames : [],
      others: isKept ? [] : pointNames,
    };
    const placed = placeMapLabels(labels, {
      size,
      marks: [point],
      widthOf,
      canGrow: true,
    });
    const fixed = placed.lines.get("zero");
    const name = placed.points.get("BBCA");
    expect(placed.values.has("BBCA")).toBe(true);
    expect(fixed).toBeDefined();
    expect(name).toBeDefined();
    if (fixed === undefined || name === undefined)
      throw new Error("Both labels have a clear place.");
    for (const width of [20, 30, 40, 100]) {
      const grown = { ...size, width };
      expect(
        overlaps(
          boxOf(fixed, widthOf("W"), grown),
          boxOf(name, widthOf("BBCA +12%"), grown),
        ),
      ).toBe(false);
    }
  }
});

test("leaves room for the widest glyphs instead of their average width before the browser measures labels", () => {
  expect(estimatedLabelWidth("BBCA")).toBeCloseTo(2.79, 12);
  expect(estimatedLabelWidth("MWmw")).toBeCloseTo(3.75, 12);
  expect(estimatedLabelWidth("Portofolio Anda")).toBeCloseTo(7.51, 12);
  expect(estimatedLabelWidth("IHSG 0,05%")).toBeCloseTo(5.78, 12);
  expect(estimatedLabelWidth("中😀")).toBe(4);
});

// The letters of a label reach 1 above its baseline and 0.25 below it, and its box keeps 0.25 for the outline at every edge.
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function boxOf(
  place: LabelPlace,
  width: number,
  plot: { width: number; height: number },
): Box {
  const shares = { start: 0, middle: 0.5, end: 1 };
  const left =
    place.at.x * plot.width + place.dx - shares[place.anchor] * width - 0.25;
  const baseline = place.at.y * plot.height + place.dy;
  return {
    left,
    right: left + width + 0.5,
    top: baseline - 1.25,
    bottom: baseline + 0.5,
  };
}

// Two boxes lie apart when one ends before the other starts across or down.
function overlaps(first: Box, second: Box): boolean {
  const apartAcross = first.right <= second.left || second.right <= first.left;
  const apartDown = first.bottom <= second.top || second.bottom <= first.top;
  return !apartAcross && !apartDown;
}

// The point of a box nearest to a point is the point itself held inside the box.
function distance(box: Box, point: { x: number; y: number }): number {
  const nearest = {
    x: Math.min(Math.max(point.x, box.left), box.right),
    y: Math.min(Math.max(point.y, box.top), box.bottom),
  };
  return Math.hypot(point.x - nearest.x, point.y - nearest.y);
}

function crowdedMarks(): LabelledMark[] {
  const { portfolio, holdings, others } = crowdedMapForTest();
  return [portfolio, ...holdings, ...others];
}

for (const plot of [
  { name: "a phone", width: 22, height: 17 },
  { name: "a desktop", width: 75, height: 28 },
]) {
  test(`places the names of a crowded map on ${plot.name} apart from each other, inside the plot, clear of every other mark, and nearer to their own points, including the name of the reader when it has room`, () => {
    const marks = crowdedMarks();
    const [own, ...stocks] = marks;
    if (own === undefined) {
      throw new Error("A crowded map has the point of the reader.");
    }
    const placed = placeMapLabels(
      {
        kept: [{ key: own.key, text: "Portofolio Anda" }],
        lines: [],
        others: stocks.map(({ key }) => ({ key, text: key })),
      },
      { size: plot, marks, widthOf: estimatedLabelWidth },
    ).points;
    const boxes: { key: string; box: Box }[] = [];
    for (const [key, place] of placed) {
      const text = key === own.key ? "Portofolio Anda" : key;
      boxes.push({ key, box: boxOf(place, estimatedLabelWidth(text), plot) });
    }
    for (const [index, { key, box }] of boxes.entries()) {
      // The name of the reader may use the gutter that the axis leaves beside the plot, to stay clear of the marks around its point.
      expect(box.left).toBeGreaterThanOrEqual(
        key === own.key ? -keptNameRoom : 0,
      );
      expect(box.right).toBeLessThanOrEqual(plot.width);
      expect(box.top).toBeGreaterThanOrEqual(0);
      for (const other of boxes.slice(index + 1)) {
        expect(overlaps(box, other.box), `${key} and ${other.key}`).toBe(false);
      }
      if (key === own.key) {
        continue;
      }
      const center = (point: LabelledMark): { x: number; y: number } => ({
        x: point.position.x * plot.width,
        y: point.position.y * plot.height,
      });
      const ownMark = marks.find((candidate) => candidate.key === key);
      if (ownMark === undefined) {
        throw new Error(`The crowded map has no mark of ${key}.`);
      }
      for (const other of marks) {
        if (other.key === key) {
          continue;
        }
        const reach = other.outerRadius;
        const otherCenter = center(other);
        expect(
          overlaps(box, {
            left: otherCenter.x - reach,
            right: otherCenter.x + reach,
            top: otherCenter.y - reach,
            bottom: otherCenter.y + reach,
          }),
          `${key} covers ${other.key}`,
        ).toBe(false);
        expect(distance(box, center(ownMark))).toBeLessThan(
          distance(box, otherCenter),
        );
      }
    }
  });
}

test("places more names of a crowded map on a desktop than on a phone, where the marks lie farther apart", () => {
  const marks = crowdedMarks();
  const labels: MapLabels = {
    kept: [],
    lines: [],
    others: marks.map(({ key }) => ({ key, text: key })),
  };
  const phone = placeMapLabels(labels, {
    size: { width: 22, height: 17 },
    marks,
    widthOf: estimatedLabelWidth,
  });
  const desktop = placeMapLabels(labels, {
    size: { width: 75, height: 28 },
    marks,
    widthOf: estimatedLabelWidth,
  });
  // The map is crowded enough on a phone that some names find no place.
  expect(phone.points.size).toBeLessThan(marks.length);
  expect(desktop.points.size).toBeGreaterThan(phone.points.size);
});

// A line across the plot at the height of the middle of a mark crosses every place of a name that meets the middle of the mark.
function lineAcross(height: number): {
  start: {
    x: ReturnType<typeof plotFraction>;
    y: ReturnType<typeof plotFraction>;
  };
  end: {
    x: ReturnType<typeof plotFraction>;
    y: ReturnType<typeof plotFraction>;
  };
} {
  return {
    start: { x: plotFraction(0), y: plotFraction(height) },
    end: { x: plotFraction(1), y: plotFraction(height) },
  };
}

test("places the name of a point clear of a line through its mark", () => {
  const marks = [mark("BBCA", { x: 0.5, y: 0.5 })];
  const free = placeMapLabels(others(["BBCA"]), { size, marks, widthOf });
  expect(free.points.get("BBCA")).toEqual({
    at: marks[0]?.position,
    dx: beside,
    dy: middle,
    anchor: "start",
  });
  const placed = placeMapLabels(others(["BBCA"]), {
    size,
    marks,
    lines: [lineAcross(0.5)],
    widthOf,
  });
  const place = placed.points.get("BBCA");
  expect(place).toBeDefined();
  // The letters reach 1 above the baseline and 0.25 below it, so a baseline 0.25 or more above the line or 1 or more below it keeps them off the line.
  const baseline = place?.dy ?? 0;
  expect(baseline <= -0.25 || baseline >= 1).toBe(true);
});

test("moves a server label when a larger plot could carry the line through it", () => {
  const at = { x: plotFraction(0.5), y: plotFraction(0.45) };
  const lower = { at, dx: 0, dy: 3, anchor: "middle" } as const;
  const upper = { ...lower, dy: -2 };
  const line = {
    start: { x: plotFraction(0), y: plotFraction(0.54) },
    end: { x: plotFraction(1), y: plotFraction(0.54) },
  };
  const labels = fixedLabel([lower, upper]);
  const plot = {
    size: { width: 20, height: 16 },
    marks: [],
    lines: [line],
    widthOf,
  };
  expect(placeMapLabels(labels, plot).lines.get("zero")).toEqual(lower);
  expect(
    placeMapLabels(labels, { ...plot, canGrow: true }).lines.get("zero"),
  ).toEqual(upper);
});

test("leaves out a fixed label whose every place crosses a line, and keeps one that touches the line beside it", () => {
  const places: LabelPlace[] = [
    {
      at: { x: plotFraction(0.2), y: plotFraction(0.5) },
      dx: 0,
      dy: 0.375,
      anchor: "start",
    },
  ];
  expect(
    placeMapLabels(fixedLabel(places), {
      size,
      marks: [],
      lines: [lineAcross(0.5)],
      widthOf,
    }).lines.has("zero"),
  ).toBe(false);
  // Above the line, the baseline stands 0.25 above it, so the letters end where the line starts.
  const above = places.map((place) => ({ ...place, dy: -0.25 }));
  expect(
    placeMapLabels(fixedLabel(above), {
      size,
      marks: [],
      lines: [lineAcross(0.5)],
      widthOf,
    }).lines.has("zero"),
  ).toBe(true);
});

test("keeps the name of the portfolio off its own mark when its other places cover only another mark", () => {
  // The mark of the portfolio is large, and small marks lie on every side of it, so each place beside it covers one of them.
  const portfolio = mark("portfolio", { x: 0.5, y: 0.5 }, 1);
  const neighbors = [
    [0.62, 0.5],
    [0.38, 0.5],
    [0.5, 0.25],
    [0.5, 0.75],
    [0.6, 0.3],
    [0.6, 0.7],
    [0.4, 0.3],
    [0.4, 0.7],
  ].map(([across, down], index) =>
    mark(`classmate-${String(index)}`, { x: across ?? 0, y: down ?? 0 }, 0.3),
  );
  const placed = placeMapLabels(
    { kept: [{ key: "portfolio", text: "Portfolio" }], lines: [], others: [] },
    { size, marks: [portfolio, ...neighbors], widthOf },
  );
  const place = placed.points.get("portfolio");
  expect(place).toBeDefined();
  const width = widthOf("Portfolio");
  const center = { x: 0.5 * size.width, y: 0.5 * size.height };
  const anchor = (place?.at.x ?? 0) * size.width + (place?.dx ?? 0);
  const shares = { start: 0, middle: 0.5, end: 1 } as const;
  const left = anchor - shares[place?.anchor ?? "start"] * width;
  const baseline = (place?.at.y ?? 0) * size.height + (place?.dy ?? 0);
  const box = {
    left,
    right: left + width,
    top: baseline - 1,
    bottom: baseline + 0.25,
  };
  const nearestX = Math.max(box.left, Math.min(center.x, box.right));
  const nearestY = Math.max(box.top, Math.min(center.y, box.bottom));
  expect(
    Math.hypot(center.x - nearestX, center.y - nearestY),
  ).toBeGreaterThanOrEqual(1);
});
