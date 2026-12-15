# Design

The subscribed toolbar has no bottom margin. Card view starts with a date group whose label has 16px of top padding. Text view removes date groups, so the timestamp change exposed a zero gap before the first text row.

The bookmarks page identifies when the personal list directly follows subscribed avatars. The list component already determines its effective text or card mode, including forced text mode at 768px and below. Apply 16px of top padding in the list component when both conditions hold. This gives the virtualized list and its fallback markup the same spacing.
