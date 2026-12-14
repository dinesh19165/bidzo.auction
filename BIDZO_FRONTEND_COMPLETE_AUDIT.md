# BIDZO Frontend Complete Audit

**Audit date:** 11 December 2026  
**Scope:** Existing frontend source, project configuration and tests, plus a read-only check of the deployed public site and one public API endpoint.  
**Change boundary:** Audit only. No application source, API, or UI was changed. This report is the only requested deliverable.

## Executive summary

- BIDZO is a substantial React/TypeScript single-page application with customer, vendor, admin, and franchise areas. Many customer purchase, account, vendor, and admin workflows have route-level screens and API adapters.
- The production build succeeds and all **63 existing tests pass**. The build still reports a large JavaScript chunk and three ineffective dynamic-import warnings.
- The deployed homepage loaded during inspection. `GET https://api.bidzo.auction/api/home` returned HTTP 200. This confirms only that one public endpoint was reachable; authenticated flows and most backend contracts were not independently exercised.
- Auction screens exist, but real-time auction capabilities are uneven. The primary auction detail screen reads bids and polls auction state; the separate customer “live auction” flow simulates bids and time locally. There is no detected WebSocket, server-sent event, WebRTC, or live-stream implementation.
- Dedicated admin live/upcoming/completed/pending auction screens render “API unavailable” states. A separate admin auction management component contains local state and hard-coded counts.
- The requested live-video auction experience is **not implemented**. Existing optional product-video upload/preview is not a live broadcast feature.
- The uploaded reference image was not available among the files or attachments visible during this audit. Visual comparison against that image is therefore pending; the checklist below uses the stated Royal Blue / Orange / White direction.

## 1. Technology stack and project architecture

| Area | Finding |
|---|---|
| UI framework | React `^19.2.8` and React DOM `^19.2.8` |
| Language | TypeScript `~6.0.2`, React JSX |
| Build/dev server | Vite `^8.2.0`; installed build reported Vite 8.3.4 |
| Routing | React Router DOM `^7.18.2`; `BrowserRouter` and declarative `<Routes>` / `<Route>` in `src/App.tsx` |
| Styling | Tailwind CSS v4 Vite plugin, global CSS, and utility classes |
| UI libraries | Framer Motion, Lucide React, Recharts |
| State | React Context for shared auth/cart/wallet/notifications/wishlist/locale/theme; local component state for most screens. No Redux or app-wide remote-query/cache library found. |
| HTTP | Shared `fetch`-based helpers in `src/api/apiClient.ts`; typed endpoint adapters in `src/api/` |
| Tests | Node test runner through `tsx`; the package exposes only `test:offer-date`, although multiple test files exist. |

### Directory map

- `src/pages/` and `src/pages/extra/`: customer, seller/vendor, admin/franchise, authentication, commerce, auction, and informational route screens. Several large “extra” files aggregate many screens.
- `src/components/`: shared layout, marketplace/product cards, auction forms, checkout, admin shells, forms/upload fields, notifications, and common controls.
- `src/context/`: authentication and shared client state.
- `src/api/`: authentication, marketplace, auctions/bids, orders/payments, wallet, vendor, admin, notification, delivery, media, and other service adapters.
- `src/services/`: Cloudinary upload, auth helper, and product-offer helper.
- `src/hooks/`, `src/utils/`, `src/types/`: one route-state hook, workflow/format/validation helpers, and shared DTO types.
- `public/`: logos/icons, web manifest, and Android download assets.
- `tests/`: utility, API-adapter, and focused UI tests.
- `docs/`: frontend API/developer inventory; `INTEGRATION_REPORT.md` and `INTEGRATION_SUMMARY.md` are earlier integration notes and should not be treated as current backend verification.

### Routing, state, authentication

