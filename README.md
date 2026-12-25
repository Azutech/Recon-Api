# Recon API

Recon is a backend for **invoice-to-payment reconciliation**: it works out which payments settle which bills.

Finance teams usually do this by hand. They export a bank statement, open the list of unpaid invoices, and tick off each payment line by line in a spreadsheet. Recon does the clear-cut matches automatically. Anything that needs a person (a part payment, a possible duplicate, an unclear payee) goes into a review queue with a plain-English explanation of why. Every decision a person makes is written to an audit trail.

It's built with NestJS, Prisma and PostgreSQL. Each company gets its own workspace, and all data is scoped to that company.

> **Status:** early and under active development. The API is versioned under `/api/v1`, but routes and payloads can still change.

---

## Contents

- [Features](#features)
- [How matching works](#how-matching-works)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [CSV formats](#csv-formats)
- [API overview](#api-overview)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Security](#security)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License](#license)

---

## Features

- **Company workspaces.** A company signs up, checks that its name isn't taken, and uploads its registration certificate. Its registration can then be verified with the CAC (Nigeria's Corporate Affairs Commission) through [Prembly](https://prembly.com).
- **Users and invites.** Email verification codes, password reset, admin and user roles, and invite links for teammates.
- **Invoices.** Add them one at a time or import a CSV.
- **Transactions.** Add payments one at a time or import a bank-statement CSV. The data model also covers Paystack and Flutterwave as payment sources.
- **Reconciliation.** Run the matcher over unreconciled payments. Then review what it flagged: approve a match, assign a payment to a different invoice, dismiss it as not bill-related, or reopen a past decision.
- **Summaries.** Totals of matched, flagged and resolved payments, and outstanding amounts.
- **Audit trail.** Every reconciliation decision is recorded with who made it and the request's client details.
- **Document storage.** Uploads go to S3-compatible object storage (Backblaze B2).
- **Rate limiting.** Limits per visitor, tighter on sign-in, signup and routes that send email.

## How matching works

The matching rules live in [`src/modules/reconciliation/matcher.ts`](src/modules/reconciliation/matcher.ts). They are pure functions with no database access, so they can be read and tested on their own.

Payments are matched oldest first, against open invoices in the **same currency**. Automatic matches count towards an invoice's paid total, so if the same bill is paid twice in one run, the second payment is caught as a duplicate.

**1. Reference match.** The invoice reference appears in the payment's reference or narration. Separators are ignored, so `INV-0398` matches `INV0398` and `INV 0398`, but not `INV03981`.

| Situation | Result | Flagged |
|---|---|---|
| Amount equals what's still owed | `MATCHED` | No |
| Invoice already fully paid | `DUPLICATE` (possible duplicate) | Yes |
| Pays less than what's owed | `PARTIAL` (part payment, or *amount differs* if under 1% short) | Yes |
| Pays more than what's owed | `UNMATCHED` (*amount differs*) | Yes |

**2. Amount and date match.** No reference was found, but the amount equals what's owed on an open invoice due within 30 days of the payment date.

| Situation | Result | Flagged |
|---|---|---|
| Exactly one invoice fits, and the payment names its vendor | `MATCHED` | No |
| One invoice fits, but the payee is unclear | `UNMATCHED` (*confirm payee*) | Yes |
| Several invoices fit | `UNMATCHED` (*multiple invoices*): suggests the one due closest to the payment date | Yes |

Common words in company names (`LTD`, `PLC`, `ENTERPRISES`, `NIGERIA` and so on) are ignored when looking for the payee's name.

**3. No match.** Nothing fits, so the payment is flagged as `NO_INVOICE`.

Each result carries a confidence score and a note that explains the decision, for example: *"This payment covers 60% of what's owed on INV-0398…"*. A run processes up to 5,000 payments. Run it again to continue past that.

When a person approves, assigns or dismisses a result, its status becomes `MANUALLY_RESOLVED` and the decision is written to the audit trail.

## Tech stack

| | |
|---|---|
| Runtime | Node.js 20+ (CI uses 22) |
| Framework | [NestJS](https://nestjs.com) 10 |
| Database | PostgreSQL, through [Prisma](https://www.prisma.io) 7 (`@prisma/adapter-pg`) |
| Validation | [Zod](https://zod.dev) with `nestjs-zod` |
| Auth | Passport (local + JWT): access tokens, plus a refresh token in an HTTP-only cookie |
| Email | Nodemailer (SMTP) |
| File storage | AWS SDK v3 against Backblaze B2 |
| Process manager | PM2 |

## Getting started

### Prerequisites

- Node.js 20 or later
- A PostgreSQL database
- SMTP credentials, to send verification and invite emails
- Optional: a Backblaze B2 bucket (for uploads) and a Prembly API key (for company verification)

### Setup

```bash
git clone https://github.com/Azutech/Recon-Api.git
cd Recon-Api
npm install
```

Create a `.env` file in the project root. See [Configuration](#configuration) for every variable.

Generate the Prisma client and apply the migrations. The generated client goes to `generated/` and is git-ignored, so you need to run this after every fresh clone:

```bash
npm run generate
npx prisma migrate dev
```

Start the API in watch mode:

```bash
npm run start:dev
```

The API is served under `http://localhost:<PORT>/api/v1`. To check that it's running, open `GET /api/v1/health`.

## Configuration

All settings are read from `.env` (it is git-ignored, so never commit it).

| Variable | Required | Description |
|---|---|---|
| `PORT` | Yes | Port the API listens on. |
| `DATABASE_URL` | Yes | PostgreSQL connection string. |
| `JWT_ACCESS_SECRET` | Yes | Secret that signs access tokens. |
| `JWT_ACCESS_EXPIRY` | No | Access token lifetime. Defaults to `15m`. |
| `JWT_REFRESH_SECRET` | Yes | Secret that signs refresh tokens. |
| `JWT_REFRESH_EXPIRY` | No | Refresh token lifetime. Defaults to `7d`. |
| `APP_URL` | Yes | URL of the web app. Used in email links and always allowed by CORS. |
| `CORS_ORIGIN` | No | Comma-separated list of allowed origins. Defaults to `http://localhost:3001`. |
| `NODE_ENV` | No | Set to `production` in production. The refresh cookie then becomes `SameSite=None; Secure`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Yes | SMTP server for outgoing email. |
| `MAIL_FROM` | Yes | Sender address for outgoing email. |
| `B2_BUCKET_NAME`, `B2_ENDPOINT`, `B2_REGION`, `B2_KEY_ID`, `B2_APPLICATION_KEY` | For uploads | Backblaze B2 (S3-compatible) storage. |
| `PREMBLY_API_KEY` | For verification | Prembly key for CAC company verification. |
| `TRUSTED_PROXY_KEY` | No | Shared secret a trusted proxy (such as the web app's server) sends, so the rate limiter uses the client IP it passes on. Without it, a caller can't choose its own IP to get around the limits. |

## CSV formats

Uploaded files can be up to 5 MB. The header row must contain the required columns. Column order doesn't matter.

**Invoices**: `POST /invoice/uploadInvoices`

| Column | Example |
|---|---|
| `vendorName` | `Acme Supplies Ltd` |
| `category` | `Logistics` |
| `reference` | `INV-0398` |
| `amount` | `250000.00` |
| `currency` | `NGN` |
| `dueDate` | `2026-11-30` |

**Transactions**: `POST /transactions/upload`

| Column | Required | Example |
|---|---|---|
| `reference` | Yes | `TRF/2026/11/0042` |
| `amount` | Yes | `250000.00` |
| `currency` | Yes | `NGN` |
| `paidAt` | Yes | `2026-11-28` |
| `narration` | No | `Payment for INV-0398 Acme` |

The narration matters: it's where bank statements usually carry the invoice number and the payee's name.

## API overview

Every route is prefixed with `/api/v1`. Apart from the public signup, sign-in, verification and lookup routes, requests need a bearer access token. Data is always scoped to the signed-in user's company.

### Health
| Method | Route | |
|---|---|---|
| GET | `/health` | Health check |

### Companies
| Method | Route | |
|---|---|---|
| GET | `/companies/name-available` | Check whether a company name is taken |
| POST | `/companies/addCompany` | Create a company workspace and its first admin |

### Users and auth
| Method | Route | |
|---|---|---|
| GET | `/users/email-available` | Check whether an email is taken |
| POST | `/users/login` | Sign in |
| POST | `/users/verify-email` | Confirm an email with a code |
| POST | `/users/resend-code` | Send a new code |
| POST | `/users/forgot-password` | Send a reset link |
| POST | `/users/reset-password` | Set a new password |
| POST | `/users/refresh` | Get a new access token from the refresh cookie |
| POST | `/users/logout` | Sign out |
| GET | `/users/me` | Current user |
| POST | `/users/invite` | Invite a teammate (admin) |
| POST | `/users/accept-invite` | Accept an invite |
| GET | `/users/invites` | List invites |
| GET | `/users/userlist` | List the company's users |

### Verification
| Method | Route | |
|---|---|---|
| PUT | `/verifications/companies/verify` | Verify the company's CAC registration |

### Invoices
| Method | Route | |
|---|---|---|
| POST | `/invoice/addInvoice` | Add one invoice |
| POST | `/invoice/uploadInvoices` | Import invoices from a CSV |
| GET | `/invoice/findInvoice` | Find an invoice |
| GET | `/invoice/allInvoices` | List invoices |

### Transactions
| Method | Route | |
|---|---|---|
| POST | `/transactions` | Add one payment |
| POST | `/transactions/upload` | Import payments from a CSV |
| GET | `/transactions` | List payments |
| GET | `/transactions/summary` | Payment totals |
| GET | `/transactions/:id` | One payment |

### Reconciliation
| Method | Route | |
|---|---|---|
| POST | `/reconciliation/run` | Match unreconciled payments, optionally within a `from`–`to` date range |
| GET | `/reconciliation/summary` | Matched, flagged and resolved totals |
| GET | `/reconciliation/results` | List results. Filter by state: `review`, `matched`, `resolved` or `all` |
| GET | `/reconciliation/results/:id` | One result |
| GET | `/reconciliation/results/:id/candidates` | Invoices this payment could belong to |
| POST | `/reconciliation/results/:id/approve` | Accept the proposed match |
| POST | `/reconciliation/results/:id/assign` | Match the payment to a different invoice |
| POST | `/reconciliation/results/:id/dismiss` | Mark the payment as not bill-related |
| POST | `/reconciliation/results/:id/reopen` | Undo a decision and send the payment back for review |

### Uploads
| Method | Route | |
|---|---|---|
| POST | `/uploads/uploadFile` | Upload a document |
| GET | `/uploads/viewDocuments` | List documents. Filter with `folder`: `invoices`, `transactions` or `documents` |

## Project structure

```
prisma/              Prisma schema, migrations and the Prisma service
src/
  main.ts            Bootstrap: /api/v1 prefix, CORS, cookies, validation, error filter
  app.module.ts      Root module and the global rate limiter
  common/            Shared decorators, HTTP logger and response/error handling
  guards/            JWT and local auth guards, and the rate-limit guard and limits
  email/             Outgoing email (Nodemailer)
  upload/            File uploads to B2 and CSV parsing
  modules/
    companies/       Company signup
    users/           Auth, sessions, roles
    userinvites/     Teammate invites
    verifications/   CAC verification through Prembly
    invoice/         Invoices
    transactions/    Payments
    reconciliation/  Matching engine (matcher.ts) and the review workflow
    audit-trail/     Record of who did what
test/                End-to-end test setup
scripts/deploy.sh    Server deploy script
ecosystem.config.js  PM2 process file
```

## Scripts

| Command | What it does |
|---|---|
| `npm run start:dev` | Start in watch mode |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` | Run the compiled build |
| `npm run generate` | Generate the Prisma client |
| `npm run migrate <name>` | Create and apply a new migration in development |
| `npm run migrate:deploy` | Apply pending migrations (production) |
| `npm run lint` / `npm run lint:check` | Lint and fix / lint only |
| `npm run format` | Format with Prettier |
| `npm test` | Unit tests (Jest) |
| `npm run test:e2e` | End-to-end tests |

## Security

- Passwords and refresh tokens are stored only as bcrypt hashes.
- The refresh token sits in an HTTP-only cookie. It is sent as `SameSite=None; Secure` in production, because the web app runs on a different site, and as `SameSite=Lax` in development.
- Only admins can invite teammates.
- Every route allows 120 requests a minute per visitor. Sensitive routes are tighter: sign-in and codes 10, routes that send email 5, signup 5, name and email lookups 30, and public uploads 20.
- Requests are validated with Zod before they reach a handler.

If you find a vulnerability, please report it privately to the maintainer rather than opening a public issue.

## Deployment

On every push to `staging`, [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) lints, tests and builds on GitHub first. If that passes, it deploys over SSH and reloads the app with PM2 ([`ecosystem.config.js`](ecosystem.config.js)). Pull requests to `staging` and `main` run the checks only.

The server is a small (1 GB RAM) instance. The workflow file explains the swap file it needs so that `npm ci` doesn't run out of memory.

To run it on your own server:

```bash
npm ci
npm run generate
npm run migrate:deploy
npm run build
pm2 startOrReload ecosystem.config.js --update-env
```

## Contributing

Issues and pull requests are welcome.

1. Branch from `staging`.
2. Run `npm run lint:check`, `npm test` and `npm run build` before you open a pull request. CI runs the same checks.
3. Changes to the matching rules belong in `matcher.ts`. Please include example cases with them.

## License

No license has been chosen yet. Until one is added, all rights are reserved by the author.
