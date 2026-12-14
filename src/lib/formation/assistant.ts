/**
 * Les prix de la Formation IA que l'assistant du site a le droit de donner (14/12/2026, décision de
 * Paul : « du moment qu'il s'assure que les prix soient bien à jour »).
 *
 * Une seule source de vérité, la grille (`grille.ts`) : ce bloc est calculé au build et publié dans
 * `/assistant-connaissance.json` (clé `formation` de chaque langue). L'Academy, qui fait répondre
 * le modèle, le lit comme le reste de la connaissance du site et en tire à la fois les faits du
 * modèle et la liste blanche de son contrôle de sortie. Aucun prix n'est recopié dans l'Academy :
 * une grille changée ici est connue de l'assistant au déploiement suivant du site.
 *
 * Le prix par personne est arrondi comme la page l'affiche (`montant` du moteur) : 100 € pour une
 * séance de 1 200 € à 12, 171 € à 7. `npm run test:formation` vérifie le bloc contre la grille et
 * contre le moteur du simulateur.
 */
import { GRILLE, DEVISES, type Devise, type Duree, type Mode } from './grille.ts';

type ParDevise = Record<Devise, number>;

export interface PrixFormationAssistant {
  /** La page de la Formation IA et son simulateur. */
  chemin: string;
  simulateur: string;
  devises: Devise[];
  /** Le prix d'UNE séance, par durée et par mode. En présentiel, le déplacement s'ajoute (sauf à Londres). */
  seances: { duree: Duree; mode: Mode; prix: ParDevise }[];
  /** Le prix est celui de la séance jusqu'à ce nombre de personnes ; au-delà, une majoration s'applique. */
  seanceJusqua: number;
  /** Le prix par personne n'est donné que jusqu'ici : au-delà, le simulateur découpe en groupes. */
  parPersonneJusqua: number;
  /** Le prix par personne d'une séance, `prix[devise][n - 1]` pour n personnes, arrondi comme sur la page. */
  parPersonne: { duree: Duree; mode: Mode; prix: Record<Devise, number[]> }[];
  groupeIdeal: [number, number];
  groupeReference: number;
  majorations: { des: number; pourcent: number }[];
  remises: { des: number; pourcent: number }[];
  /** Ce que comprend chaque séance, tel que la page le liste. */
  compris: string[];
}

/** L'arrondi de `montant()` : aucune décimale dès 10, une de 1 à 10, deux en dessous. */
export function arrondiAffiche(v: number): number {
  const a = Math.abs(v);
  const dec = a >= 10 ? 0 : a >= 1 ? 1 : 2;
  return Number(v.toFixed(dec));
}

const pourcent = (taux: number) => Math.round(taux * 100);

export function prixPourAssistant(lang: 'fr' | 'en', compris: string[]): PrixFormationAssistant {
  const chemin = `/${lang}/services/ai-training`;
  const formats: [Duree, Mode][] = [['3h', 'distance'], ['3h', 'site'], ['jour', 'distance'], ['jour', 'site']];
  const jusqua = GRILLE.groupeIdeal[1];
  return {
    chemin,
    simulateur: `${chemin}#simulateur`,
    devises: [...DEVISES],
    seances: formats.map(([duree, mode]) => ({ duree, mode, prix: { ...GRILLE.durees[duree][mode] } })),
    // La plus petite majoration commence à 21 : jusqu'à 20, le prix est celui de la séance.
    seanceJusqua: Math.min(...GRILLE.majorations.map((m) => m.des)) - 1,
    parPersonneJusqua: jusqua,
    parPersonne: formats.map(([duree, mode]) => ({
      duree,
      mode,
      prix: Object.fromEntries(
        DEVISES.map((d) => [d, Array.from({ length: jusqua }, (_, i) => arrondiAffiche(GRILLE.durees[duree][mode][d] / (i + 1)))])
      ) as Record<Devise, number[]>,
    })),
    groupeIdeal: [GRILLE.groupeIdeal[0], GRILLE.groupeIdeal[1]],
    groupeReference: GRILLE.groupeReference,
    majorations: GRILLE.majorations.map((m) => ({ des: m.des, pourcent: pourcent(m.taux) })),
    remises: GRILLE.remises.map((r) => ({ des: r.des, pourcent: pourcent(r.taux) })),
    compris: [...compris],
  };
}
