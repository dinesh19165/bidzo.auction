# BIDZO Live Selling Phase 4.3 — Stage 1 Audit

## Scope and method

This is a read-only audit of the existing frontend and backend implementations relevant to the Vendor Live Selling broadcast screen. Backend routes and behavior below were checked against the controller, service, DTOs, security configuration, and LiveKit services—not inferred from route names.

All backend paths below include the `/api` prefix. The LiveKit host and viewer screens currently present in the frontend are for **Live Auction**, not Live Selling.

## A. Frontend LiveKit audit

### Installed frontend stack

From [`package.json`](./package.json):

- React / React DOM: `19.2.8`
- React Router: `7.18.2`
- Vite: `8.2.0`
- TypeScript: `~6.0.2`
- `@livekit/components-react`: `2.9.26`
- `livekit-client`: `2.26.3`

### Existing LiveKit screens and reusable patterns

| Area | Existing implementation | Findings |
|---|---|---|
| Vendor host | [`src/pages/VendorLiveBroadcastPage.tsx`](./src/pages/VendorLiveBroadcastPage.tsx) | Auction broadcast studio. Uses `LiveKitRoom`, local camera preview, microphone/camera toggles, connection state, publishing status, start/reconnect/stop actions, and auction-specific activity. It calls auction APIs, so it is not a Live Selling screen or service. |
| Customer viewer | [`src/components/live/CustomerLiveAuctionPlayer.tsx`](./src/components/live/CustomerLiveAuctionPlayer.tsx) | Auction viewer. Polls auction broadcast status every five seconds, requests a viewer token for eligible statuses, subscribes to the vendor camera, renders audio, supports fullscreen and retry/error states. It also contains auction-specific status and bid UI. |
| Auction API | [`src/api/liveBroadcastApi.ts`](./src/api/liveBroadcastApi.ts) | Uses the shared `fetchJson` client and exposes auction status, start, host/viewer token, reconnect, and stop APIs. These paths must not be used for Live Selling. |
| Live Selling API | [`src/api/liveSellingApi.ts`](./src/api/liveSellingApi.ts) | Uses shared `fetchJson`; currently covers session CRUD/lifecycle, vendor products/variants, and session-product add/update/remove. It has no Live Selling host-token, extension, product-pin, viewer, chat, or SSE client function. |

### Room connection, permissions, publishing and errors

- The auction host obtains backend status, starts the auction broadcast, then requests its host token. It supplies `serverUrl` and `token` to `LiveKitRoom` with `connect`, `audio`, and `video` enabled.
- The host uses `useLocalParticipant` and local camera tracks for preview; camera and microphone controls call `setCameraEnabled` and `setMicrophoneEnabled`.
- Browser permission/device failures are surfaced for denied permissions, missing devices, and busy devices. Toggle exceptions are also shown as user-facing errors. This is frontend browser-media handling, not a backend permission flow.
- Connection callbacks and `useConnectionState` display connected, connecting, reconnecting, and disconnected states. The auction host has an explicit manual reconnect operation that calls the auction reconnect endpoint and requests a fresh host token.
- The customer viewer connects with local audio/video publishing disabled, subscribes to the vendor camera, and renders remote audio with `RoomAudioRenderer`. It handles connection errors and has a retry action; its status/token logic is auction-specific.
- The host has explicit `room.disconnect(true)` and local-track stopping on stop/reconnect. Its room-control child clears the room reference on unmount, while the page-level effect clears polling. There is no explicit page-unmount call to the host's custom disconnect-and-stop routine; the LiveKit component's own unmount behavior is separate. This should be considered when designing and validating Live Selling cleanup.
- The viewer clears its polling interval and retry references on unmount. It does not call Live Selling viewer join/leave endpoints, which do not exist in this auction component.
- Existing loading/error patterns include `SectionShell`, `Card`, `Badge`, `PrimaryButton`, `SecondaryButton`, `ErrorState`, and `SkeletonCard`. The vendor session page already uses the shared `VendorSidebar` and responsive card/form styling. These primitives are reusable; auction bid activity, auction broadcast status types, and auction API calls are not.

## B. Backend Live Selling API audit

### Authentication and response conventions

