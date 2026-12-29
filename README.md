# Business Solution HRMS (v1.4)

End-to-end HR software where the system does about 80% of the work. It sets up your organization from an industry template, makes employee codes, turns attendance-machine punches into pay days, prepares payroll, scores candidates, drafts letters and suggests ratings. You approve or change each suggestion with one click.

Plain HTML/CSS/JS, installable on phones. **For now it runs on this computer only** (no database, no login): your company is saved in the browser, with Export / Import backup. A Supabase (PostgreSQL) backend with login is built in and switches on when its keys are put in `js/config.js` at go-live.

**Live:** [Demo](https://sbhawani4845-boop.github.io/hrms-app/?mode=demo) · [Try it](https://sbhawani4845-boop.github.io/hrms-app/?mode=try)

This is a standalone repository. It does not depend on the Business Solution website or on the other apps (CRM, Accounting, ERP, Dashboards); each of those gets its own repository.

## Ways in

| Mode | URL | What it does |
|---|---|---|
| **Your company (local)** | `/` | The default while `js/config.js` has no database keys. Starts with the 4-step setup; everything is saved in this browser on this computer. **Export backup** downloads one file with all your data; **Import backup** loads it back (or onto another computer). Updates to the app keep your data. |
| Live app (later) | `/` once database keys are set | Sign in with email + password. Data in the database, shared by everyone in the company, each person seeing what their role allows. |
| Demo | `?mode=demo` | Guided 16-step tour over a sample company. Resets on every visit. |
| Try | `?mode=try` | Full test version with the sample company, saved in this browser (localStorage). **Set up my company** starts from zero; **Reset sample data** brings the sample back. |

Optional: add `&theme=neon|colorful|corporate` to pick a style. The choice is saved under the localStorage key `bs-theme`, the same key the website uses.

## Set up a company in 4 steps

1. **Company**: name, industry, weekly off. The code prefix is filled in from the name.
2. **Structure & roles**: the industry template creates functions → departments → sections → roles. Every role comes with approved positions (bandwidth), max direct reports, a salary band and weighted KRAs with KPIs. Untick what you don't have and adjust positions.
3. **Branches**: click your cities; branch codes and states are filled in.
4. **People** (optional): paste a list from Excel. Roles and branches are matched, employee codes made and managers picked.

Templates: IT & Services, Manufacturing, Retail, Trading & Distribution.

## Modules

- **Home** (HR): today at a glance. Headcount with joiners and leavers, present today, on leave, what is waiting for you, open positions and this month's payroll. Then cards for attendance today (on time, late, on leave, not in yet, with names and a 7-day trend), leave requests and expense claims you can approve or reject right there (balance, notice, team overlap and claim limits already checked), hiring (funnel, interviews this week, requests), coming up in 30 days (holidays, work anniversaries, probation ends, birthdays, scheduled increments) and needs attention (missing bank/PAN, missing punches, managers over span, pending policy acknowledgements, items due). Everything else the system prepared is listed below with Approve / Change and Approve all. **Managers** get their own Home: team today, team leave and claims to decide, hiring requests, interviews they are on, coming up for the team.
- **Expense claims**: employees claim travel, local conveyance/fuel, meals, mobile/internet, medical and other expenses from My space with a photo of the bill. The system checks limits (per claim, month or year), duplicates, the 90-day window, missing bills and claims on leave days. The manager (or HR) approves in one click, or approves less with a reason; approved claims are paid with the next payroll as a non-taxed reimbursement and show on the payslip. Payroll › Expense claims lists everything and sets the limits.
- **My space** (employee self-service, phone-first): punch in/out, this month's attendance, leave balance and apply, expense claims, payslips, my KPIs, policies to acknowledge, my letters.
- **Org chart** (everyone): drawn the way large companies do it. CEO on top, uniform cards (initials, name, title, department, location) with a colour per function, straight connector lines, vacant seats as dashed cards, small teams hanging in a column under their manager, a direct-report count under each card to expand or collapse. *Reporting lines* or *Departments* view (head, positions filled vs approved, roles). Find a person, branch filter, zoom, Fit (whole company), Top levels / Expand all, drag to move, print / PDF.
- **Organization**: structure tree with filled/approved per role, roles with bandwidth, KRA/KPI editor (ready KRA sets load in one click) and **items issued** (what the role gets and how often), branches, company settings, employee-code pattern (`{PREFIX}`, `{BR}`, `{YY}`, `{SEQ}`), shift, and the switch that closes direct adding of people.
- **People**: directory with search, filters and CSV export. While you load your existing staff, add employees one by one or in bulk (code preview, manager suggestion, CTC from the band, PAN/IFSC/phone/duplicate checks). Then **close direct adding**: from then on new people join only through hiring request → approval → job → offer → onboarding. Profile with job, pay and increment history (HR only), attendance strip, leave, items with the person, performance and letters. Exit lists returnable items to collect.
- **Items issued**: each role lists its items, quantity and frequency (e.g. ID card at joining, uniform ×2 every 6 months, safety shoes every year, laptop every 3 years; returnable or not). Industry templates fill sensible defaults. The system lists what is due (joining kits and re-issues) as one suggestion to approve, keeps a register, and shows what to collect from people who left.
- **Manpower plan**: approved vs filled for every role and department. A gap becomes a suggested job opening with skills, branch and interview panel pre-filled.
- **Hiring requests**: any manager or employee raises a request (role, how many, branch, new or replacement, needed by, why). The form shows how it fits the approved plan. HR approves in one click: the job opens (or openings are added to an open one) and, if the request was beyond plan, approved positions are raised and logged. Rejections need a reason the requester sees.
- **Hiring**: paste a CV → fields extracted and scored (skills 60, experience 30, location 10). Shortlist → interview slot found where candidate and panel are free. Offer → offer letter drafted from the role band. Accepted → employee created with code, manager and appointment letter. Pipeline board with drag and drop; no double-booking.
- **Attendance & leave**: today board, monthly register (present, late, half day, absent, missing punch, leave, holiday) with CSV export, attendance machines, leave requests with balance, overlap and "max days at a time" checks, holidays and shift.
- **Leave rules**: for casual, sick and earned leave set days a year, credit frequency (monthly, quarterly or yearly), carry-forward limit, max days at a time, notice and pro-rata for joiners. Leave is credited automatically on the credit date (e.g. 18 EL a year → 1.5 on the 1st of every month); on 1 January balances above the carry-forward limit lapse. New joiners start from their joining month (after the 15th: next month). One click rewrites the Leave policy from the rules. Balance adjustments need a reason and are logged. Missing punches become regularisation suggestions.
- **Payroll**: the month is prepared from CTC and attendance. Basic 40% of CTC, HRA 50% of Basic in metros (40% elsewhere), special allowance; PF, ESI, professional tax by state, TDS on the new regime (FY 2025-26). Missing bank or PAN blocks approval until fixed or held; net changes over 15% are flagged. Hold and bonus/recovery per line. After approval: printable payslips, bank transfer file, PF/ESI/PT/TDS summary.
- **Performance**: quarterly scorecards from each role's KRAs and KPIs. Enter actuals; KPI scores (lower-is-better handled), KRA weights and a suggested rating are calculated. Change the rating with a reason; it is logged.
- **Increments**: an increment matrix turns ratings into suggested raises (default 5★ 15%, 4★ 10%, 3★ 7%, 2★ 3%, 1★ 0%; none for people with under 6 months of service). See the cost to the company, adjust anyone, flag people moving outside their band, then approve: everyone gets an increment letter and the salary changes on the effective date (scheduled ones apply automatically). Single increments from a profile are recorded the same way.
- **Letters & policies**: offer, appointment, increment, experience and relieving letters from editable templates (`{{name}}`, `{{ctc}}`…), amount in words in the Indian system, print or save as PDF. An increment letter records an increment (salary changes on its effective date). Policies with acknowledgement tracking and reminders; editing a policy creates a new version and asks everyone again.
- **Audit log**: every approval, change and action, with who did it and when.

**Who sees what** (in the test version "Acting as" stands in for login): HR sees everything; a Manager sees Home (their team), My space, Org chart, People (no salaries), Hiring (requests, no new jobs), Attendance and Performance; a Recruiter sees My space, Org chart, People, Manpower, Hiring and Letters; an Employee sees My space and the Org chart.

## Going live later: database and login (Supabase)

Not in use right now (`js/config.js` keys are empty). To switch it on: fill in the two keys, run the steps below, then import your local backup.

**One-time setup**
1. Create a Supabase project (region Mumbai). Put its Project URL and *publishable/anon* key in `js/config.js` (both are public by design; never put the `service_role` / secret key in the app).
2. SQL Editor → paste `supabase/schema.sql` → Run. It creates the tables, the access rules and the sign-up functions; it is safe to run again (run it again after updates that change it, e.g. v1.2 added hiring-request rules).
3. Authentication → URL Configuration: Site URL = your app address (e.g. `https://sbhawani4845-boop.github.io/hrms-app/`); add `http://127.0.0.1:8766/` to Redirect URLs for local testing. Keep "Confirm email" on: invites are only accepted from confirmed emails.

**How people get in**
- The first person creates an account, names the company and becomes its **HR Manager**, then runs the same 4-step setup.
- HR invites others in **Users & access** (one by one, or "Invite all" for every employee with an email: managers get the Manager role, the rest Employee). Invitees create an account with that email and land in the company automatically, linked to their employee record. Nothing to send but the app link.
- Forgot password sends a reset link.

**Who can see and change what** (enforced by the database, not just the screens)

| Role | Sees | Can change |
|---|---|---|
| HR Manager / HR Admin | everything in the company | everything |
| Manager | directory, structure, policies; their team's punches, leave and reviews; hiring | approve/reject their team's leave, reviews, hiring |
| Recruiter | directory, structure, policies; hiring | jobs, candidates, interviews |
| Employee | directory, structure, policies; their own punches, leave, letters, reviews, payslips, salary | own app punches, leave requests, policy acknowledgements |

Salary, PAN, UAN and bank details are stored separately and readable only by HR and the person. Payroll runs are HR-only; each employee gets their own payslip record.

**How data is stored:** one `records` table (`company_id, coll, id, emp_id, manager_id, data jsonb`) plus `companies`, `members` and `invites`. The app loads the company after sign-in and saves only the records that changed, about half a second after each action ("all changes saved" in the bar). Punches load for the current and previous two months; the audit log shows the latest 500 entries.

**Moving to AWS later:** everything is plain PostgreSQL. Export with `pg_dump` into RDS/Aurora, replace Supabase login with Cognito (the only Supabase-specific SQL is `auth.uid()`), put a small API (API Gateway + Lambda) in front, and rewrite `js/backend.js` — no other app file talks to the database.

## Attendance machines

Today (no server needed): export the punch log from the machine (USB or its software) and import it on **Attendance → Machines → Import punch file**. Any CSV/text line with the machine user ID and a date-time is read (ZKTeco and eSSL exports included; `yyyy-mm-dd` and `dd/mm/yyyy`). Each employee's **Machine ID** links their punches; unknown IDs are listed; duplicates are skipped. **Sync now** simulates a pull.

Live push (ADMS): ZKTeco/eSSL machines can post every punch to a server in real time. `supabase/functions/iclock` receives them, matches the machine by serial number (Attendance → Machines) and the person by Machine ID or employee code, and saves the punch (machines send local time; India +05:30 by default).
- Deploy: `supabase functions deploy iclock` (uses `supabase/config.toml`, which makes it callable without a login token, as machines can't send one).
- Machines always call `/iclock/...` on the server address and many only speak plain HTTP, so they go through the free Cloudflare relay in `relay/worker.js` (setup steps are at the top of that file). On each machine: Server = your relay domain, Cloud/ADMS on.
- Only registered serial numbers are accepted. Serial numbers are printed on the machines, so for more safety restrict the relay to your offices' IP addresses.

## Mobile app plan

- **Now**: the web app is a PWA. On a phone, open the link and choose *Add to Home Screen* / *Install app*; it opens on My space, works offline for viewing, and the layout switches to a bottom tab bar.
- **Next** (needs the backend + login): wrap the same code with Capacitor for Play Store / App Store, then add native features — GPS-fenced punch with selfie, push notifications for approvals, payslip download, offline punch queue.
- Manager app view: approve leave, regularisation and offers from the phone in one tap (the Home inbox already works on phones).

## Structure (ready to move to a backend)

```
hrms-app/
  index.html            page shell + theme boot
  manifest.webmanifest  PWA (install on phone) · sw.js offline cache · icon.svg
  css/app.css           three themes, layout, print styles for letters and payslips
  js/config.js          outside links (website URL); the only file that knows about the website
  js/engine.js          hiring rules: CV parsing, scoring, validation, slot finding
  js/org.js             templates, codes, employee checks, manpower, span of control
  js/attendance.js      machine file parsing, daily status, monthly summary, leave rules
  js/payroll.js         salary structure, PF/ESI/PT/TDS, monthly run
  js/docs.js            letter templates, amount in words, KPI scoring
  js/seed.js            sample company (dates relative to today)
  js/store.js           store + service: every action, validation, audit, suggestions
  js/backend.js         live database adapter (Supabase today; the one file to change for AWS)
  js/auth.js            sign-in, sign-up, password reset, company picker
  supabase/schema.sql   tables, access rules, sign-up functions
  supabase/functions/iclock  attendance-machine push endpoint · relay/worker.js  HTTP relay for machines
  js/app.js             shell: router, nav, modal, toast, Home inbox, audit
  js/views/*.js         one file per module (access.js = Users & access, live app only)
  js/tour.js            guided demo
```

The rule files have no DOM and no storage. The UI only calls `HR.service.*`. To add a backend, move the rules to the server, change `store.js` to call an API, and keep the views. Service calls are synchronous today and will become async (promises).

## Run locally

Double-click **`start-hrms.bat`**: it starts the app and opens http://localhost:8080 . Close its window to stop.

Or by hand:

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

Your data belongs to the exact address you open (browser storage is per address), so always use **http://localhost:8080** in the same browser, and export a backup regularly. Clearing the browser's site data deletes it.

## Publishing

Pushing to `main` updates GitHub Pages automatically (Settings → Pages → Deploy from branch `main`, folder `/`).

## Linking from the website (later)

Not done yet, on purpose. When the demo goes on the website: set `websiteUrl` in `js/config.js` so the logo links back, and put the full URLs in `APP_LINKS` in the website's `script.js`.

## Important

- Payroll and tax rules are simplified for a demo (major states' professional tax, new tax regime only, no LWF, gratuity or arrears). Check with your CA before paying real salaries.
- Demo and test versions keep data in the browser only. The live app stores data in your Supabase project (back it up from the Supabase dashboard).

## Not built yet

- Mobile OTP, Google sign-in and employee code + PIN logins (email + password only for now).
- GPS / selfie punch; native mobile app (Capacitor).
- Two HR users editing the same record at the same moment: the last save wins (live updates between screens come later).
- Email / WhatsApp sending of letters, payslips and interview invites.
- CV and document file upload (PDF/DOCX); e-signature on letters.
- Full statutory filings (ECR file for PF, ESI return, Form 16), old tax regime, investment declarations.
- Shift rosters and overtime; loans and advances; expense claims; assets; exit full-and-final settlement.
