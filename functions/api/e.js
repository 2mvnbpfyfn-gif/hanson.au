// 记一次访客动作：只存「日期 + 动作 + 产品编号」的次数，不存 IP、电话或任何个人资料。
// 需要在 Cloudflare Pages 项目绑定一个 KV（变量名 STATS）；没绑定时直接忽略。
const TYPES = ['open', 'add', 'wa', 'chat'];

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.STATS) return new Response(null, { status: 204 });
  let b = {};
  try { b = JSON.parse(await request.text()); } catch (e) {}
  const t = TYPES.includes(b.t) ? b.t : null;
  if (!t) return new Response(null, { status: 204 });
  const id = /^p\d{1,5}$/.test(b.id || '') ? b.id : '';
  // 按马来西亚时间（UTC+8）分日
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const inc = async (k) => {
    try {
      const v = parseInt((await env.STATS.get(k)) || '0', 10) || 0;
      await env.STATS.put(k, String(v + 1));
    } catch (e) {}
  };
  const jobs = [inc(`d:${day}:${t}`)];
  if (id && (t === 'open' || t === 'add')) jobs.push(inc(`p:${day}:${t}:${id}`));
  waitUntil(Promise.all(jobs));
  return new Response(null, { status: 204 });
}

export async function onRequest() {
  return new Response(null, { status: 405 });
}
