import {accountAPI} from './account.mjs';
import {assets} from './assets.generated.mjs';

export default {
  async fetch(request, env) {
    const {pathname} = new URL(request.url);
    if (pathname.startsWith('/api/')) {
      try { return await accountAPI(request, env); }
      catch { return Response.json({error:'Account request failed'}, {status:500,headers:{'Cache-Control':'no-store'}}); }
    }
    if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    const asset = Object.hasOwn(assets, pathname === '/' ? '/index.html' : pathname)
      && assets[pathname === '/' ? '/index.html' : pathname];
    if (!asset) return new Response('Not found',{status:404});
    const [type,body] = asset;
    return new Response(request.method === 'HEAD' ? null : Uint8Array.from(atob(body), c=>c.charCodeAt(0)),{
      headers:{'Content-Type':type,'Cache-Control':'no-cache','Cross-Origin-Opener-Policy':'same-origin-allow-popups','X-Content-Type-Options':'nosniff'}
    });
  }
};
