# BIDZO Live Selling — Phase 5, Stage 1 Customer Audit

**Audit date:** 2026-12-29  
**Scope:** Read-only review of the customer frontend and the backend Live Selling contracts currently present in the worktrees. No source changes are included in this audit.

## Executive summary

- There is **no customer Live Selling page or route**. The customer Live Auction player is implemented for auctions and calls the auction broadcast APIs, not the Live Selling APIs.
- Phase 4 Live Selling has usable public session/product/chat/viewer-count reads, authenticated viewer-token/join/leave/chat/checkout endpoints, and SSE. The frontend API module currently implements only some of these.
- The Live Selling checkout creates a **single product/variant order at the live price** and delegates Razorpay setup/verification to existing payment services. It does not add anything to the customer cart and is not a multi-item checkout.
- The session product contract contains IDs, live price, and stock counters, but no display name, image, regular price, variant label, or seller profile details. These must be obtained from existing product and seller APIs; customer-facing variant metadata is not currently exposed by the audited variant endpoint.
- A LiveKit viewer can be securely made receive-only: the backend viewer grant has `CanPublish(false)` and `CanSubscribe(true)`. No Live Selling customer connection component or viewer registration lifecycle is currently present in the frontend.
- Important implementation gaps/risk areas are delivery eligibility in the Live Selling checkout, viewer heartbeats, SSE recovery/status updates, purchase retry behavior, and the requested Add to Cart behavior.

## 1. Existing customer components and routes

### Customer Live Auction player

- [CustomerLiveAuctionPlayer.tsx](D:/bidzo.auction/src/components/live/CustomerLiveAuctionPlayer.tsx) is the existing customer-facing LiveKit viewer pattern.
- It is embedded in [AuctionDetailPage.tsx](D:/bidzo.auction/src/pages/AuctionDetailPage.tsx) and in the customer auction detail flow in [CustomerVendorExtras.tsx](D:/bidzo.auction/src/pages/extra/CustomerVendorExtras.tsx).
- It polls auction broadcast status every five seconds, gates token requests on a signed-in customer, obtains tokens through `liveBroadcastApi.ts`, and connects using `LiveKitRoom`.
- It renders the remote camera track with `useTracks([Track.Source.Camera], { onlySubscribed: true })` and `VideoTrack`; `RoomAudioRenderer` renders remote audio. `audio`, `video`, and `screen` are all false on `LiveKitRoom`, so it does not request or publish local media.
- It also contains auction-only features (bid notifications and auction status copy). Do not repurpose its auction API calls, `FloatingBidNotifications`, or auction status model for Live Selling.

### Existing Live Selling frontend

- [liveSellingApi.ts](D:/bidzo.auction/src/api/liveSellingApi.ts) already implements:
  - Vendor session creation/management and product pinning.
  - Customer-facing session detail, products, viewer-count, chat history, chat send, and authenticated SSE consumption.
- [liveSelling.ts](D:/bidzo.auction/src/types/liveSelling.ts) has the session, session-product, chat, viewer-count, host-token, and realtime-event types.
- [VendorLiveSellingBroadcastPage.tsx](D:/bidzo.auction/src/pages/VendorLiveSellingBroadcastPage.tsx) and [VendorLiveKitHostControls.tsx](D:/bidzo.auction/src/components/live/VendorLiveKitHostControls.tsx) implement the vendor broadcast/host side. They are not customer viewers.
- [liveSelling.ts](D:/bidzo.auction/src/utils/liveSelling.ts) contains existing vendor-side product eligibility, currency, price/discount, and session helpers.
- `App.tsx` has vendor Live Selling routes, but no customer Live Selling route/page and no customer Live Selling API calls for token, viewer registration, or checkout.

### Customer route guards and authentication

- [App.tsx](D:/bidzo.auction/src/App.tsx) wraps application routes in `AppRouteGuard`. Paths `/customer...` and `/dashboards/customer` require an authenticated `user.type === 'customer'`; unauthenticated customers are sent to `/login` with `role: 'customer'` and a `returnTo`.
- [AuthContext.tsx](D:/bidzo.auction/src/context/AuthContext.tsx) exposes `user` and `authReady`; login resolves the backend role and identifies customer accounts.
- [apiClient.ts](D:/bidzo.auction/src/api/apiClient.ts) supplies the stored bearer token for normal `fetchJson` calls and handles expired/401 sessions. SSE cannot use browser `EventSource` with the bearer header, so the existing `consumeLiveSellingSessionEvents` uses `fetch` and sets `Authorization` explicitly.
- Recommended initial route: `/customer/live-shopping/:sessionId`, inside the existing customer route guard. Preserve the current customer-only login and return-to behavior. The backend discovery GET is public, but viewer tokens, viewer registration, chat send, and checkout require authentication.

