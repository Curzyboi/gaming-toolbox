import { appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const BACKUP_SCHEDULE = '47 * * * *';
export const MAX_AGE_MS = 75 * 60 * 1000;

export function needsBackup(info, now = Date.now()) {
  const built = Date.parse(info?.builtAt);
  // An unavailable, invalid, or future timestamp must not suppress recovery.
  return !Number.isFinite(built) || built > now || now - built >= MAX_AGE_MS;
}

async function main() {
  let deploy = true;
  if (process.env.EVENT_NAME === 'schedule' && process.env.SCHEDULE === BACKUP_SCHEDULE) {
    try {
      const response = await fetch('https://curzyboi.github.io/gaming-toolbox/site-info.json?t=' + Date.now(), {
        cache: 'no-store', signal: AbortSignal.timeout(15000)
      });
      if (!response.ok) throw new Error('Status unavailable');
      deploy = needsBackup(await response.json());
    } catch {
      console.log('Published status unavailable; attempting backup deployment.');
    }
  }
  console.log(deploy ? 'Refresh required.' : 'Recent deployment found; skipping backup.');
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `deploy_required=${deploy}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
