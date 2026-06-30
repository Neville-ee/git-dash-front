// config.js
// ─────────────────────────────────────────────────────────────────────────
//  This is the ONE file you edit on the frontend.
//  It holds the PUBLIC URL of your backend — this is NOT a secret and is
//  safe to commit. No GitHub token ever lives in the frontend.
//
//  Local dev:  http://localhost:10000
//  Production: your Render backend URL, e.g. https://github-dashboard-backend.onrender.com
// ─────────────────────────────────────────────────────────────────────────
window.DASHBOARD_CONFIG = {
  BACKEND_URL: 'https://git-dash-back.onrender.com',
  POLL_SECONDS: 30,
};
