const FEED_MAX_AGE_MS = 135 * 60 * 1000;
function evaluateFeedHealth(checkedAt, run, now = Date.now()) {
  const checked = Date.parse(checkedAt);
  if (!Number.isFinite(checked)) return { state:'unknown', label:'Feed status unavailable' };
  const finished = Date.parse(run?.updated_at);
  if (run && Number.isFinite(finished) && finished > checked &&
      ['failure','timed_out','action_required','startup_failure','cancelled'].includes(run.conclusion)) {
    return { state:'warning', label:'Latest update run did not succeed' };
  }
  if (now - checked > FEED_MAX_AGE_MS) return { state:'warning', label:'Feed check overdue' };
  if (!run || !Number.isFinite(finished) || !run.conclusion) {
    return { state:'unknown', label:'Live run status unavailable' };
  }
  return { state:'healthy', label:'Feeds healthy' };
}

function isNewDeployment(previous, current) {
  const before = Date.parse(previous);
  const after = Date.parse(current);
  return Number.isFinite(before) && Number.isFinite(after) && after > before;
}
if (typeof module !== 'undefined' && module.exports) module.exports = { evaluateFeedHealth, isNewDeployment };

let cachedRun = null;
let cachedRunAt = 0;
async function latestFeedRun() {
  if (cachedRun && Date.now() - cachedRunAt < 300000) return cachedRun;
  const response = await fetch(
    'https://api.github.com/repos/Curzyboi/gaming-toolbox/actions/workflows/deploy-site.yml/runs?branch=main&status=completed&per_page=1',
    { signal:AbortSignal.timeout(8000), headers:{ Accept:'application/vnd.github+json' } }
  );
  if (!response.ok) throw new Error('Run status unavailable');
  const data = await response.json();
  if (!data.workflow_runs?.[0]) throw new Error('No completed runs');
  cachedRun = data.workflow_runs[0];
  cachedRunAt = Date.now();
  return cachedRun;
}
if (typeof window !== 'undefined') {
let lastPublishedBuild = null;
window.refreshSiteStatus = async () => {
  const time = document.getElementById('site-updated');
  const checked = document.getElementById('feeds-checked');
  if (!time && !checked && !document.getElementById('home-wow-feed')) return;
  try {
    const response = await fetch('./site-info.json?t=' + Date.now(), { cache: 'no-store', signal:AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error('Unavailable');
    const { builtAt, feedsCheckedAt } = await response.json();
    if (Number.isFinite(Date.parse(builtAt))) {
      if (isNewDeployment(lastPublishedBuild, builtAt)) {
        lastPublishedBuild = builtAt;
        window.dispatchEvent(new CustomEvent('dashboard:deployment', { detail:{ builtAt } }));
      } else if (!lastPublishedBuild) {
        lastPublishedBuild = builtAt;
      }
    }
    const format = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium', timeStyle: 'short'
    });
    for (const [element, value, title] of [
      [time, builtAt, 'Site build time, shown in your local time zone'],
      [checked, feedsCheckedAt, 'Time both public feeds were successfully fetched and validated']
    ]) {
      if (!element) continue;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) {
        element.textContent = 'Unavailable';
        continue;
      }
      element.dateTime = date.toISOString();
      element.textContent = format.format(date);
      element.title = title;
    }
    const health = document.getElementById('feed-health');
    if (health) {
      let run = null;
      try { run = await latestFeedRun(); } catch { /* The public API may be unavailable. */ }
      if (health.isConnected) {
        const result = evaluateFeedHealth(feedsCheckedAt, run);
        health.dataset.state = result.state;
        health.textContent = result.label;
      }
    }
  } catch {
    if (time) time.textContent = 'Unavailable';
    if (checked) checked.textContent = 'Unavailable';
    const health = document.getElementById('feed-health');
    if (health) {
      health.dataset.state = 'unknown';
      health.textContent = 'Feed status unavailable';
    }
  }
};
window.refreshSiteStatus();
setInterval(() => {
  if (document.getElementById('feed-health') || document.getElementById('home-wow-feed')) window.refreshSiteStatus();
}, 300000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') window.refreshSiteStatus();
});
}