- [`LiveSellingController`](../bidzo-backend/src/main/java/com/bidzo/auction/controller/LiveSellingController.java) is rooted at `/api`.
- Success responses from JSON controller methods use `ApiResponse` with `success`, `data`, and `message`. Create/add/send operations return HTTP `201`; the other listed JSON operations return HTTP `200`.
- [`SecurityConfig`](../bidzo-backend/src/main/java/com/bidzo/auction/security/SecurityConfig.java) permits GET `/api/live-selling/**` at the security-filter level and requires role `VENDOR` for `/api/vendor/**`. Other non-public routes require authentication.
- Vendor session mutations additionally call service ownership checks: the actor must be an active vendor and own the session. A vendor role by itself does not bypass ownership.
- [`LiveSellingExceptionHandler`](../bidzo-backend/src/main/java/com/bidzo/auction/controller/LiveSellingExceptionHandler.java) maps controller-thrown `IllegalArgumentException` to `400`, except messages containing “not found” map to `404`. `IllegalStateException("Unauthorized")` maps to `401`, `"Forbidden"` to `403`, and other `IllegalStateException`s to `409`. Spring Security filter-level failures are outside this controller advice and are not guaranteed to use the same response envelope.

### Requested endpoint contracts

| Method and URL | Authentication / role | Request | Success response and service behavior | Validation and errors |
|---|---|---|---|---|
| `POST /api/vendor/live-selling/sessions/{sessionId}/start` | Authenticated `VENDOR`; service also requires active vendor and ownership. | No body. | `200 ApiResponse<LiveSellingSessionResponse>`. Calls `LiveSellingServiceImpl.startSession`. A session already `LIVE` is returned unchanged. Otherwise terminal/ending states are rejected; a future scheduled start is rejected. Room creation is ensured, and status is changed through `STARTING` to `LIVE`. The service does not itself require that products exist. | `404` for missing session; `403` for wrong role/owner or inactive vendor; `409` for invalid status, early start, or other state failure. LiveKit service failures are also `IllegalStateException` and therefore normally map to `409`. |
| `POST /api/vendor/live-selling/sessions/{sessionId}/host-token` | Authenticated `VENDOR`; active-vendor and session-ownership checks. | No body. | `200 ApiResponse<LiveKitTokenResponse>`. Calls `generateHostToken`; token response fields are `serverUrl`, `roomName`, `token`, `identity`, and `expiresAt`. The Live Selling service delegates token signing to `LiveKitTokenService`. Host identity is `vendor-<userId>`; the token grants room join, publish, and subscribe. | Requires an existing room name and session status `LIVE` or `STARTING`; otherwise `409`. Missing session is `404`; ownership/role failures are `403`. |
| `POST /api/vendor/live-selling/sessions/{sessionId}/end` | Authenticated `VENDOR`; active-vendor and ownership checks. | No body. | `200 ApiResponse<LiveSellingSessionResponse>`. Calls `endSession` / `terminateSession`. Marks the session ended, clears active viewer rows/count, releases reservations, and asks the room service to revoke participants and delete the room. Already-ended sessions return unchanged. | Missing session `404`; authorization `403`; other state errors `409`. Room deletion exceptions are caught inside termination and do not fail the end response; see risks below. |
| `POST /api/vendor/live-selling/sessions/{sessionId}/extend` | Authenticated `VENDOR`; active-vendor and ownership checks. | No body. | `200 ApiResponse<LiveSellingSessionResponse>`. Calls `extendSession` and returns the updated end times/count. | Only `LIVE` sessions can extend. Maximum two extensions, 15 minutes each, with a 60-minute maximum from start/hard end. State/limit failures map to `409`; missing session `404`; authorization `403`. |
| `GET /api/vendor/live-selling/sessions/{sessionId}` | **Not mapped.** | — | No vendor-scoped get-by-ID route exists. `GET /api/vendor/live-selling/sessions` returns the authenticated vendor's list. The frontend currently finds the requested session in that list before showing details. | A frontend request to the vendor-scoped ID URL has no matching controller mapping. |
| `GET /api/live-selling/sessions/{sessionId}` | Public GET; no controller authentication argument. | No body. | `200 ApiResponse<LiveSellingSessionResponse>`. Calls `getSession`; returns session fields listed below. | Missing session maps to `404`. This is a public, not vendor-owned, read route. |
| `GET /api/live-selling/sessions/{sessionId}/products` | Public GET. | No body. | `200 ApiResponse<List<LiveSellingSessionProductResponse>>`. Calls `getProducts`, returning active session-product records in display order. | The service does not first require that the session exists; an unknown session can yield an empty list rather than a not-found response. |
| `GET /api/live-selling/sessions/{sessionId}/chat?page={page}&size={size}` | Public GET. | Query defaults: `page=0`, `size=100`. | `200 ApiResponse<List<LiveSellingChatResponse>>`, ordered oldest first. Calls `getChat`. | Session must exist (`404`). Negative page is clamped to zero; size is clamped to `1..100`. Hidden/non-visible messages are filtered out. |
| `POST /api/live-selling/sessions/{sessionId}/chat` | Authenticated; service allows `CUSTOMER` and `VENDOR` only. | `LiveSellingChatRequest`: `{ "messageText": string }`. | `201 ApiResponse<LiveSellingChatResponse>`. Calls `sendChat`, persists the message, records an event, and broadcasts SSE event `chat`. Response fields: `id`, `sessionId`, `senderUserId`, `messageText`, `sentAt`. | Session must be `LIVE`; text is required, trimmed, non-empty, and at most 1000 characters. Bad text `400`; missing session `404`; invalid state `409`; unauthenticated `401`; other roles `403`. |
| `GET /api/live-selling/sessions/{sessionId}/stream` | Controller requires an authenticated `User` via `currentUser`, even though the GET security matcher is `permitAll`. No specific user role or session ownership check is made. | No body. | `200 text/event-stream` (`SseEmitter`), not an `ApiResponse`. Calls `LiveSellingRealtimeService.subscribe`. Initial named event is `connected`, with `{ "sessionId": ... }`. | Missing authentication causes controller `401`. The subscription method itself does not validate session existence or status. Native browser `EventSource` cannot attach the frontend's Bearer header; see frontend integration risks. |

