# Design system

The tokens and utilities are in `src/index.css`, and the parts are in `src/components`. `pnpm storybook` shows them; its toolbar switches the theme.

## Principles

- **Colour means something.** Pages are warm neutrals and actions are ink. Teal (`brand`) marks links, focus, the open row and "your part". Every other colour is a status, always with an icon and a word.
- **Panels lie flat.** A panel is a hairline and a 16 px corner. A shadow means that something floats: a dialog, the filter sheet, the form of the start screen.
- **One loud moment.** Only the start screen has a picture: the striped arc and the two sample answers behind the form. The work screens stay quiet.
- **Digits line up.** Serials and part numbers use tabular digits and never break at the hyphen (`DataText`).

## Tokens

| Kind    | Names                                                                         | Use                                             |
| ------- | ----------------------------------------------------------------------------- | ----------------------------------------------- |
| Surface | `background`, `card`, `popover`, `muted`, `secondary`, `accent`               | Page, panel, what floats, quiet fills, hover    |
| Text    | `foreground`, `muted-foreground`                                              | Main and supporting text                        |
| Action  | `primary`, `primary-hover`, `destructive`                                     | The main button, a dangerous one                |
| Accent  | `brand`, `brand-soft`, `ring`                                                 | Links, focus, selection                         |
| Lines   | `border`, `input`                                                             | Hairlines, and field borders (3:1)              |
| Status  | `status-fits`, `-replaced`, `-no-fit`, `-unknown`, each `-soft` and `-border` | Badges and the timeline                         |
| Type    | `text-display`, `text-title`, `text-heading`                                  | Start headline, page heading, heading in a page |
| Depth   | `shadow-control`, `shadow-float`                                              | A button edge, something that floats            |
| Motion  | `ease-settle`                                                                 | The switch and the start screen                 |

`surface` is the panel. `dawn`, `settle` and `fan-out` belong to the start screen only.

## Light and dark

- **One token, both colours.** `light-dark(#fafaf8, #141413)` takes the side that `color-scheme` asks for. Scrollbars and form controls follow the same property. A component needs no `dark:` class; the one exception is the part drawings, which are inverted.
- **The system decides first.** `:root` has `color-scheme: light dark`, so this needs no script.
- **The switch is an override.** It sets `data-theme` on `<html>` and stores the choice. Choosing what the system has already removes the choice, so the page follows the system again.
- **No flash.** A short script in the head of `index.html` reads the stored choice before the first paint. The CSP allows that script alone, by its hash. After a change to its text, put the new hash in `vercel.json`: `server/csp.test.ts` fails until the two match, and prints the hash it wants.
- **Colours change in one step.** Transitions are off during a switch, so controls do not fade one after another.

`e2e/theme.spec.ts` stops the app's JavaScript from loading and checks that a stored dark theme is there anyway.

The build turns `light-dark()` into custom properties and a media query, so a browser that does not know the function gets both themes too.
