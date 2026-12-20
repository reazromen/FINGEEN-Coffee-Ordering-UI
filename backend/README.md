# FINGEEN bKash Payment API

This service is the server-side payment boundary for the coffee ordering UI. It uses bKash's current Tokenized Checkout Without Agreement API (v2).

## Current bKash flow

1. The browser submits product IDs and options, not a trusted price.
2. The server validates the items against its own catalogue and calculates the BDT total.
3. The server creates a bKash payment and redirects the browser to the returned `bKashURL`.
4. The customer enters wallet number, OTP and PIN directly on the bKash-hosted page. FINGEEN never collects these credentials.
5. bKash calls the configured callback. The server executes the payment; if Execute times out, it queries the payment status.
6. The order is marked paid only when bKash returns `transactionStatus: Completed` and the amount, currency and merchant invoice match the stored order.
7. The browser returns to `/vending/?order=FG-...` and reads the server-side order status.

A callback marked success is not itself payment confirmation. An uncertain Execute response is not treated as a failed debit. See the official documentation linked below.

## Setup

1. Complete bKash Payment Gateway merchant onboarding and obtain username, password, app key and app secret.
2. Create a dedicated PostgreSQL database/schema and run `schema.sql`.
3. Copy `.env.example` to the service's protected environment file. Set a high-entropy `TOKEN_ENCRYPTION_KEY`; never commit secrets.
4. Keep `BKASH_ENV=sandbox` for test payments. Set production only after bKash issues production credentials.
5. Install with `npm ci` and run `npm start` on a private loopback port.
6. Configure Caddy so `/vending-api/*` is routed to this service. The bKash callback path must be reachable by bKash without the Operations Portal's interactive login gate; it must not be routed to the static page or the protected admin API.
7. Test create, success, failure, cancel, duplicate callback, invalid amount, timeout/query and restart/token-refresh cases in sandbox before enabling the production merchant keys.

## Endpoints

- `POST /vending-api/payments/bkash/create` — create an order from validated item IDs/options and return `{ orderId, checkoutUrl }`.
- `GET /vending-api/payments/bkash/callback` — bKash callback; execute/query and verify before updating order state.
- `GET /vending-api/orders/:orderId` — read a public order's status after return from bKash.
- `GET /healthz` — health check.

The API calculates amounts from the server-side catalogue in `server.mjs`; keep it synchronized with the approved menu. Do not trust a total sent by the browser.

## Machine hand-off boundary

A paid order is stored as `order_status = awaiting_machine`. This payment API does not directly energize pumps, heaters or robot motors. A separate authenticated device queue/acknowledgement path must be integrated with the commissioned ESP32-S3 controller before paid orders can trigger dispensing.

## Security and operational notes

- bKash credentials and tokens are server-side only; browser code never sees them.
- Access and refresh tokens are encrypted at rest in PostgreSQL using `TOKEN_ENCRYPTION_KEY`.
- bKash API requests use 30-second timeouts.
- Order amounts are computed server-side and cross-checked against bKash's execute/query response.
- The payment API should be loopback-only behind Caddy; do not expose its listener port directly.
- Configure request logging without recording wallet credentials, app secrets or access/refresh tokens.
- Add a durable rate limiter (e.g. Redis) and operational monitoring before accepting public production traffic.

## Official bKash documentation

- [Product overview and merchant onboarding](https://developer.bka.sh/docs/product-overview)
- [Tokenized Checkout Without Agreement](https://developer.bka.sh/docs/tokenized-without-agreement)
- [Grant Token](https://developer.bka.sh/docs/grant-token)
- [Refresh Token](https://developer.bka.sh/docs/refresh-token)
- [Create Payment](https://developer.bka.sh/docs/create-payment-3)
- [Execute Payment](https://developer.bka.sh/docs/execute-payment-4)
- [Query Payment](https://developer.bka.sh/docs/query-payment-3)
