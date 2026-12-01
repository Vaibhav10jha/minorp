# MaterialX – Building Material Shop Management System

MaterialX is a full-stack web application built for small and medium-sized Indian building material shops (cement, TMT steel, bricks, sand, paints, plumbing & hardware).

## Tech Stack
- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router DOM, Axios, Recharts, Lucide React, jsPDF + jspdf-autotable, Sonner, date-fns
- **Backend**: Node.js, Express.js, Mongoose (MongoDB), JWT authentication, bcryptjs, node-cron, Zod, Helmet, Express Rate Limit
- **WhatsApp**: Official Meta WhatsApp Business Cloud API v21.0 + Webhook Verification (`X-Hub-Signature-256`)

## Core Modules
1. **Dashboard**: Live MongoDB KPIs (today's sales/purchases, revenue, expenses, gross & net profit, outstanding Udhaar, overdue payments, stock valuation, low-stock count) and interactive charts.
2. **Customers & Profiles**: Auto-generated `CUST-XXXX` IDs, partial/case-insensitive search, credit limits, WhatsApp consent/opt-out, purchase/payment history, site-wise balances.
3. **Suppliers**: Auto-generated `SUP-XXXX` IDs, supplier ledger & payables tracking.
4. **Products & Inventory**: 9 standard building units + custom units, configurable per-unit loading labour rates, low-stock alerts, stock valuation, fast/slow velocity, atomic stock movements & return reversals.
5. **Sales & GST Billing**: Multi-item invoice builder, automatic selling price & labour charge calculation, discounts, GST, paid/partial/credit Udhaar tracking, PDF invoice generation & printing.
6. **Purchases**: Supplier stock receiving, automatic inventory increment, return reversals.
7. **Payments & Customer Ledgers**: Partial/full payments, duplicate idempotency protection, UPI reference tracking, traceable Debit/Credit ledger (`Outstanding = Debit - Credit`), PDF statement export.
8. **Automated Overdue & WhatsApp Reminders**: `node-cron` overdue detection, configurable 1/3/7-day reminder cadence, approved Meta Cloud API template messaging, webhook status tracking (`sent`, `delivered`, `read`, `failed`), and safe retry logic.
9. **Labour Management**: Product-wise fixed labour rates separate from actual worker wages paid in Expenses.
10. **Deliveries**: Digital Delivery Challans (`DC-YYYY-XXXX`), partial delivery tracking, PDF challan downloads.
11. **Construction Sites**: Multi-site builder accounts with site-wise vs consolidated balances.
12. **Expenses, Reports, Global Search, Notifications & Settings**: 8 expense categories, Financial P&L + CSV/PDF exports, debounced global search, RBAC team management (`owner`, `manager`, `billing_staff`, `accountant`), and security audit logs.

## Local Setup
1. Copy `.env.example` to `.env` and configure `MONGODB_URI` (or leave blank to use the embedded persistent MongoDB instance in `.data/mongo`) and `JWT_SECRET`.
2. Install dependencies: `npm install`
3. Start development server on port 3000: `npm run dev`
4. Open `http://localhost:3000` and claim your initial **Shop Owner** account on first launch.

## Meta WhatsApp Business Cloud API Setup
Configure these environment variables or enter them securely in **Settings → WhatsApp Cloud API** (tokens are stored server-side and never exposed to the browser):
- `WHATSAPP_ACCESS_TOKEN`: Meta System User permanent access token
- `WHATSAPP_PHONE_NUMBER_ID`: WhatsApp Business Phone Number ID
- `WHATSAPP_BUSINESS_ACCOUNT_ID`: WABA ID
- `WHATSAPP_APP_SECRET`: Meta App Secret (used to verify `X-Hub-Signature-256` webhook events)
- `WHATSAPP_VERIFY_TOKEN`: Webhook verification token
- **Webhook Callback URL**: `https://<your-domain>/api/whatsapp/webhook`
