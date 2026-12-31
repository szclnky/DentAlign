# DentAlign

**Live demo:** https://dentalign-ebon.vercel.app

A dental clinic website where patients book visits online and the clinic reviews each request. It includes an assistant that answers from clinic-approved documents and suggests real open times.

See [PROGRESS.md](PROGRESS.md) for what is finished and what is still planned.

## Run it on your computer

You need Node.js 24. No accounts or keys are required.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The first load takes about 10 seconds or more while a local database is created in `.data`.

Local sample accounts, which are never created in a real database:

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@dentalign.test` | `dentalign-admin` |
| Patient | `ana@dentalign.test` | `dentalign-patient` |

## Commands

| Command | What it does |
|---|---|
| `npm test` | Tests the booking, security and assistant rules against an in-memory PostgreSQL |
| `npm run typecheck` and `npm run lint` | Check the code |
| `npm run build` | Makes the production build |
| `npm run db:migrate` | Creates or updates the tables in the database named in `.env.local` |
| `npm run db:admin` | Creates an administrator, or resets their password |

## How it is built

- **Website and server:** Next.js 16, React 19, Tailwind CSS 4
- **Database:** PostgreSQL. Supabase Free in production, PGlite on your computer, with the same schema in `db/migrations`
- **AI:** Gemini free tier, called only from the server (`src/lib/ai`)

| Folder | Contents |
|---|---|
| `src/app` | Pages, API routes and server actions |
| `src/components` | Shared interface parts |
| `src/lib` | Booking rules, sign-in, database and AI code |
| `tests` | Automated tests |
| `DentAppoint` | The original browser-only demo, unchanged |

## Booking rules

- Visits start from 9:00 AM to 4:00 PM, every 30 minutes, in Philippine time, up to 90 days ahead.
- A request starts as Pending and holds its time. The clinic approves it or cancels it, and marks it Completed once the visit has started.
- A visit blocks its full length. A 45-minute filling at 10:00 also blocks 10:30.
- The database refuses overlapping active visits for one dentist, even if two people book at the same moment.
- Patients can cancel or move a pending request before it starts, and an approved visit up to 24 hours before. A moved visit goes back to Pending and frees its old time at once.
- A patient can hold five upcoming visits.

## The assistant

1. Messages about urgent symptoms, medicine or the person's own appointments are answered by fixed rules and never sent to an AI model.
2. For other messages, the server finds matching passages by meaning (vector search) and by keyword.
3. Gemini answers from those passages only, and the source is shown.
4. For booking requests, Gemini only extracts the service, date and time. The server then looks up real open times, and the patient still reviews and sends the request.

Without a key, or when the free quota runs out, it replies with the best-matching passage and says so. It never switches to a paid model.

## Put it online for free

1. **Supabase:** create a Free project. Under Connect, copy the Transaction pooler string.
2. Copy `.env.example` to `.env.local`. Fill in `DATABASE_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Run `npm run db:migrate`, then `npm run db:admin`. Then remove `ADMIN_PASSWORD` from the file.
4. **Google AI Studio (optional):** create an API key in a project without billing, and set `GEMINI_API_KEY`. Then open Knowledge in the admin area and choose Rebuild search.
5. **Vercel:** import the GitHub repository on the Hobby plan. Add `DATABASE_URL` and `GEMINI_API_KEY` as environment variables, then deploy.

For stronger protection, also set `DATABASE_CA_CERT` to Supabase's CA certificate. Without it the database connection is encrypted, but the server's identity isn't verified.

## Free plan limits

Plans change, so check them again before you launch.

- Supabase Free allows 500 MB per project and may pause a project after about a week with little activity ([billing](https://supabase.com/docs/guides/platform/billing-on-supabase), [pausing](https://supabase.com/kb/faqs/platform/free-project-pausing)).
- Google may use content sent on Gemini's free tier to improve its products ([pricing](https://ai.google.dev/gemini-api/docs/pricing)). The app removes emails and phone numbers from messages first. It caps AI use at 200 replies a day.
- Vercel describes Hobby as for personal or non-commercial use. Check its [terms](https://vercel.com/legal/terms) before running a real clinic on it.

## Privacy and data care

- Passwords are hashed with scrypt. Only a hash of each session token is stored.
- Row-level security is on for every table with no public policies, which closes Supabase's public API.
- Patients can edit their details or delete their account. Past visits stay in the totals without a name.
- **Backups:** Don't rely on the free plan for backups. Export the database regularly with `pg_dump` and store the file securely.
- **Retention:** the clinic should decide how long to keep records and get its own advice on the Data Privacy Act of 2012.

## Known limits

- No email or SMS. Updates appear on the site only.
- No "forgot password" link, because that needs an email service. A patient who forgets their password can't recover the account themselves.
- Knowledge files can be `.txt` or `.md`, not PDF.
- The clinic documents are samples. Replace them with approved text before real use.
