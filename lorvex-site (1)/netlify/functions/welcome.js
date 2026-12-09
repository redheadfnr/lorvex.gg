// Netlify Function: adds the signed-in user to the Discord server and sends a welcome DM.
// Needs the env var DISCORD_BOT_TOKEN (required) and DISCORD_GUILD_ID (optional).
const API = 'https://discord.com/api/v10';
const INVITE = 'Uh6ps4PZNh';
const json = (code, obj) => ({ statusCode: code, headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'method' });
  const bot = process.env.DISCORD_BOT_TOKEN;
  if (!bot) return json(500, { error: 'DISCORD_BOT_TOKEN is not set' });

  let token;
  try { token = JSON.parse(event.body || '{}').token; } catch (_) {}
  if (typeof token !== 'string' || token.length < 10) return json(400, { error: 'token' });

  const me = await fetch(API + '/users/@me', { headers: { Authorization: 'Bearer ' + token } });
  if (!me.ok) return json(401, { error: 'invalid token' });
  const user = await me.json();

  let gid = process.env.DISCORD_GUILD_ID;
  if (!gid) {
    const inv = await fetch(API + '/invites/' + INVITE);
    if (!inv.ok) return json(502, { error: 'invite lookup failed' });
    gid = ((await inv.json()).guild || {}).id;
    if (!gid) return json(502, { error: 'no guild in invite' });
  }

  const H = { Authorization: 'Bot ' + bot, 'content-type': 'application/json' };
  const j = await fetch(`${API}/guilds/${gid}/members/${user.id}`, {
    method: 'PUT', headers: H, body: JSON.stringify({ access_token: token })
  });
  if (j.status !== 201 && j.status !== 204) return json(502, { error: 'join failed', status: j.status });
  const joined = j.status === 201; // 201 = newly joined, 204 = already a member

  let dm = false;
  if (joined) {
    const name = user.global_name || user.username;
    const content =
      `👋 **Welcome to Lorvex, ${name}!**\n` +
      `Great to have you here. Please follow all server rules and be respectful to everyone. Have fun!`;
    const ch = await fetch(API + '/users/@me/channels', { method: 'POST', headers: H, body: JSON.stringify({ recipient_id: user.id }) });
    if (ch.ok) {
      const c = await ch.json();
      const m = await fetch(`${API}/channels/${c.id}/messages`, {
        method: 'POST', headers: H, body: JSON.stringify({ content, allowed_mentions: { parse: [] } })
      });
      dm = m.ok;
    }
  }
  return json(200, { joined, dm });
};