### Cart, checkout, Direct Buy, and product detail reuse

- [CustomerCartPage.tsx](D:/bidzo.auction/src/pages/CustomerCartPage.tsx) reuses `useCartContext`, `DeliveryAddressSelector`, `createCartCheckout`, `loadRazorpay`, `verifyRazorpayPayment`, and order navigation. It checks verified address coordinates and delivery availability for each product before checkout.
- [CartContext.tsx](D:/bidzo.auction/src/context/CartContext.tsx) serializes cart adds and exposes `addItem(productId, quantity)`.
- [cartApi.ts](D:/bidzo.auction/src/api/cartApi.ts) uses `/api/cart/items` with `{ productId, quantity }`; its checkout API posts an address and optional offer/coupon to `/api/cart/checkout`.
- [ProductDetailPage.tsx](D:/bidzo.auction/src/pages/ProductDetailPage.tsx), routed at `/product/:id` and `/marketplace/:id`, has working Direct Buy Buy Now and Add to Cart actions. Buy Now initializes the existing flow; Add to Cart calls `useCartContext().addItem`.
- [BuyNowFlowPages.tsx](D:/bidzo.auction/src/pages/extra/BuyNowFlowPages.tsx) reuses the existing address selector, delivery check, order APIs, Razorpay payment API, verification, order-success, and invoice flow.
- [productApi.ts](D:/bidzo.auction/src/api/productApi.ts) exposes public product details/images and `createBuyNowOrder`. Its product types do not include a customer-selectable variants collection.
- The `/customer/product/:id` route renders `CustomerProductPage` in [FlowPages.tsx](D:/bidzo.auction/src/pages/extra/FlowPages.tsx); it displays product basics and placeholder seller/auction links, not the working Buy Now/Add to Cart UI.
- [DeliveryAddressSelector.tsx](D:/bidzo.auction/src/components/checkout/DeliveryAddressSelector.tsx) can be reused to collect an owned address ID and supports adding/selecting addresses. Its existing checkout users separately enforce verified coordinates/delivery coverage.
- [sellerApi.ts](D:/bidzo.auction/src/api/sellerApi.ts) and [PublicSellerController.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/controller/PublicSellerController.java) provide the existing public seller profile lookup at `GET /api/public/sellers/{vendorId}`. Live Selling session details only contain `vendorId`; they do not embed the seller display name/profile.

## 2. Backend API contracts

All successful controller responses except SSE use `ApiResponse<T>`: `{ success, data, message }`. GET access to `/api/live-selling/**` is permitted by [SecurityConfig.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/security/SecurityConfig.java); POST requests require authentication, with customer/vendor role checks in the service where stated. The controller returns `201 Created` for chat POST and checkout POST.

The Live Selling controller has a local exception handler in [LiveSellingExceptionHandler.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/controller/LiveSellingExceptionHandler.java): `IllegalArgumentException` maps to 404 when its message contains “not found”, otherwise 400; `IllegalStateException` maps exact “Unauthorized” to 401, exact “Forbidden” to 403, and other state conflicts to 409. The following endpoint details reflect [LiveSellingController.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/controller/LiveSellingController.java), [LiveSellingService.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/service/LiveSellingService.java), and [LiveSellingServiceImpl.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/service/impl/LiveSellingServiceImpl.java).

### `GET /api/live-selling/sessions`

- **Authentication:** Public; no principal required.
- **Request DTO:** None.
- **Response DTO:** `ApiResponse<List<LiveSellingSessionResponse>>`. Each session contains `id`, `vendorId`, `title`, `description`, `status`, `scheduledStartAt`, `startedAt`, `scheduledEndAt`, `effectiveEndAt`, `hardEndAt`, `endedAt`, `extensionCount`, `viewerCount`, `pinnedSessionProductId`, and `roomName`.
- **Validation/filtering:** `getDiscoverableSessions()` returns only sessions with status `LIVE` or `STARTING`; there is no pagination or future-scheduled list contract.
- **Errors/service:** `LiveSellingService.getDiscoverableSessions()`. No custom endpoint catch/validation.

### `GET /api/live-selling/sessions/{sessionId}`

- **Authentication:** Public.
- **Request DTO:** None.
- **Response DTO:** `ApiResponse<LiveSellingSessionResponse>` with the fields above.
- **Validation/filtering:** `getSession()` requires that the session exists; it does not restrict returned status to live.
- **Errors/service:** `LiveSellingService.getSession(sessionId)`; missing session is an `IllegalArgumentException` and maps to 404.

