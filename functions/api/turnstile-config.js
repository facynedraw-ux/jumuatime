// GET /api/turnstile-config — transmet au navigateur la clé de site (publique)
// définie dans les variables Cloudflare Pages.
export async function onRequestGet({ env }) {
  const siteKey = env.TURNSTILE_SECRET && env.TURNSTILE_SITE_KEY ? env.TURNSTILE_SITE_KEY : '';
  return new Response(JSON.stringify({ siteKey }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
