# 0069. The review of 19 November 2026 has measured allowances

- Status: Accepted
- Date: 2026-11-19

## Context

[Decision 0068](0068-the-review-of-19-november-2026-changes-parts-of-the-screens.md) changes how screens handle controls, chart labels, popovers, and data tables. [Decision 0070](0070-a-formula-is-mathml-that-the-browser-typesets.md) uses MathML for formulas, and [decision 0071](0071-styles-take-their-order-from-cascade-layers.md) gives the shared styles and screen styles a defined order. These changes affect shared code and the dependency sets of the class routes. The stock page loses its example purchase and live comparison, so its JavaScript set shrinks even as its stylesheet set grows.

## Decision

The ceilings below replace the shared and route ceilings of [decision 0065](0065-the-welcome-has-measured-shared-and-route-allowances.md) and [decision 0067](0067-shared-parts-have-measured-allowances.md) for the dependency sets they name. They add allowances for routes that now exceed the defaults of [decision 0038](0038-client-javascript-is-budgeted-by-route.md) and [decision 0042](0042-client-css-is-budgeted-by-route.md). The complete dependency walk and the other ceilings keep their rules. The ceilings use tenths of a kB and leave at least 0.1 kB of JavaScript or 0.05 kB of CSS for build variation.

| Dependency set              | JavaScript ceiling, kB gzip | CSS ceiling, kB gzip |
| --------------------------- | --------------------------: | -------------------: |
| Shared code                 |                       144.5 |                      |
| Learning overlay            |                       205.7 |                 21.5 |
| Class home                  |                       250.4 |                 31.9 |
| Course calendar             |                       207.1 |                 21.5 |
| Learning sessions           |                       206.9 |                 21.5 |
| Price guide                 |                       205.9 |                 21.5 |
| Lesson                      |                       205.9 |                 21.5 |
| Glossary                    |                       205.9 |                 21.5 |
| Market                      |                       231.8 |                 27.9 |
| Watchlist action            |                         206 |                 21.5 |
| Activity                    |                         220 |                 23.8 |
| Demonstration frame         |                       206.9 |                 22.8 |
| Demonstration summary       |                       235.8 |                 28.7 |
| Demonstration Activity      |                       221.1 |                 25.2 |
| Demonstration analysis      |                         243 |                 28.1 |
| Student analysis            |                       241.8 |                 26.8 |
| Stock                       |                       230.7 |                 26.6 |
| Ticket                      |                         247 |                 30.7 |
| Class ranking               |                       214.3 |                 23.7 |
| Workbook download           |                       205.9 |                 21.5 |
| Lecturer's student summary  |                       236.8 |                 29.2 |
| Lecturer's student analysis |                       243.7 |                 28.6 |
| Lecturer's student journal  |                       221.7 |                 25.6 |
| Student password reset      |                       206.5 |                 21.5 |

## Measurements

The comparison builds main at `91c0bb5` and the merged design pass on the same machine with the same locked dependencies. Both use the gzip measurements and complete dependency walk of decisions 0038 and 0042. kB means 1,000 bytes. Both languages count.

| Dependency set              | Main JavaScript | Design JavaScript | Main CSS | Design CSS |
| --------------------------- | --------------: | ----------------: | -------: | ---------: |
| Shared code                 |          143.57 |            144.35 |     8.26 |       9.81 |
| Learning overlay            |          198.23 |            205.56 |    18.00 |      21.36 |
| Class home                  |          241.55 |            250.29 |    27.74 |      31.82 |
| Course calendar             |          199.81 |            206.91 |    18.00 |      21.36 |
| Learning sessions           |          199.31 |            206.77 |    18.00 |      21.36 |
| Price guide                 |          198.46 |            205.79 |    18.00 |      21.36 |
| Lesson                      |          198.45 |            205.78 |    18.00 |      21.36 |
| Glossary                    |          198.46 |            205.79 |    18.00 |      21.36 |
| Market                      |          221.98 |            231.63 |    23.44 |      27.77 |
| Watchlist action            |          198.51 |            205.83 |    18.00 |      21.36 |
| Activity                    |          212.11 |            219.82 |    20.55 |      23.72 |
| Demonstration frame         |          199.11 |            206.74 |    18.63 |      22.71 |
| Demonstration summary       |          226.13 |            235.60 |    23.85 |      28.63 |
| Demonstration Activity      |          212.98 |            220.98 |    21.19 |      25.08 |
| Demonstration analysis      |          231.22 |            242.63 |    23.06 |      28.02 |
| Student analysis            |          230.35 |            241.46 |    22.42 |      26.66 |
| Stock                       |          231.90 |            230.56 |    23.75 |      26.47 |
| Ticket                      |          239.68 |            246.87 |    26.53 |      30.54 |
| Class ranking               |          207.41 |            214.16 |    20.57 |      23.63 |
| Workbook download           |          198.39 |            205.72 |    18.00 |      21.36 |
| Lecturer's student summary  |          227.03 |            236.61 |    24.20 |      29.09 |
| Lecturer's student analysis |          231.80 |            243.31 |    23.41 |      28.48 |
| Lecturer's student journal  |          213.36 |            221.52 |    21.54 |      25.53 |
| Student password reset      |          199.05 |            206.37 |    18.00 |      21.36 |
| All client assets           |          329.22 |            335.94 |    46.73 |      52.20 |

The review fixes give the Data and method link an address that opens its section before JavaScript loads, and keep that interaction within the screen once the client runs. With those fixes, the gzip check measured 242.82 kB for demonstration analysis, 241.66 kB for student analysis, and 243.50 kB for the lecturer's student analysis. The three JavaScript ceilings include the same margin for variation.

## Alternatives

- **Keep the earlier ceilings.** The sets in the table exceed their earlier JavaScript or CSS ceilings, apart from stock JavaScript, whose earlier ceiling now leaves more space than the measured set needs.
- **Raise the default ceilings for all routes.** Only the measured dependency sets need an allowance. Other routes can keep their existing budgets.

## Consequences

The size check still measures the whole set for each route, including the dependencies that it loads only when the reader opens a lesson. The smaller stock JavaScript ceiling reflects moving the live comparison into the ticket.
