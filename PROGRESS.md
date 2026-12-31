# DentAlign progress

**Overall: about 90%.** Updated December 31, 2026.

**Current phase:** 10, QA and release
**Current task:** connect and test the free Gemini key
**Next:** push to GitHub, deploy to Vercel, test the live site

Statuses: NOT STARTED, IN PROGRESS, PENDING, ON HOLD, TESTING, BLOCKED, NEEDS REVISION, DONE. DONE means built and checked on this computer.

| # | Phase | Status |
|---|---|---|
| 1 | Inspect the project | DONE |
| 2 | Foundation | DONE |
| 3 | Database and sign-in | DONE |
| 4 | Appointments | DONE |
| 5 | AI chatbot | TESTING |
| 6 | Knowledge search (RAG) | TESTING |
| 7 | AI appointment assistant | TESTING |
| 8 | Admin insights | TESTING |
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
- PENDING: test with the real Gemini service (needs a free key)

## 6. Knowledge search (RAG)
- DONE: add, edit and remove documents, with text file loading
- DONE: splitting, vector and keyword search, named sources, honest unknown answers
- PENDING: check answer quality with real Gemini embeddings

## 7. AI appointment assistant
- DONE: understands service, date, time and dentist, and offers only real open times
- DONE: patient must review and send the request
- PENDING: check with the real Gemini service

## 8. Admin insights
- DONE: totals, trends, popular services, busy hours and days
- PENDING: check the AI summary with the real Gemini service

## 9. Design and interaction
- DONE: design system and tooth-shaped time picker
- DONE: checked from 360 to 1920 pixels wide, by keyboard and with reduced motion

## 10. QA and release
- DONE: 32 automated tests, browser run of the patient and admin flows
- DONE: README and setup guide
- DONE: local commits
- NOT STARTED: push to GitHub (needs approval)
- NOT STARTED: deploy to Vercel (needs approval)
- NOT STARTED: test the live site
- NOT STARTED: clinic replaces the sample documents

## Optional later
- ON HOLD: email reminders and password reset, which need an email provider
- ON HOLD: PDF documents in the knowledge base
