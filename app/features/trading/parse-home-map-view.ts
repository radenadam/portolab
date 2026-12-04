import { fail, succeed } from "~/result";
import type { Result } from "~/result";
import { describeValue } from "~/value-shapes";

export type HomeMapView = "map" | "time";

/** A missing choice opens the map. */
export function parseHomeMapView(
  value: unknown,
  source: string,
): Result<HomeMapView, string> {
  if (value === null || value === "map") return succeed("map");
  if (value === "time") return succeed("time");
  return fail(
    `${source} must be "map" or "time", but it is ${describeValue(value)}.`,
  );
}

/** The view that the search of an address chooses. A link of the page writes only a view that exists, so an address that someone changed by hand opens the map. */
export function readHomeMapView(search: string): HomeMapView {
  const view = parseHomeMapView(
    new URLSearchParams(search).get("view"),
    "view",
  );
  return view.ok ? view.value : "map";
}
