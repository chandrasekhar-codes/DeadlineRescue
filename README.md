# Deadline Rescue

Deadline Rescue is a student planner that turns class announcements into deadlines you can review, track, and complete. It keeps assignments, study links, and milestones in one workspace.

[Open Deadline Rescue](https://deadlinerescue.rightcabin512.chatgpt.site/)

## Getting started

1. Open the website and choose **Continue with Google**. Use the same account on another device to reopen your saved workspace.
2. Open **Capture**, paste a class announcement, and choose **Extract details**. Review the suggested title, date, time, and link before saving. Use **Add deadline** when you want to enter details yourself.
3. Use **Deadlines** or **Calendar** to see what’s due. Mark tasks complete as you finish them, or open **Insights** to plan the next seven days.
4. Open **More actions** on a task to export it to a calendar or download a read-only milestone snapshot for teammates.

On desktop, press **Ctrl+K** or **⌘K** for Quick Add. Try `Submit DSA lab report tomorrow at 5pm #college !high` and review the parsed fields before saving.

## Features

| Feature | What it does |
| --- | --- |
| Dashboard and deadline tracker | See workload counts, search and filter deadlines, and track assignments from entry through completion. |
| Priority matrix and focus mode | Use the list or a four-quadrant priority matrix. Visual urgency and countdowns show what’s due soon. Panic mode narrows the list to urgent work due today. |
| Milestones and personal targets | Break a task into smaller steps, track progress, and set a personal target before the official deadline. |
| Weekly planning and repeat deadlines | See what’s due over the next seven days. Select **Weekly** in the **Repeat** field to create the next occurrence when you complete the current one. |
| Message capture and resources | Review suggestions from pasted announcements and save study links and notes in a searchable library. |
| Calendar, reminders, and sharing | Export a deadline as an `.ics` file, choose browser reminder intervals, and share a read-only milestone JSON snapshot. |
| Google sign-in and cloud sync | Restore deadlines and resources across devices. When browser storage is available, unsynced edits can be recovered after a reload. Edits to different items merge, and the app asks before applying conflicting edits to the same item. |
| Backup and account controls | Export or import a full JSON backup, read the privacy and support page, or delete cloud account data from Settings. |
| Responsive interface | Use liquid-glass navigation, Daylight or another ambient appearance, and optional completion sounds. Hover highlights individual cards, and the interface respects reduced-motion settings. |

**What to know.** Capture reads messages you paste manually, so you can correct ambiguous dates before saving. Browser reminders require the site to stay open. For reminders when it’s closed, import the deadline into your calendar and check that its alert is enabled. Milestone snapshots are files teammates can open in **Settings & backup**. Each snapshot reflects the progress at the time of export.

## Development

Install Node.js and npm, then clone the repository and run:

```bash
git clone https://github.com/chandrasekhar-codes/DeadlineRescue.git
cd DeadlineRescue
npm ci
npm run typecheck
npm test
npm run build
```

The build bundles the React navigation and sign-in UI, then produces the server entry point in `dist/server/index.js`. To run the full app on another deployment, use a compatible Worker runtime, bind a D1 database as `DB`, apply the migrations in `drizzle/`, and set `GOOGLE_CLIENT_ID` to a Google Web client ID authorized for that deployment’s origin. The sign-in and sync routes require the Worker and database. GitHub commits and live deployments are managed separately.

| Path | Purpose |
| --- | --- |
| `dist/index.html`, `dist/app.js`, `dist/style.css` | Dashboard, deadline workflows, and base styles. |
| `src/`, `components/ui/`, `styles/` | React and TypeScript UI components, with separate stylesheets. |
| `server/`, `drizzle/` | Account sessions, workspace validation, cloud persistence, and database migrations. |
| `scripts/`, `tests/` | Build tools and regression tests. |

## Project documentation

- [Product brief and implementation plan](docs/product-brief-and-plan.md)
- [Build log](docs/build-log.md)
- [Feature checklist](docs/feature-checklist.md)
- [Navigation notes](NAVIGATION.md)
- [Typography and layout notes](TYPOGRAPHY.md)

## Credits

- UI elements were sourced from and adapted from [21st.dev](https://21st.dev/). Original component credits are preserved in the source.
- ChatGPT was used for backend functionality changes and deployment of the website.