### `GET /api/live-selling/sessions/{sessionId}/products`

- **Authentication:** Public.
- **Request DTO:** None.
- **Response DTO:** `ApiResponse<List<LiveSellingSessionProductResponse>>`; each entry has `id`, `sessionId`, `productId`, `productVariantId`, `livePrice`, `displayOrder`, `pinned`, `active`, `initialAvailableQuantity`, `reservedQuantity`, `soldQuantity`, and `remainingQuantity`.
- **Validation/filtering:** Results are ordered by display order then ID, and inactive products are omitted. The current method queries by session ID without first requiring a session, so a nonexistent session can return an empty list.
- **Errors/service:** `LiveSellingService.getProducts(sessionId)`. No endpoint-specific validation.

### `GET /api/live-selling/sessions/{sessionId}/viewers`

- **Authentication:** Public.
- **Request DTO:** None.
- **Response DTO:** `ApiResponse<LiveSellingViewerResponse>`: `{ sessionId, viewerCount }`.
- **Validation/filtering:** Counts active registered viewer identities. The count method does not require the session to exist; a missing session can produce a zero count.
- **Errors/service:** `LiveSellingService.getViewerCount(sessionId)`.

### `GET /api/live-selling/sessions/{sessionId}/chat?page={page}&size={size}`

- **Authentication:** Public.
- **Request DTO:** Query parameters; defaults are `page=0`, `size=100`.
- **Response DTO:** `ApiResponse<List<LiveSellingChatResponse>>`; each item has `id`, `sessionId`, `senderUserId`, `messageText`, `sentAt`, and `senderName`.
- **Validation/filtering:** Session must exist; negative page is clamped to zero and size is clamped to 1–100. Messages are fetched oldest-first by `sentAt`, then non-visible messages are filtered out.
- **Errors/service:** `LiveSellingService.getChat(sessionId, page, size)`; missing session maps to 404.

### `POST /api/live-selling/sessions/{sessionId}/viewer-token`

- **Authentication:** Required; service requires the authenticated user to be a customer.
- **Request DTO:** None.
- **Response DTO:** `ApiResponse<LiveKitTokenResponse>`: `serverUrl`, `roomName`, `token`, `identity`, `expiresAt`.
- **Validation:** Session must exist and be `LIVE` or `STARTING`; LiveKit properties must validate. The token is room-scoped and identifies the customer as `customer-{userId}`.
- **Errors/service:** `LiveSellingService.generateViewerToken(sessionId, actorId)`. Invalid/not-live state maps to 409, missing session to 404, wrong role to 403.

### `POST /api/live-selling/sessions/{sessionId}/viewers/join`

- **Authentication:** Required; customer only.
- **Request DTO:** Optional `LiveSellingViewerRequest` with `participantIdentity`. The service currently ignores the supplied identity and always uses `customer-{actorId}`.
- **Response DTO:** `ApiResponse<LiveSellingViewerResponse>`: `{ sessionId, viewerCount }`.
- **Validation:** Session must be `LIVE` or `STARTING`. Repeated registration for the same customer/session reactivates the same identity.
- **Errors/service:** `LiveSellingService.joinViewer(sessionId, actorId, request)`. It records `lastSeenAt`, recalculates count, records a `VIEWER_COUNT_UPDATED` event, and emits a `viewer-count` SSE event.

### `POST /api/live-selling/sessions/{sessionId}/viewers/leave`

- **Authentication:** Required; customer only.
- **Request DTO:** Optional `LiveSellingViewerRequest` with `participantIdentity`, also ignored; the authenticated customer identity is used.
- **Response DTO:** `ApiResponse<LiveSellingViewerResponse>`: `{ sessionId, viewerCount }`.
- **Validation:** Session must exist; the session need not still be live. Leaving an unregistered identity is a no-op before returning the recalculated count.
- **Errors/service:** `LiveSellingService.leaveViewer(sessionId, actorId, request)`; it emits `viewer-count` through the shared count update method.

### `POST /api/live-selling/sessions/{sessionId}/chat`

- **Authentication:** Required; service permits `CUSTOMER` and `VENDOR` roles.
- **Request DTO:** `LiveSellingChatRequest`: `{ messageText }`.
- **Response DTO:** `ApiResponse<LiveSellingChatResponse>` with `id`, `sessionId`, `senderUserId`, `messageText`, `sentAt`, `senderName`.
- **Validation:** Session must be `LIVE`; text is required, trimmed, and limited to 1,000 characters. Chat history and send are not customer-only; vendors may also send.
- **Errors/service:** `LiveSellingService.sendChat(sessionId, actorId, request)`; role/state errors use the common 403/409 handling.

