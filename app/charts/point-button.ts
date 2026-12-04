/** The button of a point of a map that opens a popover, beside which the popover opens, whether the reader clicked near the point or pressed Enter on the map. */
export function pointButton(inside: Element, popover: string): Element {
  return (
    inside
      .closest("[data-risk-map]")
      ?.querySelector(`[popovertarget="${CSS.escape(popover)}"]`) ?? inside
  );
}
