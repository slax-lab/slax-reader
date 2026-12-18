# Verification

## Monthly archive total follow-up

- In Chromium on the Nuxt bookmarks page, a seeded month showed nine archives before any date was selected. Archiving one more bookmark increased the total to ten. Clearing its archive timestamp restored nine with the same PowerSync subscription. Selecting a zero-count day replaced the month total with that day's zero count.
- Selecting the two seeded historical months showed their own totals of six and three. An empty historical month showed only the return action. A live update that cleared the last archive also removed the total while keeping that action usable. Returning to the current month restored its total. Opening a fresh readable month with zero archives rendered no summary row.
- Verified the visible total in light, dark, and e-ink and at the 921 px desktop boundary. Widths of 920, 768, and 390 px hid the calendar. The browser used seeded PowerSync SQLite, a synthetic account, and local API responses. Live sync and event ingestion were outside this check.
- Web typecheck, targeted ESLint, and strict OpenSpec validation passed.
- On 2026-12-17 the requester exercised the bookmarks preview and reported that a history-free fixture could not demonstrate historical totals. The preview then included populated historical months. The requester verified that historical totals displayed and approved opening a new pull request.

## Sidebar styling follow-up

- In Chromium on the running Nuxt bookmarks page, the calendar heading matched the adjacent navigation button's text color at rest and on hover, hover background while collapsed, and row height. Its 16 px glyph fit the existing 18 px slot. Hovering the expanded heading kept the shared surface color and the heading's transparent background in light, dark, and e-ink.
- The text-only month trigger measured 14 px. Enter opened the picker, Escape closed it and restored focus, and pointer selection switched years and months. The module was visible at 921 px and absent at 920, 768, and 390 px.
- Captured matching before-and-after screenshots at a 1280 px viewport in light mode with the pointer on the heading in each state. The before images show the unmodified target branch. The preview used real browser PowerSync SQLite with seeded bookmarks, a synthetic account, and local API responses.
- Targeted ESLint completed with zero errors and one existing scoped-style warning. Strict OpenSpec validation passed.
- A broader local bookmark unit run exceeded its setup timeout and was stopped. The Chromium checks above cover the changed sidebar interaction.
- On 2026-12-17 the requester exercised the local bookmarks preview and approved opening the pull request. The preview covered the text-only month trigger, the smaller icon, matching sidebar colors while collapsed, and the steady surface while expanded. The requester asked for calendar screenshots in the pull request.

## Local availability and click-only follow-up

- Web typecheck, strict OpenSpec validation, and 169 focused tests passed. Targeted ESLint reported zero errors and existing warnings.
- In the running Nuxt bookmarks page, Chromium loaded seeded bookmarks through browser PowerSync SQLite. The fixture substituted a local API and synthetic sign-in, and drove sync status and read-failure conditions. The calendar stayed visible when disconnected with a readable cache. Before first sync, with Local First disabled, or when the local bookmark query failed, the module was absent. The month watch closed when availability was lost and reopened when reads recovered. A readable cache with zero archives still showed the zero-count grid.
- At 921 CSS px the calendar was visible. It was absent at 920, 768, and 390 CSS px. The month label computed to 14 px in light, dark, and e-ink. The matched 1280 px light-theme screenshots use the same seeded page. The before image applies the target branch's 16 px month-label rule.
- The browser captured local first-party requests. Hovering a date cell for 550 ms emitted no calendar event. Activating the date cell and opening the month picker each emitted its existing click ID. Live PowerSync service and event-warehouse ingestion were outside this run.
- On 2026-12-16 the change requester exercised the running bookmarks preview and approved opening the follow-up pull request. The preview covered the 14 px month label, a readable cache during disconnect, hiding on local read failure, and showing the calendar again after recovery.

### Active-tab regression from PR review

- In the same scoped Nuxt preview, Chromium selected a past month and switched to Archive with its list query held, then to Starred with an injected list-only failure. The month watch and selection stayed active. Switching to Inbox with the calendar folded preserved its folded state and the selected month on reopening. Tab switches triggered zero additional availability reads.
- A separate fault in the fixed bookmark readability query hid the module and released the month watch. A bookmark table change after restoring reads remounted the grid on the previously selected month. Disconnecting with readable data kept the calendar visible. At 920 px, the availability query stopped observing bookmark writes.

## Pre-pull request checks

