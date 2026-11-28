// Vérification Cloudflare Turnstile côté serveur (même montage que Moësra).
// Tant que TURNSTILE_SITE_KEY et TURNSTILE_SECRET ne sont pas tous les deux
// configurés dans Cloudflare Pages, la vérification est ignorée pour ne pas
// bloquer les formulaires.
export async function verifierTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET || !env.TURNSTILE_SITE_KEY) return { ok: true, configure: false };
  if (!token) return { ok: false, configure: true };

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip || '' }),
  });
  if (!res.ok) return { ok: false, configure: true };
  const data = await res.json();
  return { ok: data.success === true, configure: true };
}
