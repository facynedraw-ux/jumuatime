// Outils communs aux formulaires publics.
import { verifierTurnstile } from './turnstile.js';

export const SUPABASE_URL = 'https://qsvozaxqeamrdkmujoze.supabase.co';
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

export function reponse(donnees, status = 200) {
  return new Response(JSON.stringify(donnees), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

export function echec(erreur, status = 400) {
  return reponse({ ok: false, erreur }, status);
}

export function texte(valeur, max) {
  return String(valeur ?? '').trim().slice(0, max);
}

export function emailValide(email) {
  return email.length <= 254 && EMAIL_RE.test(email);
}

// Lit le corps JSON puis vérifie le jeton Turnstile.
// Renvoie { corps } si tout va bien, sinon { erreur: Response }.
export async function lireEtVerifier(request, env) {
  let corps;
  try {
    corps = await request.json();
  } catch {
    return { erreur: echec('Requête invalide.') };
  }
  if (!corps || typeof corps !== 'object') return { erreur: echec('Requête invalide.') };

  const ip = request.headers.get('CF-Connecting-IP') || '';
  const turnstile = await verifierTurnstile(env, String(corps.turnstile_token || ''), ip);
  if (!turnstile.ok) return { erreur: echec('Vérification anti-robot échouée. Réessayez.') };
  return { corps };
}

// Écriture avec la clé de service : le navigateur n'écrit plus dans Supabase.
// Un doublon (code 23505) n'est pas une erreur.
export async function inserer(env, table, ligne, { conflit } = {}) {
  const cle = env.SUPABASE_SERVICE_KEY;
  if (!cle) {
    console.error('[formulaires] SUPABASE_SERVICE_KEY manquante');
    return false;
  }
  const filtre = conflit ? `?on_conflict=${conflit}` : '';
  const res = await fetch(`${env.SUPABASE_URL || SUPABASE_URL}/rest/v1/${table}${filtre}`, {
    method: 'POST',
    headers: {
      apikey: cle,
      authorization: `Bearer ${cle}`,
      'content-type': 'application/json',
      prefer: conflit ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal',
    },
    body: JSON.stringify(ligne),
  });
  if (res.ok) return true;
  const detail = await res.text().catch(() => '');
  if (res.status === 409 && detail.includes('23505')) return true;
  console.error(`[formulaires] insertion ${table} échouée`, res.status, detail);
  return false;
}
