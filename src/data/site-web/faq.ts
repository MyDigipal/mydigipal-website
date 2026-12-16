/**
 * La FAQ de la page Création de site internet (16/12/2026). Aucun prix publié : chaque site se
 * chiffre sur devis. Le seul délai cité est vérifiable (top-occasions.nc : contrat signé le
 * 16/11/2026, en ligne en décembre 2026).
 */
export function faqSiteWeb(lang: 'fr' | 'en') {
  if (lang === 'fr') {
    return {
      title: 'Questions fréquentes',
      subtitle: 'Ce qu’on nous demande avant de lancer un site.',
      faqs: [
        { question: 'Combien coûte un site ?', answer: 'Il se chiffre sur devis, après un premier échange. Le prix dépend du nombre de gabarits de pages, de ce qui doit être relié (un flux de stock, un simulateur, plusieurs boîtes de réception) et des langues. Le devis détaille chaque partie : construction, contenus, mesure, mise en ligne et passation.' },
        { question: 'Combien de temps faut-il ?', answer: 'Quelques semaines en général. Top’Occasions a été mis en ligne un mois après la signature, flux de stock compris. Le calendrier dépend surtout de la vitesse à laquelle arrivent les contenus et les validations ; c’est vous qui choisissez la date de mise en ligne.' },
        { question: 'Pourquoi WordPress ?', answer: 'Parce que votre équipe sait déjà s’en servir, ou l’apprend en une heure, et qu’il tourne sur presque tous les hébergements. Nous n’utilisons pas de thème acheté : le thème est écrit pour votre site, avec des blocs prévus pour vos contenus. Quand le contenu bouge peu, un site statique est parfois plus simple, et nous le proposons.' },
        { question: 'Pourrons-nous modifier le site nous-mêmes ?', answer: 'Oui, c’est le but. Votre équipe change les textes, les photos, les prix et les pages dans l’éditeur. Vous pouvez aussi le faire avec Claude, l’assistant d’Anthropic, en décrivant ce que vous voulez : nous vous montrons comment à la passation.' },
        { question: 'Où le site est-il hébergé ?', answer: 'Chez vous : sur votre serveur, ou sur un compte d’hébergement à votre nom. Le code, le contenu et les accès vous appartiennent. Si vous n’avez pas d’hébergement, nous vous aidons à en choisir un.' },
        { question: 'Et notre référencement actuel ?', answer: 'Nous le gardons. Avant la mise en ligne, nous relevons les adresses de l’ancien site qui reçoivent des visites ou des liens, et chacune est redirigée vers la bonne page du nouveau. Titres, descriptions, données structurées et plan du site sont posés dès le départ, puis le site est déclaré dans la Search Console.' },
        { question: 'Le tracking est-il compris ?', answer: 'Oui. Google Tag Manager, GA4, le bandeau de consentement et le Consent Mode v2 sont posés avant la mise en ligne. Appels, clics sur un e-mail et formulaires sont mesurés dès le premier jour, et peuvent servir de conversions à vos campagnes.' },
        { question: 'Et après la mise en ligne ?', answer: 'Vous pouvez continuer seuls. Vous pouvez aussi nous confier la maintenance : mises à jour, surveillance de la sécurité chaque semaine et petites évolutions, pour un montant mensuel fixé à l’avance.' },
      ],
    };
  }
  return {
    title: 'Frequently asked questions',
    subtitle: 'What we are asked before starting a website.',
    faqs: [
      { question: 'How much does a website cost?', answer: 'It is quoted after a first conversation. The price depends on the number of page templates, on what needs connecting (a stock feed, a simulator, several inboxes) and on the languages. The quote details each part: build, content, measurement, launch and handover.' },
      { question: 'How long does it take?', answer: 'A few weeks in general. Top’Occasions went live one month after signature, stock feed included. The timeline mostly depends on how fast content and approvals arrive; you choose the launch date.' },
      { question: 'Why WordPress?', answer: 'Because your team already knows how to use it, or learns in an hour, and it runs on almost any hosting. We do not use a bought theme: the theme is written for your website, with blocks designed for your content. When the content rarely changes, a static website is sometimes simpler, and we suggest it.' },
      { question: 'Can we edit the website ourselves?', answer: 'Yes, that is the point. Your team changes texts, photos, prices and pages in the editor. You can also do it with Claude, Anthropic’s assistant, by describing what you want: we show you how at handover.' },
      { question: 'Where is the website hosted?', answer: 'On your side: on your server, or on a hosting account in your name. The code, the content and the access belong to you. If you have no hosting, we help you choose one.' },
      { question: 'What about our current rankings?', answer: 'We keep them. Before launch, we list the old addresses that receive visits or links, and each one is redirected to the right page of the new website. Titles, descriptions, structured data and the sitemap are in place from the start, then the website is submitted in Search Console.' },
      { question: 'Is tracking included?', answer: 'Yes. Google Tag Manager, GA4, the consent banner and Consent Mode v2 are set up before launch. Calls, email clicks and forms are measured from day one, and can be used as conversions for your campaigns.' },
      { question: 'And after launch?', answer: 'You can carry on alone. You can also hand us the maintenance: updates, weekly security checks and small improvements, for a monthly amount agreed in advance.' },
    ],
  };
}
