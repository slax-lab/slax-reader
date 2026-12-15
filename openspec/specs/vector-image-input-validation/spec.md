# vector-image-input-validation Specification

## Purpose
Keep empty stored image objects out of embedding requests while preserving valid article content and explicit no-content failures.

## Requirements

### Requirement: Empty stored images are excluded from embedding inputs

The system SHALL skip stored images with zero reported bytes or an empty retrieved body, record the existing image-selection skip reason `empty`, and MUST NOT send an empty image value to the embedding provider. Skipped empty images SHALL NOT consume the valid-image selection allowance. Existing lookup limits and other selection checks SHALL remain unchanged.

#### Scenario: Storage reports an empty image
- **WHEN** an otherwise eligible image has a reported size of zero
- **THEN** it is counted as skipped with reason `empty` without reading its body or submitting it for embedding

#### Scenario: Retrieved bytes are empty
- **WHEN** a candidate with a positive reported size returns an empty body
- **THEN** it is counted as skipped with reason `empty` and no empty image input is emitted

#### Scenario: Valid content follows empty candidates
- **WHEN** an article contains valid text or later valid images alongside empty image objects
- **THEN** the valid content remains eligible for processing and empty candidates do not consume the four-image selection allowance

### Requirement: Empty-image filtering preserves truthful content outcomes

An article with no usable text or image SHALL retain the existing `missing_source_content` failure rather than report successful empty output. Filtering MUST NOT refetch source URLs, alter stored objects, swallow operational provider failures or unrelated input rejections, or change embedding parameters.

#### Scenario: Only empty images remain
- **WHEN** an article has no usable text and all candidate images are empty
- **THEN** processing fails explicitly with `missing_source_content`

#### Scenario: A genuine provider error occurs
- **WHEN** a valid nonempty input receives an operational provider error or an input rejection outside the explicitly recognized optional-image categories
- **THEN** that provider failure remains observable rather than being treated as an empty-image skip

### Requirement: Oversized stored images are excluded independently

The system SHALL exclude an individual stored article image when its raw size exceeds 5,242,880 bytes, recording the image-selection skip reason `image_too_large`. When stored metadata already reports an excessive size, the system SHALL skip the image without retrieving its body. Retrieved image bytes exceeding the same limit SHALL NOT be encoded or submitted to the embedding provider. An image exactly at the limit SHALL remain eligible subject to all other existing selection checks.

Skipped oversized images SHALL NOT consume the four-image selection allowance or prevent usable text and later eligible images from being processed. The existing candidate lookup bound and overall request-byte bound SHALL remain in effect. Filtering SHALL NOT modify stored objects, refetch source URLs, compress images, or suppress unrelated provider errors. If no usable text or image remains, processing SHALL retain the explicit `missing_source_content` outcome.

#### Scenario: Metadata exceeds the provider image limit
- **WHEN** an otherwise eligible stored image reports 5,242,881 bytes or more
- **THEN** it is skipped with reason `image_too_large` without downloading its body or submitting an embedding request for it

#### Scenario: Retrieved image exceeds the provider image limit
- **WHEN** stored metadata passes the size check but the retrieved image contains more than 5,242,880 bytes
- **THEN** the image is skipped with reason `image_too_large` before encoding or provider submission

#### Scenario: Image is exactly at the size boundary
- **WHEN** an otherwise eligible image contains exactly 5,242,880 bytes and fits the existing request-byte budget
- **THEN** it remains eligible for embedding

#### Scenario: Valid content follows an oversized image
- **WHEN** an article contains text and eligible images alongside one or more oversized images
- **THEN** the text and eligible images remain eligible for embedding and skipped oversized images do not consume the four valid-image slots

#### Scenario: Only oversized images remain
- **WHEN** an article has no usable text and all candidate images exceed the size limit
- **THEN** processing fails explicitly with `missing_source_content` instead of reporting successful empty output

#### Scenario: An eligible input receives another provider error
- **WHEN** an eligible input is rejected by the provider for a reason other than the local oversized-image filtering rule
- **THEN** the existing failure remains observable rather than being swallowed as an oversized-image skip

### Requirement: Rejected optional images do not discard usable article content

Provider-confirmed image decoding, unsupported aspect ratio and image byte/pixel-limit failures SHALL skip the offending optional image and preserve usable text and other images, with a fixed safe skip category. Unrelated HTTP 400 responses, invalid text, authentication, throttling, network failures, provider server failures and invalid provider output SHALL NOT be swallowed as image skips. If all substantive inputs fail or are absent, the article SHALL remain explicitly unavailable.

#### Scenario: Image aspect ratio is unsupported
- **WHEN** the provider rejects one image because of its aspect ratio
- **THEN** the image is skipped and article text and later eligible images remain processable

#### Scenario: Image decoding or pixel count fails
- **WHEN** an image cannot decode or exceeds the provider pixel-decode limit
- **THEN** that image is isolated without source mutation or discarding successful text

#### Scenario: Provider service fails
- **WHEN** a request fails because of authorization, rate limiting, transport or server availability
- **THEN** the operational failure remains visible and retryable rather than counted as an unusable image