- On the branch updated to the current `dev` base, Web typecheck, targeted ESLint on the changed Web code, the Nuxt development-profile build with documented placeholders, and strict OpenSpec validation passed. OpenSpec validated all 231 items.
- The first full Vitest run had two timeouts in unchanged route and error-log tests. The full rerun after the build, with six Vitest workers, passed 3,648 tests across 295 suites. Three tests and one suite were skipped.
- The seeded PowerSync smoke check set and cleared `archived_at` on the displayed date. The open day readout updated in both directions with one month watch and no year query.
- The local Bugs, Security, and Compliance passes checked month boundaries and subscription cleanup, the current-account gate and Q9 payload, and the implementation and acceptance against the change requirements. No Important findings remained.

## Earlier automated checks

- Web typecheck and the Nuxt production build command passed using the documented local development placeholders.
- The Web Vitest suite passed with 3,648 tests in 295 suites. Three tests and one suite were skipped.
- Targeted ESLint on all changed Web code and `git diff --check` passed.
- `openspec validate --all --strict` passed all 230 items.

## Running preview

Chromium ran the Web heatmap components and a real browser PowerSync SQLite database seeded with synthetic bookmarks. The preview supplies the account and synchronization state and captures analytics in memory.

- The first render opened one month watch and made zero year reads. Changing the month replaced the watch. Collapse, the visibility switch, and leaving the desktop layout released it.
- The preview exercised historical month navigation, a 12-cell picker anchored below the month label, previous-year navigation, Escape focus restoration, and closing the picker on focus exit.
- The appropriate local date counted a bookmark saved just after the start of a Shanghai month. UTC timestamps with a space and ISO timestamps with T both worked. Clearing a current month archive date updated the day count without reopening the watch.
- Advancing the clock across local midnight on December 31 updated the current date and switched to the new month's watch.
- A brief mouse crossing emitted no event. Staying on the grid at least 300 ms across multiple cells produced one event. Re-expanding the heatmap in the same entry did not produce a second event. The captured event properties contained only the Q9 screen and element identifiers.
- Account-specific local visibility, loading, the five levels in light, dark, and e-ink, and the 921/920/768/390px responsive boundaries were exercised. The calendar stayed in the desktop sidebar.
- An existing PowerSync database reopened with the new schema. The local index was created and its bookmark archive timestamps were retained.

## Local query measurement

In Chromium with 50,000 synthetic bookmark rows, seven bounded queries per range used the same candidate dates and returned the same rows before and after the Web index. The median query time for the month fell from 77.7 ms to 1.4 ms across 81 candidate rows. The median for the year fell from 89.2 ms to 15.0 ms across 4,762 candidates. SQLite's query plan changed from a scan of the PowerSync backing table to an index range search. These are local measurements from a single machine.

In the seeded Chromium preview, changing an unarchived bookmark's title still ran one local month query. Before the follow-up, the unchanged result rebuilt all 31 date labels and their formatters. After the follow-up, it rebuilt zero labels and created zero formatters. Archiving, moving the archive date to another day in the same month, and clearing the archive date each updated the correct labels, reusing the same formatter. Switching months opened a new watch, and collapsing the calendar released it.

## Sidebar redesign

- Claude Opus 5.5 reviewed the first-pass calendar and month picker screenshots, component styles, and Web design contract. The review identified the boxed panel, wrapped weekday labels, and conflicting states as the main issues. The redesign uses the existing sidebar spacing and a separator, square day targets, and separate treatments for hover, today, selection, and keyboard focus.
- On the running authenticated Web page, the seven Chinese weekday labels rendered on one line. The month picker showed 12 choices, and Escape closed it and returned focus to the month trigger. The synthetic local PowerSync preview additionally exercised English month and weekday labels at the 921px desktop boundary, narrower hidden states, year navigation, and the existing interaction and query lifecycle.
- The preview measured the minimum text-to-fill contrast across enabled date cells in Chromium at 7.14:1 in light mode, 4.89:1 in dark mode, and 5.46:1 in e-ink. The palette retained five distinct levels in all three modes. Targeted ESLint, Web typecheck, and the change validation passed.
- The compact layout places month and year labels to the left of paired navigation buttons, removes the permanent legend, and leaves the summary row absent until it has content. The preview checked a four-column month grid, the current-day corner dot, absence of underlines on current dates and months, and the shorter default layout. The existing interaction and query checks also passed.
- The Reading calendar revision removed the visual current-date marker, left zero-count cells unfilled, and used a softer Web accent for positive counts. Chromium verified nonzero expansion, picker, and month-change transitions, a static presentation in e-ink and reduced-motion modes, and one active month watch after navigation. Enabled dates retained minimum text contrast of 8.36:1 in light, 5.85:1 in dark, and 5.46:1 in e-ink in the synthetic preview.
- Chromium observed active animations on the whole module when toggled off and on, and on the selected-day readout when first revealed. The local PowerSync preview confirmed that the monthly watch was already closed while the module was still fading out. The running authenticated bookmarks page was also exercised for collapse and expansion.
- The earlier disclosure iteration animated the panel height and chevron over 350 ms while keeping the content at least 88% opaque until it was clipped. Frame sampling in the Chromium preview measured 18 intermediate heights in each direction between 0 and 233.5 px. Reduced motion produced no intermediate heights.

