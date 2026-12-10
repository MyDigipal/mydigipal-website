// ============================================================
// AI Academy - ce que la page sait de l'application
// ============================================================
//
// La page de vente vit ici, sur mydigipal.com ; l'application vit sur
// academy.mydigipal.com. Elle ne recopie AUCUN chiffre : tout ce qui est
// ci-dessous vient de `GET https://academy.mydigipal.com/api/academy/public/jour30`,
// lu au build (avec un instantané de secours dans `src/data/academy/`) puis
// rafraîchi dans le navigateur. Le jour où un prix, une grille de points ou
// un nombre de leçons change dans l'app, la page change avec.
//
// Le type est la copie exacte de la réponse ; si l'app change sa forme, c'est
// ici qu'on le voit.

export type Locale = 'fr' | 'en';
export type RankKey = 'decouverte' | 'pratique' | 'methode' | 'maitrise' | 'referent';
export type Metal = 'bronze' | 'argent' | 'or' | 'platine';

export interface EtatJour {
  jour: number;
  points: number;
  rank: RankKey;
  progress: number;
  manque: number | null;
  nextRank: RankKey | null;
  serie: number;
  jokers: number;
  metal: Metal | null;
  renard: number;
  trophees: number;
}

export type Devise = 'EUR' | 'GBP' | 'USD';

export interface Offre {
  id: string;
  kind: 'course' | 'upgrade' | 'subscription' | 'service';
  name: string;
  tagline: string;
  /** Le prix en euros. Conservé tel quel : c'est le repli quand `prix` manque. */
  ttc_minor: number;
  /**
   * Le même prix dans les trois devises, servi par l'app depuis le 27/08/2026.
   *
   * Optionnel à dessein : l'instantané de secours de `src/data/academy/` ne le
   * portera qu'après le prochain build, et une page de vente qui casserait
   * parce qu'un champ manque serait un remède pire que le mal.
   */
  prix?: Partial<Record<Devise, number>>;
  /**
   * Le même prix, toutes taxes, au pays de référence de la devise. Présent
   * seulement quand `prix_base` vaut `ht` (12/11/2026) : voir `taxe.ts`.
   */
  prix_ttc?: Partial<Record<Devise, number>>;
  monthly_questions: number | null;
  requires_course: boolean;
}

export const SYMBOLE: Record<Devise, string> = { EUR: '€', GBP: '£', USD: '$' };

/**
 * Le prix d'une offre dans la devise choisie, en centimes.
 *
 * Les prix ne se convertissent JAMAIS ici : chaque marché a sa grille, posée
 * dans le catalogue de l'app, et le dollar y est volontairement plus cher
 * puisqu'aucune TVA n'en est reversée. Cette fonction ne fait que choisir.
 */
export function prixDe(o: { ttc_minor: number; prix?: Partial<Record<Devise, number>> }, devise: Devise): number {
  return o.prix?.[devise] ?? o.ttc_minor;
}

/**
 * Le prix d'entrée de l'Academy, celui qui suit « Dès » ou « À partir de » : la moins chère
 * des deux formules vendues seules, la méthode (`programme`) ou les automatisations
 * (`construire`). L'accueil et la page de vente annonçaient le prix de la méthode, 199 €,
 * alors que les automatisations sont à 170 € (revue du 10/12/2026). `/ai` le calculait déjà
 * ainsi. Undefined si aucune des deux n'est dans les offres.
 */
export function prixEntree(offres: Offre[], devise: Devise): number | undefined {
  const prix = offres
    .filter((o) => o.id === 'programme' || o.id === 'construire')
    .map((o) => prixDe(o, devise));
  return prix.length ? Math.min(...prix) : undefined;
}

export interface Avis {
  note: number;
  nombre: number;
}

