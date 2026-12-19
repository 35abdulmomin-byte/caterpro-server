# CaterPro (Server)

Express.js REST API for CaterPro, an online catering service management platform. The Next.js client lives in the `caterpro-client` repository.

## Live URL

- API: https://your-server-url.vercel.app
- Client: https://your-client-url.vercel.app

## Purpose

The server owns every rule that must not be trusted to the browser: role checks, price calculation, payment verification, booking status changes and AI answers based on real package data.

## Key features

- JWT verification (jose with the BetterAuth JWKS endpoint) and role based middleware for admin, manager and customer.
- Categories and packages CRUD. Packages are soft deleted so old bookings keep their saved copy.
- Package search, category filter, price range, sorting and pagination handled by MongoDB queries.
- Bookings: the total amount is calculated on the server from the package price and guest count. Status changes follow a strict workflow.
- Payments: Stripe Checkout for completed bookings only, server side verification, unique transaction IDs and protection against duplicate payments.
- Statistics endpoints using MongoDB aggregation pipelines (revenue by month, status distribution, popular packages).
- Admin endpoints for users, package visibility, bookings and transactions.
- Reviews for paid bookings, contact messages and profile updates.
- AI assistant endpoint using Google Gemini, with the package catalog from the database as its only source of prices.

## API overview

| Route | Purpose |
|---|---|
| `/api/categories` | Category list and admin CRUD |
| `/api/packages` | Public listing, details and manager CRUD |
| `/api/bookings` | Create, list, cancel and update booking status |
| `/api/payments` | Stripe checkout, verification and history |
| `/api/stats` | Role based dashboard statistics |
| `/api/admin` | Users, bookings, transactions and package visibility |
| `/api/profile` | Profile details |
| `/api/reviews` | Reviews and testimonials |
| `/api/contact` | Contact form messages |
| `/api/assistant` | AI chat |

## Tech stack

Node.js, Express.js, MongoDB, Stripe, Google Gemini.

## npm packages used

- express
- mongodb
- cors
- dotenv
- jose
- stripe
- @google/genai



## Run locally

```bash
npm install
npm run dev
```

The server runs on http://localhost:5000.