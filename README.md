# Campus — School Management

Staff, students, attendance, timetable, leave and holidays for one school. Built with Next.js 16, Postgres (Neon) and Drizzle, with a clean, Vercel-style UI (Geist font).

## Features

- **Staff management**: register staff, assign them to departments, link them to logins, see each person's attendance and timetable.
- **Student attendance**: a daily register per class with present, absent, late, half day and leave. "Mark rest present" fills in the remaining students in one click. Class teachers can correct the last 7 days; the principal and admin can correct any day.
- **Staff attendance**: staff check in and check out themselves, and anyone arriving after the configured time is marked late. The principal can mark or correct any day.
- **Classes & timetable**: classes and sections with a class teacher, subject allocation per class, a shared bell schedule, and a weekly timetable editor. A teacher can't be booked into two classes in the same period.
- **Leave management**: parents and teachers apply for leave for students, and staff for themselves. The class teacher or principal approves or rejects it. Approval marks every school day in the range as leave.
- **Reports & analytics**: daily class summary, plus weekly, monthly or custom-range student and staff reports, a daily trend chart and CSV export.
- **Attendance percentage**: calculated automatically. Late counts as present, half day as half, absent and leave as zero. Students below the required percentage (75% by default) are flagged.
- **Admin dashboard**: a different overview for each role (admin/principal, teacher, parent).
- **Role-based access**: Admin, Principal, Teacher (class-teacher rights come from the class assignment), and Parent.
- **Holiday management**: holidays, vacations, extra working days and the weekly working days. Attendance can't be marked on days off, and days off don't count toward percentages.

Parent notifications (SMS/WhatsApp/email) are not included yet.

## Run locally

```bash
npm install
cp .env.example .env          # set DATABASE_URL=pglite:./.data/dev for a local database, and AUTH_SECRET
npm run db:migrate
npm run db:seed               # optional demo school; all demo logins use password123
npm run dev
```

The demo logins are admin@school.test, principal@school.test, ravi@school.test (class teacher, Grade 5 A) and parent@school.test. Without the seed, `/setup` creates the first admin.

## Deploy (Vercel + Neon)

1. Create a Neon database and copy the pooled connection string.
2. Import the repo into Vercel and set `DATABASE_URL` and `AUTH_SECRET` (32+ random characters).
3. Run `npm run db:migrate` once with the production `DATABASE_URL`.

## Tests

```bash
npm test        # unit + integration tests against an in-memory Postgres (PGlite)
npm run typecheck
```
