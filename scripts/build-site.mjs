import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validId } from './friends-gear-core.mjs';

const run = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = process.argv[2];
if (!output || !isAbsolute(output)) throw new Error('Supply a new absolute output directory.');
const staging = await mkdtemp(join(tmpdir(), 'gaming-toolbox-'));

function validate(items, game) {
  if (!Array.isArray(items) || !items.length || items.length > 30) throw new Error(`Invalid ${game} feed size.`);
  const allowed = game === 'wow'
    ? /^https:\/\/worldofwarcraft\.blizzard\.com\/en-us\/news\/\d+$/
    : /^https:\/\/pathofexile2\.com\/(?:en\/)?community\/post\/\d+$/;
  for (const item of items) {
    if (!item || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 300 ||
        typeof item.url !== 'string' || !allowed.test(item.url) ||
        typeof item.updatedAt !== 'string' || !Number.isFinite(Date.parse(item.updatedAt)) ||
        !['hotfix','patch','patch_notes','release'].includes(item.category) ||
        (item.summary != null && (typeof item.summary !== 'string' || item.summary.length > 5000)) ||
        (item.example != null && (typeof item.example !== 'string' || item.example.length > 5000))) {
      throw new Error(`Invalid ${game} update.`);
    }
  }
}

try {
  // Run the existing fetchers in an isolated directory. Failed fetches never deploy stale data.
  for (const [script, file, game] of [
    ['refresh-wow.mjs', 'wow-forever-updates.json', 'wow'],
    ['refresh-poe.mjs', 'poe2-updates.json', 'poe']
  ]) {
    await run(process.execPath, [join(root, 'scripts', script)], {
      cwd: staging, timeout: 90000, maxBuffer: 1024 * 1024
    });
    const filename = join(staging, file);
    if ((await stat(filename)).size > 256 * 1024) throw new Error(`${game} feed is too large.`);
    validate(JSON.parse(await readFile(filename, 'utf8')), game);
  }
  const feedsCheckedAt = new Date().toISOString();
  // Refuse existing output directories so unrelated files cannot be published.
  await mkdir(output);
  await mkdir(join(output, 'assets'));
  for (const file of ['index.html', 'assets/wow-official.png', 'assets/poe-official.png',
    'friends-gear.html', 'assets/friends-gear.css', 'assets/friends-gear.js', 'assets/site-updated.js',
    'assets/dashboard-widgets.css', 'assets/dashboard-widgets.js', 'assets/dashboard-background.js']) {
    await copyFile(join(root, file), join(output, file));
  }
  const backgroundDir = 'assets/backgrounds';
  const photos = JSON.parse(await readFile(join(root, backgroundDir, 'credits.json'), 'utf8'));
  if (!Array.isArray(photos) || !photos.length || photos.length > 30 ||
      photos.some(p => !p || !/^[a-z0-9-]+\.jpg$/.test(p.file) ||
        typeof p.title !== 'string' || typeof p.author !== 'string' ||
        typeof p.license !== 'string' ||
        ![p.source, p.licenseUrl].every(u => typeof u === 'string' && u.startsWith('https://'))) ||
      new Set(photos.map(p => p.file)).size !== photos.length) {
    throw new Error('Invalid background photo credits.');
  }
  await mkdir(join(output, backgroundDir));
  for (const file of ['credits.json', ...photos.map(p => p.file)]) {
    await copyFile(join(root, backgroundDir, file), join(output, backgroundDir, file));
  }
  const gearDir = 'data/wow-forever-gear';
  const ids = JSON.parse(await readFile(join(root, gearDir, 'index.json'), 'utf8'));
  if (!Array.isArray(ids) || ids.length > 100 || ids.some(id => !validId(id)) || new Set(ids).size !== ids.length) {
    throw new Error('Invalid friends gear index.');
  }
  await mkdir(join(output, gearDir), { recursive:true });
  await copyFile(join(root, gearDir, 'index.json'), join(output, gearDir, 'index.json'));
  for (const folder of ['characters', 'history']) {
    await mkdir(join(output, gearDir, folder));
    for (const id of ids) {
      const file = join(gearDir, folder, id + '.json');
      await copyFile(join(root, file), join(output, file));
    }
  }
  for (const file of ['wow-forever-updates.json', 'poe2-updates.json']) {
    await copyFile(join(staging, file), join(output, file));
  }
  await writeFile(join(output, 'site-info.json'), JSON.stringify({
    builtAt: new Date().toISOString(), feedsCheckedAt
  }) + '\n');
  console.log('Validated public feeds and prepared the Pages artifact.');
} finally {
  await rm(staging, { recursive: true, force: true });
}