### `GET /api/live-selling/sessions/{sessionId}/stream`

- **Authentication:** Required in practice. The GET URL matches the public GET security matcher, but the controller calls `currentUser(authentication)` before subscribing.
- **Request DTO:** None; bearer token is an HTTP `Authorization` header.
- **Response DTO:** `SseEmitter` with `text/event-stream`, not an `ApiResponse`.
- **Validation:** Authenticated principal must be the application `User`. No session existence check, page cursor, replay cursor, or session-status check is performed by `subscribe`.
- **Errors/service:** Controller calls `LiveSellingRealtimeService.subscribe(sessionId)`. It emits initial `connected` data; see section 4. Emitter send failures remove the emitter; no replay/recovery contract exists.

### `POST /api/live-selling/sessions/{sessionId}/checkout`

- **Authentication:** Required; customer only.
- **Request DTO:** `LiveSellingCheckoutRequest`: `{ sessionProductId, quantity, addressId, idempotencyKey }`.
- **Response DTO:** `LiveSellingCheckoutResponse`: `reservationId`, `orderId`, `orderNumber`, `paymentId`, `razorpayKeyId`, `razorpayOrderId`, `razorpayAmount`, `currency`, `unitPrice`, `totalAmount`, `quantity`, `remainingQuantity`.
- **Validation:** Session must be `LIVE`; all four request fields are required and quantity must be positive. The selected session product must belong to the session and be active; its product must be `DIRECT_BUY` and not `DRAFT`/`DISCONTINUED`; the selected variant and inventory must exist and have adequate quantity; session remaining stock and variant stock must both cover the quantity; address must belong to the customer and customer profile must exist. A reservation is made for 10 minutes.
- **Errors/service:** `LiveSellingService.checkout(sessionId, actorId, request)`. Invalid requests/stock generally map to 400; missing records to 404; non-live state to 409; wrong role to 403.
- **Idempotency caveat:** Repeating a key for the same customer/session returns the existing order/reservation. `toCheckoutResponse` on this replay does not return the original Razorpay key/order/amount (those fields are null); the client must not assume a retry response contains launchable payment details.

## 3. LiveKit customer viewer audit

- **Installed frontend SDKs:** `@livekit/components-react` **2.9.26** and `livekit-client` **2.26.3**, declared in [package.json](D:/bidzo.auction/package.json).
- **Viewer token:** [LiveKitTokenService.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/service/LiveKitTokenService.java) generates identity `customer-{userId}`, room-scoped `RoomJoin(true)` and `RoomName(roomName)`, `CanPublish(false)`, and `CanSubscribe(true)`. `LiveKitTokenResponse` returns server URL, room name, JWT token, identity, and expiry. The default configured token TTL is 300,000 ms (five minutes) in `LiveKitProperties`.
- **Room naming/validation:** Live Selling session creation assigns a backend-generated name `bidzo-live-selling-{sessionId}` (optionally suffixed with a room generation). Viewer-token generation uses the stored session room name and only permits `LIVE`/`STARTING`; token service rejects null session IDs and blank room names, and the grant limits access to that exact room. The viewer request cannot choose room identity or room name.
- **Customer connection today:** No customer Live Selling component exists. The only frontend room connection is the auction-specific `CustomerLiveAuctionPlayer`; it receives auction `serverUrl`/`token`, not Live Selling session credentials.
- **Remote tracks/audio:** Reuse the proven viewer-only rendering pattern: subscribe to remote camera tracks, render with `VideoTrack`, and mount `RoomAudioRenderer` for remote audio. Set local `audio={false}`, `video={false}`, `screen={false}`; rely on the backend `CanPublish(false)` grant as the server-side guarantee that customers cannot publish.
- **Permissions:** A viewer should not call local camera/microphone capture or request device permissions. Remote audio playback may still require a user gesture in browsers that block autoplay.
- **Connection states:** The auction player uses `useConnectionState` and handles `Connected`, `Disconnected`, `Reconnecting`, and `SignalReconnecting`, plus `onConnected`, `onDisconnected`, and `onError`. It has manual status/token retry and polls auction status every five seconds. This is a useful pattern, not a Live Selling implementation.
- **Registration/cleanup:** No Live Selling frontend token/join/leave functions or viewer registration calls exist. Join is not automatic from LiveKit in these APIs. The customer page must request a token, register viewer presence, and call leave on disconnect/unmount. The backend scheduler marks viewers stale after five minutes; `lastSeenAt` only refreshes on join, so a long-running viewer needs a periodic join/heartbeat (or it disappears from the count).
- **Ended/failed:** Live Selling session statuses include `ENDED`, `CANCELLED`, and `FAILED`, but the customer frontend has no status handling. The viewer-token service rejects ended/failed sessions. The current session ending path deletes the room and clears viewer registrations; it does not emit an SSE session-status event.
- **Cleanup:** Auction page deactivation clears its polling interval and uses an active guard for async state updates; unmounting its `LiveKitRoom` closes the room. The new page needs equivalent abort/timer cleanup and an explicit, best-effort viewer leave call without allowing stale async completions to update unmounted UI.

