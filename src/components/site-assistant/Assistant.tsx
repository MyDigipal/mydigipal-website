// ============================================================
// L'assistant du site mydigipal.com (22/09/2026)
// ============================================================
//
// Décisions de Paul du 22/09/2026 :
// - « l'option B, en clair » : un assistant qui aide à décider, avec des
//   questions posées toutes seules, et Paul qui voit tout dans Google Chat et
//   intervient quand il veut ;
// - SANS modèle : « on veut un truc bateau ». Le script est dans `copy.ts`, les
//   prix sortent du moteur du calculateur (`guidedProposal`, `devis`), et une
//   question libre part à Paul ;
// - Paul est prévenu à la PREMIÈRE RÉPONSE, pas à l'ouverture ;
// - « Aidez-moi à choisir » du calculateur ouvre cet assistant ;
// - sur ordinateur, une petite phrase discrète près de son visage ; sur la page
//   de résultat du calculateur, « clairement, un truc plus gros ».
//
// ⚠️ Le site recharge chaque page : la conversation est gardée dans
// sessionStorage et reprend telle quelle sur la page suivante.
//
// UN SEUL CHAT SUR TOUT LE SITE (Paul, 02/10/2026) : « il y a un chat sur le site
// internet, mais il s'adapte en fonction de la page. Pour l'académie, il a la
// connaissance de l'académie ». Le panneau « Une question ? » de la page de vente
// (`academy-v2/Question.tsx`) est supprimé : sur `/{lang}/academy` et ses pages
// outils, c'est ce panneau-ci, en MODE ACADEMY :
//   - les couleurs de la salle de nuit (`NUIT`), le reste du site garde `JOUR` ;
//   - le menu propose les familles de la FAQ de la formation, dont les réponses
//     viennent de l'application (`question-copy.ts`, aucun chiffre écrit ici) ;
//   - la conversation s'ouvre avec `surface: 'page'` : espace Google Chat, CRM et
//     faits de l'IA de l'Academy, exactement comme l'ancien panneau ;
//   - la mesure garde les événements `academy_question_*` (les conversions des
//     campagnes de l'Academy en dépendent), pas ceux du site ;
//   - sur la page de vente, le visage partage sa capsule avec le sélecteur de
//     devise, et le panneau s'ouvre seul une fois la grille de tarifs à l'écran.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  QUESTION_INDEX, decodePlan, devis, domainName, encodePlan, guidedProposal, money, optionsFor, prixDeDepart, t,
  visibleQuestions, type Lang, type Question, type QuoteState,
} from '../calculator-v6/engine';
import { info } from '../calculator-v6/content';
import { guidedQuestions } from '../calculator/guided-data';
import type { Currency, ServiceDomain } from '../calculator/types';
import { ENDPOINT, SYMBOLE, type Devise, type Jour30Data } from '../academy/data';
import { provenance, trackQuestion } from '../academy/track';
import {
  MAX_CARACTERES, actionsValides, demanderOuverture, envoyerMessage, envoyerReponse, lireFil, noterFaq, ouvrirFil, type ActionChat, type Contexte, type EtatIa,
  type Fil, type MessageFil, type Ouverture,
} from './api';
import { suivreComportement, type Suivi, type Surface } from './comportement';
import { garderConversation, lireConversation } from '../academy-v2/conversation-cookie';
import { rendreLeTitre, signalerReponse } from '../academy-v2/notif-visiteur';
import { categoriesVente, faqVente, questionCopy, type QuestionFaq } from '../academy-v2/question-copy';
import { ficheDe, type Fiche } from './pages';
import { PHOTO, QUESTIONS, cheminCalculateur, cheminContact, copie, type Champ } from './copy';

type Etape = 'accueil' | 'menu' | 'service' | Champ | 'fin' | 'libre' | 'faq';
/** Un choix proposé dans le panneau : soit une action, soit un lien vers une page. */
type Choix = { id: string; label: string; href?: string };
type Item =
  | { k: 'bot'; texte: string }
  /** Une réponse de l'assistant IA (29/09/2026), étiquetée comme telle, avec ses boutons d'action (10/12/2026). */
  | { k: 'ia'; texte: string; actions?: ActionChat[] }
  | { k: 'moi'; texte: string }
  | { k: 'paul'; texte: string; at: string }
  | { k: 'evt'; texte: string }
  | { k: 'plan'; plan: string; budget: number };

/**
 * Les liens vers mydigipal.com que l'assistant IA écrit deviennent cliquables.
 * L'application n'en laisse passer que vers des pages qui existent, et aucun
 * autre domaine : le reste du texte s'affiche tel quel.
 */
const LIEN_SITE = /(https:\/\/(?:www\.)?mydigipal\.com\/[^\s)\]]*[^\s)\].,;:!?])/g;
function avecLiens(texte: string, surLien: (href: string) => void) {
  const morceaux = texte.split(LIEN_SITE);
  if (morceaux.length === 1) return texte;
  return morceaux.map((m, i) => {
    if (i % 2 === 0) return m;
    const href = m.replace(/^https:\/\/(?:www\.)?mydigipal\.com/, '') || '/';
    return <a key={i} href={href} onClick={() => surLien(href)} className="font-semibold underline underline-offset-2">{href.replace(/\?.*$/, '')}</a>;
  });
}

interface Sauve {
  items: Item[];
  etape: Etape;
  g: Partial<Record<Champ, string>>;
  fil?: Fil;
  /** Le fil Google Chat existe : une réponse ou un message est parti. */
  prevenu: boolean;
  paulVus: number;
  messages: number;
  /** Les choix du menu déjà utilisés : on ne les repropose pas. */
  faits?: string[];
  /** La page où la conversation en est : en changer relance le menu de la nouvelle page. */
  page?: string;
  /** La question du calculateur posée pour le service de la page (étape « service »). */
  sq?: string;
  /** Quand le premier message est parti chez Paul, pour la relance de cinq minutes. */
  ecritA?: number;
  /** La relance « Paul n'est pas là » a déjà été dite. */
  relance?: boolean;
  /** Une adresse a déjà été donnée : on ne la redemande pas. */
  adresse?: boolean;
  /** Messages de la conversation serveur déjà affichés (29/09/2026). */
  srv?: number;
  /** L'état de l'assistant IA, tel que l'application le renvoie. */
  etat?: EtatIa;
  /** Mode Academy : la famille de questions ouverte (étape « faq »). */
  cat?: string;
  /** Mode Academy : les questions de la FAQ déjà lues, pour ne pas les reproposer. */
  lues?: string[];
  /** La surface avec laquelle le fil a été ouvert (`site` pour les conversations d'avant le 02/10/2026). */
  fs?: 'site' | 'page';
}

// v2 le 29/09/2026 : les conversations gardées avant l'assistant IA ne comptaient pas
// les messages du serveur, et les relire aurait dupliqué les réponses de Paul.
const CLE = 'mdp_assistant_v2';
const CLE_INVITE = 'mdp_assistant_invite';
const CLE_DEVIS = 'mdp_assistant_devis_vu';
/** L'ouverture automatique sur la page de vente de l'Academy, une fois par visite. */
const CLE_AUTO = 'mdp_assistant_auto';
/**
 * La question d'ouverture écrite par l'IA (Paul, 03/11/2026 : « qu'il ne l'interrompe vraiment pas,
 * mais qu'il le questionne »), une fois par visite, tout le site confondu. Elle remplace
 * l'ouverture automatique du panneau sur la page de vente.
 */
const CLE_OUVERTURE = 'mdp_assistant_ouverture';
/** Le reste du site après la page de vente de l'Academy (ordre voulu par Paul), ouvert le 03/11/2026 avec le budget doublé. */
const OUVERTURE_SITE = true;
/** Jamais sur les études de cas ni sur le blog (Paul, 03/11/2026) : ils gardent leur phrase. */
const SANS_OUVERTURE = ['case', 'cases', 'blog', 'blogs'];
/** Le lien qui rouvre le panneau, depuis la bulle de reprise et les courriels. */
const ANCRE_REPRISE = '#une-question';
/**
 * L'invitation qui sort de la bulle (Paul, 14/12/2026) : la question de la page et deux réponses
 * à toucher, au bout de douze secondes. Pas une fenêtre : ni voile, ni focus pris, une croix.
 * - une fois par visite (sessionStorage), tout le site confondu, et c'est la seule sollicitation
 *   de la visite : la question d'ouverture de l'IA ne vient pas après elle (ni elle après l'IA) ;
 * - jamais dans les sept jours qui suivent une fermeture par la croix (localStorage) ;
 * - jamais si le visiteur a déjà ouvert le panneau, sur ce navigateur (localStorage) ;
 * - jamais sur le blog, le calculateur, le contact ni les pages de l'Academy ;
 * - elle attend que le bandeau cookies soit parti, que le pop-up de l'offre du calculateur soit
 *   fermé, que l'entrée du chat du hero de l'accueil soit sortie de l'écran, et qu'aucun champ
 *   de la page ne soit en cours de saisie.
 */
const DELAI_INVITATION_MS = 12_000;
const CLE_INVITATION = 'mdp_assistant_invitation';
const CLE_INVITATION_FERMEE = 'mdp_assistant_invitation_fermee';
const CLE_DEJA_OUVERT = 'mdp_assistant_deja_ouvert';
const SEPT_JOURS = 7 * 24 * 3600 * 1000;
const SANS_INVITATION = /^\/(?:fr|en)\/(?:blog|contact|calculator)(?:\/|$)/;
const lireLocal = (cle: string): string | null => {
  try {
    return localStorage.getItem(cle);
  } catch {
    return null;
  }
};
const ecrireLocal = (cle: string, v: string) => {
  try {
    localStorage.setItem(cle, v);
  } catch {
    /* stockage indisponible : l'invitation pourra revenir à la prochaine visite, rien de plus */
  }
};
const fermeeRecemment = () => {
  const t = Number(lireLocal(CLE_INVITATION_FERMEE) || 0);
  return t > 0 && Date.now() - t < SEPT_JOURS;
};
const marquerOuvert = () => ecrireLocal(CLE_DEJA_OUVERT, '1');
/** Ce que l'invitation ne couvre jamais : un champ, un bouton d'envoi, le bouton principal de la page. */
const SOUS_INVITATION = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select, button[type=submit], input[type=submit], form button, a.bouton-plein, a.pilule, [data-cta-principal]';
/** Des points répartis sur un rectangle : y a-t-il dessous un élément de `cibles` (hors assistant) ? */
const couvreUnCta = (r: { left: number; top: number; right: number; bottom: number }, cibles: string) => {
  for (let i = 0; i <= 4; i += 1) {
    for (let j = 0; j <= 3; j += 1) {
      const x = r.left + 4 + ((r.right - r.left - 8) * i) / 4;
      const y = r.top + 4 + ((r.bottom - r.top - 8) * j) / 3;
      if (document.elementsFromPoint(x, y).some((n) => !n.closest('#mdp-assistant') && !!n.closest(cibles))) return true;
    }
  }
  return false;
};
/** Un champ de la page (pas du panneau) en cours de saisie. */
const saisieEnCours = () => {
  const a = document.activeElement as HTMLElement | null;
  return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.closest('#mdp-assistant');
};
/** Les pages de la vente de l'Academy, même règle que l'application (`estPageAcademy`). */
const estPageAcademy = (chemin: string) => /^\/(?:fr|en)\/academy(?:\/|$)/.test(chemin);
const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;
const ORDRE: Champ[] = ['industry', 'goals', 'monthlyBudget'];
/** Les budgets publicitaires proposés dans le panneau : la moitié des paliers du calculateur suffit. */
const BUDGETS = [1000, 2000, 3000, 5000, 10000];

