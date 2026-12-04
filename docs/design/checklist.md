# Design checklist

Every screen passes every class below in both roles, both languages, both themes, and at 360, 412, 768, 1184, 1440, and 1920 pixels, with every control hovered, focused, pressed, and opened. A class marked "program" has a check that runs on every screen. A class marked "person" is judged in the walk. A new flaw that fits no class becomes a new class here, and every screen is checked for it.

## Controls

| Class            | Rule                                                                                                                                                                                         | Check                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Hand             | Everything clickable turns the pointer into a hand. Nothing that only informs does.                                                                                                          | program: cursors in `e2e/expect-accessible-screen.ts`                                                 |
| Hover by kind    | A button darkens, a row or a navigation item takes a light ground, a card that is a link rises, and only a link in text or a quiet secondary step underlines.                                | person, program for the cursor                                                                        |
| Pressed          | A press shows no box, and a control that waits shows its waiting look only after its own form was sent.                                                                                      | program for the browser tap highlight in `e2e/expect-accessible-screen.ts`, person for waiting        |
| Focus            | A focus ring follows the shape of its control, surrounds a whole field with an icon, and never appears on a page or a sheet that opened by itself.                                           | program: focus shapes and opening focus in `e2e/expect-accessible-screen.ts` and `e2e/layout.test.ts` |
| One offer        | One screen never offers the same thing twice.                                                                                                                                                | person                                                                                                |
| Available action | When no input can make an action succeed in the current state, its control is disabled or absent. The screen explains what can make it available and omits the result of the blocked action. | program for order tickets, person elsewhere                                                           |
| Primary action   | The main action sits where the eye goes first, such as Beli and Jual beside a price.                                                                                                         | person                                                                                                |

## Motion

| Class      | Rule                                                                                                                 | Check                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Hydration  | A page keeps the text of its document when its scripts start, including when another tab changes the saved language. | program: `e2e/home.test.ts`                                                                   |
| In place   | A switch of view or range changes its part in place, at once where the data is there, and keeps the scroll.          | program: `e2e/view-switches.test.ts`                                                          |
| No jump    | Nothing moves between pages or while a page loads, such as the top bar or the size of a popover.                     | program: the rule `gutter` of `e2e/expect-layout.ts`, and `e2e/popovers.test.ts` for popovers |
| No flicker | No control restyles itself when the reader did not touch it, such as stars during a page change.                     | person                                                                                        |

## Popovers, sheets, and scroll

| Class       | Rule                                                                                                                                                                                                                                                       | Check                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Popover     | A popover opens beside its control at its final size, with the padding and the maximum width of the shared part.                                                                                                                                           | program: `e2e/popovers.test.ts`                            |
| List length | A dropdown or a long list in a small space shows about 3 to 5 rows and scrolls. A table in an open section uses the cap and sticky head of [decision 0068](../decisions/0068-the-review-of-19-november-2026-changes-parts-of-the-screens.md#shared-parts). | person                                                     |
| Scroll bars | A scroll bar appears only when content does not fit, and it never covers or touches content.                                                                                                                                                               | program: scroll boxes in `e2e/expect-accessible-screen.ts` |
| Sideways    | Text never needs a sideways scroll. Only a marked table, a formula, or a chip strip at the narrow widths set by `app/filter-strip.module.css` may scroll sideways. A strip shows when more choices follow.                                                 | program: `e2e/expect-accessible-screen.ts`                 |

## Text and numbers

| Class            | Rule                                                                                                                                          | Check                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Whole number     | A number stays on one line with its unit, sign, and arrow, and a date with its time.                                                          | program: the rules `numbers` and `codes` of `e2e/expect-layout.ts`           |
| Whole word       | A label, a head, or a stock code never breaks inside a word, in a tooltip or a popover as well.                                               | program: the rule `words` and `openedPartProblems` of `e2e/expect-layout.ts` |
| Help mark        | A "?" stays with the word before it.                                                                                                          | program: the rule `help` of `e2e/expect-layout.ts`                           |
| Note in its item | A note that belongs to an item sits inside it. A different quote time stays with its value, including in a map point's tooltip and table row. | person, program for market points in `e2e/market-map.test.ts`                |
| Formula          | A formula comes with a sentence that says what it computes, and every measure shows the same parts in the same order.                         | person                                                                       |

## Layout

| Class        | Rule                                                                                                                       | Check                                                                                          |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Width        | Content keeps its maximum width and stays centred. Columns keep their proportions, and side-by-side cards end on one line. | program: `e2e/expect-layout.ts` through `e2e/layout.test.ts`                                   |
| Alignment    | Things that look aligned are aligned to the pixel, and the heads of a table end where their numbers end.                   | program for tables: `e2e/expect-layout.ts`                                                     |
| Padding      | Charts, tables, and scroll bars keep the padding of their card.                                                            | person                                                                                         |
| Rhythm       | Spacing follows the tokens of one rhythm.                                                                                  | person                                                                                         |
| Icons        | Icons stand without a border or a box, and a list gives every row an icon or none.                                         | program for icon-only controls in `e2e/expect-accessible-screen.ts`, person for icons in lists |
| Chart labels | A label never covers a mark, a line, or another label.                                                                     | program: `e2e/expect-map-labels-clear.ts`                                                      |
| Style order  | No style depends on the order in which CSS files load.                                                                     | program: `scripts/check-style-layers.ts` and `e2e/style-order-problems.ts`                     |
| Composition  | Every screen, including those outside the main navigation, is built from the shared parts.                                 | person                                                                                         |