## 4. Chat and SSE realtime contracts

### Chat history and sending

- History is `GET .../chat?page=0&size=100`, ascending by `sentAt`, visible messages only, with a maximum page size of 100.
- Send is `POST .../chat` with `{ "messageText": "..." }`; server trims it and limits it to 1,000 characters.
- Both history and send responses include `senderName`. Customer sender names use the customer profile first/last name, falling back to `Customer`; vendor names use company name, falling back to `Vendor`; missing user falls back to `Customer`; other role falls back to `User`.
- Timestamp field is `sentAt` (`LocalDateTime` in the DTO).
- GET history is public, while send requires an authenticated customer or vendor.

### Actual SSE event names and payloads

Events are sent by `LiveSellingRealtimeService.broadcast(sessionId, eventName, payload)` and serialized as SSE `event:` plus JSON `data:`:

| SSE event name | Payload actually broadcast |
| --- | --- |
| `connected` | `{ sessionId }` |
| `chat` | `LiveSellingChatResponse`: `id`, `sessionId`, `senderUserId`, `messageText`, `sentAt`, `senderName` |
| `product-pinned` | `LiveSellingSessionProductResponse` with session/product/variant IDs, live price, display order, pinned/active flags, and quantities |
| `viewer-count` | Usually `LiveSellingViewerResponse` `{ sessionId, viewerCount }`; stale-viewer cleanup sends a map with the same two keys |
| `stock-updated` | Checkout broadcasts a full `LiveSellingSessionProductResponse`; payment settlement broadcasts a map `{ sessionProductId, reservedQuantity, soldQuantity, remainingQuantity }` |

The payload shape for `stock-updated` is therefore **not uniform**. Consumers should normalize/refresh products instead of assuming one exact shape until the contract is unified.

### Session and product events not broadcast

- The service persists event-log names such as `SESSION_STARTED`, `SESSION_EXTENDED`, `SESSION_ENDED`, `SESSION_AUTO_ENDED`, `SESSION_CANCELLED`, `SESSION_PRODUCT_ADDED`, `SESSION_PRODUCT_UPDATED`, `SESSION_PRODUCT_REMOVED`, `CHAT_MESSAGE`, and `VIEWER_COUNT_UPDATED`.
- These are written to the event table by `recordEvent`; the table currently has no customer-facing history endpoint and those names are **not automatically SSE events**.
- The realtime broadcast currently does not send session status changes. Product pinning is the only product-switch event broadcast (`product-pinned`); product add/update/remove are logged but not broadcast.

### Authentication, reconnect, and recovery

- SSE is authenticated by `Authorization: Bearer <stored token>` in [liveSellingApi.ts](D:/bidzo.auction/src/api/liveSellingApi.ts); it handles 401 through the existing unauthorized handler.
- The current consumer parses `event` and `data` fields but exposes the payload as `unknown`. It throws if the stream closes unexpectedly unless the caller aborted.
- Backend emitters have no timeout (`SseEmitter(0L)`), event IDs, heartbeat/replay, `Last-Event-ID`, or missed-event recovery. The frontend consumer does not reconnect itself. Reconnect and event recovery must be implemented by the caller, using a fresh session/products/chat read to reconcile state.

## 5. Direct Buy, cart, and checkout integration

### Existing purchase pathways

- **Direct Buy Buy Now:** Frontend `createBuyNowOrder()` in [productApi.ts](D:/bidzo.auction/src/api/productApi.ts) posts to `POST /api/products/{productId}/buy-now`. Backend [OrderController.java](D:/bidzo-backend/src/main/java/com/bidzo/auction/controller/OrderController.java) invokes `OrderService.createDirectBuyCheckout`. The request is `DirectBuyCheckoutRequest` (`productId?`, `quantity`, `addressId`, `walletAmountToUse?`, `redeemLoyaltyPoints?`, `offerId?`, `couponCode?`). The service validates customer, Direct Buy product, quantity, owned address, and delivery coverage; calculates offer/loyalty/wallet amounts; creates a standard `Order` and `OrderItem`; and creates Razorpay payment through `PaymentService`.
- **Direct Buy payment:** The existing Buy Now pages use `createRazorpayPayment(orderId)` and `verifyRazorpayPayment(orderId, { razorpayPaymentId, razorpayOrderId, razorpaySignature })` from [paymentApi.ts](D:/bidzo.auction/src/api/paymentApi.ts). The server verifies the Razorpay signature, confirms the order, and only then decrements Direct Buy variant stock. The flow navigates to the existing customer order/success pages.
- **Cart:** Existing add-to-cart is product-ID based (`productId`, `quantity`) and normalizes on current cart entries. Cart checkout is a separate multi-item flow and uses existing address, delivery availability, Razorpay, verification, and order navigation.

