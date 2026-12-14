// ============================================================
// L'assistant du site : ses échanges avec l'application Academy
// ============================================================
//
// Les conversations du site vivent au même endroit que celles du panneau
// « Une question ? » de l'Academy (fils `academy_visitor_threads`, surface
// « site ») : c'est ce qui permet à Paul de répondre depuis Google Chat avec
// @MyDigipal, sans rien construire de nouveau pour le retour.
//
//   POST /fil { action: 'ouvrir', surface, ia: true, ... }   ouvre le fil, sans prévenir Paul
//   POST /fil { action: 'faq', question, reponse }         une question de la FAQ Academy lue dans le panneau
//   POST /fil { action: 'reponse', ... }                   une réponse à l'assistant ; la première prévient Paul
//   POST /question { question, fil_id, jeton, ia: true, ... }   un message écrit ; l'assistant IA y répond
//   GET  /fil?id=&jeton=                                   les messages, dont ceux de Paul, et l'état de l'IA
//
// ⚠️ LA SURFACE (02/10/2026, un seul chat sur tout le site) : `site` partout, `page`
// sur les pages de l'Academy. C'est elle qui range la conversation dans l'espace
// Google Chat et le CRM de l'Academy, et qui fait répondre l'IA avec les faits de
// la formation. Le panneau, lui, est le même.
//
// ⚠️ `ia: true` (29/09/2026) : ce panneau sait afficher les réponses de l'assistant
// IA. L'application ne fait répondre le modèle qu'aux panneaux qui l'annoncent,
// pour qu'une page encore servie par le cache de Cloudflare garde l'ancien
// chemin, où seul Paul répond.

import type { Lang } from '../calculator-v6/engine';
import type { Comportement } from './comportement';

const BASE = 'https://academy.mydigipal.com/api/academy/public/question';

export interface Fil {
  id: string;
  jeton: string;
}

export interface MessageFil {
  auteur: 'visiteur' | 'paul' | 'ia' | 'auto';
  texte: string;
  at: string;
  /** Les boutons sous une réponse de l'IA (10/12/2026), bâtis et contrôlés par l'application. */
  actions?: ActionChat[];
}

/**
 * Les actions qu'une réponse de l'IA peut proposer en boutons (10/12/2026). La liste est
 * fermée, et aucun rendez-vous n'y figure (Paul, 25/09/2026). L'application choisit et
 * contrôle l'adresse ; le panneau revérifie et n'affiche rien d'autre.
 */
export const ACTIONS = ['calculateur', 'devis_audit', 'cas', 'audit_auto', 'avis', 'contact', 'simulateur'] as const;
export type ActionId = (typeof ACTIONS)[number];
export interface ActionChat {
  id: ActionId;
  href: string;
  client?: string;
}

