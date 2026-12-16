import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { OUTILS_PUBLIES } from '@/components/academy-tools';

/**
 * llms.txt genere au build, comme sitemap.xml.
 *
 * Il etait un fichier statique dans public/, donc il datait du jour ou quelqu'un
 * y avait pense pour la derniere fois : le 7 janvier 2026, sans l'AI Academy ni
 * rien de ce qui a ete publie depuis. Tout ce qui vient des collections de
 * contenu (services, etudes de cas, articles) est desormais lu a chaque build.
 *
 * Ce qui ne se deduit d'aucune collection - la presentation, l'equipe, les
 * coordonnees - reste ecrit a la main ci-dessous, et ne perime pas au rythme des
 * publications.
 */

const site = 'https://mydigipal.com';

const PRESENTATION = `# MyDigipal

> Agence de marketing digital augmentée par l'IA, pour le B2B et l'automobile.
> AI-powered digital marketing agency for B2B and automotive brands.

MyDigipal accompagne des marques B2B tech et des groupes automobiles sur
l'acquisition payante, le SEO, l'emailing, l'ABM, la mesure, et l'adoption de
l'IA par les équipes marketing. Le site est bilingue : chaque page existe en
anglais sous /en et en français sous /fr.`;

const REPERES = `## Repères

- Bureaux à Paris, France
- Interventions en anglais et en français
- Site bilingue : /en et /fr, mêmes contenus`;

const CONTACT = `## Contact

- Site : ${site}
- Formulaire : ${site}/en/contact et ${site}/fr/contact
- LinkedIn : https://linkedin.com/company/mydigipal`;

/** Coupe une description a la premiere phrase, pour garder une ligne lisible. */
function resume(texte: string, max = 160): string {
  const propre = texte.replace(/\s+/g, ' ').trim();
  if (propre.length <= max) return propre;
  const coupe = propre.slice(0, max);
  const point = coupe.lastIndexOf('. ');
  return (point > 60 ? coupe.slice(0, point + 1) : coupe.trimEnd() + '...');
}

