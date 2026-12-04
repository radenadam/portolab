import { useEffect, useInsertionEffect, useRef } from "react";
import type { ReactNode } from "react";
import { useLocation, useNavigation } from "react-router";

/**
 * The box of the page in the frame, which keeps the height of the page before a change of the address until the new page has drawn its first frames. A part that measures itself before it draws its full height, such as a chart, makes the first layout of a new page shorter for a moment, and the browser then moves the scroll position up to fit it. A tab and a switch of a view keep the scroll position, so the page must not shrink in that moment. A new page that is shorter for good still takes its own height after those frames.
 */
export function HeldPage({
  className,
  children,
}: {
  className: string | undefined;
  children: ReactNode;
}): ReactNode {
  const location = useLocation();
  const navigationState = useNavigation().state;
  const pageRef = useRef<HTMLDivElement>(null);
  const heightRef = useRef<number | undefined>(undefined);
  const drawnKeyRef = useRef(location.key);
  useEffect(() => {
    const page = pageRef.current;
    if (page === null) return undefined;
    const observer = new ResizeObserver(() => {
      heightRef.current = page.offsetHeight;
    });
    observer.observe(page);
    return () => {
      observer.disconnect();
    };
  }, []);
  // While the next page loads, the box keeps the height that it has, because React may lay out the page between removing the page before and adding the next one, such as when a part of the page before measures itself as it goes.
  useEffect(() => {
    const page = pageRef.current;
    if (page === null) return;
    if (navigationState !== "idle")
      page.style.minBlockSize = `${String(page.offsetHeight)}px`;
    else if (drawnKeyRef.current === location.key)
      page.style.removeProperty("min-block-size");
  }, [navigationState, location.key]);
  // React runs this before any part of the new page measures itself in a layout effect, so the box is as high as the page before when the browser first lays the new page out.
  useInsertionEffect(() => {
    const page = pageRef.current;
    if (
      page === null ||
      drawnKeyRef.current === location.key ||
      heightRef.current === undefined
    )
      return;
    page.style.minBlockSize = `${String(heightRef.current)}px`;
  }, [location.key]);
  useEffect(() => {
    if (drawnKeyRef.current === location.key) return undefined;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        drawnKeyRef.current = location.key;
        pageRef.current?.style.removeProperty("min-block-size");
      });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [location.key]);
  return (
    <div ref={pageRef} className={className} data-layout="content">
      {children}
    </div>
  );
}
