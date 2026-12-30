import { readFile, writeFile } from 'node:fs/promises';

const endpoint = 'https://news.blizzard.com/en-us/api/news/world-of-warcraft';
const response = process.argv[2]
  ? JSON.parse(await readFile(process.argv[2], 'utf8'))
  : await fetch(endpoint, { signal: AbortSignal.timeout(30000) }).then(r => {
      if (!r.ok) throw new Error('Blizzard feed returned ' + r.status);
      return r.json();
    });
if (!Array.isArray(response?.feed?.contentItems)) throw new Error('Unexpected Blizzard feed');
const updates = response.feed.contentItems
  .map(item => item.properties)
  .filter(p => p && /^(?:WoW|World of Warcraft): Forever\b/i.test(p.title || ''))
  .filter(p => !/podcast|short story|wow weekly/i.test(p.title))
  .filter(p => /hotfixes|patch notes|content update|raids now live|forever now live/i.test(p.title))
  .filter(p => /^\d+$/.test(p.newsId || '') && Number.isFinite(Date.parse(p.lastUpdated)))
  .map(p => ({
    id: p.newsId,
    title: p.title,
    category: /hotfix/i.test(p.title) ? 'hotfix' : /patch notes|content update/i.test(p.title) ? 'patch' : 'release',
    updatedAt: new Date(p.lastUpdated).toISOString(),
    summary: (p.summary || '').trim(),
    url: 'https://worldofwarcraft.blizzard.com/en-us/news/' + p.newsId
  }))
  .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  .filter((item, i, all) => all.findIndex(x => x.id === item.id) === i)
  .filter((item, i, all) => all.slice(0, i).filter(x => x.category === item.category).length < 3);
if (!updates.length) throw new Error('No Forever updates found; keeping existing data');
// Include a short example from the newest hotfix section when available.
if (!process.argv[2]) {
  for (const update of updates.filter(item => /hotfixes/i.test(item.title))) {
    try {
      const page = await fetch(update.url, { signal: AbortSignal.timeout(20000) });
      if (!page.ok) continue;
      addHotfixExcerpt(update, await page.text());
    } catch {
      // The feed summary remains available if the article cannot be fetched.
    }
  }
} else if (process.argv[4]) {
  addHotfixExcerpt(updates[0], await readFile(process.argv[4], 'utf8'));
}
await writeFile(process.argv[3] || 'wow-forever-updates.json', JSON.stringify(updates, null, 2) + '\n');

function addHotfixExcerpt(update, html) {
  const heading = html.match(/<h2[^>]*>[\s\S]*?Hotfixes[\s\S]*?<\/h2>/i);
  if (!heading) return;
  const section = html.slice(heading.index + heading[0].length);
  const bullet = section.match(/<li\b[^>]*>([\s\S]*?)<\/li>/i);
  if (!bullet) return;
  const words = bullet[1].split(/<(?:ul|ol)\b/i)[0]
    .replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ').replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ').trim().split(' ');
  if (words.length > 3 && words[0] !== '') {
    update.example = words.slice(0, 20).join(' ') + (words.length > 20 ? '…' : '');
  }
}
