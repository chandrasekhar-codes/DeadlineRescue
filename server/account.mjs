import {validImport} from './workspace-validation.mjs';

const cookieName = '__Host-dr_session';
const lifetime = 30 * 86400;
const json = (data, status = 200, headers = {}) => Response.json(data, {
  status, headers: { 'Cache-Control': 'no-store', ...headers }
});
const cookie = (token, age) =>
  cookieName + '=' + token + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + age;
const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
const decodeJSON = value => JSON.parse(new TextDecoder().decode(decode(value)));
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const digest = async token => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));

async function googleSubject(token, clientId, now, nonce) {
  const [header, payload, signature, extra] = token.split('.');
  if (extra !== undefined || !signature) return null;
  const {alg, kid} = decodeJSON(header);
  const claims = decodeJSON(payload);
  if (alg !== 'RS256' || !['accounts.google.com','https://accounts.google.com'].includes(claims.iss)
      || claims.nonce !== nonce || claims.aud !== clientId || (claims.azp && claims.azp !== clientId)
      || !Number.isSafeInteger(claims.exp) || claims.exp <= now
      || !Number.isSafeInteger(claims.iat) || claims.iat > now + 60
      || typeof claims.sub !== 'string' || !claims.sub) return null;
  const response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!response.ok) throw new Error('Google keys unavailable');
  const {keys} = await response.json();
  const key = keys.find(key => key.kid === kid && key.alg === alg);
  if (!key) return null;
  const verifier = await crypto.subtle.importKey('jwk', key,
    {name:'RSASSA-PKCS1-v1_5', hash:'SHA-256'}, false, ['verify']);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', verifier, decode(signature),
    new TextEncoder().encode(header + '.' + payload));
  return valid ? claims.sub : null;
}

export async function accountAPI(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return json({},403);
  if (!env.GOOGLE_CLIENT_ID || !env.DB) return json({error:'Account service unavailable'},503);
  if (path === '/api/account/config' && method === 'GET') return json({clientId:env.GOOGLE_CLIENT_ID});
  const readCookie = name => (request.headers.get('Cookie') || '').split(';').map(v=>v.trim())
    .find(v=>v.startsWith(name+'='))?.slice(name.length+1);
  const nonceName = '__Host-dr_nonce';
  const nonceCookie = (nonce, age) => nonceName + '=' + nonce + '; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + age;
  if (path === '/api/account/challenge' && method === 'POST') {
    const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
    return json({nonce},200,{'Set-Cookie':nonceCookie(nonce,300)});
  }
  const now = Math.floor(Date.now()/1000);
  const db = env.DB;
  if (path === '/api/account/login' && method === 'POST') {
    const {credential} = await request.json();
    if (typeof credential !== 'string' || credential.length > 12000) return json({},400);
    const nonce = readCookie(nonceName);
    if (!nonce) return json({},401);
    let subject;
    try { subject = await googleSubject(credential, env.GOOGLE_CLIENT_ID, now, nonce); }
    catch { return json({error:'Could not verify Google sign-in'},401); }
    if (!subject) return json({},401);
    const token = hex(crypto.getRandomValues(new Uint8Array(32)));
    await db.batch([
      db.prepare('DELETE FROM sessions WHERE expires <= ?').bind(now),
      db.prepare('INSERT INTO sessions VALUES (?,?,?)').bind(await digest(token),subject,now+lifetime)
    ]);
    const response = json({signedIn:true},200,{'Set-Cookie':cookie(token,lifetime)});
    response.headers.append('Set-Cookie',nonceCookie('',0));
    return response;
  }
  const token = (request.headers.get('Cookie') || '').split(';').map(v=>v.trim())
    .find(v=>v.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return json({},401);
  const key = await digest(token);
  const session = await db.prepare('SELECT google_subject FROM sessions WHERE token_hash=? AND expires>?').bind(key,now).first();
  if (!session) return json({},401);
  if (method !== 'GET' && request.headers.get('X-Workspace-Session') !== key) return json({},409);
  if (method === 'POST' && path === '/api/account/logout') {
    await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(key).run();
    return json({},200,{'Set-Cookie':cookie('',0)});
  }
  if (method === 'DELETE' && path === '/api/account') {
    await db.batch([
      db.prepare('DELETE FROM workspaces WHERE google_subject=?').bind(session.google_subject),
      db.prepare('DELETE FROM sessions WHERE google_subject=?').bind(session.google_subject)
    ]);
    return json({},200,{'Set-Cookie':cookie('',0)});
  }
  if (path !== '/api/workspace') return json({},404);
  const subject = session.google_subject;
  if (method === 'GET') {
    const row = await db.prepare('SELECT revision,payload FROM workspaces WHERE google_subject=?').bind(subject).first();
    const draftScope = await digest('deadline-rescue-draft:' + subject);
    return json({session:key, draftScope, revision:row?.revision ?? 0, workspace:row ? JSON.parse(row.payload) : null});
  }
  if (method !== 'PUT') return json({},405);
  const body = await request.text();
  if (body.length > 4000000) return json({},413);
  let input;
  try { input = JSON.parse(body); } catch { return json({},400); }
  const {revision,workspace} = input ?? {};
  if (!Number.isSafeInteger(revision) || revision < 0 || !validImport(workspace)) return json({},400);
  const payload = JSON.stringify(workspace);
  const statement = revision === 0
    ? db.prepare('INSERT OR IGNORE INTO workspaces SELECT ?,1,? WHERE EXISTS (SELECT 1 FROM sessions WHERE token_hash=?)').bind(subject,payload,key)
    : db.prepare('UPDATE workspaces SET revision=revision+1,payload=? WHERE google_subject=? AND revision=? AND EXISTS (SELECT 1 FROM sessions WHERE token_hash=?)').bind(payload,subject,revision,key);
  const result = await statement.run();
  return result.meta.changes ? json({revision:revision+1}) : json({error:'Workspace changed on another device'},409);
}
