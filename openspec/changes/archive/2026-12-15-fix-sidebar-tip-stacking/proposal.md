# Proposal

## Why

On Anthropic's multi-agent research article, the article metadata overlaps the Extension's “Pages saved!” sidebar tip and can receive clicks intended for the tip. The same failure can affect other ordinary page content that creates a stacking context.

## What Changes

- Keep the injected sidebar and its tip above ordinary webpage content so readers can see and dismiss the tip where it overlaps the page.
- Keep the existing collection popup above the sidebar where their interactive surfaces overlap.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `extension-input-and-overlay` covers the injected sidebar's stacking and interaction alongside the existing collection popup.

## Impact

The Extension content-script mount owns the affected styles. The sidebar tip's layout, display conditions, and dismissal behavior use the existing component.

## Non-goals

Changing the save flow, redesigning the sidebar tip, or covering the browser top layer.