- `src/main.tsx` mounts `React.StrictMode`, `BrowserRouter`, and `App`.
- `App.tsx` nests the shared providers, global layout, route guard, scroll manager, animation wrapper, and a large declarative route table (the checked-in API inventory counts 286 route declarations).
- `AppRouteGuard` handles customer/vendor/admin/franchise route gating and vendor KYC routing. These are client-side navigation controls, not server authorization.
- Authentication stores the user/token in `localStorage` (`bidzo_user`); reset tokens and the expired vendor-login hint use `sessionStorage`. Requests normally include `Authorization: Bearer …`; an expired token or 401 clears the session and redirects.
- Route declarations include repeated paths. In particular `/vendor/wallet` is declared for two different screen elements; repeated declarations also exist for several admin and vendor paths. Resolve route ownership before reorganizing navigation.

### API, environment, build and deployment

- `apiClient.ts` uses `VITE_API_BASE_URL` when set; otherwise it uses `/api` in development and `https://api.bidzo.auction/api` in production.
- Vite dev and preview proxy `/api` to `http://localhost:8080`. Production cross-origin access depends on backend CORS and deployment configuration.
- Checked-in environment files use Cloudinary settings and the Android APK URL. `VITE_API_BASE_URL` is consumed by code but was not listed in those files. Environment values/secrets were not reproduced in this report.
- `vercel.json` rewrites SPA paths to `index.html`, with exceptions for manifest, icons, APK downloads, and asset links.
- Existing integrations include Razorpay Checkout script loading, Cloudinary image/video upload, Nominatim/OpenStreetMap location lookup/maps, and an external QR image service.
- The checked-in `docs/BIDZO_FRONTEND_API_DOCUMENTATION.md` contains a source-level endpoint catalog. Its endpoint/type descriptions are frontend expectations, not proof that each endpoint exists or matches the deployed backend.

## 2. Customer screen audit

**Status meanings:** **Implemented** = route/UI and relevant frontend flow are present; **Partial** = route/UI exists but is simulated, placeholder, or has integration/verification gaps; **Missing** = no corresponding implementation found. “Implemented” does not mean end-to-end production behavior was verified.

| Screen / workflow | Status | Evidence and caveats |
|---|---|---|
| Welcome / onboarding | Implemented | Welcome and onboarding routes/components exist. No complete onboarding session was run. |
| Login / registration | Implemented | Login/register forms call auth adapters. Login accepts a phone identifier but sends it in the request field named `email`; confirm backend semantics. Vendor registration collects more information than the initial registration DTO submits; later profile/KYC steps cover parts of it. |
| OTP / password reset | Implemented | OTP verify/resend and reset flows are wired to API adapters with local cooldown/validation. Delivery, expiry, and server-side behavior were not verified. |
| Home dashboard | Implemented | Homepage composes API-backed home, category, product, auction, banner, and promotion data. Public home endpoint returned HTTP 200. The live homepage also loaded in browser. |
| Marketplace / product categories | Implemented | Marketplace, category, subcategory, and recommended screens/routes plus product/category adapters exist. |
| Product detail / seller profile | Implemented | Detail screens and product/seller adapters exist; image handling and reviews are included in related flows. |
| Search / filters | Implemented | Text, visual, and voice search wiring exists. Voice/camera paths depend on browser permission and device support; backend results were not verified. |
| Buy Now / checkout / cart | Implemented | Separate Buy Now and cart flows, address selection, order, invoice, and Razorpay adapters exist. Payment and order completion were not exercised. |
| Make Offer / offers | Partial | Customer/vendor/admin offer screens and offer adapters exist; discount eligibility and settlement remain backend-authoritative and were not tested. |
| Wishlist | Implemented | Wishlist page/context and API adapters exist. |
| Auctions listing / upcoming / ended | Implemented | Listing screens call auction APIs and derive effective status from status/time. At audit time, the deployed `/auctions/live` route showed “No auctions found.” |
| Auction detail / countdown / bids | Implemented (REST/polling) | `AuctionDetailPage` reads auction, images, bids and winner data; it refreshes auction/bid state every five seconds and places bids through the bid API. Countdown is derived client-side from timestamps. No push/live transport found. |
| Customer “live auction” / auto-bid | Partial (simulation) | `/customer/auction-live` advances local workflow state and generates a mock bid every five seconds. `/customer/place-bid` uses local flow state; its Auto-bid control is a local boolean, not an auto-bidding API. This is not equivalent to the API-backed bid submission on auction detail. |
| My bids / winning auctions | Partial | Routes and bid/winner API methods exist, but local flow and server-backed auction screens are separate. Verify all account-list screens against authenticated backend data. |
| Orders / tracking / invoices | Implemented / partial by route | Customer order, detail, track, invoice, and delivery flows/routes exist. Order and invoice adapters exist; delivery behavior has multiple flows and requires end-to-end backend checks. |
| Wallet / payments | Implemented / unverified | Customer/vendor/admin wallet adapters and Razorpay payment flows exist. Wallet/payment state was not tested with an account or payment provider. |
| Notifications / messages / reviews / support | Partial | Routes, API adapters, and shared notification context exist. Caller coverage and update/read behavior vary by page; no live chat transport was found. |
| Customer profile / settings / addresses | Implemented / partial | Profile/settings/address screens and APIs exist. Customer address flow has CRUD support; authenticated profile data and preferences were not verified against production. |

