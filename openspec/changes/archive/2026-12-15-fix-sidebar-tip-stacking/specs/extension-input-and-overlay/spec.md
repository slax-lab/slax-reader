# Spec Delta

## ADDED Requirements

### Requirement: The injected sidebar remains visible above ordinary page content

The Extension SHALL render the injected sidebar and its “Pages saved!” tip above overlapping ordinary webpage content. Interactions outside the sidebar's visible controls and existing edge activation area SHALL remain available to the page. Browser UI and browser top-layer content are outside the scope of this stacking guarantee.

#### Scenario: Article metadata overlaps the sidebar tip

- **WHEN** the sidebar displays its “Pages saved!” tip over the article header's metadata or links
- **THEN** the overlapping portion of the tip remains visible
- **AND** clicking that portion dismisses the tip without activating the underlying page link

#### Scenario: The collection popup overlaps the sidebar

- **WHEN** the collection popup and the injected sidebar are both visible and overlap
- **THEN** the collection popup remains visible and interactive above the sidebar