/** Seulement une action de la liste, vers une page du site, deux au plus. */
export function actionsValides(brut: unknown): ActionChat[] {
  if (!Array.isArray(brut)) return [];
  return brut
    .filter((a): a is ActionChat => {
      if (!a || typeof a !== 'object') return false;
      const x = a as Partial<ActionChat>;
      return (
        typeof x.id === 'string' && (ACTIONS as readonly string[]).includes(x.id) &&
        // `#avis` : la section des retours de la page Formation IA (`avis`, 10/12/2026) ;
        // `#chiffrage&n=12&d=3h&m=distance&c=EUR` : son simulateur réglé (`simulateur`, 14/12/2026).
        typeof x.href === 'string' && /^\/(fr|en)\/[a-z0-9/_-]*(\?service=[a-z0-9-]+|#avis|#chiffrage(&[a-z]=[a-z0-9]{1,8}){0,5})?$/i.test(x.href) &&
        (x.client === undefined || (typeof x.client === 'string' && x.client.length <= 120))
      );
    })
    .slice(0, 2);
}

/** Ce que l'application dit de l'assistant IA dans la conversation. */
export interface EtatIa {
  ia_active: boolean;
  relais: boolean;
  messages_restants: number;
  attend_adresse: boolean;
  a_adresse: boolean;
  fin: 'limite' | 'adresse' | 'hors_sujet' | null;
}

export interface Contexte {
  /** `page` sur les pages de l'Academy, `site` partout ailleurs. */
  surface: 'site' | 'page';
  language: Lang;
  page: string;
  devise: string;
  secondes: number;
  provenance: Record<string, string>;
}

/** Même plafond que l'application (`VENTE_IA.caracteres`). */
export const MAX_CARACTERES = 400;

async function poster(chemin: string, corps: Record<string, unknown>): Promise<Response | null> {
  try {
    return await fetch(`${BASE}${chemin}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
    });
  } catch {
    return null;
  }
}

export async function ouvrirFil(ctx: Contexte): Promise<Fil | null> {
  const res = await poster('/fil', { action: 'ouvrir', ia: true, ...ctx.provenance, ...ctx, provenance: undefined });
  if (!res?.ok) return null;
  const j = (await res.json().catch(() => null)) as Partial<Fil> | null;
  return j?.id && j.jeton ? { id: j.id, jeton: j.jeton } : null;
}

export async function envoyerReponse(
  fil: Fil,
  etape: { question: string; reponse: string; estimation?: string; secondes?: number }
): Promise<boolean> {
  const res = await poster('/fil', { action: 'reponse', id: fil.id, jeton: fil.jeton, ...etape });
  return !!res?.ok;
}

/** Une question de la FAQ Academy lue dans le panneau : Paul voit ce que la personne a lu. */
export async function noterFaq(fil: Fil, question: string, reponse: string): Promise<boolean> {
  const res = await poster('/fil', { action: 'faq', id: fil.id, jeton: fil.jeton, question, reponse });
  return !!res?.ok;
}

export interface RetourMessage {
  ok: boolean;
  status: number;
  /** Toute la conversation telle que l'application l'a enregistrée. */
  messages?: MessageFil[];
  etat?: EtatIa;
  /** Pour la mesure : l'IA a répondu, a passé la main (repli), ou c'est Paul. */
  ia_mode?: 'ia' | 'repli' | 'paul';
}

export async function envoyerMessage(
  fil: Fil,
  ctx: Contexte,
  m: {
    question: string;
    email?: string;
    devis?: string;
    website: string;
    faq?: string[];
    /** Ce que le visiteur a fait sur la page pendant sa visite (03/11/2026). */
    comportement?: Comportement;
    /** La question d'ouverture de l'IA, signée, quand ce message y répond : elle devient le premier message. */
    ouverture?: { question: string; signature: string };
  }
): Promise<RetourMessage> {
  const res = await poster('', {
    ...ctx.provenance,
    question: m.question,
    email: m.email,
    language: ctx.language,
    surface: ctx.surface,
    page: ctx.page,
    faq: m.faq?.length ? m.faq : undefined,
    devise: ctx.devise,
    panier: m.devis,
    secondes: ctx.secondes,
    fil_id: fil.id,
    jeton: fil.jeton,
    website: m.website,
    comportement: m.comportement,
    ouverture: m.ouverture,
    ia: true,
  });
  if (!res) return { ok: false, status: 0 };
  const j = (await res.json().catch(() => ({}))) as Omit<RetourMessage, 'ok' | 'status'>;
  return { ok: res.ok, status: res.status, messages: j.messages, etat: j.etat, ia_mode: j.ia_mode };
}

export async function lireFil(
  fil: Fil,
  vu = false
): Promise<{ messages: MessageFil[]; etat?: EtatIa; ecrit?: boolean; non_lus?: number } | null> {
  try {
    const res = await fetch(`${BASE}/fil?id=${encodeURIComponent(fil.id)}&jeton=${encodeURIComponent(fil.jeton)}${vu ? '&vu=1' : ''}`);
    if (!res.ok) return null;
    const j = (await res.json()) as { messages?: MessageFil[]; etat?: EtatIa; ecrit?: boolean; non_lus?: number };
    return { messages: Array.isArray(j.messages) ? j.messages : [], etat: j.etat, ecrit: j.ecrit, non_lus: j.non_lus };
  } catch {
    return null;
  }
}

export interface Ouverture {
  question: string;
  reponses: string[];
  signature: string;
}

/**
 * La question par laquelle l'assistant ouvre la conversation (03/11/2026), écrite par l'IA
 * pour ce visiteur. Quatre secondes au plus : au-delà, ou si l'IA ne peut pas répondre, null,
 * et le panneau garde sa phrase d'invitation habituelle.
 */
export async function demanderOuverture(ctx: Contexte, comportement: Comportement, calcul: boolean): Promise<Ouverture | null> {
  const arret = new AbortController();
  const minuteur = window.setTimeout(() => arret.abort(), 4000);
  try {
    const res = await fetch(`${BASE}/ouverture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: ctx.language, surface: ctx.surface, page: ctx.page, devise: ctx.devise, comportement, calcul }),
      signal: arret.signal,
    });
    if (!res.ok) return null;
    const j = (await res.json()) as Partial<Ouverture>;
    return typeof j.question === 'string' && Array.isArray(j.reponses) && typeof j.signature === 'string'
      ? { question: j.question, reponses: j.reponses.filter((x): x is string => typeof x === 'string').slice(0, 3), signature: j.signature }
      : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(minuteur);
  }
}
