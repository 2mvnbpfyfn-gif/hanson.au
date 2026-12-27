// 访客数据页：https://hanson-au.pages.dev/stats?key=你设定的密码
// 密码放在 Cloudflare Pages 的环境变量 STATS_KEY（加密），不写在代码里。
const LABEL = { open: '打开产品', add: '加入清单', wa: 'WhatsApp 下单', chat: '联系 Hanson' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function page(body) {
  return new Response(
    `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>访客数据</title>
<style>body{font:15px/1.5 -apple-system,"PingFang SC",sans-serif;margin:0;padding:16px;color:#111}h1{font-size:20px}h2{font-size:16px;margin-top:24px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #eee;padding:6px 4px;text-align:right}td:first-child,th:first-child{text-align:left}p.s{color:#777;font-size:13px}</style></head><body>${body}</body></html>`,
    { headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store' } }
  );
}

async function listAll(kv, prefix) {
  const out = [];
  let cursor;
  do {
    const r = await kv.list({ prefix, cursor });
    out.push(...r.keys.map((k) => k.name));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  return out;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.STATS_KEY || url.searchParams.get('key') !== env.STATS_KEY) {
    return new Response('Not found', { status: 404 });
  }
  if (!env.STATS) return page('<h1>访客数据</h1><p>还没绑定 KV（STATS），绑定后才开始记录。</p>');

  const today = new Date(Date.now() + 8 * 3600e3);
  const days = [];
  for (let i = 0; i < 14; i++) days.push(new Date(today - i * 864e5).toISOString().slice(0, 10));
  const types = Object.keys(LABEL);

  const vals = await Promise.all(days.flatMap((d) => types.map((t) => env.STATS.get(`d:${d}:${t}`))));
  let rows = '';
  const tot = Object.fromEntries(types.map((t) => [t, 0]));
  days.forEach((d, i) => {
    const cells = types.map((t, j) => {
      const n = parseInt(vals[i * types.length + j] || '0', 10) || 0;
      tot[t] += n;
      return `<td>${n}</td>`;
    });
    rows += `<tr><td>${d.slice(5)}</td>${cells.join('')}</tr>`;
  });
  rows += `<tr><th>14 天合计</th>${types.map((t) => `<th>${tot[t]}</th>`).join('')}</tr>`;

  // 最近 30 天最多人看 / 加入清单的产品
  const cutoff = new Date(today - 29 * 864e5).toISOString().slice(0, 10);
  const keys = (await listAll(env.STATS, 'p:')).filter((k) => k.slice(2, 12) >= cutoff);
  const counts = await Promise.all(keys.map((k) => env.STATS.get(k)));
  const per = {};
  keys.forEach((k, i) => {
    const [, , t, id] = k.split(':');
    per[id] = per[id] || { open: 0, add: 0 };
    per[id][t] += parseInt(counts[i] || '0', 10) || 0;
  });
  let names = {};
  try {
    const r = await env.ASSETS.fetch(new URL('/products.json', url));
    const d = await r.json();
    for (const p of d.products || []) names[p.id] = `${p.brand} ${p.name}`;
  } catch (e) {}
  const top = Object.entries(per).sort((a, b) => b[1].open + b[1].add - (a[1].open + a[1].add)).slice(0, 20);
  const prows = top.map(([id, c]) => `<tr><td>${esc(names[id] || id)}</td><td>${c.open}</td><td>${c.add}</td></tr>`).join('') || '<tr><td colspan="3">还没有数据</td></tr>';

  return page(`<h1>hanson.au 访客数据</h1><p class="s">日期按马来西亚时间。每天来了多少人、哪个国家、手机还是电脑，请看 Cloudflare 的 Web Analytics。</p>
<h2>每天的动作次数（最近 14 天）</h2><table><tr><th>日期</th>${types.map((t) => `<th>${LABEL[t]}</th>`).join('')}</tr>${rows}</table>
<h2>最多人看的产品（最近 30 天）</h2><table><tr><th>产品</th><th>打开</th><th>加入清单</th></tr>${prows}</table>`);
}
