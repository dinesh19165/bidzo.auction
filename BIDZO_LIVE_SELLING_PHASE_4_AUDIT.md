# BIDZO Live Selling - Phase 4 Frontend Audit

**Audit date:** 28 December 2026
**Scope:** Existing frontend under `D:\bidzo.auction` and read-only inspection of the completed Live Selling backend under `D:\bidzo-backend`
**Change boundary:** No frontend or backend code was changed. This report is the Step 1 deliverable.

## 1. Executive summary

- The existing frontend is a React 19 + TypeScript single-page application built with Vite 8 and React Router 7.
- Styling uses Tailwind CSS v4, global CSS variables, Framer Motion, Lucide icons, and Recharts.
- Authentication is a client-side React context backed by `bidzo_user` in `localStorage`; API requests use the shared `fetchJson`, upload, PDF, blob, and token helpers in `src/api/apiClient.ts`.
- The frontend has established customer, vendor, admin, and franchise route areas, plus reusable LiveKit components for the existing live-auction flow.
- LiveKit dependencies are already present: `livekit-client` and `@livekit/components-react`.
- Existing LiveKit integration is for live auctions, not Live Selling: `src/pages/VendorLiveBroadcastPage.tsx`, `src/components/live/CustomerLiveAuctionPlayer.tsx`, and `src/api/liveBroadcastApi.ts`.
- The backend already exposes the Phase 4 Live Selling REST, SSE, and LiveKit contracts. The frontend has no Live Selling API adapter or Live Selling routes/screens yet.
- Phase 4 should be added as focused modules and routes, reusing existing auth, cart/checkout, Razorpay, address, direct-buy, button/card/shell, and vendor-navigation patterns.

## 2. Frontend project

| Area | Finding |
|---|---|
| Project root | `D:\bidzo.auction` |
| Framework | React `19.2.8`, React DOM `19.2.8` |
| Language | TypeScript `~6.0.2` |
| Build/dev server | Vite `8.2.0` with `@vitejs/plugin-react` `^6.0.5` |
| Routing | React Router DOM `^7.18.2`; `BrowserRouter`, declarative `Routes`, `Route`, and `Navigate` |
| Styling | Tailwind CSS v4 with `@tailwindcss/vite`, utility classes, global CSS variables, and responsive breakpoints |
| Motion/icons/charts | Framer Motion `12.43.0`, Lucide React `1.28.0`, Recharts `3.10.1` |
| LiveKit | `livekit-client` `2.26.3`, `@livekit/components-react` `2.9.26` |

Entry points and core configuration:

- `src/main.tsx`: mounts React, `BrowserRouter`, and `App`.
- `src/App.tsx`: shared providers, route guard, route scroll handling, layout, and the main route table.
- `vite.config.ts`: Vite React/Tailwind plugins and `/api` proxy to `http://localhost:8080` for dev/preview.
- `package.json`: `npm run dev`, `npm run build`, `npm run preview`, and a single named test script; tests are spread across `tests/`.

## 3. Routing structure

Routing is centralized in `src/App.tsx`. It includes public, customer, vendor, admin, franchise, delivery, wallet, chat, and support areas.

Relevant customer route groups:

- Marketplace: `/marketplace`, `/product/:id`, `/marketplace/:id`
- Auctions: `/auctions`, `/auctions/:id`
- Customer auction flows: `/customer/auctions`, `/customer/auctions/:id`, `/customer/auctions/live`, `/customer/auctions/upcoming`
- Cart and checkout: `/customer/cart`, `/customer/checkout`, `/customer/address`, `/customer/shipping`, `/customer/payment`, `/customer/order-success`
- Buy Now: `/customer/buynow-confirm`, `/customer/buynow-payment`, `/customer/buynow-success`, `/customer/buynow-invoice`

Relevant vendor route groups:

- Dashboard: `/dashboards/vendor`, `/vendor/dashboard`
- Products: `/vendor/products`, `/vendor/create-product-wizard`, `/vendor/edit-product-wizard/:id`
- Auctions: `/vendor/auction-analytics`, `/vendor/auction-analytics/:auctionId`
- Existing LiveKit auction broadcast: `/vendor/auctions/:auctionId/live-broadcast`
- Orders, inventory, offers, advertisements, wallet, and support routes are also under `/vendor/*`.

Admin Live Selling routes do not exist yet. Admin Live Selling may initially be integrated through a dedicated `/admin/live-selling/*` route group or the existing admin shell pattern.

The route guard distinguishes customer, vendor, admin/franchise, and delivery/support roles. Vendor dashboard routes also perform a KYC verification check before rendering.

## 4. Authentication and JWT handling