## 3. Seller / vendor screen audit

| Screen / workflow | Status | Evidence and caveats |
|---|---|---|
| Seller registration | Implemented | Vendor registration route and auth adapter exist; initial DTO does not include every form field. |
| Seller verification / KYC | Implemented / partial | KYC, document status, upload, and vendor verification screens/adapters exist. Cloudinary configuration and server approval were not tested. The document upload path emits vendor ID and document URL metadata to browser console logs; review/remove or gate these logs. |
| Seller dashboard | Implemented | Dashboard fetches vendor metrics and exposes loading/error handling. |
| Product listing / management | Implemented | Vendor product list/create/edit/delete and product image/video upload UI exist. Cloudinary upload is an external dependency. |
| Auction creation / scheduling | Implemented / partial | Vendor auction creation/edit flows and auction APIs exist. Scheduling is based on listing start/end timestamps; scheduling/approval behavior was not verified against production. |
| Auction management / analytics | Partial | Routes and adapters exist, but real-time management, host assignment, live lots, and broadcast controls are absent. Vendor auction analytics are not the manager live-control experience. |
| Order management | Implemented / partial | Vendor orders and status/schedule/share flows have API integrations and focused tests. Verify the complete status matrix and server permissions. |
| Earnings / settlements / withdrawals | Partial | Revenue, wallet, and withdrawal modules/routes exist; reconcile these separate API surfaces and verify actual settlement data and payout workflows. |
| Seller messages / notifications / reviews / support | Partial | Screens and adapters exist, but no real-time delivery mechanism was found and production behavior was not exercised. |

## 4. Manager / admin screen audit

| Screen / workflow | Status | Evidence and caveats |
|---|---|---|
| Admin dashboard | Partial | Dashboard/API pages and a broad admin route area exist; source presence does not verify every metric/action. |
| Customer / seller management | Partial | Resource/detail and vendor management routes exist. `getVendors()` and `getVendorById()` in `vendorApi.ts` are TODO stubs. |
| Product management / approvals | Partial | Admin product and approval routes exist; verify which routes are connected to resource APIs vs generic or empty views. |
| Auction management | Partial / placeholder | An `AuctionManagementAdminPage` component contains local state, an empty table dataset, and hard-coded KPI counts. Dedicated admin auction live/upcoming/completed/pending/detail/bid-history screens explicitly render API-unavailable states. |
| Live auction operations / lot management | Missing | No working session scheduler, host assignment, lot queue/switcher, broadcast controls, viewer monitor, or live auction chat moderation UI found. |
| Order management | Partial | Admin order listing/detail routes exist, but the detail screen reports unavailable in the relevant admin module. |
| Payment / wallet management | Partial | Admin wallet and payments routes/APIs exist; some screens use sample/static data. Financial operations were not tested. |
| Reports / analytics | Partial | Report routes exist, but `src/api/reportApi.ts` is a TODO; individual report screens may use different service adapters or static data. |
| Settings / roles / CMS | Implemented / partial | Numerous routes, settings forms, permissions, approvals, and CMS modules exist. Confirm each mutation persists to the deployed service. |
| Organization / franchise management | Partial | Many franchise/organization routes exist, while `src/api/organizationApi.ts` is a TODO. Some screens may use a separate franchise API. |

