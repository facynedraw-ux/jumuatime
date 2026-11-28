// POST /api/formulaire — contact, newsletter, accès Tilawa Tour, avis.
// Chaque envoi est vérifié par Turnstile avant d'être enregistré.
import {
  SUPABASE_URL, reponse, echec, texte, emailValide, lireEtVerifier, inserer,
} from '../_lib/formulaires.js';

const ERREUR_TECHNIQUE = 'Erreur technique — réessayez dans quelques instants.';
const SUJETS = ['question', 'commande', 'sav', 'autre'];
const SOURCES_NEWSLETTER = ['footer_newsletter'];
const TYPES_AVIS = /^[a-zà-ÿ_-]{1,20}$/i;

async function contact(env, corps) {
  const nom = texte(corps.nom, 100);
  const email = texte(corps.email, 254).toLowerCase();
  const sujet = texte(corps.sujet, 40);
  const message = texte(corps.message, 4000);
  if (!nom || !message) return echec('Merci de remplir tous les champs.');
  if (!emailValide(email)) return echec('Adresse e-mail invalide.');

  const ok = await inserer(env, 'contact_messages', {
    nom,
    email,
    sujet: SUJETS.includes(sujet) ? sujet : 'autre',
    message,
    page_url: texte(corps.page_url, 500),
  });
  return ok ? reponse({ ok: true }) : echec(ERREUR_TECHNIQUE, 500);
}

async function newsletter(env, corps) {
  const email = texte(corps.email, 254).toLowerCase();
  if (!emailValide(email)) return echec('Adresse e-mail invalide.');
  const source = SOURCES_NEWSLETTER.includes(corps.source) ? corps.source : 'footer_newsletter';

  const ok = await inserer(env, 'email_subscribers', { email, source });
  return ok ? reponse({ ok: true }) : echec(ERREUR_TECHNIQUE, 500);
}

async function tilawa(env, corps, context) {
  const email = texte(corps.email, 254).toLowerCase();
  if (!emailValide(email)) return echec('Adresse e-mail invalide.');
  const ligne = { email, source: 'tilawatour_page' };

  const [abonnee, acces] = await Promise.all([
    inserer(env, 'email_subscribers', ligne),
    inserer(env, 'beta_access', ligne, { conflit: 'email' }),
  ]);
  if (!abonnee || !acces) return echec(ERREUR_TECHNIQUE, 500);

  // E-mail d'accès (Edge Function Supabase existante), sans bloquer la réponse.
  context.waitUntil(
    fetch(`${env.SUPABASE_URL || SUPABASE_URL}/functions/v1/swift-function`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: env.SUPABASE_SERVICE_KEY,
        authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
      },
      body: JSON.stringify({ type: 'tilawa_access', data: { to_email: email } }),
    }).catch((err) => console.error('[formulaire] e-mail Tilawa échoué', err)),
  );
  return reponse({ ok: true });
}

async function avis(env, corps) {
  const type = texte(corps.type_avis, 20);
  const message = texte(corps.message, 2000);
  const auteur = texte(corps.auteur, 80);
  if (!message || !TYPES_AVIS.test(type)) return echec('Merci d\'écrire un message.');

  const ligne = { type, message, auteur: auteur || null };
  const note = Number(corps.note);
  if (Number.isInteger(note) && note >= 1 && note <= 5) ligne.note = note;

  const ok = await inserer(env, 'feedbacks', ligne);
  return ok ? reponse({ ok: true }) : echec(ERREUR_TECHNIQUE, 500);
}

const TRAITEMENTS = { contact, newsletter, tilawa, avis };

export async function onRequestPost(context) {
  const { request, env } = context;
  const { corps, erreur } = await lireEtVerifier(request, env);
  if (erreur) return erreur;
  if (!Object.hasOwn(TRAITEMENTS, corps.formulaire)) return echec('Formulaire inconnu.');
  return TRAITEMENTS[corps.formulaire](env, corps, context);
}
