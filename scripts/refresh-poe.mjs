import { writeFile } from 'node:fs/promises';

// Public endpoint used by the official PoE 2 community site.
const endpoint = 'https://pathofexile2.com/internal-api/community/posts?tags%5B%5D=patch-notes&sort=new';
const response = await fetch(endpoint, { signal:AbortSignal.timeout(30000) });
if (!response.ok) throw new Error('Official PoE 2 feed returned ' + response.status);
const payload = await response.json();
if (!Array.isArray(payload.data)) throw new Error('Unexpected official feed format');

function textContent(node) {
  if (!node || typeof node !== 'object') return '';
  return (node.text || '') + (node.content || []).map(textContent).join(' ');
}
function summaryFor(post) {
  const blocks = (post.content?.content || []).filter(n => n.type !== 'heading');
  const first = blocks.find(n => textContent(n).trim());
  const text = first?.type === 'bulletList' || first?.type === 'orderedList'
    ? textContent(first.content?.[0]) : textContent(first);
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= 220 ? clean : clean.slice(0, 220).replace(/\s+\S*$/, '') + '…';
}
const items = payload.data
  .filter(p => p.author?.staff && p.locale === 'en_US' && p.tags?.some(t => t.id === 'patch-notes'))
  .filter(p => /hotfix|patch notes|content update/i.test(p.title || ''))
  .filter(p => Number.isFinite(Date.parse(p.createTime)) && /^\d+$/.test(String(p.id)))
  .map(p => ({
    id:String(p.id), title:p.title,
    category:/hotfix/i.test(p.title) ? 'hotfix' : 'patch_notes',
    updatedAt:new Date(p.createTime).toISOString(),
    summary:summaryFor(p),
    url:'https://pathofexile2.com/community/post/' + p.id
  }))
  .sort((a,b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  .filter((item,i,all) => all.findIndex(x => x.id === item.id) === i)
  .filter((item,i,all) => all.slice(0,i).filter(x => x.category === item.category).length < 3);
if (!items.length) throw new Error('No official patch updates found; keeping existing data');
await writeFile(process.argv[2] || 'poe2-updates.json', JSON.stringify(items, null, 2) + '\n');
