## MODIFIED Requirements

### Requirement: Each API Worker has a fixed responsibility

The API SHALL deploy six Workers with these responsibilities:

- **Edge** SHALL be the only publicly routed API Worker. It SHALL handle CORS preflight, JWT authentication, rate limiting, the image proxy and cacheable responses, and the `ContentEntry` RPC used by the Web application, and SHALL forward every other request to Core or AI with the existing signed edge identity. API-key requests SHALL be forwarded unauthenticated by Edge and authenticated by the receiving Worker, as today. Edge SHALL remain every queue's consumer, the owner of the cron triggers and the Email Routing target, and SHALL forward each queue batch, scheduled event and inbound email unchanged to Core without running a handler itself.
- **AI** SHALL serve the AI routes: `/v1/aigc/summaries`, `/v1/aigc/chat`, `/v1/bookmark/overview`, `/v1/bookmark/outline`, `/v1/bookmark/search`, `/v1/search`, `/v1/recommendations/*`, `/v1/bookmark/vector/refresh`, `/v1/bookmark/preference/refresh`, `/v1/collection/vector/refresh` and `/v1/collection/preference/refresh`, and the `AiEntry` vector RPC. AI SHALL reach the Vector Worker only through a service binding.
- **Core** SHALL serve every other Reader HTTP route, and SHALL run every queue, cron and inbound email handler for the events Edge forwards, and SHALL own every Workflow class and the `VectorPreferenceObject` Durable Object class.
- **Objects** SHALL own the `SlaxJieba` and `SlaxWebSocketServer` Durable Object classes, SHALL keep the retired `ScreenshotBrowser` namespace only behind an inert stub class, and SHALL answer every HTTP request to its own `fetch` with not found.
- **Browser** SHALL continue to own the `SlaxBrowser` Durable Object and SHALL render every browser task, including Content Validation screenshots, in one fixed instance of it. Browser SHALL hold no storage binding: Core SHALL read the HTML it validates and store the returned screenshot.
- **Vector** SHALL serve the semantic retrieval of an untagged `/v1/bookmark/search` as one internal request on its `fetch` handler, reached only through AI's service binding: given a keyword and the authenticated user's identity, it SHALL encode the keyword, query only that user's article vectors and return the candidates with their mean-centered scores. It MUST reject a request that does not carry the edge shared secret, SHALL answer every other request with not found, SHALL have no route or public hostname, and SHALL hold no database, key-value store or Durable Object binding. The call MUST be a `fetch` rather than an RPC method, so it runs in Vector's placement region.

The API SHALL NOT serve `/v1/mcp/*`; requests to it receive the existing not-found response.

One route list SHALL define the AI routes for both Edge forwarding and route generation. Only Edge SHALL have routes or custom domains. HTTP responses, status codes, headers and error envelopes MUST remain unchanged for every route.

#### Scenario: An authenticated Reader request is served
- **WHEN** a client calls a non-AI Reader route with a valid token
- **THEN** Edge authenticates and rate-limits it, forwards it to Core, and the response is unchanged

#### Scenario: A search request is served
- **WHEN** a client calls `/v1/search` or a recommendation route
- **THEN** Edge forwards it to AI and the response is unchanged

#### Scenario: A queue message, cron tick, email or Workflow step runs
- **WHEN** Cloudflare delivers a queue batch, a scheduled event or an inbound email to Edge, or resumes a Workflow instance
- **THEN** Core runs the handler or the Workflow step; Edge only forwards the event and has no Workflow class

#### Scenario: A forwarded queue batch settles its messages
- **WHEN** Core's queue handler acknowledges some messages and retries others
- **THEN** Edge applies the same acknowledgement and retry, with the requested delay, to the delivered batch, and a failure of the forwarded call leaves the batch to the queue's retry policy

#### Scenario: A forwarded email is rejected
- **WHEN** Core rejects an inbound newsletter email
- **THEN** Edge rejects the delivered message with the same reason, and an admission failure in Core fails the delivery

#### Scenario: A WebSocket notification connection is opened
- **WHEN** a client upgrades `/v1/user/messages`
- **THEN** Core authenticates it and hands it to the `SlaxWebSocketServer` object owned by Objects

#### Scenario: An untagged bookmark search reaches Vector
- **WHEN** AI serves an untagged `/v1/bookmark/search`
- **THEN** it obtains the semantic candidates from the Vector Worker through its service binding in one call

#### Scenario: Vector receives an unauthenticated or unknown request
- **WHEN** a request without the edge shared secret, or for another host or path, reaches the Vector Worker
- **THEN** it answers forbidden or not found and performs no embedding or vector query

#### Scenario: The semantic call runs in Vector's region
- **WHEN** AI calls the Vector Worker through its service binding
- **THEN** the call is a `fetch`, so the handler executes in Vector's placement region

#### Scenario: Content Validation requests a screenshot
- **WHEN** Content Validation needs a screenshot of stored HTML
- **THEN** Core reads the HTML, Browser renders it in the single `SlaxBrowser` instance and returns the JPEG, and Core stores it

#### Scenario: The retired screenshot namespace is called
- **WHEN** a request reaches the `ScreenshotBrowser` namespace in Objects
- **THEN** the stub answers with the retired-object response and starts no browser