### DTO field details

- `LiveSellingSessionResponse`: `id`, `vendorId`, `title`, `description`, `status`, `scheduledStartAt`, `startedAt`, `scheduledEndAt`, `effectiveEndAt`, `hardEndAt`, `endedAt`, `extensionCount`, `viewerCount`, `pinnedSessionProductId`, `roomName`.
- `LiveKitTokenResponse`: `serverUrl`, `roomName`, `token`, `identity`, `expiresAt`.
- `LiveSellingSessionProductResponse`: `id`, `sessionId`, `productId`, `productVariantId`, `livePrice`, `displayOrder`, `pinned`, `active`, `initialAvailableQuantity`, `reservedQuantity`, `soldQuantity`, `remainingQuantity`.
- `LiveSellingChatRequest`: `messageText`; `LiveSellingChatResponse`: `id`, `sessionId`, `senderUserId`, `messageText`, `sentAt`. No sender display name is returned.
- Supporting viewer DTOs: request has `participantIdentity`; response has `sessionId`, `viewerCount`.
- Session product request (for product management): `productId`, `productVariantId`, `livePrice`, optional `displayOrder`.

### Additional viewer and product controls relevant to the broadcast

- `GET /api/live-selling/sessions/{sessionId}/viewers` returns `LiveSellingViewerResponse(sessionId, viewerCount)`.
- `POST /api/live-selling/sessions/{sessionId}/viewers/join` and `/viewers/leave` require an authenticated customer. The service derives identity as `customer-<userId>`; it ignores the request's `participantIdentity`. Join is allowed only while the session is `LIVE`/`STARTING`; leave deactivates the matching viewer row.
- `POST /api/vendor/live-selling/sessions/{sessionId}/products/{sessionProductId}/pin` requires an owned vendor session and a `LIVE`/`STARTING` session. It validates the target is active and belongs to that session, unpins the others, updates the session's pinned ID, and broadcasts `product-pinned`.
- The existing session-product response contains IDs, price, pin state, and inventory counts, but not product name, image, SKU, or variant attributes. Those must be resolved through existing product/variant APIs if the broadcast UI needs them.

## C. Live Selling broadcast capabilities and gaps

