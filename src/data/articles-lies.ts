// Les articles du blog qu'une page de service propose en fin de page (10/12/2026).
// Clé : `services/<slug>` ou `automotive/<slug>`. Valeur : les slugs des articles, dans
// l'ordre d'affichage, de deux à quatre. Le même slug sert en français et en anglais :
// la section lit `<lang>/<slug>` dans la collection du blog, échoue au build si l'article
// n'existe pas dans la langue, et saute un article encore en brouillon ou daté du futur.
//
// Ce maillage remplace celui du 15/03/2026 (commit 9689f66), écrit en Markdown à la fin
// des fiches anglaises : depuis la refonte des pages, le corps des fiches n'est plus rendu,
// et ces liens n'apparaissaient plus nulle part.
export const ARTICLES_LIES: Record<string, string[]> = {
  'services/seo': [
    'llmo-large-language-model-optimization-guide-2026',
    'geo-vs-seo-2026-rank-chatgpt-perplexity-ai-overviews',
    'technical-seo-b2b-saas-crawl-budget-optimization-2026',
    'semantic-seo-b2b-saas-entity-based-optimization-2026',
  ],
  'services/google-ads': [
    'google-ai-max-ucp-b2b-paid-search-2026',
    'google-ai-mode-ads-visibility-new-search-era',
    'google-brand-search-pmax-ai-overviews-black-friday',
    'google-ads-micro-moments-b2b',
  ],
  'services/paid-social': [
    'meta-andromeda-gem-genrecs-ads-ranking',
    'meta-advantage-shopping-app-campaigns-deprecation-migration',
    'successful-linkedin-strategy',
    'linkedin-thought-leader-ai-roi',
  ],
  'services/emailing': [
    'email-deliverability-2026-b2b-inbox-placement',
    'marketing-automation-roi-measurement-beyond-open-rates',
    'marketing-automation-tools',
  ],
  'services/tracking-reporting': [
    'google-consent-mode-v2',
    'ga4-ai-assistant-channel-measure-chatgpt-gemini-traffic',
    'meta-pixel-on-device-conversion-measurement',
    'multi-touch-attribution-models-complex-b2b-sales-beyond-last-click',
  ],
  'services/b2b-abm': [
    'account-based-marketing-roi-measuring-success-b2b-tech',
    'micro-abm-mid-market-scaling-tactics',
    'abm-content-syndication-networks-quality-vs-quantity-lead-generation',
    'intent-signal-orchestration-connecting-sales-marketing-b2b-saas',
  ],
  'services/ai-solutions': [
    'mcp-for-marketers-connect-claude-marketing-stack',
    'ai-agents-n8n-automation',
    'multi-agent-ai-systems-autonomous-marketing-team-2026',
    'claude-skills-marketing-reusable-ai-workflows',
  ],
  'services/ai-training': [
    'how-to-train-teams-on-ai',
    'claude-cowork-vs-claude-code-b2b-marketing-teams',
    'claude-skills-marketing-teams-build-once-scale-forever',
  ],
  'services/ai-content': [
    'how-to-rank-on-chatgpt',
    'topical-authority-clusters-b2b-saas-2026-content-architecture',
    'gpt-5-5-instant-hallucinations-trust-ai-content',
  ],
  'services/creative-design': [
    'linkedin-video-creator-ads-ctv-b2b-budgets',
    'meta-end-to-end-ai-andromeda-marketer-role-2026',
  ],
  'automotive/google-ads': [
    'google-vehicle-ads-2026',
    'performance-max-automobile-2026',
    'google-ads-electric-vehicle-marketing-targeting-tomorrows-drivers',
    'cross-channel-attribution-automotive-showroom-visits-digital',
  ],
  'automotive/paid-social': [
    'dealership-paid-social-strategy-2026-meta-tiktok-inventory',
    'automotive-remarketing-pixels-cookieless-world-privacy-first-retargeting',
    'ai-video-personalization-automotive-test-drive-campaigns',
  ],
  'automotive/dynamic-ads': [
    'facebook-dynamic-ads-automotive',
    'google-vehicle-ads-pricing-transparency-dealers',
    'certified-pre-owned-marketing-dealerships',
  ],
};
