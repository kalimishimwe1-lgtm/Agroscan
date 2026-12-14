# AgroScan Rwanda 🌾

Crop disease check for Rwandan farmers. React (Vite) + Express + MySQL.
A farmer picks a crop, photographs a leaf, and gets a likely diagnosis with symptoms, what to do now and how to prevent it, in Kinyarwanda or English. Uncertain results go to a human agronomist.

> Continuing later? Read NEXT_STEPS.md first.

## What changed from the old version
- Rebuilt in **React** (frontend) and **Express 5** (backend) on **MySQL**.
- **The old scan screen showed hard-coded fake results.** That is removed. Analysis is now real (vision model) or done by a person.
- Every API route needs a login; users only see their own scans; photos are private and checked by their real file type.
- New: agronomist desk, admin panel, free/Pro plans with a monthly scan limit, 24-disease knowledge base, EN/RW interface, Docker.

## Run it (development)
1. MySQL running. `cd server && cp .env.example .env`, set `DB_PASSWORD` (and `ADMIN_PASSWORD`), `npm install`, `npm run dev`.
   Tables, 7 crops and 24 diseases are created automatically; the admin account is created from `.env`.
2. `cd client && npm install && npm run dev`, open http://localhost:5173
3. Log in as the admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD`). In Admin → Users add your agronomists (role "expert").

## Run it (server, Docker)
`cp .env.example .env`, fill every value (long random `JWT_SECRET`, a strong `ADMIN_PASSWORD`), then `docker compose up -d --build`. Put HTTPS (e.g. Caddy or nginx + Let's Encrypt) in front.

## Version 2.1: four big features
1. **Payments (Pro plan).** Farmers buy AgroScan Pro (price and days set in Admin → Settings).
   - *MTN MoMo:* set `MOMO_*` in `.env`. The app sends a payment request to the farmer's phone and activates Pro when MTN confirms. Built from MTN's Collections API (`requestToPay`); test it in the MTN sandbox (`MOMO_ENV=sandbox`, `MOMO_CURRENCY=EUR`) before going live, and use the base URL and target environment MTN gives you for Rwanda.
   - *Manual (works today, no keys):* the farmer sees your payment instructions (Admin → Settings; if empty, the default is: pay by Mobile Money to 0791 252 294 or 0734 144 458, Ingabire Francine) and a reference; you press **Mark paid** in Admin → Payments to activate Pro. Pro lapses automatically after its end date.
   - Airtel Money is not built.
2. **Outbreak map and alerts.** Farmers choose their district (30 official districts). The map shows confirmed cases per district (counts only). When enough cases of one disease appear in a district in 7 days, an alert is created automatically (threshold in Settings), shown to farmers there, and sent by SMS to those who opted in. Admin → Alerts sends manual alerts. Map positions are approximate district centres, not boundaries.
3. **Farmers market.** Farmers list produce (max 10 active), buyers filter by crop and district. The seller's phone is shown only to signed-in members who tap "Show phone number" (logged). Admin → Marketplace removes bad listings. No payments or delivery are handled.
4. **Offline mode and SMS.** The app opens without internet (service worker) and the crop and disease lists stay readable. Scans taken offline are stored on the phone and sent automatically when the connection returns. SMS uses Africa's Talking (`AT_USERNAME`, `AT_API_KEY`); without keys, no SMS is sent. Analysis itself still needs internet.

5. **Cooperative dashboard.** Admin → Cooperatives creates a cooperative with an automatic join code. In Admin → Users create a user with role **manager** and choose the cooperative. Farmers enter the code in their Profile to join (they are told that the manager will see their name, phone, district and scan results, and can leave any time). The manager sees: overview (members, active members, scans, disease cases, top diseases, scans by crop, warning for high-risk cases), a member list with a "needs attention" flag, the cooperative's scans, and a monthly CSV report that opens in Excel. A manager can only ever see their own cooperative's members and scans; this is enforced on the server (including photos). Managers can also remove members and change the join code.

Not tested here: MoMo and SMS calls (need your accounts), and the whole app against a live MySQL and browser. Run the checklist below on a test server first.

## How diagnosis works
- **With `ANTHROPIC_API_KEY`:** the photo is sent to a vision model with the crop's disease list. The answer is checked in code. A scan is automatically sent to an agronomist when confidence is under 60%, the photo is poor, or the disease is not in the database. Treatments shown to farmers always come from your knowledge base (Admin → Disease library), never from the model. Each scan costs API fees; you pay them.
- **Without a key:** every scan goes to the agronomist queue. Nothing is invented.
- Farmers can ask an agronomist to confirm any result.

## Roles
Farmer (scan, history) · Expert (review queue) · Cooperative manager (own cooperative only) · Admin (users, plans, diseases, messages, settings, activity log).

## Before you sell it (be honest with customers)
1. **Accuracy is not validated.** Test with at least a few hundred labelled photos from Rwandan fields and agronomists, and record the results. Do not promise accuracy you have not measured.
2. **Review the knowledge base** (`server/src/seedData.js`) with RAB or an agronomist. It is cautious general guidance with no doses; have it checked and localized.
3. **Review the Kinyarwanda** text (`client/src/i18n.js`) with a native speaker.
4. **Payments are not built in.** "Pro" is switched on by an admin (Users → plan). Add MTN MoMo / Airtel Money (or a payment provider) for self-service.
5. **Data protection:** the system stores names, phones, districts and farm photos. Rwanda's Law N° 058/2021 applies: add a privacy policy and consent text, and decide where it is hosted and how long photos are kept.
6. Add HTTPS, backups of the database and the uploads volume, and monitoring.
7. This was written without running it against a live MySQL or a browser (no database or network in the build environment). Run through the checklist below on a test server first.

## Test checklist
Register a farmer with a district and phone →  scan without a key (appears in agronomist queue) → add an expert in Admin → expert reviews → farmer sees the result → set a key and scan again → hit the free-scan limit (set it to 1) → admin disable a user → library search → contact form → Kinyarwanda switch → Upgrade (manual: Mark paid in Admin; or MoMo sandbox) → post a market listing and reveal its phone from a second account → turn the phone offline, take a scan, go online and watch it upload → set the alert threshold to 1 and confirm a disease scan creates an alert.

## Tests
`cd server && npm test` (17 tests: image type checks, quota, reading and validating the AI answer, phone numbers, Pro expiry, outbreak rule, districts, join codes, month range, safe CSV cells).
