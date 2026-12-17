# BestPlugMarketplace - Setup guides

A Next.js + MongoDB store for virtual numbers, SMM boosting, logs and premium
services. Silver and green theme.

## How the suppliers work

| Service | Where it comes from |
|---|---|
| SMM boosting | Supplier account (Developer API key in `SAMMY_API_KEY`) |
| Logs V2 | Supplier account (same key). Only these items are taken from it |
| Logs (HStora) | Your own HStora keys |
| Virtual numbers | Your own BenOTP key |

For SMM and Logs V2 the supplier charges the wallet of the supplier account
the key belongs to, and this site charges its own customers the supplier price
plus your markup (Admin -> Pricing). Keep that supplier wallet funded or
those orders will fail and customers will be refunded automatically.

## 1. Put the code on GitHub

1. Unzip the project folder.
2. Upload everything in it (not the folder itself) to the empty repo
   `bestplugmarketplace/Bestplug`, on the `main` branch.
3. Do not upload any real keys. `.env.local` is ignored by git on purpose.

## 2. Create the database (MongoDB Atlas)

1. Create a free cluster at mongodb.com/atlas.
2. Create a database user and allow network access from anywhere (0.0.0.0/0),
   which Vercel needs.
3. Copy the connection string. It goes in `MONGODB_URI`.

## 3. Deploy on Vercel

1. Vercel -> Add New -> Project -> import the GitHub repo. Framework is Next.js.
2. Before deploying, add the environment variables from `.env.example`
   (Settings -> Environment Variables). Mark every key and secret as
   **Sensitive**. At minimum:
   `MONGODB_URI`, `JWT_SECRET`, `NEXT_PUBLIC_SITE_URL`, `ADMIN_EMAIL`,
   `CRON_SECRET`, `GATEWAY_ENCRYPTION_KEY`, `SAMMY_API_KEY`,
   `HSTORA_API_KEY`, `HSTORA_API_SECRET`, `BENOTP_API_KEY`, and the NeuraPay keys.
3. Deploy. Then add your domain (Settings -> Domains) and set
   `NEXT_PUBLIC_SITE_URL` to it (for example `https://yourdomain.com`),
   then redeploy.
4. Note: the free Vercel Hobby plan blocks production deploys from commits by
   other GitHub accounts. If you add a collaborator, use a Pro team.

Generate random values for `JWT_SECRET`, `CRON_SECRET` (any long random
string) and `GATEWAY_ENCRYPTION_KEY` (64 hex characters).

## 3b. Scheduled jobs

`vercel.json` already lists the scheduled jobs (SMM status sync every 30
minutes, stock alerts, balance checks). They only run on a plan that
supports them and need `CRON_SECRET` to be set.

## 4. Webhooks

- NeuraPay: `https://yourdomain.com/api/webhooks/neurapay`
- HStora: `https://yourdomain.com/api/webhooks/hstora`
  (the secret goes in `HSTORA_WEBHOOK_SECRET`)

## 5. First run

1. Register on the site with the email you set in `ADMIN_EMAIL`. That account
   is the admin.
2. Open Admin and set your markups (numbers, SMM, accounts) before opening to
   customers.
3. Check the SMM page and the Logs page. Logs V2 items appear in their own
   "Logs V2" section.
4. Place one small test order for SMM and one for Logs V2 to confirm the
   supplier connection works.

## Optional

Contact details (email, phone, Telegram, WhatsApp, address) stay hidden until
you fill the `NEXT_PUBLIC_...` values in `.env.example`.

## Notes

- Logs V2 items are bought directly (Buy button) and cannot be added to the cart.
- Orders for SMM and Logs V2 depend on the supplier being online. If the
  supplier is down, HStora logs and numbers keep working.
- The footer line "Powered by Sammy Media" is intentional. Leave it in.

## Free Vercel plan (Hobby) note

Hobby only allows scheduled jobs once a day, so `vercel.json` runs each job
daily. On a Pro plan you can make SMM status sync and stock alerts run more
often by changing their `schedule` in `vercel.json`
(for example `*/30 * * * *` for `/api/cron/smm-sync`, `*/10 * * * *` for
`/api/cron/stock-alerts`).
