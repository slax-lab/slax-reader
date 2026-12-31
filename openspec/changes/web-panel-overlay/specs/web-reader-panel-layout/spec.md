# Spec Delta

## Purpose

Let readers choose a wide overlay without losing their place in the snapshot or their work in the panel.

## ADDED Requirements

### Requirement: Switch the open desktop panel in place

Above 768 CSS px, personal and shared snapshots SHALL offer a keyboard-accessible, localized mode control below collapse. The default SHALL remain adaptive docking at 440 px, adjustable from 380 to 680 px.

#### Scenario: Switch during chat
- **WHEN** a reader toggles modes with a draft or streaming answer
- **THEN** the panel stays open on the same tab with the draft and stream intact
- **AND** any article rewrap preserves the reading line under the existing anchoring rules

#### Scenario: Read behind an overlay
- **WHEN** an overlay opens, resizes or closes
- **THEN** article position, width, scroll and PDF scale remain as with the panel closed absent user navigation
- **AND** exposed content accepts scrolling and clicks without dismissing the panel

### Requirement: Resize up to near full width

The overlay SHALL resize from 380 px to the viewport width minus 64 px. The panel controls and resize edge SHALL remain accessible.

#### Scenario: Drag to the limit
- **WHEN** a reader drags fully left at 1440 px
- **THEN** the panel reaches 1376 px and bottom or PDF controls that cannot fit in the remaining area are hidden and not focusable
- **AND** those controls return when space permits

#### Scenario: Enter mobile during a drag
- **WHEN** the viewport reaches 768 px or less while dragging
- **THEN** the drag ends, the existing bottom sheet replaces desktop controls and no desktop preference is overwritten
- **AND** returning to desktop restores the prior mode and committed width within current limits

### Requirement: Restore browser layout preferences independently of visibility

The reader SHALL remember the selected mode and each preferred width across personal and shared snapshots in the same browser when storage is available. Switching modes SHALL NOT change explicit open or close preferences.

#### Scenario: Independent sizes
- **WHEN** a reader first switches from 500 px docked to overlay
- **THEN** the overlay starts at 500 px
- **AND** after resizing it to 1200 px, docking restores 500 px and reopening overlay after reload restores 1200 px when space permits

#### Scenario: Temporary window constraint
- **WHEN** a 1200 px overlay is constrained by a 1024 px window
- **THEN** it displays at 960 px and returns to 1200 px when the window expands sufficiently

#### Scenario: No explicit open preference
- **WHEN** a personal snapshot loads with a saved overlay but no explicit open preference
- **THEN** the overlay stays closed until requested and share pages retain their existing opening rules

#### Scenario: Invalid or unavailable preferences
- **WHEN** layout storage is unreadable or invalid
- **THEN** the reader defaults to docking and both modes remain usable
