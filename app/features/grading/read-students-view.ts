import { m } from "~/paraglide/messages.js";
import { fail, failureOf, succeed } from "~/result";
import type { Result } from "~/result";
import { orderStudents } from "./order-students";
import { parseStudentOptions } from "./parse-student-options";
import { parseStudentSearch } from "./parse-student-search";
import type { ClassPortfolios } from "./read-class-portfolios.server";
import { filterStudents } from "./student-filters";
import type { ComparedStudent } from "./student-filters";
import type { StudentOptions } from "./students-address";

/**
 * The list of Mahasiswa as the search of its address chooses it: the measure that orders the students, the filter and the search that choose the rows, and the row of the student whom the lecturer came back from. The page reads it from the address, so a switch of the measure or the filter changes the list at once without loading the class again.
 *
 * It fails for a choice that does not exist and for a student who is not in the class, which the page answers as an address that does not exist.
 */
export function readStudentsView(
  portfolios: ClassPortfolios,
  search: URLSearchParams,
): Result<
  {
    options: StudentOptions;
    queryFailure: string | undefined;
    all: ComparedStudent[];
    shown: ComparedStudent[];
    selected: ComparedStudent | undefined;
  },
  string
> {
  const options = parseStudentOptions(search, "students");
  if (!options.ok) return options;
  const queryText = search.get("q") ?? "";
  const query = parseStudentSearch(queryText, m.grading_search_label());
  const viewOptions = { ...options.value, query: queryText };
  const all = orderStudents(portfolios, options.value.measure);
  // The row of the student whom the lecturer came back from stays marked, so the lecturer keeps their place in the list.
  const selected =
    options.value.studentId === undefined
      ? undefined
      : all.find((student) => student.studentId === options.value.studentId);
  if (options.value.studentId !== undefined && selected === undefined)
    return fail(
      `students.student must be a student of the class, but it is ${String(options.value.studentId)}.`,
    );
  return succeed({
    options: viewOptions,
    queryFailure: failureOf(query),
    all,
    shown: query.ok ? filterStudents(all, viewOptions) : [],
    selected,
  });
}
