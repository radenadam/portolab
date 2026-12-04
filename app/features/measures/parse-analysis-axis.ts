import { parseFilledText } from "~/form-text";
import { characterCount } from "~/character-count";
import { formatList, formatNumber } from "~/formatting";
import { m } from "~/paraglide/messages.js";
import { fail, succeed } from "~/result";
import type { Result } from "~/result";
import { analysisAxes, defaultAnalysisAxis } from "./analysis-axes";
import type { AnalysisAxis } from "./analysis-axes";

const maximumAxisLength = Math.max(...analysisAxes.map(characterCount));

export function parseAnalysisAxis(
  value: unknown,
  source: string,
): Result<AnalysisAxis, string> {
  if (value === null) return succeed(defaultAnalysisAxis);
  const text = parseFilledText(value, source);
  if (!text.ok) return text;
  const entered = text.value.trim();
  const axis = analysisAxes.find((candidate) => candidate === entered);
  if (axis !== undefined) return succeed(axis);
  const inputs = {
    field: source,
    choices: formatList(
      analysisAxes.map((choice) => `"${choice}"`),
      "disjunction",
    ),
  };
  const length = characterCount(entered);
  return fail(
    length > maximumAxisLength
      ? m.measures_analysis_long_axis_error({
          ...inputs,
          length: formatNumber(length),
        })
      : m.measures_analysis_axis_error({ ...inputs, value: entered }),
  );
}

/** The axis that the search of an address chooses. A page whose address names an axis that does not exist shows the form of the axis instead of the analysis, so the analysis meets only an axis that exists or none. */
export function readAnalysisAxisChoice(search: string): AnalysisAxis {
  const axis = parseAnalysisAxis(
    new URLSearchParams(search).get("axis"),
    m.measures_analysis_axis_label(),
  );
  return axis.ok ? axis.value : defaultAnalysisAxis;
}