## 5. Existing auction functionality

| Capability | Finding |
|---|---|
| Live / upcoming / ended listing | Present; status is filtered from API auction data. Deployed live listing showed an empty state at audit time. |
| Auction details and product media | Present through auction/product detail APIs and image fallbacks. |
| Countdown | Present as a client-derived countdown from start/end timestamps; no server clock synchronization was found. |
| Bid placement | Present through REST `placeBid()` on the main auction detail screen. A separate customer flow still uses local workflow state. |
| Current highest bid / bid history | Present in API-backed detail flow and refreshed by five-second polling. |
| Real-time bid updates | No WebSocket/SSE connection found. The API-backed detail uses polling; a separate screen synthesizes mock bids locally. |
| Auto bidding | Only a toggle in the local customer bid flow; no auto-bid service/API was found. |
| Winner information | Winner API and winner screens exist for ended auctions; the separate simulated flow resolves local outcomes. |
| Auction video | Auction types include optional video URL fields and product listing forms support optional video upload/preview. No live stream playback/broadcast found. |

## 6. New live-video auction requirement

**Overall: Missing.** No video streaming/signaling library or camera/microphone broadcast workflow was found. Existing product-video upload and generic chat screens do not satisfy these requirements.

| Requirement | Status |
|---|---|
| Manager creates/schedules a live session; assigns host | Missing |
| Host starts/stops, pauses/resumes broadcast | Missing |
| Camera/microphone permission and controls | Missing for broadcast |
| Manager manages lots and switches current lot | Missing |
| Live viewer, bid, and chat moderation monitoring | Missing |
| Customer watches live video and sees host details | Missing |
| Customer sees current lot, current/highest bid, countdown, and upcoming lots in a synchronized session | Missing as one live experience |
| Customer places server-authoritative live bids | Partial: API-backed bid flow exists elsewhere, but not integrated with a live video room |
| Customer enables auto-bidding and uses live auction chat | Missing; local toggle and non-live chat are not equivalent |

Management/backend design decisions required before implementation include the streaming provider/transport, session and host authorization, signaling/broadcast lifecycle, lot/bid event contract, chat moderation and retention, reconnection behavior, and mobile bandwidth/accessibility expectations.

## 7. API integration status

| Area | Source status | Audit finding |
|---|---|---|
| Shared REST client | Implemented | Bearer token handling, JSON/form upload/blob helpers, expiry handling, and API error parsing. No shared retry, token refresh, or request cache layer found. |
| Auth/session | Implemented / unverified | Login, register, OTP, reset, `/auth/me`, role routing, and expiry flows wired. Backend semantics and full role matrix unverified. |
| Marketplace/product/category | Implemented | Multiple page/service call sites. Image URLs are normalized in some views; endpoint availability beyond public home was not confirmed. |
| Auction/bids | Partial | REST adapters and polling exist. No socket/SSE; simulation/auto-bid divergence is material. |
| Orders/checkout/payments | Implemented / unverified | Order, invoice, and Razorpay adapters exist. Must verify provider callbacks and payment verification against authoritative backend state. |
| Notifications/messages | Partial | REST APIs/context present; page coverage varies. No real-time transport found. |
| Vendor/media upload | Implemented / configuration-dependent | Cloudinary upload uses browser-visible environment configuration and an unsigned upload preset. Missing configuration prevents upload; verify preset restrictions with platform owners. |
| Delivery | Implemented in current source | `deliveryApi.ts` has availability-check and radius endpoints. The checked-in API documentation inaccurately describes this file as TODO-only; update that documentation when approved. Other delivery/order/share flows still require production contract testing. |
| Vendor directory | Incomplete | `getVendors()` and `getVendorById()` are unimplemented TODOs. |
| Organization / reports | Incomplete | `getOrganizations()` and `getReports()` are unimplemented TODOs. |
| API runtime | Partially verified | Public `/api/home` returned HTTP 200 / JSON during audit. No authenticated API checks were performed. |

## 8. Testing, responsive behavior and browser observations