| Capability | Existing backend behavior | Frontend / integration finding |
|---|---|---|
| Start scheduled session | `startSession` rejects a scheduled time in the future; otherwise creates/ensures the LiveKit room and transitions to `LIVE`. A DRAFT with no future schedule can also be started by the API. | The current session-detail page requires at least one product before offering Start, but that is a frontend guard, not a backend requirement. Its start action currently changes session status only; it explicitly says host video controls are not part of this dashboard stage. |
| Generate host token / connect host | Host-token endpoint is available only for an owned vendor session in `LIVE` or `STARTING`. Token allows publish and subscribe; identity is `vendor-<id>`. New sessions receive a room name beginning `bidzo-live-selling-<sessionId>`. | No Live Selling host token or LiveKit connection UI exists. Reuse the LiveKit SDK and host UI patterns, but call the Live Selling endpoint and use a distinct page/service contract. |
| Publish camera and microphone | Backend supplies a publish-enabled LiveKit token; it does not access browser devices. | Browser permission handling, local preview, device toggles, publishing status, and permission-denied messaging must be implemented in the Live Selling page. Existing auction patterns are available. |
| Timer / extension / expiry | Session response exposes `effectiveEndAt`, `hardEndAt`, `startedAt`, and `extensionCount`. Initial duration is 30 minutes. Each of at most two extensions adds 15 minutes, with a 60-minute maximum. Scheduler processes expiry every 30 seconds. | Render the countdown from backend `effectiveEndAt`, not a client-owned duration. The current Live Selling frontend API has no extend function. Refresh session state after a successful extension. |
| End / release | Ending deletes the room, revokes participants when possible, marks the session ended, deactivates viewers, and releases reservations. | No Live Selling host UI currently invokes end from a video studio. A failed room deletion is swallowed while session termination continues, so UI success does not prove LiveKit resource deletion succeeded. |
| Pin / switch product | Pin API is available only while `LIVE`/`STARTING`; it broadcasts the pinned product response. Switching is pinning another active session-product row. | Frontend API has no pin call. Product name/image/variant attributes are absent from this response and need a separate lookup. |
| Viewer count | Count is based on active viewer rows. Join/leave update rows and broadcast `viewer-count`. A scheduler deactivates viewers with no update for five minutes. | The broadcast UI can read the count, but the Live Selling customer client must call join/leave and refresh join activity before the stale-viewer timeout. The LiveKit webhook's participant events only recount already-active rows; they do not activate/deactivate viewer rows themselves. |
| Chat | Public history GET and authenticated customer/vendor POST exist. POST broadcasts `chat`. | No Live Selling chat UI/client exists. The message response identifies the sender only by numeric `senderUserId`; display names need another lookup or a backend DTO addition. |
| SSE events | `connected`, `chat`, `product-pinned`, `viewer-count`, and `stock-updated` are explicitly emitted. Payloads are the connected session ID map, chat DTO, session-product DTO, viewer-count DTO/map, and updated product DTO respectively. | `recordEvent` persists lifecycle events but does not automatically emit them through SSE. Start, extend, end, schedule, and cancellation do not currently publish corresponding session-state SSE events. The UI should poll session state for timer/status unless backend behavior is extended. |
| Host disconnect/reconnect | LiveKit webhook updates the room SID on `room_started`; participant joined/left only triggers a recount. There is no Live Selling reconnect endpoint or host-disconnect lifecycle transition. `room_finished` is ignored for Live Selling. | A host may request another host token while status remains `LIVE`, but there is no dedicated recovery action or server-side host-disconnect handling. Add retry/reconnect UI using a fresh host token and monitor session status. |
| Failed connection | LiveKit room and token service failures surface from backend; start does not intentionally mark the session `FAILED` in the shown flow. | Existing auction error/retry UI is not wired to Live Selling. Distinguish LiveKit connection failure from backend session lifecycle failure; do not mark the session ended solely on a client connection error. |
| Resource cleanup | `LiveSellingServiceImpl.terminateSession` attempts LiveKit room deletion and catches `RuntimeException`, then continues ending the session and releasing reservations. | Room cleanup failure is not exposed to the client or retried by the shown Live Selling termination path. Confirm this operational risk with backend owners before treating an ended status as proof that the room was deleted. |

### SSE authentication limitation

The stream route is a GET under the public GET matcher, but the controller still calls `currentUser(authentication)` and rejects a missing user. The frontend's shared API client attaches JWTs as `Authorization: Bearer ...`; native `EventSource` does not permit custom request headers. A Live Selling stream client therefore needs an authenticated `fetch`-based stream reader (using the existing auth-token/client conventions) or a backend-approved authentication change. Do not put the bearer token in a query string.

## D. Proposed Vendor Live Selling broadcast screen

The existing filename [`src/pages/VendorLiveBroadcastPage.tsx`](./src/pages/VendorLiveBroadcastPage.tsx) is already the auction host page. Do not repurpose it. Use a distinct `VendorLiveSellingBroadcastPage.tsx` to isolate the new lifecycle and prevent auction regressions.

Proposed screen composition:

1. **Page/controller** — load the vendor's session list and verify the requested session belongs to the signed-in vendor; load current session/products; manage session refresh, token request, connection state, extension, and end actions.
2. **Broadcast header/session summary** — title, session status, server-derived countdown (`effectiveEndAt`), viewer count, extension count, and Extend/End controls.
3. **LiveKit host panel** — use `LiveKitRoom`, camera preview, connection status, camera/microphone toggles, publishing state, retry/reconnect action, and explicit cleanup. Render starting/connecting/live/reconnecting/ending/ended/failed/permission-denied states distinctly.
4. **Pinned product panel** — resolve product/variant metadata using the existing product APIs, show live price and remaining/reserved/sold values, and pin/switch through the vendor pin endpoint.
5. **Chat panel** — load history, send `messageText`, subscribe to `chat` SSE events, and show clear loading/send/connection errors. Current backend DTO lacks sender display names.
6. **Responsive layout** — reuse `SectionShell`, existing cards/buttons/badges, loading/error components, and `VendorSidebar`; follow the current desktop two-column and mobile stacked card patterns.

