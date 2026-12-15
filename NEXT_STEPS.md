# AgroScan: where we stopped and what comes next

_Last updated: 15 Dec 2026_

## Status
- v2.1 is built: React + Express + PostgreSQL, farmer app, agronomist desk, admin panel, Pro plan (MoMo or manual), outbreak map and alerts, farmers market, offline scans, EN/RW, and private Supabase photo storage.
- 19 server tests pass. **Nothing has been run end to end against Supabase or Render yet.**

## Deployment checkpoint
- Render Blueprint added for Supabase Postgres, Supabase Storage, API, and static client.
- Configure `DATABASE_URL`, the private Storage secret, admin credentials, `CLIENT_ORIGIN`, and `VITE_API_URL` in Render before deploying.
- The new Supabase database starts with seeded tables; existing MySQL data is not imported automatically.

## To test (README has the full checklist)
1. Register farmer with district and phone, scan without an AI key, see it in the agronomist queue.
2. Admin adds an expert; expert reviews; farmer sees the answer.
3. Upgrade: manual "Mark paid", then MoMo sandbox.
4. Outbreak alert: set threshold to 1, scan a disease, check the alert.
5. Market: create a listing, reveal phone from a second account.
6. Offline: scan with no internet, go online, check upload.

## Before selling
- [ ] Measure accuracy on real Rwandan photos (a few hundred, labelled by agronomists)
- [ ] Agronomist/RAB review of `server/src/seedData.js`
- [ ] Native-speaker review of Kinyarwanda (`client/src/i18n.js`)
- [ ] Privacy policy and consent text (Law N° 058/2021); decide hosting and photo retention
- [ ] HTTPS, database and uploads backups, monitoring
- [ ] Real MoMo account and SMS account (Africa's Talking), test, then go live

## Done since
- Cooperative dashboard (join code, manager role, members, scans, monthly CSV). Not yet tested end to end.

## Ideas for later
- Farm notebook with follow-up re-scan reminders
- District agronomist role (sees only their district)
- Airtel Money payments
- Crop calendar and weather tips
- Farm records (fields, treatments, costs)
- Sell to cooperatives with a group dashboard
- Voice reading of results in Kinyarwanda for low-literacy users
- Better map with real district boundaries
- Mobile app wrapper (PWA install prompt first)

## Decisions we still need
- Price of Pro and who pays AI costs
- Pilot district(s) and which agronomists review scans
- Company or cooperative name that will sell it
