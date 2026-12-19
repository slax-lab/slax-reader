# Design

## Context

`ReadingHeatmap.vue` renders the disclosure heading, the month picker, and `ReadingHeatmapDays.vue`, which renders the weekday row, the day grid, and the count line under the grid. `BookmarksPage.vue` mounts the calendar under `readingHeatmapVisible` from `useReadingHeatmapVisibility` and already shows the Continue reading close notice through `Toast.showToast` with a Settings action and `duration: 5000`. `pages/user.vue` highlights `#continue-reading-setting` on arrival; the Reading calendar row has only a label id. The expanded state is a component `ref`, not persisted, so removing it needs no migration.

## Decisions

### Header and count

`ReadingHeatmap.vue` drops the disclosure button. The month label button becomes the title (full month and year in the locale, unchanged picker trigger) with a text close button on the same row. `ReadingHeatmapDays.vue` exposes its count through the subtitle slot instead of the line under the grid, so the subtitle sits directly under the title and the grid follows with a larger gap. The section keeps `aria-label` "Reading calendar" because the visible title no longer names the module. Long titles truncate with an ellipsis as a guard; the copy is chosen so that it does not occur at the sidebar width.

### Copy

New strings replace `title`-in-heading use and the `day_count`, `month_total`, and `month_count` labels: month count "读完 {count} 篇" / "{count} finished", day count "{day} 日读完 {count} 篇" / "{count} finished on {date}", empty current month "读完一篇，今天就会亮起来" / "Finish one and today lights up", picker month count "{count} 篇" / "{count}". The day cell `aria-label` uses the same day-count sentence. Close control "关闭" / "Close"; notice "已关闭阅读日历，可在设置中重新打开" / "Reading calendar is closed. You can turn it back on in Settings." with "去设置" / "Go to Settings". The "Back to this month" action stays below the grid when a past month is shown.

### Day and weekday styling

Day levels map to the Web accent tokens; days without archives and future days have no background; today with no archives gets an accent outline. The weekday header uses a smaller semibold size and the muted text token, while date numbers use the regular weight and the light text token, so the two rows do not merge. English weekdays use `Intl` `narrow` format, as Chinese already does. Exact values come from the Web token files; dark and e-ink are verified in implementation.

### Close and Settings

The component emits `close`; `BookmarksPage.vue` sets the preference off and calls `Toast.showToast` with the Continue reading pattern, navigating to `/user#reading-heatmap-setting`. `pages/user.vue` moves that id to the Reading calendar row and reuses the Continue reading arrival highlight.

## Risks / Trade-offs

- Collapsing is gone: a reader who wanted the calendar smaller must close it entirely. Accepted by the change requester; the header now carries the count, so the module stays informative.
- The retired expand and collapse events break continuity for any dashboard built on them. Coordinate in the event-tracking repository before merge.