The vendor session detail page is the appropriate launch point. Its Start action currently starts the backend session without connecting video. After the session becomes `LIVE`/`STARTING`, show a distinct “Open broadcast studio” link rather than silently making the existing Start action connect media.

## E. Routing and navigation

- [`src/App.tsx`](./src/App.tsx) wraps application routes with `AppRouteGuard`. `/vendor/**` routes require a signed-in user whose `type` is `vendor`; unauthenticated users are sent to login. The vendor KYC completeness check is specifically applied to `/dashboards/vendor` and `/vendor/dashboard`, not to every `/vendor/*` route.
- Existing vendor Live Selling routes are `/vendor/live-selling`, `/vendor/live-selling/create`, `/vendor/live-selling/:sessionId/edit`, and `/vendor/live-selling/:sessionId`.
- [`src/components/layout/VendorSidebar.tsx`](./src/components/layout/VendorSidebar.tsx) already has a responsive Live Selling navigation entry.
- Recommended route: `/vendor/live-selling/:sessionId/broadcast`, rendered by the new distinct Live Selling broadcast page and protected by the existing vendor route guard. Link to it from [`src/pages/VendorLiveSellingSessionPage.tsx`](./src/pages/VendorLiveSellingSessionPage.tsx) only for a session in `LIVE` or `STARTING`. Keep the existing auction broadcast route unchanged.

## F. Expected implementation files and sequence

### Expected frontend files

1. **Create** `src/pages/VendorLiveSellingBroadcastPage.tsx` — broadcast orchestration; do not change the existing auction-named page.
2. **Modify** `src/App.tsx` — add the vendor Live Selling broadcast route.
3. **Modify** `src/pages/VendorLiveSellingSessionPage.tsx` — add the guarded studio navigation action and refresh/detail behavior as needed.
4. **Modify** `src/api/liveSellingApi.ts` — add typed host-token, extend, pin, viewer-count, chat, and authenticated-stream functions using the existing API/auth architecture.
5. **Modify** `src/types/liveSelling.ts` — add token, chat, viewer, and SSE payload types matching backend DTOs.
6. **Create only if useful for separation** focused Live Selling components under `src/components/live-selling/` (for example host room, pinned-product panel, and chat panel). Reuse existing common components rather than introducing a second design system.
7. **Add focused tests** alongside the existing Live Selling tests for token/lifecycle action sequencing, room cleanup, pin/chat state updates, and error/permission states.

No package change is indicated by the audit.

### Suggested implementation sequence

1. Add exact API/type contracts and verify the existing bearer-auth/error conventions.
2. Add the separate route and vendor session ownership/status gate.
3. Implement host-token acquisition and LiveKit room connection/permission/error/unmount cleanup.
4. Add server-derived timer, extend/end controls, and status refresh.
5. Add pinned-product metadata/pin controls and chat history/send/SSE, with polling fallback if the authenticated stream cannot be established.
6. Add focused tests, then run type-check/build and existing Live Selling, Direct Buy, and Live Auction regression suites.

### Main regression risks

- Reusing or changing `VendorLiveBroadcastPage`, `liveBroadcastApi.ts`, auction status types, or auction endpoints could change Live Auction behavior. Keep the Live Selling flow separate.
- Live Selling and auction statuses/API lifecycle differ; do not reuse auction status eligibility logic.
- Existing global vendor route protection is useful, but frontend route checks do not replace backend ownership checks.
- SSE's controller authentication conflicts with native `EventSource` plus Bearer JWT.
- Viewer count can remain stale or inaccurate if the customer flow does not call/refresh viewer join state.
- Product and chat DTOs lack presentation metadata; extra lookups or a backend contract change may be needed.
- Backend currently enforces positive live price but the audited Live Selling service does not enforce that it is at or below regular price. Do not assume the frontend comparison is an authoritative backend rule.
- Session end can succeed from the API perspective even if LiveKit room deletion failed.

## Final validation

- No frontend or backend source files were modified, created, deleted, or renamed during this audit.
- No database migrations were executed.
- No packages were installed or upgraded.
- No build or test commands were run; this was read-only inspection plus the requested report creation.
- The worktree already contained unrelated/pre-existing Phase 4 files and edits before this report was created; they were left untouched. The only file created for this audit is `BIDZO_LIVE_SELLING_PHASE_4_3_AUDIT.md`.

