# Demo version (no backend needed)

This copy runs on its own. The API is mocked in `src/mock` with sample data, so you don't need Docker, the backend or the AI service. The screens and styles are the same as in the full project.

```
npm install
npm run dev
```

Open http://localhost:3000 and sign in:

| Role | Email | Password |
| --- | --- | --- |
| Super admin | admin@university.edu.pk | Admin@123 |
| FYP coordinator | coordinator.se@university.edu.pk | Demo@123 |
| Supervisor | usman.tariq@university.edu.pk | Demo@123 |
| Student (group leader) | se-2022-001@student.university.edu.pk | Demo@123 |
| Student (no group) | se-2022-004@student.university.edu.pk | Demo@123 |
| Rector | rector@university.edu.pk | Demo@123 |
| Dean | dean.iet@university.edu.pk | Demo@123 |
| Head of department | hod.se@university.edu.pk | Demo@123 |

- Changes are saved in your browser only. To start again, run `localStorage.removeItem("fyp_mock_db")` in the browser console and refresh.
- AI features give ready-made samples. The FYP assistant can use a real AI model, see below.
- Files you upload are kept in this browser only.
- To use the real backend, copy `.env.local.example` to `.env.local`, set `NEXT_PUBLIC_USE_MOCK=false` and restart.

## Let the assistant answer any question

1. Create a free key at https://aistudio.google.com/apikey.
2. Make a file named `.env.local` in this folder with this line: `GEMINI_API_KEY=your-key`
3. Stop the app with Ctrl + C and run `npm run dev` again.

Never upload `.env.local` to GitHub, and don't host the demo publicly with your key in it: every visitor could use up your limit.

## How it works

`src/lib/api.js` sends each request to `src/mock/adapter.js`, which finds the matching function in `src/mock/routes`. The sample rows are in `src/mock/data.json`.

---

# FYP Portal — Frontend

Next.js 15 + Tailwind CSS. Talks to the backend at `NEXT_PUBLIC_API_URL`.

## Run it

The backend must be running first (`npm run dev` in `backend`).

```bash
cd frontend
npm install
copy .env.local.example .env.local     # macOS/Linux: cp .env.local.example .env.local
npm run dev
```

Open http://localhost:3000 and use the demo account buttons on the login page.

## Structure

```
src/
├── app/
│   ├── login/                 Login page with the animated journey
│   ├── (app)/                 Every signed-in page (login + role checks in layout.jsx)
│   │   ├── student/           Dashboard, group, supervisors, requests, proposal, results
│   │   ├── workspace/[groupId]/  Shared project workspace with tabs
│   │   ├── supervisor/        Dashboard, requests, evaluations, broadcast, profile
│   │   ├── admin/             Coordinator and super admin screens
│   │   ├── leadership/        Overview, departments, at-risk, archive
│   │   └── notifications, announcements, hall-of-fame, account
│   ├── layout.jsx, providers.jsx, globals.css
├── components/
│   ├── shell/                 Sidebar, top bar, notification bell
│   ├── ui/                    Buttons, panels, journey rail, progress ring, stats…
│   └── charts/                Recharts domain bars and trend lines
└── lib/
    ├── api.js                 Axios client: adds the token, handles expired sessions
    ├── auth.jsx               Login state
    ├── socket.jsx             Live notifications over Socket.io
    ├── nav.js, roles.js       Menus and access per role
    └── journey.js, format.js  FYP stages, dates
```

## Design

- Colours: forest `#12392D`, paper `#F5F6F2`, ink `#16201B`, marigold accent `#E2A229`; green/amber/red for project health.
- Type: Bricolage Grotesque (headings, numbers), IBM Plex Sans (text). Bundled locally, no internet needed.
- The journey rail (form group → archive) is the visual signature used across dashboards.
- Animations respect the operating system's "reduce motion" setting.

## Screens

- **Student:** dashboard, my group (create, invite, members, GitHub), find a supervisor, requests, proposal (drafts, versions, originality check), results
- **Project workspace** (students, supervisor, coordinator, panel): overview with milestone timeline, task board with drag and drop, submissions with versions and review, meeting logs, live chat, contribution charts, GitHub commits, supervisor's private notes and proposal review
- **Supervisor:** my groups, requests (accept/decline), evaluations (marking with rubrics), message all groups, profile
- **Coordinator:** dashboard, groups, proposals, supervisor allocation, users, sessions and milestones, department rules, evaluation (rubrics, panels, results, publishing, archiving), awards, announcements
- **Super admin:** everything the coordinator has across departments, plus institutes and departments
- **Leadership:** overview with charts and forecasts, departments and supervisors, projects needing attention, project archive
- **Everyone:** notifications, announcements, Hall of Fame, my account

AI features (originality check, supervisor suggestions, meeting summaries) show a friendly "not switched on yet" message until the AI service is built.
