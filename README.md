# FINGEEN Coffee Ordering UI

A mobile-first coffee ordering interface themed after the supplied FINGEEN reference: bright white canvas, emerald-green featured cards, editorial drink photography, clear categories, product customisation and a compact order-tracking flow.

## Source foundation

Forked from [k1rana/jokopi-react](https://github.com/k1rana/jokopi-react), an open-source coffee-shop ordering frontend. Its upstream README lists product discovery, search/filter, cart, transactions, order history and admin order management. The upstream project declares the **ISC License**; the original source is retained in `upstream-jokopi/` for provenance and the upstream license is retained at `LICENSE`.

The FINGEEN interface was rebuilt as a modern Vite + React application with a separate presentation and customer-flow implementation.

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

The production output is emitted to `dist/`. The Vite base path is configured for `/vending/`.

## Current capabilities

- Responsive coffee menu with categories and search
- Drink detail view with size, sugar and creamer options
- Cart with quantity controls and locally persisted selections
- Local preview order creation and preview-only order tracking
- Saved drinks and recent preview orders stored in browser local storage
- Keyboard focus styling and reduced-motion support

## Integration status

This is a **UI deployment**, not a connected vending transaction system. Customer cart and preview orders are stored only in the browser. Checkout does not take payment, send an order to the machine, or actuate hardware. Live order creation, note-validator payment, device telemetry, receipt/refund handling, authentication and machine control require backend API integration and hardware commissioning.

The interface currently uses sample menu items and sample prices. Confirm the menu, local pricing, machine recipe capabilities, tax/receipt rules and order state machine before accepting customer orders.

## Image credits

Product photography is downloaded locally from Unsplash and remains subject to the Unsplash License:
- Madeline Liu — [Iced coffee in a clear plastic cup](https://unsplash.com/photos/iced-coffee-in-a-clear-plastic-cup-with-ice-8BayJLN_rUo)
- Yasin Onuş — [Cold iced coffee with a straw](https://unsplash.com/photos/cold-iced-coffee-with-a-straw-on-a-table-qAUnF_LCtOg)
- Mona Jain — [Pour-over coffee with ice](https://unsplash.com/photos/pour-over-coffee-brewing-with-ice-in-cup-qGKNTtQ1lEk)
- Gaia & Co — [Iced coffee on a wooden table](https://unsplash.com/photos/iced-coffee-in-a-glass-on-a-wooden-table-RINd-WHrxRk)
- Gaia & Co — [Iced coffee on marble](https://unsplash.com/photos/iced-coffee-on-a-marble-table-Migtbiy4OzI)

## Deployment

The site is deployed under the existing authenticated Operations Portal route:

`https://ops.reazromen.com/vending/`

The route is protected by the existing Authelia edge authentication. No public authentication bypass is configured.

## bKash payment integration

The checkout offers bKash and cash-at-machine choices. The bKash button calls the server API at `POST /vending-api/payments/bkash/create`; the browser never receives merchant secrets. The backend creates a bKash-hosted checkout URL, handles the return callback, executes or queries the transaction, and exposes order status at `GET /vending-api/orders/:orderId`.

The backend implementation and setup contract are in `backend/`. It is not live until the PostgreSQL schema and payment API service are deployed, the Caddy `/vending-api/*` route is configured (with the callback reachable by bKash), and bKash merchant credentials are provisioned into the server's protected environment.

**Important:** The browser's bKash button is wired to that API contract, but it will report that payment service is unavailable until the backend route is deployed. Do not accept live customer payments before sandbox testing and merchant production onboarding are complete.
