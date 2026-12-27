# Trial morning topics from publisher Collections

## Why

The Inbox and Discover wait for the reader. The change requester wants Reader to offer one piece of content each morning: one topic, several articles from different sources, chosen for the reader. Whether publisher Collections alone give good topics is unknown. A 7-day trial answers that before any interface is built.

## What Changes

- Add two operator requests. One builds the day's topics from recent publisher Collection articles. The other matches one internal account to those topics.
- Add a local operator script that calls both once a day and writes a report for human review.
- Add no reader-visible interface, stored data, schedule or email. Those are later changes, described in `design.md`.

## Capabilities

### New Capabilities

- `morning-topic`: topic building, reader matching and trial access.

### Modified Capabilities

- `content-recommendation`: publisher Collections may also supply morning topics. The article feed stays paused.

## Impact

- API: a new controller, service and read-only repository on the AI Worker, and its route list.
- Model cost: at most 20 topic requests for each build.
- Privacy: only public article text goes to the model. Matching reads an internal account's saved-article vectors and returns one saved title to the operator.
- No contract, database, Web, Extension, Mobile or CLI change, so no application version change.
