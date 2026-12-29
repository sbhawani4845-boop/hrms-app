# Business Solution HRMS (v1.0)

End-to-end HR software where the system does about 80% of the work. It sets up your organization from an industry template, makes employee codes, turns attendance-machine punches into pay days, prepares payroll, scores candidates, drafts letters and suggests ratings. You approve or change each suggestion with one click.

Plain HTML/CSS/JS. No build step, no login, works on GitHub Pages, installable on phones.

**Live:** [Demo](https://sbhawani4845-boop.github.io/hrms-app/?mode=demo) · [Try it](https://sbhawani4845-boop.github.io/hrms-app/?mode=try)

This is a standalone repository. It does not depend on the Business Solution website or on the other apps (CRM, Accounting, ERP, Dashboards); each of those gets its own repository.

## Two ways in

| Mode | URL | What it does |
|---|---|---|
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

- **Home**: one inbox for every suggestion (missing punch, leave, interview slot, offer, new employee, hiring need, monthly payroll) with Approve, Change and Approve all. Headline numbers on top.
- **My space** (employee self-service, phone-first): punch in/out, this month's attendance, leave balance and apply, payslips, my KPIs, policies to acknowledge, my letters.
- **Organization**: structure tree with filled/approved per role, roles with bandwidth and KRA/KPI editor (ready KRA sets load in one click), branches, org chart from reporting lines (managers over their span are flagged), company settings, employee-code pattern (`{PREFIX}`, `{BR}`, `{YY}`, `{SEQ}`), shift.
- **People**: directory with search, filters and CSV export. Add employee: code preview, manager suggestion, CTC defaulted to the band middle, salary split preview; PAN, IFSC, phone and duplicate checks. Bulk add by paste. Profile with job, pay, attendance strip, leave, performance and letters. Exit (blocked while someone still reports to the person).
- **Manpower plan**: approved vs filled for every role and department. A gap becomes a suggested job opening with skills, branch and interview panel pre-filled.
- **Hiring**: paste a CV → fields extracted and scored (skills 60, experience 30, location 10). Shortlist → interview slot found where candidate and panel are free. Offer → offer letter drafted from the role band. Accepted → employee created with code, manager and appointment letter. Pipeline board with drag and drop; no double-booking.
- **Attendance & leave**: today board, monthly register (present, late, half day, absent, missing punch, leave, holiday) with CSV export, attendance machines, leave requests with balance and overlap checks, holidays and shift. Missing punches become regularisation suggestions.
- **Payroll**: the month is prepared from CTC and attendance. Basic 40% of CTC, HRA 50% of Basic in metros (40% elsewhere), special allowance; PF, ESI, professional tax by state, TDS on the new regime (FY 2025-26). Missing bank or PAN blocks approval until fixed or held; net changes over 15% are flagged. Hold and bonus/recovery per line. After approval: printable payslips, bank transfer file, PF/ESI/PT/TDS summary.
- **Performance**: quarterly scorecards from each role's KRAs and KPIs. Enter actuals; KPI scores (lower-is-better handled), KRA weights and a suggested rating are calculated. Change the rating with a reason; it is logged.
- **Letters & policies**: offer, appointment, increment, experience and relieving letters from editable templates (`{{name}}`, `{{ctc}}`…), amount in words in the Indian system, print or save as PDF. An increment letter also updates the CTC. Policies with acknowledgement tracking and reminders; editing a policy creates a new version and asks everyone again.
- **Audit log**: every approval, change and action, with who did it and when.

**Who sees what** ("Acting as" in the header is a stand-in for login): HR sees everything; a Manager sees My space, People, Hiring, Attendance and Performance; a Recruiter sees My space, People, Manpower, Hiring and Letters; an Employee sees only My space.

## Attendance machines

Today (no server needed): export the punch log from the machine (USB or its software) and import it on **Attendance → Machines → Import punch file**. Any CSV/text line with the machine user ID and a date-time is read (ZKTeco and eSSL exports included; `yyyy-mm-dd` and `dd/mm/yyyy`). Each employee's **Machine ID** links their punches; unknown IDs are listed; duplicates are skipped. **Sync now** simulates a pull.

With the backend (next phase): ZKTeco/eSSL machines support "ADMS push" — the machine posts every punch to a server URL in real time. The plan is a small endpoint (`/iclock/cdata`) that receives punches and writes them through the same `importPunches` service, so the screens do not change.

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
  js/store.js           store (localStorage) + service: every action, validation, audit, suggestions
  js/app.js             shell: router, nav, modal, toast, Home inbox, audit
  js/views/*.js         one file per module
  js/tour.js            guided demo
```

The rule files have no DOM and no storage. The UI only calls `HR.service.*`. To add a backend, move the rules to the server, change `store.js` to call an API, and keep the views. Service calls are synchronous today and will become async (promises).

## Run locally

```powershell
python -m http.server 8766 --bind 127.0.0.1
```

Then open http://127.0.0.1:8766/?mode=demo

## Publishing

Pushing to `main` updates GitHub Pages automatically (Settings → Pages → Deploy from branch `main`, folder `/`).

## Linking from the website (later)

Not done yet, on purpose. When the demo goes on the website: set `websiteUrl` in `js/config.js` so the logo links back, and put the full URLs in `APP_LINKS` in the website's `script.js`.

## Important

- Payroll and tax rules are simplified for a demo (major states' professional tax, new tax regime only, no LWF, gratuity or arrears). Check with your CA before paying real salaries.
- Data stays in the browser: no accounts, no server, nothing is sent anywhere. Clearing browser data clears it.

## Not built yet

- Real login, roles and permissions on a server; multi-company.
- Live machine push (ADMS) and GPS punch — need the backend.
- Email / WhatsApp sending of letters, payslips and interview invites.
- CV and document file upload (PDF/DOCX); e-signature on letters.
- Full statutory filings (ECR file for PF, ESI return, Form 16), old tax regime, investment declarations.
- Shift rosters and overtime; loans and advances; expense claims; assets; exit full-and-final settlement.
