// app.js — fetches from the backend every N seconds and repaints the UI.
(() => {
  const CFG = window.DASHBOARD_CONFIG || {};
  const BASE = (CFG.BACKEND_URL || '').replace(/\/$/, '');
  const POLL_SECONDS = CFG.POLL_SECONDS || 30;

  // UI state that survives between polls
  let feedFilter = '';      // '' | 'push' | 'pull_request'
  let countdown = POLL_SECONDS;
  let seriesChart = null;
  let splitChart = null;
  const lastValues = {};    // for "bump" animation when a number changes

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  document.getElementById('pollLabel').textContent = POLL_SECONDS;

  // ---- fetch helpers ----
  async function getJSON(path) {
    const res = await fetch(`${BASE}${path}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${path} -> ${res.status}`);
    return res.json();
  }

  function setConn(state, text) {
    $('#connDot').dataset.state = state;
    $('#connText').textContent = text;
  }

  // ---- time formatting ----
  function ago(iso) {
    const s = Math.max(1, Math.floor((Date.now() - new Date(iso)) / 1000));
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }

  // ---- renderers ----
  function renderStats(stats) {
    $$('.tile__value').forEach((el) => {
      const key = el.dataset.key;
      const val = stats[key] ?? 0;
      if (lastValues[key] !== undefined && lastValues[key] !== val) {
        el.classList.remove('bumped');
        void el.offsetWidth;       // restart animation
        el.classList.add('bumped');
      }
      el.textContent = val;
      lastValues[key] = val;
    });
    $('#lastUpdated').textContent =
      'updated ' + new Date(stats.lastUpdated).toLocaleTimeString();
  }

  function renderMessages(msgs) {
    const ul = $('#messages');
    $('#msgCount').textContent = msgs.length;
    if (!msgs.length) {
      ul.innerHTML = '<li class="empty">No flagged messages yet. Merges, force-pushes and new PRs show up here.</li>';
      return;
    }
    ul.innerHTML = msgs
      .map(
        (m) => `
      <li class="msg msg--${m.severity}">
        <div class="msg__text"><a href="${m.url}" target="_blank" rel="noopener">${escape(m.text)}</a></div>
        <div class="msg__meta">${escape(m.repo)} · ${escape(m.actor)} · ${ago(m.timestamp)}</div>
      </li>`
      )
      .join('');
  }

  function renderFeed(events) {
    const ol = $('#feed');
    if (!events.length) {
      ol.innerHTML = '<li class="empty">Waiting for activity… push a commit or open a PR.</li>';
      return;
    }
    ol.innerHTML = events
      .map((e) => {
        const cls = e.type === 'push' ? 'push' : 'pr';
        const tag = e.type === 'push' ? 'push' : 'PR';
        const sub = [e.repo, e.branch].filter(Boolean).join(' · ');
        return `
        <li class="row row--${cls}">
          <span class="row__rail"></span>
          <div class="row__main">
            <div class="row__title"><a href="${e.url}" target="_blank" rel="noopener">${escape(e.title)}</a> <span class="tag tag--${cls}">${tag}</span></div>
            <div class="row__sub">${escape(sub)} · ${escape(e.actor)}</div>
          </div>
          <span class="row__time">${ago(e.timestamp)}</span>
        </li>`;
      })
      .join('');
  }

  function renderSeries(series) {
    const labels = series.map((s) => s.label);
    const push = series.map((s) => s.push);
    const pr = series.map((s) => s.pull_request);
    if (!seriesChart) {
      const ctx = $('#seriesChart');
      seriesChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'push', data: push, backgroundColor: '#e9b44c', borderRadius: 3, stack: 'a' },
            { label: 'pull request', data: pr, backgroundColor: '#b88bf0', borderRadius: 3, stack: 'a' },
          ],
        },
        options: chartOpts(true),
      });
    } else {
      seriesChart.data.labels = labels;
      seriesChart.data.datasets[0].data = push;
      seriesChart.data.datasets[1].data = pr;
      seriesChart.update('none');
    }
  }

  function renderSplit(events) {
    const pushN = events.filter((e) => e.type === 'push').length;
    const prN = events.filter((e) => e.type === 'pull_request').length;
    if (!splitChart) {
      splitChart = new Chart($('#splitChart'), {
        type: 'doughnut',
        data: {
          labels: ['push', 'pull request'],
          datasets: [{ data: [pushN, prN], backgroundColor: ['#e9b44c', '#b88bf0'], borderColor: '#181b2b', borderWidth: 3 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '62%',
          plugins: { legend: { labels: { color: '#9097ad', font: { family: 'JetBrains Mono', size: 11 } } } },
        },
      });
    } else {
      splitChart.data.datasets[0].data = [pushN, prN];
      splitChart.update('none');
    }
  }

  function chartOpts(stacked) {
    const grid = '#262b40';
    const tick = { color: '#5f6580', font: { family: 'JetBrains Mono', size: 10 } };
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { stacked, grid: { display: false }, ticks: { ...tick, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
        y: { stacked, beginAtZero: true, grid: { color: grid }, ticks: { ...tick, precision: 0 } },
      },
    };
  }

  function escape(str = '') {
    return String(str).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ---- main poll cycle ----
  async function refresh() {
    try {
      const [health, stats, series, messages, events] = await Promise.all([
        getJSON('/api/health'),
        getJSON('/api/stats'),
        getJSON('/api/series'),
        getJSON('/api/messages'),
        getJSON(`/api/events?limit=100${feedFilter ? `&type=${feedFilter}` : ''}`),
      ]);
      $('#repoList').textContent = (health.repos && health.repos.length)
        ? health.repos.join('  ·  ') : 'webhook mode';
      renderStats(stats);
      renderSeries(series);
      renderMessages(messages);
      renderFeed(events);
      // split chart wants the unfiltered set
      const allEvents = feedFilter ? await getJSON('/api/events?limit=200') : events;
      renderSplit(allEvents);
      setConn('ok', 'live');
    } catch (err) {
      setConn('fail', 'backend unreachable');
      console.error(err);
    } finally {
      countdown = POLL_SECONDS;
    }
  }

  // ---- interactivity ----
  function setFeedFilter(type) {
    feedFilter = type;
    $$('#feedFilterRow .chip').forEach((c) =>
      c.classList.toggle('is-active', c.dataset.type === type));
    $$('.tile').forEach((t) =>
      t.classList.toggle('is-selected', type !== '' && t.dataset.filter === type));
    refresh();
  }

  $$('#feedFilterRow .chip').forEach((chip) =>
    chip.addEventListener('click', () => setFeedFilter(chip.dataset.type)));

  $$('.tile').forEach((tile) =>
    tile.addEventListener('click', () => {
      const f = tile.dataset.filter;
      setFeedFilter(feedFilter === f && f !== '' ? '' : f);
    }));

  // ---- countdown clock ----
  setInterval(() => {
    countdown -= 1;
    $('#refreshClock').textContent = `next sync ${Math.max(0, countdown)}s`;
    if (countdown <= 0) refresh();
  }, 1000);

  // initial paint
  if (!BASE) {
    setConn('fail', 'set BACKEND_URL in config.js');
  } else {
    refresh();
  }
})();
