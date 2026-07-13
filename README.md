# Mini Payment Ledger & Invoice Service

A full-stack double-entry accounting and invoice management system built for a Transportation Management System (TMS) context.

**Tech Stack**: Node.js + TypeScript + Apollo GraphQL + Prisma ORM + PostgreSQL + React

## Screenshots

**Invoices** — create, send, pay (capped to remaining balance), and refund, with live status/paid/remaining tracking:

![Invoices tab](./screenshots/invoices.png)

**Accounts** — read-only derived balances (never stored, always summed from the transaction log):

![Accounts tab](./screenshots/accounts.png)

**Ledger** — every double-entry transaction with real account names on each entry:

![Ledger tab](./screenshots/ledger.png)

## How to Run (Local — No Docker)

### Prerequisites

- Node.js 18+
- PostgreSQL 16 running locally
- `createdb` CLI tool (comes with PostgreSQL)

### Step 1: Database Setup

```bash
# Create the database
createdb ledger

# Create a user (if you don't have one)
psql -d postgres -c "CREATE ROLE ledger WITH LOGIN SUPERUSER PASSWORD 'ledger';"
psql -d postgres -c "GRANT ALL ON DATABASE ledger TO ledger;"
psql -d ledger -c "GRANT ALL ON SCHEMA public TO ledger;"
```

### Step 2: Backend

```bash
cd backend
npm install
cp .env.example .env          # edit DATABASE_URL if your Postgres setup differs
npx prisma migrate dev        # creates tables
npx ts-node prisma/seed.ts    # creates system accounts
npx ts-node src/index.ts      # starts GraphQL API on :4000
```

### Step 3: Frontend (in a separate terminal)

```bash
cd frontend
npm install
REACT_APP_API_URL=http://localhost:4000 npm start
# Opens at http://localhost:3000
```

### Step 4: Run Tests (in a separate terminal)

```bash
cd backend
npm test
# 29 tests should pass
```

> **Note:** tests run against the same database as the dev server (no
> separate test DB) and reset the accounts/invoices tables before each run.
> If you demo the UI after running tests, re-seed to get a clean slate:
> `npx ts-node prisma/seed.ts` won't remove test data (it only seeds if
> empty) — instead run `psql "$DATABASE_URL" -c "DELETE FROM refunds;
> DELETE FROM payments; DELETE FROM line_items; DELETE FROM invoices; DELETE
> FROM transaction_entries; DELETE FROM transactions; DELETE FROM
> accounts;"` then `npx ts-node prisma/seed.ts`.

### Step 5: Verify the API

```bash
curl -s -X POST http://localhost:4000/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"{ accounts { name type balance } }"}'
```

## API Endpoints

| Service | URL |
|---|---|
| GraphQL API (Apollo Sandbox) | http://localhost:4000 |
| React UI | http://localhost:3000 |

## GraphQL Quickstart

Create an invoice and pay it:

```graphql
# 1. Create invoice
mutation {
  createInvoice(
    lineItems: [{ description: "Freight", amount: 10000 }]
    dueDate: "2026-08-15"
  ) { id status totalAmount }
}

# 2. Send invoice
mutation { sendInvoice(id: "INVOICE_ID") { status } }

# 3. Record payment
mutation {
  recordPayment(
    invoiceId: "INVOICE_ID"
    amount: 10000
    idempotencyKey: "unique-key-123"
  ) { id amount }
}

# 4. Check result
query { invoice(id: "INVOICE_ID") { status paidAmount totalAmount } }

# 5. Refund part of the payment (idempotent, keeps the ledger balanced)
mutation {
  refundPayment(invoiceId: "INVOICE_ID", amount: 2000, idempotencyKey: "refund-key-123") {
    id amount idempotencyKey
  }
}
```
