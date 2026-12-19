# Design

## Context

`onKeyStroke(['z','Z'])` in `pages/b/[id].vue` treats Ctrl+Shift+Z as the shortcut on Windows/Linux and either Control or Command with Shift+Z on macOS. It returns early when `e.target` is an `INPUT`, `TEXTAREA`, or content-editable element, then calls `toggleSidePanel()`. `SnapshotChatPanel` focuses its textarea whenever the panel becomes visible. The panel renders inside `aside.side-panel` (`Layouts/SnapshotSidePanel.vue`) and its slots use `v-show`, so a closed panel's textarea can stay focused while hidden.

## Goals / Non-Goals

**Goals:** the shortcut always toggles from side-panel fields; native redo (⌘⇧Z on macOS, Ctrl+Shift+Z outside the panel on Windows/Linux) keeps working.

**Non-Goals:** choosing new keys; changing chat auto-focus; the Extension; mobile bottom panels.

## Decisions

### Split the rule by platform

- macOS: accept `ctrlKey && shiftKey && !metaKey` and skip the editable-target guard. Control+Shift+Z has no native text meaning on macOS, so yielding protects nothing, and dropping Command removes the only macOS conflict.
- Windows/Linux: accept `ctrlKey && shiftKey`; keep the editable-target guard but skip it when the target is inside `aside.side-panel` (`closest`).

Alternatives considered: keep accepting ⌘⇧Z on macOS with the panel exemption (rejected: loses ⌘⇧Z redo inside panel fields); new keys (rejected by the change requester: left-hand Ctrl+Shift letters are largely taken by browsers, and the Extension shares the current keys); stop chat auto-focus (rejected: changes chat opening and misses the comment composer).

### Blur the focused panel control when closing

When the shortcut closes the panel and `document.activeElement` is inside `aside.side-panel`, blur it so typing does not go into a hidden field and the next press targets the page.

## Risks / Trade-offs

- [macOS readers who used ⌘⇧Z to toggle lose it] → The label has always shown ⌃⇧Z; accepted.
- [Windows/Linux readers lose Ctrl+Shift+Z redo inside side-panel fields] → Ctrl+Y still redoes; accepted.
- [Custom-element inputs in shadow DOM report their host as the target] → They are outside `aside.side-panel` and keep today's behavior on Windows/Linux; on macOS ⌃⇧Z toggles there too, which has no text meaning to lose.
