# 10 — Solo Owner Operations Playbook

A practical runbook for the person who is the **only admin**. The application models one business owner: one login, one company, one database. There is no staff account, approval chain, or tenant separation.

> This is an operations guide, not a developer guide. Where the current snapshot is broken, the step points to [12-troubleshooting-and-known-gaps.md](./12-troubleshooting-and-known-gaps.md).

---

## 1. First-time setup (one time per database)

1. Create a MongoDB database/cluster and note the connection URI. Whitelist your public IP if using Atlas.
2. Set `DATABASE` in `backend/.env` (or `.env.local`) and set a strong `JWT_SECRET`.
3. Install and initialize:

```bash
cd backend
npm install
npm run setup     # creates owner + settings; see caveat below
npm run dev       # API on http://localhost:8888
```

```bash
cd frontend
npm install
npm run dev       # SPA on http://localhost:3000
```

**Snapshot caveat:** `npm run setup` and `npm run reset` require `PaymentMode` and `Taxes` models that are not present in this checkout, and `npm run upgrade` points to a missing script. See `12` for the safe fix. Do not point setup at a production database until you have verified it works on a scratch database.

Default login after a successful setup: `admin@admin.com` / `admin123`. **Change it immediately.** Snapshot caveat: password changes are rejected while email remains `admin@admin.com`; first change email in the profile, use `/api/resetpassword`, or edit `AdminPassword`, then remove the demo guard. Also clear `loggedSessions` or rotate `JWT_SECRET` to invalidate old tokens. Remove hard-coded demo values from `frontend/src/pages/Login.tsx` and placeholders in `frontend/src/forms/LoginForm.tsx`.

---

## 2. Daily workflow

| Task | UI path | What happens underneath |
| --- | --- | --- |
| See business at a glance | `/` (currently the Invoice list — the dashboard module is not routed) | `GET /api/invoice/list` |
| Add a customer | `/customer` → Add | `POST /api/client/create` |
| Create an invoice | `/invoice` → Add New | `POST /api/invoice/create`; Joi validation, server-side totals, number increment |
| Review an invoice | `/invoice/read/:id` | `GET /api/invoice/read/:id`; PDF download button uses `/download/invoice/invoice-<id>.pdf` |
| Record a payment | `/invoice` row menu → Record Payment, or `/invoice/pay/:id` | payment create updates invoice `credit` and `paymentStatus` |
| Find a record | table search box / top search selector | `GET /api/<entity>/list?q=...&fields=...` or `/search` |
| Edit / delete | row menu | `PATCH /api/<entity>/update/:id`; `DELETE` is a **soft delete** (`removed:true`) |
| Update company details | `/settings` tabs | `PATCH /api/setting/updateManySetting` |

Practical notes:

- Invoice totals are computed on the server; you cannot override them by posting different `total` values from the browser.
- A payment cannot exceed `invoice.total - discount - credit`.
- Emailing invoices from the UI is a premium stub in this snapshot — send PDFs manually until you implement the mail handler.
- Quote routes in the sidebar currently point at undefined components; avoid them until fixed.

---

## 3. Weekly review (15–30 minutes)

1. **Unpaid invoices:** filter the invoice list by `paymentStatus = unpaid` (via `GET /api/invoice/filter?filter=paymentStatus&equal=unpaid` or a custom UI filter).
2. **Overdue invoices:** check `expiredDate` against today; `invoiceController/summary.ts` computes overdue counts (`?type=week|month|year`) but the dashboard is unrouted.
3. **Payments recorded:** `/payment` list; verify amounts against bank deposits. Payment creation already updates invoice credit.
4. **Customer hygiene:** remove duplicates carefully — deletes are soft and records disappear from all normal queries.
5. **Backup:** run MongoDB dump + copy uploads (see [11-deployment-operations.md](./11-deployment-operations.md) §7).

---

## 4. Monthly close

1. Reconcile invoice totals, credits, and payment records for the month.
2. Verify next invoice number: `finance_settings.last_invoice_number` (Settings → Finance). Invoice create increments it; a failed increment is swallowed, so check for duplicates.
3. Confirm company name, address, tax/VAT/registration numbers, logo, and bank details in `/settings` — these appear on PDFs.
4. Review currency format and date format; changing them affects both UI and new PDF downloads.
5. Export a backup and store it off-machine.
6. Check disk usage of `backend/src/public/uploads/` and `backend/src/public/download/`.

---

## 5. Quarterly / annual hygiene

- [ ] Change the owner password; **also clear stale `AdminPassword.loggedSessions` or rotate `JWT_SECRET`.** There is no "log out everywhere" API, changing a password does not clear tokens, and logout removes only the current token.
- [ ] Rotate `JWT_SECRET` — note this invalidates every existing token (owners must log in again).
- [ ] Review who has access to the server and MongoDB credentials.
- [ ] Apply dependency/server updates in a staging copy first; this repository has no automated test suite.
- [ ] Perform a restore drill: restore the latest backup into a scratch database and verify invoices, payments, and logos.
- [ ] Review retained data and purge soft-deleted documents deliberately if required by your policy.

---

## 6. Security habits for a single-admin system

- Use a strong, unique admin password; the setup default is public knowledge.
- Do not share the login. There is no audit trail per user and no permission levels — anyone with the token has full control.
- Always log out on shared devices; tokens live in `localStorage` and survive browser restarts.
- Enable "remember me" only on a private machine — it issues a 365-day JWT. **The checked-in login page sets `remember:true` initially.**
- Never expose the API without TLS and a restrictive CORS allowlist (the code currently reflects any origin).
- Keep `/download/*` links private: they are unauthenticated and do not check `removed`.
- Remove the demo email/password prefill from the login page after first setup.

---

## 7. Data recovery and caveats

| Situation | What to expect |
| --- | --- |
| Accidentally delete a record | It is soft-deleted (`removed:true`) and hidden. Restore requires a direct DB update (`removed:false`) or a backup restore — there is no UI "undo". |
| Wrong invoice total | Edit the invoice; totals are recomputed from items on update. |
| Wrong payment amount | Edit the payment; `paymentController/update.ts` adjusts invoice credit by the delta. |
| Lost admin access | Password reset needs Resend configured and a reachable reset URL; otherwise restore from backup or recreate an admin directly in MongoDB. |
| Settings changed from another browser | Open tabs keep cached settings; reload after changing settings. |
| Re-run `npm run setup` | Creates another admin/settings (and fails on missing models in this snapshot). Do not run on a live database. |
| Re-run `npm run reset` | Deletes admin/password/settings — destructive; use only for a fresh start. |

---

## 8. Owner quick reference

```text
SPA:              http://localhost:3000
API:              http://localhost:8888/api
PDF download:     http://localhost:8888/download/invoice/invoice-<id>.pdf
Uploaded images:  http://localhost:8888/public/uploads/setting/<file>
Login:            POST /api/login
Settings tabs:    /settings, /settings/edit/<settingKey>
```

Keep a password manager entry for: MongoDB URI, admin password, API host, and the `JWT_SECRET` used for the deployment.

---

## 9. When to invest in customization

Given the single-admin design, consider code changes when:

- You need staff access → implement roles server-side first ([07-authentication-and-security.md](./07-authentication-and-security.md) §6).
- You need multiple businesses in one installation → add tenant keys and query scoping ([01-architecture.md](./01-architecture.md) §8).
- You need automated invoice emails → implement the mail stubs ([09-customization-playbook.md](./09-customization-playbook.md) §5).
- You need recurring invoices → add an external scheduler; `Invoice.recurring` is only a stored enum.
- You need richer reporting → use `summary` endpoints and add charts; no chart library is installed.
