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

The checkout displays bKash as a disabled **Coming soon** payment placeholder. Cash-at-machine remains a local preview flow only. No payment request is sent and no credentials are required.

The optional server-side bKash integration scaffold and setup contract are in `backend/`. It is **not deployed or enabled**. Activating it later requires the PostgreSQL schema, payment API service, Caddy `/vending-api/*` routing (with a public provider callback), bKash sandbox/production merchant credentials, and end-to-end sandbox verification.

**Important:** Do not accept live customer payments or dispatch machine orders from this preview UI.
