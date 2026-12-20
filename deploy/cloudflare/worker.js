const source = 'https://zfxyontukfrwlddaqgqv.supabase.co/rest/v1/snow_latest?select=fetched_at,heading,segments';
const apikey = 'sb_publishable_Y9TBF4QLHH_DVGDXLrNpZg_YU0u8IuI';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/snow.json' || request.method !== 'GET') return new Response(null, { status: 404 });
    const key = url.origin + '/snow.json';
    const cache = caches.default;
    const hit = await cache.match(key);
    if (hit) {
      const response = new Response(hit.body, hit);
      response.headers.set('X-Snow-Cache', 'HIT');
      return response;
    }
    const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };
    let step = 'fetch';
    try {
      const data = await fetch(source, { headers: { apikey }, redirect: 'manual', signal: AbortSignal.timeout(8000) });
      step = 'status-' + data.status;
      if (data.status !== 200 || !data.headers.get('content-type')?.includes('application/json')) throw Error();
      // Expire after the next scheduled publish at :05, :15, ... UTC.
      step = 'cache';
      const ttl = 600 - ((Math.floor(Date.now() / 1000) + 280) % 600);
      headers['Cache-Control'] = 'public, max-age=' + ttl;
      headers['X-Snow-Cache'] = 'MISS';
      const response = new Response(data.body, { headers });
      ctx.waitUntil(cache.put(key, response.clone()));
      return response;
    } catch (e) {
      headers['X-Snow-Error'] = step + '-' + e.name;
      return new Response(null, { status: 503, headers });
    }
  }
};