- `src/context/AuthContext.tsx` owns login, registration, logout, and the current user.
- `bidzo_user` in `localStorage` stores the user object and JWT.
- A secondary `bidzo_vendor_profile_id` key stores the vendor profile ID.
- Password-reset state uses `sessionStorage`.
- `src/api/apiClient.ts` extracts the token from several supported response shapes, rejects expired JWTs, adds `Authorization: Bearer <token>`, and handles 401/403 responses.
- A 401 clears the session and redirects by role: customer/support/delivery to `/login`, admin/franchise to `/admin/login`.
- `AppRouteGuard` provides navigation protection, while backend authorization remains authoritative.
- Vendor APIs can also use the stored vendor profile ID through `src/api/authApi.ts`.

## 5. API client architecture

The frontend uses `fetch` wrappers rather than Axios or a query library:

- `fetchJson`: authenticated JSON requests with JWT, expiry, 401/403, and API error handling.
- `fetchJsonWithToken`: token-explicit JSON requests.
- `uploadFormData`: multipart uploads.
- `fetchAuthenticatedPdf` and `fetchBlob`: file responses.
- `getApiUrl`: base URL normalization.
- `ApiError`: status-bearing errors.

API behavior:

- Development uses `/api` and Vite proxies it to `http://localhost:8080`.
- Production uses `https://api.bidzo.auction/api` unless `VITE_API_BASE_URL` is set.
- Domain API modules are in `src/api/`.
- Existing backend response shape is generally `{ success, data, message }`, represented by `ApiResponse<T>` in `src/types/index.ts`.
- Live Selling can follow the existing `liveBroadcastApi.ts` pattern: unwrap `ApiResponse<T>`, check `success/data`, and throw the backend message or a focused fallback.

## 6. Existing vendor dashboard

- `src/pages/VendorDashboardPage.tsx` loads dashboard metrics and recent activity.
- `src/components/layout/VendorSidebar.tsx` is the existing responsive vendor navigation shell.
- Vendor UI patterns include:
  - desktop collapsible sidebar and mobile drawer;
  - Tailwind light-surface cards;
  - loading/error/empty state components;
  - vendor product forms and tables;
  - vendor auction analytics and detail pages.
- Phase 4 should add a Live Selling entry to `VendorSidebar` and routes for dashboard/list/create/edit/live control rather than creating a separate vendor shell.

## 7. Existing customer application

The customer application is primarily under `/` and `/customer/*`:

- shared public layout and marketplace pages;
- authenticated customer dashboard and account pages;
- marketplace/search/category/product/seller screens;
- cart, address, shipping, checkout, order, invoice, review, wallet, and transaction screens;
- auction listings and auction detail/bidding screens.

Customer route protection is handled by `AppRouteGuard` and API authorization remains server-controlled.

## 8. Existing Direct Buy product and checkout flows

Direct Buy is implemented with REST-backed product and purchase flows:

- `src/api/vendorProductApi.ts` defines `sellingType: DIRECT_BUY | AUCTION | string | null` and loads vendor products.
- `src/api/productApi.ts` loads public product detail and creates Buy Now orders.
- `src/api/cartApi.ts` provides cart get/add/update/remove and `/api/cart/checkout`.
- `src/pages/extra/BuyNowFlowPages.tsx` contains the Buy Now confirmation, payment, success, and invoice screens.
- `src/pages/CustomerCartPage.tsx` provides the existing cart experience.
- `src/components/checkout/DeliveryAddressSelector.tsx` provides saved-address selection.
- `src/components/delivery/DeliveryAvailabilityCheck.tsx` provides delivery validation.
- `src/api/paymentApi.ts` creates and verifies Razorpay payments.
- `src/utils/razorpay.ts` loads the Razorpay Checkout script and exposes typed Checkout options.

The Live Selling checkout backend returns an existing-order-style Razorpay payload, reservation, and stock quantities. The customer module should reuse the existing address and Razorpay flow patterns rather than reimplementing general order/payment business rules.

## 9. Existing Live Auction screens

Live auction auction functionality is separate from Live Selling:

- public/upcoming/live listing: `src/pages/AuctionsPage.tsx`
- detail and bid polling: `src/pages/AuctionDetailPage.tsx`
- vendor LiveKit broadcast: `src/pages/VendorLiveBroadcastPage.tsx`
- customer LiveKit player: `src/components/live/CustomerLiveAuctionPlayer.tsx`
- shared LiveKit state helpers: `src/components/live/vendorLiveBroadcastState.ts`, `src/components/live/customerLiveAuctionPlayerState.ts`
- auction token/status API: `src/api/liveBroadcastApi.ts`

The auction host and viewer components demonstrate the correct existing LiveKit integration patterns:

- LiveKitRoom credentials come from backend token endpoints.
- host and viewer use separate authorization paths.
- host controls camera and microphone.
- customer subscribes to remote camera tracks and renders audio.
- connection, reconnect, media permission, and token errors are surfaced in the UI.
- auction status polling and viewer token eligibility are handled in frontend state helpers.

These components should be reused as implementation references, not substituted for Live Selling because their API path and state model are auction-specific.

## 10. Live Selling backend contract found

The backend controller exposes the following customer, vendor, and admin endpoints.

### Customer endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/live-selling/sessions` | Discover sessions |
| GET | `/api/live-selling/sessions/{sessionId}` | Session details |
| GET | `/api/live-selling/sessions/{sessionId}/products` | Session product list |
| GET | `/api/live-selling/sessions/{sessionId}/viewers` | Viewer count |
| GET | `/api/live-selling/sessions/{sessionId}/chat?page=0&size=100` | Chat history |
| GET | `/api/live-selling/sessions/{sessionId}/stream` | SSE stream |
| POST | `/api/live-selling/sessions/{sessionId}/viewer-token` | LiveKit viewer token |
| POST | `/api/live-selling/sessions/{sessionId}/viewers/join` | Join viewer tracking |
| POST | `/api/live-selling/sessions/{sessionId}/viewers/leave` | Leave viewer tracking |
| POST | `/api/live-selling/sessions/{sessionId}/chat` | Send chat |
| POST | `/api/live-selling/sessions/{sessionId}/checkout` | Create stock reservation/order/payment |

