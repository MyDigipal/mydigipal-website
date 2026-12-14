/**
 * Calculateur v6 : un bloc, une question à la fois (parcours B, retenu par Paul le 22/09/2026).
 *
 * - Téléphone : la question occupe le bloc, la barre du total reste collée en bas.
 *   Chaque question a un lien « C'est quoi ? » qui ouvre une fiche avec la vidéo.
 * - Ordinateur (lg) : même parcours à gauche, et à droite le « guide » (direction D1) :
 *   au repos il présente le service en cours et sa vidéo, au survol d'une option, d'un
 *   réseau, du budget ou des honoraires il explique l'élément survolé.
 * - Récapitulatif : chaque terme un peu technique porte une bulle de définition (survol sur
 *   ordinateur, toucher sur téléphone), comme les « i » de l'ancien calculateur.
 * - « Aidez-moi à choisir » : trois questions, puis une proposition qui tient le budget annoncé.
 *
 * Pilotage et maquettes : docs/calculator/refonte-2026-09/calculateur-en-etapes.html
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { avertissementConfirmation } from '@/lib/expediteur-confirmations';
import type { Currency, ServiceDomain } from '../calculator/types';
import { CURRENCY_CONFIGS, DURATION_CONFIG } from '../calculator/data';
import type { ContactType } from '../calculator/data/emailing-services';
import { guidedQuestions } from '../calculator/guided-data';
import { fixerOrigineMesure, track, trackBudget, trackChannel, trackDomain, trackService, trackStep, trackAbandon, trancheMontant } from '../calculator/tracking';
import {
  AI_CUSTOM_FIELDS, BUDGET_STEPS, CONTACT_VOLUMES, DEFAULT_BUDGET, DEFAULT_CONTACT_VOLUME, DOMAIN_ORDER, QUESTION_INDEX, DEFAUTS,
  affiche, channelsOf, decodePlan, devis, devisePlan, domainDesc, domainName, emptyState, guidedProposal, inOrder, money, optionsFor, perLabel,
  questionsFor, reponse, sequence, t, unitContactPrice, visibleQuestions,
  type Answers, type Champ, type Contact, type DomainQuote, type Lang, type Option, type Origine, type Question, type QuoteState
} from './engine';
import { avecServices, ecouterPanier, ecrirePanier, lirePanier, viderPanier } from '@/lib/devis/panier';
import { envoyerDevis } from '@/lib/devis/envoi';
import { info, restKey, termsFor, type Info } from './content';
import { VIDEOS } from './videos';
import { choisirPreuve, type Preuve } from './preuves';

// L'envoi passe par `lib/devis/envoi.ts`, le même pour tous les devis du site (20/10/2026) :
// la route `/api/site/devis` de l'application Academy (CRM, deux courriels, bulle Chat).
const AUTO_ADVANCE_MS = 280;

interface Props {
  lang: Lang;
  /** Page de test : affiche les emplacements vidéo encore vides. */
  showEmptyVideoSlots?: boolean;
  /** Page de test : n'envoie rien, montre le contenu de l'envoi dans la console. */
  dryRun?: boolean;
  /**
   * L'extrait du calculateur sur une page de service (20/10/2026) : le parcours commence par
   * les questions de ces services, propose ensuite d'en ajouter d'autres, et rejoint le même
   * devis que le calculateur (le panier de `lib/devis/panier.ts`).
   */
  focus?: ServiceDomain[];
  /** Des réponses posées d'avance par la page (Dynamic Ads : le réseau Meta). */
  preset?: Answers;
  /** D'où vient le devis : le mail de Paul, la bulle Chat et GA4 le reçoivent. */
  origine?: Origine;
  /** Les études de cas validées (page du calculateur) : la preuve à côté du prix. */
  preuves?: Preuve[];
}

const L = (lang: Lang, fr: string, en: string) => (lang === 'fr' ? fr : en);

// --- petites icônes (tracés simples) ------------------------------------------------------
const IconBack = () => (<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>);
const IconNext = () => (<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>);
const IconCheck = () => (<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>);
const IconPlay = ({ size = 20 }: { size?: number }) => (<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>);
const IconClose = () => (<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>);

// --- vidéo : fichier réel, emplacement vide (test) ou rien (production) ----------------
function VideoSlotView({ id, lang, showEmpty }: { id?: string; lang: Lang; showEmpty: boolean }) {
  const v = id ? VIDEOS[id] : undefined;
  if (!v) return null;
  const src = v.src[lang];
  if (src) return <video className="aspect-video w-full rounded-2xl bg-slate-900" src={src} poster={v.poster?.[lang] ?? undefined} controls preload="none" playsInline />;
  if (!showEmpty) return null;
  return (
    <div className="relative flex aspect-video w-full flex-col justify-end rounded-2xl bg-slate-900 p-4 text-slate-100">
      <span className="absolute left-1/2 top-[42%] grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/15"><IconPlay /></span>
      <span className="block font-display text-[15px] font-bold">{t(v.title, lang)}</span>
      <span className="block text-xs text-slate-300">{L(lang, 'Vidéo à venir', 'Video coming soon')}, {v.seconds[lang]} s</span>
    </div>
  );
}

function InfoView({ data, lang, showEmpty }: { data: Info | null; lang: Lang; showEmpty: boolean }) {
  if (!data) return null;
  return (
    <div className="flex flex-col gap-3">
      <VideoSlotView id={data.video} lang={lang} showEmpty={showEmpty} />
      {data.kick && <p className="mt-1 text-[12.5px] font-semibold text-slate-500">{data.kick}</p>}
      <h4 className="font-display text-[21px] font-extrabold leading-snug tracking-[-0.02em] text-slate-900">{data.title}</h4>
      {data.meta && <p className="text-sm font-semibold text-slate-900">{data.meta}</p>}
      {data.text && <p className="text-[14.5px] leading-relaxed text-slate-600">{data.text}</p>}
      {data.list && data.list.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">{data.list.map((li) => <li key={li}>{li}</li>)}</ul>}
      {data.note && <p className="text-[13px] text-slate-500">{data.note}</p>}
      {data.video === 'ai-training' && <AcademyAside lang={lang} />}
    </div>
  );
}

/**
 * L'AI Academy, à côté de la formation en entreprise (Paul, 27/09/2026 : mettre la vidéo en
 * avant dans le calculateur). Quelqu'un qui chiffre une formation d'équipe peut vouloir se
 * former seul : la vidéo de présentation, muette et au clic (ce panneau défile, rien ne part
 * seul), et le lien vers la page de vente. Aucun prix ici : il vit dans la page de vente.
 */
function AcademyAside({ lang }: { lang: Lang }) {
  return (
    <div className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-[12.5px] font-semibold text-slate-500">{L(lang, 'Vous préférez vous former seul ?', 'Would you rather learn on your own?')}</p>
      <p className="mt-1 font-display text-[17px] font-extrabold leading-snug tracking-[-0.02em] text-slate-900">
        {L(lang, 'La même formation, en ligne, à votre rythme : l’AI Academy.', 'The same training, online, at your own pace: the AI Academy.')}
      </p>
      <video
        className="mt-3 aspect-video w-full rounded-xl bg-slate-900"
        src={`/academy/videos/presentation-v4-${lang}.mp4`}
        poster={`/academy/videos/presentation-v4-${lang}.webp`}
        controls
        muted
        preload="none"
        playsInline
        onPlay={() => (window as unknown as { dataLayer?: Record<string, unknown>[] }).dataLayer?.push({ event: 'academy_video_play', video_id: 'presentation-calculateur' })}
      />
      <a href={`/${lang}/academy`} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-marque hover:underline">
        {L(lang, 'Découvrir l’AI Academy', 'Explore the AI Academy')}
        <IconNext />
      </a>
    </div>
  );
}

/**
 * Bulle de définition : un terme souligné en pointillés, et au survol (ou au toucher) un petit
 * carré avec la définition. Position fixe, pour ne pas être coupée par la zone qui défile.
 */
function Hint({ k, lang, currency, children, className = '', tone = 'light' }: { k?: string; lang: Lang; currency: Currency; children: React.ReactNode; className?: string; tone?: 'light' | 'dark' }) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number; above: boolean } | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!pos) return;
    const close = () => setPos(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close); };
  }, [pos]);
  const data = k ? info(k, lang, currency) : null;
  if (!data) return <span className={className}>{children}</span>;
  const open = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const width = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
    const above = r.top > 260;
    setPos({ top: above ? r.top - 8 : r.bottom + 8, left, width, above });
  };
  return (
    <>
      <button ref={ref} type="button" aria-describedby={pos ? id : undefined}
        className={`cursor-help border-b border-dashed text-left transition-colors ${tone === 'dark' ? 'border-white/60 hover:border-white' : 'border-slate-400 hover:border-marque hover:text-marque-fonce'} ${className}`}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') open(); }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPos(null); }}
        onBlur={() => setPos(null)}
        onClick={(e) => { e.stopPropagation(); if (pos) setPos(null); else open(); }}>
        {children}
      </button>
      {pos && (
        <span role="tooltip" id={id} style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, transform: pos.above ? 'translateY(-100%)' : undefined }}
          className="pointer-events-none z-[70] rounded-xl border border-slate-200 bg-white p-3.5 text-left text-slate-700 shadow-xl">
          <span className="block font-display text-sm font-bold text-slate-900">{data.title}</span>
          {data.meta && <span className="mt-0.5 block text-xs font-semibold text-slate-900">{data.meta}</span>}
          {data.text && <span className="mt-1 block text-[13px] font-normal leading-snug">{data.text}</span>}
          {data.list && data.list.length > 0 && (
            <span className="mt-1.5 block space-y-0.5 text-[12.5px] font-normal leading-snug text-slate-600">
              {data.list.slice(0, 5).map((li) => <span key={li} className="block pl-3 -indent-3">{'• '}{li}</span>)}
            </span>
          )}
        </span>
      )}
    </>
  );
}

/** Un montant qui monte jusqu'à sa valeur (easeOutCubic, comme les compteurs du site). Le texte
 * est écrit directement dans le DOM pendant l'animation, sans re-rendu React à chaque image. */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = prev.current;
    prev.current = value;
    if (from === value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = format(value); return; }
    const duration = from === 0 ? 1300 : 450;
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      el.textContent = format(from + (value - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, format]);
  return <span ref={ref}>{format(0)}</span>;
}

/** L'offre « devis + audit flash » (10/12/2026) : d'où l'email a été laissé. */
type SourceOffre = 'bloc' | 'popup';
/** Le pop-up s'ouvre une fois par visite (sessionStorage), et plus jamais une fois l'email donné (localStorage). */
const CLE_POPUP = 'mdp_offre_popup';
const CLE_EMAIL = 'mdp_offre_email';
/** Le temps sur la page du prix, sans geste, avant le pop-up. */
const DELAI_POPUP_MS = 15_000;
const lireCle = (local: boolean, k: string) => { try { return (local ? localStorage : sessionStorage).getItem(k); } catch { return null; } };
const ecrireCle = (local: boolean, k: string) => { try { (local ? localStorage : sessionStorage).setItem(k, '1'); } catch { /* navigation privée */ } };

/**
 * Le pop-up de l'offre : panneau en bas à droite sur ordinateur (le montant, à gauche, reste
 * visible), feuille du bas sur téléphone. Dialogue non modal : la page reste utilisable. Il prend
 * le focus à l'ouverture (sans faire défiler), se ferme d'un clic ou avec Échap, et rend le focus.
 */
