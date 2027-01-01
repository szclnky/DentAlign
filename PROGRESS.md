# DentAlign progress

**Overall: about 99%.** Updated January 1, 2027.

**Current phase:** 10, QA and release
**Current task:** replace the sample clinic information (owner)
**Next:** choose a stronger database password before real patients use the site

Statuses: NOT STARTED, IN PROGRESS, PENDING, ON HOLD, TESTING, BLOCKED, NEEDS REVISION, DONE. DONE means built and checked on this computer.

| # | Phase | Status |
|---|---|---|
| 1 | Inspect the project | DONE |
| 2 | Foundation | DONE |
| 3 | Database and sign-in | DONE |
| 4 | Appointments | DONE |
| 5 | AI chatbot | DONE |
| 6 | Knowledge search (RAG) | DONE |
| 7 | AI appointment assistant | DONE |
| 8 | Admin insights | DONE |
| 9 | Design and interaction | DONE |
| 10 | QA and release | IN PROGRESS |

## 1. Inspect the project
- DONE: read the original demo, its rules and its problems
- DONE: check free-tier terms for Supabase, Gemini and Vercel

## 2. Foundation
- DONE: Next.js project, dependencies, environment template
- DONE: local database that needs no account

## 3. Database and sign-in
- DONE: schema, migrations, starter data
- DONE: sign-up, sign-in, sessions, roles, attempt limits
- DONE: row-level security, tested with an outside role
- DONE: tables created on Supabase Free, booking rules tested there
- DONE: administrator account created, sign-in tested on Supabase

## 4. Appointments
- DONE: availability, visit lengths, time off, past-date checks
- DONE: double-booking protection, tested with two simultaneous bookings
- DONE: approve, decline, cancel, reschedule, complete
- DONE: notifications on the site and an admin activity log

## 5. AI chatbot
- DONE: chat page, history, suggestions, retry, limits
- DONE: urgent and medical safety replies
- DONE: Gemini connection, tested with simulated replies and errors
- DONE: tested with the real Gemini service (free Flash-Lite model), with retries when it is busy

## 6. Knowledge search (RAG)
- DONE: add, edit and remove documents, with text file loading
- DONE: splitting, vector and keyword search, named sources, honest unknown answers
- DONE: search index built with real Gemini embeddings, sample questions checked

## 7. AI appointment assistant
- DONE: understands service, date, time and dentist, and offers only real open times
- DONE: patient must review and send the request
- DONE: booked from a real AI suggestion on the Supabase database

## 8. Admin insights
- DONE: totals, trends, popular services, busy hours and days
- DONE: AI summary request checked with the real Gemini service and sample numbers

## 9. Design and interaction
- DONE: design system and tooth-shaped time picker
- DONE: checked from 360 to 1920 pixels wide, by keyboard and with reduced motion

## 10. QA and release
- DONE: 33 automated tests, browser run of the patient and admin flows
- DONE: README and setup guide
- DONE: local commits
- DONE: pushed to GitHub, `main` holds the latest version
- DONE: deployed to Vercel Hobby at https://dentalign-ebon.vercel.app
- DONE: live site tested as a visitor and a patient, including the real AI assistant
- DONE: owner confirmed the live admin area works
- DONE: database password and Gemini key replaced, live site checked again
- PENDING: try the AI summary button on the live Insights page
- PENDING: stronger database password before real use
- NOT STARTED: clinic replaces the sample documents

## Optional later
- ON HOLD: email reminders and password reset, which need an email provider
- ON HOLD: PDF documents in the knowledge base
