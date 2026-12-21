# Spec Delta

## Purpose

Save the content of an ordinary X post when a user saves its status link, and keep saving possible when the primary provider is unavailable.

## ADDED Requirements

### Requirement: Ordinary tweets come from the status-detail provider

The system SHALL read a saved status from TikHub's tweet detail endpoint by its status ID. The saved tweet SHALL keep the full post text including long posts, the author's name, handle and avatar, the creation time, reply, repost and like counts, every attached photo, the highest-bitrate MP4 of each video with its poster, expanded links, and the quoted post's link.

#### Scenario: Post with several photos

- **WHEN** a user saves a status whose post carries several photos
- **THEN** every photo appears in the saved tweet in provider order

#### Scenario: Post with a video

- **WHEN** the provider lists HLS and MP4 variants for a video
- **THEN** the saved tweet plays the MP4 variant with the highest bitrate and shows the provider's poster image

#### Scenario: Long post

- **WHEN** the post text exceeds the legacy display length
- **THEN** the saved tweet contains the complete text returned by the provider

### Requirement: A failed status lookup falls back to the embed provider once

When the status-detail lookup fails, including an error answer, a missing tweet or a transport failure, the system SHALL fetch the status once from the existing embed provider. An embed whose usable article body has a known article title SHALL be saved as article content with the original status URL. Otherwise an embed with Open Graph metadata SHALL be saved as a tweet with the author, text and image or video it provides and without a publication date; a provider preview without an article title counts as an ordinary post. An untitled article body SHALL be saved as article content only when the embed carries no such metadata. When the embed provider also fails or provides neither, capture SHALL fail with the original lookup error.

#### Scenario: TikHub rejects the request

- **WHEN** TikHub answers a saved status with HTTP 400 or 403
- **THEN** the system requests the embed provider once and saves its content when usable

#### Scenario: Ordinary post rendered as an untitled preview

- **WHEN** the embed returns an article body in the provider's preview layout without an article title, together with `og:title` and `og:description`
- **THEN** the post is saved as a tweet from that metadata, not as an article titled "X Article"

#### Scenario: Embed provides only metadata

- **WHEN** the embed response has no usable article body but carries `og:title`, `og:description` and `og:image`
- **THEN** the saved tweet shows that author, text and image, and the bookmark has no publication date

#### Scenario: Both providers fail

- **WHEN** TikHub fails and the embed provider fails or returns neither article body nor metadata
- **THEN** capture fails with TikHub's error and no tweet content is invented