function PanneauOffre({ lang, titreId, onClose, children }: { lang: Lang; titreId: string; onClose: (methode: 'bouton' | 'echap') => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const fermer = useRef(onClose);
  fermer.current = onClose;
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const surTouche = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer.current('echap'); };
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('keydown', surTouche);
      if (avant && document.contains(avant)) avant.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div ref={ref} role="dialog" aria-modal="false" aria-labelledby={titreId} tabIndex={-1} data-offre-popup
      className="fixed inset-x-0 bottom-[var(--bandeau,0px)] z-[47] max-h-[80dvh] overflow-y-auto rounded-t-3xl border border-slate-200 bg-white px-5 pb-6 pt-4 shadow-2xl outline-none motion-safe:animate-fade-in-up sm:inset-x-auto sm:bottom-[calc(1.5rem+var(--bandeau,0px))] sm:right-6 sm:w-[380px] sm:rounded-3xl sm:p-6">
      <button type="button" onClick={() => onClose('bouton')} aria-label={L(lang, 'Fermer', 'Close')}
        className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"><IconClose /></button>
      {children}
    </div>,
    document.body
  );
}

type Guided = { step: number; industry?: string; goals?: string; monthlyBudget?: string };
const GUIDED_TITLES: Record<string, { fr: string; en: string; subFr: string; subEn: string }> = {
  industry: { fr: 'Votre secteur ?', en: 'Your industry?', subFr: 'Le plus proche suffit, on adapte la proposition.', subEn: 'The closest one is fine, we tailor the proposal.' },
  goals: { fr: 'Votre objectif principal ?', en: 'Your main goal?', subFr: 'Un seul, on concentre la proposition dessus.', subEn: 'Just one, we focus the proposal on it.' },
  monthlyBudget: { fr: 'Votre budget mensuel, média compris ?', en: 'Your monthly budget, media included?', subFr: 'À la louche. Tout reste modifiable ensuite.', subEn: 'Roughly. Everything can be adjusted afterwards.' }
};