export interface Jour30Data {
  lang: Locale;
  generated_at: string;
  /**
   * Leçons et durée de chaque module des deux parcours, par identifiant de
   * module en base (25/09/2026). Absent d'un instantané plus ancien : le
   * programme retombe alors sur le relevé de `academy-v2/modules.ts`.
   */
  modulesDurees?: Record<string, { lecons: number; minutes: number }>;
  faits: {
    /** Le volume du parcours vendu, tous paliers confondus. */
    lessons: number;
    modules: number;
    minutes: number;
    prompts: number;
    /**
     * Ce que le programme seul ouvre, et ce que le complément ajoute.
     *
     * ⚠️ Annoncer `lessons` à un acheteur du programme serait faux : sept
     * modules du parcours sont réservés au complément. Servis par l'app depuis
     * le 28/08/2026, donc optionnels tant que l'instantané de secours date
     * d'avant.
     */
    lessonsProgramme?: number;
    lessonsComplement?: number;
    /** Ce que l'inscription gratuite ouvre (deux modules depuis le 29/08/2026). */
    lessonsGratuit?: number;
    minutesGratuit?: number;
    heuresProgramme?: string;
    heuresComplement?: string;
    lessonsConstruire: number;
    heures: string;
    exercices: number;
    relectures: number;
    trophees: number;
    secrets: number;
  };
  /**
   * Ce que l'apprenante du récit a fait de ses trente jours, servi par l'app
   * depuis le 07/09/2026 et sommé là-bas depuis les gestes du récit.
   *
   * ⚠️ Optionnel : l'instantané de secours ne le portera qu'après le prochain
   * build, et la carte de profil doit disparaître proprement plutôt que de
   * faire tomber la page. Aucun de ces nombres ne s'écrit à la main ici.
   */
  parcours?: {
    depots: number;
    quiz: number;
    pratiques: number;
    relectures: number;
    /** Les sessions de quinze minutes que ses points lui ont gagnées. */
    sessions: number;
    trophees: Array<{ key: string; nom: string; metal: Metal | null }>;
  };
  etats: EtatJour[];
  jeu: {
    rangs: Record<RankKey, string>;
    metaux: Record<Metal, string>;
    trophees: Record<string, string>;
    mention: string;
    points: { lesson: number; submission: number; quiz: number; quiz_perfect_first: number };
    metalPoints: Record<Metal, number>;
    modulesADebloquer: Array<{ module_id: string; unlock_points: number }>;
  };
  craft: Record<string, string>;
  offres: Offre[];
  /**
   * LES DEUX PROGRAMMES ENSEMBLE, servis par l'app depuis le 11/09/2026.
   *
   * ⚠️ La page ADDITIONNAIT `programme` et `construire` pour afficher le prix du
   * lot, à trois endroits. C'était juste tant que le lot valait la somme ; c'est
   * devenu faux le jour où il a porté une remise, et la page aurait annoncé
   * 540 € là où le tunnel encaisse 480 €. Le prix du lot, le prix plein qu'on
   * barre et le coût du second programme viennent donc de l'app, comme tous les
   * autres prix.
   *
   * Optionnel : un instantané de build d'avant ce jour ne le porte pas, et le
   * repli reste l'addition.
   */
  /**
   * La base des prix (12/11/2026). `ht` : tous les `prix` sont hors taxes et la
   * TVA du pays de l'acheteur s'ajoute au paiement. Absent : les prix sont
   * toutes taxes comprises, comme avant. La page lit ce champ avant d'écrire
   * « HT » ou « TVA comprise » : voir `taxe.ts`.
   */
  prix_base?: 'ht';
  /** Le pays de référence de chaque devise et son taux ; `null` quand rien ne s'ajoute. */
  tva?: Partial<Record<Devise, { pays: string; taux: number } | null>>;
  lot?: {
    items: string[];
    prix: Partial<Record<Devise, number>>;
    prix_ttc?: Partial<Record<Devise, number>>;
    plein: Partial<Record<Devise, number>>;
    second: Partial<Record<Devise, { programme: number; construire: number }>>;
  };
  /** Les jours d'accès vendus. Soixante pour tout le monde depuis le 11/09/2026. */
  acces_jours?: number;
  /**
   * Servis par l'app depuis le 15/09/2026, pour que la page cesse de les écrire
   * à la main : la durée de l'essai gratuit, la garantie de l'article 6 des
   * conditions de vente, et les questions d'assistant comprises par mois.
   * Optionnels : un instantané de build plus ancien ne les porte pas.
   */
  essai_heures?: number;
  garantie?: { heures: number; seuil_pct: number };
  /**
   * Les questions d'assistant comprises par mois, par NOMBRE de programmes
   * (Paul, 16/09/2026) : un seul en ouvre 300, quel qu'il soit, les deux en
   * ouvrent 500. Les cles disaient `methode` et `automatisations` jusqu'au
   * 16/09, ce qui annoncait 500 questions pour Les automatisations achetees
   * seules, autant que le lot.
   */
  assistant_questions?: { un: number; deux: number };
  /**
   * ⚠️ NULLE depuis le 11/09/2026 : plus aucune hausse n'est annoncée. Le champ
   * reste pour que les instantanés anciens restent lisibles, mais rien ne doit
   * s'afficher sans le tester.
   */
  hausse: { date: string; ttc_minor: number; prix?: Partial<Record<Devise, number>> } | null;
  /** Les devises proposées par l'app. Absente sur un instantané ancien. */
  devises?: Devise[];
  /**
   * La note publique et le nombre de retours, servis par l'app.
   *
   * Ils étaient écrits en dur six fois dans `copy.ts` : la note arbitrée par
   * Paul vit dans `temoignages.ts` côté app, et le site la lit comme il lit les
   * prix. Optionnelle : un instantané d'avant le 28/08/2026 ne la porte pas.
   */
  avis?: Avis;
  equipe: { paliers: Array<{ seats: number; discount: number }>; devisAPartirDe: number };
  temoignages: Array<{ logo?: string; societe: string; session: string; texte: string; auteur: string; note?: number }>;
  urls: { base: string; checkout: string; login: string; terms: string; privacy: string; legal: string };
}

