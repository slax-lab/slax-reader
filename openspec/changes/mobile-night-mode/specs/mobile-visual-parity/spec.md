# Spec Delta

## MODIFIED Requirements

### Requirement: Mobile has its own source-based design profile

The repository design contract SHALL define a Mobile profile preserving the source light palette, typography, density, assets, layout, system bars, safe areas and motion. Mobile runtime values SHALL remain application-owned. The Mobile profile SHALL describe the approved night palette for app-owned surfaces and how the active palette is resolved. Native back appearance SHALL follow its documented platform-specific difference.

#### Scenario: A source mobile component is migrated

- **WHEN** its colors, text metrics, spacing or artwork differ from Web defaults
- **THEN** Mobile reproduces the source Mobile values under the light profile
- **AND** the surrounding layout retains its native-back contract.

#### Scenario: The Mobile night profile is resolved

- **WHEN** the device follows a dark system appearance or the reader selects Night
- **THEN** app-owned Mobile surfaces render the Mobile night palette with their existing layout and navigation.
- **AND** the About page displays its existing brand artwork on a dark backplate.

#### Scenario: An open iPhone screen returns to Day

- **WHEN** an iPhone screen displaying tinted app icons switches from Night to Day
- **THEN** the icons render their original colors without requiring an app relaunch.

#### Scenario: A reader opens Search on iPhone

- **WHEN** a reader opens Search on iPhone with an empty keyword field
- **THEN** the iPhone keyword placeholder is vertically centered in its field

#### Scenario: A reader edits a single-line iPhone text field

- **WHEN** a reader focuses an Add Content, email, RSS, tag, search or editor-title text field on iPhone
- **THEN** the text and placeholder are vertically centered inside the existing field height
- **AND** the field size and horizontal insets are unchanged.

#### Scenario: A reader edits a multiline iPhone editor

- **WHEN** a reader focuses the comment or Feedback multiline editor on iPhone
- **THEN** the first line and placeholder stay top-aligned with their existing insets

#### Scenario: A reader opens the Reader menu

- **WHEN** a reader opens the Reader menu and Reading appearance is available
- **THEN** Reading appearance is listed before Feedback and Delete.
