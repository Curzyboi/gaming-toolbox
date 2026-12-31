import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile);
async function fixture(invalid = false) {
  const root = await mkdtemp(join(tmpdir(), 'toolbox-test-'));
  await mkdir(join(root, 'scripts'));
  await mkdir(join(root, 'assets'));
  await mkdir(join(root, 'assets/backgrounds'));
  await writeFile(join(root, 'assets/backgrounds/credits.json'), JSON.stringify([
    { file:'lake.jpg', title:'Lake', author:'Photographer', license:'CC0', source:'https://example.org/photo', licenseUrl:'https://example.org/license' }
  ]));
  await writeFile(join(root, 'assets/backgrounds/lake.jpg'), 'fixture');
  await mkdir(join(root, 'data/wow-forever-gear'), { recursive:true });
  await copyFile(new URL('./build-site.mjs', import.meta.url), join(root, 'scripts/build-site.mjs'));
  await copyFile(new URL('./friends-gear-core.mjs', import.meta.url), join(root, 'scripts/friends-gear-core.mjs'));
  await writeFile(join(root, 'data/wow-forever-gear/index.json'), '[]');
  for (const file of ['index.html', 'friends-gear.html', 'assets/friends-gear.css', 'assets/friends-gear.js', 'assets/site-updated.js', 'assets/dashboard-widgets.css', 'assets/dashboard-widgets.js', 'assets/dashboard-background.js', 'assets/wow-official.png', 'assets/poe-official.png', 'private.txt']) {
    await writeFile(join(root, file), 'fixture');
  }
  const feeds = [
    ['refresh-wow.mjs', 'wow-forever-updates.json', 'https://worldofwarcraft.blizzard.com/en-us/news/123'],
    ['refresh-poe.mjs', 'poe2-updates.json', invalid ? 'https://example.com/evil' : 'https://pathofexile2.com/community/post/123']
  ];
  for (const [script, file, url] of feeds) {
    const data = JSON.stringify([{ title:'Patch', category:'patch', updatedAt:'2026-01-01T00:00:00Z', url }]);
    await writeFile(join(root, 'scripts', script), `import {writeFile} from 'node:fs/promises'; await writeFile(${JSON.stringify(file)}, ${JSON.stringify(data)});`);
  }
  return root;
}
test('publishes only allowlisted files', async () => {
  const root = await fixture();
  try {
    const site = join(root, 'site');
    await run(process.execPath, [join(root, 'scripts/build-site.mjs'), site]);
    assert.deepEqual((await readdir(site)).sort(), ['assets','data','friends-gear.html','index.html','poe2-updates.json','site-info.json','wow-forever-updates.json']);
    assert.deepEqual((await readdir(join(site, 'assets'))).sort(), ['backgrounds','dashboard-background.js','dashboard-widgets.css','dashboard-widgets.js','friends-gear.css','friends-gear.js','poe-official.png','site-updated.js','wow-official.png']);
    assert.deepEqual((await readdir(join(site, 'assets/backgrounds'))).sort(), ['credits.json','lake.jpg']);
    const info = JSON.parse(await readFile(join(site, 'site-info.json'), 'utf8'));
    assert(Number.isFinite(Date.parse(info.feedsCheckedAt)));
    assert(Date.parse(info.builtAt) >= Date.parse(info.feedsCheckedAt));
    await assert.rejects(run(process.execPath, [join(root, 'scripts/build-site.mjs'), site]));
  } finally { await rm(root, {recursive:true, force:true}); }
});
test('rejects untrusted feed URLs before creating an artifact', async () => {
  const root = await fixture(true);
  try {
    await assert.rejects(run(process.execPath, [join(root, 'scripts/build-site.mjs'), join(root, 'site')]));
    assert(!(await readdir(root)).includes('site'));
  } finally { await rm(root, {recursive:true, force:true}); }
});