export default function CalculatorV6({ lang, showEmptyVideoSlots = false, dryRun = false, focus, preset, origine, preuves }: Props) {
  const tracking = !dryRun;
  const extrait = !!focus?.length;
  const moi = useId();
  // Un devis composé par le conseiller IA (05/11/2026) arrive par l'événement du plan avec sa
  // propre origine : le mail de Paul et GA4 savent qu'il vient de la conversation.
  const [origineForcee, setOrigineForcee] = useState<Origine | null>(null);
  const origineDevis: Origine = origineForcee ?? origine ?? { id: 'calculator', libelle: lang === 'fr' ? 'le calculateur' : 'the calculator' };
  // Sur une page de service, le devis s'ouvre sur ce service ; au navigateur, il reprend le
  // panier du visiteur (le même devis d'une page à l'autre).
  const [st, setSt] = useState<QuoteState>(() => (extrait ? { ...emptyState(), domains: inOrder(focus!), answers: { ...(preset ?? {}) } } : emptyState()));
  // Le devis n'entre dans le panier qu'au premier geste du visiteur : lire une page ne doit pas
  // y ajouter son service.
  const touche = useRef(false);
  const pret = useRef(false);
  const [i, setI] = useState(0);
  const [draft, setDraft] = useState<ServiceDomain[]>([]);
  const [currency, setCurrency] = useState<Currency>(lang === 'en' ? 'USD' : 'EUR');
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const [sheetKey, setSheetKey] = useState<string | null>(null);
  const [guided, setGuided] = useState<Guided | null>(null);
  const [proposalBudget, setProposalBudget] = useState<number | null>(null);
  const [audit, setAudit] = useState({ website: '', clients: '', works: '', priority: '' });
  const pendingKey = useRef<number | null>(null);
  const inGuide = useRef(false);
  const [contact, setContact] = useState<Contact>({ name: '', email: '', company: '', message: '' });
  const [honeypot, setHoneypot] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [formError, setFormError] = useState('');
  const [essai, setEssai] = useState(false);
  // L'offre à un seul champ (10/12/2026) : l'email suffit, entreprise et site en seconde ligne.
  const [details, setDetails] = useState(false);
  const [sourceEnvoi, setSourceEnvoi] = useState<SourceOffre>('bloc');
  const [popup, setPopup] = useState(false);
  // Le secteur répondu dans « Aidez-moi à choisir », pour choisir la preuve à côté du prix.
  const [industrie, setIndustrie] = useState<string | null>(null);
  const offreRef = useRef<HTMLDivElement>(null);
  const offreVue = useRef(false);
  const mountedAt = useRef(Date.now());
  const rootRef = useRef<HTMLDivElement>(null);
  const advanceTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);

  const seq = useMemo(() => sequence(st, focus), [st, focus]);
  const cur = guided ? `g-${guided.step}` : seq[Math.min(i, seq.length - 1)];
  // Tous les montants du devis sont dans la devise choisie (prix fixés de la formation et de la
  // créa, grilles en euros converties) : on les affiche avec `fmt`, sans conversion.
  const quote = useMemo(() => devis(st, currency), [st, currency]);
  const onRecap = !guided && seq[Math.min(i, seq.length - 1)] === 'recap';
  useEffect(() => {
    const w = window as unknown as { __mdpDevis?: string | null };
    const e = (v: number) => money(v, 'EUR', 'fr');
    const qe = devis(st, 'EUR');
    const resume = onRecap && qe.domains.length
      ? `${qe.domains.map((d) => domainName(d.domain, 'fr')).join(', ')} : ${e(qe.monthly)}/mois${qe.oneOff ? ` + ${e(qe.oneOff)} de mise en place` : ''}${qe.media ? ` + ${e(qe.media)} de média par mois` : ''}, ${st.duration} mois`
      : null;
    if (w.__mdpDevis === resume) return;
    w.__mdpDevis = resume;
    window.dispatchEvent(new CustomEvent('mdp-assistant:devis', { detail: { resume } }));
  }, [onRecap, quote, st.duration]);
  /** Un montant du devis, déjà dans la devise. */
  const fmt = useCallback((v: number) => affiche(v, currency, lang), [currency, lang]);
  /** Un prix des grilles en euros (options, budget média), converti. */
  const fmtG = useCallback((eur: number) => money(eur, currency, lang), [currency, lang]);
  // Composant stable (mémorisé) : sans ça, chaque rendu du bloc refermerait la bulle ouverte.
  const H = useMemo(() => function HintBound({ k, children, className, tone }: { k?: string; children: React.ReactNode; className?: string; tone?: 'light' | 'dark' }) {
    return <Hint k={k} lang={lang} currency={currency} className={className} tone={tone}>{children}</Hint>;
  }, [lang, currency]);

  // --- suivi du funnel (mêmes events qu'avant : la version 75 du conteneur GTM reste valable)
  useEffect(() => {
    fixerOrigineMesure(origineDevis.id);
    if (tracking) trackStep('landed', { calculator_version: 'v6' });
  }, [tracking]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!tracking || guided) return;
    if (cur === 'recap') {
      // Le montant affiché en grand : les honoraires par mois, ou le ponctuel d'un devis sans mensuel.
      const affiche = quote.beforeDiscount <= 0 && quote.oneOff > 0 ? quote.oneOff : quote.monthly;
      trackStep('lead_form', { calculator_cta_source: proposalBudget ? 'v6_guided' : 'v6_recap', calculator_total: quote.totalFees, currency, calculator_amount_band: trancheMontant(affiche), calculator_amount_shown: Math.round(affiche) });
    }
    else if (cur !== 'pick') trackStep('configure');
  }, [cur, tracking]); // eslint-disable-line react-hooks/exhaustive-deps
  const snapshot = useRef({ domains: 0, total: 0 });
  snapshot.current = { domains: st.domains.length, total: quote.totalFees };
  useEffect(() => {
    if (!tracking) return;
    const onHide = () => { if (snapshot.current.domains) trackAbandon({ calculator_services_count: snapshot.current.domains, calculator_total: snapshot.current.total }); };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [tracking]);

  // --- l'écran ne saute pas : au changement de question, on ne remonte que si le haut du bloc est sorti de l'écran
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + top - 88, behavior: 'instant' as ScrollBehavior });
  }, [cur]);

  useEffect(() => () => { if (advanceTimer.current) window.clearTimeout(advanceTimer.current); }, []);

  const go = useCallback((next: number) => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    setHoverKey(null);
    setI(next);
  }, []);

  // L'état le plus récent, lu par l'avance automatique (qui part 280 ms après le clic).
  const stRef = useRef(st);
  stRef.current = st;
  const scheduleNext = useCallback((fromStep: string) => {
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => {
      const sq = sequence(stRef.current, focus);
      const k = sq.indexOf(fromStep);
      setI(k >= 0 ? Math.min(k + 1, sq.length - 1) : sq.length - 1);
      setHoverKey(null);
    }, AUTO_ADVANCE_MS);
  }, [focus]);

  // --- actions ----------------------------------------------------------------------------
  const togglePick = (d: ServiceDomain) => {
    setDraft((prev) => {
      const on = prev.includes(d);
      const next = on ? prev.filter((x) => x !== d) : [...prev, d];
      if (tracking) trackDomain(d, !on, next.length);
      return next;
    });
  };
  const startFromPick = () => {
    touche.current = true;
    const domains = inOrder(draft);
    setSt((s) => ({ ...s, domains, discuss: Object.fromEntries(Object.entries(s.discuss).filter(([d]) => domains.includes(d as ServiceDomain))) }));
    setProposalBudget(null);
    go(1);
  };
  const setAnswer = (q: Question, value: string | number | null) => {
    touche.current = true;
    setSt((s) => ({ ...s, answers: { ...s.answers, [q.id]: value }, discuss: { ...s.discuss, [q.domain]: false } }));
    if (tracking && q.kind === 'level' && q.service) {
      const opt = optionsFor(q, st.answers).find((o) => o.value === value);
      trackService({ domainId: q.domain, serviceId: q.service, levelName: opt ? opt.label.fr : 'none', levelIndex: typeof value === 'number' ? value : -1, price: opt?.price ?? 0, selected: value !== null });
    }
    // Pas d'avance automatique (retours d'Alexandre et de Jordan, 22/09) : on laisse comparer
    // les prix, et le même bouton fait avancer à toutes les questions.
  };
  const setRaw = (id: string, value: number | string | Record<string, string>) => {
    touche.current = true;
    setSt((s) => ({ ...s, answers: { ...s.answers, [id]: value } }));
  };
  const toggleMulti = (q: Question, value: string) => {
    touche.current = true;
    setSt((s) => {
      const arr = Array.isArray(s.answers[q.id]) ? [...(s.answers[q.id] as string[])] : [];
      const k = arr.indexOf(value);
      if (k >= 0) arr.splice(k, 1); else arr.push(value);
      if (tracking && q.kind === 'channels') trackChannel(value, k < 0, arr.length);
      return { ...s, answers: { ...s.answers, [q.id]: arr }, discuss: { ...s.discuss, [q.domain]: false } };
    });
  };
  const skipDomain = (d: ServiceDomain) => {
    touche.current = true;
    const next: QuoteState = { ...st, discuss: { ...st.discuss, [d]: true } };
    setSt(next);
    // L'écran qui suivait les questions de ce service dans le parcours d'avant.
    const sq = sequence(next, focus);
    const avant = seq.slice(i + 1).find((x) => sq.includes(x) && !(QUESTION_INDEX[x]?.domain === d));
    go(avant ? sq.indexOf(avant) : sq.indexOf('recap'));
  };
  const editDomain = (d: ServiceDomain) => {
    touche.current = true;
    const next: QuoteState = { ...st, discuss: { ...st.discuss, [d]: false } };
    setSt(next);
    go(sequence(next, focus).indexOf(questionsFor(d)[0].id));
  };
  /** « Ajouter un service » : le choix des services du calculateur, ou l'écran d'ajout d'un extrait. */
  const ajouterService = () => {
    if (extrait) { go(sequence(st, focus).indexOf('ajout')); return; }
    setDraft(st.domains);
    go(0);
  };
  /** Sur l'écran d'ajout d'un extrait : ajoute ou retire un service du devis, sans quitter la page. */
  const basculerService = (d: ServiceDomain) => {
    touche.current = true;
    setSt((s) => {
      const on = s.domains.includes(d);
      if (tracking) trackDomain(d, !on, s.domains.length + (on ? -1 : 1));
      return on ? { ...s, domains: s.domains.filter((x) => x !== d) } : avecServices(s, [d]);
    });
  };
  const setDuration = (m: number, advance: boolean) => {
    touche.current = true;
    if (tracking && m !== st.duration) track('calculator_duration_select', { calculator_duration: m, calculator_discount_pct: DURATION_CONFIG.options.find((o) => o.months === m)?.discount ?? 0, calculator_screen: cur === 'recap' ? 'recap' : 'question' });
    setSt((s) => ({ ...s, duration: m }));
    if (advance) scheduleNext('duration');
  };
  /** La création de visuels, proposée en case décochée sur le devis (10/12/2026). */
  const basculerVisuels = (niveau: number, prix: number) => {
    touche.current = true;
    const ajout = typeof st.answers['social-creatives'] !== 'number';
    setSt((s) => ({ ...s, answers: { ...s.answers, 'social-creatives': ajout ? niveau : null } }));
    if (tracking) track('calculator_visuals_toggle', { calculator_action: ajout ? 'select' : 'deselect', calculator_level_index: niveau, calculator_service_price: prix });
  };
  const startGuided = () => {
    setGuided({ step: 0 });
    if (tracking) { track('calculator_mode_selected', { calculator_mode: 'guided' }); trackStep('guided'); }
  };
  // « Aidez-moi à choisir » ouvre l'assistant du site (Paul, 22/09/2026 : un seul assistant, pas
  // deux). S'il n'est pas encore chargé, le parcours guidé du calculateur prend le relais.
  const openGuide = () => {
    if (!(window as unknown as { __mdpAssistant?: boolean }).__mdpAssistant) { startGuided(); return; }
    window.dispatchEvent(new CustomEvent('mdp-assistant:open', { detail: { mode: 'guide' } }));
    if (tracking) track('calculator_mode_selected', { calculator_mode: 'assistant' });
  };
  // Un plan venu de l'assistant : sur cette page par un événement, depuis une autre page par
  // l'ancre `#plan=...&b=...`. Il s'affiche directement en devis, tout reste modifiable.
  const appliquerPlan = useCallback((code: string, budget?: number) => {
    const plan = decodePlan(code);
    if (!plan) return;
    touche.current = true;
    const devisePlanifiee = devisePlan(code);
    if (devisePlanifiee) setCurrency(devisePlanifiee);
    const st2 = extrait ? avecServices(plan, focus!) : plan;
    setSt(st2);
    setDraft(st2.domains);
    setProposalBudget(budget && Number.isFinite(budget) ? budget : null);
    setGuided(null);
    go(sequence(st2, focus).indexOf('recap'));
  }, [go, extrait, focus]);
  useEffect(() => {
    // 1. Un plan dans l'adresse (assistant du site, « Revoir mon devis » d'un mail) : il prime.
    const m = /[#&]plan=([A-Za-z0-9_-]+)(?:&b=(\d+))?/.exec(window.location.hash);
    // 2. Sinon le panier du visiteur : le devis qu'il compose d'une page à l'autre.
    const panier = m ? null : lirePanier();
    // `?service=seo` : les boutons « Calculer mon budget » des pages services cochent le service.
    // Plusieurs services séparés par des virgules (`?service=seo,google-ads`) depuis la page
    // d'accueil, dont la porte du calculateur laisse cocher plusieurs puces (24/09/2026).
    const services = extrait ? [] : (new URLSearchParams(window.location.search).get('service') || '')
      .split(',')
      .filter((s): s is ServiceDomain => (DOMAIN_ORDER as string[]).includes(s));
    if (m) {
      appliquerPlan(m[1], m[2] ? Number(m[2]) : undefined);
      history.replaceState(null, '', window.location.pathname + window.location.search);
    } else if (panier) {
      setCurrency(panier.devise);
      if (extrait) {
        // L'extrait garde le service de sa page en tête, et rejoint le reste du devis.
        setSt(avecServices(panier.st, focus!, preset));
      } else if (panier.st.domains.length) {
        setSt(panier.st);
        setDraft(panier.st.domains);
        // `#ajouter` (le lien « Ajouter un service » des simulateurs), ou un service demandé qui
        // n'est pas encore dans le devis : le choix des services, devis gardé. Sinon, le devis.
        const nouveau = services.some((d) => !panier.st.domains.includes(d));
        if (/^#ajouter/.test(window.location.hash) || nouveau) {
          go(0);
          if (/^#ajouter/.test(window.location.hash)) history.replaceState(null, '', window.location.pathname + window.location.search);
        } else go(sequence(panier.st).indexOf('recap'));
      }
    }
    if (services.length) setDraft((d) => inOrder([...new Set([...(panier?.st.domains ?? d), ...services])]));
    pret.current = true;
    const surPlan = (e: Event) => {
      const d = (e as CustomEvent<{ plan?: string; budget?: number; origine?: Origine; audit?: Partial<typeof audit> }>).detail;
      // Le conseiller IA passe aussi son origine et ce qu'il a appris (préremplit l'audit).
      if (d?.origine) {
        setOrigineForcee(d.origine);
        fixerOrigineMesure(d.origine.id);
      }
      if (d?.audit) setAudit((a) => ({ ...a, ...Object.fromEntries(Object.entries(d.audit!).filter(([, v]) => typeof v === 'string' && v.trim())) }));
      if (d?.plan) appliquerPlan(d.plan, d.budget);
    };
    window.addEventListener('mdp-assistant:plan', surPlan);
    // Un autre îlot de la page a changé le devis (un simulateur, un autre extrait).
    const arret = ecouterPanier(moi, (p) => {
      if (!p) { setSt(extrait ? { ...emptyState(), domains: inOrder(focus!), answers: { ...(preset ?? {}) } } : emptyState()); return; }
      setCurrency(p.devise);
      setSt(extrait ? avecServices(p.st, focus!, preset) : p.st);
    });
    return () => { window.removeEventListener('mdp-assistant:plan', surPlan); arret(); };
  }, [appliquerPlan]); // eslint-disable-line react-hooks/exhaustive-deps

  // Le devis rejoint le panier dès le premier geste du visiteur, et à chaque changement ensuite.
  useEffect(() => {
    if (!pret.current || !touche.current) return;
    ecrirePanier(st, currency, moi);
  }, [st, currency, moi]);
  const answerGuided = (field: 'industry' | 'goals' | 'monthlyBudget', value: string) => {
    const g = { ...(guided as Guided), [field]: value };
    setGuided(g);
    if (advanceTimer.current) window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => {
      if (g.step < 2) { setGuided({ ...g, step: g.step + 1 }); return; }
      const p = guidedProposal(g.industry!, g.goals!, g.monthlyBudget!);
      setIndustrie(g.industry ?? null);
      setSt(p.state);
      setDraft(p.state.domains);
      setProposalBudget(p.budget);
      setGuided(null);
      touche.current = true;
      setI(sequence(p.state, focus).indexOf('recap'));
    }, AUTO_ADVANCE_MS);
  };
  const restart = () => {
    viderPanier(moi);
    touche.current = false;
    setSt(extrait ? { ...emptyState(), domains: inOrder(focus!), answers: { ...(preset ?? {}) } } : emptyState());
    setDraft([]); setProposalBudget(null); setGuided(null); setStatus('idle'); go(0);
  };

  // L'offre « devis + audit flash » (10/12/2026) : un seul champ obligatoire, l'email. Entreprise
  // et site sont facultatifs ; le piège et le délai de 3 s restent.
  const submit = async (source: SourceOffre) => {
    setFormError('');
    setSourceEnvoi(source);
    if (honeypot.trim()) return;
    if ((Date.now() - mountedAt.current) / 1000 < 3) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email.trim())) {
      setFormError(L(lang, 'Indiquez une adresse email valide.', 'Please enter a valid email address.'));
      return;
    }
    setStatus('sending');
    try {
      const r = await envoyerDevis({
        st, devise: currency, lang, origine: origineDevis, formulaire: extrait ? 'service_quote' : 'calculator',
        contact: { name: contact.name, email: contact.email, company: contact.company },
        audit, budgetGuide: proposalBudget, essai: dryRun, offre: source
      });
      setEssai(!!r.essai);
      if (!r.essai) ecrireCle(true, CLE_EMAIL);
      setStatus('sent');
    } catch {
      // Plus de faux succès : avant, un échec affichait « demande enregistrée » et le lead était perdu.
      setStatus('error');
    }
  };

  // --- l'offre « devis + audit flash » et son pop-up (10/12/2026) -----------------------------
  // Le pop-up s'ouvre une fois par visite, sur la page du prix : après 15 s sans geste quand le
  // bloc de l'offre n'est pas à l'écran, ou quand la souris quitte la fenêtre par le haut
  // (ordinateur seulement). Jamais si l'email a déjà été donné ou se tape, jamais par-dessus
  // l'assistant ouvert, jamais sur l'extrait d'une page de service. Le retour arrière sur
  // téléphone n'est pas intercepté : détourner le bouton retour est plus gênant qu'utile.
  // Le pop-up et le bloc portent le même formulaire : jamais les deux à l'écran (10/12/2026, vu
  // sur téléphone). Il ne s'ouvre pas quand le bloc est visible, quel que soit le déclencheur, et
  // il se ferme seul quand le visiteur fait défiler jusqu'au bloc (`bloc_visible`).
  const emailRef = useRef('');
  emailRef.current = contact.email;
  const popupPossible = onRecap && !extrait && status !== 'sent' && status !== 'sending';
  /** Le bloc de l'offre est à l'écran : la même mesure pour ne pas ouvrir le pop-up et pour le fermer. */
  const blocOffreVisible = useCallback((): boolean => {
    const r = offreRef.current?.getBoundingClientRect();
    return !!r && r.height > 0 && r.top < window.innerHeight * 0.85 && r.bottom > window.innerHeight * 0.15;
  }, []);
  const ouvrirPopup = useCallback((declencheur: 'delai' | 'sortie') => {
    if (lireCle(false, CLE_POPUP) || lireCle(true, CLE_EMAIL)) return;
    if (document.documentElement.dataset.assistantOuvert === 'on') return;
    if (blocOffreVisible()) return;
    if (emailRef.current.trim()) return;
    const actif = document.activeElement;
    if (actif && offreRef.current?.contains(actif)) return;
    ecrireCle(false, CLE_POPUP);
    setPopup(true);
    if (tracking) track('calculator_offer_popup_open', { popup_trigger: declencheur });
  }, [tracking, blocOffreVisible]);
  useEffect(() => {
    if (!popupPossible) return;
    const arrivee = Date.now();
    let minuteur = 0;
    const armer = () => {
      window.clearTimeout(minuteur);
      minuteur = window.setTimeout(() => {
        // Le bloc de l'offre est à l'écran : le visiteur la voit déjà, on attend encore.
        if (blocOffreVisible()) { armer(); return; }
        ouvrirPopup('delai');
      }, DELAI_POPUP_MS);
    };
    armer();
    const racine = rootRef.current;
    racine?.addEventListener('pointerdown', armer);
    racine?.addEventListener('keydown', armer);
    const sortie = (e: MouseEvent) => {
      if (e.relatedTarget || e.clientY > 0) return;
      if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      if (Date.now() - arrivee < 3000) return;
      ouvrirPopup('sortie');
    };
    document.addEventListener('mouseout', sortie);
    return () => {
      window.clearTimeout(minuteur);
      racine?.removeEventListener('pointerdown', armer);
      racine?.removeEventListener('keydown', armer);
      document.removeEventListener('mouseout', sortie);
    };
  }, [popupPossible, ouvrirPopup, blocOffreVisible]);
  // `bloc_visible` n'est pas un refus : le visiteur a trouvé le même formulaire dans la page.
  const fermerPopup = useCallback((methode: 'bouton' | 'echap' | 'assistant' | 'bloc_visible') => {
    setPopup(false);
    if (tracking) track('calculator_offer_popup_close', { popup_close_method: methode });
  }, [tracking]);
  // Le bloc arrive à l'écran pendant que le pop-up est ouvert : le pop-up se retire. Pas pendant
  // que le visiteur écrit dedans (le clavier du téléphone fait bouger la page) ; le champ est
  // partagé, rien de ce qu'il a tapé ne se perd.
  useEffect(() => {
    if (!popup) return;
    let image = 0;
    const verifier = () => {
      cancelAnimationFrame(image);
      image = requestAnimationFrame(() => {
        const actif = document.activeElement;
        if (actif instanceof HTMLInputElement || actif instanceof HTMLTextAreaElement) {
          if (!offreRef.current?.contains(actif)) return;
        }
        if (blocOffreVisible()) fermerPopup('bloc_visible');
      });
    };
    window.addEventListener('scroll', verifier, { passive: true });
    window.addEventListener('resize', verifier);
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener('scroll', verifier);
      window.removeEventListener('resize', verifier);
    };
  }, [popup, fermerPopup, blocOffreVisible]);
  useEffect(() => {
    if (!popup) return;
    const surAssistant = () => fermerPopup('assistant');
    window.addEventListener('mdp-assistant:open', surAssistant);
    return () => window.removeEventListener('mdp-assistant:open', surAssistant);
  }, [popup, fermerPopup]);
  // « Modifier mes réponses » quitte la page du prix : le pop-up part avec elle.
  useEffect(() => { if (!onRecap) setPopup(false); }, [onRecap]);
  // L'offre vue : la moitié du bloc à l'écran, une fois.
  useEffect(() => {
    if (!tracking || !onRecap || offreVue.current) return;
    const el = offreRef.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const obs = new IntersectionObserver((entrees) => {
      if (!entrees.some((x) => x.isIntersecting)) return;
      offreVue.current = true;
      track('calculator_offer_view', { offer_source: 'bloc' });
      obs.disconnect();
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [onRecap, tracking]);

  // --- survol : le guide explique ce qui est sous la souris (ordinateur) ---------------------
  // Retour de Paul (22/09) : en allant vers la vidéo, la souris traversait d'autres options et le
  // guide changeait avant d'être atteint. Il attend donc un court arrêt sur un élément avant de
  // changer, garde son contenu 900 ms après la sortie, et se fige tant que la souris est dedans.
  // 300 ms paraissaient lents à Jordan (22/09) : 120 ms suffisent à ignorer une option traversée.
  const clearGuideTimers = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (pendingKey.current) window.clearTimeout(pendingKey.current);
  };
  const onOver = (e: React.MouseEvent | React.FocusEvent) => {
    if (inGuide.current) return;
    const el = (e.target as HTMLElement).closest('[data-info]');
    if (!el) return;
    const key = el.getAttribute('data-info');
    clearGuideTimers();
    if (key === hoverKey) return;
    pendingKey.current = window.setTimeout(() => { if (!inGuide.current) setHoverKey(key); }, e.type === 'focus' ? 0 : 120);
  };
  const onOut = (e: React.MouseEvent | React.FocusEvent) => {
    const to = (e.relatedTarget as HTMLElement | null)?.closest?.('[data-info]');
    if (to) return;
    clearGuideTimers();
    hideTimer.current = window.setTimeout(() => { if (!inGuide.current) setHoverKey(null); }, 900);
  };
  const onGuideEnter = () => { inGuide.current = true; clearGuideTimers(); };
  const onGuideLeave = () => {
    inGuide.current = false;
    clearGuideTimers();
    hideTimer.current = window.setTimeout(() => setHoverKey(null), 900);
  };
  const guideKey = hoverKey && info(hoverKey, lang, currency) ? hoverKey : restKey(cur);

  // --- briques ------------------------------------------------------------------------------
  const optionClass = (checked: boolean) =>
    `flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marque ${checked ? 'border-marque bg-marque-doux ring-1 ring-marque' : 'border-slate-200 bg-white hover:border-slate-300'}`;
  const Mark = ({ checked, square = false }: { checked: boolean; square?: boolean }) => (
    <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center border-[1.5px] ${square ? 'rounded-[5px]' : 'rounded-full'} ${checked ? (square ? 'border-marque bg-marque text-white' : 'border-marque') : 'border-slate-300'}`}>
      {checked && (square ? <IconCheck /> : <span className="h-2 w-2 rounded-full bg-marque" />)}
    </span>
  );
  const Price = ({ amount, once }: { amount?: number; once?: boolean }) => (amount == null ? null : (
    <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900">
      {fmtG(amount)}<span className="block text-[11.5px] font-medium text-slate-500">{once ? L(lang, 'une fois', 'one-off') : L(lang, '/mois', '/mo')}</span>
    </span>
  ));
  /** Le prix d'une option : fixé dans la devise (formation, créa), ou tiré d'une grille en euros. */
  const OptionPrice = ({ o }: { o: Option }) => (o.prixDevise ? (
    <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900">
      {fmt(o.prixDevise[currency])}{o.unite && <span className="block text-[11.5px] font-medium text-slate-500">{t(o.unite, lang)}</span>}
    </span>
  ) : <Price amount={o.price} once={o.oneOff} />);
  const inputClass = 'rounded-xl border border-slate-300 bg-white px-3 text-[15px] font-normal text-slate-900';
  const amountText = (amount: number, per: DomainQuote['lines'][number]['per']) => (per === 'quote' ? L(lang, 'Sur devis', 'On quote') : `${fmt(amount)}${perLabel(per, lang)}`);
  const domainSummary = (dq: DomainQuote) => {
    if (dq.discuss || dq.empty) return L(lang, 'À discuter', 'To discuss');
    const parts = [dq.monthly ? `${fmt(dq.monthly)}${perLabel('month', lang)}` : '', dq.oneOff ? `${fmt(dq.oneOff)}${perLabel('once', lang)}` : ''].filter(Boolean);
    return parts.length ? parts.join(' + ') : L(lang, 'Sur devis', 'On quote');
  };

  /** Un réglage d'écran à compteurs : un nombre avec - et +, ou un choix en segments. */
  const renderChamp = (f: Champ) => {
    const v = reponse(st.answers, f.id);
    if (f.kind === 'segment') {
      return (
        <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 p-4">
          <span className="text-[14.5px] font-semibold text-slate-900">{t(f.label, lang)}</span>
          <span className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label={t(f.label, lang)}>
            {(f.options ?? []).map((o) => (
              <button key={o.value} type="button" role="radio" aria-checked={v === o.value} onClick={() => setRaw(f.id, o.value)}
                className={`rounded-lg px-3 py-1.5 text-[13.5px] font-semibold ${v === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>{t(o.label, lang)}</button>
            ))}
          </span>
        </div>
      );
    }
    const n = Math.round(Number(v) || 0);
    const min = f.min ?? 0;
    const max = f.max ?? 99;
    const borne = (x: number) => Math.max(min, Math.min(max, x));
    const btn = 'grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-300 bg-white text-lg font-semibold text-slate-900 transition-colors hover:border-marque disabled:opacity-30';
    return (
      <div key={f.id} className="rounded-2xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label htmlFor={`${moi}-${f.id}`} className="text-[14.5px] font-semibold text-slate-900">{t(f.label, lang)}</label>
          <span className="flex items-center gap-2">
            <button type="button" className={btn} aria-label={L(lang, 'Un de moins', 'One less')} disabled={n <= min} onClick={() => setRaw(f.id, borne(n - 1))}>−</button>
            <input id={`${moi}-${f.id}`} type="number" inputMode="numeric" min={min} max={max} value={n}
              onChange={(e) => { const x = parseInt(e.target.value, 10); if (!Number.isNaN(x)) setRaw(f.id, borne(x)); }}
              className="h-10 w-16 rounded-xl border border-slate-300 bg-white text-center text-[15px] font-semibold tabular-nums text-slate-900" />
            <button type="button" className={btn} aria-label={L(lang, 'Un de plus', 'One more')} disabled={n >= max} onClick={() => setRaw(f.id, borne(n + 1))}>+</button>
          </span>
        </div>
        {max > 60 && (
          <input type="range" min={min} max={200} value={Math.min(200, n)} aria-label={t(f.label, lang)} className="mt-4 w-full accent-marque"
            onChange={(e) => setRaw(f.id, Number(e.target.value))} />
        )}
      </div>
    );
  };

  const renderQuestion = (q: Question) => {
    const a = st.answers[q.id];
    if (q.kind === 'budget') {
      const b = typeof a === 'number' ? a : DEFAULT_BUDGET;
      const idx = BUDGET_STEPS.reduce((best, s, k) => (Math.abs(s - b) < Math.abs(BUDGET_STEPS[best] - b) ? k : best), 0);
      const dq = quote.domains.find((x) => x.domain === q.domain);
      const n = q.domain === 'paid-social' ? Math.max(channelsOf(st.answers).length, 1) : 1;
      return (
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="font-display text-[26px] font-extrabold tabular-nums text-slate-900" data-info="media">{fmtG(b)}<span className="ml-1 text-sm font-medium text-slate-500">{L(lang, '/mois', '/mo')}</span></p>
          <input type="range" min={0} max={BUDGET_STEPS.length - 1} step={1} value={idx} aria-label={t(q.title, lang)} className="mt-4 w-full accent-marque"
            onChange={(e) => setRaw(q.id, BUDGET_STEPS[Number(e.target.value)])}
            onPointerUp={() => tracking && trackBudget(q.domain, BUDGET_STEPS[idx], currency)}
            onKeyUp={() => tracking && trackBudget(q.domain, BUDGET_STEPS[idx], currency)} />
          <div className="mt-1 flex justify-between text-xs text-slate-500"><span>{fmtG(BUDGET_STEPS[0])}</span><span>{fmtG(BUDGET_STEPS[BUDGET_STEPS.length - 1])}</span></div>
          <p className="mt-3 border-t border-slate-200 pt-3 text-[13.5px] text-slate-600" data-info="fee">
            {L(lang, 'Nos honoraires de gestion : ', 'Our management fee: ')}<strong className="text-slate-900">{fmt(dq?.fee ?? 0)}{L(lang, '/mois', '/mo')}</strong>
            {n > 1 && <span className="text-slate-500"> ({L(lang, `${n} réseaux`, `${n} networks`)})</span>}
          </p>
        </div>
      );
    }
    if (q.kind === 'volume') {
      const type = st.answers['em-contacts'] as ContactType;
      const v = typeof a === 'number' ? a : DEFAULT_CONTACT_VOLUME;
      const idx = CONTACT_VOLUMES.reduce((best, s, k) => (Math.abs(s - v) < Math.abs(CONTACT_VOLUMES[best] - v) ? k : best), 0);
      const unit = unitContactPrice(type, v);
      return (
        <div className="rounded-2xl border border-slate-200 p-4" data-info={`cnt:${type}`}>
          <p className="font-display text-[26px] font-extrabold tabular-nums text-slate-900">{v.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')}<span className="ml-1.5 text-sm font-medium text-slate-500">{L(lang, 'contacts', 'contacts')}</span></p>
          <input type="range" min={0} max={CONTACT_VOLUMES.length - 1} step={1} value={idx} aria-label={t(q.title, lang)} className="mt-4 w-full accent-marque"
            onChange={(e) => setRaw(q.id, CONTACT_VOLUMES[Number(e.target.value)])} />
          <div className="mt-1 flex justify-between text-xs text-slate-500"><span>{CONTACT_VOLUMES[0]}</span><span>{CONTACT_VOLUMES[CONTACT_VOLUMES.length - 1].toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB')}</span></div>
          <p className="mt-3 border-t border-slate-200 pt-3 text-[13.5px] text-slate-600">
            {L(lang, 'Prix unitaire : ', 'Unit price: ')}<strong className="text-slate-900">{fmtG(unit)}</strong>{L(lang, ', total : ', ', total: ')}<strong className="text-slate-900">{fmtG(Math.round(unit * v))}</strong>{L(lang, ' une fois', ' one-off')}
          </p>
        </div>
      );
    }
    if (q.kind === 'form') {
      const val = (st.answers[q.id] as Record<string, string> | undefined) ?? {};
      return (
        <div className="grid gap-3">
          {AI_CUSTOM_FIELDS.map((f) => {
            const label = lang === 'fr' ? f.labelFr : f.label;
            const set = (v: string) => setRaw(q.id, { ...val, [f.id]: v });
            return (
              <label key={f.id} className="grid gap-1.5 text-[13px] font-semibold text-slate-700">{label}
                {f.type === 'select' ? (
                  <select className={`${inputClass} h-11`} value={val[f.id] ?? ''} onChange={(e) => set(e.target.value)}>
                    <option value="">{L(lang, 'Choisir', 'Choose')}</option>
                    {(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{lang === 'fr' ? o.labelFr : o.label}</option>)}
                  </select>
                ) : f.type === 'textarea' ? (
                  <textarea rows={3} className={`${inputClass} py-2`} placeholder={(lang === 'fr' ? f.placeholderFr : f.placeholder) ?? ''} value={val[f.id] ?? ''} onChange={(e) => set(e.target.value)} />
                ) : (
                  <input className={`${inputClass} h-11`} placeholder={(lang === 'fr' ? f.placeholderFr : f.placeholder) ?? ''} value={val[f.id] ?? ''} onChange={(e) => set(e.target.value)} />
                )}
              </label>
            );
          })}
        </div>
      );
    }
    if (q.kind === 'compteurs') return <div className="grid gap-3">{(q.fields ?? []).map((f) => renderChamp(f))}</div>;
    if (q.kind === 'channels') {
      const sel = channelsOf(st.answers);
      return (
        <div className="flex flex-wrap gap-2">
          {optionsFor(q, st.answers).map((o) => {
            const on = sel.includes(String(o.value));
            return (
              <button key={String(o.value)} type="button" role="checkbox" aria-checked={on} data-info={o.info} onClick={() => toggleMulti(q, String(o.value))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${on ? 'border-marque bg-marque-doux ring-1 ring-marque' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                {on && <span className="text-marque"><IconCheck /></span>}{t(o.label, lang)}
              </button>
            );
          })}
        </div>
      );
    }
    const multi = q.kind === 'multi';
    const opts = optionsFor(q, st.answers);
    // Une question qui a une réponse par défaut (formation, créa) la montre cochée.
    const selected = multi ? (Array.isArray(a) ? a : []) : q.kind === 'level' ? a : reponse(st.answers, q.id);
    return (
      <div className="grid gap-2 lg:grid-cols-2">
        {q.kind === 'level' && (
          <button type="button" role="radio" aria-checked={a === null} data-info={`svc:${q.service}`} className={optionClass(a === null)} onClick={() => setAnswer(q, null)}>
            <Mark checked={a === null} /><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{L(lang, 'Non merci', 'No thanks')}</span></span>
          </button>
        )}
        {opts.map((o) => {
          const checked = multi ? (selected as string[]).includes(String(o.value)) : selected === o.value;
          return (
            <button key={String(o.value)} type="button" role={multi ? 'checkbox' : 'radio'} aria-checked={checked} data-info={o.info} className={optionClass(checked)}
              onClick={() => (multi ? toggleMulti(q, String(o.value)) : setAnswer(q, o.value))}>
              <Mark checked={checked} square={multi} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold leading-snug">{t(o.label, lang)}</span>
                {o.desc && t(o.desc, lang) && <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500">{t(o.desc, lang)}</span>}
              </span>
              {o.unitFrom != null
                ? <span className="shrink-0 text-right text-[12.5px] text-slate-500">{L(lang, 'dès', 'from')}<span className="block text-sm font-semibold tabular-nums text-slate-900">{fmtG(o.unitFrom)}</span></span>
                : <OptionPrice o={o} />}
            </button>
          );
        })}
      </div>
    );
  };

  // Fonction de rendu et non composant : un composant recréé à chaque rendu refermerait la bulle ouverte
  const renderTerms = (step: string) => {
    const terms = termsFor(step, lang);
    const rk = restKey(step);
    const vid = info(rk, lang, currency)?.video;
    const hasVideo = vid && (VIDEOS[vid]?.src[lang] || showEmptyVideoSlots);
    if (!terms.length && !hasVideo) return null;
    return (
      <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        {terms.map((x) => (
          <Hint key={x.key} k={x.key} lang={lang} currency={currency} className="pb-px font-medium text-marque">{x.label}</Hint>
        ))}
        {hasVideo && (
          <button type="button" onClick={() => setSheetKey(rk)} className="inline-flex items-center gap-1.5 font-medium text-slate-700 lg:hidden">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-slate-900 text-white"><IconPlay size={12} /></span>
            {L(lang, 'Voir la vidéo', 'Watch the video')}, {VIDEOS[vid!].seconds[lang]} s
          </button>
        )}
      </div>
    );
  };

  const CurrencySwitch = () => (
    <div className="inline-flex rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label={L(lang, 'Devise', 'Currency')}>
      {(Object.keys(CURRENCY_CONFIGS) as Currency[]).map((c) => (
        <button key={c} type="button" role="radio" aria-checked={currency === c} onClick={() => setCurrency(c)}
          className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold ${currency === c ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>{CURRENCY_CONFIGS[c].symbol} {c}</button>
      ))}
    </div>
  );

  const DurationSwitch = ({ dark = false }: { dark?: boolean }) => (
    <div className={`flex w-full rounded-xl p-1 ${dark ? 'bg-white/15' : 'bg-slate-100'}`} role="radiogroup" aria-label={L(lang, 'Durée d’engagement', 'Commitment')}>
      {DURATION_CONFIG.options.map((o) => {
        const on = st.duration === o.months;
        return (
          <button key={o.months} type="button" role="radio" aria-checked={on} onClick={() => setDuration(o.months, false)}
            className={`flex-1 rounded-lg px-2 py-2 text-sm font-semibold ${on ? (dark ? 'bg-white text-marque-fonce shadow-sm' : 'bg-white text-slate-900 shadow-sm') : (dark ? 'text-white' : 'text-slate-600')}`}>
            {o.months} {L(lang, 'mois', 'months')}
            {/* Le prix remisé de chaque durée (10/12/2026) : la remise se lit avant de choisir. */}
            <span className={`block text-[12px] font-medium tabular-nums ${on ? 'text-slate-600' : dark ? 'text-white/80' : 'text-slate-500'}`}>
              {o.discount ? <span className={on || !dark ? 'text-green-700' : 'text-green-200'}>-{o.discount}&nbsp;%, </span> : null}{fmt(devis({ ...st, duration: o.months }, currency).monthly)}
            </span>
          </button>
        );
      })}
    </div>
  );

  // --- corps selon l'écran ----------------------------------------------------------------------
  let body: React.ReactNode;
  let actions: React.ReactNode = null;
  // Le style de la page d'accueil (25/09/2026) : boutons en pilule au bleu du logo, titres
  // serrés en graisse 800, le sur-titre en gris (le bleu reste aux actions et aux prix).
  const primaryBtn = 'inline-flex h-12 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-marque px-6 text-[15px] font-semibold text-white transition-[background-color,transform] hover:bg-marque-fonce active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 lg:flex-none lg:min-w-[180px]';
  const kicker = (text: string) => <p className="mb-1.5 text-[13px] font-semibold text-slate-500">{text}</p>;
  // L'espace avant « ? », « ! », « : » devient insécable : sinon le signe part seul à la ligne.
  const title = (text: string) => <h3 className="font-display text-[26px] font-extrabold leading-[1.1] tracking-[-0.025em] text-slate-900 lg:text-[32px]">{text.replace(/ ([?!:;])/g, '\u00a0$1')}</h3>;

  if (status === 'sent') {
    body = (
      <div className="py-6">
        <h3 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-slate-900">{L(lang, 'Merci, votre devis est en route', 'Thank you, your quote is on its way')}</h3>
        <p className="mt-2 max-w-prose text-slate-600">{L(lang, 'Il arrive dans votre boîte mail tout de suite. L’audit flash de votre site et de vos campagnes suit sous 2 jours ouvrés. Une question ? Répondez simplement au mail, on vous répond par email.', 'It reaches your inbox straight away. The flash audit of your website and campaigns follows within 2 working days. Any question? Just reply to the email, we answer by email.')}</p>
        <p className="mt-4 max-w-prose rounded-xl bg-slate-100 px-4 py-3 text-[15px] text-slate-800">{avertissementConfirmation(lang === 'fr' ? 'fr' : 'en', 'devis')}</p>
        {(dryRun || essai) && <p className="mt-4 rounded-xl bg-yellow-50 px-4 py-3 text-sm text-yellow-800">{L(lang, 'Page de test : rien n’a été envoyé. Le contenu de l’envoi est dans la console du navigateur.', 'Test page: nothing was sent. The payload is in the browser console.')}</p>}
      </div>
    );
  } else if (guided) {
    const field = (['industry', 'goals', 'monthlyBudget'] as const)[guided.step];
    const gq = guidedQuestions.find((x) => x.id === field)!;
    const tt = GUIDED_TITLES[field];
    body = (
      <>
        {kicker(L(lang, `Aidez-moi à choisir, question ${guided.step + 1} sur 3`, `Help me choose, question ${guided.step + 1} of 3`))}
        {title(lang === 'fr' ? tt.fr : tt.en)}
        <p className="mb-4 mt-1.5 text-sm text-slate-500">{lang === 'fr' ? tt.subFr : tt.subEn}</p>
        <div className="grid gap-2 lg:grid-cols-2">
          {(gq.options ?? []).map((o) => {
            const checked = guided[field] === o.id;
            return (
              <button key={o.id} type="button" role="radio" aria-checked={checked} className={optionClass(checked)} onClick={() => answerGuided(field, o.id)}>
                <Mark checked={checked} /><span className="block text-[14.5px] font-semibold">{o.label[lang]}</span>
              </button>
            );
          })}
        </div>
      </>
    );
  } else if (cur === 'pick') {
    body = (
      <>
        {title(L(lang, 'De quoi avez-vous besoin ?', 'What do you need?'))}
        <p className="mb-4 mt-1.5 text-sm text-slate-500">{L(lang, 'Plusieurs réponses possibles.', 'Pick as many as you like.')}<span className="hidden lg:inline"> {L(lang, 'Survolez un service pour savoir ce qu’il comprend.', 'Hover over a service to see what it includes.')}</span></p>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {DOMAIN_ORDER.map((d) => {
            const on = draft.includes(d);
            return (
              <button key={d} type="button" role="checkbox" aria-checked={on} data-info={`dom:${d}`} onClick={() => togglePick(d)}
                className={`relative rounded-2xl border p-3.5 text-left transition-colors ${on ? 'border-marque bg-marque-doux ring-1 ring-marque' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                <span className={`absolute right-2.5 top-2.5 grid h-[18px] w-[18px] place-items-center rounded-full border-[1.5px] ${on ? 'border-marque bg-marque text-white' : 'border-slate-300'}`}>{on && <IconCheck />}</span>
                <span className="block pr-6 text-[14.5px] font-semibold leading-snug text-slate-900">{domainName(d, lang)}</span>
                <span className="mt-1 line-clamp-2 block text-[12.5px] leading-snug text-slate-500">{domainDesc(d, lang)}</span>
              </button>
            );
          })}
          <button type="button" onClick={openGuide}
            className="col-span-2 flex items-center justify-between gap-4 rounded-2xl border border-marque/20 bg-marque-doux p-4 text-left transition-colors hover:border-marque/50 lg:col-span-4">
            <span>
              <span className="block text-[15px] font-bold text-slate-900">{L(lang, 'Je ne sais pas encore, aidez-moi à choisir', 'Not sure yet? Help me choose')}</span>
              <span className="mt-0.5 block text-[13px] text-slate-600">{L(lang, 'Trois questions sur votre entreprise, et on vous propose un plan chiffré.', 'Three questions about your business, and we suggest a costed plan.')}</span>
            </span>
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-marque text-white"><IconNext /></span>
          </button>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 text-sm text-slate-500">{L(lang, 'Prix en', 'Prices in')} <CurrencySwitch /></div>
      </>
    );
    actions = <button type="button" className={primaryBtn} disabled={!draft.length} onClick={startFromPick}>{L(lang, 'Continuer', 'Continue')}{draft.length ? ` (${draft.length})` : ''}<IconNext /></button>;
  } else if (cur === 'ajout') {
    // L'extrait d'une page de service (20/10/2026) : le devis de la page est prêt, on propose
    // d'y ajouter d'autres services sans changer de page. Tout part dans un seul devis.
    const nomsFocus = (focus ?? []).map((d) => domainName(d, lang)).join(L(lang, ' et ', ' and '));
    body = (
      <>
        {kicker(L(lang, `Votre devis ${nomsFocus} est prêt`, `Your ${nomsFocus} quote is ready`))}
        {title(L(lang, 'Ajouter un autre service ?', 'Add another service?'))}
        <p className="mb-4 mt-1.5 text-sm text-slate-500">{L(lang, 'Facultatif. Tout part dans un seul devis, avec un seul interlocuteur.', 'Optional. Everything goes into one quote, with one point of contact.')}</p>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {DOMAIN_ORDER.map((d) => {
            const fixe = !!focus?.includes(d);
            const on = st.domains.includes(d);
            return (
              <button key={d} type="button" role="checkbox" aria-checked={on} aria-disabled={fixe} data-info={`dom:${d}`} onClick={() => { if (!fixe) basculerService(d); }}
                className={`relative rounded-2xl border p-3.5 text-left transition-colors ${on ? 'border-marque bg-marque-doux ring-1 ring-marque' : 'border-slate-200 bg-white hover:border-slate-300'} ${fixe ? 'cursor-default' : ''}`}>
                <span className={`absolute right-2.5 top-2.5 grid h-[18px] w-[18px] place-items-center rounded-full border-[1.5px] ${on ? 'border-marque bg-marque text-white' : 'border-slate-300'}`}>{on && <IconCheck />}</span>
                <span className="block pr-6 text-[14.5px] font-semibold leading-snug text-slate-900">{domainName(d, lang)}</span>
                <span className="mt-1 line-clamp-2 block text-[12.5px] leading-snug text-slate-500">{fixe ? L(lang, 'Le service de cette page', 'This page’s service') : domainDesc(d, lang)}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 text-sm text-slate-500">{L(lang, 'Prix en', 'Prices in')} <CurrencySwitch /></div>
      </>
    );
    const ajoutes = st.domains.filter((d) => !focus?.includes(d)).length;
    actions = <button type="button" className={primaryBtn} onClick={() => go(i + 1)}>{ajoutes ? L(lang, 'Continuer', 'Continue') : L(lang, 'Voir mon devis', 'See my quote')}<IconNext /></button>;
  } else if (cur === 'duration') {
    body = (
      <>
        {kicker(L(lang, 'Dernière question', 'Last question'))}
        {title(L(lang, 'Sur combien de mois ?', 'For how many months?'))}
        <p className="mb-3 mt-1.5 text-sm text-slate-500">{L(lang, 'Plus l’engagement est long, plus la remise est forte.', 'The longer the commitment, the bigger the discount.')}</p>
        {renderTerms('duration')}
        <div className="grid gap-2 lg:grid-cols-2">
          {DURATION_CONFIG.options.map((o) => (
            <button key={o.months} type="button" role="radio" aria-checked={st.duration === o.months} data-info="duration" className={optionClass(st.duration === o.months)} onClick={() => setDuration(o.months, false)}>
              <Mark checked={st.duration === o.months} />
              <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{o.months} {L(lang, 'mois', 'months')}</span>
                <span className="mt-0.5 block text-[12.5px] text-slate-500">{o.discount ? L(lang, `Remise de ${o.discount} % sur les honoraires mensuels`, `${o.discount}% off monthly fees`) : L(lang, 'Sans remise', 'No discount')}</span></span>
              <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-slate-900">{fmt(devis({ ...st, duration: o.months }, currency).monthly)}<span className="block text-[11.5px] font-medium text-slate-500">{L(lang, '/mois', '/mo')}</span></span>
            </button>
          ))}
        </div>
      </>
    );
    actions = <button type="button" className={primaryBtn} onClick={() => go(i + 1)}>{L(lang, 'Voir mon devis', 'See my quote')}<IconNext /></button>;
  } else if (cur === 'recap') {
    body = null;
  } else {
    const q = QUESTION_INDEX[cur];
    const list = visibleQuestions(q.domain, st.answers);
    const k = list.findIndex((x) => x.id === cur);
    const answered = st.answers[cur] !== undefined || DEFAUTS[cur] !== undefined;
    const auto = q.kind === 'level' || q.kind === 'choice';
    body = (
      <>
        {kicker(`${domainName(q.domain, lang)}${list.length > 1 ? L(lang, `, question ${k + 1} sur ${list.length}`, `, question ${k + 1} of ${list.length}`) : ''}`)}
        {title(t(q.title, lang))}
        {q.help && <p className="mt-1.5 text-sm text-slate-500">{t(q.help, lang)}</p>}
        <div className="mt-3">{renderTerms(cur)}</div>
        {renderQuestion(q)}
        <button type="button" onClick={() => skipDomain(q.domain)}
          className="mt-2 flex w-full items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-left transition-colors hover:border-slate-400">
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-slate-900">{L(lang, 'Vous hésitez ? On en parle', 'Not sure? Let’s talk it through')}</span>
            <span className="mt-0.5 block text-[12.5px] text-slate-500">{L(lang, `On définira la partie ${domainName(q.domain, 'fr')} ensemble, lors d’un échange.`, `We’ll work out ${domainName(q.domain, 'en')} together on a call.`)}</span>
          </span>
          <span className="shrink-0 text-slate-400"><IconNext /></span>
        </button>
      </>
    );
    actions = <button type="button" className={primaryBtn} disabled={auto && !answered} onClick={() => go(i + 1)}>{L(lang, 'Continuer', 'Continue')}<IconNext /></button>;
  }

  const talk = quote.domains.filter((d) => d.discuss).length;
  const pct = guided ? (guided.step / 3) * 100 : seq.length > 1 ? (i / (seq.length - 1)) * 100 : 0;
  const onBack = () => {
    if (guided) { if (guided.step === 0) setGuided(null); else setGuided({ ...guided, step: guided.step - 1 }); return; }
    go(i - 1);
  };


  // --- la page de résultat : on quitte le bloc qui défile (retour de Paul du 22/09) --------------
  // Depuis le 10/12/2026 : l'engagement est écrit avant le prix, chaque durée montre son prix
  // remisé, la création de visuels est une case décochée, une preuve d'étude de cas validée se
  // lit à côté du prix, et la fin ne demande plus qu'un email (devis + audit flash offert).
  const titreOffre = L(lang, 'Recevez ce devis par email, avec un audit flash offert de votre site et de vos campagnes', 'Get this quote by email, with a free flash audit of your website and campaigns');

  const merci = (idTitre?: string) => (
    <div role="status">
      <p id={idTitre} className="pr-10 font-display text-2xl font-extrabold tracking-[-0.025em] text-slate-900">{L(lang, 'Merci, c’est envoyé', 'Thank you, it’s on its way')}</p>
      <p className="mt-2 max-w-2xl text-[15px] text-slate-600">{L(lang, 'Le devis arrive dans votre boîte mail tout de suite. L’audit flash de votre site et de vos campagnes suit sous 2 jours ouvrés. Une question d’ici là ? Répondez simplement au mail, on vous répond par email.', 'The quote reaches your inbox straight away. The flash audit of your website and campaigns follows within 2 working days. Any question before then? Just reply to the email, we answer by email.')}</p>
      <p className="mt-4 max-w-2xl rounded-xl bg-white px-4 py-3 text-[14px] text-slate-800">{avertissementConfirmation(lang === 'fr' ? 'fr' : 'en', 'devis')}</p>
      {(dryRun || essai) && <p className="mt-4 rounded-xl bg-yellow-50 px-4 py-3 text-sm text-yellow-800">{L(lang, 'Page de test : rien n’a été envoyé. Le contenu de l’envoi est dans la console du navigateur.', 'Test page: nothing was sent. The payload is in the browser console.')}</p>}
    </div>
  );

  /** Le formulaire de l'offre, le même dans le bloc et dans le pop-up : un seul champ obligatoire. */
  const renderOffreForm = (source: SourceOffre) => {
    const id = `${moi}-offre-${source}`;
    const envoi = status === 'sending';
    const ici = sourceEnvoi === source;
    const champ = 'grid gap-1.5 text-[13px] font-semibold text-slate-700';
    return (
      <form className="mt-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); submit(source); }} noValidate>
        <label htmlFor={`${id}-email`} className="text-[13px] font-semibold text-slate-700">{L(lang, 'Email professionnel', 'Work email')}</label>
        <div className={`flex flex-col gap-2 ${source === 'bloc' ? 'sm:flex-row' : ''}`}>
          <input id={`${id}-email`} type="email" inputMode="email" autoComplete="email" required placeholder={L(lang, 'vous@votre-entreprise.fr', 'you@your-company.com')}
            className={`${inputClass} h-12 w-full min-w-0 ${source === 'bloc' ? 'sm:w-auto sm:flex-1' : ''}`} value={contact.email}
            aria-invalid={ici && formError ? true : undefined} aria-describedby={ici && formError ? `${id}-erreur` : undefined}
            onChange={(e) => setContact({ ...contact, email: e.target.value })} />
          <button type="submit" disabled={envoi}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-marque px-6 text-[15px] font-semibold text-white transition-colors hover:bg-marque-fonce disabled:opacity-50">
            {envoi && ici ? L(lang, 'Envoi...', 'Sending...') : L(lang, 'Recevoir le devis et l’audit', 'Get the quote and the audit')}
          </button>
        </div>
        <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} name="website_url" />
        {ici && formError && <p id={`${id}-erreur`} className="text-sm font-medium text-red-700" role="alert">{formError}</p>}
        {ici && status === 'error' && (
          <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {L(lang, 'L’envoi n’a pas abouti. Réessayez dans un instant, ou écrivez-nous depuis la ', 'Sending failed. Please try again in a moment, or reach us through the ')}
            <a className="font-semibold underline" href={`/${lang}/contact`}>{L(lang, 'page contact', 'contact page')}</a>.
          </p>
        )}
        {source === 'bloc' && (details ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={champ}>
              <span>{L(lang, 'Entreprise', 'Company')} <span className="font-normal text-slate-500">{L(lang, '(facultatif)', '(optional)')}</span></span>
              <input className={`${inputClass} h-11`} autoComplete="organization" value={contact.company} onChange={(e) => setContact({ ...contact, company: e.target.value })} />
            </label>
            <label className={champ}>
              <span>{L(lang, 'Site web', 'Website')} <span className="font-normal text-slate-500">{L(lang, '(facultatif, c’est lui qu’on audite)', '(optional, it is what we audit)')}</span></span>
              <input className={`${inputClass} h-11`} inputMode="url" autoComplete="url" value={audit.website} onChange={(e) => setAudit({ ...audit, website: e.target.value })} />
            </label>
          </div>
        ) : (
          <button type="button" onClick={() => { setDetails(true); if (tracking) track('calculator_offer_details_open'); }}
            className="justify-self-start text-[13px] font-semibold text-slate-600 underline underline-offset-2 hover:text-slate-900">
            {L(lang, 'Ajouter votre entreprise et votre site (facultatif)', 'Add your company and website (optional)')}
          </button>
        ))}
      </form>
    );
  };

  const renderResults = () => {
    const nb = quote.domains.length;
    const rise = (k: number) => ({ className: 'motion-safe:animate-fade-in-up [animation-fill-mode:both]', style: { animationDelay: `${k * 120}ms` } });
    // Un devis sans honoraires mensuels (une formation, une demande créative) : le montant
    // ponctuel passe en grand, sans durée d'engagement qui ne s'appliquerait à rien.
    const ponctuel = quote.beforeDiscount <= 0 && quote.oneOff > 0;
    const mensuel = quote.beforeDiscount > 0;
    const minimum = DURATION_CONFIG.options[0].months;
    const remises = DURATION_CONFIG.options.filter((o) => o.discount);
    const preuve = choisirPreuve(st, preuves, industrie);
    const services = L(lang, `${nb} service${nb > 1 ? 's' : ''}`, `${nb} service${nb > 1 ? 's' : ''}`);

    const ponctuelCard = (
      <div {...rise(1)} className={`rounded-3xl bg-marque p-6 text-white sm:p-8 ${rise(1).className}`}>
        <p className="text-sm font-medium text-white/80">{L(lang, 'Votre devis', 'Your quote')}</p>
        <p className="mt-2 font-display text-5xl font-extrabold leading-none tabular-nums sm:text-6xl"><CountUp value={quote.oneOff} format={fmt} /></p>
        <p className="mt-2 text-sm text-white/80">{L(lang, 'Une seule fois', 'One-off')}{quote.domains.some((d) => d.lines.some((l) => l.per === 'quote')) ? L(lang, ', plus ce qui est chiffré à la demande', ', plus what is quoted on request') : ''}</p>
      </div>
    );
    const monthlyCard = ponctuel ? ponctuelCard : (
      <div {...rise(1)} className={`rounded-3xl bg-marque p-6 text-white sm:p-8 ${rise(1).className}`}>
        <p className="text-sm font-medium text-white/80"><H k="g:monthly" tone="dark">{L(lang, 'Nos honoraires, par mois', 'Our fees, per month')}</H></p>
        <p className="mt-2 font-display text-5xl font-extrabold leading-none tabular-nums sm:text-6xl"><CountUp value={quote.monthly} format={fmt} /></p>
        <p className="mt-2 text-sm text-white/80">{quote.discountPct ? L(lang, `Remise de ${quote.discountPct} % déduite, hors budget média`, `${quote.discountPct}% discount applied, media budget not included`) : L(lang, 'Hors budget média', 'Media budget not included')}</p>
        <div className="mt-6"><DurationSwitch dark /></div>
      </div>
    );
    const tile = (k: number, hint: string, label: string, value: string, sub: string) => (
      <div {...rise(k)} className={`rounded-3xl border border-slate-200 bg-white p-5 ${rise(k).className}`}>
        <p className="text-sm font-medium text-slate-500"><H k={hint}>{label}</H></p>
        <p className="mt-1.5 font-display text-3xl font-extrabold tabular-nums text-slate-900">{value}</p>
        <p className="mt-0.5 text-[13px] text-slate-500">{sub}</p>
      </div>
    );
    const totalLine = (
      <p className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-slate-50 px-5 py-3.5 text-sm">
        <H k="g:total" className="font-semibold text-slate-900">{L(lang, `Nos honoraires sur ${st.duration} mois, mise en place comprise`, `Our fees over ${st.duration} months, set-up included`)}</H>
        <span className="font-display text-xl font-extrabold tabular-nums text-slate-900">{fmt(quote.totalFees)}</span>
      </p>
    );

    // La création de visuels : proposée, jamais ajoutée d'office (10/12/2026). La case reprend
    // le niveau choisi s'il y en a un, sinon le premier.
    const caseVisuels = () => {
      const q = QUESTION_INDEX['social-creatives'];
      if (!q) return null;
      const opts = optionsFor(q, st.answers);
      const v = st.answers['social-creatives'];
      const on = typeof v === 'number';
      const o = (on ? opts.find((x) => x.value === v) : null) ?? opts[0];
      if (!o || typeof o.value !== 'number') return null;
      const prix = o.price ?? 0;
      return (
        <button type="button" role="checkbox" aria-checked={on} onClick={() => basculerVisuels(o.value as number, prix)}
          className={`mt-3 flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marque ${on ? 'border-marque bg-marque-doux' : 'border-dashed border-slate-300 bg-white hover:border-slate-400'}`}>
          <span className="mt-0.5"><Mark checked={on} square /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-semibold leading-snug text-slate-900">{on ? L(lang, 'Création de visuels', 'Ad creatives') : L(lang, 'Ajouter la création de visuels', 'Add ad creatives')}, {t(o.label, lang)}</span>
            <span className="mt-0.5 block text-[12.5px] leading-snug text-slate-500">{o.desc && t(o.desc, lang) ? `${t(o.desc, lang)}. ` : ''}{on ? L(lang, 'Inclus dans le devis.', 'Included in the quote.') : L(lang, 'Proposé, pas inclus.', 'Suggested, not included.')}</span>
          </span>
          <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-slate-900">+ {fmtG(prix)}{perLabel('month', lang)}</span>
        </button>
      );
    };
    const serviceCards = (
      <div className="grid gap-3 md:grid-cols-2">
        {quote.domains.map((dq) => {
          const social = dq.domain === 'paid-social' && !(dq.discuss || dq.empty);
          const lignes = social ? dq.lines.filter((l) => l.service !== 'social-creatives') : dq.lines;
          return (
            <div key={dq.domain} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-display text-base font-bold text-slate-900">{domainName(dq.domain, lang)}</p>
                <span className="text-right text-sm font-semibold tabular-nums text-slate-900">{domainSummary(dq)}</span>
              </div>
              {!(dq.discuss || dq.empty) && (
                <ul className="mt-2.5 space-y-1.5 text-[13.5px] text-slate-600">
                  {lignes.map((l) => (
                    <li key={l.label.fr} className="flex justify-between gap-3">
                      <span className="min-w-0"><H k={l.info}>{t(l.label, lang)}</H>{l.detail && t(l.detail, lang) && <span className="block text-[12px] leading-snug text-slate-500">{t(l.detail, lang)}</span>}</span>
                      <span className="whitespace-nowrap tabular-nums">{amountText(l.amount, l.per)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {social && status !== 'sent' && caseVisuels()}
              <button type="button" className="mt-3 text-[13px] font-semibold text-marque underline underline-offset-2" onClick={() => editDomain(dq.domain)}>
                {dq.discuss || dq.empty ? L(lang, 'Préciser', 'Set it up') : L(lang, 'Modifier', 'Edit')}
              </button>
            </div>
          );
        })}
      </div>
    );

    // L'offre, toujours visible sous le prix : un champ, l'email.
    const offre = (
      <div ref={offreRef} className="rounded-3xl border border-marque/15 bg-marque-doux/70 p-5 sm:p-8">
        {status === 'sent' ? merci() : (
          <>
            <h3 className="font-display text-2xl font-extrabold leading-tight tracking-[-0.025em] text-slate-900 sm:text-[28px]">{titreOffre}</h3>
            <p className="mt-2 max-w-2xl text-[15px] text-slate-600">{L(lang, 'Le devis part par email tout de suite. L’audit flash suit sous 2 jours ouvrés : on regarde de l’extérieur votre site, vos campagnes, vos concurrents et votre tracking.', 'The quote goes out by email straight away. The flash audit follows within 2 working days: we look from the outside at your website, your campaigns, your competitors and your tracking.')}</p>
            {renderOffreForm('bloc')}
            <p className="mt-4 text-[13px] text-slate-500">
              {L(lang, 'Une question avant ? ', 'A question first? ')}
              <a href={`/${lang}/contact`} onClick={() => { if (tracking) track('calculator_contact_click', { calculator_cta_source: 'offre_bloc' }); }} className="font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900">{L(lang, 'Écrivez-nous', 'Write to us')}</a>
              {L(lang, ', on vous répond par email.', ', we answer by email.')}
            </p>
          </>
        )}
      </div>
    );

    // La preuve : un résultat d'une étude validée, comparable au profil du devis (preuves.ts).
    const cartepreuve = preuve ? (
      <aside className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 sm:p-6" aria-label={L(lang, `Résultats chez ${preuve.client}`, `Results at ${preuve.client}`)}>
        <p className="text-[13px] font-semibold text-slate-500">{L(lang, 'Chez un client comparable', 'At a comparable client')}</p>
        <div className="mt-3 flex items-center gap-3">
          {preuve.logo && <img src={encodeURI(preuve.logo)} alt="" className="h-8 w-auto max-w-[120px] object-contain" loading="lazy" decoding="async" />}
          <p className="font-display text-lg font-bold text-slate-900">{preuve.client}</p>
        </div>
        <dl className="mt-4 grid gap-3">
          {preuve.chiffres.map((c) => (
            <div key={c.valeur}>
              <dt className="font-display text-3xl font-extrabold tabular-nums text-slate-900">{c.valeur}</dt>
              <dd className="text-[13.5px] leading-snug text-slate-600">{c.texte}</dd>
            </div>
          ))}
        </dl>
        <a href={preuve.lien} onClick={() => { if (tracking) track('calculator_proof_click', { calculator_proof: preuve.slug }); }}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-marque hover:underline">
          {L(lang, `Lire l’étude ${preuve.client}`, `Read the ${preuve.client} case study`)}<IconNext />
        </a>
        <p className="mt-2 text-[12px] text-slate-500">{L(lang, 'Leurs résultats, pas une promesse pour les vôtres.', 'Their results, not a promise for yours.')}</p>
      </aside>
    ) : null;

    return (
      <div ref={rootRef} className="overflow-clip rounded-3xl border border-slate-200 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-7">
          <button type="button" onClick={() => go(i - 1)} disabled={status === 'sent'} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 disabled:opacity-30">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><IconBack /></span>{L(lang, 'Modifier mes réponses', 'Edit my answers')}
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <CurrencySwitch />
          </div>
        </div>

        <div className="space-y-10 px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
          <div {...rise(0)}>
            <p className="text-[13px] font-semibold text-slate-500">{proposalBudget ? L(lang, 'Notre proposition', 'Our proposal') : L(lang, 'C’est prêt', 'All set')}</p>
            <h2 className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-[42px] sm:leading-[1.05]">
              {proposalBudget ? L(lang, `Pour environ ${fmtG(proposalBudget)} par mois`, `For about ${fmtG(proposalBudget)} a month`) : L(lang, 'Votre devis est prêt', 'Your quote is ready')}
            </h2>
            {/* L'engagement réel, écrit avant le prix (10/12/2026) : avant, le haut de page disait
                « Sans engagement » et le visiteur découvrait les 4 mois sur le devis. */}
            <p className="mt-2 text-slate-600">
              {mensuel ? (
                <>
                  <strong className="font-semibold text-slate-900">{L(lang, `Engagement de ${minimum} mois minimum`, `${minimum}-month minimum term`)}</strong>
                  {L(lang,
                    ` : ${remises.map((o) => `-${o.discount} % si vous choisissez ${o.months} mois`).join(', ')}. ${services}, tout reste modifiable, et chaque terme souligné a sa définition.`,
                    `: ${remises.map((o) => `${o.discount}% off over ${o.months} months`).join(', ')}. ${services}, everything can still change, and each underlined term has its definition.`)}
                </>
              ) : L(lang, `${services}. Tout reste modifiable, et chaque terme souligné a sa définition.`, `${services}. Everything can still change, and each underlined term has its definition.`)}
            </p>
            {status !== 'sent' && (
              <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <button type="button" onClick={ajouterService} className="font-semibold text-marque underline underline-offset-2">{L(lang, '+ Ajouter un service', '+ Add a service')}</button>
                <button type="button" onClick={restart} className="font-semibold text-slate-600 underline underline-offset-2">{L(lang, 'Repartir de zéro', 'Start over')}</button>
              </p>
            )}
          </div>

          <section className={`grid gap-4 ${ponctuel && !quote.media ? '' : 'lg:grid-cols-[1.3fr_1fr]'}`}>
            {monthlyCard}
            {!(ponctuel && !quote.media) && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
                {!ponctuel && tile(2, 'g:once', L(lang, 'Mise en place', 'Set-up'), fmt(quote.oneOff), L(lang, 'Une seule fois, au démarrage', 'Once, at the start'))}
                {tile(3, 'media', L(lang, 'Budget média', 'Media budget'), `${fmt(quote.media)}${perLabel('month', lang)}`, L(lang, 'En plus, dépensé sur les plateformes', 'On top, spent on the platforms'))}
              </div>
            )}
          </section>
          {!ponctuel && <div {...rise(4)}>{totalLine}</div>}

          <section {...rise(5)} className={`grid gap-4 ${cartepreuve ? 'lg:grid-cols-[1.6fr_1fr]' : ''} ${rise(5).className}`}>
            {offre}
            {cartepreuve}
          </section>

          <section {...rise(6)}>
            <h3 className="mb-4 font-display text-2xl font-extrabold tracking-[-0.025em] text-slate-900">{L(lang, 'Le détail, service par service', 'Service by service')}</h3>
            {serviceCards}
          </section>
        </div>

        {popup && (
          <PanneauOffre lang={lang} titreId={`${moi}-popup-titre`} onClose={fermerPopup}>
            {status === 'sent' ? merci(`${moi}-popup-titre`) : (
              <>
                <p className="mb-1 text-[13px] font-semibold text-slate-500">{L(lang, 'Offert avec votre devis', 'Free with your quote')}</p>
                <p id={`${moi}-popup-titre`} className="pr-10 font-display text-xl font-extrabold leading-snug tracking-[-0.02em] text-slate-900">{titreOffre}</p>
                <p className="mt-2 text-[14px] text-slate-600">{L(lang, 'Le devis part tout de suite, l’audit flash sous 2 jours ouvrés. Un seul champ : votre email.', 'The quote goes out straight away, the flash audit within 2 working days. One field: your email.')}</p>
                {renderOffreForm('popup')}
              </>
            )}
          </PanneauOffre>
        )}
      </div>
    );
  };

  if (!guided && cur === 'recap') return renderResults();

  return (
    // Le bloc grandit avec son contenu (Paul, 25/09/2026 : la barre de défilement intérieure
    // « c'est pas très beau »). Plus de hauteur fixe : c'est la page qui défile, la barre du
    // prix reste collée en bas de l'écran et le guide de droite reste collé en haut.
    <div ref={rootRef} className="overflow-clip rounded-3xl border border-slate-200 bg-white shadow-soft lg:grid lg:min-h-[640px] lg:grid-cols-[minmax(0,1fr)_420px]">
      <div className="flex flex-col" onMouseOver={onOver} onMouseOut={onOut} onFocus={onOver} onBlur={onOut}>
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3 sm:px-7 lg:px-10">
          <button type="button" aria-label={L(lang, 'Retour', 'Back')} disabled={(!guided && i === 0) || status === 'sent'} onClick={onBack}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-900 disabled:opacity-30"><IconBack /></button>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden="true"><div className="h-full rounded-full bg-marque transition-[width] duration-300" style={{ width: `${status === 'sent' ? 100 : pct}%` }} /></div>
          <span className="min-w-[38px] text-right text-[12.5px] tabular-nums text-slate-500">{guided ? `${guided.step + 1}/3` : `${Math.min(i + 1, seq.length)}/${seq.length}`}</span>
        </div>
        <div className="min-h-[440px] flex-1 px-4 py-6 sm:px-7 lg:px-10 lg:py-9">{body}</div>
        {status !== 'sent' && !guided && (
          <div className="sticky bottom-0 z-10 flex flex-col gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-7 lg:flex-row-reverse lg:items-center lg:justify-between lg:px-10 lg:py-4">
            {actions && <div className="flex gap-2">{actions}</div>}
            <div className="min-w-0" aria-live="polite">
              {st.domains.length && (quote.monthly > 0 || quote.oneOff > 0 || quote.media > 0 || talk > 0 || quote.domains.some((d) => d.lines.some((l) => l.per === 'quote'))) ? (
                <>
                  <div className="flex items-baseline gap-3">
                    <span className="text-[13px] text-slate-500">{L(lang, 'Votre estimation', 'Your estimate')}{quote.discountPct ? <em className="ml-1 font-semibold not-italic text-green-700">-{quote.discountPct}&nbsp;%</em> : null}</span>
                    {quote.beforeDiscount <= 0 && quote.oneOff > 0
                      ? <strong className="font-display text-[23px] font-extrabold tabular-nums text-slate-900">{fmt(quote.oneOff)}<span className="ml-1 text-[13px] font-medium text-slate-500">{L(lang, 'une fois', 'one-off')}</span></strong>
                      : <strong className="font-display text-[23px] font-extrabold tabular-nums text-slate-900">{fmt(quote.monthly)}<span className="ml-0.5 text-[13px] font-medium text-slate-500">{L(lang, '/mois', '/mo')}</span></strong>}
                  </div>
                  {((quote.oneOff > 0 && quote.beforeDiscount > 0) || quote.media > 0 || talk > 0 || (extrait && quote.domains.length > 1)) && (
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-[12.5px] leading-snug text-slate-500">
                      {extrait && quote.domains.length > 1 && <span>{L(lang, `${quote.domains.length} services dans votre devis`, `${quote.domains.length} services in your quote`)}</span>}
                      {quote.oneOff > 0 && quote.beforeDiscount > 0 && <span>+ {fmt(quote.oneOff)} <H k="g:once">{L(lang, 'de mise en place', 'set-up')}</H></span>}
                      {quote.media > 0 && <span><H k="media">{L(lang, 'budget média', 'media budget')}</H> {fmt(quote.media)}{L(lang, '/mois en plus', '/mo on top')}</span>}
                      {talk > 0 && <span>{L(lang, `${talk} à discuter`, `${talk} to discuss`)}</span>}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">{st.domains.length ? L(lang, 'Le prix s’affiche dès votre première réponse.', 'The price shows up with your first answer.') : draft.length ? L(lang, 'Continuez pour voir le prix.', 'Continue to see the price.') : L(lang, 'Choisissez un service pour voir le prix.', 'Pick a service to see the price.')}</p>
              )}
            </div>
          </div>
        )}
      </div>

      <aside className="hidden border-l border-slate-200 bg-slate-50 lg:block" onMouseEnter={onGuideEnter} onMouseLeave={onGuideLeave}>
        <div className="sticky top-[88px] flex max-h-[calc(100vh-112px)] flex-col gap-3 overflow-y-auto p-7 [scrollbar-width:thin]">
          <InfoView data={info(status === 'sent' ? 'next' : guideKey, lang, currency)} lang={lang} showEmpty={showEmptyVideoSlots} />
        </div>
      </aside>

      {sheetKey && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={info(sheetKey, lang, currency)?.title}>
          <button type="button" aria-label={L(lang, 'Fermer', 'Close')} className="absolute inset-0 bg-slate-900/40" onClick={() => setSheetKey(null)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85svh] overflow-y-auto rounded-t-3xl bg-white px-5 pb-8 pt-4 shadow-2xl">
            <div className="mb-2 flex justify-end">
              <button type="button" onClick={() => setSheetKey(null)} aria-label={L(lang, 'Fermer', 'Close')} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100"><IconClose /></button>
            </div>
            <InfoView data={info(sheetKey, lang, currency)} lang={lang} showEmpty={showEmptyVideoSlots} />
          </div>
        </div>
      )}
    </div>
  );
}
