# Lovrabet Next.js Retail Demo

English | [简体中文](README.zh-CN.md)

A case-study-grade enterprise retail B2B system that shows how to reuse the identity, permission, and data capabilities of a real enterprise platform with **Next.js App Router** and the **Lovrabet TypeScript SDK**.

![Login page](docs/images/login.png)

> This is a case project, not an official Lovrabet template. It connects to the sample app `app-93ad65ae` by default and requires a valid Lovrabet account with access to that app to read real data.

## What This Case Demonstrates

- Standalone B2B login: account + personal User AK, with server-side verification that both belong to the same user.
- Real identity passthrough: every request creates an isolated SDK client from the current user's AK; no global privileged identity is stored on the server.
- Multi-route business system: a sidebar, a global period switcher in the top bar, and four business pages.
- Layered data access: a product Instant API plus two fixed read-only Backend Functions.
- Server-side response validation: every upstream success response passes through Zod; malformed structures are never returned as 200.
- Secure sessions: JWE, HttpOnly, SameSite, Secure in production, 8-hour expiry.
- Full automated tests and GitHub Actions CI.

## Pages

| Route | Page | Data source |
| --- | --- | --- |
| `/login` | Account + User AK login | Lovrabet identity center |
| `/overview` | Company overview | `getRetailWorkspace` + `retailGrowthQuality` |
| `/products` | Products | Product dataset Instant API |
| `/growth` | Growth quality | `retailGrowthQuality` |
| `/workspace` | Operations workspace | `getRetailWorkspace` |

The reporting period and comparison period are kept in the URL:

```text
?period=2026-10&compare=2026-09
```

## Tech Stack

- Node.js 24
- Next.js 16.5
- React 19
- TypeScript 5.9
- `@lovrabet/sdk@3.0.3-beta.1`
- Zod 4
- `jose` 6
- Vitest 5 + Testing Library

## Getting Started

```bash
npm ci
cp .env.example .env.local
openssl rand -hex 32
```

Put the generated random value into `.env.local`:

```dotenv
SESSION_SECRET=replace-with-the-random-session-secret-from-openssl
LOVRABET_RUNTIME_DOMAIN=https://runtime.lovrabet.com/api/runtime
```

Start the app:

```bash
npm run dev
```

Open http://localhost:3000 and enter a Lovrabet account and personal User AK.

> Never commit a real User AK to any file. It is a personal credential, not application-level configuration.

## Project Structure

```text
src/
  app/
    (app)/                Authenticated business area
      layout.tsx          Session guard and shared shell
      overview/           Company overview
      products/           Products
      growth/             Growth quality
      workspace/          Operations workspace
    api/
      auth/               Login, current user, logout
      datasets/products/  Product list and detail
      bff/                Fixed read-only Backend Functions
    login/                Standalone login page
  components/             Business shell, login form, period context
  lib/
    lovrabet/             App catalog, SDK client, product contract
    session.ts            JWE session
    session.server.ts     Next.js cookie session
    http.ts               Errors, Origin, Zod boundaries
tests/                    Server and React interaction tests
docs/
  architecture.md         Architecture and data flow
  verification.md         Verification record
  images/                 Documentation screenshots
```

## API

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Verify account/AK match and issue a session |
| `GET` | `/api/auth/me` | Current verified user |
| `POST` | `/api/auth/logout` | Clear the session |
| `GET` | `/api/datasets/products` | Product filtering, paging, and field allowlist |
| `GET` | `/api/datasets/products/:id` | Product detail |
| `POST` | `/api/bff/growth-quality` | Fixed call to `retailGrowthQuality` |
| `POST` | `/api/bff/workspace` | Fixed call to `getRetailWorkspace` |

The API exposes only an explicit allowlist; there is no generic Lovrabet proxy.

## Development Commands

```bash
npm run dev        # Development server
npm test           # Full test suite
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm run build      # Production build
npm run check      # Tests, types, lint, and build in sequence
```

## Security Design

- Visiting a business page while signed out redirects to `/login` at the server layout level.
- The entered account must equal the real `username` behind the AK, otherwise `401 ACCOUNT_MISMATCH`.
- The AK lives only in the encrypted server-side session; it is never written to browser-readable storage.
- The SDK runs only inside Node.js Route Handlers.
- Missing permission stays `403`; it never falls back to a service account.
- A malformed upstream success response returns `502 INVALID_UPSTREAM_RESPONSE`.
- Read-only by default; the products page exposes no write entry points.

## Deployment

The project can be deployed to any platform that supports Node.js 24. At minimum configure:

```text
SESSION_SECRET
LOVRABET_RUNTIME_DOMAIN
```

Production must use HTTPS. This case does not include a database, rate limiting, audit logging, or enterprise SSO; add these per your organization's security standards for a real production rollout.

## Documentation

- [Architecture](docs/architecture.md)
- [Verification record](docs/verification.md)
- [Contributing guide](CONTRIBUTING.md)

## License

[MIT](LICENSE)
