// Epic Games linking. Env vars: EPIC_CLIENT_ID, EPIC_CLIENT_SECRET, SITE_URL (e.g. https://lorvex.gg)
// Epic redirect URI to register in the Developer Portal: <SITE_URL>/.netlify/functions/epic
// Nothing is stored here: the Epic account ID + display name are handed back to the browser.
const site = () => (process.env.SITE_URL || process.env.URL || '').replace(/\/$/, '');
const go = loc => ({ statusCode: 302, headers: { Location: loc, 'Cache-Control': 'no-store' }, body: '' });
const back = o => go('/#' + new URLSearchParams(o));

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
  const redirect_uri = site() + '/.netlify/functions/epic';

  if (q.a === 'login') {
    if (!/^[\w-]{8,100}$/.test(q.state || '')) return go('/#play');
    const p = new URLSearchParams({ client_id: process.env.EPIC_CLIENT_ID, response_type: 'code', scope: 'basic_profile', redirect_uri, state: q.state });
    return go('https://www.epicgames.com/id/authorize?' + p);
  }

  if (q.code || q.error) {               // Epic sends the user back here
    const state = q.state || '';
    if (q.error || !q.code) return back({ epic_error: '1', state });
    try {
      const basic = Buffer.from(`${process.env.EPIC_CLIENT_ID}:${process.env.EPIC_CLIENT_SECRET}`).toString('base64');
      const tr = await fetch('https://api.epicgames.dev/epic/oauth/v2/token', {
        method: 'POST',
        headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: q.code, redirect_uri }),
      });
      if (!tr.ok) throw new Error('token ' + tr.status);
      const tok = await tr.json();
      const ur = await fetch('https://api.epicgames.dev/epic/oauth/v2/userInfo', { headers: { Authorization: 'Bearer ' + tok.access_token } });
      if (!ur.ok) throw new Error('userinfo ' + ur.status);
      const u = await ur.json();
      return back({ epic_id: u.sub || tok.account_id, epic_name: u.preferred_username || 'Epic player', state });
    } catch (e) {
      console.error('Epic linking failed:', e.message);
      return back({ epic_error: '1', state });
    }
  }
  return { statusCode: 404, body: '' };
};
