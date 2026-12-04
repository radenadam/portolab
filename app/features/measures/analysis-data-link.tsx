import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { m } from "~/paraglide/messages.js";
import { pathWithQuery } from "~/path-with-query";
import { analysisDataId, analysisDataReturn } from "./analysis-data-return";
import styles from "./analysis.module.css";

export function AnalysisDataLink(): ReactNode {
  const { search } = useLocation();
  // The server opens the details when a reader follows the native link.
  const href = pathWithQuery(`${search || "?"}#${analysisDataId}`, {
    [analysisDataReturn.parameter]: analysisDataReturn.value,
  });
  return (
    <a
      href={href}
      className={styles["link"]}
      onClick={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
          return;
        const section = document
          .getElementById(analysisDataId)
          ?.closest("details");
        if (section === null || section === undefined) return;
        event.preventDefault();
        section.open = true;
        section.querySelector("summary")?.focus();
      }}
    >
      {m.measures_analysis_data_label()}
    </a>
  );
}