### Live Selling checkout is single-item Buy Now only

- `POST /api/live-selling/sessions/{sessionId}/checkout` accepts exactly one `sessionProductId`, one `quantity`, one `addressId`, and one `idempotencyKey`.
- It creates one pending standard `Order` and one `OrderItem` at the **session live price**, reserves Live Selling stock, and calls the existing `PaymentService.createRazorpayPayment`. Successful payment must then use the existing order Razorpay verification endpoint/API.
- On verified payment, `PaymentServiceImpl` decrements the Direct Buy variant inventory and invokes `LiveSellingPaymentSettlementServiceImpl`, which transfers the Live Selling reservation from reserved to sold. The Live Selling `soldQuantity` is not incremented during checkout; it is incremented only on successful payment settlement. This is the right invariant to preserve.
- It does **not** add to the normal cart, accept multiple session products, or implement Add to Cart. Do not present its response as a cart checkout, and do not direct customers to auction order/payment APIs.
- Calling the existing Direct Buy product Buy Now endpoint instead is not equivalent: it chooses a product variant by ID ordering and uses product price/Direct Buy rules, rather than the Live Selling session-product variant and live price. Keep the Live Selling endpoint for its live-price/stock reservation semantics and reuse only the existing payment/verification APIs unless backend architecture is explicitly revised.
- Live Selling checkout currently validates address ownership but does not call the Direct Buy `DeliveryService.requireDeliverable` path. A frontend delivery check can improve UX, but server-side delivery validation is required to enforce the same policy safely.
- Live Selling checkout does not apply Direct Buy offers, loyalty redemption, or wallet payment; it charges `livePrice * quantity` through its current Razorpay-backed order. Do not imply those existing Direct Buy discounts are applied to this endpoint.
- The backend expires reservations after 10 minutes. Session end/cancel releases outstanding reservations; coordinate payment window and reservation expiry with the existing order/payment expiry behavior.
- Retry caveat: idempotent checkout replay can return an existing order but null Razorpay launch credentials. The customer page needs a deliberate recovery path using existing payment APIs, or a backend response contract fix, rather than treating a replay as a new complete checkout response.

### Add to Cart and variants

- **Add to Cart:** Not supported by the current Live Selling checkout endpoint. Existing cart API is product-ID/quantity based and does not take `sessionProductId`, `productVariantId`, or `livePrice`; silently placing a regular-priced product into cart would lose the live offer. The safe initial customer UI should support Live Selling Buy Now only. Enabling live Add to Cart requires an approved backend/cart contract that preserves the chosen session product, variant, live price, stock reservation/expiry, and existing cart checkout semantics.
- **Variant selection:** A Live Selling session product is tied to `productVariantId`, and checkout reserves that exact variant. The session product response does not include variant name/SKU/regular price or image. Existing public `getProductById` returns product metadata but not customer-selectable variant details; the discovered `/api/vendor/products/{productId}/variants` contract is vendor-scoped. The customer should purchase the session product's configured variant, not invent a new variant selection control. If a customer must choose variants, a customer-readable variant contract and compatible checkout/cart behavior are required.
- **Product display:** Enrich product IDs with existing `getProductById` (product name/image/description/regular product price) and use session-product `livePrice`/`remainingQuantity`. Exact variant regular price and variant label remain unavailable to the customer page today.

## 6. Customer Live Shopping UI proposal

Suggested route: `/customer/live-shopping/:sessionId`. The route guard already enforces customer authentication. Reuse existing UI building blocks and keep the Live Selling page separate from auction pages.

### Proposed composition

1. **`CustomerLiveShoppingPage` orchestration**
   - Validate the route session ID.
   - Load session details and active session products; enrich product IDs through the public product API and seller ID through `getPublicSellerById`.
   - Load chat history and viewer count; handle loading, empty, ended/failed, network error, and retry states explicitly.
   - Track a selected/pinned session product, selected customer address, checkout state, and normalized realtime events.
   - Poll session status as a fallback while SSE has no status event or replay/recovery. Reconcile products/chat/count after reconnect.

