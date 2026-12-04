import { expect, test } from "vitest";
import { readHomeMapView } from "./read-home-map-view";

test("reads the view of an address and opens the map for a view that does not exist", () => {
  expect(readHomeMapView("?view=time&welcome=cash")).toBe("time");
  for (const search of ["", "?view=map", "?view=unknown"])
    expect(readHomeMapView(search)).toBe("map");
});
