# Tripple M Bros — LL Exam Service Portal

A starter website with a public LL service request form, reference tracking, staff login, and admin dashboard.

## Included
- Customer-facing LL Test Online banner (the supplied image is used as the clickable service banner/hero).
- Customer request form and reference number.
- Free service-request workflow: no wallet, recharge, payment collection, or automatic fee deduction.
- Staff login and request dashboard.
- Admin login, status management, staff account creation and enable/disable.
- SQLite database.

## Important limits
This is an independent service-request and status portal. It does **not** connect to Parivahan/Sarathi, conduct an LL test, or submit government applications automatically. Never collect government portal passwords, OTPs, Aadhaar details, or other login credentials in this site. The supplied banner is displayed as an image; it does not authorize or imply government affiliation.

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and set a long random `SESSION_SECRET` and a strong `ADMIN_PASSWORD`.
3. Run `npm install`.
4. Run `npm start`.
5. Open `http://localhost:3000`.

Default username is `admin`; set your own password in `.env` before first launch. The initial admin account is created only when the database is empty for that username. Keep `.env` private.

## Deployment
Deploy the Node app on a host that supports persistent disk storage and set the environment variables from `.env.example`. Mount persistent storage for `portal.sqlite`. A purely static host will not run this backend. Use HTTPS in production. For a public deployment, configure a production-grade persistent session store and backups before handling real customer information.
