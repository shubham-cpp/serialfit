# Accessibility

The target is WCAG 2.2 level AA. This is a record of our own checks, not a certification.

Checked on 2026-12-22, in headless Chromium 159, on the production build (`pnpm start`).

## How it is checked

| Check                                                                | Where                                 | In CI |
| -------------------------------------------------------------------- | ------------------------------------- | ----- |
| axe on every route and key state, desktop and phone, light and dark  | `e2e/*.spec.ts`, through `e2e/axe.ts` | Yes   |
| axe on every Storybook story, after its interactions, light and dark | `pnpm test-storybook`                 | Yes   |
| axe on components and pages in jsdom                                 | `jest-axe` in the Jest tests          | Yes   |
| Keyboard, focus, reflow, text spacing, forced colours                | `e2e/*.spec.ts`                       | Yes   |
| Lint rules for JSX                                                   | Oxlint, `jsx-a11y` rules              | Yes   |
| Tab walk of 13 page states at 1280 and 390 px                        | A script, run once                    | No    |
| Reading the accessibility tree of the main pages                     | By hand                               | No    |

axe may find nothing: a violation of any severity fails the build. The rule for target size (2.5.8) is off by default in axe, and is switched on here.

The states that axe checks in the browser:

- **Fit check:** the start page, results, a serial that is not valid, the open filter sheet (phone).
- **Part page:** No fit, Unknown, Replaced, a conflict, a machine entered twice, the look-up form with errors and after sending.
- **Desk:** the queue, bulk fixes with and without an error, each kind of problem open, a staged fix with its preview, after a save, a failed save, the reset dialog.
- **Others:** About, and an address that does not exist.

## Checklist

This is a selection: the criteria that this app puts to the test. It does not list every A and AA criterion.

| WCAG 2.2                        | Result | What was checked                                                                                                                                                                                                                                                                                                       |
| ------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.1 Non-text content          | Pass   | Drawings have an alt text. Icons are hidden and sit next to a word. The serial timeline is a picture, so it is hidden, and a table below it says the same.                                                                                                                                                             |
| 1.3.1 Info and relationships    | Pass   | Landmarks, one `h1`, headings in order, real tables with row and column headers, lists that say their size.                                                                                                                                                                                                            |
| 1.3.5 Identify input purpose    | Pass   | Name and email have `autocomplete`.                                                                                                                                                                                                                                                                                    |
| 1.4.1 Use of colour             | Pass   | A status is an icon and a word. Pressed filters are underlined. Timeline zones differ by pattern.                                                                                                                                                                                                                      |
| 1.4.3 Contrast                  | Pass   | axe. It cannot judge text under a link that covers its whole row, so the queue was checked once more without that layer: no violation.                                                                                                                                                                                 |
| 1.4.10 Reflow                   | Pass   | At 320 px, which is 400% zoom of 1280 px, no page scrolls sideways. The kind filter of the desk is one row that scrolls inside itself.                                                                                                                                                                                 |
| 1.4.11 Non-text contrast        | Pass   | Field borders and focus rings are at least 3:1.                                                                                                                                                                                                                                                                        |
| 1.4.12 Text spacing             | Pass   | With the spacing of the criterion no page scrolls sideways, at 320 px too. The test does not look for text that is cut off.                                                                                                                                                                                            |
| 2.1.1 Keyboard, 2.1.2 No trap   | Pass   | The demo runs by keyboard alone. The sheet and the dialog hold the focus, close on Escape and give it back.                                                                                                                                                                                                            |
| 2.1.4 Character key shortcuts   | Pass   | J, K and X work only while a row of the queue has the focus.                                                                                                                                                                                                                                                           |
| 2.4.1 Bypass blocks             | Pass   | "Skip to content" is the first stop.                                                                                                                                                                                                                                                                                   |
| 2.4.2 Page titled               | Pass   | Each page has its own title. So do a page that did not load and an app that broke in its header or layout.                                                                                                                                                                                                             |
| 2.4.3 Focus order               | Pass   | A new page moves the focus to its heading, and so does the screen for a broken header or layout. Opening a problem moves it there, and closing it goes back to the row. When a button goes away, the panel's heading takes over. After a reset it goes back to the button that opened the dialog.                      |
| 2.4.7 Focus visible             | Pass   | Every stop of the walk has an outline of at least 2 px.                                                                                                                                                                                                                                                                |
| 2.4.11 Focus not obscured       | Pass   | The sticky search row and table header never cover the focused row.                                                                                                                                                                                                                                                    |
| 2.5.7 Dragging movements        | Pass   | Nothing needs dragging.                                                                                                                                                                                                                                                                                                |
| 2.5.8 Target size               | Pass   | axe: at least 24 px, or enough room around it. Form fields and main buttons are 44 px high on small screens.                                                                                                                                                                                                           |
| 3.2.6 Consistent help           | None   | There is no help to place.                                                                                                                                                                                                                                                                                             |
| 3.3.1, 3.3.3 Errors             | Pass   | An error is text next to its field, tied to it with `aria-describedby`, and says what to do. The first wrong field gets the focus. When Enter is pressed in the serial field the focus is there already, so its error is also announced, each time. A page that does not load says to check the connection and reload. |
| 3.3.7 Redundant entry           | Pass   | The machine and serial stay in the URL and are not asked for again.                                                                                                                                                                                                                                                    |
| 3.3.8 Accessible authentication | None   | There is no login.                                                                                                                                                                                                                                                                                                     |
| 4.1.2 Name, role, value         | Pass   | axe, and the accessibility tree read by hand.                                                                                                                                                                                                                                                                          |
| 4.1.3 Status messages           | Pass   | Result counts, staging, undo, saves, resets, the serial error and the look-up reference go through live regions that exist before their text changes. The desk says that it is loading, on screen too, and then how many problems there are.                                                                           |

Beyond AA:

- **Light and dark.** The system decides, and a switch in the header overrides it. It is a checkbox with the role `switch`, so it works by keyboard and says its state.
- **Reduced motion.** Animations and transitions end at once.
- **Forced colours.** Borders, focus, the open row, the timeline patterns and the marker of the serial stay visible.

## Problems the checks found

All are fixed, and each has a test.

- **Forced colours hid the state.** Every row of the queue looked open, and the timeline lost its patterns and the marker of the serial.
- **A wrong serial was silent.** Pressing Enter in the serial field left the focus where it was, so nothing announced the error next to it.
- **A message was written behind a dialog.** "The demo data is reset." went into a live region that the open dialog still hid.
- **A crash in the header left an empty page.** It had no `main`, no title and no focus. Now a whole page says what to do.

## Known limits

- **No screen reader was used.** Names, roles and live regions were checked in the accessibility tree, which does not show how NVDA, JAWS, VoiceOver or TalkBack read them.
- **One browser.** Everything ran in Chromium. Firefox and Safari were not checked.
- **The results list is virtual.** Only the rows near the screen are in the page. Positions and totals are given (`aria-rowindex`, `aria-setsize`), but a screen reader's list of links, and Find in page, see only the rows that are drawn. The search box and the filters cover the whole list.
- **Text enlarged on its own.** When only the text is at 200%, on a 1280 px window, the panes of the desk overlap and the page scrolls sideways. Browser zoom at 200% and 400% is fine.
- **No people with disabilities have tested it.**