## Minimal calendar and live motion regression

- GPT-6.2 Astra reviewed the current calendar against the Web design contract. The revised calendar removes persistent fills from day and month cells and encodes five activity levels using ink color and type weight. The month is the primary label, and selection has a thin outline. The seeded Chromium preview distinguished all five levels and measured minimum contrast of 4.70:1 in light, 4.96:1 in dark, and 4.95:1 in e-ink for enabled dates.
- Reproduced the reported instant toggle in the signed-in Nuxt development app at `/bookmarks`, with the real local API and PowerSync services. The computed panel transition was `0s` and its height jumped between 0 and 233.4 px. Nuxt's compiled scoped selector required a component scope attribute on `html`; the earlier isolated Vite preview did not reproduce this.
- Repeated expand and collapse in the same authenticated app after the fix. The computed transition lasted 350 ms and both directions recorded 20 intermediate heights. Expansion passed through 39.7, 107, and 199.5 px before reaching 233.4 px. The month label also moved through intermediate positions over a 14 px range.
- In the authenticated app, the anchored picker faded and shifted over 200 ms in both directions, showed 12 month labels, and returned focus on Escape. Switching months registered a 200 ms calendar transition, and selecting a date revealed the count readout over 150 ms.
- The synthetic PowerSync preview also exercised the whole module reveal and hide, keyboard and desktop breakpoints, and static behavior in e-ink and reduced-motion modes. The final component-local palette passed targeted ESLint, Web typecheck, and the full Web Vitest run (3,648 passed, three skipped). Strict OpenSpec validation and `git diff --check` also passed.

## Filled cells, simultaneous fade, and sidebar spacing

- The authenticated Nuxt bookmarks page now uses cell backgrounds for both the day grid and the anchored month picker. A separate Chromium preview with seeded PowerSync rows verified five distinct cell fills in light, dark, and e-ink. Minimum enabled day-cell contrast was 5.49:1 in light, 4.86:1 in dark, and 5.10:1 in e-ink. The year picker showed 12 months with distinct fills based on their archive counts.
- On the authenticated page, both sides of the section measured 24 px from the sidebar edges, up from 16 px. The title starts 30 px from the sidebar edge, in line with the navigation icons. Day buttons measured 24 px across. The preview rechecked English labels and the narrowest desktop viewport at 921 px.
- Frame sampling on the authenticated page showed both height and opacity changing over 350 ms. The panel reached 222 px at full height. At approximately half height its opacity was 0.50 in both directions, and samples continued below 0.10 near the folded state. The Chromium preview independently reproduced both transitions and no intermediate frames with reduced motion.
- Web typecheck, targeted ESLint, strict change validation, and 85 focused theme, layout, and library tests passed.

## Reading calendar heading icon

- The signed-in Nuxt bookmarks page rendered the existing Solar calendar glyph at 16 × 16 px. Its leading edge aligned with the desktop navigation icons, and the disclosure chevron remained on the right. The decorative glyph was hidden from assistive technology, and the button retained its accessible name. Enter collapsed and reopened the calendar.

## Faster calendar disclosure

- The signed-in Nuxt bookmarks page confirmed a 250 ms ease-in-out transition on panel height, opacity, and content movement during both opening and closing. Frame sampling observed intermediate heights and opacities in both directions. The Chromium preview also verified that reduced motion remained static. Targeted ESLint and strict OpenSpec validation passed.

## Selection border

- Selecting a date in the signed-in Nuxt bookmarks page rendered a thin warm brown border, preserved the activity fill, and moved the selected state when another date was clicked. The seeded Chromium preview measured the selected border against all five fills. The minimum ratios were 3.49:1 in light mode, 3.67:1 in dark mode, and 5.10:1 in e-ink. Targeted ESLint and strict OpenSpec validation passed.

