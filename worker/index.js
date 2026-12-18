// Password gate in front of the static game (Cloudflare Workers + static assets).
// The password itself is not stored here: only a salted SHA-256 of it. After one correct entry the browser gets a
// long-lived cookie holding a different hash of the password, so it stays logged in and the cookie cannot be made
// from what is in this public file. This is a light gate (a short password can be guessed offline from the hash);
// for a stronger one, move PW_HASH to a Worker secret.
const PW_HASH = '5e8914272322f859b291fd3805d72bab887894c07d9424ccc63240b212aa585a';
const COOKIE_HASH = 'bdd5ec3b0ffff4f97486f6efcafa1bdf4d0e1b0639dcae56f3b8bec640654190'; // SHA-256 of the cookie value, which is itself derived from the password
const COOKIE = 'descent_pass';
const YEAR = 60 * 60 * 24 * 400; // browsers cap cookie lifetime at about 400 days

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function page(error) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Descent</title><meta name="robots" content="noindex">
<style>html,body{margin:0;height:100%;background:#0b0f0d;color:#f4efe0;font:500 16px system-ui}
main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;box-sizing:border-box}
h1{font-size:30px;letter-spacing:.3em;margin:0 0 6px;font-weight:700}
input,button{font:inherit;padding:12px 16px;border-radius:10px;border:1px solid #6b6b3a;background:#151a16;color:#f4efe0;width:260px;box-sizing:border-box}
button{background:#e9c98a;color:#1b160d;border:0;font-weight:700;cursor:pointer}p{margin:0;color:#e88;min-height:1.2em}</style></head>
<body><main><h1>DESCENT</h1><form method="post" style="display:flex;flex-direction:column;gap:12px;align-items:center">
<input type="password" name="password" placeholder="Password" autocomplete="current-password" autofocus required>
<button type="submit">Play</button></form><p>${error ? 'Wrong password' : ''}</p></main></body></html>`,
    { status: error ? 401 : 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const cookies = request.headers.get('cookie') || '';
    const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`).exec(cookies);
    if (m && await sha(m[1]) === COOKIE_HASH) return env.ASSETS.fetch(request);
    if (request.method === 'POST') {
      const form = await request.formData().catch(() => null);
      const pw = form ? String(form.get('password') || '') : '';
      if (await sha('descent-gate-v1:pw:' + pw) === PW_HASH) {
        const url = new URL(request.url);
        return new Response(null, { status: 303, headers: {
          location: url.pathname + url.search,
          'set-cookie': `${COOKIE}=${await sha('descent-gate-v1:cookie:' + pw)}; Max-Age=${YEAR}; Path=/; Secure; HttpOnly; SameSite=Lax`,
          'cache-control': 'no-store',
        } });
      }
      return page(true);
    }
    return page(false);
  },
};