2. **Live video / viewer subcomponent**
   - Use `getLiveSellingViewerToken`, then `LiveKitRoom` with the returned server URL/token.
   - Show LIVE badge, seller display name/profile, viewer count, and connection status.
   - Render remote camera using the existing auction viewer track pattern and mount `RoomAudioRenderer`.
   - Keep all local publishing disabled; server-issued viewer token has `CanPublish(false)`.
   - Register join after the viewer is admitted, refresh registration before the backend five-minute stale cutoff, and leave on unmount/disconnect.
   - Treat `ENDED`, `CANCELLED`, and `FAILED` as terminal; stop checkout and disconnect video.

3. **Session and seller details**
   - Session title/description and a countdown based on `effectiveEndAt` while live (or scheduled time when applicable).
   - Seller details via the public seller profile API; session DTO has only `vendorId`, not name/avatar/follow state.
   - No seller-follow or session-highlight control should be added: no supporting Live Selling endpoint/DTO was confirmed.

4. **Pinned product and other live products**
   - Use `pinnedSessionProductId` and the `product-pinned` event to select the pinned product; initially load the product array because the event may be missed.
   - Show image/name from product details, regular product price where available, session `livePrice`, computed discount only when regular price is valid, and `remainingQuantity`.
   - Show product list sorted by backend order; allow selecting among session products. Do not fabricate variant names or let the client change a server-configured variant.
   - Provide Buy Now through the existing Live Selling checkout endpoint. Use `DeliveryAddressSelector`, then the existing Razorpay launch/verification APIs and customer order confirmation navigation.
   - Do not enable Add to Cart until the server/cart contract can retain live price and session variant.

5. **Live chat**
   - Initial history from `getLiveSellingChat`; append/refresh on `chat` SSE.
   - Display `senderName`, `messageText`, and localized `sentAt`; submit with `sendLiveSellingChatMessage`.
   - Disable composer for non-live/ended sessions, show send failures, and avoid duplicate optimistic entries when the SSE echo arrives.

6. **Responsive layout and states**
   - Desktop: video and session/product information as primary column, chat as adjacent panel; pinned product/actions remain visible alongside or below video.
   - Mobile: video first, then session/pinned-product details and actions, with chat below.
   - Use explicit session loading, product-empty, chat-empty, connecting, disconnected/reconnecting, ended/failed, API error, address, stock, and payment states.

## 7. Missing functionality and exact files expected to change

### Frontend files for a minimum customer viewer / Buy Now implementation