/** Service de la page : /{lang}/services/{slug}. Le slug est l'identifiant du domaine, sauf l'ABM. */
const SERVICES: ServiceDomain[] = ['seo', 'google-ads', 'paid-social', 'emailing', 'ai-training', 'ai-solutions', 'ai-content', 'tracking-reporting'];
function serviceDeLaPage(chemin: string): ServiceDomain | undefined {
  const m = /^\/(?:fr|en)\/services\/([^/?#]+)/.exec(chemin);
  return m && (SERVICES as string[]).includes(m[1]) ? (m[1] as ServiceDomain) : undefined;
}

const lire = <T,>(cle: string, defaut: T): T => {
  try {
    const v = sessionStorage.getItem(cle);
    return v ? (JSON.parse(v) as T) : defaut;
  } catch {
    return defaut;
  }
};
const ecrire = (cle: string, v: unknown) => {
  try {
    sessionStorage.setItem(cle, JSON.stringify(v));
  } catch {
    /* stockage indisponible : la conversation ne survivra pas à la page, rien de plus */
  }
};
/**
 * Sur les pages de l'Academy, la mesure garde les événements de l'ancien panneau, avec
 * leurs paramètres : les conversions des campagnes de l'Academy en dépendent.
 * Relevé dans le conteneur GTM publié (version 98, 02/10/2026), qui écoute par nom exact :
 *   academy_question_open (question_source), academy_question_faq (faq_id),
 *   academy_question_sent (faq_lues ; question_source reste celui de l'ouverture),
 *   site_assistant_open (assistant_mode, assistant_page), site_assistant_message
 *   (assistant_page), site_assistant_proposal.
 * Les autres événements de l'assistant ne partent pas sur ces pages, comme avant la
 * fusion, où l'assistant du site n'y était pas affiché.
 * ⚠️ Changer un nom ou un paramètre ici, c'est casser une conversion sans aucune erreur.
 */
let mesureAcademy = false;
const VERS_ACADEMY: Record<string, 'open' | 'sent' | 'email'> = {
  site_assistant_open: 'open',
  site_assistant_message: 'sent',
  site_assistant_email: 'email',
};
const pousser = (event: string, params: Record<string, unknown> = {}) => {
  if (mesureAcademy) {
    const action = VERS_ACADEMY[event];
    if (action === 'open') trackQuestion('open', { question_source: params.question_source ?? 'pastille' });
    else if (action === 'sent') trackQuestion('sent', { faq_lues: params.faq_lues ?? 0, ia_mode: params.ia_mode ?? 'paul' });
    else if (action === 'email') trackQuestion('email', { question_source: 'page' });
    return;
  }
  const w = window as unknown as { dataLayer?: Record<string, unknown>[] };
  w.dataLayer = w.dataLayer || [];
  // Hors de l'Academy, les événements du site partent tels qu'avant la fusion : les deux
  // paramètres propres à la mesure de l'Academy n'y sont pas écrits.
  const { question_source: _source, faq_lues: _lues, ...reste } = params;
  w.dataLayer.push({ event, ...reste });
};

const VIDE: Sauve = { items: [], etape: 'accueil', g: {}, prevenu: false, paulVus: 0, messages: 0, faits: [] };

/** Les couleurs du panneau : celles du site, et la salle de nuit sur les pages de l'Academy. */
const JOUR = {
  panneau: 'bg-white sm:border sm:border-slate-200',
  filet: 'border-slate-100',
  titre: 'font-display text-slate-900',
  discret: 'text-slate-500',
  rond: 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900',
  evt: 'bg-slate-100 text-slate-500',
  moi: 'rounded-br-md bg-marque text-white',
  paul: 'rounded-bl-md bg-slate-900 text-white',
  bot: 'rounded-bl-md bg-slate-100 text-slate-900',
  puce: 'rounded-full border border-slate-300 bg-white px-3.5 py-2 text-left text-[14px] font-medium text-slate-900 transition-colors hover:border-marque hover:bg-marque-doux',
  puceForte: 'rounded-full border border-marque bg-marque px-3.5 py-2 text-left text-[14px] font-semibold text-white transition-colors hover:bg-marque-fonce',
  lien: 'text-marque',
  lienDiscret: 'text-slate-600',
  etiquette: 'text-slate-400',
  champ: 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-marque focus:ring-marque',
  envoyer: 'bg-marque text-white hover:bg-marque-fonce',
  aide: 'text-slate-400',
  erreur: 'text-red-700',
  defile: '',
};
const NUIT: typeof JOUR = {
  panneau: 'border border-filet-nuit bg-salle-2 text-corps-nuit',
  filet: 'border-filet-nuit',
  titre: 'text-ivoire',
  discret: 'text-brume-nuit',
  rond: 'bg-salle-3 text-corps-nuit hover:text-ivoire',
  evt: 'bg-salle-3 text-brume-nuit',
  moi: 'rounded-br-md bg-or text-salle',
  paul: 'rounded-bl-md bg-filet-nuit text-ivoire',
  bot: 'rounded-bl-md bg-salle-3 text-ivoire',
  puce: 'w-full rounded-[10px] border border-filet-nuit px-3.5 py-2.5 text-left text-[14.5px] leading-snug text-ivoire transition-colors hover:border-or hover:bg-salle-3',
  puceForte: 'w-full rounded-[10px] border border-or bg-or px-3.5 py-2.5 text-left text-[14.5px] font-semibold leading-snug text-salle transition-colors hover:bg-or-vif',
  lien: 'text-or',
  lienDiscret: 'text-corps-nuit',
  etiquette: 'text-brume-nuit',
  champ: 'border-filet-nuit bg-salle text-ivoire placeholder:text-brume-nuit focus:border-or focus:ring-or',
  envoyer: 'bg-or text-salle hover:bg-or-vif',
  aide: 'text-brume-nuit',
  erreur: 'text-[#f0a39a]',
  // Sans cela, l'ascenseur du navigateur pose une bande blanche dans le panneau sombre.
  defile: '[scrollbar-color:#26324e_transparent] [scrollbar-width:thin]',
};
const DEVISES: Devise[] = ['EUR', 'GBP', 'USD'];
/** La devise que la page affiche : publiée par la page de vente, ou lue sur le sélecteur d'une page outil. */
/** La devise choisie dans le simulateur de la Formation IA (`data-devise-formation`, 14/12/2026) :
 *  l'assistant du site donne les prix de la formation dans cette devise. */
const deviseFormation = (): Devise | null => {
  const d = document.querySelector<HTMLElement>('[data-devise-formation]')?.dataset.deviseFormation;
  return DEVISES.includes(d as Devise) ? (d as Devise) : null;
};
const deviseDeLaPage = (): Devise | null => {
  const d = document.documentElement.dataset.devise
    || document.querySelector<HTMLElement>('[data-devise][aria-pressed="true"]')?.dataset.devise;
  return DEVISES.includes(d as Devise) ? (d as Devise) : null;
};

export interface AssistantProps {
  lang: Lang;
  /** Page où un bandeau collant occupe le bas de l'écran sur mobile (le calculateur). */
  surelever: boolean;
}

export default function Assistant({ lang, surelever }: AssistantProps) {
  const c = copie(lang);
  const currency: Currency = lang === 'en' ? 'USD' : 'EUR';
  const m = useCallback((v: number) => money(v, currency, lang), [currency, lang]);
  const debut = useRef(Date.now());
  const chemin = typeof window !== 'undefined' ? window.location.pathname : '/';
  const service = useMemo(() => serviceDeLaPage(chemin), [chemin]);
  const surCalculateur = /^\/(?:fr|en)\/calculator\/?$/.test(chemin);

  // --- le mode Academy (02/10/2026) -------------------------------------------------------
  const academy = estPageAcademy(chemin);
  mesureAcademy = academy;
  const invitationIci = !academy && !SANS_INVITATION.test(chemin);
  const th = academy ? NUIT : JOUR;
  const qc = questionCopy(lang);
  // L'espace avant ? ! : ; est insécable en français : sans lui, le signe passe seul à la
  // ligne dans une bulle étroite.
  const nb = (x: string) => (lang === 'fr' ? x.replace(/ ([?!:;%])/g, '\u00a0$1') : x);
  /** La page de vente : « Commencer » tient le coin du pouce sous lg, le visage se pose au-dessus. */
  const surVente = useMemo(() => academy && typeof document !== 'undefined' && !!document.getElementById('tarifs'), [academy]);
  // Tant que le hero est à l'écran, « Commencer » n'est pas affiché (`AppelFlottant` s'y
  // efface) : la capsule prend sa place, tout en bas. Posée plus haut, elle couvrait le second
  // bouton du hero sur un téléphone, surtout avec le bandeau cookies (vu le 02/10/2026).
  const [dansHero, setDansHero] = useState(true);
  useEffect(() => {
    if (!surVente || typeof IntersectionObserver === 'undefined') return;
    const hero = document.getElementById('academy-hero');
    if (!hero) return;
    // Même marge que `AppelFlottant`, pour que les deux bougent ensemble.
    const io = new IntersectionObserver((e) => setDansHero(e[e.length - 1].isIntersecting), { rootMargin: '0px 0px -25% 0px' });
    io.observe(hero);
    return () => io.disconnect();
  }, [surVente]);
  const [devisePage, setDevisePage] = useState<Devise | null>(null);
  /** La page publie sa devise et sait en changer : le sélecteur se pose dans la capsule du visage. */
  const [capsule, setCapsule] = useState(false);
  /** Sous lg, les trois devises dépliées ; repliées, seule la devise choisie se montre. */
  const [devises, setDevises] = useState(false);
  const deviseAcademy: Devise = devisePage ?? (lang === 'en' ? 'USD' : 'EUR');
  useEffect(() => {
    if (!academy) return;
    const relire = () => {
      setDevisePage(deviseDeLaPage());
      setCapsule(!!document.documentElement.dataset.devise);
    };
    relire();
    // Les pages outils changent de devise dans leur propre barre, sans rien publier.
    const surClic = () => window.setTimeout(relire, 0);
    window.addEventListener('mdp-devise', relire);
    document.addEventListener('click', surClic);
    return () => {
      window.removeEventListener('mdp-devise', relire);
      document.removeEventListener('click', surClic);
    };
  }, [academy]);
  // Les faits de la formation, pour la FAQ : jamais écrits ici. La page de vente les a déjà
  // (instantané du build, puis relecture dans l'application) et les publie dans
  // `window.__mdpAcademy` : le panneau s'en sert tel quel, donc la FAQ dit les mêmes prix
  // que la page et tient même si l'application ne répond pas. Une page outil ne publie
  // rien : le panneau lit alors l'application lui-même. Sans faits, il garde le champ libre
  // et l'assistant IA.
  const [faits, setFaits] = useState<{ d: Jour30Data; auto: number } | null>(null);
  useEffect(() => {
    if (!academy) return;
    let vivant = true;
    const w = window as unknown as { __mdpAcademy?: { d: Jour30Data; auto: number } };
    const prendre = () => {
      if (vivant && w.__mdpAcademy?.d?.lang === lang) setFaits(w.__mdpAcademy);
    };
    prendre();
    window.addEventListener('mdp-academy', prendre);
    if (!w.__mdpAcademy) {
      void Promise.all([
        fetch(`${ENDPOINT}?lang=${lang}`).then((r) => (r.ok ? (r.json() as Promise<Jour30Data>) : null)).catch(() => null),
        import('../academy-v2/modules').then((x) => x.MODULES.filter((y) => y.palier === 'pro').length).catch(() => 0),
      ]).then(([d, auto]) => {
        if (vivant && !w.__mdpAcademy && d && d.lang === lang && Array.isArray(d.offres)) setFaits({ d, auto });
      });
    }
    return () => {
      vivant = false;
      window.removeEventListener('mdp-academy', prendre);
    };
  }, [academy, lang]);
  const categories = useMemo(
    () => (faits ? categoriesVente(lang, faqVente(lang, faits.d, deviseAcademy, faits.auto)) : []),
    [faits, lang, deviseAcademy]
  );

  // Ce que l'assistant sait de la page ouverte (carte générée au build, `/assistant-pages.json`).
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [suite, setSuite] = useState<Fiche | null>(null);
  const ficheRef = useRef<Fiche | null>(null);
  ficheRef.current = fiche;
  const suiteRef = useRef<Fiche | null>(null);
  suiteRef.current = suite;
  useEffect(() => {
    let vivant = true;
    void ficheDe(chemin).then(async (f) => {
      if (!vivant) return;
      setFiche(f);
      if (f?.c) {
        const g = await ficheDe(f.c);
        if (vivant) setSuite(g);
      }
    });
    return () => { vivant = false; };
  }, [chemin]);
  /** Le service du calculateur qui correspond à la page, s'il y en a un. */
  const domaine = (fiche?.s as ServiceDomain | undefined) ?? service;
  const domaineRef = useRef<ServiceDomain | undefined>(undefined);
  domaineRef.current = domaine;
  /** Le secteur que la page trahit : une page automobile n'a pas besoin de poser la question. */
  const secteurDeLaPage = fiche?.i === 'automotive' ? 'automotive' : fiche?.i === 'b2b-tech' ? 'b2b-saas' : undefined;
  const secteurRef = useRef<string | undefined>(undefined);
  secteurRef.current = secteurDeLaPage;
  /** Le service mis en avant dans la proposition (celui de la page, ou celui d'un choix du menu). */
  const focusRef = useRef<ServiceDomain | undefined>(undefined);

  const [s, setS] = useState<Sauve>(() => lire(CLE, VIDE));
  const sRef = useRef(s);
  sRef.current = s;
  // `sRef` est la vérité, mise à jour tout de suite : une réponse du serveur qui arrive
  // juste après l'envoi s'ajoute au message du visiteur, pas à l'état d'avant (29/09/2026).
  const maj = useCallback((f: (x: Sauve) => Sauve) => {
    const n = f(sRef.current);
    sRef.current = n;
    ecrire(CLE, n);
    setS(n);
  }, []);

  const [ouvert, setOuvert] = useState(false);
  /** La hauteur du bandeau cookies tant qu'il est à l'écran, zéro ensuite. */
  const [bandeau, setBandeau] = useState(0);
  const [invite, setInvite] = useState(false);
  /** L'invitation à deux réponses (14/12/2026), voir `DELAI_INVITATION_MS`. */
  const [invitation, setInvitation] = useState<{ q: string; r: string[] } | null>(null);
  const invitationRef = useRef(invitation);
  invitationRef.current = invitation;
  /** Un champ de la page a le focus : l'invitation s'efface le temps de la saisie (téléphone). */
  const [saisie, setSaisie] = useState(false);
  const [grand, setGrand] = useState(false);
  const [nonLu, setNonLu] = useState(false);
  /** Une conversation écrite ailleurs vient d'être reprise : l'invitation le dit. */
  const [reprise, setReprise] = useState(false);
  const [texte, setTexte] = useState('');
  const [piege, setPiege] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const envoiRef = useRef(false);
  envoiRef.current = envoi;
  /** `true` : l'envoi a échoué ; un texte : ce qu'il faut dire (message trop long). */
  const [erreur, setErreur] = useState<boolean | string>(false);
  const [devisCourant, setDevisCourant] = useState<string | null>(null);
  /** La carte de la question d'ouverture : l'IA écrit, puis la question et ses réponses à toucher. */
  const [carteQ, setCarteQ] = useState<null | 'ecrit' | (Ouverture & { deplie: boolean })>(null);
  /** La question d'ouverture en attente : elle part avec le premier message, signée, et devient le premier message du fil. */
  const ouvertureRef = useRef<Ouverture | null>(null);
  /** Les services décochés dans un plan du parcours guidé, par plan (maquette du 03/11/2026). */
  const [retires, setRetires] = useState<Record<string, string[]>>({});
  const suiviRef = useRef<Suivi | null>(null);
  const ouvertRef = useRef(false);
  ouvertRef.current = ouvert;
  const defileRef = useRef<HTMLDivElement>(null);
  const champRef = useRef<HTMLTextAreaElement>(null);

  const ctx = (): Contexte => ({
    surface: academy ? 'page' : 'site',
    language: lang,
    page: chemin,
    devise: academy ? deviseAcademy : (deviseFormation() ?? currency),
    secondes: Math.round((Date.now() - debut.current) / 1000),
    provenance: provenance(),
  });

  const assurerFil = async (): Promise<Fil | null> => {
    const x = sRef.current;
    const surface = academy ? 'page' : 'site';
    // Un fil ouvert sans que rien n'ait été dit à Paul (une question de FAQ lue sur l'Academy,
    // par exemple) ne suit pas le visiteur dans l'autre espace : on en ouvre un neuf, rangé
    // au bon endroit. Dès qu'un message ou une réponse est parti, la conversation est une,
    // et elle reste dans l'espace où elle est née ; seuls les faits de l'IA suivent la page.
    const aGarder = x.fil && ((x.fs ?? 'site') === surface || x.prevenu || x.messages > 0);
    if (x.fil && aGarder) return x.fil;
    const fil = await ouvrirFil(ctx());
    if (fil) maj((y) => ({ ...y, fil, fs: surface }));
    return fil;
  };

  /**
   * Les messages du serveur pas encore affichés : réponses de l'IA, messages
   * automatiques (demande d'adresse), réponses de Paul. Ceux du visiteur sont déjà
   * à l'écran, posés par ce panneau au moment de l'envoi.
   * Rend le nombre de nouvelles réponses de Paul.
   */
  const fusionner = (liste: MessageFil[], etat?: EtatIa): number => {
    const x = sRef.current;
    const nouveaux = liste.slice(x.srv ?? 0);
    const items = [...x.items];
    let paul = x.paulVus;
    for (const n of nouveaux) {
      if (n.auteur === 'visiteur') continue;
      if (n.auteur === 'paul') {
        if (paul === 0) items.push({ k: 'evt', texte: c.paulRejoint });
        paul += 1;
        items.push({ k: 'paul', texte: n.texte, at: n.at });
      } else if (n.auteur === 'ia') {
        const actions = actionsValides(n.actions);
        items.push(actions.length ? { k: 'ia', texte: n.texte, actions } : { k: 'ia', texte: n.texte });
        if (actions.length) pousser('site_assistant_action_proposee', { assistant_action: actions.map((a) => a.id).join(','), assistant_page: window.location.pathname });
      } else items.push({ k: 'bot', texte: n.texte });
    }
    const arrivees = paul - x.paulVus;
    maj((y) => ({ ...y, items, srv: liste.length, paulVus: paul, etat: etat ?? y.etat }));
    return arrivees;
  };

  // Ce que l'assistant dit en s'ouvrant, selon la page (Paul, 22/09 : « le choix de base sur la
  // page d'accueil est quand même assez basique »).
  const accueilTexte = () => {
    if (academy) return nb(qc.accueil);
    if (surCalculateur) return c.accueilCalcul;
    const f = ficheRef.current;
    if (!f) return service ? c.accueilService(domainName(service, lang)) : c.accueil;
    if (f.k === 'case') return c.accueilCas(f.cl);
    if (f.k === 'blog') return c.accueilArticle;
    if (f.k === 'auto') return c.accueilAuto;
    if (f.k === 'contact') return c.accueilContact;
    if (f.k === 'service' || f.k === 'ia') {
      // Une phrase écrite pour la page (10/12/2026), jamais son sous-titre recollé.
      const cle = f.k === 'ia' ? 'ia' : (chemin.match(/\/services\/([^/?#]+)/)?.[1] ?? '');
      return c.accueilPages[cle] ?? c.accueilPage(domaineRef.current ? domainName(domaineRef.current, lang) : f.t);
    }
    return c.accueilHome;
  };

  /** La question d'une ligne posée au-dessus du visage, selon la page (Paul, 23/09/2026). */
  const inviteTexte = () => {
    if (academy) return nb(qc.bulle);
    const f = ficheRef.current;
    const d = domaineRef.current;
    if (surCalculateur) return c.inviteCalcul;
    if (!f) return d ? c.inviteService(domainName(d, lang)) : c.invite;
    if (f.k === 'case') return c.inviteCas(f.cl || f.t);
    if (f.k === 'blog') return c.inviteArticle;
    if (f.k === 'auto') return c.inviteAuto;
    if (f.k === 'contact') return c.inviteContact;
    if (f.k === 'service' || f.k === 'ia') return c.inviteService(d ? domainName(d, lang) : f.t);
    return c.inviteHome;
  };

  /**
   * L'invitation à deux réponses, selon la page (14/12/2026). Sur une page de service, la question
   * est la phrase d'accueil écrite pour elle (10/12/2026) : c'est aussi le premier message du
   * panneau quand le visiteur répond.
   */
  const invitationDeLaPage = (): { q: string; r: string[] } => {
    const f = ficheRef.current;
    if (/^\/(?:fr|en)\/?$/.test(chemin) || f?.k === 'home') return c.invitationHome;
    if (f?.k === 'case') return c.invitationCas(f.cl || f.t);
    if (f?.k === 'auto') return c.invitationAuto;
    if (f && (f.k === 'service' || f.k === 'ia')) {
      const cle = f.k === 'ia' ? 'ia' : (chemin.match(/\/services\/([^/?#]+)/)?.[1] ?? '');
      const q = c.accueilPages[cle];
      const r = c.invitationPages[cle];
      if (q && r) return { q, r };
    }
    return c.invitationDefaut;
  };

  const fermerInvitation = () => {
    setInvitation(null);
    ecrire(CLE_INVITE, true);
    ecrireLocal(CLE_INVITATION_FERMEE, String(Date.now()));
    pousser('site_assistant_invite_close', { invite_close_method: 'croix', assistant_page: window.location.pathname });
  };

  // --- ouverture --------------------------------------------------------------------------
  // `source` : d'où vient l'ouverture, lu par la mesure de l'Academy (`question_source`).
  const ouvrir = useCallback((mode: 'normal' | 'guide' | 'devis' = 'normal', source: 'pastille' | 'bulle' | 'reponse' | 'auto' | 'reprise' | 'ouverture' | 'simulateur' | 'accueil' = 'pastille') => {
    if (invitationRef.current) {
      // Le visiteur a ouvert le panneau autrement (le visage, le hero) : l'invitation se retire.
      pousser('site_assistant_invite_close', { invite_close_method: 'ouverture', assistant_page: window.location.pathname });
      setInvitation(null);
    }
    marquerOuvert();
    setInvite(false);
    setGrand(false);
    setNonLu(false);
    setOuvert(true);
    rendreLeTitre(); // la personne a vu, l'onglet reprend son nom
    pousser('site_assistant_open', { assistant_mode: mode, assistant_page: window.location.pathname, question_source: source });
    maj((x) => {
      const items = [...x.items];
      if (mode === 'guide') {
        items.push({ k: 'bot', texte: c.guideIntro }, { k: 'bot', texte: QUESTIONS.industry[lang] });
        return { ...x, items, etape: 'industry', g: {} };
      }
      if (mode === 'devis') {
        items.push({ k: 'bot', texte: c.accueilDevis });
        return { ...x, items, etape: 'libre' };
      }
      if (items.length) {
        // Conversation déjà ouverte : on ne recommence pas, mais si la personne a changé de page,
        // l'assistant repart de cette page-là plutôt que de rester sur la précédente.
        if (x.page === chemin) return x;
        items.push({ k: 'bot', texte: accueilTexte() });
        return { ...x, items, etape: 'menu', faits: [], page: chemin };
      }
      items.push({ k: 'bot', texte: accueilTexte() });
      return { ...x, items, etape: 'menu', page: chemin };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, lang, maj, service]);

  const ouvrirRef = useRef(ouvrir);
  ouvrirRef.current = ouvrir;
  /** `envoyer` est défini plus bas : la question posée depuis la page le trouve ici. */
  const envoyerRef = useRef<((q: string) => Promise<void>) | null>(null);

  // Ce que le visiteur fait pendant sa visite : relevé dans l'onglet, jamais envoyé seul (`comportement.ts`).
  useEffect(() => {
    suiviRef.current = suivreComportement(debut.current);
    return () => suiviRef.current?.arreter();
  }, []);

  // La question d'ouverture (03/11/2026). Elle remplace l'ouverture automatique du panneau sur
  // la page de vente (16/09/2026), qui coupait la lecture : au bon moment (`pret`), l'IA écrit
  // une question pour ce visiteur, posée dans une carte à côté du visage. Sur ordinateur, la
  // carte est dépliée ; sur téléphone (pas de survol), elle tient en deux lignes et se déplie
  // au toucher. Panne, budget atteint ou plus de quatre secondes : la phrase habituelle.
  // Une conversation déjà commencée (cookie `mdp_conversation`) n'en reçoit pas : c'est
  // « Reprendre la conversation » qui s'affiche.
  // ⚠️ `setTimeout` et non `requestAnimationFrame` : un onglet en arrière-plan ne joue pas rAF.
  useEffect(() => {
    if (academy && window.location.hash === ANCRE_REPRISE) {
      // Arrivé par la bulle de reprise d'une autre page ou par un courriel : on ouvre tout de suite.
      ouvrirRef.current('normal', 'reprise');
      return;
    }
    if (!academy && !OUVERTURE_SITE) return;
    if (lire(CLE_OUVERTURE, false) || lire(CLE_AUTO, false) || lire(CLE_INVITATION, false)) return;
    const surface: Surface = surCalculateur ? 'calcul' : academy ? 'academy' : 'site';
    let fini = false;
    let t = 0;
    const tour = async () => {
      if (fini) return;
      const f = ficheRef.current;
      const deja = !!sRef.current.fil || sRef.current.items.length > 0;
      if ((f && SANS_OUVERTURE.includes(f.k)) || deja || lire(CLE_INVITE, false) || lire(CLE_INVITATION, false) || invitationRef.current) return;
      if (ouvertRef.current || !suiviRef.current?.pret(surface)) {
        t = window.setTimeout(() => void tour(), 1000);
        return;
      }
      fini = true;
      ecrire(CLE_OUVERTURE, true);
      ecrire(CLE_AUTO, true);
      setInvite(false);
      setCarteQ('ecrit');
      const o = await demanderOuverture(ctx(), suiviRef.current.lire(), surface === 'calcul');
      if (ouvertRef.current || sRef.current.fil) return setCarteQ(null);
      if (!o) {
        setCarteQ(null);
        if (!lire(CLE_INVITE, false)) setInvite(true);
        return;
      }
      ouvertureRef.current = o;
      pousser('site_assistant_ouverture', { assistant_page: window.location.pathname });
      const souris = typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover)').matches;
      // Le calculateur : la première réponse lance le parcours guidé, la seconde ouvre la conversation.
      setCarteQ({ ...o, reponses: surface === 'calcul' ? [c.ouvertureOnYVa, c.ouvertureAvant] : o.reponses, deplie: souris });
    };
    t = window.setTimeout(() => void tour(), 1000);
    return () => {
      fini = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academy]);

  // Le calculateur : « Aidez-moi à choisir » ouvre l'assistant, la page de résultat lui passe le devis.
  useEffect(() => {
    const w = window as unknown as {
      __mdpAssistant?: boolean; __mdpDevis?: string | null; __mdpAssistantQuestion?: string | null;
      __mdpAssistantSource?: 'simulateur' | 'accueil' | null;
    };
    w.__mdpAssistant = true;
    if (w.__mdpDevis) setDevisCourant(w.__mdpDevis);
    // Une question posée depuis la page (la carte à côté du simulateur de la Formation IA, l'entrée
    // du chat dans le hero de l'accueil, 14/12/2026) : le panneau s'ouvre et la question part, comme
    // si le visiteur l'avait écrite. Sans question (« Autre chose »), le champ du panneau prend le focus.
    const poser = (question: string | undefined, source: 'simulateur' | 'accueil' | undefined) => {
      ouvrir('normal', source ?? 'pastille');
      const q = question?.trim();
      if (q) window.setTimeout(() => void envoyerRef.current?.(q), 60);
      else window.setTimeout(() => champRef.current?.focus({ preventScroll: true }), 80);
    };
    if (typeof w.__mdpAssistantQuestion === 'string') {
      // Cliquée avant que l'assistant soit chargé : elle attendait ici.
      const q = w.__mdpAssistantQuestion;
      const source = w.__mdpAssistantSource ?? 'simulateur';
      w.__mdpAssistantQuestion = null;
      w.__mdpAssistantSource = null;
      poser(q, source);
    }
    const surOuvrir = (e: Event) => {
      const d = (e as CustomEvent<{ mode?: 'guide' | 'devis'; question?: string; source?: 'simulateur' | 'accueil' }>).detail;
      if (d?.question !== undefined || d?.source) poser(d.question, d.source);
      else ouvrir(d?.mode ?? 'normal');
    };
    const surDevis = (e: Event) => setDevisCourant((e as CustomEvent<{ resume: string | null }>).detail?.resume ?? null);
    window.addEventListener('mdp-assistant:open', surOuvrir);
    window.addEventListener('mdp-assistant:devis', surDevis);
    return () => {
      w.__mdpAssistant = false;
      window.removeEventListener('mdp-assistant:open', surOuvrir);
      window.removeEventListener('mdp-assistant:devis', surDevis);
    };
  }, [ouvrir]);

  // La question de la page, au bout de dix secondes, tant qu'aucune conversation n'a commencé
  // et tant que la personne ne l'a pas fermée pendant sa visite. Sur téléphone comme sur ordinateur.
  useEffect(() => {
    if (lire(CLE_INVITE, false) || sRef.current.items.length) return;
    // Là où l'invitation à deux réponses sort (14/12/2026), la phrase d'une ligne se tait.
    if (invitationIci) return;
    const t = window.setTimeout(() => {
      // Là où l'IA posera sa question d'ouverture, l'invitation attend (elle revient si l'IA ne répond pas).
      const f = ficheRef.current;
      const ouvertureAVenir = (academy || (OUVERTURE_SITE && !(f && SANS_OUVERTURE.includes(f.k)))) && !lire(CLE_OUVERTURE, false);
      if (!ouvertRef.current && !lire(CLE_INVITE, false) && !ouvertureAVenir) setInvite(true);
    }, 10000);
    return () => window.clearTimeout(t);
  }, []);

  // Devant une zone qui porte son propre chiffrage (`data-sans-cta-flottant`, le simulateur
  // d'AI Training), la question se tait : au téléphone, elle couvrait « Recevoir ce devis »
  // (14/10/2026). Le visage reste, et « Paul a répondu » aussi. Même règle que le bouton
  // « Calculer mon budget » (StickyCalculatorCTA).
  const [devantZone, setDevantZone] = useState(false);
  const devantZoneRef = useRef(false);
  devantZoneRef.current = devantZone;
  useEffect(() => {
    const zones = Array.from(document.querySelectorAll('[data-sans-cta-flottant]'));
    if (!zones.length) return;
    const maj = () => setDevantZone(zones.some((z) => {
      const r = z.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > 0;
    }));
    maj();
    window.addEventListener('scroll', maj, { passive: true });
    window.addEventListener('resize', maj);
    return () => { window.removeEventListener('scroll', maj); window.removeEventListener('resize', maj); };
  }, []);

  // Le visage ne couvre plus un champ ni un bouton d'envoi (10/12/2026) : au téléphone, il
  // cachait la flèche d'envoi du calculateur et le bouton du formulaire de contact (captures 05
  // et 06). Quand un champ, une liste ou un bouton d'envoi de la page passe sous lui, il se
  // retire, et revient dès que la voie est libre. Rien ne bouge sur une page sans formulaire.
  const flottantRef = useRef<HTMLDivElement>(null);
  const [masque, setMasque] = useState(false);
  useEffect(() => {
    if (academy || ouvert) { setMasque(false); return; }
    const CIBLES = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select, button[type=submit], input[type=submit], form button';
    let image = 0;
    const mesurer = () => {
      image = 0;
      const el = flottantRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const points: [number, number][] = [
        [r.left + r.width / 2, r.top + r.height / 2], [r.left + 6, r.top + 6], [r.right - 6, r.top + 6],
        [r.left + 6, r.bottom - 6], [r.right - 6, r.bottom - 6],
      ];
      // L'invitation, plus large que le visage, ne couvre pas non plus le bouton principal de la
      // page (`bouton-plein`, 14/12/2026) : elle s'efface tant qu'il est dessous.
      const couvre = invitationRef.current
        ? couvreUnCta(r, SOUS_INVITATION)
        : points.some(([x, y]) =>
          document.elementsFromPoint(x, y).some((n) => !el.contains(n) && !!(n as Element).closest?.(CIBLES)));
      setMasque(couvre);
    };
    // `setTimeout` et non `requestAnimationFrame` : même règle que la question d'ouverture.
    const planifier = () => { if (!image) image = window.setTimeout(mesurer, 120); };
    mesurer();
    window.addEventListener('scroll', planifier, { passive: true });
    window.addEventListener('resize', planifier);
    // Une étape du calculateur ou un formulaire qui s'ouvre change la page sans défilement.
    const minuteur = window.setInterval(planifier, 1000);
    return () => {
      window.removeEventListener('scroll', planifier);
      window.removeEventListener('resize', planifier);
      window.clearInterval(minuteur);
      if (image) window.clearTimeout(image);
    };
  }, [academy, ouvert]);

  // ⚠️ Le bandeau cookies (`#cookie-consent-banner`, `fixed bottom-0 z-50`) recouvrait le
  // champ de saisie du panneau sur téléphone tant que le visiteur n'avait pas choisi (vu le
  // 29/09/2026). Le visage, l'invitation et le panneau se posent donc au-dessus de lui, et
  // reviennent à leur place dès qu'il se retire. Même mesure que le panneau de l'Academy
  // (supprimé le 02/10/2026) : il se retire par une classe, d'où l'observation de l'attribut.
  useEffect(() => {
    const b = document.getElementById('cookie-consent-banner');
    if (!b) return;
    // On lit l'ÉTAT du bandeau (sa classe) et sa hauteur, pas sa position : il entre en
    // glissant pendant 300 ms, et une mesure prise pendant ce glissement donnait une hauteur
    // partielle qui ne se corrigeait plus (29/09/2026).
    const mesurer = () => {
      const affiche = b.classList.contains('translate-y-0');
      setBandeau(affiche ? Math.round(b.getBoundingClientRect().height) : 0);
    };
    mesurer();
    const mo = new MutationObserver(mesurer);
    mo.observe(b, { attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', mesurer);
    return () => {
      mo.disconnect();
      window.removeEventListener('resize', mesurer);
    };
  }, []);

  // Un champ de la page prend le focus : l'invitation s'efface le temps de la saisie, pour ne
  // jamais couvrir ce que le visiteur tape sur un téléphone. Elle revient ensuite.
  useEffect(() => {
    const maj = () => setSaisie(saisieEnCours());
    // Au `focusout`, le focus n'a pas encore rejoint l'élément suivant : on relit juste après.
    const sortie = () => window.setTimeout(maj, 0);
    document.addEventListener('focusin', maj);
    document.addEventListener('focusout', sortie);
    return () => {
      document.removeEventListener('focusin', maj);
      document.removeEventListener('focusout', sortie);
    };
  }, []);

  // L'invitation à deux réponses (14/12/2026). Au bout de douze secondes, puis à chaque seconde
  // tant que le moment n'est pas venu : elle ne sort jamais par-dessus le bandeau cookies, le
  // pop-up de l'offre du calculateur, l'entrée du chat du hero de l'accueil, ni pendant une saisie.
  useEffect(() => {
    if (!invitationIci) return;
    const bloquee = () =>
      lire(CLE_INVITATION, false) || lire(CLE_INVITE, false) || lire(CLE_OUVERTURE, false)
      || lireLocal(CLE_DEJA_OUVERT) === '1' || fermeeRecemment() || !!lireConversation();
    if (bloquee()) return;
    let fini = false;
    let t = 0;
    const libre = (): boolean => {
      if (document.visibilityState !== 'visible' || saisieEnCours()) return false;
      if (document.getElementById('cookie-consent-banner')?.classList.contains('translate-y-0')) return false;
      if (document.querySelector('[data-offre-popup]')) return false;
      if (devantZoneRef.current) return false;
      const hero = document.querySelector('[data-hero-assistant]');
      if (hero) {
        const r = hero.getBoundingClientRect();
        if (r.bottom > 0 && r.top < window.innerHeight) return false;
      }
      // La place que l'invitation va prendre, au-dessus du visage : sur un téléphone toute la
      // largeur, sur un ordinateur 340 px à droite. Un bouton ou un champ dessous : on attend.
      const W = window.innerWidth;
      const H = window.innerHeight;
      const zone = W < 640
        ? { left: 16, right: W - 16, top: H - 330, bottom: H - 84 }
        : { left: W - 24 - 340, right: W - 24, top: H - 300, bottom: H - 96 };
      return !couvreUnCta(zone, SOUS_INVITATION);
    };
    const tour = () => {
      if (fini) return;
      const x = sRef.current;
      if (ouvertRef.current || x.items.length || x.fil || bloquee()) return;
      if (!libre()) {
        t = window.setTimeout(tour, 1000);
        return;
      }
      fini = true;
      ecrire(CLE_INVITATION, true);
      setInvitation(invitationDeLaPage());
      pousser('site_assistant_invite_open', { invite_trigger: 'delai', assistant_page: window.location.pathname });
    };
    t = window.setTimeout(tour, DELAI_INVITATION_MS);
    return () => {
      fini = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La conversation écrite ailleurs (un autre onglet, la page de l'Academy, la visite d'hier) :
  // le cookie `mdp_conversation` du domaine la garde, et ce panneau la reprend. Un seul panneau
  // par page (29/09/2026) : la petite bulle « Reprendre la conversation » de BaseLayout ne
  // s'affiche plus là où l'assistant est présent.
  useEffect(() => {
    if (sRef.current.fil) return;
    const gardee = lireConversation();
    if (!gardee) return;
    let vivant = true;
    void lireFil(gardee).then((lu) => {
      if (!vivant || !lu?.ecrit || sRef.current.fil) return;
      const items: Item[] = lu.messages.map((n) =>
        n.auteur === 'visiteur' ? { k: 'moi', texte: n.texte }
          : n.auteur === 'paul' ? { k: 'paul', texte: n.texte, at: n.at }
            : n.auteur === 'ia' ? { k: 'ia', texte: n.texte, actions: actionsValides(n.actions) }
              : { k: 'bot', texte: n.texte }
      );
      maj((x) => ({
        ...x,
        fil: gardee,
        items,
        srv: lu.messages.length,
        paulVus: lu.messages.filter((n) => n.auteur === 'paul').length,
        messages: lu.messages.filter((n) => n.auteur === 'visiteur').length,
        etat: lu.etat,
        adresse: !!lu.etat?.a_adresse,
        prevenu: true,
        etape: 'libre',
        page: chemin,
      }));
      if ((lu.non_lus ?? 0) > 0) setNonLu(true);
      else if (!lire(CLE_INVITE, false)) {
        setReprise(true);
        setInvite(true);
      }
    });
    return () => { vivant = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sur la page de résultat : l'invitation en grand, une fois par visite.
  useEffect(() => {
    if (!devisCourant || lire(CLE_DEVIS, false)) return;
    const t = window.setTimeout(() => {
      if (ouvertRef.current) return;
      setInvite(false);
      setGrand(true);
      ecrire(CLE_DEVIS, true);
    }, 2500);
    return () => window.clearTimeout(t);
  }, [devisCourant]);

  // --- les réponses de Paul ---------------------------------------------------------------
  // Interrogées dès que Paul a été prévenu : toutes les 5 s fenêtre ouverte, 20 s fermée,
  // jamais quand l'onglet est caché, et plus du tout après 30 minutes sans rien.
  useEffect(() => {
    if (!s.fil || !s.prevenu) return;
    let arret = false;
    let minuteur = 0;
    const tour = async () => {
      if (arret) return;
      if (Date.now() - debut.current > 30 * 60_000 && !ouvertRef.current) return;
      if (document.visibilityState === 'visible') {
        // `vu` : panneau ouvert et au premier plan, l'accusé de Paul passe à « lu ».
        const lu = await lireFil(sRef.current.fil as Fil, ouvertRef.current);
        // Pendant un envoi, la réponse de l'envoi fait foi : pas de double lecture.
        if (lu && !envoiRef.current && lu.messages.length > (sRef.current.srv ?? 0)) {
          const arrivees = fusionner(lu.messages, lu.etat);
          if (arrivees > 0) {
            // Le son et le titre de l'onglet préviennent même quand la personne regarde
            // ailleurs (règle du 18/09/2026 sur le panneau de l'Academy, étendue à tout le site).
            signalerReponse(ouvertRef.current ? 0 : arrivees, lang);
            if (!ouvertRef.current) setNonLu(true);
          }
        } else if (lu?.etat) maj((x) => ({ ...x, etat: lu.etat }));
      }
      minuteur = window.setTimeout(tour, ouvertRef.current ? 5000 : 20000);
    };
    minuteur = window.setTimeout(tour, 1500);
    return () => { arret = true; window.clearTimeout(minuteur); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.fil, s.prevenu, maj]);

  // Cinq minutes sans réponse de Paul : on le dit, et on prend l'adresse pour lui répondre
  // par courriel (sa demande du 23/09/2026). Le compte part de l'envoi du premier message et
  // survit au changement de page, puisqu'il est gardé avec la conversation.
  useEffect(() => {
    // Avec l'assistant IA, c'est lui qui demande l'adresse au bon moment (application).
    if (!s.ecritA || s.relance || s.adresse || s.paulVus > 0 || s.etat) return;
    const reste = Math.max(0, s.ecritA + 5 * 60_000 - Date.now());
    const t = window.setTimeout(() => {
      if (sRef.current.paulVus > 0 || sRef.current.relance || sRef.current.adresse) return;
      maj((x) => ({ ...x, relance: true, etape: 'libre', items: [...x.items, { k: 'bot', texte: `${c.absent}\n\n${c.absentPlus}` }] }));
      pousser('site_assistant_absent');
    }, reste);
    return () => window.clearTimeout(t);
  }, [s.ecritA, s.relance, s.adresse, s.paulVus, s.etat, c.absent, c.absentPlus, maj]);

  // Le fil défile jusqu'au dernier message. On déplace la zone du fil elle-même, jamais par
  // `scrollIntoView` : à l'ouverture, le panneau entre encore par le bas, son fond est hors de
  // l'écran, et le navigateur faisait aussi défiler la page derrière (décalage vu à 1 280 px en
  // posant une question depuis le hero de l'accueil, 14/12/2026).
  useEffect(() => {
    const z = defileRef.current;
    if (ouvert && z) z.scrollTop = z.scrollHeight;
  }, [ouvert, s.items.length, s.etape]);

  // Panneau ouvert : le bouton flottant « Calculer mon budget » s'efface (StickyCalculatorCTA),
  // sinon il se pose sur le champ de saisie (vu par Paul le 29/09/2026).
  useEffect(() => {
    const racine = document.documentElement;
    if (ouvert) racine.dataset.assistantOuvert = 'on';
    else delete racine.dataset.assistantOuvert;
    return () => { delete racine.dataset.assistantOuvert; };
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [ouvert]);

  // --- le parcours ------------------------------------------------------------------------
  const libelle = (champ: Champ, id: string, l: Lang) => {
    if (champ === 'monthlyBudget') return copie(l).budgets(l === 'fr' ? (v) => money(v, 'EUR', 'fr') : m)[id] ?? id;
    const o = guidedQuestions.find((q) => q.id === champ)?.options?.find((x) => x.id === id);
    return o ? o.label[l] : id;
  };

  const resumeDevis = (st: QuoteState) => {
    const q = devis(st);
    const e = (v: number) => money(v, 'EUR', 'fr');
    return [
      `${e(q.monthly)}/mois`,
      q.oneOff ? `${e(q.oneOff)} de mise en place` : '',
      q.media ? `${e(q.media)} de média par mois` : '',
    ].filter(Boolean).join(' + ');
  };

  /** La proposition, une fois les trois réponses connues (certaines viennent de la page). */
  const proposer = async (g: Partial<Record<Champ, string>>) => {
    const p = guidedProposal(g.industry as string, g.goals as string, g.monthlyBudget as string, focusRef.current ?? domaineRef.current);
    const plan = encodePlan(p.state);
    maj((x) => ({ ...x, g, etape: 'fin', items: [...x.items, { k: 'bot', texte: c.propIntro }, { k: 'plan', plan, budget: p.budget }] }));
    pousser('site_assistant_proposal', { assistant_domains: p.state.domains.join(','), assistant_monthly: devis(p.state).monthly });
    const fil = await assurerFil();
    if (!fil) return;
    await envoyerReponse(fil, {
      question: 'Proposition',
      reponse: p.state.domains.map((d) => domainName(d, 'fr')).join(', '),
      estimation: resumeDevis(p.state),
    });
    maj((x) => ({ ...x, prevenu: true }));
  };

  /**
   * Sur une page service, chiffrer ne demande pas trois questions de cadrage : l'assistant pose LA
   * question du calculateur pour ce service (le budget publicitaire, le niveau d'accompagnement)
   * et rend le prix. C'est le calculateur qui parle, avec la page comme point de départ.
   */
  const chiffrerService = (d: ServiceDomain) => {
    const questions = visibleQuestions(d, {});
    // Le budget publicitaire d'abord ; sinon la première offre récurrente (l'accompagnement
    // mensuel parle mieux qu'un audit de démarrage) ; sinon la première question tout court.
    const q = questions.find((x) => x.kind === 'budget')
      ?? questions.find((x) => (x.kind === 'level' || x.kind === 'choice') && optionsFor(x, {}).some((o) => o.price && !o.oneOff))
      ?? questions[0];
    if (!q || (q.kind !== 'budget' && q.kind !== 'level' && q.kind !== 'choice')) { demarrer({}); return; }
    maj((x) => ({ ...x, etape: 'service', sq: q.id, items: [...x.items, { k: 'bot', texte: t(q.title, lang) }] }));
  };

  const optionsService = (q: Question): Choix[] => {
    if (q.kind === 'budget') return BUDGETS.map((v) => ({ id: String(v), label: m(v) }));
    return optionsFor(q, {}).map((o) => ({
      id: String(o.value),
      label: `${t(o.label, lang)}${o.price ? ` · ${m(o.price)}${o.oneOff ? '' : c.parMois}` : ''}`,
    }));
  };

  const repondreService = async (q: Question, x: Choix) => {
    const valeur = q.kind === 'budget' ? Number(x.id) : /^-?\d+$/.test(x.id) ? Number(x.id) : x.id;
    const etat: QuoteState = { domains: [q.domain], answers: { [q.id]: valeur }, discuss: {}, duration: 4 };
    const plan = encodePlan(etat);
    maj((y) => ({
      ...y,
      etape: 'fin',
      items: [...y.items, { k: 'moi', texte: x.label }, { k: 'bot', texte: c.propIntro }, { k: 'plan', plan, budget: devis(etat).monthly }],
    }));
    pousser('site_assistant_proposal', { assistant_domains: q.domain, assistant_monthly: devis(etat).monthly });
    const fil = await assurerFil();
    if (!fil) return;
    await envoyerReponse(fil, { question: `${domainName(q.domain, 'fr')} : ${t(q.title, 'fr')}`, reponse: x.label, estimation: resumeDevis(etat), secondes: ctx().secondes });
    maj((y) => ({ ...y, prevenu: true }));
  };

  /** Démarre les questions en gardant ce que la page ou le choix du menu ont déjà appris. */
  const demarrer = (pre: { goals?: string; industry?: string; focus?: ServiceDomain }) => {
    focusRef.current = pre.focus ?? domaineRef.current;
    const g: Partial<Record<Champ, string>> = {};
    if (pre.goals) g.goals = pre.goals;
    const secteur = pre.industry ?? secteurRef.current;
    if (secteur) g.industry = secteur;
    const suivant = ORDRE.find((ch) => !g[ch]);
    if (!suivant) { void proposer(g); return; }
    maj((x) => ({ ...x, g, etape: suivant, items: [...x.items, { k: 'bot', texte: QUESTIONS[suivant][lang] }] }));
  };

  const repondre = async (champ: Champ, id: string) => {
    const g = { ...sRef.current.g, [champ]: id };
    const suivant = ORDRE.find((ch) => !g[ch]);
    pousser('site_assistant_answer', { assistant_step: champ, assistant_value: id });
    maj((x) => ({
      ...x,
      g,
      etape: suivant ?? x.etape,
      items: [...x.items, { k: 'moi', texte: libelle(champ, id, lang) }, ...(suivant ? [{ k: 'bot', texte: QUESTIONS[suivant][lang] } as Item] : [])],
    }));
    const fil = await assurerFil();
    if (fil) {
      await envoyerReponse(fil, { question: QUESTIONS[champ].fr, reponse: libelle(champ, id, 'fr'), secondes: ctx().secondes });
      maj((x) => ({ ...x, prevenu: true }));
    }
    if (!suivant) await proposer(g);
  };

  // --- les réponses écrites du menu -------------------------------------------------------------
  const direEtNoter = async (texte: string, question: string, reponse: string) => {
    maj((x) => ({ ...x, etape: 'menu', items: [...x.items, { k: 'bot', texte }] }));
    const fil = await assurerFil();
    if (!fil) return;
    await envoyerReponse(fil, { question, reponse, secondes: ctx().secondes });
    maj((x) => ({ ...x, prevenu: true }));
  };

  const direPrix = async (avecSuite = true) => {
    const d = domaineRef.current;
    if (!d) { versLibre(); return; }
    const px = prixDeDepart(d);
    const lignes: string[] = [];
    if (px.fee && px.feeMax && px.pct) lignes.push(c.prixGestion(m(px.fee), m(px.feeMax), px.pct));
    if (px.monthly) lignes.push(c.prixMensuel(m(px.monthly)));
    if (px.once) lignes.push(c.prixUneFois(m(px.once)));
    if (!lignes.length) lignes.push(c.prixInconnu);
    if (avecSuite) lignes.push(c.prixSuite);
    await direEtNoter(lignes.join('\n\n'), 'A demandé les prix', domainName(d, 'fr'));
  };

  const direInclus = async () => {
    const d = domaineRef.current;
    const data = d ? info(`dom:${d}`, lang, currency) : null;
    if (!d || !data) { versLibre(); return; }
    const texte = [data.text, ...(data.list ?? []).slice(0, 5).map((x) => `• ${x}`)].filter(Boolean).join('\n');
    await direEtNoter(texte, 'A regardé ce qui est compris', domainName(d, 'fr'));
  };

  const direCas = async () => {
    const f = ficheRef.current;
    const cas = suiteRef.current;
    if (!f?.c) { versLibre(); return; }
    const texte = cas?.cl && cas.r ? c.casChiffre(cas.cl, cas.r) : (cas?.d ?? cas?.t ?? '');
    await direEtNoter(texte, 'A demandé un résultat client', cas?.cl || f.c);
  };

  const ouvrirDevis = async (plan: string, budget: number) => {
    pousser('site_assistant_plan_open');
    const fil = sRef.current.fil;
    if (fil) void envoyerReponse(fil, { question: 'Devis détaillé', reponse: 'ouvert dans le calculateur' });
    if (surCalculateur) {
      window.dispatchEvent(new CustomEvent('mdp-assistant:plan', { detail: { plan, budget } }));
      if (!window.matchMedia('(min-width: 1024px)').matches) setOuvert(false);
      return;
    }
    window.location.href = `${cheminCalculateur(lang)}#plan=${plan}&b=${budget}`;
  };

  const versLibre = (texteBot = c.libre) => {
    maj((x) => ({ ...x, etape: 'libre', items: [...x.items, { k: 'bot', texte: texteBot }] }));
    window.setTimeout(() => champRef.current?.focus({ preventScroll: true }), 50);
  };

  const recommencer = () => {
    maj((x) => ({ ...x, g: {}, etape: 'industry', items: [...x.items, { k: 'bot', texte: QUESTIONS.industry[lang] }] }));
  };

  const envoyer = async (brut: string) => {
    const question = brut.trim();
    if (!question || envoi) return;
    if (question.length > MAX_CARACTERES) {
      setErreur(c.trop(MAX_CARACTERES));
      return;
    }
    setErreur(false);
    setEnvoi(true);
    const email = EMAIL.exec(question)?.[0];
    const premier = sRef.current.messages === 0;
    const avaitAdresse = !!sRef.current.etat?.a_adresse;
    maj((x) => ({ ...x, items: [...x.items, { k: 'moi', texte: question }] }));
    setTexte('');
    const fil = await assurerFil();
    const plan = [...sRef.current.items].reverse().find((i) => i.k === 'plan') as Extract<Item, { k: 'plan' }> | undefined;
    const st = plan ? decodePlan(plan.plan) : null;
    // Mode Academy : les questions de la FAQ déjà lues partent avec le message, Paul les lit dans la bulle.
    const lues = academy ? categories.flatMap((k) => k.questions).filter((q) => (sRef.current.lues ?? []).includes(q.id)).map((q) => q.q) : undefined;
    const o = premier ? ouvertureRef.current : null;
    // La question d'ouverture sera le premier message du fil : on ne la recompte pas à l'arrivée.
    if (o) maj((x) => ({ ...x, srv: Math.max(x.srv ?? 0, 1) }));
    const r = fil
      ? await envoyerMessage(fil, ctx(), {
          question,
          email,
          devis: devisCourant ?? (st ? resumeDevis(st) : undefined),
          website: piege,
          faq: lues,
          comportement: suiviRef.current?.lire(),
          ouverture: o ? { question: o.question, signature: o.signature } : undefined,
        })
      : null;
    if (r?.ok) ouvertureRef.current = null;
    setEnvoi(false);
    if (!r?.ok) {
      // Le message n'est pas parti : il revient dans le champ, et l'état de l'IA (conversation
      // close, message trop long) s'affiche s'il est connu.
      maj((x) => ({ ...x, items: x.items.slice(0, -1), ...(r?.etat ? { etat: r.etat } : {}) }));
      setTexte(question);
      setErreur(true);
      return;
    }
    if (fil) garderConversation(fil);
    // La conversation suit le visiteur : autres pages, page de l'Academy, retour le lendemain.
    if (premier) pousser('site_assistant_message', { assistant_page: window.location.pathname, ia_mode: r.ia_mode || 'paul', faq_lues: (sRef.current.lues ?? []).length });
    if (r.etat?.a_adresse && !avaitAdresse) pousser('site_assistant_email', { assistant_page: window.location.pathname });
    if (r.messages) fusionner(r.messages, r.etat);
    maj((x) => ({
      ...x,
      prevenu: true,
      messages: x.messages + 1,
      ecritA: x.ecritA ?? Date.now(),
      adresse: x.adresse || !!email,
      // Une question en cours reste posée : écrire n'annule pas le parcours.
      etape: x.etape === 'menu' || x.etape === 'accueil' ? 'libre' : x.etape,
      items: [
        ...x.items,
        // Sans assistant IA (IA coupée côté application, ancienne conversation), le panneau
        // dit lui-même ce qui se passe, comme avant le 29/09/2026.
        ...(!r.etat && premier && !email ? [{ k: 'bot', texte: c.apresMessage } as Item] : []),
        // Le courriel de confirmation part dans les deux cas : on le dit.
        ...(email ? [{ k: 'bot', texte: `${c.emailRecu}\n\n${c.emailSpam}` } as Item] : []),
      ],
    }));
  };

  /**
   * Le visiteur répond à la question d'ouverture : le panneau s'ouvre avec la question de l'IA en
   * premier message, puis sa réponse part comme un message écrit. Sans réponse (« Ou écrivez… »),
   * le champ prend le focus. Au calculateur, la première réponse lance le parcours guidé.
   */
  const repondreOuverture = (choix: string | null, k: number) => {
    const o = ouvertureRef.current;
    setCarteQ(null);
    if (!o) return;
    if (surCalculateur && k === 0) {
      ouvertureRef.current = null;
      ouvrir('guide', 'ouverture');
      return;
    }
    marquerOuvert();
    setInvite(false);
    setNonLu(false);
    setOuvert(true);
    rendreLeTitre();
    pousser('site_assistant_open', { assistant_mode: 'ouverture', assistant_page: window.location.pathname, question_source: 'ouverture' });
    maj((x) => ({ ...x, items: [...x.items, { k: 'ia', texte: o.question }], etape: 'libre', page: chemin }));
    if (choix) void envoyer(choix);
    else window.setTimeout(() => champRef.current?.focus({ preventScroll: true }), 50);
  };

  /**
   * Le visiteur touche une réponse de l'invitation (14/12/2026) : le panneau s'ouvre avec la
   * question de la page en premier message, puis la réponse part comme un message écrit.
   */
  const repondreInvitation = (rep: string) => {
    const inv = invitationRef.current;
    setInvitation(null);
    if (!inv) return;
    pousser('site_assistant_invite_click', { assistant_question: rep, assistant_page: window.location.pathname });
    marquerOuvert();
    setInvite(false);
    setNonLu(false);
    setOuvert(true);
    rendreLeTitre();
    pousser('site_assistant_open', { assistant_mode: 'invitation', assistant_page: window.location.pathname, question_source: 'invitation' });
    maj((x) => ({ ...x, items: [...x.items, { k: 'bot', texte: inv.q }], etape: 'libre', page: chemin }));
    void envoyer(rep);
  };

  // --- rendu ------------------------------------------------------------------------------
  // Des fonctions de rendu, pas des composants : déclarés ici, ils seraient recréés à chaque rendu.
  const photo = (taille: number) => (
    <img src={PHOTO} alt="" width={taille} height={taille} className="shrink-0 rounded-full object-cover" style={{ width: taille, height: taille }} />
  );

  const carte = (plan: string, budget: number) => {
    const complet = decodePlan(plan);
    if (!complet) return null;
    // Chaque service se décoche, et le total suit (maquette validée par Paul le 03/11/2026).
    const sans = retires[plan] ?? [];
    const st = { ...complet, domains: complet.domains.filter((d) => !sans.includes(d)) };
    const q = devis(st);
    const lignes = devis(complet).domains;
    const basculer = (d: string) =>
      setRetires((x) => ({ ...x, [plan]: sans.includes(d) ? sans.filter((y) => y !== d) : [...sans, d] }));
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
        <table className="w-full border-collapse text-[13.5px]">
          <thead>
            <tr className="text-[11px] uppercase tracking-[.05em] text-slate-400">
              <th className="pb-1.5 text-left font-medium">{c.service}</th>
              <th className="pb-1.5 text-right font-medium">{c.parMoisCourt}</th>
              <th className="pb-1.5 text-right font-medium">{c.uneFoisCourt}</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((dq) => {
              const off = sans.includes(dq.domain);
              const flou = dq.empty || dq.discuss;
              return (
                <tr key={dq.domain} onClick={() => basculer(dq.domain)} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50">
                  <td className="py-2 pr-2">
                    <label className="flex cursor-pointer items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={!off} onChange={() => basculer(dq.domain)} className="h-4 w-4 accent-[#1D71B8]" />
                      <span className={off ? 'text-slate-400 line-through' : 'text-slate-800'}>{domainName(dq.domain, lang)}</span>
                    </label>
                  </td>
                  <td className={`whitespace-nowrap py-2 text-right tabular-nums ${off ? 'text-slate-400 line-through' : 'font-semibold text-slate-900'}`}>
                    {flou ? c.aDefinir : dq.monthly > 0 ? m(dq.monthly) : '-'}
                  </td>
                  <td className={`whitespace-nowrap py-2 pl-2 text-right tabular-nums ${off ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                    {flou ? '' : dq.oneOff > 0 ? m(dq.oneOff) : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-2 space-y-1 border-t border-slate-200 pt-2.5 text-[13.5px]">
          <p className="flex justify-between gap-3"><span className="font-semibold text-slate-900">{c.honoraires}</span><span className="font-display text-base font-extrabold tabular-nums text-slate-900">{m(q.monthly)}{c.parMois}</span></p>
          {q.oneOff > 0 && <p className="flex justify-between gap-3 text-slate-600"><span>{c.miseEnPlace}</span><span className="tabular-nums">{m(q.oneOff)}{c.uneFois}</span></p>}
          {q.media > 0 && <p className="flex justify-between gap-3 text-slate-600"><span>{c.media}</span><span className="tabular-nums">{m(q.media)}{c.parMois}</span></p>}
        </div>
        <p className="mt-2 text-[12px] text-slate-400">{c.decocher}</p>
        <div className="mt-3 grid gap-2">
          <button type="button" disabled={!st.domains.length} onClick={() => ouvrirDevis(encodePlan(st), budget)} className="h-10 rounded-full bg-marque text-[14px] font-semibold text-white transition-colors hover:bg-marque-fonce disabled:opacity-40">{c.voirDevis}</button>
          <button type="button" onClick={() => versLibre()} className="h-10 rounded-xl bg-slate-100 text-[14px] font-semibold text-slate-900 transition-colors hover:bg-slate-200">{c.parlerPaul}</button>
        </div>
      </div>
    );
  };

  /** Les choix proposés, selon ce que la page raconte. */
  const menu = (): Choix[] => {
    // Mode Academy : les familles de la FAQ de la formation, puis la question libre.
    if (academy) return [...categories.map((k) => ({ id: `cat:${k.id}`, label: nb(k.titre) })), { id: 'paul', label: qc.poser }];
    const f = ficheRef.current;
    const d = domaine;
    const liste: Choix[] = [];
    if (!f || f.k === 'home' || f.k === 'services' || f.k === 'cases' || f.k === 'blogs') {
      liste.push({ id: 'but:leads', label: c.butLeads }, { id: 'but:sales', label: c.butVentes }, { id: 'but:seo', label: c.butVisible }, { id: 'but:ai-training', label: c.butFormer });
    } else if (f.k === 'case') {
      if (d) liste.push({ id: 'plan', label: c.pareil }, { id: 'inclus', label: c.ceQuonFait(domainName(d, lang)) });
      else liste.push({ id: 'plan', label: c.aide });
    } else if (f.k === 'blog') {
      if (d) liste.push({ id: 'inclus', label: c.ceQuonFait(domainName(d, lang)) }, { id: 'plan', label: c.votrePrix });
      else liste.push({ id: 'plan', label: c.aide });
    } else if (f.k === 'contact') {
      liste.push({ id: 'plan', label: c.aide });
    } else {
      if (d) liste.push({ id: 'inclus', label: c.ceQuonFait(domainName(d, lang)) });
      if (f.c) liste.push({ id: 'cas', label: c.chezUnClient });
      liste.push({ id: 'plan', label: d ? c.votrePrix : c.votrePlan });
    }
    if (!questionsPage().length) liste.push({ id: 'paul', label: c.poser });
    const faits = sRef.current.faits ?? [];
    return liste.filter((x) => !faits.includes(x.id));
  };

  /**
   * Deux ou trois questions qu'on pose souvent, selon la page (10/12/2026) : un clic les envoie
   * à l'assistant IA. Elles remplacent « Poser une question », qui ne faisait qu'ouvrir le champ.
   */
  const questionsPage = (): string[] => {
    if (academy) return [];
    if (surCalculateur) return c.questionsPage.calculateur;
    const f = ficheRef.current;
    if (!f || f.k === 'home' || f.k === 'services' || f.k === 'cases') return c.questionsPage.home;
    if (f.k === 'auto') return c.questionsPage.auto;
    if (f.k === 'service' || f.k === 'ia') return c.questionsPage.service;
    return [];
  };

  /** Les pages à proposer en plus : l'étude de cas du service, le service de l'article, le calculateur. */
  const recommandations = (): Choix[] => {
    // Sur les pages de l'Academy, ni calculateur ni étude de cas : on y vend la formation.
    if (academy) return [];
    const f = ficheRef.current;
    const d = domaineRef.current;
    const liens: Choix[] = [];
    if (f?.c) {
      const cible = suiteRef.current;
      liens.push({
        id: 'lien-page',
        label: cible?.k === 'case' ? c.lireCas : c.voirService(d ? domainName(d, lang) : (cible?.t ?? '')),
        href: f.c,
      });
    }
    if (!surCalculateur) liens.push({ id: 'lien-calc', label: c.calculateur, href: `${cheminCalculateur(lang)}${d ? `?service=${d}` : ''}` });
    return liens;
  };

  const agir = async (x: Choix) => {
    maj((y) => ({ ...y, items: [...y.items, { k: 'moi', texte: x.label }], faits: [...(y.faits ?? []), x.id] }));
    if (x.id === 'paul') { versLibre(); return; }
    if (x.id.startsWith('cat:')) { maj((y) => ({ ...y, etape: 'faq', cat: x.id.slice(4) })); return; }
    if (x.id === 'plan') {
      const d = domaineRef.current;
      if (!d) { demarrer({}); return; }
      // La grille d'abord, la question ensuite : la personne a une réponse avant de répondre.
      await direPrix(false);
      chiffrerService(d);
      return;
    }
    if (x.id.startsWith('but:')) {
      const but = x.id.slice(4);
      demarrer(but === 'seo' ? { goals: 'leads', focus: 'seo' } : but === 'ai-training' ? { goals: 'ai-training', focus: 'ai-training' } : { goals: but });
      return;
    }
    if (x.id === 'prix') { await direPrix(); return; }
    if (x.id === 'inclus') { await direInclus(); return; }
    if (x.id === 'cas') { await direCas(); return; }
  };

  /** Mode Academy : une question de la FAQ lue. La question et la réponse affichée partent au fil. */
  const lireFaq = async (q: QuestionFaq) => {
    trackQuestion('faq', { faq_id: q.id });
    maj((x) => ({ ...x, lues: [...(x.lues ?? []), q.id], items: [...x.items, { k: 'moi', texte: nb(q.q) }, { k: 'bot', texte: nb(q.a) }] }));
    const fil = await assurerFil();
    if (fil) void noterFaq(fil, q.q, q.a);
  };

  const lienTexte = 'font-semibold underline underline-offset-2';
  const choix = () => {
    const e = s.etape;
    if (e === 'faq' && academy) {
      const famille = categories.find((k) => k.id === s.cat);
      const reste = (famille?.questions ?? []).filter((q) => !(s.lues ?? []).includes(q.id));
      return (
        <div className="flex flex-col gap-2">
          {reste.map((q) => <button key={q.id} type="button" className={th.puce} onClick={() => void lireFaq(q)}>{nb(q.q)}</button>)}
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1 text-[13.5px]">
            <button type="button" onClick={() => maj((x) => ({ ...x, etape: 'menu' }))} className={`${lienTexte} ${th.lien}`}>{qc.retourCategories}</button>
            <button type="button" onClick={() => versLibre()} className={`${lienTexte} ${th.lienDiscret}`}>{qc.differente}</button>
          </div>
        </div>
      );
    }
    if (e === 'menu' || e === 'accueil' || e === 'fin' || e === 'faq') {
      const liste = e === 'fin' ? [] : menu();
      const liens = recommandations();
      return (
        <div className="flex flex-col gap-3">
          {liste.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {liste.map((x, i) => <button key={x.id} type="button" className={i === 0 && !academy ? th.puceForte : th.puce} onClick={() => void agir(x)}>{x.label}</button>)}
            </div>
          )}
          {e !== 'fin' && s.messages === 0 && questionsPage().length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[12.5px] font-semibold uppercase tracking-wide ${th.etiquette}`}>{c.questionsFrequentes}</span>
              {questionsPage().map((q) => (
                <button key={q} type="button" className={th.puce}
                  onClick={() => { pousser('site_assistant_suggestion', { assistant_question: q, assistant_page: window.location.pathname, suggestion_source: 'panneau' }); void envoyer(q); }}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {e === 'fin' && (
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-[13.5px]">
              <a href={cheminContact(lang)} className={`${lienTexte} ${th.lien}`}>{c.contacter}</a>
              <button type="button" onClick={recommencer} className={`${lienTexte} ${th.lienDiscret}`}>{c.recommencer}</button>
            </div>
          )}
          {liens.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[12.5px] font-semibold uppercase tracking-wide ${th.etiquette}`}>{c.voirAussi}</span>
              {liens.map((x) => <a key={x.id} href={x.href} className={th.puce} onClick={() => pousser('site_assistant_lien', { assistant_lien: x.href })}>{x.label}</a>)}
            </div>
          )}
        </div>
      );
    }
    if (e === 'service' && s.sq && QUESTION_INDEX[s.sq]) {
      const q = QUESTION_INDEX[s.sq];
      return (
        <div className="flex flex-wrap gap-2">
          {optionsService(q).map((x) => <button key={x.id} type="button" className={th.puce} onClick={() => void repondreService(q, x)}>{x.label}</button>)}
        </div>
      );
    }
    if (e === 'industry' || e === 'goals' || e === 'monthlyBudget') {
      const ids = e === 'monthlyBudget' ? ['budget-1500', 'budget-3500', 'budget-7500', 'budget-15000'] : (guidedQuestions.find((q) => q.id === e)?.options ?? []).map((o) => o.id);
      // Des tuiles, deux par ligne, plutôt que des puces (Paul, 03/11/2026 : « un tableau où la personne peut cliquer dessus »).
      return (
        <div className="grid grid-cols-2 gap-2">
          {ids.map((id) => (
            <button key={id} type="button" onClick={() => repondre(e, id)}
              className={`min-h-14 rounded-xl border px-3 py-2.5 text-left text-[14.5px] font-medium leading-snug transition duration-150 hover:-translate-y-px ${academy ? 'border-filet-nuit text-ivoire hover:border-or hover:bg-salle-3' : 'border-slate-200 bg-white text-slate-900 hover:border-marque hover:bg-marque-doux'}`}>
              {libelle(e, id, lang)}
            </button>
          ))}
        </div>
      );
    }
    if (e === 'libre' && devisCourant && s.messages === 0) {
      return (
        <div className="flex flex-wrap gap-2">
          {c.suggestions.map((x) => <button key={x} type="button" className={th.puce} onClick={() => envoyer(x)}>{x}</button>)}
          <a href={cheminContact(lang)} className={th.puce}>{c.contacter}</a>
        </div>
      );
    }
    return null;
  };

  const bas = surelever ? 'bottom-[8.5rem] lg:bottom-6' : 'bottom-4 sm:bottom-6';
  // Devant le calculateur, l'invitation en grand « Une question sur ce devis ? » se tait aussi :
  // elle couvrait le prix (capture 05 du 10/12/2026). Le visage reste.
  const grandVisible = grand && !!devisCourant && !devantZone;
  const close = s.etat?.fin === 'hors_sujet';
  const derniereIa = s.items.reduce((d, it, i) => (it.k === 'ia' ? i : d), -1);
  envoyerRef.current = envoyer;
  const libelleAction = (a: ActionChat): string =>
    a.id === 'simulateur' ? c.actionSimulateur
      : a.id === 'calculateur' ? c.actionCalculateur
      : a.id === 'devis_audit' ? c.actionDevisAudit
        : a.id === 'cas' ? c.actionCas(a.client ?? '')
          : a.id === 'audit_auto' ? c.actionAuditAuto
            : a.id === 'avis' ? c.actionAvis
              : c.actionContact;
  const aide = close
    ? c.finHors
    : s.etat?.relais || s.etat?.fin
      ? c.sousTitreRelais
      : s.etat?.ia_active && s.etat.messages_restants < 6
        ? c.restants(s.etat.messages_restants)
        : c.aideIa;

  /** Le visage de Paul. Sur les pages de l'Academy, dans une capsule de nuit qu'il partage avec le sélecteur de devise. */
  const visage = () => {
    const clic = () => ouvrir(devisCourant && !s.items.length ? 'devis' : 'normal', nonLu ? 'reponse' : 'pastille');
    if (!academy) {
      return (
        <button type="button" aria-label={c.ouvrir} onClick={clic}
          className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white p-0.5 shadow-[0_8px_24px_rgba(15,27,41,0.22)] ring-2 ring-white transition-transform hover:scale-105 max-sm:h-[52px] max-sm:w-[52px]">
          {photo(52)}
          {nonLu && <span className="absolute right-0 top-0 h-3.5 w-3.5 rounded-full bg-marque ring-2 ring-white" />}
        </button>
      );
    }
    return (
      // La barre d'outils de la page de vente (Paul, 01/10/2026) : les devises et le visage dans
      // une seule capsule debout. Sous lg, seule la devise choisie se montre tant qu'on ne l'a
      // pas touchée. ⚠️ Debout aussi sur téléphone : couchée, elle couvrait la colonne des durées
      // du programme. Sur une page outil, la devise se change dans la barre de la page : le
      // visage est seul dans la capsule.
      <div className="flex flex-col items-center gap-1 rounded-full border border-filet-nuit bg-salle-2 p-1 shadow-[0_10px_30px_-8px_rgba(4,8,18,.75)]">
        {capsule && devisePage && (
          <>
            <div role="group" aria-label={lang === 'fr' ? 'Devise' : 'Currency'} className="flex flex-col items-center gap-0.5">
              {DEVISES.map((d) => {
                const choisie = d === devisePage;
                return (
                  <button key={d} type="button" aria-pressed={choisie} aria-label={d} title={d}
                    onClick={() => {
                      if (choisie) return setDevises((v) => !v);
                      window.dispatchEvent(new CustomEvent('mdp-devise:choisir', { detail: d }));
                      setDevises(false);
                    }}
                    className={`h-11 w-11 flex-none cursor-pointer place-items-center rounded-full border-0 font-ac-mono text-[14px] font-bold transition duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-or lg:grid ${
                      choisie ? 'grid bg-or text-salle' : `bg-transparent text-corps-nuit hover:bg-salle-3 hover:text-ivoire ${devises ? 'grid' : 'hidden'}`
                    }`}>
                    {SYMBOLE[d]}
                  </button>
                );
              })}
            </div>
            <span aria-hidden="true" className="h-px w-6 flex-none bg-filet-nuit" />
          </>
        )}
        <button type="button" aria-label={nonLu ? c.paulARepondu : qc.pastilleAria} onClick={clic}
          className="relative h-14 w-14 flex-none cursor-pointer rounded-full border-2 border-or bg-salle-2 transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-or motion-reduce:transition-none motion-reduce:hover:translate-y-0">
          <img src={PHOTO} alt="" width={56} height={56} className="h-full w-full rounded-full object-cover" />
          {nonLu && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 h-4 w-4 rounded-full border-2 border-salle bg-or" />}
        </button>
      </div>
    );
  };

  return (
    // `--bandeau` : la place du bandeau cookies, que les positions ci-dessous ajoutent.
    // `data-theme="nuit"` : les jetons de la salle de nuit, sur les pages de l'Academy.
    <div className="contents" data-theme={academy ? 'nuit' : undefined}
      style={{ '--bandeau': `${bandeau}px`, ...(academy ? { fontFamily: 'var(--font-ac-grotesk)' } : {}) } as CSSProperties}>
      {/* Fermé : le visage de Paul, et selon la page une phrase discrète ou l'invitation en grand. */}
      {!ouvert && (
        // En colonne : la phrase ou l'invitation AU-DESSUS du visage, pour ne jamais couvrir le
        // bouton « Calculer mon budget » posé à sa gauche (les deux appels à l'action du site).
        // Sur la page de vente de l'Academy, le visage se pose au-dessus de « Commencer » sous lg.
        <div ref={flottantRef} aria-hidden={masque || undefined}
          className={`fixed right-4 z-[45] flex flex-col items-end gap-2 transition-opacity duration-200 motion-reduce:transition-none ${masque ? 'pointer-events-none opacity-0' : ''} ${
            surVente
              ? `transition-[bottom] duration-300 motion-reduce:transition-none lg:bottom-[calc(1.5rem+var(--bandeau,0px))] lg:right-6 ${
                  dansHero ? 'bottom-[calc(1rem+var(--bandeau,0px))]' : 'bottom-[calc(5.5rem+var(--bandeau,0px))]'
                }`
              : `sm:right-6 ${bas}`
          }`}
          style={!surVente && bandeau ? { bottom: Math.max(bandeau + 16, surelever ? 136 : 0) } : undefined}>
          {grandVisible ? (
            <div className="w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:bottom-[calc(1rem+var(--bandeau,0px))] max-sm:w-auto">
              <div className="flex items-start gap-3">
                {photo(48)}
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[17px] font-bold leading-snug text-slate-900">{c.devisTitre}</p>
                  <p className="mt-1 text-[14px] text-slate-600">{c.devisTexte}</p>
                </div>
                <button type="button" aria-label={c.fermer} onClick={() => setGrand(false)} className="-mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                </button>
              </div>
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => ouvrir('devis')} className="h-10 rounded-full bg-marque text-[14px] font-semibold text-white hover:bg-marque-fonce">{c.devisPoser}</button>
                <a href={cheminContact(lang)} className="grid h-10 place-items-center rounded-full bg-slate-100 text-[14px] font-semibold text-slate-900 hover:bg-slate-200">{c.contacter}</a>
              </div>
            </div>
          ) : carteQ && !nonLu && !devantZone ? (
            carteQ === 'ecrit' ? (
              <div className={`rounded-2xl rounded-br-md px-4 py-3 shadow-xl ${academy ? 'border border-filet-nuit bg-salle-2' : 'border border-slate-200 bg-white'}`}>
                <p className={`m-0 font-ac-mono text-[11px] uppercase tracking-[.06em] ${academy ? 'text-brume-nuit' : 'text-slate-400'}`}>{c.ouvertureQui}</p>
                <span aria-label={c.ecrit} className="mt-2 inline-flex gap-1">
                  {[0, 1, 2].map((i) => <span key={i} className={`h-1.5 w-1.5 animate-pulse rounded-full ${academy ? 'bg-brume-nuit' : 'bg-slate-400'}`} style={{ animationDelay: `${i * 150}ms` }} />)}
                </span>
              </div>
            ) : (
              <div
                role={carteQ.deplie ? undefined : 'button'}
                tabIndex={carteQ.deplie ? undefined : 0}
                onClick={carteQ.deplie ? undefined : () => setCarteQ({ ...carteQ, deplie: true })}
                onKeyDown={carteQ.deplie ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') setCarteQ({ ...carteQ, deplie: true }); }}
                className={`w-[min(360px,calc(100vw-2rem))] rounded-2xl rounded-br-md p-4 shadow-xl ${carteQ.deplie ? '' : 'cursor-pointer'} ${academy ? 'border border-filet-nuit bg-salle-2' : 'border border-slate-200 bg-white'}`}>
                <div className="flex items-start gap-2">
                  <p className={`m-0 flex-1 font-ac-mono text-[11px] uppercase tracking-[.06em] ${academy ? 'text-brume-nuit' : 'text-slate-400'}`}>{c.ouvertureQui}</p>
                  <button type="button" aria-label={c.fermer}
                    onClick={(e) => { e.stopPropagation(); setCarteQ(null); ouvertureRef.current = null; ecrire(CLE_INVITE, true); }}
                    className={`-mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${academy ? 'text-brume-nuit hover:bg-salle-3 hover:text-ivoire' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}>
                    <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </button>
                </div>
                <p className={`m-0 mt-1 text-[15.5px] font-semibold leading-snug ${carteQ.deplie ? '' : 'line-clamp-2'} ${academy ? 'text-ivoire' : 'text-slate-900'}`}>{nb(carteQ.question)}</p>
                {carteQ.deplie && (
                  <>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {carteQ.reponses.map((rep, k) => (
                        <button key={rep} type="button"
                          onClick={(e) => { e.stopPropagation(); repondreOuverture(surCalculateur && k === 1 ? null : rep, k); }}
                          className={`min-h-9 rounded-full border px-3 text-left text-[14px] font-medium transition-colors ${academy ? 'border-or text-or hover:bg-or hover:text-salle' : 'border-marque text-marque hover:bg-marque hover:text-white'}`}>
                          {rep}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={() => repondreOuverture(null, -1)}
                      className={`mt-2.5 w-full border-t pt-2.5 text-left text-[14px] ${academy ? 'border-filet-nuit text-brume-nuit hover:text-ivoire' : 'border-slate-100 text-slate-500 hover:text-slate-800'}`}>
                      {c.ouvertureEcrire}
                    </button>
                  </>
                )}
              </div>
            )
          ) : invitation && !nonLu && !devantZone && !saisie ? (
            // L'invitation (14/12/2026) : pas une fenêtre, rien ne prend le focus. Sur téléphone,
            // elle se pose plus haut que le visage pour laisser libre « Mon budget », à sa gauche.
            <div role="region" aria-label={c.invitationAria}
              className="w-[min(340px,calc(100vw-2rem))] rounded-2xl rounded-br-md border border-slate-200 bg-white p-4 shadow-xl motion-safe:animate-fade-in-up max-sm:mb-5">
              <div className="flex items-start gap-2">
                <p className="m-0 flex-1 text-[15.5px] font-semibold leading-snug text-slate-900">{nb(invitation.q)}</p>
                <button type="button" aria-label={c.fermer} onClick={fermerInvitation}
                  className="-mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {invitation.r.map((rep) => (
                  <button key={rep} type="button" onClick={() => repondreInvitation(rep)}
                    className="min-h-9 rounded-full border border-marque px-3 text-left text-[14px] font-medium text-marque transition-colors hover:bg-marque hover:text-white">
                    {rep}
                  </button>
                ))}
              </div>
            </div>
          ) : ((invite && !devantZone) || nonLu) ? (
            // La phrase reste claire sur les pages sombres de l'Academy : c'est la même bulle
            // partout, et elle se détache mieux de la salle de nuit.
            <div className="flex items-center gap-1 rounded-2xl rounded-br-md border border-slate-200 bg-white py-2 pl-3.5 pr-1.5 shadow-lg">
              <button type="button" onClick={() => ouvrir(devisCourant ? 'devis' : 'normal', nonLu ? 'reponse' : 'bulle')} className="max-w-[calc(100vw-7.5rem)] text-left text-[14px] font-semibold leading-snug text-slate-900 sm:max-w-[17rem]">{nonLu ? c.paulARepondu : reprise ? c.reprendre : inviteTexte()}</button>
              {!nonLu && (
                <button type="button" aria-label={c.fermer} onClick={() => { setInvite(false); setReprise(false); ecrire(CLE_INVITE, true); }} className="grid h-7 w-7 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                  <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                </button>
              )}
            </div>
          ) : null}
          {!grandVisible && visage()}
        </div>
      )}

      {/* Ouvert : une fenêtre en bas à droite sur ordinateur, un panneau qui monte sur téléphone. */}
      {ouvert && (
        <>
          <div className="fixed inset-0 z-[45] bg-slate-900/30 sm:hidden" onClick={() => setOuvert(false)} aria-hidden="true" />
          <section role="dialog" aria-label={c.nom}
            className={`fixed inset-x-0 bottom-[var(--bandeau,0px)] z-[46] flex h-[min(85dvh,calc(100dvh-var(--bandeau,0px)-5.5rem))] flex-col overflow-hidden rounded-t-3xl shadow-2xl sm:inset-x-auto sm:bottom-[calc(1.5rem+var(--bandeau,0px))] sm:right-6 sm:h-[min(600px,calc(100dvh-3rem-var(--bandeau,0px)))] sm:w-[380px] sm:rounded-3xl ${th.panneau}`}>
            <header className={`flex shrink-0 items-center gap-3 border-b px-4 py-3 ${th.filet}`}>
              {photo(38)}
              <div className="min-w-0 flex-1">
                <p className={`text-[15px] font-bold leading-tight ${th.titre}`}>{c.nom}</p>
                <p className={`flex items-center gap-1.5 text-[12.5px] ${th.discret}`}><span className="h-1.5 w-1.5 rounded-full bg-green-600" />{s.etat?.relais || (s.paulVus > 0 && !s.etat) ? c.sousTitreRelais : c.sousTitreIa}</p>
              </div>
              {/* La langue suit la page ; ce lien ouvre la même page dans l'autre langue. Le
                  code de la langue plutôt qu'un drapeau, comme l'en-tête du site (25/09/2026). */}
              <a href={`/${lang === 'fr' ? 'en' : 'fr'}${chemin.replace(/^\/(fr|en)/, '')}`} aria-label={c.changerLangue} title={c.changerLangue}
                className={`grid h-9 w-9 place-items-center rounded-full text-[12px] font-semibold tracking-wide ${th.rond}`}
                onClick={() => pousser('site_assistant_langue', { assistant_langue: lang === 'fr' ? 'en' : 'fr' })}>
                {lang === 'fr' ? 'EN' : 'FR'}
              </a>
              <button type="button" aria-label={c.fermer} onClick={() => setOuvert(false)} className={`grid h-9 w-9 place-items-center rounded-full ${th.rond}`}>
                <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </button>
            </header>

            <div ref={defileRef} className={`flex-1 overflow-y-auto overscroll-contain px-4 py-4 ${th.defile}`}>
              <div className="flex flex-col gap-2.5">
                {s.items.map((it, n) => {
                  const avant = s.items[n - 1];
                  if (it.k === 'evt') return <p key={n} className={`self-center rounded-full px-3 py-1 text-[12px] ${th.evt}`}>{it.texte}</p>;
                  if (it.k === 'plan') return <div key={n}>{carte(it.plan, it.budget)}</div>;
                  const nouveauLocuteur = !avant || avant.k !== it.k;
                  const nom = it.k === 'moi' ? c.vous : it.k === 'paul' ? c.paul : it.k === 'ia' ? c.assistantIa : c.assistant;
                  const texteAffiche = it.k === 'moi' ? it.texte : avecLiens(it.texte, (href) => pousser('site_assistant_lien', { assistant_lien: href, assistant_source: it.k }));
                  // Les boutons d'action : seulement sous la dernière réponse de l'IA, pour ne pas
                  // empiler des choix périmés dans la conversation.
                  const actions = it.k === 'ia' && n === derniereIa && !close ? it.actions ?? [] : [];
                  return (
                    <div key={n} className={`flex flex-col ${it.k === 'moi' ? 'items-end' : 'items-start'}`}>
                      {nouveauLocuteur && <p className={`mb-1 px-1 text-[11.5px] font-semibold ${th.discret}`}>{nom}</p>}
                      <p className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[14.5px] leading-snug ${
                        it.k === 'moi' ? th.moi : it.k === 'paul' ? th.paul : th.bot
                      }`}>{texteAffiche}</p>
                      {actions.length > 0 && (
                        // Côte à côte quand ils tiennent ; sinon le second passe à la ligne à sa largeur naturelle,
                        // jamais coupé ni en défilement de côté.
                        <div className="mt-2 flex max-w-full flex-wrap items-start gap-2">
                          {actions.map((a, i) => (
                            <a key={a.id + a.href} href={a.href} className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap max-sm:px-2.5 max-sm:text-[13px] ${i === 0 ? th.puceForte : th.puce}`}
                              onClick={(e) => {
                                pousser('site_assistant_action', { assistant_action: a.id, assistant_lien: a.href, assistant_page: window.location.pathname });
                                // Une ancre de la page où l'on est (les avis de la Formation IA) : le panneau se
                                // ferme pour laisser voir la section, surtout sur téléphone où il couvre l'écran,
                                // puis la page y va d'un coup. Le saut natif de l'ancre, animé par le
                                // `scroll-behavior: smooth` du site, s'arrêtait en route quand le panneau se
                                // refermait (vu le 10/12/2026 à 375 px), et la section est à plus de 13 000 px.
                                const [cheminLien, ancre] = a.href.split('#');
                                const ici = !!ancre && cheminLien === window.location.pathname.replace(/\/+$/, '');
                                // Le simulateur réglé de la Formation IA (14/12/2026) : sur sa page, l'adresse
                                // change et le simulateur relit son réglage (`hashchange`) puis vient à l'écran.
                                if (ici && ancre.startsWith('chiffrage')) {
                                  e.preventDefault();
                                  setOuvert(false);
                                  window.setTimeout(() => { window.location.hash = ancre; }, 80);
                                  return;
                                }
                                const cible = ici ? document.getElementById(ancre) : null;
                                if (!cible) return;
                                e.preventDefault();
                                setOuvert(false);
                                window.setTimeout(() => {
                                  cible.scrollIntoView({ behavior: 'instant', block: 'start' });
                                  history.replaceState(history.state, '', `#${ancre}`);
                                }, 80);
                              }}>
                              {libelleAction(a)}
                              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" className="shrink-0 max-sm:hidden"><path d="M3 8h9M8.5 4.5L12 8l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {envoi && <p className={`self-start rounded-2xl rounded-bl-md px-3.5 py-2.5 text-[13.5px] ${th.evt}`} role="status">{c.ecrit}</p>}
                {s.etat?.relais && <p className={`self-center text-center text-[12.5px] ${th.discret}`}>{c.relais}</p>}
                <div className="mt-1">{choix()}</div>
              </div>
            </div>

            <form className={`shrink-0 border-t px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 ${th.filet}`} onSubmit={(e) => { e.preventDefault(); void envoyer(texte); }}>
              {erreur && <p className={`mb-2 px-1 text-[13px] ${th.erreur}`} role="alert">{typeof erreur === 'string' ? erreur : c.erreur}</p>}
              <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={piege} onChange={(e) => setPiege(e.target.value)} name="website_url" />
              <div className="flex items-end gap-2">
                <textarea ref={champRef} rows={1} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={close ? c.finHors : c.placeholder} aria-label={c.placeholder} disabled={close}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void envoyer(texte); } }}
                  className={`max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border px-3.5 py-2.5 text-[15px] focus:outline-none focus:ring-1 ${th.champ}`} />
                <button type="submit" aria-label={c.envoyer} disabled={!texte.trim() || envoi || close || texte.length > MAX_CARACTERES}
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors disabled:opacity-40 ${th.envoyer}`}>
                  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2 8h11M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </div>
              {/* Qui répond, et combien de messages il reste avant que Paul prenne la suite. */}
              <p className={`mt-1.5 px-1 text-[12px] ${texte.length > MAX_CARACTERES ? th.erreur : th.aide}`}>
                {texte.length > MAX_CARACTERES ? c.trop(MAX_CARACTERES) : aide}
              </p>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
