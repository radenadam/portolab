import type { ReactNode } from "react";
import { NavLink } from "react-router";
import styles from "./segmented-choice.module.css";

/**
 * A tab of a segmented choice that opens another page of the same section, such as the analysis of a portfolio beside its summary. It loads the code of its page as soon as the reader points at it, focuses it, or touches it, so that the click waits only for the data. The current page stays until the new one is ready, and the tab shows the faint pill of a choice under the pointer while its page loads, so a tap on a phone answers at once. The page keeps its scroll position, because the tabs stay where they are.
 *
 * Every answer for a person who is signed in tells the browser to store nothing, so the browser cannot keep data that it fetched before the click, and server/app.ts answers the prefetch of the data without running loaders.
 */
export function TabLink({
  to,
  end = false,
  children,
}: {
  to: string;
  /** Whether only the address itself, and no address below it, makes the tab current, as a summary needs whose sections lie below its address. */
  end?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <NavLink
      to={to}
      end={end}
      prefetch="intent"
      preventScrollReset
      className={({ isPending }) => (isPending ? styles["pending"] : undefined)}
    >
      {children}
    </NavLink>
  );
}