1. **New** `D:\bidzo.auction\src\pages\CustomerLiveShoppingPage.tsx` — session page, product/chat UI, address and Buy Now orchestration.
2. **New** `D:\bidzo.auction\src\components\live\CustomerLiveKitViewer.tsx` — receive-only room/token lifecycle, video/audio, connection and viewer join/leave cleanup. This can instead be kept local to the page if a separate component is not warranted.
3. `D:\bidzo.auction\src\App.tsx` — import page and add `/customer/live-shopping/:sessionId` route.
4. `D:\bidzo.auction\src\api\liveSellingApi.ts` — add exact wrappers for discovery, viewer token, join, leave, and single-item checkout; current session/products/viewer count/chat/SSE helpers can be reused.
5. `D:\bidzo.auction\src\types\liveSelling.ts` — add viewer token and checkout request/response types, and type/normalize known event payloads where useful.
6. **New focused tests** under `D:\bidzo.auction\tests\` — customer route/auth return path, remote-only viewer configuration/connection/error cleanup, event normalization, checkout request and payment verification outcomes. Follow the repository's existing test style; do not alter auction tests or behavior.

### Existing files/components to reuse unchanged for the minimum page

- `src/components/live/CustomerLiveAuctionPlayer.tsx` — viewer rendering/connection-state pattern only; do not switch it to Live Selling APIs.
- `src/api/apiClient.ts`, `src/context/AuthContext.tsx`, and `AppRouteGuard` — existing bearer authentication and customer route rules.
- `src/api/productApi.ts`, `src/api/sellerApi.ts` — public product and seller display details.
- `src/components/checkout/DeliveryAddressSelector.tsx`, `src/api/deliveryApi.ts` — existing address selection and delivery check UI.
- `src/api/paymentApi.ts`, `src/utils/razorpay.ts`, `src/pages/extra/BuyNowFlowPages.tsx` — standard payment, signature verification, and confirmation patterns.
- `src/context/CartContext.tsx`, `src/api/cartApi.ts`, and `src/pages/CustomerCartPage.tsx` — preserve existing cart behavior; they are not sufficient to represent Live Selling item price/variant.

### Backend changes only if explicitly approved for gaps

- **Server-side delivery verification:** `src/main/java/com/bidzo/auction/service/impl/LiveSellingServiceImpl.java` (and related delivery-service injection/tests) to enforce delivery eligibility for Live Selling checkout.
- **Session status/recovery SSE:** `src/main/java/com/bidzo/auction/service/LiveSellingRealtimeService.java`, `LiveSellingController.java`, and session lifecycle service paths if event replay/status broadcasts are required.
- **Customer variant display/selection:** add a customer-readable product-variant contract/controller and frontend API/type updates; the existing vendor variant controller is not appropriate for customer calls.
- **True Live Selling Add to Cart:** requires an approved backend/cart contract and related service/repository/payment tests. Do not modify the current cart endpoint or invent a request shape in the frontend-only phase.

## 8. Testing strategy for Phase 5 Stage 2

- **Build/type check:** run the frontend TypeScript/Vite build after implementation.
- **Focused frontend tests:** verify customer-only token access and return path; customer viewer never publishes/captures local camera or microphone; rendering handles remote camera/audio and connection states; cleanup aborts polling/SSE and attempts leave; `product-pinned`, `chat`, both viewer-count payload forms, and both `stock-updated` forms do not corrupt state; terminal session states disable checkout.
- **API contract tests/mocks:** assert the implemented paths, methods, exact checkout body, and response parsing against the contracts in section 2. Test 401/403/404/409 and missing/invalid token/payment details.
- **Checkout integration:** test selected session product, quantity, owned address and stock; ensure reservation is not counted as sold before payment; verify Razorpay launch uses returned order ID; only verified payment reaches order confirmation; failed/cancelled/expired payment does not mark sold; idempotent retries recover payment details without duplicate orders.
- **Backend-focused follow-up tests if backend gaps are addressed:** delivery rejection; room/viewer grants and identity; heartbeat expiry; SSE lifecycle/replay; variant stock decrement and live-selling reservation settlement; expiry/session-ending versus in-flight payment.
- **Manual responsive smoke test:** desktop and mobile, unauthenticated redirect/return, live and ended sessions, seller/product enrichment, pinned-product switch, chat history/send, stream reconnect, no-video/audio states, address selection, stock depletion, payment success/cancel/failure. Confirm auction detail/player, existing Buy Now, cart, and auction checkout remain unchanged.

## 9. Risks to existing Direct Buy and Live Auction

- Do not modify `/api/auctions/**`, `liveBroadcastApi.ts`, `CustomerLiveAuctionPlayer.tsx`, `AuctionDetailPage.tsx`, bid notifications, auction order creation, or auction payment flows for the customer Live Selling page.
- Do not use `createAuctionOrder` or auction checkout for Live Selling products.
- Keep Live Selling checkout isolated to its session product and live price, and reuse existing `PaymentService`/Razorpay verification rather than creating a payment integration.
- Preserve the payment-signature invariant: Direct Buy product inventory decrements only after verified payment; Live Selling session `soldQuantity` is settled only after that payment is confirmed.
- Live Selling checkout currently omits server-side delivery coverage verification, unlike Direct Buy. Adding a frontend-only check is not a security/business-rule substitute.
- A Live Selling session can release reservations when it ends while an order/payment may still be pending. A late successful verification can reach settlement with a released reservation; coordinate reservation expiry, order expiration, and payment recovery before rollout.
- Viewer presence expires after five minutes without a join refresh. SSE has no missed-event recovery, and session lifecycle status is not broadcast; stale UI/counts are possible without client heartbeats and polling/reconciliation.
- SSE `stock-updated` has two actual payload shapes; session status/product update/removal event logs are not delivered to customers.
- Product variant metadata and customer Add to Cart are absent. Adding either through frontend-only assumptions could charge the wrong price/variant or lose Live Selling stock protections.
- Customer route integration should be additive so existing `/customer`, `/auction`, and `/product` routing remains intact.

## 10. Audit-only verification

- No application/source files were modified, created, deleted, or renamed by this audit. The only deliverable created is this requested report.
- No database migrations were executed. A Live Selling migration file already exists in the backend worktree; it was only observed, not run.
- No packages were installed or upgraded.
- No existing Direct Buy, cart, payment, order, or Live Auction functionality was changed.
- Existing worktree changes were present in both repositories before this audit (including uncommitted Live Selling implementation files); the report describes the code found in those worktrees and does not claim those pre-existing changes were made by this audit.
- Validation was limited to safe read-only source, package-manifest, and Git status inspection. No build, test, application, or migration command was run.
