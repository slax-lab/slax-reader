## ADDED Requirements

### Requirement: Save a web link embedded in shared text

Android and iOS SHALL accept the first valid absolute HTTP(S) URL with a host in shared text, including after a title on the same line or a preceding line. They SHALL preserve its query and fragment, retain separately supplied title metadata, and exclude surrounding prose from the save. On iOS a usable explicit URL SHALL take priority over a Safari page URL, and both SHALL take priority over text.

#### Scenario: Share an article title followed by a link
- **WHEN** an authenticated user shares a title and link separated by spaces or a newline
- **THEN** the existing collection flow saves the link once, with the separately supplied title if available

#### Scenario: Several links appear in text
- **WHEN** the text has an invalid candidate followed by two usable web URLs
- **THEN** only the first usable link is submitted

#### Scenario: iOS supplies a structured URL and plain text
- **WHEN** an iOS share provides a web URL or Safari page and also includes a different link in text
- **THEN** the structured link is saved with the existing title preference

#### Scenario: No web link is available
- **WHEN** shared text has no usable web URL and no structured web link is available
- **THEN** collection fails with existing feedback and sends no save request
