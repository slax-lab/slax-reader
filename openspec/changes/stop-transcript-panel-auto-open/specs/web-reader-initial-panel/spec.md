# web-reader-initial-panel

## Purpose

Define which side panel, if any, the Web bookmark reader opens automatically when an article page loads, so the first view favors the reader's own notes and reading aids.

## ADDED Requirements

### Requirement: Decide the initial panel once per article load

The Web bookmark reader at `/b/:id` SHALL make at most one automatic panel decision per article load. It SHALL decide after the article's highlights and comments and the viewer's subscription state are known, or after at most five seconds when they remain unknown. It SHALL NOT open a panel automatically when the window is 768px wide or narrower, when the reader has already opened a panel on this load, or when the reader last closed the panel on this device. When the reader last opened a panel by hand on this device, the width check SHALL be skipped. Otherwise it SHALL open a panel only when the window fits the article column and the panel side by side.

#### Scenario: Reader previously closed the panel
- **WHEN** the reader's last panel action on this device was closing it and a bookmark that has comments loads in a wide window
- **THEN** no panel opens automatically

#### Scenario: Reader acts before the decision
- **WHEN** the reader opens a panel before the automatic decision runs
- **THEN** the reader's choice stays open and no automatic choice replaces it

#### Scenario: Narrow window
- **WHEN** a bookmark loads in a window 768px wide or narrower
- **THEN** no panel opens automatically

### Requirement: Choose the initial panel by content

When the automatic decision opens a panel, the reader SHALL select Comments if the bookmark has at least one non-deleted highlight or comment. Otherwise it SHALL select AI if the viewer owns the bookmark and has an active subscription, or if the bookmark has an outline. Otherwise it SHALL leave the panel closed. The automatic decision SHALL NOT select Transcript or Chat, for any bookmark type. Those panels SHALL open only when the reader selects them. A subscription state that is not yet confirmed active SHALL be treated as inactive for this choice.

#### Scenario: Annotated YouTube bookmark
- **WHEN** the owner opens a YouTube bookmark that has a highlight in a wide window
- **THEN** Comments opens

#### Scenario: YouTube bookmark without notes for a subscribed owner
- **WHEN** an owner with an active subscription opens a YouTube bookmark that has no highlight or comment
- **THEN** AI opens

#### Scenario: YouTube bookmark without notes or outline for a visitor
- **WHEN** a visitor opens a shared YouTube bookmark that has cues but no highlight, comment, or outline
- **THEN** no panel opens
- **AND** the Transcript tab remains available and opens when the visitor selects it

#### Scenario: Subscription state not confirmed
- **WHEN** the owner opens a bookmark without highlights, comments, or an outline while the subscription check is pending or has failed
- **THEN** no panel opens and no subscription or login prompt appears
