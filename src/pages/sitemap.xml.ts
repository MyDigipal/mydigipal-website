import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { OUTILS_PUBLIES } from '@/components/academy-tools';
import { ARTICLES_PAR_PAGE, articlesPublies } from '@/lib/blog-pages';

const site = 'https://mydigipal.com';
const languages = ['en', 'fr'];

interface ImageInfo {
  loc: string;
  caption?: string;
  title?: string;
}

interface SitemapUrl {
  loc: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
  alternates?: { lang: string; href: string }[];
  images?: ImageInfo[];
}

export const GET: APIRoute = async () => {
  const urls: SitemapUrl[] = [];
  const today = new Date().toISOString().split('T')[0];

  // Helper to add bilingual pages
  const addBilingualPage = (
    path: string,
    priority: number,
    changefreq: SitemapUrl['changefreq'] = 'weekly',
    images?: ImageInfo[]
  ) => {
    for (const lang of languages) {
      const fullPath = `/${lang}${path}`;
      urls.push({
        loc: `${site}${fullPath}`,
        lastmod: today,
        changefreq,
        priority,
        alternates: [
          // x-default for search engines (points to English version)
          { lang: 'x-default', href: `${site}/en${path}` },
          // All language versions
          ...languages.map((l) => ({
            lang: l,
            href: `${site}/${l}${path}`,
          })),
        ],
        images: lang === 'en' ? images : undefined, // Only add images once (on EN version)
      });
    }
  };

  // ==================
  // STATIC PAGES
  // ==================

  // Homepage (highest priority)
  addBilingualPage('', 1.0, 'daily');

  // Contact
  addBilingualPage('/contact', 0.8, 'monthly');

  // Calculator
  addBilingualPage('/calculator', 0.9, 'monthly');
  addBilingualPage('/academy', 0.9, 'weekly');
  // Les pages outils de l'Academy. Seules les publiees : une URL au sitemap
  // sans page generee fait echouer scripts/check-seo.mjs, et c'est voulu.
  for (const outil of OUTILS_PUBLIES) {
    addBilingualPage(`/academy/${outil.slug}`, 0.8, 'monthly');
  }

  // Blog index
  addBilingualPage('/blog', 0.9, 'daily');

  // Les pages 2 et suivantes de l'index du blog (douze articles par page, 30/09/2026), langue
  // par langue : le nombre d'articles publiés peut différer d'une langue à l'autre, et une URL
  // annoncée sans page générée fait échouer scripts/check-seo.mjs.
  for (const lang of languages) {
    const pages = Math.ceil((await articlesPublies(lang)).length / ARTICLES_PAR_PAGE);
    for (let p = 2; p <= pages; p++) {
      urls.push({ loc: `${site}/${lang}/blog/page/${p}`, lastmod: today, changefreq: 'daily', priority: 0.5 });
    }
  }

  // Case studies index
  addBilingualPage('/case-studies', 0.8, 'weekly');

  // Services index
  addBilingualPage('/services', 0.9, 'weekly');
  // Creative design (20/10/2026) : route statique, sans fiche dans la collection des services.
  addBilingualPage('/services/creative-design', 0.8, 'monthly');
  // Création de site internet (16/12/2026) : route statique, sans fiche non plus.
  addBilingualPage('/services/website-creation', 0.8, 'monthly');

  // AI Services hub
  addBilingualPage('/ai', 0.9, 'weekly');

  // Automotive hub
  addBilingualPage('/automotive', 0.9, 'weekly');
  // La page de l'audit gratuit (08/10/2026), « Audit Flash » dans le menu Automobile.
  addBilingualPage('/automotive/audit', 0.7, 'monthly');

  // Legal pages
  addBilingualPage('/privacy-policy', 0.3, 'yearly');
  addBilingualPage('/terms-of-service', 0.3, 'yearly');

  // Careers index (bilingual)
  addBilingualPage('/careers', 0.6, 'weekly');

  // ==================
  // SERVICES (from content collection)
  // ==================
  try {
    const services = await getCollection('services', ({ id }) => id.startsWith('en/'));
    for (const service of services) {
      const slug = service.id.replace('en/', '');
      const images: ImageInfo[] = [];

      if (service.data.hero?.image) {
        const imgUrl = service.data.hero.image.startsWith('http')
          ? service.data.hero.image
          : `${site}${service.data.hero.image}`;
        images.push({
          loc: imgUrl,
          caption: service.data.title,
          title: service.data.title
        });
      }

      addBilingualPage(`/services/${slug}`, 0.8, 'monthly', images.length > 0 ? images : undefined);
    }
  } catch (e) {
    // Services collection might not exist
  }

  // ==================
  // BLOG POSTS (from content collection)
  // ==================
  try {
    // draft:true = article non publie : [slug].astro ne genere pas sa page,
    // donc l'annoncer dans le sitemap revient a soumettre un 404 a Google.
    const posts = await getCollection('blog', ({ id, data }) => id.startsWith('en/') && !data.draft);
    for (const post of posts) {
      const slug = post.id.replace('en/', '');
      const images: ImageInfo[] = [];

      if (post.data.image) {
        const imgUrl = post.data.image.startsWith('http')
          ? post.data.image
          : `${site}${post.data.image}`;
        images.push({
          loc: imgUrl,
          caption: post.data.title,
          title: post.data.title
        });
      }

      addBilingualPage(`/blog/${slug}`, 0.7, 'monthly', images.length > 0 ? images : undefined);
    }
  } catch (e) {
    // Blog collection might not exist
  }

  // ==================
  // CASE STUDIES (from content collection)
  // ==================
  try {
    const caseStudies = await getCollection('case-studies', ({ id }) => id.startsWith('en/'));
    for (const study of caseStudies) {
      const slug = study.id.replace('en/', '');
      const images: ImageInfo[] = [];

      if (study.data.image) {
        const imgUrl = study.data.image.startsWith('http')
          ? study.data.image
          : `${site}${study.data.image}`;
        images.push({
          loc: imgUrl,
          caption: `${study.data.client} - ${study.data.title}`,
          title: study.data.client
        });
      }

      if (study.data.logo) {
        const logoUrl = study.data.logo.startsWith('http')
          ? study.data.logo
          : `${site}${study.data.logo}`;
        images.push({
          loc: logoUrl,
          caption: `${study.data.client} logo`,
          title: `${study.data.client} logo`
        });
      }

      addBilingualPage(`/case-studies/${slug}`, 0.7, 'monthly', images.length > 0 ? images : undefined);
    }
  } catch (e) {
    // Case studies collection might not exist
  }

  // ==================
  // AUTOMOTIVE PAGES (from content collection)
  // ==================
  try {
    const automotive = await getCollection('automotive', ({ id }) => id.startsWith('en/'));
    for (const page of automotive) {
      const slug = page.id.replace('en/', '');
      addBilingualPage(`/automotive/${slug}`, 0.8, 'monthly');
    }
  } catch (e) {
    // Automotive collection might not exist
  }

  // ==================
  // JOB POSTINGS (from content collection)
  // Emitted per available language only, so a mono-lingual role never
  // produces a hreflang alternate pointing at a non-existent translation.
  // ==================
  try {
    const jobs = await getCollection('jobs', (j) => j.data.status === 'open');
    // Group open roles by slug -> list of languages that actually exist
    const langsBySlug = new Map<string, string[]>();
    for (const job of jobs) {
      const slug = job.id.replace(/^(en|fr)\//, '').replace(/\.mdx?$/, '');
      const arr = langsBySlug.get(slug) ?? [];
      if (!arr.includes(job.data.lang)) arr.push(job.data.lang);
      langsBySlug.set(slug, arr);
    }
    for (const [slug, langs] of langsBySlug) {
      for (const l of langs) {
        urls.push({
          loc: `${site}/${l}/careers/${slug}`,
          lastmod: today,
          changefreq: 'weekly',
          priority: 0.5,
          alternates: [
            ...(langs.includes('en')
              ? [{ lang: 'x-default', href: `${site}/en/careers/${slug}` }]
              : []),
            ...langs.map((al) => ({ lang: al, href: `${site}/${al}/careers/${slug}` })),
          ],
        });
      }
    }
  } catch (e) {
    // Jobs collection might not exist
  }

  // ==================
  // GENERATE XML
  // ==================
  const escapeXml = (str: string): string => {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  };

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xhtml="http://www.w3.org/1999/xhtml"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
>
${urls
  .map(
    (url) => `  <url>
    <loc>${url.loc}</loc>
    <lastmod>${url.lastmod}</lastmod>
    <changefreq>${url.changefreq}</changefreq>
    <priority>${url.priority?.toFixed(1)}</priority>${
      url.alternates
        ? url.alternates
            .map(
              (alt) => `
    <xhtml:link rel="alternate" hreflang="${alt.lang}" href="${alt.href}" />`
            )
            .join('')
        : ''
    }${
      url.images
        ? url.images
            .map(
              (img) => `
    <image:image>
      <image:loc>${escapeXml(img.loc)}</image:loc>${img.caption ? `
      <image:caption>${escapeXml(img.caption)}</image:caption>` : ''}${img.title ? `
      <image:title>${escapeXml(img.title)}</image:title>` : ''}
    </image:image>`
            )
            .join('')
        : ''
    }
  </url>`
  )
  .join('\n')}
</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
