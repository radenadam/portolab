import type { ComponentProps, ReactNode } from "react";
import { Link, useLinkClickHandler } from "react-router";

/**
 * A link that changes how a part of a screen shows data that the page already holds, such as the axis of a map, the range of a chart, or the filter of a list. Before JavaScript loads, it loads the page again, and its fragment brings the reader back to the part that changed. Once the app runs, it replaces the address without the fragment and loads no data, so the part changes at once, the page keeps its scroll position, and a reload or a shared address shows the same view.
 *
 * So the part takes its choice from the address, never from the data of a loader, which this link leaves as it was.
 */
export function ViewLink({
  to,
  ...props
}: { to: string } & Pick<
  ComponentProps<typeof Link>,
  "children" | "className" | "aria-current" | "aria-label"
>): ReactNode {
  const click = useLinkClickHandler(to.replace(/#.*$/, ""), {
    preventScrollReset: true,
    replace: true,
    defaultShouldRevalidate: false,
  });
  return <Link {...props} to={to} onClick={click} preventScrollReset />;
}