export const ENDPOINT = 'https://academy.mydigipal.com/api/academy/public/jour30';

/** Les images de l'app copiées dans le site vivent sous /academy. */
export const ASSETS = '/academy';

/**
 * Remplace l'euro des libellés par le symbole de la devise consultée.
 *
 * Les textes de `copy.ts` portent le « € » en dur parce qu'ils datent d'avant
 * le multi-devises. Plutôt que de tripler chaque phrase, on substitue le seul
 * caractère qui change : ce n'est pas une traduction, c'est un symbole.
 */
export function enDevise(texte: string, devise: Devise): string {
  return devise === 'EUR' ? texte : texte.split('€').join(SYMBOLE[devise]);
}

/**
 * Les marques dont aucun verbatim, aucun logo et aucun nom ne doit paraître.
 *
 * Décision de Paul du 01/09/2026, après son call avec OnTrain : Kering et
 * Chanel sortent de la page de vente, et elles seules. J'y avais ajouté Gucci,
 * Yves Saint Laurent et Balenciaga parce qu'elles appartiennent au groupe
 * Kering ; Paul a tranché le contraire le même jour. Les maisons se citent, le
 * groupe non.
 *
 * ⚠️ Ce filtre est une CEINTURE, pas la source. La source est `temoignages.ts`
 * dans l'app, et c'est là qu'ils ont été retirés. Mais la page se construit en
 * lisant l'API en direct : sans ce filtre, l'ordre des deux déploiements
 * décidait de ce qui s'affichait, et un verbatim remis un jour dans l'app
 * reviendrait tout seul sur la page de vente.
 */
export const MARQUES_INTERDITES = ['kering', 'chanel'];

/** Le texte nomme-t-il une marque interdite ? Vaut aussi pour la connaissance de l'assistant du site. */
export const nommeMarqueInterdite = (texte: string | undefined): boolean =>
  MARQUES_INTERDITES.some((m) => (texte || '').toLowerCase().includes(m));

/** Écarter les verbatims des marques interdites, quelle que soit leur source. */
export function temoignagesPublics<T extends { societe?: string; logo?: string }>(liste: T[]): T[] {
  return (liste || []).filter((t) => {
    const ou = `${t.societe || ''} ${t.logo || ''}`.toLowerCase();
    return !MARQUES_INTERDITES.some((m) => ou.includes(m));
  });
}

/**
 * Le repli de la preuve chiffrée, si l'instantané est ancien ou l'app injoignable.
 * La vérité vit dans l'app (`temoignages.ts`) : ne pas la corriger ici. chiffre-libre
 */
export const AVIS_REPLI: Avis = { note: 9.4, nombre: 497 };

/** La note telle qu'elle s'écrit dans la langue lue : 9,4 en français, 9.4 en anglais. */
export function noteLocale(note: number, locale: Locale): string {
  return note.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-GB', { minimumFractionDigits: 1 });
}

/**
 * Le nombre de leçons du PROGRAMME, celui qu'on annonce à qui paie 290 €.
 *
 * ⚠️ `faits.lessons` est le volume du parcours entier, complément inclus :
 * l'annoncer dans une offre serait faux. Le repli sert aux instantanés d'avant
 * le 28/08/2026, qui ne portent pas encore la ventilation.
 */
export function leconsProgramme(d: Jour30Data): number {
  return d.faits.lessonsProgramme ?? d.faits.lessons;
}

/** Ce que le complément ouvre en plus : les modules réservés et le parcours avancé. */
export function leconsComplement(d: Jour30Data): number {
  return d.faits.lessonsComplement ?? d.faits.lessonsConstruire;
}

/**
 * Les leçons offertes par l'inscription gratuite.
 *
 * Le repli vaut les deux modules ouverts le 29/08/2026 ; la vérité vient de
 * l'app, comme le reste. chiffre-libre
 */
export function leconsGratuit(d: Jour30Data): number {
  return d.faits.lessonsGratuit ?? 15;
}