### Vendor endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/vendor/live-selling/sessions` | Create |
| PUT | `/api/vendor/live-selling/sessions/{sessionId}` | Update |
| GET | `/api/vendor/live-selling/sessions` | Vendor session list |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/schedule` | Schedule |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/start` | Start |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/extend` | Extend |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/end` | End |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/cancel` | Cancel |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/products` | Add session product |
| PUT | `/api/vendor/live-selling/sessions/{sessionId}/products/{sessionProductId}` | Update session product |
| DELETE | `/api/vendor/live-selling/sessions/{sessionId}/products/{sessionProductId}` | Remove session product |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/products/{sessionProductId}/pin` | Pin/switch product |
| POST | `/api/vendor/live-selling/sessions/{sessionId}/host-token` | LiveKit host token |

### Admin endpoint

- `GET /api/admin/live-selling/sessions`
- Backend authorization permits super and franchise admins.

### Response conventions

The backend wraps data using `ApiResponse(success, data, message)`. Main DTOs found:

- `LiveSellingSessionResponse`: status, schedule/start/end timestamps, extension count, viewer count, pinned product ID, and room name.
- `LiveSellingSessionRequest`: `title`, `description`, `scheduledStartAt`.
- `LiveSellingSessionProductRequest`: `productId`, optional `productVariantId`, `livePrice`, `displayOrder`.
- `LiveSellingSessionProductResponse`: session/product IDs, price, pinned/active state, initial/reserved/sold/remaining quantities.
- `LiveSellingChatRequest/Response`: message text and sender/timestamp metadata.
- `LiveSellingViewerResponse`: session ID and viewer count.
- `LiveSellingCheckoutRequest`: `sessionProductId`, `quantity`, `addressId`, `idempotencyKey`.
- `LiveSellingCheckoutResponse`: reservation, order/payment/Razorpay identifiers, amount/currency, unit/total price, quantity, and remaining quantity.
- `LiveKitTokenResponse`: `serverUrl`, `roomName`, `token`, `identity`, `expiresAt`.

Session statuses are `DRAFT`, `SCHEDULED`, `STARTING`, `LIVE`, `ENDING`, `ENDED`, `CANCELLED`, and `FAILED`.

## 11. Live Selling realtime contract

The backend provides SSE at:

`/api/live-selling/sessions/{sessionId}/stream`

It sends:

- `connected`
- `product-pinned`
- `chat`
- `stock-updated`
- `viewer-count`

The frontend currently has no `EventSource` or SSE integration. Live Selling should add a dedicated SSE hook/service that:

- adds the JWT consistently with the existing deployment/CORS pattern (or verify a backend-supported cookie/header strategy);
- handles reconnect and tab lifecycle;
- closes on leave/unmount;
- merges each event into session, product, chat, stock, and viewer state;
- does not treat the stream as the sole source of truth; REST session/product/chat endpoints remain available for initial loading and recovery.

Event shapes include full session-product DTOs for pin/stock events and lightweight viewer-count objects.

## 12. Direct Buy filtering and authority

The backend Live Selling service rejects:

- products not owned by the vendor;
- products whose `sellingType` is not `DIRECT_BUY`;
- draft or discontinued products.

Therefore the frontend must:

- select from the vendor’s existing Direct Buy product API data;
- filter out auction products and unavailable products as a UX aid;
- never include an AUCTION product in a Live Selling add-product request;
- rely on backend validation and display returned errors rather than duplicating business policy.

## 13. Existing UI components and design system

Reusable frontend patterns include:

- `src/components/common/Buttons.tsx`: primary/secondary/button variants
- `src/components/common/Card.tsx`: light-surface cards
- `src/components/common/Shell.tsx`: large shell/card composition
- `src/components/common/Feedback.tsx`: shared feedback patterns
- `src/components/common/PageState.tsx`: loading/error/empty states
- `src/components/loading/LoadingComponents.tsx`: skeleton and error states
- `src/components/SectionShell.tsx`: common section layout
- `src/components/Layout.tsx`: customer/public layout
- `src/components/layout/VendorSidebar.tsx`: vendor navigation
- `src/components/forms/FormComponents.tsx`: form controls
- `src/components/live/*`: LiveKit and live-auction UI patterns
- `src/components/checkout/*`: address and checkout UI
- `src/index.css`: theme variables, vendor dashboard classes, responsive auction layout classes

The app has mixed layout conventions (some dark live surfaces, many light vendor/customer surfaces). Phase 4 should preserve the existing light dashboard conventions for management screens and reuse the live dark video surface conventions already used for auctions.

## 14. Existing tests and test conventions

Relevant existing tests include:

- `tests/vendorLiveBroadcastRetry.test.ts`
- `tests/customerLiveAuctionPlayer.test.ts`
- `tests/auctionPaymentState.test.ts`
- `tests/buyNowQuantity.test.ts`
- `tests/cartQuantity.test.ts`
- `tests/deliverySharePage.test.tsx`
- `tests/vendorOrderSchedule.test.tsx`

The Live Selling implementation should add focused tests for:

- API response adapters and status normalization;
- authorization and route guards;
- Direct Buy filtering;
- Live Selling SSE event handling;
- LiveKit host/viewer state;
- checkout payloads and idempotency;
- stock/pinning/viewer state updates;
- mobile and desktop layout behavior where practical.

## 15. Audit findings and implementation risks

1. No frontend Live Selling module or route exists.
2. No frontend Live Selling API adapter exists.
3. No frontend SSE client exists.
4. Existing LiveKit auction components are reusable in structure but must not be reused with auction endpoint paths.
5. The backend SSE stream requires authenticated subscription; the frontend EventSource implementation must match the existing JWT/CORS deployment configuration.
6. SSE events provide partial or full stock updates. The UI should refresh REST state after uncertain/reconnection sequences.
7. Viewer join/leave heartbeat/lifecycle is backend-observed and will need correct mount/unmount cleanup.
8. Live Selling checkout must include address, quantity, reservation, idempotency, and the existing Razorpay verification flow.
9. Session timer values come from backend timestamps and status. The frontend should derive countdown display only and keep backend state authoritative.
10. Host LiveKit and customer LiveKit flows require separate permissions and token endpoints.
11. Existing Direct Buy and Live Auction behavior must remain unchanged.
12. Admin Live Selling may need only a session listing screen first, because the backend currently exposes one admin endpoint.

## 16. Recommended route and module boundaries

The implementation stage can use focused modules without creating a parallel application:

- `src/api/liveSellingApi.ts`
- `src/types/liveSelling.ts` if needed
- `src/hooks/useLiveSellingStream.ts`
- `src/pages/vendor/VendorLiveSellingPage.tsx`
- `src/pages/vendor/VendorLiveSellingSessionPage.tsx`
- `src/pages/LiveSellingPage.tsx` or `src/pages/LiveSellingSessionPage.tsx`
- shared Live Selling components under `src/components/live-selling/`

Suggested route ownership:

- customer: `/live-selling`, `/live-selling/:sessionId`
- vendor: `/vendor/live-selling`, `/vendor/live-selling/create`, `/vendor/live-selling/:sessionId`, `/vendor/live-selling/:sessionId/live`
- admin: `/admin/live-selling`

Final route names should be confirmed during implementation, because the route guard and vendor sidebar patterns already reserve `/vendor/*` and `/customer/*` namespaces.

## 17. Step 1 conclusion

Step 1 is complete. The frontend project and backend Live Selling contracts have been identified, and no source files or database configuration were changed.

Implementation is recommended to begin in stages:

1. add Live Selling types and API/SSE adapters;
2. add vendor session list/create/edit/schedule/cancel flows;
3. add vendor LiveKit control and pinned-product/stock/chat metrics;
4. add customer listing/detail/live-stream/chat/purchase flows;
5. add admin listing;
6. run focused tests and regression checks.

No Phase 2–5 implementation is included in this report. Approval is required before frontend code changes.
