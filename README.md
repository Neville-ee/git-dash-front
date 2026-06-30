# github-dashboard-frontend

"Repo Pulse" — a live dashboard for GitHub push & pull-request activity. Plain HTML/CSS/JS (no build step), so it deploys as a **Render static site** for free. Charts via Chart.js (CDN).

It polls the backend every 30 seconds and updates:

- **Stat tiles** — open PRs, merged today, pushes today, commits today, contributors. Click a tile to filter the activity stream.
- **24-hour chart** — push vs pull-request volume per hour.
- **Event split** — doughnut of push vs PR.
- **Important messages** — merges, force-pushes, and new PRs.
- **Activity stream** — the live feed, filterable by type.

## Configure

Edit **`config.js`** — the only file you touch. It holds the public backend URL (not a secret):

```js
window.DASHBOARD_CONFIG = {
  BACKEND_URL: 'https://github-dashboard-backend.onrender.com',
  POLL_SECONDS: 30,
};
```

## Run locally

Any static server works:

```bash
npx serve .        # or: python3 -m http.server 5173
```

Point `BACKEND_URL` at `http://localhost:10000` while developing against a local backend.

## Deploy

Render → **New + → Static Site** → connect this repo → Publish directory `.` → Create.
There is nothing to build and no secrets to set. Full walkthrough in **GUIDE.md**.