## Lighter selection outline

- The signed-in Nuxt bookmarks page showed a lighter warm outline spaced outside the selected cell. The activity fill and transparent border were preserved. Returning to the same date with the keyboard showed the stronger focus outline. Targeted ESLint, strict OpenSpec validation, and the three-theme Chromium preview passed.
- After the requester asked for a softer appearance, the signed-in light-theme bookmarks page rendered the Web soft accent outline at `rgb(228, 184, 148)` and kept the selected cell's fill. The focused ESLint check, strict OpenSpec validation, and the three-theme Chromium preview passed again.
- The signed-in bookmarks page confirmed that the selected outline used 62% of the soft accent and a hovered unselected date used 28%. Both retained their heatmap fills.

## Compact calendar follow-up

- In the signed-in bookmarks page, the disclosure and the navigation both rendered 18 px icons, 14 px labels, and matching 30 px icon and 60 px label offsets from the sidebar edge.
- The calendar showed a single month-label trigger and no footer note. Opening the trigger showed twelve months and the two year controls. Selecting November updated the calendar, and the return action restored the current month.
- A day with three archived bookmarks displayed level 3 in the signed-in page. The seeded preview checked levels 0 through 4, capped counts above four, and exercised the month picker, the bounded month watch, all three themes, and responsive widths. Web typecheck, targeted ESLint, and strict change validation passed.

## Shared sidebar module

- The signed-in Nuxt bookmarks page measured both the collapsed Reading calendar row and the neighboring navigation rows at 38 × 208 px with the same horizontal position. The expanded frame enclosed the heading and retained a 192 px calendar grid.
- The bookmark list rendered the same faint hover fill on the frame when the pointer was over the heading and when it selected a date. The heading rendered transparently over that shared fill.
- The follow-up restricted the shared tint to the heading button. In the signed-in list, moving from the tinted heading to a date restored the same paper surface as before hover while leaving the calendar open. Chromium also checked the blank calendar margin and the return to the heading.
- Frame sampling in the signed-in page recorded intermediate heights and opacity in both directions. The computed height, opacity, and content movement used 200 ms ease-in-out transitions.
- The seeded Chromium preview exercised calendar and month visibility, keyboard navigation, three themes, reduced motion, and the 921, 920, 768, and 390 px layouts using the shipped component styles. Web typecheck, targeted ESLint, and strict OpenSpec validation passed.

## Final naming and pull request update

- The signed-in Nuxt app displayed 阅读日历 in the bookmarks sidebar and 显示阅读日历 in Web Preferences. The English fixture used Reading calendar. The final seeded Chromium capture showed the navigation-height row, the shared expanded surface with heading hover, and the month picker.
- Web typecheck, targeted ESLint, and all 231 strict OpenSpec checks passed. The module and archive interaction browser checks covered the hover boundary, the 200 ms disclosure, year and month selection, reduced motion, and the three supported themes.
- The local pre-push review found no Important bugs, security issues, or deviations from the approved module design. This update is scoped to Web presentation, labels, and OpenSpec evidence.

## Review and remaining verification

- A Codex subagent reviewed file placement, naming, and layer boundaries. Claude Opus 5.5 reviewed timestamp handling, readiness, query lifetimes, and interaction edge cases.
- The cached library route now releases the heatmap on deactivation, restores the preference on re-entry, and clears the entry's hover history. Browser preview checks covered the component lifecycle and preference handling with a supplied account. In the signed-in local Nuxt app, the library opened, Web Preferences showed the enabled Reading calendar switch, and returning to the library restored its visible calendar. Switching the account preference off and on and confirming persistence were exercised in the seeded preview.
- The signed-in smoke check reused an existing local session. Fresh sign-in, cross-device synchronization, and Q9 warehouse ingestion were outside the verification scope. The Chromium preview used a real local PowerSync database with seeded bookmarks and an in-memory analytics sink.

## Hands-on acceptance

- On 2026-12-11 the change requester accepted the implemented Web UI in conversation after exercising the local Web page and asked to open the pull request. Their feedback resulted in warm filled heatmap cells, wider sidebar gutters, a leading calendar glyph, a shorter synchronized fold and fade, and lighter selection and hover outlines.
- On 2026-12-15 the change requester accepted the compact follow-up after reviewing the full local bookmarks page. The follow-up aligned the heading with the sidebar navigation, removed inline month arrows and the footer note, and made three archives show the second-darkest daily color.