- **Production build:** `npm run build` passed (`tsc` and Vite production build).
- **Existing tests:** 63 passed, 0 failed, using the existing TypeScript test files; no package-wide test script is defined.
- **Build warnings:** main JS chunk is **1,585.35 kB minified / 373.89 kB gzip**, above the 500 kB warning threshold. Vite also reports ineffective dynamic imports for `bidApi.ts`, `adminApi.ts`, and `walletApi.ts`.
- **Live site:** homepage and `/auctions/live` loaded. The live auction page displayed its empty state. A narrow browser viewport showed the mobile bottom navigation and install banner.
- **Console:** browser reported warnings for unrecognized `web-share` and `local-network-access` feature policies. No browser console error was observed in the inspected pages.
- **API:** public homepage endpoint returned HTTP 200. No login, bid, checkout, wallet, admin, or upload request was attempted.
- **Coverage limits:** no credentials were supplied; authenticated workflows, every route, cross-browser behavior, tablet/desktop breakpoints, payment callbacks, media permissions, accessibility, and production performance metrics were not tested. Tests are focused source tests, not a full end-to-end suite.

## 9. Bugs and technical issues to resolve or verify

1. **Live-auction divergence:** API-backed auction detail and local simulated “live auction” are distinct flows. The local bid-submit path and auto-bid toggle do not call the real bid API; local mock bids are generated periodically.
2. **Admin auction operations are not ready:** dedicated admin auction views explicitly show unavailable states; a separate admin management component uses hard-coded values and local-only state.
3. **Incomplete APIs:** vendor directory, organization, and report helper functions are TODOs despite related routes/screens.
4. **Duplicate route ownership:** repeated route paths exist; `/vendor/wallet` maps to two different screen components. Confirm intended routes before redesign.
5. **Current site has no visible live listings:** the deployed live-auction route showed “No auctions found” at audit time; verify inventory/business schedule before treating this as a defect.
6. **KYC console output:** vendor ID and uploaded document URL metadata are logged from the document upload path. Avoid exposing customer/vendor document metadata in production console output.
7. **Auth request field mismatch:** phone login is passed through a DTO field named `email`; verify accepted backend identifier formats.
8. **Operational verification gap:** endpoint wrappers and TypeScript types do not prove deployed backend routes/DTOs. The older `docs/BIDZO_FRONTEND_API_DOCUMENTATION.md` also has at least one stale TODO claim for delivery.
9. **Performance:** initial bundle size and ineffective code-splitting warnings may affect load time on mobile networks; no Lighthouse/Web Vitals measurement was run.
10. **Accessibility/consistency:** the app has reusable components and responsive utility classes, but no comprehensive accessibility or design-system consistency audit was run. The reference image was unavailable for comparison.

## 10. Screen-by-screen redesign checklist

Apply the approved Royal Blue / Orange / White system consistently, preserving route behavior and existing API/state flows. The reference image must be supplied/attached for exact visual comparison.

### Customer

- [ ] Welcome / onboarding: establish premium brand introduction, concise benefits, clear buyer/seller entry points, and mobile-first steps.
- [ ] Login / registration / OTP / reset: unify form layout, field hierarchy, password/OTP feedback, loading/error states, and accessible focus/keyboard behavior.
- [ ] Home dashboard: make the Live Auction banner the primary action; clarify categories, featured products, recommendations, and trust signals.
- [ ] Marketplace / category / search / filters: provide scannable category navigation, compact filter controls, sorting, active-filter chips, and loading/empty/error states.
- [ ] Product / seller detail: prioritize media, verified seller, price/availability, delivery details, and sticky mobile Buy Now / Make Offer actions.
- [ ] Offers / cart / checkout / payments: clarify price breakdown, offer validity, address selection, payment status, and recovery from failure without losing cart state.
- [ ] Wishlist: align card actions, availability/status badges, and empty/loading states with marketplace cards.
- [ ] Auction listings / details / live / bids / wins: distinguish Live, Upcoming, and Ended states; emphasize countdown/current bid; make bid confirmation and outbid/win states clear and accessible.
- [ ] Customer live video room (new): keep video, host, active lot, highest bid, countdown, bid controls, chat, and upcoming lots legible on small screens; protect controls from keyboard obstruction.
- [ ] Orders / tracking / invoices: make status timeline, delivery location, invoice, and next action easy to scan.
- [ ] Wallet / payments / transactions: clarify available balance, transaction history, pending vs settled states, and destructive/financial confirmations.
- [ ] Notifications / messages / support: standardize unread state, timestamps, conversation context, support ticket status, and empty/error/loading handling.
- [ ] Profile / settings / addresses / reviews: create a coherent account hub with clear edit/save feedback and consistent form validation.

