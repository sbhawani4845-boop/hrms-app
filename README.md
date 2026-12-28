# Business Solution HRMS (v0.1, hiring)

Hiring software that does about 80% of the work. The system reads CVs, scores candidates, suggests shortlist or reject, and finds interview slots. You approve or change each suggestion with one click.

Plain HTML/CSS/JS. No build step, no login, works on GitHub Pages.

**Live:** [Demo](https://sbhawani4845-boop.github.io/hrms-app/?mode=demo) · [Try it](https://sbhawani4845-boop.github.io/hrms-app/?mode=try)

This is a standalone repository. It does not depend on the Business Solution website or on the other apps (CRM, Accounting, ERP, Dashboards), and each of those gets its own repository.

## Two ways in

| Mode | URL | What it does |
|---|---|---|
| Demo | `index.html?mode=demo` | Guided 13-step tour with tooltips over sample data. Resets on every visit. |
| Try | `index.html?mode=try` | Full test version with sample data, saved in this browser (localStorage). "Reset sample data" restores it. |

Optional: add `&theme=neon|colorful|corporate` to pick a style. The choice is saved under the localStorage key `bs-theme`, the same key the website uses.

## Linking from the website (later)

Not done yet, on purpose: the website and the apps stay separate for now. When the demo goes on the website:

1. Publish this repository on GitHub Pages, for example at `https://<user>.github.io/hrms/`.
2. In this repository, set `websiteUrl` in `js/config.js` so the logo links back to the website.
3. In the website repository, put the full URLs in `APP_LINKS` in `script.js`:

```js
"HRMS": { demo: "https://<user>.github.io/hrms/?mode=demo", try: "https://<user>.github.io/hrms/?mode=try" },
```

If the website and the apps are all served from `<user>.github.io`, they share localStorage, so the style picked on the website carries over to the apps. On different domains, add `&theme=...` to the links instead.

## Features

- **Job openings**: create and edit role, skills, location, minimum experience and interview panel. Type a role and the system suggests skills. Editing a job re-scores its candidates.
- **Add candidate**: paste CV text and click **Extract details**. The system fills name, email, phone, skills, experience and city, and picks the best-fit job. Auto-filled fields are marked ✨ auto. Check them, then **Approve & save**. You can also fill the form by hand. Three sample CVs are built in (one is a duplicate, to show the block).
- **Auto-shortlisting**: match % = skills 60 + experience 30 + location 10, with a short reason (for example "4/5 skills · 3 yrs vs 2+ needed · missing REST API"). 55% or more suggests Shortlist, less suggests Reject.
- **Pipeline board**: Applied → Shortlisted → Interview → Offer → Hired / Rejected. Drag cards between stages, or open a card and use the Move buttons. Moving a card to Interview opens the scheduler.
- **Interview scheduling**: when a candidate is shortlisted, the system suggests the earliest one-hour slot where the candidate and every panel member are free, within panel availability. Approve books it in one click. Change shows six free slots, or you can pick any time. Reschedule and cancel are on the Interviews tab.
- **Checks before saving**: missing required fields, invalid email or phone, duplicate candidate (same email or phone), duplicate job, candidate or panel member double-booked, time in the past, panel member not available.
- **Suggestions inbox**: every pending suggestion with Approve and Change buttons, plus Approve all.
- **Audit log**: every approval, change, stage move and booking, with the time and who did it. Use "Acting as" in the header to switch between the sample users.
- **Three styles**: Neon, Colorful and Corporate, the same as the website, shared through `bs-theme`.

## Structure (ready to move to a backend)

```
hrms-app/
  index.html      page shell + theme boot
  js/config.js    outside links (website URL); the only file that knows about the website
  css/app.css     the three themes + layout
  js/engine.js    pure rules: CV parsing, scoring, validation, slot finding (no DOM, no storage)
  js/seed.js      sample data (dates relative to today)
  js/store.js     store (localStorage) + service (every workflow action, validation, audit)
  js/app.js       UI: views, forms, modals
  js/tour.js      guided demo
```

The UI only calls `HR.service.*`. To add a backend, put `engine.js` rules on the server, change `store.js` to call an API, and keep `app.js` as it is. The service calls are synchronous today, so they will need to become async (promises).

## Run locally

From this folder:

```powershell
python -m http.server 8766 --bind 127.0.0.1
```

Then open http://127.0.0.1:8766/index.html?mode=demo

## Make it a Git repository

```powershell
git init -b main
git add .
git commit -m "HRMS v0.1: hiring"
```

Then create an empty `hrms` repository on GitHub, push to it, and turn on Pages (Settings → Pages → Deploy from branch `main`, folder `/`).

## Not built yet

- Real accounts and roles. "Acting as" is a stand-in for login.
- Interview feedback, scorecards, and offer letters.
- Email or WhatsApp invites to candidates and the panel.
- Uploading CV files (PDF/DOCX). Only pasted text is supported for now.
- Panel availability is fixed sample data and cannot be edited in the interface yet.
- Times use the browser's time zone.
