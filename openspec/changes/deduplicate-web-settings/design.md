## Decisions

- Use the settings page's existing Account and Connections section inputs in its shared child component. Keep the section anchors, navigation, and order of the entries.
- Represent the appearance preference by its size. Keep reading the saved size from the same browser and device storage. The Web reader and offline reader use the same normalization and CSS sizing. Mobile ignores old typeface preference values and writes the existing size key only.
- Use the existing Mobile article size scale for the overview excerpt font size and line height. The HTML reader passes the active size to the excerpt. The expanded overview and PDF overview keep their established sizing.
- On Android, account for the measured article header's change in height when restoring an anchored reading position. Keep the established document-position path for iOS.