### Seller / vendor

- [ ] Seller registration / onboarding: separate business identity, store profile, banking, tax, and verification stages with progress and save/resume.
- [ ] Verification / KYC: show document requirements, upload progress, review status, rejection reason, and safe retry affordance.
- [ ] Seller dashboard: prioritize revenue/order/auction KPIs, action-required alerts, and clear paths to product and auction creation.
- [ ] Product listing / management: consistent product table/cards, media previews, status, stock, price, and edit actions.
- [ ] Auction creation / scheduling / management: simplify schedule/product selection and provide clear pending/live/ended states and safe edit rules.
- [ ] Orders / customers: present fulfillment timeline, delivery schedule, contact and packing actions consistently on mobile.
- [ ] Earnings / settlements / withdrawals: distinguish gross sales, fees, available balance, pending settlement, and payout history.
- [ ] Seller messages / notifications / reviews / reports: consolidate account navigation and make status/alerts actionable.

### Manager / admin

- [ ] Admin dashboard: clear operational priorities, trustworthy server-backed KPIs, and consistent navigation.
- [ ] Customer / seller management: searchable/filterable tables, profile context, status and audit actions.
- [ ] Product management / approvals: review queue, media, seller identity, moderation decision and reason.
- [ ] Auction management / approvals: schedule and approval workflows; avoid sample KPI data in production UI.
- [ ] Live video session manager (new): session creation/scheduling, host assignment, preflight camera/mic, start/pause/resume/end, current lot, lot queue, viewers, bids, and moderated chat.
- [ ] Lot management (new): lot order, current/upcoming/closed state, product preview and switching confirmation synchronized with the room.
- [ ] Order / payment / wallet management: consistent status, server-confirmed actions, transaction context and audit trail.
- [ ] Reports / analytics: standard filters, date ranges, totals, empty/error states, and export feedback.
- [ ] Settings / roles / CMS: group settings by task and provide clear permission, save, and publish status.

### Shared visual and interaction foundation

- [ ] Define shared color, typography, spacing, radius, elevation, status, and focus tokens based on the supplied reference.
- [ ] Normalize page headers, navigation, buttons, cards, tables, dialogs, badges, skeletons, empty states, and error states.
- [ ] Verify keyboard navigation, contrast, screen-reader names, reduced motion, touch targets, and mobile viewport behavior.
- [ ] Keep all existing routes, API calls, authentication gates, and transaction rules intact during visual migration; add regression tests before replacing shared primitives.

## 11. Recommended implementation sequence (after management approval)

1. Obtain and review the reference image; confirm design tokens, navigation model, and customer/vendor/admin priority.
2. Freeze baseline behavior with route inventory, representative screenshots, API contract mapping, and regression tests; confirm duplicate route ownership.
3. Reconcile frontend adapters against backend OpenAPI/contracts. Prioritize missing vendor directory, organization/report helpers, and admin auction APIs.
4. Build the shared design system and application shells first, preserving existing route and state boundaries.
5. Redesign customer onboarding, home, marketplace, product, cart, and account surfaces; validate mobile layouts and checkout regressions.
6. Redesign seller onboarding/KYC, dashboard, product/auction management, orders, and earnings.
7. Complete admin resource and auction workflows with server-backed values before applying the new admin visual treatment.
8. Design and approve the live-video technical/session contract, then implement the manager session controls and customer live room as a coordinated feature. Do not treat mock bids or product-video uploads as a substitute.
9. Add end-to-end coverage for role access, bid/order/payment invariants, live session lifecycle, disconnect/reconnect, and mobile media permissions.
10. Run the full build/test suite, responsive/accessibility checks, performance measurement, and staging API/browser validation before production rollout.

**Management approval required before any implementation or source changes.**
