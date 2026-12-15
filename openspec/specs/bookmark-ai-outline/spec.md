# bookmark-ai-outline Specification

## Purpose
Defines what outline/summary generation asks the model for and the guarantee that the API delivers that output to clients and storage unchanged.

## Requirements

### Requirement: Outline and summary generation asks for markdown

The prompt used for outline/summary generation MUST ask the model for the markdown list itself and MUST NOT ask it to wrap that markdown in JSON, a code fence, or any other envelope. The existing markdown requirements (syntax limited to headings and list items, anchor links, language, nesting depth, source excerpts) stay in place.

#### Scenario: Prompt requests markdown only

- **WHEN** the generation prompt is inspected
- **THEN** it contains the markdown-only syntax requirement and contains no JSON output instruction and no `content` envelope

#### Scenario: Regeneration after the change

- **WHEN** an outline or summary is generated after this change
- **THEN** the model is asked for markdown directly, with no format step for the server to undo

### Requirement: The API forwards the model's markdown unchanged

The API MUST NOT add, remove, or reinterpret formatting on AI outline/summary content. What the model produces is what clients receive and what is persisted: the `POST /v1/aigc/summaries` stream and its cached response, `GET /v1/bookmark/summaries`, the `outline` field of the bookmark detail trace, and the `outline` payload of `POST /v1/bookmark/outline`.

#### Scenario: Streamed content passes through

- **WHEN** a summary or outline is generated and streamed
- **THEN** the client receives the model's output, with no added envelope and no removed content

#### Scenario: Persisted content equals the delivered content

- **WHEN** a generated outline or summary is persisted
- **THEN** the stored value is the same markdown the client received

### Requirement: Existing transport and access contracts are preserved

The change SHALL NOT alter endpoint paths, request shapes, response content types, stream frame shapes, or bookmark AI access rules. Outline streams keep emitting `{"type":"progress","data":{"outline":"<markdown>"}}` frames followed by `{"type":"progress","data":{"done":true}}`, and read-only visitors keep receiving the owner's outline without generating new content.

#### Scenario: Outline frame shape is unchanged

- **WHEN** `POST /v1/bookmark/outline` serves a cached or newly generated outline
- **THEN** the emitted frames keep the existing shape, with the `outline` value carrying the model's markdown

#### Scenario: Access rules are unchanged

- **WHEN** a caller without generation rights requests an outline or summary
- **THEN** the existing access resolution still applies, with no new generation and no change to what such a caller may read

### Requirement: Only completed, non-empty generations are cached

Outline and summary generation SHALL persist content only when the model stream completes without error and the generated text is non-empty after trimming whitespace. A provider failure, a timeout, a client cancellation or an empty response MUST NOT create or overwrite the stored outline/summary. A stored row whose content is empty or whitespace-only MUST be treated as absent: `POST /v1/aigc/summaries` and the owner path of `POST /v1/bookmark/outline` generate instead of returning it, `GET /v1/bookmark/summaries` omits it, and the owner outline served to read-only viewers and in the bookmark detail trace is not served from it. The client-visible stream on failure, the endpoint shapes and the frame shapes are unchanged.

#### Scenario: Provider fails before producing text

- **WHEN** a summary generation fails before the model streams any text
- **THEN** the client still receives the error text and a closed stream, and no stored summary is created or changed

#### Scenario: Provider fails after partial output

- **WHEN** a summary or outline generation fails after streaming part of the outline
- **THEN** the partial outline is streamed but not persisted

#### Scenario: Client cancels the stream

- **WHEN** the client stops reading the summary stream before generation finishes
- **THEN** no stored summary is created or changed

#### Scenario: Completed generation

- **WHEN** a generation completes with non-empty text
- **THEN** the stored summary equals the text the client received

#### Scenario: Stored empty row from an earlier failure

- **WHEN** a summary is requested without force and the stored row for that bookmark, user and language is empty
- **THEN** the API generates a new summary and the next completed generation replaces the empty row

#### Scenario: Empty rows are not listed

- **WHEN** `GET /v1/bookmark/summaries` finds only empty rows for the bookmark
- **THEN** it returns an empty list, so the client requests a new generation

### Requirement: A summary stream whose client has left ends without service-error logs

When the client stops reading the `POST /v1/aigc/summaries` response, the response stream rejects further writes. The API SHALL treat that as the end of the generation: it MUST NOT write failure text to the rejected stream, MUST NOT close that stream again, and MUST NOT report the departure at error level. The departure SHALL be reported once at warning level, with the request's Ray ID when available, and the provider client SHALL pass a closed-response write failure to its caller without logging it as a provider failure or wrapping it as one. A failed write of failure text and a failed terminal close SHALL also be reported at warning level, because they mean the response can no longer be delivered. A provider failure on a stream the client is still reading SHALL remain an error-level log with its diagnostic fields, SHALL still write the failure text and close the stream, and an interrupted stream SHALL NOT store a summary.

#### Scenario: Client leaves mid-stream

- **WHEN** the client stops reading while the summary is streaming
- **THEN** generation stops, nothing is stored, and the request produces one warning instead of error-level logs

#### Scenario: Client leaves before the stream is closed

- **WHEN** generation completes and the client has already gone before the terminal close
- **THEN** the complete summary is stored and the failed close is reported as a warning, not as a service failure

#### Scenario: Provider fails on a live stream

- **WHEN** the model call fails while the client is still reading
- **THEN** the failure text is written, the stream is closed, and the failure is logged once at error level with its provider diagnostic fields
