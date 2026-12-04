import { useEffect, useRef } from "react";
import type { ComponentProps, ReactNode } from "react";
import { useLocation } from "react-router";
import styles from "./popover.module.css";

/** Where a popover opens beside the button that opens it: under it or above it, from its start toward the end of the line, or from its end toward the start. */
export type PopoverPlacement = "belowStart" | "belowEnd" | "aboveStart";

/** What a popover holds, which sets its width and the space inside its edge: a menu of items that fill its width, or a card of text, which a table widens. */
export type PopoverKind = "menu" | "card";

// A button and its popover find each other by a name of CSS that the id of the popover gives, so a page can hold several popovers.
function anchorName(popoverId: string): string {
  return `--${popoverId}`;
}

/**
 * A part that opens in place over the screen, such as a menu or a card, which the browser opens from a PopoverButton before JavaScript loads. A tap outside it or Escape closes it, and so does a new page, because the frame stays on the screen while the page changes.
 *
 * A browser that cannot place it beside its button shows it in the middle of the screen.
 */
export function Popover({
  id,
  label,
  kind,
  placement,
  children,
  className,
  tabStop,
}: {
  id: string;
  /** The name of the popover, which a screen reader reads when it opens. */
  label: string;
  kind: PopoverKind;
  placement: PopoverPlacement;
  children: ReactNode;
  className?: string | undefined;
  /** Whether the popover itself is a stop of the Tab key, which a popover that holds no control needs, so that a keyboard can scroll it. */
  tabStop?: boolean;
}): ReactNode {
  const popoverRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const previousLocationRef = useRef(location);
  useEffect(() => {
    if (
      previousLocationRef.current !== location &&
      popoverRef.current?.matches(":popover-open") === true
    ) {
      popoverRef.current.hidePopover();
    }
    previousLocationRef.current = location;
  }, [location]);
  return (
    <div
      ref={popoverRef}
      id={id}
      popover="auto"
      role="dialog"
      aria-label={label}
      tabIndex={tabStop === true ? 0 : undefined}
      className={[styles["popover"], styles[kind], styles[placement], className]
        .filter(Boolean)
        .join(" ")}
      style={{ positionAnchor: anchorName(id) }}
    >
      {children}
    </div>
  );
}

/** Opens a popover beside one of the buttons that open it. Several buttons on one screen may open the same popover, such as a point of a map and a row of a list, and the browser anchors the popover to the last of them in the page, so the button that opens it takes the anchor from the others first. */
export function openPopoverBeside(popover: string, button: Element): void {
  anchorPopoverTo(popover, button);
  document.getElementById(popover)?.showPopover();
}

function anchorPopoverTo(popover: string, button: Element): void {
  for (const opener of document.querySelectorAll<HTMLElement>(
    `[popovertarget="${CSS.escape(popover)}"]`,
  ))
    opener.style.setProperty(
      "anchor-name",
      opener === button ? anchorName(popover) : "none",
    );
}

/** The button that opens and closes a popover, beside which the popover opens. Several buttons may open one popover, such as one on a phone and one on a desktop, or a point of a map and a row of a list, and the popover opens beside the button that opened it. */
export function PopoverButton({
  popover,
  label,
  children,
  ...buttonProps
}: {
  /** The id of the popover. */
  popover: string;
  /** The name of the button when its content does not say what it opens, such as initials. */
  label?: string | undefined;
  children: ReactNode;
} & Omit<
  ComponentProps<"button">,
  | "popover"
  | "type"
  | "popoverTarget"
  | "popoverTargetAction"
  | "style"
  | "aria-label"
>): ReactNode {
  return (
    <button
      {...buttonProps}
      type="button"
      popoverTarget={popover}
      aria-label={label}
      style={{ anchorName: anchorName(popover) }}
      onClick={(event) => {
        anchorPopoverTo(popover, event.currentTarget);
        buttonProps.onClick?.(event);
      }}
    >
      {children}
    </button>
  );
}