export const GET: APIRoute = async () => {
  const blocs: string[] = [PRESENTATION];

  // --- Services : une ligne par page de service, depuis la collection EN ---
  try {
    const services = await getCollection('services', ({ id }) => id.startsWith('en/'));
    if (services.length) {
      const lignes = services
        .map((s) => {
          const slug = s.id.replace('en/', '');
          return `- [${s.data.title}](${site}/en/services/${slug}) : ${resume(s.data.description)}`;
        })
        .concat(
          // Route statique sans fiche MDX (20/10/2026).
          `- [Creative design](${site}/en/services/creative-design) : ad banners (LinkedIn, Google, Display), document ads and 15 to 30-second videos, produced with AI and checked by our creatives.`,
          `- [Website creation](${site}/en/services/website-creation) : custom WordPress websites, fast, well referenced, tracked in GA4 from launch day and editable by the client's team; examples: nissan.nc, top-occasions.nc.`,
        )
        .sort();
      blocs.push(`## Services\n\n${lignes.join('\n')}`);
    }
  } catch {
    // collection absente : on n'ecrit pas la section plutot que d'ecrire du vide
  }

  // --- AI Academy : page de vente de la formation en ligne ---
  // Les pages outils sont listees depuis le catalogue : une page non publiee
  // ne doit etre annoncee nulle part, pas plus ici que dans le sitemap.
  const pagesOutils = OUTILS_PUBLIES.flatMap((o) => [
    `- [${o.nom}](${site}/en/academy/${o.slug}) : apprendre l'IA avec ${o.nom}, en anglais.`,
    `- [${o.nom}](${site}/fr/academy/${o.slug}) : apprendre l'IA avec ${o.nom}, en français.`,
  ]);
  blocs.push(`## AI Academy

Formation IA en ligne, 90 jours d'acces, pour les equipes marketing.

- [AI Academy](${site}/en/academy) : la formation en ligne, en anglais.
- [AI Academy](${site}/fr/academy) : la formation en ligne, en français.
${pagesOutils.join('\n')}
- L'application vit sur https://academy.mydigipal.com`);

  // --- Automobile : les pages métier pour les concessions et groupes de distribution ---
  try {
    const pages = await getCollection('automotive', ({ id }) => id.startsWith('en/'));
    if (pages.length) {
      const lignes = pages
        .map((p) => {
          const slug = p.id.replace('en/', '').replace(/\.mdx?$/, '');
          return `- [${p.data.title}](${site}/en/automotive/${slug}) : ${resume(p.data.description)} En français : ${site}/fr/automotive/${slug}.`;
        })
        .sort();
      blocs.push(`## Automobile

MyDigipal travaille pour des concessions et des groupes de distribution automobile, en France
métropolitaine et en Guyane : Google Ads, Meta, annonces de stock (Vehicle Ads et
catalogues), suivi des leads jusqu'à la vente.

- [Automotive marketing](${site}/en/automotive) : vue d'ensemble de l'offre automobile.
- [Audit](${site}/en/automotive/audit) : audit gratuit (publicité Google et Meta de l'année, SEO du site, actions recommandées), rendu sous 24 heures.
${lignes.join('\n')}`);
    }
  } catch {
    /* idem */
  }

  // --- Etudes de cas ---
  try {
    const cas = await getCollection('case-studies', ({ id }) => id.startsWith('en/'));
    if (cas.length) {
      const lignes = cas
        .map((c) => {
          const slug = c.id.replace('en/', '');
          // Les chiffres d'une étude sont ce qu'un assistant peut citer : on les donne avec la page
          // qui les prouve. `chiffres` (série d'octobre 2026) d'abord, sinon les `kpis` de la fiche.
          const chiffres = (c.data.chiffres ?? []).map((x) => `${x.valeur} ${x.texte}`);
          const kpis = c.data.kpis.map((k) => `${k.value} ${k.label.toLowerCase()}`);
          const faits = (chiffres.length ? chiffres : kpis).slice(0, 3).join(' ; ');
          return `- [${c.data.client} - ${c.data.title}](${site}/en/case-studies/${slug}) : ${resume(c.data.description)}${faits ? ` Chiffres : ${faits}.` : ''}`;
        })
        .sort();
      blocs.push(
        `## Études de cas\n\nRésultats de clients réels, chacun prouvé sur sa page (version française sous ${site}/fr/case-studies/).\n\n${lignes.join('\n')}`
      );
    }
  } catch {
    /* idem */
  }

  // --- Articles recents, hors brouillons ---
  try {
    const articles = (await getCollection('blog', ({ id, data }) => id.startsWith('en/') && !data.draft))
      .sort((a, b) => b.data.date.getTime() - a.data.date.getTime())
      .slice(0, 20);
    if (articles.length) {
      const lignes = articles.map((a) => {
        const slug = a.id.replace('en/', '');
        const jour = a.data.date.toISOString().split('T')[0];
        return `- [${a.data.title}](${site}/en/blog/${slug}) (${jour}) : ${resume(a.data.description)}`;
      });
      blocs.push(
        `## Articles récents\n\nLes vingt derniers, sur ${site}/en/blog et ${site}/fr/blog.\n\n${lignes.join('\n')}`
      );
    }
  } catch {
    /* idem */
  }

  // --- Outils publics ---
  blocs.push(`## Outils

- [Calculateur de budget marketing](${site}/en/calculator) : configure un budget
  par domaine (SEO, Google Ads, paid social, emailing, IA, mesure) et renvoie une
  estimation chiffrée. Version française sur ${site}/fr/calculator.`);

  blocs.push(REPERES, CONTACT);

  const genere = new Date().toISOString().split('T')[0];
  const corps = `${blocs.join('\n\n')}\n\n---\n\nGénéré automatiquement au build. Dernière génération : ${genere}.\n`;

  return new Response(corps, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=3600',
    },
  });
};
