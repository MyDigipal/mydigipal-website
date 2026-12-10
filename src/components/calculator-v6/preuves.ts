/**
 * La preuve à côté du prix (10/12/2026) : un résultat d'une étude de cas comparable, choisi
 * selon le profil du devis. Seules les études dont le client a validé la citation
 * (`citation.validee` dans la collection `case-studies`) peuvent servir : la page du
 * calculateur les lit au build et les passe au calculateur, qui choisit ici.
 *
 * Aujourd'hui trois études sont validées, toutes en B2B tech (Symbl.ai, Genesys, Quantum
 * Metric). Une preuve ne s'affiche donc que si le devis a un profil B2B : LinkedIn parmi les
 * réseaux, ou « B2B / SaaS » répondu dans « Aidez-moi à choisir ». Un devis d'une concession
 * n'en reçoit aucune tant qu'aucune étude automobile n'est validée : mieux vaut rien qu'un
 * résultat qui ne lui ressemble pas.
 */
import { channelsOf, type QuoteState } from './engine';

export interface Preuve {
  slug: string;
  client: string;
  logo?: string;
  /** Les deux premiers chiffres de l'étude, tels qu'ils sont écrits dans la fiche. */
  chiffres: { valeur: string; texte: string }[];
  lien: string;
}

export function choisirPreuve(st: QuoteState, preuves: Preuve[] | undefined, industrie?: string | null): Preuve | null {
  if (!preuves?.length || !st.domains.length) return null;
  const linkedin = st.domains.includes('paid-social') && channelsOf(st.answers).includes('linkedin');
  const b2b = linkedin || industrie === 'b2b-saas';
  if (!b2b) return null;
  const par = (slug: string) => preuves.find((p) => p.slug === slug) ?? null;
  // LinkedIn : le coût par lead de Quantum Metric dès la première campagne LinkedIn.
  if (linkedin) return par('quantum-metrics') ?? par('genesys') ?? par('symbl-ai');
  return par('symbl-ai') ?? par('quantum-metrics') ?? par('genesys');
}
