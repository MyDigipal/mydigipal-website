# MyDigipal Website - Site Astro + Calculateur React

## 1. Vue d'ensemble

| Clé | Valeur |
|-----|--------|
| Stack | Astro 6.2.2 + Tailwind 4.2.4 + React islands |
| Calculateur | `/en/calculator` et `/fr/calculator` : la v6 depuis le 22/09/2026 (section 3) |
| Envoi du devis | `POST https://academy.mydigipal.com/api/site/devis` (CRM + les deux mails + Google Chat) |
| Build | `npm run build` (~14s, 200 pages) |
| Hosting | **Render** (auto-deploy GitHub via `render.yaml`) - Cloudflare = DNS proxy/CDN devant uniquement |
| Déploiement | `git push origin main` → Render webhook → build → publish (~2-3 min) |

### PIÈGE : supprimer un fichier ne le retire pas du site
Render publie de façon **incrémentale** et ne supprime pas les fichiers disparus
du build. Vérifié le 01/09/2026 : quatre HTML sortis de `public/`, commit poussé,
déploiement live, et ils répondaient toujours 200 **sur l'origine Render**, pas
seulement dans le cache Cloudflare.

Remède : redéployer en vidant le cache de build. `mcp__mcp-gateway__render_deploy`
avec `clearCache: "clear"` sur `srv-d53carkhg0os738p2q50` (404 en 90 secondes), ou
dans le dashboard **Manual Deploy** → **Clear build cache & deploy**. Le tool MCP
renvoie `Unexpected end of JSON input` alors qu'il a bien créé le déploiement : ne
pas relancer, vérifier avec `render_list_deploys` (il porte `trigger: "api"`).

### Tailwind 4 setup
- Theme tokens en CSS-natif via `@theme {}` dans `src/styles/global.css` (drop legacy `tailwind.config.mjs`)
- Vite plugin direct (`@tailwindcss/vite`), pas d'intégration `@astrojs/tailwind` (deprecated en T4)
- Pour les `<style>` Astro scopés qui utilisent `@apply` : ajouter `@reference "<path>/global.css"` au début du bloc
- Pour les classes custom : ne PAS faire `@apply <custom>` dans une autre classe (cassé en T4) - inliner les utilities

### Astro 6 Content Layer API
- `src/content.config.ts` (top-level), pas `src/content/config.ts`
- Chaque collection : `loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/X' })`
- Utiliser `entry.id` (pas `entry.slug`), `render(entry)` (pas `entry.render()`)
- Le `type: 'content'` des anciennes collections n'est plus accepté : chaque collection déclare son `loader`.
- Pièges détaillés de la migration Tailwind 4 / Astro 6 (ancien skill retiré le 10/10/2026, recopié mot pour mot) : `docs/anciens-skills-retires-2026-10-10.md`.

### Convention images blog
- Frontmatter `image:` toujours en path local : `image: '/images/Blog Thumbnails/<slug>.jpg'`
- **Jamais d'URLs absolues `raw.githubusercontent.com`** (passe à côté des optim + latence)
- Default extension : `.jpg` (quality 85, ratio 1200×630). PNG seulement pour logos avec vraie alpha.
- **Le fichier d'origine n'est plus servi à l'écran** (04/10/2026, LCP mobile des articles à
  2,8 s dans la Search Console) : `scripts/vignettes-blog.mjs` sort chaque image citée par un
  article (`image:`, `videoPoster:`) en AVIF et WebP de 480, 800 et 1 200 px dans
  `public/images/blog-opt/`, avec le manifeste `src/data/blog/vignettes.json`. Il tourne en tête
  de `build` et `build:tina` et ne réencode que les images nouvelles ou changées. On affiche
  par `ui/VignetteBlog.astro` (ou `vignette()` / `vignetteFixe()` de `lib/vignettes-blog.ts`),
  jamais par un `<img src={post.data.image}>`. L'og:image et le JSON-LD gardent l'original.
- Le balisage `VideoObject` (`ui/VideoEmbed.astro`) exige une vignette : le build s'arrête
  sans `poster` ni `schemaThumbnail`, et les URL partent en absolu (alerte Search Console
  « Missing field thumbnailUrl », 04/10/2026).

### Convention CSS coexistence Tailwind
- Les sélecteurs CSS globaux (`[data-*]`, `.classes`) ne doivent PAS définir `display` sur des éléments qui utilisent une utility responsive Tailwind (ex: `hidden lg:flex`)
- Sinon ça écrase la utility et casse le responsive (cas réel : menu mobile cassé par `[data-nav-pill] { display: inline-flex }`)

## 2. SEO - Règles obligatoires

### Balises title
- La balise `<title>` est construite automatiquement : `{titre frontmatter} | MyDigipal` (12 caractères pour le suffixe « | MyDigipal », vérifié le 06/10/2026)
- Le titre total doit faire entre **50 et 60 caractères** (donc `seo.title` entre 38 et 48 caractères)
- Ne JAMAIS inclure "| MyDigipal" dans le titre frontmatter (ajouté par BaseLayout.astro)
- Si le titre d'affichage doit être plus long, utiliser le champ `seo.title` pour le titre court SEO

### Meta descriptions
- **145-160 caractères**, inclure mots-clés principaux et appel à l'action
- Utiliser `seo.description` si la description d'affichage est trop longue

### Frontmatter blog - Champs SEO optionnels
```yaml
seo:
  title: "Titre court SEO 37-47 car."
  description: "Description 145-160 car."
  image: "/images/og-image.png"
```

### Liens internes
- Toujours pointer vers l'URL finale, jamais vers une URL qui redirige
- Pas de trailing slash (config Astro : `trailingSlash: 'never'`)
- Image blog : 1200x630px

### La série automobile d'octobre 2026 (gabarit en plans, direction C)
Quatorze études en ligne depuis le 06/10/2026, en français et en anglais : six **portraits**
(`guyane-automobile`, `groupe-theobald`, `ggp-auto`, `groupe-vulcain`, `groupe-lancien`, `autodif`)
et huit **dossiers** (`facebook-lead-ads`, `open-days`, `vehicle-catalogue-ads`,
`dealership-tracking`, `lead-to-sale`, `dealer-dashboard`, `google-ads-car-dealers`,
`dealership-calls`). Les sept études d'origine restent en ligne (décision de Paul).
- Une fiche qui porte `format: portrait | dossier` est rendue par
  `components/etudes/EtudeC.astro` ; les autres gardent l'ancien gabarit de `[slug].astro`.
  Tout est donnée dans le frontmatter (`chiffres`, `plans`, `citation`, `retenir`, `reglages`,
  `faq`, `liees`) ; le texte accepte seulement `**gras**` et `[lien](/adresse)`
  (`lib/texte-etude.ts`).
- Un plan = un fond (`blanc`, `brume`, `encre`), un titre, et une scène, un **récit collé**
  (texte à gauche, scène collée à droite qui change par chapitre, emprunté à la direction A),
  des cartes ou des chiffres. Jamais deux encres collées : la citation passe sur la brume si le
  dernier plan est d'encre.
- Les scènes viennent du labo motion (`_shared/motion-lib/labo/essais/`), copiées dans
  `public/motion/` avec `noindex` et `/motion/lecteur.js` ; `SceneEtude.astro` les charge en
  iframe à l'approche, les joue à l'écran et les pose sur leur image de repos (`repos`) sinon.
  Une scène modifiée au labo se recopie à la main dans `public/motion/`. Au téléphone, lien
  « Voir en grand » ; les versions 4:5 restent à faire.
- Vignettes : `public/images/Case study thumbnail/<slug>.webp`, tirées des scènes.
- Les citations sont écrites par nous (`validee: false`), affichées tout de suite, à faire
  valider par chaque client ; la liste est dans le pilotage du chantier
  (https://claude.ai/artifact/DUTLEBuVoapkFAqx7MDwrg).
- **Versions anglaises** (07/10/2026) : chaque scène existe dans `public/motion/en/`, produite
  par `_shared/motion-lib/labo/build_en.py` ; `SceneEtude` la charge sur les pages anglaises, et
  les fiches anglaises ont leur vignette `<slug>-en.webp`.
- **DMD** (`dmd-group`, 07/10/2026) est devenu un portrait, à la même adresse. ⚠️ Ses `kpis` sont
  lus ailleurs PAR POSITION : 0 conversions (accueil, index des services), 1 formulaire intégré
  (Paid Social auto), 2 Performance Max (hero Google Ads, libellé anglais vérifié), 3 trafic SEO
  (page SEO), 4 annonces catalogue (Dynamic Ads). Ne pas réordonner.
- **Servion** (`servion`, 07/10/2026) : premier portrait B2B au gabarit en plans, avec trois scènes
  neuves (`campagne-hub`, `article-ton`, `points-conversion`), titres FR ou EN selon l'adresse
  (`/motion/en/`), interfaces en anglais. `campagne-hub` se modifie dans
  `labo/campagne-hub.src.html` puis `python build_campagne_hub.py` (copie aussi vers le site).
- **La page d'index** (`case-studies/index.astro`, 07/10/2026) : plus d'étude à la une ; le
  visiteur choisit la vue (problème, entreprise, secteur), retenue en `#par-groupe` /
  `#par-secteur` et dans le navigateur, mesurée par l'événement `case_studies_view`. Le
  classement est dans `src/data/etudes-classement.ts` ; le build s'arrête si une étude n'y
  figure pas, donc **toute nouvelle étude s'y range** (un problème, un groupe ou `DOSSIERS`).
- ⚠️ Le suffixe du titre « | MyDigipal » fait **12** caractères (et non 13) : `seo.title`
  entre 38 et 48. Et `&` compte pour cinq caractères (`&amp;`) dans le contrôle SEO.

### Case studies : le client est déjà préfixé
Le template `[slug].astro` construit le title avec `client - titre`. Ne PAS répéter
le nom du client dans `seo.title`, sinon Google affiche "Quantum Metrics - Quantum
Metrics: ...". Six fiches sur huit étaient dans ce cas avant le 04/08/2026. Le
template lit `seo.title` / `seo.description` en priorité, avec fallback sur le
champ `title` racine (qui sert au H1 et ne doit pas bouger).

### Le build refuse une faute SEO (depuis le 01/09/2026)
`scripts/check-seo.mjs` tourne à la fin de `npm run build` **et** de `build:tina`
(c'est ce dernier que Render exécute). Il lit le `dist/` et **casse le build** sur :
une URL du sitemap sans page générée, un document servi depuis `/images` ou
`/videos`, un llms.txt vide, un robots.txt sans sitemap déclaré, un titre hors
50-60, une description hors 145-160, un doublon de titre ou de description, une
page sans H1. Il ignore `/admin`, `/test`, `/404`, `*/merci` et tout ce qui porte
`noindex`.

Donc une méta hors norme se voit **avant le commit**, plus à l'audit suivant.
Déploiement urgent malgré une faute : `SEO_CHECK=warn npm run build`.
`node scripts/audit-metas.py` reste disponible pour une passe manuelle.

### llms.txt est généré, pas écrit
`src/pages/llms.txt.ts`, sur le modèle de `sitemap.xml.ts` : les services, les
études de cas et les 20 derniers articles viennent des collections à chaque build.
Il n'y a plus de `public/llms.txt` (deux fichiers pour une même route, c'est le
retour du problème). Ce qui ne se déduit d'aucune collection - présentation,
Academy, coordonnées - est écrit en dur dans ce fichier et se modifie là.
`robots.txt` reste statique dans `public/` : son contenu ne dépend pas du contenu.

### Aucun document client dans `public/`
Quatre bilans Google Ads clients y ont été servis publiquement jusqu'au 31/08/2026.
Ils vivent dans `docs/client-reports/`, hors du build. `check-seo.mjs` échoue si un
HTML réapparaît sous `/images` ou `/videos`.

### Le formulaire de contact aussi est sorti de n8n (23/09/2026)
`/{lang}/contact` poste sur `https://academy.mydigipal.com/api/site/contact` : le
contact entre dans `prospection.contacts` (source `contact-form`), les deux courriels
partent (gabarits refaits dans `mydigipal-academy/src/lib/site/contact-mails.ts`) et
la bulle « Website Chat » annonce le lead.
⚠️ `website` est un CHAMP VISIBLE de ce formulaire (« Site web »), jamais un piège
anti-robot : le traiter comme tel rejetterait en silence les leads qui le remplissent.
⚠️ La provenance de la visite est relevée par `BaseLayout.astro` sur TOUTES les pages
depuis cette date (clé `academy_provenance`) ; avant, elle ne l'était que sur les pages
Academy, donc le devis partait sans provenance depuis le reste du site.

### Redirections
Elles ne se configurent PAS dans `render.yaml` : le service Render n'est rattaché à
aucun Blueprint (son buildCommand réel diffère de celui du fichier). Elles se
saisissent dans le dashboard Render, onglet Redirects and Rewrites.

## 3. Le calculateur v6 (en ligne sur `/{lang}/calculator` depuis le 22/09/2026)

Pilotage : `docs/calculator/refonte-2026-09/calculateur-en-etapes.html` (artifact
MxYDYDkDtsgygVRL6wgNjT). Mémoire détaillée : `calculator_refonte_etapes_sept2026.md`.

- **Code** : `src/components/calculator-v6/` (`CalculatorV6.tsx`, `engine.ts`, `content.ts`,
  `videos.ts`). Il réutilise les grilles de prix de `components/calculator/data/`.
- **Un seul calcul** : `devis(état)` dans `engine.ts`. L'écran, la page de résultat, l'envoi
  au webhook et GA4 lisent tous ce résultat (fin du bug 1 750 € contre 1 400 €).
- **Parcours** : une question à la fois sur téléphone, guide à droite sur ordinateur, aucune
  avance automatique (le même bouton « Continuer » partout), page de résultat pleine largeur
  avec l'audit et « Nous contacter » (plus de prise de rendez-vous depuis le 25/09/2026).
- **Le style de la nouvelle accueil depuis le 25/09/2026** : bleu du logo (`marque`) à la
  place de `primary-*`, boutons en pilule, titres en graisse 800 serrés, sur-titres en gris
  (le bleu reste aux actions et aux prix), bloc sur toute la largeur du conteneur. ⚠️ **Plus
  de hauteur fixe ni de défilement à l'intérieur du bloc** (Paul : la barre de défilement
  « c'est pas très beau ») : c'est la page qui défile, la barre du prix est collée en bas
  de l'écran (`sticky bottom-0`) et le guide de droite en haut (`sticky top-[88px]`).
  Ne pas remettre de `lg:h-[...]` ni d'`overflow-y-auto` sur le corps. Captures :
  `docs/calculator/refonte-2026-09/captures-style-accueil/`.
- **Entrées** : `?service=<domaine>` coche le service ; `#plan=<encodePlan>` (et `&b=<budget>`)
  ouvre directement un devis, c'est ce que font l'assistant du site et le bouton « Revoir mon
  devis » des mails.
- **Envoi** : même format qu'avant pour n8n, plus `display` (les montants déjà mis en forme
  dans la devise du visiteur), `auditRequest`, `metadata.planUrl` et `metadata.provenance`.
- **Mails et CRM** : depuis le 23/09/2026, l'envoi ne passe plus par n8n. La route
  `POST /api/site/devis` de l'application Academy (dépôt `mydigipal-academy`) écrit le
  devis dans `mydigipal.prospection.calculator_quotes`, crée le contact dans
  `prospection.contacts` (source `calculator`, visible dans le Hub, app.mydigipal.com/sales/contacts), envoie
  le devis au prospect et le lead à Paul, puis annonce le lead dans l'espace Google Chat
  « Website Chat ». Les gabarits vivent dans `src/lib/site/devis-mails.ts` de ce dépôt-là.
  ⚠️ Les espaces INSÉCABLES comptent (montants, « 10 % ») : le portage a d'abord différé
  là-dessus, invisible à l'œil. `scripts/n8n-calculateur/` reste dans le site pour rejouer
  l'ancien workflow en cas de retour arrière, et son Google Sheet n'est plus alimenté.
- **Le conseiller IA (05/11/2026, direction A choisie par Paul)** : `/{lang}/calculator` s'ouvre sur
  une conversation (`Conseiller.tsx`, monté par `CalculateurConseille.tsx`). L'IA pose deux ou trois
  questions, choisit les services et répond aux questions du calculateur ; **le moteur `devis()`
  chiffre, le modèle n'écrit jamais un montant**. Serveur : `POST
  academy.mydigipal.com/api/academy/public/question/composer` (`calculateur-ia.ts`, sortie structurée,
  même budget et même interrupteur que le chat), qui lit `/calculateur-catalogue.json` généré par
  `lib/devis/catalogue-ia.ts` (services, questions, réponses permises, aucun prix) : un service ajouté
  au calculateur est connu du conseiller au déploiement suivant. « Recevoir ce devis » passe le plan
  au `CalculatorV6` caché par `mdp-assistant:plan`, avec `origine: conseiller` (mail de Paul, GA4) et
  l'audit prérempli par ce que le visiteur a dit. Un visiteur qui arrive avec une intention (`#plan=`,
  `?service=`, panier non vide, `#ajouter`) voit directement le calculateur classique ; IA
  indisponible (503) : le conseiller le dit et propose le calculateur. Mesure : `calculator_advisor_message`,
  `calculator_advisor_plan` (relayés à GA4 depuis la version 109 de GTM, 10/11/2026 : balises 283 et 284). Maquette :
  https://claude.ai/artifact/2steZLd6kxCNzGazuEJqGB.
- **Anciennes adresses** : l'ancien calculateur est supprimé (section 3 bis) ;
  `/{lang}/calculator-v6` renvoie vers `/calculator` en gardant l'ancre.
- **Assistant du site** (`src/components/site-assistant/`) : il connaît la page où il s'ouvre.
  `src/pages/assistant-pages.json.ts` génère au build une carte des pages (type, titre, service du
  calculateur, secteur, page à proposer ensuite, résultat client) ; `pages.ts` la lit une fois par
  visite. Selon la page : accueil et choix différents, prix d'entrée du service (`prixDeDepart`
  dans `engine.ts`), ce qui est compris (`content.ts`, clé `dom:<service>`), le résultat d'une
  étude de cas, et surtout **« Chiffrer mon cas » pose LA question du calculateur pour ce service**
  (budget publicitaire, niveau d'accompagnement) et rend le prix en une question. Le secteur d'une
  page automobile n'est plus demandé. Au bout de **dix secondes**, une question d'une ligne
  s'affiche au-dessus du visage, elle aussi tirée de la page (« Vous voulez un prix pour Google
  Ads ? », « Faire comme GWI chez vous ? ») ; un clic ouvre le panneau. La bulle avec la photo de Paul,
  reliée à Google Chat (espace « Website Chat ») par l'application Academy. ⚠️ **Elle a une IA
  depuis le 29/09/2026** (Sonnet 5.5, `vente-ia-server.ts` de l'application, connaissance lue dans
  `/assistant-connaissance.json`) et une question d'ouverture écrite par l'IA depuis le 03/11 ; elle
  n'écrit AUCUN prix (un montant hors liste blanche fait remplacer sa réponse).
  Sur tout le site depuis le 22/09/2026, pages de l'Academy comprises depuis le 02/10/2026
  (mode Academy, voir « Un seul chat sur tout le site »), sauf `/admin` (script de
  `BaseLayout.astro` ; `?assistant=0` l'éteint pour la visite). Règle de Paul : **deux appels à
  l'action flottants, pas un de plus**, « Calculer mon budget » (`StickyCalculatorCTA`, décalé à
  gauche de la bulle par `html[data-assistant='on']`) et son visage. Mémoire : `site_chat_sept2026.md`.
  Depuis le 25/09/2026, l'assistant a le style du site : bleu du logo (`marque`) au lieu de
  `primary-*`, boutons en pilule, « EN » / « FR » au lieu du drapeau, comme l'en-tête.

## 3 ter. Le devis unique (20/10/2026, EN LIGNE)

Demande de Paul : « le calculateur, c'est le truc global, mais chaque page peut avoir un extrait
de ce calculateur, et que tout soit centralisé au niveau du tracking ». Un seul devis par
visiteur, quelle que soit la page où il le compose.
- **Le moteur** (`calculator-v6/engine.ts`) : `devis(st, currency)` sort TOUS ses montants dans
  la devise demandée (défaut EUR). Les grilles en euros sont converties ligne par ligne
  (`convertPrice`, prix ronds) ; **la formation et la créa sont chiffrées par leurs propres
  moteurs** (`lib/formation`, `lib/creative`), à leurs prix fixés par devise. Leurs réponses
  vivent dans `answers` (`tr-*`, `cr-*`, valeurs par défaut dans `DEFAUTS`, lecture par
  `reponse()`), avec un nouveau type d'écran `compteurs` (`fields`). La créa se chiffre « une
  fois » ou « chaque mois » (`cr-rythme`). `affiche()` met en forme un montant déjà dans sa
  devise, `money()` convertit un prix des grilles. La durée d'engagement n'est demandée que s'il
  y a des honoraires mensuels. Tests : `npm run test:devis` (esbuild + node:test, 10 cas : les
  totaux du calculateur égalent ceux des simulateurs dans les trois devises).
- **Le panier** (`lib/devis/panier.ts`) : `localStorage` `mdp_devis_v1` (30 jours), événement
  `mdp-panier` entre îlots, rien écrit avant le premier geste du visiteur. Le calculateur rouvre
  le panier sur le devis (`#ajouter` : sur le choix des services) ; un `#plan=` l'emporte.
- **L'extrait** (`sections/ExtraitDevis.astro`, `#devis`) remplace le ruban (supprimé) sur les
  pages de service et automobile : `CalculatorV6` avec `focus`, `preset` et `origine`, réglés dans
  `lib/devis/extraits.ts` (B2B ABM : Paid Social, LinkedIn coché ; Dynamic Ads : Meta et le
  catalogue). Parcours : les questions du service, « Ajouter un autre service ? » (`ajout`), les
  services ajoutés, la durée, le devis. Les boutons « Calculer mon budget » de la page y mènent.
- **Les simulateurs** formation et créa gardent leur interface, écrivent dans le panier
  (`usePanierSimulateur`), montrent les autres services du devis (`devis/AutresServices.tsx`) et
  envoient par le même chemin.
- **L'envoi** (`lib/devis/envoi.ts`) : `buildPayload` + origine, route `/api/site/devis`, mail
  général de l'application (devis ponctuel, détail des lignes, « Nouveau devis depuis la page X »).
  Les anciennes branches `formation` et `creative` de la route (envoi des simulateurs d'avant le
  devis unique) sont retirées depuis le 10/12/2026 (mydigipal-academy PR 30) : ces clés sont
  désormais ignorées, et seul `construireMails` fabrique les deux courriels.
- **La mesure** : tous les devis poussent `calculator_form_submit` (GA4, Meta, Reddit, LinkedIn,
  ChatGPT Ads l'écoutent) avec `calculator_origin` (`calculator`, `service:google-ads`,
  `automotive:dynamic-ads`, `formation`, `creative`) et `form_name` (`calculator`,
  `service_quote`, `training_simulator`, `creative_simulator`). Tous les événements `calculator_*`
  portent l'origine (`fixerOrigineMesure`). `calculator_total` est dans la devise envoyée avec
  lui. GTM version 105 (balises 111, 168, 169, 173 ; variables 250 et 251), dimension GA4
  `calculator_origin`. `training_quote_submit` et `creative_quote_submit` n'existent plus.
  ⚠️ Dans GA4 le devis s'appelle `Calculator` : `calculator_form_submit` est le nom du dataLayer et
  n'arrive jamais dans GA4. GTM version 109 (10/11/2026) : l'origine est relayée aussi par les
  balises 131, 170, 171 et 172 (elle manquait sur `calculator_service_toggle`, `_channel_toggle`,
  `_budget_set` et `_mode_selected`), et les simulateurs sont mesurés (balises 285 et 286 : une par
  simulateur, nom d'événement `{{Event}}`, origine posée en dur parce que leur `pousser` ne
  l'envoie pas). Bilan par origine du 10/11 et façon de reconnaître nos tests : section `#bilan`
  du document de pilotage.
- `?envoi=test` dans l'adresse : aucun envoi, le contenu va dans la console (toutes les pages).
- **Nos visites ne comptent plus dans GA4 depuis le 10/11/2026** (GTM version 110). GA4 avait déjà
  un filtre « Internal Traffic » ACTIF (`traffic_type` = `internal`), nourri par une règle
  d'adresses IP qui n'est plus à jour. Le conteneur marque maintenant le navigateur lui-même : le
  témoin `mdp_interne=1` (400 jours, `.mydigipal.com`, donc l'Academy aussi) ou une adresse qui
  porte `?interne=1`, `?envoi=test` ou `utm_source=test-...` font partir `traffic_type=internal`
  sur la balise « GA4 - Configuration » (variable 287, balise 289, déclencheur 288) ; `?interne=0`
  retire le témoin. ⚠️ Le filtre étant actif, une visite marquée est perdue pour de bon : le code
  de la variable et de la balise est versionné avec ses essais dans `scripts/gtm-trafic-interne/`
  (`node test.cjs`), à rejouer avant tout changement, et après toute publication vérifier qu'une
  visite ordinaire ne porte pas `tt` dans `/g/collect`. Un navigateur marqué ne se voit plus dans
  GA4 (**Realtime** compris) : `?interne=0` pour se revoir. Les balises publicitaires ne lisent
  pas ce marquage : elles comptent encore nos essais de devis, et Paul a choisi de le laisser ainsi
  (10/11/2026), comme de ne rien demander à l'équipe, qui ne va pas sur le site. Ne pas reproposer
  l'un ni l'autre.

## 3 bis. Ce qui reste de la v5 (le reste est supprimé)

L'ancien calculateur a été supprimé le 23/09/2026 (commit `dcb146d`, 6 035 lignes) :
`Calculator.tsx`, `CaptureModal`, `ChannelCard`, `GuidedMode`, `HowWeWork`,
`PerformanceEstimation`, `StickySummary`, `TrackingJourney`, `translations.ts` et les
pages `/{lang}/calculator-v5`. Ces adresses répondent 404, vérifié en production.

**Ce qui vit encore dans `src/components/calculator/` et sert à la v6** :
- `data/` : les grilles de prix des huit domaines et `data/index.ts` (domainConfigs,
  BUDGET_CONFIG, DURATION_CONFIG, MANAGEMENT_FEE_CONFIG, CURRENCY_CONFIGS). **C'est
  toujours là qu'un prix se change.**
- `types.ts` (ServiceDomain, Currency), `tracking.ts` (les événements dataLayer),
  `guided-data.ts` (les questions et le scoring du mode guidé, lus par `guidedProposal`
  dans `calculator-v6/engine.ts`).

`/{lang}/calculator-v6` renvoie vers `/{lang}/calculator` en gardant le devis de l'ancre.

### Le mode guidé, version v6
Trois questions (secteur, objectif, budget mensuel) posées dans le calculateur lui-même,
puis `guidedProposal(industry, goal, budget, focus?)` compose l'état et le budget. Le
scoring vient de `guided-data.ts` : pertinence du secteur, bonus d'objectif, seuil
d'inclusion, et un plafond de domaines selon le budget. L'assistant du site appelle la
même fonction et envoie le résultat par `#plan=`.

## 4. Points techniques importants

### Pages services - switch par slug
- Toutes les pages `/services/*` sont générées par `src/pages/[lang]/services/[slug].astro`
- Le contenu est un switch géant `isXxxService` par slug, qui rend les bons composants de `src/components/sections/`
- Les MDX dans `src/content/services/{lang}/` ne portent que la copy du hero (title, badge, headline, metrics, testimonial, seo)
- Les sections riches (WhyXxx, XxxProcess, etc.) sont des composants .astro autonomes

### AI Solutions : la section avant/après (31/08/2026)
`AIBeforeAfter.astro` s'intercale entre `WhyAISolutions` et `AIUseCases` dans le
bloc `isAISolutionsService`. Quatre tâches concrètes en avant/après (demandes
entrantes, comptes rendus, relance des devis, reporting mensuel), avec le temps
hebdomadaire en ordre de grandeur et ce qui reste à un humain. Aucun chiffre de
résultat client, aucun nom de client, par construction.

Fond **blanc** : `WhyAISolutions` est en `bg-slate-950` (sombre) et non en blanc,
et `AIUseCases` en `bg-slate-50`. Le blanc est le seul fond qui tranche des deux.
Commit `e206566`.

### Convention de réutilisation entre pages services
- Même idée visuelle sur 2 pages services + copy légèrement différente → prop `variant` sur un composant partagé (voir `MarketingStackGrid.astro` avec `variant: 'training' | 'solutions'`)
- Positioning fondamentalement différent (formation vs delivery) → composants dédiés pour éviter un mega-switch (voir `MCPBuildSection` sur AI Training vs `MCPCustomBuildSection` sur AI Solutions)

### Chiffres MCP Gateway : de retour (30/09/2026, demande de Paul)
- `244` outils / `21` plateformes / `18+` clients sont les chiffres de l'agence, remis par Paul après
  le groupe 1 qui les avait retirés. Ils vivent à trois endroits, à tenir à jour ensemble :
  `MarketingStackGrid.astro` (panneau « Notre passerelle MCP, en production », compteurs),
  `MCPBuildSection.astro` et `MCPCustomBuildSection.astro` (textes).
- Les outils de la grille portent leur vraie marque EN COULEUR : `sections/logos-outils.ts`, fichier
  GÉNÉRÉ par `scripts/logos-outils-mcp.py` depuis les SVG simple-icons (CC0) gardés dans
  `scripts/sources-marques/outils/`. LinkedIn (retiré de simple-icons), Ahrefs, Lemlist et Airscale
  n'ont pas de marque libre : leur nom seul, jamais une fausse marque.

### CTAs avec query param `?topic=` pour tracking futur
- Les CTAs MCP vers `/contact` passent un `?topic=` : `mcp`, `mcp-build`, `mcp-package`, `parcours-technique`
- Pas encore exploité par le formulaire, prévu pour segmenter les leads entrants par intention

## 5. Améliorations futures (mode guidé)
1. Ajouter les canaux sociaux spécifiques (Reddit, TikTok, LinkedIn) dans les recommandations
2. Intégrer la notion de "chemin d'évolution" (starter vers growth vers impact)
3. Ajouter community management comme option
4. Enrichir le reasoning avec des benchmarks réels (CPM, CPC, CTR)
5. Ajouter des cas d'usage par industrie
6. Proposer Google Ad Grants pour les organisations éligibles

### À regarder à partir de fin août 2026
Le tracking du funnel a été posé le 04/08/2026. Comparer les données avant et après
cette date répondra à deux questions restées ouvertes :
- le retrait du bouton "Continuer" a-t-il fait monter le taux d'arrivée en configuration
- quels domaines et quels niveaux de service font décrocher (`calculator_service_toggle`
  porte le service, le niveau et le prix)

Deux constats de l'audit du 04/08/2026 qui restent entiers :
- **le calculateur ne reçoit aucun trafic organique** (absent du top 25 GSC sur 3 mois),
  tout son trafic vient du bouton du header
- **CTR anormalement bas sur des articles à forte impression** : `ai-agents-n8n-automation`
  faisait 71 112 impressions pour 8 clics, `claude-code-developer-productivity` 9 406 pour 2.
  En position moyenne 9, on attendrait 2-3 %. Gisement plus gros que le calculateur.

## 6. Refonte design V2 (mai 2026 - handoff Claude Design)

Plan de refonte : `~/.claude/plans/serene-drifting-riddle.md`. Source : `Claude design handoffs/` (7 patterns + production-refs).

### Fondation partagée
- `src/lib/scroll.ts` - exports `initRevealOnScroll`, `initCountUp`, `initScrollProgress`, `initMagneticPointer`, `initMagneticButton`, `initSlidingNavMarker`, `initAll`. Tous skip sous `prefers-reduced-motion` (rendu final statique).
- Wired dans `BaseLayout.astro` via `astro:page-load` listener pour survivre aux View Transitions.
- Classes utility ajoutées dans `global.css` : `[data-reveal]`, `[data-scroll-progress]`, `[data-nav-pill]/[data-nav-marker]/[data-nav-link]`, `[data-magnetic]`, `[data-magnetic-btn]/[data-magnetic-target]`.

### Composants V2 (livrés et en production)
`Header.astro` (pill nav + sliding marker), `ServicesGridV2.astro` (grille magnétique
4x2), `StatsRail.astro` (tiles + count-up + sparkline), `IndustryCardV2.astro`
(5 couches), `MagneticButton.astro` (shine sweep), `TestimonialMarquee.astro`
(bandeau infini CSS), et la barre de progression de scroll injectée dans
`BaseLayout.astro`. Depuis la nouvelle accueil (25/09/2026, section 7), les sections
de la grille, des chiffres et des secteurs ne sont plus sur l'accueil ; les fichiers
restent (`test.astro`, contact, articles).

Reste à faire : `CalculatorInlinePreview.astro`, mini-calculateur sur la homepage.
Son calcul devra être recoupé avec `data/index.ts` (BUDGET_CONFIG, MANAGEMENT_FEE_CONFIG).

### Workflow de validation
Nouveau composant visuel : d'abord dans `src/pages/test.astro` (noindex) pour
validation par Paul, cutover ensuite. Les composants V1 restent en place sur les
pages qui les utilisent encore (services/[slug], blog, contact).

### Cohérence avec le Hub auth (mydigipal-dashboard/)
Le Hub MyDigipal a son propre handoff Claude Design (KPI cards, charts ECharts, tables enrichies). Les deux ecosystèmes design sont distincts mais coordonnés via `~/.claude/projects/_shared/_archive/design-handoff-sync_PERIME-site-3B82F6.md` (archivé le 08/10/2026 : il donne encore le site en `#3B82F6`, les lignes ci-dessous font foi) :
- Site = Inter + Plus Jakarta Sans, un seul bleu d'accent (celui du logo, #1D71B8) depuis le 25/09/2026 (section 7 bis) ; l'ancienne palette indigo→violet→cyan n'existe plus
- Hub = Inter + Space Grotesk, palette brand-blue/dark + channel colors data
- Patterns transversaux : count-up easing (easeOutCubic 1400ms), reveal-on-scroll cubic-bezier, magnetic button portable
- Patterns site-only : magnetic services grid, testimonial marquee, layered industry cards, calc inline preview
- Patterns hub-only : KPI variants A/B/C, ECharts trend/funnel/heatmap/donut, benchmark bars, campaign tables filtered/sorted/paginated

## 7. La page d'accueil refaite (direction A « Les visages »), EN LIGNE depuis le 25/09/2026

`src/pages/[lang]/index.astro`. Elle a vécu deux jours en aperçu caché sur
`/{lang}/accueil-v2`, qui n'est plus qu'un renvoi en `noindex` vers `/{lang}` (même
méthode que `academy-v2.astro` : une page et non une suppression, à cause du piège de
la section 1). Le titre SEO de l'ancienne accueil est gardé mot pour mot. Pilotage :
`docs/site-mise-en-avant/refonte-accueil-directions.html`.

La page assemble `src/components/accueil/`, dans cet ordre depuis le 30/09/2026 (Paul :
« mets les services avant l'Academy ») : `Visages` (hero), `Bandeau` (logos), `Offre` (« Ce
qu'on fait » : dix services, une phrase chacun, fiche au survol), `Academie` (l'AI Academy :
la vidéo de présentation, puis les écrans de l'app et les films parlants REPLIÉS, groupe 5),
`Avis` (note, photo de La Poste, verbatims), `Resultats` (sept études de cas), `Articles`,
`Portes` (calculateur, Academy, contact). Styles communs dans `accueil.css`.

- **Aucun « Réserver un appel » sur TOUT le site** depuis le 25/09/2026 (Paul : « je
  préfère que les gens nous contactent par le biais où ils peuvent faire calculer mon
  budget, ou directement »). Partout, les deux mêmes portes : « Calculer mon budget » et
  « Nous contacter » (`/{lang}/contact`, « réponse sous 24 h », la promesse de la page
  contact). Les anciens boutons ont été remplacés dans l'accueil, `FinalCTA`,
  `BlogServiceCTA`, `TechnicalSEOSection`, `TrainingBenefitsManagers`, `AIProcess`, la
  page de résultat du calculateur, l'assistant (`cheminContact()` dans
  `site-assistant/copy.ts`, `BOOKING_URL` n'existe plus) et dix articles de blog. Ne pas
  remettre de lien d'agenda.
- **Le hero** : « Le marketing digital, / boosté par l'IA, / piloté par des humains. »
  (« Digital marketing, / boosted by AI, / run by humans. »), la dernière ligne qui prend
  du poids. C'est ce que Paul a décrit le 25/09/2026 (« l'expertise de l'humain et
  l'intelligence de l'intelligence artificielle ») après avoir écarté « Votre équipe
  marketing, en plus grand » puis « Vos campagnes ont des visages » (« c'est nul »).
  Taille réglée pour que la plus longue ligne tienne sans se replier jusqu'à 360 px.
  **Les portraits sont en couleur** ; c'est la personne survolée, touchée ou présentée
  par la visite qui passe en noir et blanc, avec son nom (Paul, 25/09/2026).
- **Les films parlants** (`Academie`, sous les boucles) sont ceux de la page de vente
  (`academy-v2/copy-v2.ts`, `films`) : en anglais le tour de l'espace, l'intérieur d'une
  leçon, les automatisations et le MCP ; en français les deux extraits de la conférence
  SeLoger. Lecture au clic seulement, avec le son ; durée lue dans le fichier ; un film
  qui démarre fait taire la boucle muette. ⚠️ Les MP4 sont en H.264 : le Chromium de
  Playwright ne les lit pas, donc ni durée ni lecture en test, ce qui ne dit rien des
  vrais navigateurs.

- **Plus aucun prix dans `Offre`** (Paul : « je pense pas que ça soit une bonne chose de
  mettre le prix »). La liste, fixée par Paul le 25/09/2026 : SEO, Google Ads, **Réseaux
  sociaux** (et non « Publicité sociale »), **Automobile** (vers `/{lang}/automotive`, à la
  place de l'Emailing), B2B et ABM, Tracking et reporting ; puis AI Academy, Formation en
  salle ou à distance, Automatisations sur mesure (le contenu produit avec l'IA n'y est
  plus). Le chapeau compte les lignes (`enLettres`). Une phrase par service ; sur ordinateur, un repère blanc glisse sur la
  ligne survolée ou atteinte au clavier, et la fiche collée à droite dit ce qui est compris,
  un résultat client quand une étude de cas a employé le service (lu dans la collection),
  la page et « Chiffrer ce service » (`/calculator?service=`). Au téléphone, la liste seule.
  Les prix de départ ne restent que dans la porte du calculateur (`Portes`).
- **`Academie`** : titre et fiches des écrans repris de la page de vente
  (`academy/copy.ts`, `hero.titre`, `visite.spots`), chiffres de l'API. Une seule
  `<video>`, rien de chargé avant l'approche de la section, un tour qui passe d'une boucle
  à la suivante jusqu'au premier geste, bouton pause, rien d'automatique sous
  prefers-reduced-motion. ⚠️ Pas les images de `public/academy/visuels/` : composées, avec
  des chiffres inventés (35 %, 2 650 points), contraires à la règle de la page.
- **Prix de l'Academy en dollars sur la page anglaise** (`prixAffiche()`), comme sa page de
  vente (Paul, 16/09/2026).

- **L'en-tête, le pied de page et le bouton collant de l'accueil sont ceux de tout le
  site** depuis le 25/09/2026 (Paul : « pour l'en-tête, tu peux l'étendre à tout le
  site ») : le bleu du logo au lieu du bleu Tailwind et du dégradé indigo, « EN » / « FR »
  au lieu du drapeau emoji, « Calculer mon budget » dans le pied de page, la barre de
  progression bleue. L'option `refonte` qui les réservait à l'aperçu n'existe plus.
  `theme-color` blanc, sauf les pages de l'Academy qui passent `couleurNavigateur` (leur
  salle de nuit, `#0d1424`) à `BaseLayout`.
- `@view-transition { navigation: auto }` (transitions entre pages sans JavaScript) reste
  à décider : il ne joue qu'entre deux pages qui le déclarent, donc tout le site d'un
  coup. `HeroUseCases.astro` et `Timeline30Days.astro`, orphelins, ont été supprimés à
  la bascule ; les autres sections de l'ancienne accueil (`ServicesGridV2`, `StatsRail`,
  `IndustryCardV2`...) restent, `test.astro` et d'autres pages s'en servent.
- **Aucun chiffre écrit à la main** (`accueil/donnees.ts`) : les résultats viennent de la
  collection `case-studies` (le build s'arrête si l'ordre des KPI d'une fiche change),
  les prix de `prixDeDepart()` du moteur v6, jamais additionnés ; prix, note, modules,
  heures et verbatims de l'Academy de son API (instantané en secours), relus dans le
  navigateur par `data-fait` comme les pages outils.
- **Quatre scripts d'images**, à relancer après tout changement de source :
  `scripts/visages-accueil.mjs` (les portraits recadrés sur le visage, repères relevés à
  la main), `scripts/logos-accueil.mjs` (logos détourés + `src/data/accueil/logos.json`,
  affichés à SURFACE égale), `scripts/cas-accueil.mjs` (visuels des études de cas allégés),
  `scripts/photos-accueil.mjs` (la salle de La Poste coupée en 16:9 sans perdre personne,
  le logo de l'Academy sur fond de nuit).
  ⚠️ Ni Kering ni Chanel dans les logos ni les verbatims (décision du 01/09/2026).
  Portraits à redemander (moins de 200 px de visage, flous sur écran Retina) : Juliette
  Joire, Callum Dunbar ; limites : Diksha Mishra, Amna Khan, Alizée Varloud ; cadrage :
  Bruce Eidsvik (scène, fond violet), Victoria Doherty (haut de la tête coupé). Bruce
  reste dans l'équipe (Paul, 24/09/2026).
- **Le socle de mouvement** est dans `global.css` et `lib/scroll.ts`, en attributs
  réutilisables partout : `[data-reveal]` (avec `--i` pour échelonner), `[data-target]`
  (compteur, `data-locale` pour 4,5 et non 4.5, `data-counter-section="zero"` pour partir
  de zéro), `[data-projecteur]`, `[data-titre] .ligne`, `[data-pose]` (piloté par le
  défilement là où le navigateur le sait). Tous opt-in : rien ne change pour les sections
  qui ne les portent pas.
- **Performance** : les portraits du hero sont en `loading="lazy"` et le paragraphe du
  hero monte sans fondu, exprès : en 4G lente, des portraits chargés d'emblée retardaient
  le premier rendu de 250 ms, et un élément parti d'opacité nulle n'est compté comme LCP
  qu'une fois visible.
- `?service=seo,google-ads` : le calculateur accepte désormais plusieurs services (porte
  du calculateur, puces à cocher). Rétrocompatible avec `?service=seo`.

## 7 bis. Le reste du site au style de l'accueil (25/09/2026)

Demande de Paul : « changer les composants vraiment structurels de design du site
internet pour que ça s'applique un petit peu partout », et que tout soit responsive.
Ce qui a été fait, par ordre de portée :

- **Une seule couleur d'accent, par le thème** (`global.css`, bloc `@theme`) : les familles
  Tailwind indigo, blue, sky, cyan, violet, purple, fuchsia, pink, emerald, teal, amber,
  orange et rose valent toutes la gamme du logo (`--color-X-500: var(--color-primary-500)`).
  ⚠️ `bg-emerald-500` rend donc du bleu : c'est voulu. Une couleur qui porte un SENS
  s'écrit dans une famille non remappée : `green-*` (réussite, « en ligne »), `yellow-*`
  (étoiles, alerte), `red-*` (erreur, champ obligatoire). Dans le code neuf, `primary-*`
  ou `marque`. Les graphiques à plusieurs séries (`DashboardShowcase`) prennent des
  nuances distinctes (`primary-400`, `primary-200`, `slate-400`), sinon elles se confondent.
- **Les grands titres** (`h1`/`h2` en `font-display`) passent en graisse 800 et approche
  -0,03em par une règle hors couche dans `global.css` ; les 58 grands titres qui n'avaient
  pas `font-display` l'ont reçu.
- **Trois composants communs refaits** : `HeroService` (toutes les pages services et
  automobile : fond blanc, chiffres, « ce que vous obtenez » et verbatim dans un panneau
  gris clair, les deux portes), `FinalCTA` (fin de page sur `marque-doux`, accepte `title`
  et `subtitle`, sert aussi aux études de cas) et le nouveau `ui/PageHero.astro` (haut des
  pages d'index : services, IA, automobile, études de cas, blog, recrutement). Le haut
  d'un article, d'une étude de cas, d'une offre d'emploi et la page contact sont passés
  en clair eux aussi. La bande `MetricsCounter` qui répétait les chiffres du hero a été
  supprimée, ainsi que neuf composants orphelins.
- **Trois motifs remplacés dans ~100 sections** (script de réécriture, relu page par
  page) : boutons en dégradé devenus pilules `bg-marque`, pastilles d'icône colorées
  devenues l'icône seule en bleu (`text-primary-300` sur fond sombre), sur-titres en
  pilule colorée devenus texte gris. Les pastilles qui portent un CHIFFRE (étapes,
  repères de frise) gardent leur cercle, en `bg-marque`.
- **Casse française** : 387 titres et libellés FR écrits « À L'Anglaise » sont passés en
  casse de phrase (noms de produits gardés : Google Ads, Paid Social, Sales Navigator,
  Account-Based Marketing...). Le titre SEO de l'accueil n'a pas bougé. Écrire les
  nouveaux titres en casse de phrase.
- **Aucun emoji** dans les sections (le 🧮 du hero, les ⚠️ et 🤖 décoratifs...).
- **Responsive** : 238 pages x 5 largeurs (360 à 1440), aucun débordement horizontal.
  Les tableaux des articles sont posés dans une boîte qui défile seule
  (`src/lib/rehype-tableaux.mjs`, branché dans `astro.config.mjs`), un chemin de
  fichier trop long se coupe (`overflow-wrap` sur la prose), et une grille à une colonne
  sans `grid-cols-1` / `minmax(0, 1fr)` prend la largeur de son contenu le plus large :
  c'était la cause des débordements de l'accueil (avis) et d'AI Training (témoignages).
- **Pages légales** : leur texte en markdown minimal s'affichait avec les `**` et les
  tirets ; `src/lib/texte-simple.ts` le rend.
- **Chanel n'apparaît plus nulle part sur le site** (Paul, 27/09/2026) : ni dans le bandeau
  du hero d'AI Training (La Poste à sa place), ni dans la grille `TrainingClients`
  (Moët Hennessy, client de formation, garde la grille pleine à douze), ni dans la méta
  description. **Kering reste sur la page AI Training** ; l'accueil et l'Academy
  continuent d'écarter les deux (décision du 01/09).
- Une section qui porte des halos en `absolute` doit être `relative` : sinon ses halos se
  placent par rapport à la page et débordent sur le hero clair au-dessus (vu sur AI
  Training le 27/09, onze sections corrigées).
- La page `/[lang]/ai` n'a plus ses chiffres « 300 % / 50+ / 100+ » non sourcés depuis le
  groupe 1 de la refonte (30/09/2026, branche `refonte-design`).

## AI Academy : la page de vente de la formation en ligne (25/08/2026)

Décision de Paul du 25/08/2026 : **mydigipal.com vend, academy.mydigipal.com est l'application.**
La page vit sur `/fr/academy` et `/en/academy` (`src/pages/[lang]/academy.astro`), entrée
« AI Academy » dans le menu IA et le pied de page. Le tunnel de paiement reste dans l'app.

- **Un îlot React** `src/components/academy/Academy.tsx` (`client:load`), porté depuis
  `mydigipal-academy/src/components/jour30/`. Concept, spécification et système visuel :
  `mydigipal-academy/design/handoff-jour-30/` et la section 17 de son CLAUDE.md. Les composants
  sont une COPIE : une évolution se fait dans l'app d'abord, puis se reporte ici (le script de
  portage est dans la mémoire de session du 25/08, il ne remplace pas la relecture).
- **Aucun chiffre n'est écrit ici.** Prix, hausse du 1er octobre, leçons, minutes, grille de
  points, trente jours de Clara, verbatims et liens vers l'app viennent de
  `GET https://academy.mydigipal.com/api/academy/public/jour30?lang=` : lu au build (10 s de
  délai, puis l'instantané `src/data/academy/jour30-{fr,en}.json` prend le relais, le build ne
  tombe jamais), puis relu dans le navigateur par l'îlot. Rafraîchir les instantanés de temps en
  temps (`curl` de l'endpoint), ils ne servent qu'en secours.
- **Jetons** dans `src/styles/academy.css`, importé par `global.css` : la salle de nuit de l'app
  (`data-theme="nuit"`, `bg-salle`, `text-ivoire`, `text-brume-nuit`...), l'or, le renard. Polices
  préfixées `font-ac-*` (Space Grotesk, JetBrains Mono, Fraunces via `@fontsource-variable`,
  importées par la page seule) parce que le site a déjà un `--font-display`. ⚠️ Deux fichiers
  qui ne diffèrent que par la casse (`renard.ts` / `Renard.tsx`) cassent Rollup sur Windows :
  la silhouette est dans `silhouette.ts`.
- **Mesure** : même conteneur GTM que l'app. `src/components/academy/track.ts` pousse
  `select_item` et garde `gclid`/`fbclid`/`gbraid`/`wbraid` en session pour les remettre dans le
  lien du tunnel (`withAdClickIds`), sinon la conversion renvoyée côté serveur par l'app arrive
  sans attribution.
- Pas de `PageLayout` sur cette page : il ajoute le bouton collant du calculateur, qui
  flotterait par-dessus la barre de total du configurateur. `BaseLayout` + `Header` + `Footer`.
- Images de l'app copiées dans `public/academy/` (références, exercices, marque, captures).
- **Le haut de page a été refait le soir même** (direction A, choisie par Paul) : `Hero.tsx`,
  ce qu'on vend en une phrase avec les chiffres du JSON, la capture du tableau de bord à
  droite. Le terminal qui réécrivait un prompt (`Ouverture.tsx`, encore dans l'app) est sorti :
  il ne réagissait pas à la demande tapée et Paul l'a jugé « pourri ». Il reste dans l'app pour
  la page `/start` du module gratuit. **La page Academy vend l'en-ligne et ne parle pas des
  sessions en direct** (c'est la page AI Training) ; `Ailleurs.tsx` les signale en une bande.
- **La visite** (`Visite.tsx`, sous le hero) : le tableau de bord de l'app REFAIT en HTML dans sa
  salle de nuit (pas une capture), onze éléments survolables (`data-spot`), un panneau à droite
  (sous le menu sur mobile) qui porte le pitch au repos et la description de l'élément survolé,
  une visite automatique toutes les 4 s jusqu'au premier geste, la réponse de l'assistant qui
  s'écrit et le compteur de points qui monte. Chiffres du JSON, textes dans `copy.ts` (`visite`).
  ⚠️ Dans une grille à deux colonnes, un `order-first` sans borne (`max-lg:`) place l'élément
  dans la PREMIÈRE colonne à toutes les tailles : deux fois le même piège le 25/08.
- **Le lot du 25/08 au soir** (sept retours de Paul) : `Mention.tsx` est devenu le **ruban des
  trente jours** (trois niveaux de dix jours sur une ligne d'or, puis la mention) ; `Mcp.tsx`
  s'ouvre sur « Ce que vous saurez construire en sortant » avant « Un MCP, c'est une prise », avec
  **huit prises** (Gmail, Agenda, Tableur, CRM, Publicité, Documents, Slack ou Teams, Analytics)
  et plus aucun droit sous les bulles : le panneau joue le flux en trois temps (vous / le serveur /
  résultat) à chaque survol et dit les droits déclarés ; `Maison.tsx` + `Ailleurs.tsx` forment
  **la feuille**, seul bloc clair de la page (craie, papier, `#efeae0`), avec les **logos en
  couleur** pris dans `public/images/Training Logo/` : hauteurs réglées sur le GLYPHE et non sur
  le fichier (celui de Balenciaga n'occupe que 19 % de la hauteur du sien, Gucci 67 %) et
  `mix-blend-mode: multiply` pour les trois fichiers livrés sur fond blanc (YSL, Balenciaga,
  E.Leclerc), qui feraient un rectangle sur le crème. « Accès permanent » est devenu « accès
  complet » ; l'apprenante composée est **Clara Martin** (jamais Camille ; Sophie Lambert a été
  écarté parce qu'il ne passait pas en anglais).
- **Le second lot du 25/08 au soir** : la section MCP est passée sur **la feuille claire** aussi
  (la démonstration reste dans la nuit parce qu'elle montre les vrais écrans du produit ; le
  schéma se lit sur papier), fils `#d3ccbe` au repos et `#a8862f` actifs. Les verbatims sont
  **ceux des clients, mot pour mot, jamais réécrits** : la page vend l'en-ligne, donc `Maison.tsx`
  ne montre plus l'intitulé de la session sous l'auteur ; titre « Ils ont adoré le training ».
  Depuis le 25/08 au soir, le JSON sert **24 verbatims choisis dans l'export des 497 retours**
  (`mydigipal-academy/src/lib/academy/temoignages.ts`, avec la note), affichés en grille de
  trois colonnes dès md, en défilé au doigt en dessous ; une société sans logo s'écrit en
  toutes lettres. Les trois logos qui manquaient sont entrés le 25/08 au soir dans
  `public/images/Training Logo/` : GL Events (Wikimedia, lien donné par Paul), CBTW (temenos.com,
  lien donné par Paul), Datawords (datawords.com ; le mot est blanc dans leur fichier, repeint en
  encre pour la feuille claire). La
  section configurateur s'appelle **Tarifs / Pricing**, ancre `#pricing` (l'ancien `#composer`
  n'existe plus). **Le bouton qui suit le visiteur est celui de l'en-tête du site** : `Header.astro`
  accepte `ctaHref` et `ctaLabel`, et `academy.astro` y met « Ouvrir mon compte » vers `#pricing`,
  visible à toutes les tailles. Pas de rail flottant de boutons vers chaque section : c'est le
  sommaire animé que Paul a rejeté quatre fois le 24/08, et sur mobile il n'y a pas la place.
- **Au-delà de 25 places, un formulaire** (`FormEquipe.tsx`) à la place du `mailto:` : il poste sur
  `academy.mydigipal.com/api/academy/public/team-request` (lead CRM + courriel à Paul). **La ligne
  de la hausse** devient franche et dorée à moins de seize jours de la date du JSON
  (`hausseProche`), et disparaît d'elle-même le jour venu.
- **La page canonique est celle-ci.** `/jour-30` dans l'app est un atelier qui peut diverger.
- **Le lot du 27/08** (retours d'Alexandre, tranchés par Paul, commit `77166d8`) : la page **n'a plus
  le `Header` du site** ; elle porte sa propre barre, `Barre.tsx`, dans l'îlot (logo blanc, cinq
  repères cliquables Niveau 1 / 2 / 3 / Avis / Tarifs, ligne de progression jusqu'à `#pricing`,
  « Jour n / 30 » lu sur les `data-jour` des articles du récit et masqué après `#maison`, bouton
  d'achat ; repères cachés sous md). Ancres : `#niveau-1` (en-tête du premier niveau), `#niveau-2`
  et `#niveau-3` (les `Frontiere`, qui prennent un `id`), `#retournement`, `#maison`, `#avis`,
  `#pricing`. `Maison.tsx` replie les avis à neuf (`AVIS_VISIBLES`) avec un bouton `avisPlus` /
  `avisMoins`, et son titre ne parle plus d'agence ni de facturation (« Une méthode née en salle,
  chez Kering, La Poste ou Pierre Fabre »). `Ailleurs.tsx` n'est plus rendu sur la page (le fichier
  reste). Le second bouton du hero et du retournement mène au **module gratuit**
  `academy.mydigipal.com{/fr}/start`, rouvert dans l'app le même soir. Retournement :
  « Vous avez regardé le compte de Clara se remplir. Au tour du vôtre. » Écartés, avec Paul : le
  diplôme « validé OpenAI », un bloc promo en haut de page, les avis à la place de la capture du
  hero. ⚠️ La note du 25/08 « pas de rail flottant vers chaque section » visait un sommaire animé
  au milieu de la page ; la barre fine du haut est un autre objet, validée par Paul.

## La page de vente est passée en v2 (06-13/09/2026)

⚠️ **`/{lang}/academy` ne rend plus `Academy.tsx` mais `AcademyV2.tsx`**
(`src/components/academy-v2/`). L'ancienne page vit en `noindex` sur
`/{lang}/academy-v1` pour comparaison, et `/{lang}/academy-v2` n'est plus qu'une
redirection en `noindex`. Tout ce qui est écrit plus haut sur les sections du 25/08
reste vrai : **la v2 ne réécrit rien, elle importe les sections existantes de
`academy/` et change leur ORDRE**, plus trois ajouts (`Programme`, `OutilsCartes`,
`Questionnaire`) et une grille de tarifs à part (`Tarifs.tsx`, ancre `#tarifs` et
non `#pricing`).

Pourquoi : la page mesurée le 06/09 faisait 21 235 px, dont 37 % pour le récit des
trente jours et **3,8 % pour décrire la formation**. Google disait la même chose de
son côté avec ses scores de qualité.

- **Le programme (`academy-v2/Programme.tsx`) est la raison d'être de cette page.**
  Les vingt-trois modules des deux parcours sont **nommés d'emblée, un par ligne**
  (glyphe teinté, nom, durée à droite), et un clic ouvre la fiche du module : à
  droite en panneau collant dès lg, en carré flottant en dessous. C'est la
  direction B des trois maquettes du 13/09 (`docs/academy-programme/3-directions.html`).
  ⚠️ **Plus aucun dépliage** : le repli par étape, posé le 07/09, a été retiré le
  13/09 parce qu'il cachait ce qu'on vient vendre. Et **le monospace ne sert plus
  qu'aux durées et aux comptes** : les titres d'étape sont dans la police de la page.
- **Le contenu des modules est dans `academy-v2/modules.ts`**, relevé en production
  par l'API d'administration, jamais depuis `MyDigipal Admin/AI training/contenu/`
  qui est périmé. Les quatre parcours outils portent `auChoix` et comptent pour un
  seul module dans les totaux (`nombreSuivi`, `minutesDe`).
- **La grille : 199 € la méthode, 169 € les automatisations, 299 € les deux**
  (69 € d'économie sur 368, depuis le 30/10/2026). Ces montants viennent de
  `data.lot.prix` servi par l'app ; la page ne les additionne plus, parce que
  l'addition afficherait 368 au-dessus d'un bouton qui mène à une caisse à 299.
- **Un seul appel flottant sous lg** (`AppelFlottant.tsx`) : « Commencer », et rien
  d'autre. La pastille de l'accès gratuit qui se posait au-dessus a été retirée le
  13/09 ; l'accès gratuit reste proposé dans le hero, le retournement et les tarifs.

### `ancre.ts` : un lien d'ancre ne suffit pas sur cette page

`src/components/academy/ancre.ts` (`allerA`, `surAncre`). Sur une page de plus de
quinze mille pixels, le défilement natif d'une ancre vise une position calculée **au
moment du clic** ; les îlots en `client:visible` s'hydratent pendant l'animation, donc
la cible a bougé avant qu'on l'atteigne. Mesuré en production le 13/09 à 390 px :
arrivée 157 px trop court, le mot « Pricing » au milieu de l'écran. `allerA` attend
que le défilement se soit arrêté puis rattrape l'écart, et tous les boutons qui mènent
aux tarifs (hero, barre, menu, retournement, appel flottant) passent par là.

⚠️ Deux pièges : le budget de rattrapage se compte **en temps, pas en trames** (une
animation douce sur douze mille pixels consomme 150 trames à elle seule), et
`behavior: 'auto'` reprend le `scroll-behavior: smooth` de la page, donc un rattrapage
doit être en `'instant'`.

### Un panneau qui sort du flux doit être compensé au défilement

Même mécanique, autre usage. Dans `Visite.tsx`, le panneau est dans le flux au repos
sous lg (`max-lg:order-first`) et passe en `fixed` au premier geste : sa hauteur
disparaissait du flux et tout ce qui est en dessous remontait de 240 à 360 px selon la
fiche. On mesure l'élément touché avant, on le remesure dans un `requestAnimationFrame`
(après le rendu de React, avant l'affichage) et on rend l'écart exact au défilement.
`Programme.tsx` n'a jamais eu le défaut parce que son panneau est `hidden` sous lg au
repos, donc déjà hors du flux.

## Les pages outils de l'Academy (11/09/2026)

`/{lang}/academy/{outil}` : une page de VENTE de la formation par outil, avec son
vocabulaire et ses écrans. **Les huit pages sont en ligne depuis le 13/09/2026**
(claude, copilot, chatgpt, gemini, en français et en anglais). Pilotage, brainstorm
et maquette : `docs/academy-tool-pages/`.

Pourquoi : `post_click_quality_score` BELOW_AVERAGE sur **39 mots-clés sur 39** dans
le compte 377-338-1446, parce que les quatre groupes d'annonces outils visaient tous
la page de vente générale. Google demandait jusqu'à 8,00 £ la première page sur
« formation microsoft copilot ».

- **Une seule route** : `src/pages/[lang]/academy/[tool].astro`, `getStaticPaths` sur
  les langues x les outils **publiés**. Un outil dont `publie` vaut faux n'est ni
  généré, ni mis au sitemap, ni lié : c'est ce qui permet de sortir les pages une par
  une sans renvois en 404 (et sans faire échouer `check-seo.mjs`).
- **Le contenu par outil** dans `src/components/academy-tools/<outil>.ts`, FR et EN
  côte à côte. L'anglais n'est pas une traduction : les deux marchés n'achètent pas
  les mêmes mots. Les mots-clés servis par chaque page sont listés dans le document
  de pilotage, section 05.
- **Deux îlots React seulement**, en `client:visible` : `Console.tsx` (les vraies
  captures de l'outil, repères au survol) et `Demo.tsx` (la même demande écrite deux
  fois). 78 Ko rendus contre 237 Ko pour la page de vente.
- ⚠️ **Une fonction passée en propriété d'un îlot Astro casse l'hydratation** :
  les propriétés traversent une sérialisation JSON. Ça compile, ça passe le build,
  et ça tombe en production avec « m is not a function ». Composer les libellés côté
  serveur (`indices: string[]`, pas `indice: (n) => string`).
- **Aucun montant dans le code.** Lus au build, puis RELUS dans le navigateur par le
  script du bas de page : un prix changé dans l'application apparaît sans
  redéploiement (exigence de Paul). Chaque valeur porte `data-fait` et son gabarit
  `data-gabarit`, où `{}` reçoit la valeur.
- **Les leçons viennent de l'application** depuis le 13/09/2026 : l'endpoint
  `/api/academy/public/jour30` sert `modulesOutils` (les leçons de chaque module
  outil, dans l'ordre, avec leur durée). `src/data/academy/lecons-outils.json` n'est
  plus qu'un secours, rafraîchi par `scripts/instantane-lecons-outils.py`.
  ⚠️ **Ne jamais reconstituer cette liste depuis `mydigipal-academy/atelier/contenu/`** :
  celle qui en venait annonçait 8 leçons et 49 min pour Claude, la production en sert
  **11 et 75 min**, et la page a affiché « Les 8 leçons » pendant deux jours.
- **Les livrables ouvrables** (`public/academy/livrables/`) viennent de la formaférence
  Claude du 09/09/2026 au Club d'affaires Protéine, construits autour d'une PME fictive
  (l'Atelier Rivière). `scripts/import-livrables-academy.py` les réimporte en retirant le
  nom du club et en neutralisant TOUTE mention d'outil (« produit avec l'IA »,
  « l'assistant a laissé passer un chiffre ») : les mêmes documents serviront sur les
  quatre pages, et y laisser le nom d'un outil qui ne les a pas produits serait faux.
  Ils portent `noindex`, sinon `check-seo` les juge comme des pages du site.
  `scripts/vignettes-livrables.py` refait les aperçus des deux langues, et les affiches
  des films sortent de ffmpeg à la troisième seconde. **Les cinq documents existent en
  anglais depuis le 13/09/2026** (`public/academy/livrables/en/`) :
  `scripts/livrables-textes.py` extrait les nœuds de texte, la traduction se fait
  dessus, le script les réinjecte, donc la mise en page ne se perd jamais.
  Matière encore disponible et non utilisée dans
  `Client Projects/Club Protéine/Formaference Claude/` : le film de présentation de 20 s,
  les sept cas d'usage du deck et les captures d'écran.
- **Pas de captures de Copilot, et il n'y en aura pas** : l'app n'en a aucune et Paul
  n'a pas la licence. Sa console porte donc DEUX SCHÉMAS, fabriqués par
  `scripts/schemas-copilot.py` et annoncés comme tels dans le chapeau : les cinq
  portes avec ce que chacune ne fait pas, puis ce que Copilot a le droit de lire et
  ses cinq angles morts. Emprunter des visuels Microsoft sur le web pour une page
  commerciale a été écarté (droits).
- **La barre est celle de la page de vente** (`BarreOutil.astro` + `Drapeau.astro`),
  sélecteur de devise et de langue compris, mais en Astro et non en React : la page
  ne charge React que pour la console et la démonstration. Les trois montants partent
  dans `data-prix` au build, donc le sélecteur répond au premier clic.
- **Gemini est volontairement plus courte** que les trois autres : cinq formulations
  achetées en français, deux en anglais. La remplir de généralités sur l'IA
  produirait du texte partagé avec les autres pages, donc du contenu dupliqué.
- **Les livrables sont partagés mais filtrés** (`livrablesDe()`) : ni Copilot ni
  Gemini ne montrent le site vitrine, aucun des deux ne rend une page web. Les deux
  films restent sur Claude.
- **Après mise en ligne** : URL finale **au niveau du mot-clé** dans Google Ads, ne
  jamais éditer les RSA (une annonce modifiée est remplacée et perd sa force et son
  historique). Mesure à trois semaines sur les mêmes 39 mots-clés.

### La page de vente renvoie vers les pages outils (13/09/2026)

`academy-v2/OutilsCartes.tsx`, **juste après le programme et avant le questionnaire**.
C'est le seul endroit qui marche : le programme se termine sur « vous choisissez un
outil, et le parcours ne garde que celui-là », donc la question « lequel ? » se pose
là, et le questionnaire qui suit aide à y répondre. Quatre cartes, une phrase, un
lien. ⚠️ Ce n'est pas le retour de la section retirée le 07/09 : c'est un aiguillage,
pas un chapitre. Les outils arrivent en propriété depuis `academy.astro` pour ne pas
embarquer le catalogue des huit pages dans l'îlot.

Chaque carte porte **la marque de son outil** depuis le 14/09
(`academy-tools/logos.ts`). ⚠️ **Fichier généré** par `scripts/marques-outils.py`
à partir des SVG gardés dans `scripts/sources-marques/logos/` : Claude, OpenAI et
Google Gemini viennent de simple-icons (CC0), Microsoft 365 Copilot de Wikimedia
Commons (version « one-color »). Ne pas retoucher les tracés à la main.
Elles sont **monochromes et rendues en `currentColor`** : les vraies marques de
Copilot et de Gemini portent un dégradé, et le système n'a qu'une couleur d'accent
sans aucun dégradé. Usage nominatif seulement, jamais à côté du logo MyDigipal
d'une manière qui suggérerait un partenariat.

### Le menu du site est revenu sur la page de vente (01/10/2026)

Demande de Paul : « on n'a pas vraiment besoin d'avoir les différentes sections de la page »,
« on pourrait remettre le menu habituel du site ». Ce qui annule la décision du 27/08.

- `academy.astro` pose `Header` (`ctaHref="#tarifs"`, libellé « Commencer » / « Get started »).
  `Barre.tsx` n'est plus rendue par `AcademyV2` ; elle ne sert plus qu'à `/academy-v1`. La ligne
  de progression et « Jour n / 30 » sont partis avec elle.
- Le bouton de l'en-tête est un lien d'ancre en Astro, hors de l'îlot : `AcademyV2` reprend son
  clic (`#header a[href="#tarifs"]`) pour passer par `allerA`, et referme le menu du téléphone.
- `Hero` prend `sousEntete` : l'en-tête du site réserve déjà 72 px dans le flux, donc la marge
  haute passe de `pt-32 lg:pt-40` à `pt-14 lg:pt-24`. Sans l'option (v1), rien ne change.
- **La barre d'outils flottante** (dans `site-assistant/Assistant.tsx` depuis le 02/10) : une capsule debout en bas à droite qui porte
  les trois devises et le visage du chat. Le menu du site n'a pas de sélecteur de devise, c'est
  donc le seul endroit où elle se change. Sous lg, seule la devise choisie se montre, un toucher
  déplie les deux autres. ⚠️ Debout aussi sur téléphone : couchée, elle faisait 119 px de large
  et couvrait la colonne des durées du programme.
- **Le visage du chat est là dès l'arrivée** (Paul : « je veux qu'il apparaisse directement,
  comme sur les autres pages »). Le seuil d'avant (grille de tarifs à l'écran, ou une minute) ne
  commande plus que l'ouverture automatique du panneau et la barre du téléphone (`mur`). La
  bulle d'accroche vient à dix secondes, comme la question de l'assistant du reste du site.
  Depuis le 02/10/2026 c'est le chat du site, en mode Academy (section suivante).
- « Client Login » est retiré de `Header.astro`, ordinateur et téléphone, sur tout le site.
- Non traité : les pages outils (`/academy/{outil}`) gardent `BarreOutil.astro`.

### Un seul chat sur tout le site, avec un mode Academy (02/10/2026)

Paul : « il y a un chat sur le site internet, mais il s'adapte en fonction de la page. Pour
l'académie, il a la connaissance de l'académie ». `academy-v2/Question.tsx` est supprimé.
`site-assistant/Assistant.tsx` est le seul panneau, chargé par `BaseLayout.astro` partout sauf
`/admin` et `/academy-v1`. Sur `/{lang}/academy` et ses pages outils (`estPageAcademy`, même
règle que l'application), il passe en mode Academy :

- **Couleurs** : `NUIT` (salle de nuit, `data-theme="nuit"` posé sur sa racine) au lieu de `JOUR`.
  Toute couleur du panneau passe par ces deux tables, jamais par une classe écrite dans le JSX.
- **Menu** : les familles de la FAQ de la formation (`question-copy.ts`), puis la question libre.
  Les faits viennent de `window.__mdpAcademy`, publié par `AcademyV2` (les mêmes que la page) ;
  une page outil ne publie rien, le panneau lit alors l'application lui-même.
- **Serveur** : `surface: 'page'` au lieu de `'site'` (`api.ts`). C'est elle qui range la
  conversation dans l'espace Google Chat et le CRM de l'Academy et fait répondre l'IA avec les
  faits de la formation. Aucun changement dans l'application : `contexteIa` savait déjà suivre
  la page. Un fil ouvert sans rien d'écrit ne change pas d'espace avec le visiteur, on en ouvre
  un neuf (`assurerFil`, champ `fs`) ; dès qu'un message est parti, la conversation reste une.
- **Devise** : `AcademyV2` publie `html[data-devise]` et l'événement `mdp-devise` ; la capsule du
  visage envoie `mdp-devise:choisir`. Sur une page outil, le panneau lit le bouton pressé de
  `BarreOutil`, et la capsule ne porte que le visage.
- **Ouverture** : seule sur ordinateur, une fois par visite, trois secondes après l'arrivée de
  `#tarifs` à l'écran ou au bout d'une minute ; sur téléphone, la phrase d'invitation.
  `#une-question` ouvre tout de suite.
- **Position sur téléphone** : au-dessus de « Commencer », sauf tant que le hero est à l'écran,
  où « Commencer » n'est pas affiché et où la capsule descend à sa place.
- Le son et le titre d'onglet à la réponse de Paul (`notif-visiteur.ts`) valent maintenant
  pour tout le site.

⚠️ **LA MESURE NE CHANGE PAS, ET C'EST VOULU.** Le conteneur GTM publié (version 98) écoute par
nom exact. Sur les pages de l'Academy, `pousser` traduit vers les événements de l'ancien
panneau avec leurs paramètres : `academy_question_open` (`question_source`),
`academy_question_faq` (`faq_id`), `academy_question_sent` (`faq_lues`, `ia_mode`). Ailleurs :
`site_assistant_open` (`assistant_mode`, `assistant_page`), `site_assistant_message`
(`assistant_page`), `site_assistant_proposal`. Vérifié le 02/10/2026 en rejouant les deux
parcours avec le réseau simulé. Changer un nom ou un paramètre casse une conversion sans erreur.

Reste hors de ce chat : le panneau du tunnel de paiement (`checkout/QuestionPaul.tsx`, dans
l'application), qui partage la conversation par le cookie `mdp_conversation`.

## Chantier en cours : la refonte du design, avec un mouvement qui explique (29/09/2026)

Demande de Paul : le passage du 25/09 (section 7 bis) a rendu le site blanc sur blanc, les
sections sombres qui ponctuaient ont disparu, les pages se ressemblent. Il veut du rythme, et
des animations qui EXPLIQUENT une notion difficile, jamais qui décorent.

- **Un seul document d'état** : `docs/refonte-design/pilotage.html`, généré par
  `docs/refonte-design/generer-pilotage.py` (on modifie les listes du script, on relance, on ne
  retouche pas le HTML à la main). Il porte l'audit, les décisions, les questions ouvertes, le
  catalogue des composants et l'avancement page par page.
- **Branche `refonte-design`**, publiée sur `main` à chaque accord de Paul donné dans la session
  (groupes 1 à 4 : `1fd65ec` ; pagination du blog et accueil : `bc32233` ; passe anglaise et services
  avant l'Academy sur l'accueil : le même soir, 30/09). Ordre de passage : pages
  IA, services, automobile, le reste, l'accueil en dernier.
- **Les maquettes** : `labo/refonte-site/` (hors du build). Trois directions sur la page Google
  Ads, `direction-a.html` (Encre), `-b` (Grille), `-c` (Atelier), comparées dans `index.html`.
  Pour les voir dans Claude-in-Chrome : `python -m http.server 4173` depuis la racine du dépôt.
- **Le socle de mouvement** (`labo/refonte-site/socle/`, futur `src/lib/motion/`) :
  - une scène est une fonction PURE du temps, `MDP.scene(el, { tenue, rendu })` ; elle joue une
    fois à l'entrée dans l'écran, s'arrête sur son instant de tenue, et porte des repères
    cliquables (`data-aller`, `data-tenir`, `data-jusqua`, `data-rejouer`) ;
  - **l'état par défaut de la page est l'état final** : sans JavaScript, sous mouvement réduit ou
    avec `?fige=1`, tout est visible. L'état de départ n'existe que sous `html.mv` ;
  - courbe signature, la A de Paul : entrée `cubic-bezier(0.15, 1, 0.32, 1)` sur 0,55 s, sortie
    `cubic-bezier(0.333, 0, 0.667, 0)` sur 0,40 s, éléments secondaires 33 ms plus tard. Le
    dépassement est réservé aux objets, jamais à un texte ;
  - une scène se VÉRIFIE posée à un instant (`el.__scene.aller(3.2)`), pas en la regardant
    jouer : dans une fenêtre en arrière-plan, `requestAnimationFrame` ne tourne presque pas.
- ⚠️ **À corriger pendant le chantier, relevé par l'audit** : `.animate-on-scroll` vaut
  `opacity: 0` sans condition dans `global.css` (61 fichiers) : sans script, le contenu des pages
  de services est invisible. Deux systèmes d'apparition cohabitent (`.animate-on-scroll` et
  `[data-reveal]`). Les sections portent des chiffres sans source (« 8.5B », « 65% », « 300% »...)
  et 196 tirets longs.
- **Les goûts de Paul en mouvement** : `projects/_shared/motion-lib/AVIS-PAUL.md`, et l'adaptation
  au web des essais dans `projects/_shared/motion-lib/ADAPTATION-WEB.md`.

### Le système Encre (étape 1, 30/09/2026, branche `refonte-design`)

Direction A « Encre » retenue par Paul. Ce que toutes les pages partagent, dans `global.css` :
- **Jetons** : classes Tailwind `bg-encre`, `bg-encre-2`, `bg-brume-clair`, `text-marque-clair`,
  `text-sur-encre`, `text-sur-encre-2` ; noms courts pour les `<style>` (`--encre`, `--brume`,
  `--marque-clair`, `--texte-sombre`, `--texte-sombre-2`, `--rayon-scene`...).
  ⚠️ Le fond brume s'appelle `brume-clair` en Tailwind : `--color-brume` est déjà un GRIS de texte
  dans `academy.css`, le redéfinir éteindrait l'Academy.
- **Fonds de section** : `.section-blanc`, `.section-brume`, `.section-encre` (lueur fixe, titres en
  blanc), et `.section-monte` pour poser une section d'encre sur la précédente (coins de 32 px,
  32 px de recouvrement). Jamais deux sections d'encre collées, 35 à 45 % de sombre par page.
- **Titres et boutons** : `.titre-grand` (H1), `.titre-moyen` (H2 de section), `.chapo`, `.rubrique`
  (une par haut de page, plus aucune au-dessus des titres de section : 53 retirées) ; `.pilules` et
  `.pilule` + `-pleine` / `-contour` / `-blanche` / `-claire`, côte à côte jusqu'à 360 px.
- **Composants refaits** : `HeroService` (panneau d'encre des résultats, trois au plus, champ `client`
  facultatif ; logos entre deux filets par `ui/BandeauLogos.astro`), `FinalCTA` (depuis le
  20/10/2026, plus de panneau bleu, que Paul a trouvé « dégueulasse » : une carte blanche sur la brume
  avec le visage de Paul, comme la porte « Nous contacter » de l'accueil ; pleine largeur sous 640 px
  pour que les deux pilules tiennent à 360 px), `ServiceFAQ` (`<details>`, deux colonnes, sans numéros, placée AVANT l'appel final),
  `TestimonialSpotlight` (section d'encre qui monte), `CaseStudyCarousel` (plus un carrousel : une
  ligne par étude, chiffres LUS dans `case-studies`, le build s'arrête sur une étude introuvable),
  `TrustedBy` (bande immobile, plus de « 50+ »), `PageHero`, pied de page en `bg-encre`.
- Le rythme de chaque page (ses sections d'encre) se fait au groupe de la page, étape 3.

### Les composants animés (étape 2, 30/09/2026)

Dans `src/components/motion/`, sur le socle `src/lib/motion/` ; à voir sur `/{lang}/test-encre`
(noindex, hors sitemap). Chaque composant embarque sa scène et ne reçoit que des DONNÉES.
- **`CarteVerre.astro`** (un objet, ce qui y entre et ce qui en sort) : `nom`, `entrees`, `sorties`,
  `retours`, `gardes`, `temps` (trois `{ titre, texte }`), `conclusion`, icônes de `ui/Icon.astro`.
  À poser dans une `.section-encre`. Sous 1 024 px, le dessin réduit aux icônes est collé sous
  l'en-tête et les libellés passent en listes (aria-hidden) sous chaque temps.
- **`RailMorphing.astro`** (un process en deux à cinq états) : `stations` `{ titre, texte, forme }`,
  formes de `src/lib/motion/formes.ts` (loupe, structure, curseur, courbe, cible, bulle). Les tracés
  de l'état final sont calculés au build. Sur fond clair.
- Vérifier une scène : `document.querySelector('[data-carte-verre]').__scene.aller(7.6)`.

### Groupe 1, les pages IA (30/09/2026, branche `refonte-design`)

`/ai`, AI Training, AI Solutions, AI Content, FR et EN. L'ordre des sections est choisi pour que
l'encre ponctue sans jamais deux sections sombres collées (commentaires dans `[slug].astro`).
- **Animations** : AI Training, la grille de mots (`components/motion/GrilleMots.astro`, CRAFT :
  chaque lettre écrit sa ligne dans un prompt d'exemple ; remplacée depuis par `GrilleSuisse`, voir
  plus bas) et la carte de verre du serveur MCP ;
  AI Solutions, le rail d'une automatisation (`AIAutomationRail.astro`) et la même carte MCP ;
  AI Content, le rail en quatre états (`AIContentProcess.astro`) ; `/ai`, un aiguillage vers les
  quatre offres, sans animation lourde.
- **Chiffres** : la note et le nombre de retours d'AI Training viennent de l'API de l'Academy
  (`faitsAcademy`, instantané en secours), dans le hero et au-dessus des avis. Les fiches MDX des
  trois pages n'ont plus de `metrics`. Les prix, remises, tailles de groupe et durées de projet
  restent : ce sont les conditions des offres.
- Sur ces pages, les cartes d'articles perdent leur image sous 640 px.

### Les deux pages pilotes, correction de cap (30/09/2026, branche `refonte-design`)

Paul a jugé le groupe 1 trop fait de listes. Règles : un visuel dominant par section, jamais une
section de texte et de listes seules ; des cartes seulement si leur contenu est distinct et qu'elles
ressortent (tailles variées, verre sur l'encre), jamais trois cartes égales par réflexe ; au moins
deux animations du labo par page. **Pilotes : `/fr/ai` et `/fr/services/ai-training`** (l'anglais
doit seulement se construire). Ensuite, arrêt et compte rendu avant toute autre page.
- **Trois nouvelles scènes** dans `components/motion/` :
  - `TableauPalettes.astro` (essai `tableau-chiffres`) : un à trois chiffres sur des volets qui
    basculent, l'unité en bleu, la phrase en texte normal. `auChargement` le lance au chargement
    (hero d'AI Training, via la prop `tableau` de `HeroService`). La taille des volets suit la
    largeur du tableau (`container-type`), pas celle de l'écran.
  - `CameraInterface.astro` (essai `demo-interface`) : la caméra glisse sur une VRAIE capture,
    tient chaque zone avec son libellé, revient au plan large ; zoom 1,5 au plus, voile en
    opacité seule. Sous 1 024 px, pas de caméra : capture à plat et cartes recadrées en CSS.
    Sert à l'Academy sur `/ai` (`public/academy/captures/{fr/,}tableau-de-bord.jpg`).
  - `GrilleSuisse.astro` (essai `grille-suisse`) : CRAFT sur douze colonnes (quatre au
    téléphone), mot révélé par une barre qui passe. Remplace `GrilleMots` sur AI Training.
- **Composants** : `sections/CartesDepartements.astro` (une grande icône, UN exemple de demande,
  la première et la dernière carte sur deux colonnes), `sections/RubanCalculateur.astro` (le
  service de la page déjà coché, sur toutes les pages services dont le calculateur connaît le
  service), `PageHero` accepte un créneau `apres`.
- **« 2 500+ personnes formées »** revient au hero d'AI Training (tableau à palettes, avec la note et
  le nombre de retours de l'API) et sur `/ai`.
- **Logos clients en couleur partout** (Paul, 30/09/2026) : plus de filtre gris dans
  `BandeauLogos`. L'automobile a suivi au groupe 3, l'accueil au groupe 5 : plus aucun logo
  client en gris sur le site (le seul `grayscale` restant est le portrait survolé du hero).

### Pilotes validés, puis le groupe 2 au même modèle (30/09/2026, branche `refonte-design`)

Paul : AI Training est « nickel, très beau boulot » et devient le MODÈLE du reste du site ; `/ai`
est validée avec une correction.
- **`/ai`** : la carte « AI Academy » porte la vidéo de présentation v4 (`presentation-v4-{lang}`,
  muette en boucle à l'écran, le son au clic, `data-offre-video`), et la section de l'Academy
  est celle de l'accueil, `accueil/Academie.astro` avec `presentation={false}`, dans un
  `<div class="accueil accueil-ai">` (accueil.css importé par la page, fond rendu transparent).
  `CameraInterface.astro` n'y est plus : la capture datait (154 leçons). Le composant reste.
- **Google Ads** : chaque format ouvre une `<dialog>` d'exemple (contenu de 72ff7cd, sans ses
  pourcentages).
- **Groupe 2** (SEO, Paid Social, Emailing, B2B, Tracking, index `/services`), en français
  d'abord (les textes anglais suivent les mêmes gabarits et se construisent) :
  - classes communes dans `global.css` : `.carte`, `.carte-verre` (sur l'encre), `.carte-encre`,
    `.tuile` (+ `-pleine`, `-grande`), `.puces`, `.titre-carte` ;
  - quatre nouvelles cartes de verre, une notion par page : `donnees-seo.ts` (ce qu'un assistant
    IA lit et cite, le LLMO), `donnees-emailing.ts` (l'automation cross-canal),
    `donnees-abm.ts` (l'ABM), `donnees-tracking.ts` (le serveur et le consentement) ;
  - `ui/Marque.astro` : une marque par son nom, en couleur, depuis `logos-outils.ts` (31 marques
    simple-icons) ; LinkedIn par son glyphe ; sinon une icône neutre, jamais une fausse marque.
    Salesforce, Marketo et Pipedrive (TrackingTools) restent chargés depuis leurs sites
    d'origine, faute de marque libre ;
  - les vidéos SEO et Emailing ont leurs affiches (`public/videos/{seo,emailing}/*.jpg`), prises
    à la troisième seconde avec le ffmpeg statique du paquet npm `@ffmpeg-installer/linux-x64`
    (pas de ffmpeg dans l'environnement cloud) ;
  - `?fige=1` fige aussi les compteurs `data-counter-section` (`lib/scroll.ts`).
- **Gardé et signalé, pas retiré** : les chiffres de marché et de l'agence de ces pages (53 %,
  50+, -68 %, 0 %, 40 %, 73 %, +68 % / 3 h / 74 %, 4,9 Mrd, -45 % / +3,2x / +180 %, 36-40 €,
  4,6 Mds, 41 %, 40x, 67 %, 40 %, 3x, « Partenaire certifié »...). Les quatre vignettes
  « Nos créations » de Paid Social, des aplats sans image, ont été retirées.

### Groupe 3, les pages automobile (30/09/2026, branche `refonte-design`)

Groupe 2 validé par Paul (« une bonne base ») ; la passe dédiée au mouvement viendra plus tard.
`/automotive` et les trois pages (Google Ads, Paid Social, Dynamic Ads), en français, au modèle
d'AI Training. Les scènes sont dans `motion/donnees-automobile.ts` : `railParcours` (le tunnel
d'un concessionnaire, sur `/automotive`), `carteCompte` (une campagne par marque, un groupe par
modèle, Google Ads), `railFormulaire` (du formulaire Meta au CRM puis retour à Meta, Paid Social),
`carteStock` (le stock devient l'annonce, Dynamic Ads). Plus un tableau à palettes par page,
lu dans les `metrics` de la fiche.
- ⚠️ **`isDynamicAds` manquait au schéma** de la collection : la validation le retirait, et les
  trois sections des Dynamic Ads (`DynamicAdsFlow`, `Channels`, `ROI`) n'avaient JAMAIS été
  affichées. Le champ est dans `content.config.ts` ; les sections sont restylées, avec des
  chiffres sans source (10 h, 3x, 2,9 Mrd, 2 Mrd, 90 %) laissés à la décision de Paul.
- **Logos à surface égale** : `lib/logos-mesures.ts` (`mesurerLogos`) prend la version détourée de
  l'accueil quand elle existe, sinon lit la taille du fichier au build (sharp) ; `BandeauLogos`
  n'applique la surface égale qu'aux logos qui portent `largeur` et `hauteur`, donc AI Training
  ne bouge pas. `HeroService` accepte `titreLogos`. Le défilé gris `AutomotiveClients` n'est plus
  rendu (les logos sont dans le hero), `AutomotiveMidCTA` est remplacé par le ruban.
- `AutomotiveWhySection` choisit son visuel dominant par la donnée : la carte passée en créneau,
  sinon les raisons dont le titre commence par un chiffre (« 47% taux de conversion »), sinon
  l'image. `AutomotiveServices` et `AutomotiveTeam` prennent un `fond`.
- Les preuves des pages automobile sont les études de cas Théobald, Vulcain et DMD
  (`CaseStudyCarousel`, fond encre, un verbatim par page). Le logo de ce composant est désormais
  plafonné à 36 px : celui de Théobald débordait de sa plaque (aussi sur `/services/google-ads`).
- Icônes ajoutées : `monitor`, `video`, `shopping-cart`, `dollar-sign`, `pie-chart` (un nom
  inconnu de `Icon.astro` rend une loupe, sans erreur).

### Groupe 4 : études de cas, blog, contact, recrutement, légal, 404 (30/09/2026, `refonte-design`)

Groupe 3 validé par Paul ; les chiffres sans source affichée sont GARDÉS partout (décision de Paul).
- **Études de cas** (`case-studies/[slug].astro`) : le logo du client se forme en particules
  (`motion/RevelationLogo.astro`, essai `particules-texte`, Canvas 2D), des points pris dans les
  COULEURS du logo, puis le vrai logo monte ; la toile couvre la section (premier ancêtre
  positionné) et passe sous le texte (le texte porte `relative z-[1]`). Le logo vient de
  `LOGOS` de l'accueil (détouré), à surface égale. Chiffres sur le tableau à palettes dans le
  panneau d'encre, défi et solution sur l'encre avec la photo du cas.
  ⚠️ **`lib/rehype-parties-cas.mjs`** découpe le récit en `<section class="cas-partie">` par titre
  de niveau 2 (la stratégie sur la brume, « Les résultats » sur l'encre, en pleine largeur par
  ombre portée et `clip-path`). Il ne s'applique qu'aux fichiers de `content/case-studies`.
- **Blog** : l'article le plus récent à la une sur l'encre ; la recherche et les deux filtres
  gardent leurs identifiants (`blog-search`, `category-filter`, `industry-filter`, `.blog-card`
  et ses `data-*`). Le texte des articles n'est PAS touché : les tirets longs des données
  structurées sont retirés à l'écriture du JSON-LD (`ArticleSchema`, `sansTiret`).
- **Contact** : ⚠️ rien n'a changé DANS le formulaire (identifiants, noms des champs, `AntiSpam`,
  script d'envoi vers `academy.mydigipal.com/api/site/contact`, `form_start`/`form_abandon` de
  BaseLayout). Testé de bout en bout le 30/09 avec l'envoi intercepté.
- Pages légales : sommaire collé à gauche (`#partie-n`). 404 : le code sur le tableau à palettes.
  La 404 servie est `dist/404.html`, construite une fois, donc en anglais sur toutes les adresses.
- **Index du blog paginé** (Paul, 30/09/2026) : douze articles par page (`lib/blog-pages.ts`,
  `ARTICLES_PAR_PAGE`), pages statiques `/{lang}/blog` puis `/{lang}/blog/page/2`… (jamais
  `/page/1`), contenu dans `components/blog/IndexBlog.astro`. Titre et description uniques par
  page, `rel="prev"`/`rel="next"`, pages 2+ au sitemap langue par langue. La recherche et les
  filtres portent sur TOUS les articles : au premier usage, le script lit
  `/{lang}/blog/articles.json` (hors sitemap) et remplace la grille ; sans filtre, la grille de
  la page revient. L'article à la une ne vit que sur la page 1.

### Groupe 5 : l'accueil (30/09/2026, en ligne depuis `bc32233`)

Demande de Paul : garder la vidéo de l'Academy, replier ce qui suit, logos en couleur. Paul a
validé la page (« L'accueil me va »), puis demandé les services AVANT l'Academy : l'ordre est
depuis `Visages`, `Bandeau`, `Offre`, `Academie`, `Avis`, `Resultats`, `Articles`, `Portes`.
- **Les plis de l'Academy** (`Academie.astro`, propriété `replie`, l'accueil seul) : les écrans
  de l'application et les films parlants sont dans deux `<details>` natifs. Leur texte est dans
  le HTML servi ; le pli s'ouvre vers le bas sous son titre, qui ne bouge pas (mesuré au pixel).
  ⚠️ Un élément dans un `<details>` fermé peut être compté « à l'écran » par un
  IntersectionObserver (surface nulle) : les scripts vérifient `pli.open` et écoutent `toggle`.
  Rien ne se charge ni ne joue pli fermé ; refermer arrête la vidéo. `accueil_pli_ouvert`
  (dataLayer) mesure l'ouverture. `/ai` n'a pas de pli : même DOM qu'avant (balise dynamique
  `Pli` = `details` ou `Fragment`).
- **Rythme** : l'Academy (sa nuit) et `Resultats` (encre) sont deux sections qui montent
  (`section-monte`), jamais collées ; `Offre` et `Avis`, qu'elles recouvrent, ont 32 px de plus
  en bas pour elles.
  Sombre 34 à 40 % de 360 à 1 440 px.
- **Logos en couleur** : bandeau, onglets des avis, fiche des services ; dans `Resultats`, sur
  une plaque blanche (sur l'encre, un logo sombre disparaîtrait, un fichier sur fond blanc
  ferait un rectangle).

### La passe anglaise (30/09/2026, toutes les pages refaites)

Demande de Paul : tirets, tournures, casse. Le français n'a PAS bougé : son texte (plis, fenêtres
et réponses fermées compris) a été extrait avant et après et comparé ligne à ligne, seule la 404
(commune aux deux langues, servie en anglais) diffère.
- **Casse de phrase en anglais aussi** (titres, boutons, libellés, étiquettes des chiffres), comme en
  français. Gardés tels quels : les noms de produits et d'offres (Google Ads, Paid Social, AI Academy,
  Performance Max, Lead Gen Forms, Stories & Reels, Meta Pixel, Waze Ads, MCP Starter…), les balises
  `<title>` SEO, les titres des documents légaux (Privacy Policy, Terms of Service), les intitulés de
  poste des témoignages, les titres d'articles, et la taxonomie du blog (« Marketing Ops », « Paid Ads »).
- **Aucun tiret long en anglais** hors citation client mot pour mot (Quantum Metrics). Le trait
  d'union employé comme tiret (« TikTok - we craft ») est remplacé aussi.
- **Montants à l'anglaise** : « €150K », « €0.20 », « €37 », « 47% », « €6,500 ». Les découpages du
  tableau à palettes (`automotive/[slug].astro`, `automotive/index.astro`) et de
  `AutomotiveWhySection` acceptent le symbole avant le chiffre.
- Le libellé d'un chiffre perd sa majuscule pour se lire après le nombre, SAUF s'il commence par un
  sigle ou une marque (« +125% Facebook conversions ») : `case-studies/[slug].astro`, leur index,
  `CaseStudyCarousel`.
- `BandeauLogos` écrit en `alt` le nom anglais des groupes sur les pages anglaises (« Theobald Group »),
  le fichier généré des logos gardant le nom français.
- ⚠️ **Le formulaire de contact n'a pas été touché** : ses options (« Content Creation », « Full
  Strategy »…) sont envoyées telles quelles au CRM comme valeurs.
- Restent à trancher par Paul : l'orthographe mêle britannique (textes récents : optimisation,
  programme) et américaine (textes anciens : optimization) ; le haut de la page contact annonce
  « 339 reviews » quand l'API en compte 497.

### Les éléments flottants partagent une seule mesure : `--bandeau`

Branche `flottants-sans-recouvrement` (commit `5b0e768`), fusionnée et en ligne depuis le 30/09/2026 (`1fd65ec`).
`CookieConsent.astro` publie la hauteur du bandeau dans `--bandeau` sur `<html>` quand il
s'affiche, se retire ou change de vue. `StickyCalculatorCTA` et `academy/AppelFlottant` s'en
servent dans leur `bottom`. Un nouvel élément flottant fait de même, et ne mesure rien lui-même.
⚠️ Le bandeau entre en glissant pendant 300 ms : une mesure de sa POSITION prise pendant ce
glissement donne une hauteur partielle. `Assistant.tsx` et la bulle de reprise de
`BaseLayout.astro` lisent donc sa classe `translate-y-0` et sa hauteur.

**Une zone qui porte son propre chiffrage se déclare par `data-sans-cta-flottant`** (14/10/2026,
le simulateur d'AI Training) : tant qu'elle est à l'écran, `StickyCalculatorCTA` s'efface (classe
`cta-efface`) et l'assistant tait sa question d'accroche (le visage et « Paul a répondu » restent).
Le test se fait au défilement par `getBoundingClientRect`, pas par un IntersectionObserver, qui ne
se déclenche pas dans un onglet caché et rendait la chose invérifiable.

## La page AI Training refaite (14/10/2026, EN LIGNE sur `/{lang}/services/ai-training`)

Pilotage : `docs/ai-training-refonte/index.html` (questions de prix, maquettes, décisions de Paul).
Basculée le 14/10 au soir sur validation de Paul (« la nouvelle, elle est très bien ») : la page vit
dans `services/ai-training.astro` (route statique) et `[slug].astro` ne génère plus `ai-training` ;
l'ancienne page et ses sections propres ne sont plus rendues (« qu'on n'en ait plus qu'une »).
`ai-training-v2.astro` n'est plus qu'un renvoi en `noindex` qui garde le `#chiffrage&...`.

- **La gamme (Paul, 14/10)** : une séance de 3 h (le format qu'il préfère) ou une journée, à distance
  ou en présentiel, l'Academy en option. Plus de séances d'une ou deux heures, plus de one-to-one ni de
  « grand format » présentés à part.
- **UNE grille de prix** : `src/lib/formation/grille.ts`, prix FIXÉS dans chaque devise (euros, livres,
  dollars), jamais convertis. 10 à 15 personnes idéal, +15 % de 21 à 50, +50 % au-delà (webinaire),
  remises de volume -5 à -20 %, déplacement depuis Londres par destination plus nuits d'hôtel,
  parcours techniques au double de l'ancienne grille, Academy hors taxes (prix TTC de l'API / 1,2 en
  euros et en livres) à -30 % avec une formation. Validés par Paul le 14/10 au soir : le barème du
  déplacement par destination, +50 % au-delà de 50 personnes (il a préféré garder la majoration à un
  forfait webinaire), les -30 % avec toute formation, les livres par défaut aux anglophones du
  Royaume-Uni. Le calculateur (`calculator/data/ai-training-services.ts` lit la
  grille : séance de 3 h, journée, écart du présentiel par séance, déplacement Paris par défaut,
  -15 % dès 5 séances) et l'accueil (« la séance de 3 h ») la suivent depuis la bascule. Le
  calculateur reste en euros convertis au taux, la page en prix fixés par devise.
- **Le moteur** : `src/lib/formation/moteur.ts`, fonctions pures (`chiffrer`, `recommandation`,
  `montant`, `versAdresse` / `depuisAdresse`). Tests : `npm run test:formation` (Node 24 lit le
  TypeScript ; cas nommés calculés à la main). L'état part dans l'adresse en `#chiffrage&n=...&c=EUR`,
  lisible : un lien partagé ou une proposition commerciale rouvre la page pré-réglée.
- **L'îlot** `components/formation/TarifsFormation.tsx` (`client:load`) : les deux formats (prix PAR
  PERSONNE en vedette, Paul : « ça donne l'impression que c'est vraiment pas cher »), l'Academy, le
  simulateur, la fenêtre du devis. `?envoi=test` n'envoie rien (charge utile dans la console). Depuis
  le 20/10/2026 le devis part par le devis unique (section 3 ter) : le simulateur écrit ses réglages
  dans le panier et l'envoi est celui du calculateur (`calculator_form_submit`, origine `formation`).
  Mesure des réglages : `training_simulator_change`, `training_format_select`, `training_quote_share`,
  `training_quote_open`.
- **Deuxième version (14/10 au soir, retours de Paul : « pas assez d'animation, pas assez détaillé »)** :
  le simulateur n'est plus collé aux prix. Trois îlots `TarifsFormation` (`partie` = `formats`,
  `academy`, `simulateur`) partagent l'état par l'événement `mdp-formation:etat`. Ordre : hero (scène),
  formats (encre), `SeanceTroisHeures` (la séance minute par minute, d'après les séances réellement
  données, sans nom de client), `ParcoursFormation` (débutant, intermédiaire, puis agents,
  automatisations, serveur MCP, l'IA dans toute l'entreprise), `FriseInclus` (« ce qui est compris »
  sur le rail `RailMorphing`, Paul préférait l'ancienne section animée à la liste), CRAFT et sécurité,
  `ApresFormation`, par métier, `PreuvesFormation`, l'Academy (vidéo `presentation-v4-{lang}`, son au
  clic ; Paul a refusé la démo `programme.mp4`), le simulateur, la FAQ.
  Réutilisés avec de nouvelles options sans effet ailleurs : `TrainingUseCases` (`fond`, `premiers`),
  `TrainingAgenda` (`fond`, `securiteForte`), `ServiceFAQ` (`contenu`, FAQ dans
  `data/formation/faq.ts`), `HeroService` et `FinalCTA` (`lienBudget`), `HeroService` (slot `panneau`
  et `chiffres`), `SceneLabo` (`controles` : barre de progression, pause au clic, aller à un instant), `portraitMobile` : sous 768 px, la même scène en version verticale `?p=1`, 1080 x 1350,
  seule celle de l'écran se charge). La scène `formation-sur-mesure` porte ce mode portrait
  (`#stage.p`, objet de mise en page `L`) : à 390 px, le carré rendait ses noms à 6 px.
- **Les avis** : l'export des 497 retours est dans `mydigipal-academy/atelier/retours/`.
  `scripts/avis-formation.py` en tire `data/formation/stats-avis.json` (animation 9,5/10 sur 494 notes,
  85 % de 9 ou 10, 12 entreprises) ; la note globale reste celle de l'API (9,4, arbitrage de Paul).
  Les verbatims (`data/formation/avis.ts`) sont mot pour mot, avec la ligne de l'export ; l'autre langue
  est une traduction, signalée sous la citation. Auteur prénom + initiale. Jamais On Train.
- **Le hero** : plus de tableau à palettes sur cette page (Paul : « j'aime pas cette animation avec les
  chiffres qui défilent »), ni de chiffre qui bascule. À la place, la scène du labo
  `formation-sur-mesure` (`_shared/motion-lib/labo/essais/`, copiée dans `public/motion/` et
  `public/motion/en/`, langue lue dans l'adresse) : la visio de diagnostic et les demandes qui
  s'écrivent, le programme où le logo du client se forme en particules d'or, puis les trois cartes
  en salle (la vraie photo de La Poste), à distance, en ligne. Une première scène faite à la main
  dans le composant a été jugée « dégueulasse » et supprimée : les scènes se font au labo.
- **Contact** : « Formation IA » / « AI Training » dans les puces, cochée par `?topic=formation`,
  `mcp`, `parcours-technique` ou `technical-track`.

## La page Creative design (EN LIGNE et indexée depuis le 20/10/2026, validée par Paul)

`/{lang}/services/creative-design` (route statique `services/creative-design.astro`, pas de fiche MDX :
son entrée du sitemap et de `llms.txt` est écrite à la main dans `sitemap.xml.ts` et `llms.txt.ts`).
Elle est dans le menu Services et le pied de page (après Paid Social), dans l'index des services
(la grille comble sa dernière rangée selon le nombre de cartes) et dans « Ce qu'on fait » de l'accueil. Pilotage : `docs/creative-design/pilotage.html`.
Message voulu par Paul : l'IA à fond (Claude, Nano Banana, Higgsfield) et des humains qui relisent et
décident ; beaucoup de créas, vite, bien faites. Les landing pages n'y sont PAS (page à part plus tard).
- **Une grille** : `src/lib/creative/grille.ts`, celle du document « Creative pricing and request » du
  Hub Exaforce en dollars, euros et livres RONDS fixés par devise ; paliers écrits en toutes lettres.
  Moteur et tests : `lib/creative/moteur.ts`, `npm run test:creative` (les six exemples Exaforce).
- **Calculateur** : depuis le devis unique (section 3 ter), le domaine `creative-design` pose les
  questions du simulateur (jeux, canal, vidéos, langues, une fois ou chaque mois). Les forfaits
  mensuels de `calculator/data/creative-design-services.ts` ne servent plus qu'au bloc « Création
  de Visuels » de Paid Social (360, 760, 1 560 €).
- **Simulateur** : `components/creative/TarifsCreative.tsx` (deux îlots, prix et simulateur, état
  partagé par `mdp-creative:etat`, adresse `#devis&j=...&c=EUR`, `?envoi=test` n'envoie rien),
  styles de `formation/tarifs.css`. Le devis part sur `/api/site/devis` avec un bloc `creative`
  (branche `creative-mails.ts` de l'application, 20/10), puis par le devis unique le soir même.
  Événements : `creative_simulator_change`, `creative_quote_open`, `creative_quote_share` ; l'envoi
  pousse `calculator_form_submit` (origine `creative`).
- **Scènes** : cinq essais du labo `crea-*` (lot 10), copiés par `python scripts/scenes-creative.py`
  dans `public/motion/` et `/en/`. Toutes ont leur version verticale (`?p=1`, 21/10/2026, aucun texte
  sous 30 px), posée par `SceneLabo portraitMobile`. La frise de `crea-revue` porte « Un exemple, sur une
  matinée » (heures gardées).
- **Après l'envoi** (tous les formulaires du site, 21/10/2026) : remercier, puis « regardez tout de suite
  dans vos courriers indésirables » (`lib/expediteur-confirmations.ts`, `devis/Remerciement.tsx`).
- **Réalisations** : Servion oui, ControlAI JAMAIS (Paul) ; sinon la marque fictive Atelier Rivière
  (`creative/BanniereMini.astro`). Vidéos Servion réencodées dans `public/videos/creative/`.


## La page Création de site (en ligne depuis le 16/12/2026)

`/{lang}/services/website-creation` (route statique `services/website-creation.astro`, pas de fiche MDX :
entrée du sitemap et de `llms.txt` écrite à la main, comme Creative design). Elle est dans le menu
Services et le pied de page (« Création de site » / « Website creation », après Creative design) et dans
l'index des services. C'est la cible du crédit « Site créé par MyDigipal » des pieds de page de
nissan.nc et top-occasions.nc.
- **Composants** : `src/components/site-web/` (HeroSite, CeQuOnFait, Realisations, PourquoiNous,
  Demarche, CadreNavigateur qui habille une capture d'une barre de navigateur) ; FAQ dans
  `src/data/site-web/faq.ts`. `FinalCTA` a une prop facultative `portes` pour remplacer ses deux boutons.
- **Réalisations** : vraies captures ordinateur en `public/images/realisations-sites/` (1440 et 800 px,
  WebP), prises avec Chrome sans fenêtre (fenêtre haute, recadrée au-dessus du bandeau cookies).
  nissan.nc, top-occasions.nc, lamarinaclichy.fr, housebuyers.wales. Aucun chiffre de résultat.
- **Contact** : case « Création de site » / « Website » dans les sujets, cochée par `?topic=site`.
## Chantier à venir : les pages IA (demande de Paul du 25/08/2026)

Paul veut vendre l'Academy en priorité, puis « refaire un petit peu » les autres pages IA.
- **`/[lang]/ai`** doit présenter quatre solutions : l'AI Academy (en ligne), la formation en
  présentiel ou à distance (AI Training), les solutions d'automatisation (AI Solutions), et la
  création de contenu IA (AI Content), dont Paul doute qu'elle reste une page à part (« c'est un
  peu des automatisations qu'on crée »). Fait le 25/08 : l'Academy est entrée en tête de la
  liste, le bouton principal du hero mène à `/academy`, le sous-titre de la formation dit
  « en présentiel ou à distance ». Le reste de la page est intact : hero violet à orbes,
  chiffres « 300 % / 50+ / 100+ » non sourcés, trois cartes à dégradés. C'est le look par
  défaut d'une IA (skill `design-taste-frontend`), à refondre, pas à retoucher.
- **`/services/ai-training`** (vend la salle et le distanciel), **`/services/ai-solutions`**,
  **`/services/ai-content`** : à revoir dans la foulée, avec la question de fusionner AI Content
  dans AI Solutions. Le style de l'Academy (salle de nuit, or, Space Grotesk) n'est pas celui du
  site ; décider avant de refondre si les pages IA adoptent une teinte commune.


### La chaîne du stock et le graphique Vehicle Ads (01/10/2026, `main`)

Demande de Paul après l'audit flash Jallu-Berthier (« j'adore l'animation, mets-la sur le site ») :
- **`motion/ChaineStock.astro`** : le stock qui devient des annonces, en isométrie (voitures, flux,
  Merchant Center et ses trois logos, annonces, acheteur qui repart). Cinq étapes qui s'allument à
  côté de la scène. `fond="encre"` ou `"clair"`. Elle remplace la carte de verre `carteStock` et les
  quatre cartes numérotées dans `DynamicAdsFlow`.
- **`motion/GraphiqueCumul.astro`** : conversions cumulées en barres, coût par conversion en courbe,
  quatre mois d'un groupe multi-marques non nommé (chiffres réels). Le cumul est voulu : la série
  mensuelle fait un pic en mars, que Paul a refusé.
- Les deux scènes sont dans **`motion/scenes-vehicle-ads.js`** (`creerFlux`, `creerGraphique`), hors
  du socle `MDP.scene` : elles BOUCLENT tant qu'elles sont à l'écran (choix de Paul sur l'audit), et
  rendent l'image finale sous mouvement réduit ou `?fige=1`. Pour vérifier un instant :
  `document.querySelector('[data-chaine-stock]').__render(8.6, true)`.
- **`sections/automotive/VehicleAdsResultats.astro`** : sur `/automotive` (brume, avec la chaîne et
  un lien vers Dynamic Ads, après le rail du parcours), sur Dynamic Ads (blanc, graphique seul,
  après la chaîne). Logos des trois plateformes : `public/images/plateformes/`.

### La page Dynamic Ads en cinq temps (01/10/2026 au soir, `main`)

Retour de Paul sur la page : « trop d'informations, ça se mélange », la section des plateformes
sans visuel, le ROI « juste des chiffres », et rien qui montre le remarketing. Elle se lit
maintenant en cinq temps, chacun dit une chose une seule fois :
1. **Comment ça marche** (encre) : la chaîne du stock, `DynamicAdsFlow`.
2. **À quoi ça ressemble** (brume) : `DynamicAdsChannels` réécrit, « Un catalogue, trois vitrines ».
   Google s'appelle **Google Vehicle Ads** et porte le vrai logo de Google ; sous chaque
   plateforme, la maquette de l'annonce telle qu'elle la montre (vignettes au-dessus des résultats,
   publication du fil, carré Instagram). Les puces de formats et les audiences de marché
   (2,9 Mrd, 2 Mrd, 90 %) sont retirées.
3. **Pourquoi ça ramène des acheteurs** (encre) : `motion/BoucleRemarketing.astro`, quatre temps
   (il regarde une voiture, il repart, la voiture le retrouve, il demande un essai), le texte à
   gauche, l'écran à droite, avance automatique à l'écran, clic sur un temps pour y aller.
   Sans script ou avec `?fige=1` : les quatre écrans côte à côte. Pour vérifier un temps :
   `document.querySelector('[data-boucle-remarketing]').__aller(2)`.
4. **Ce que ça donne** (brume) : le graphique, puis l'avant et l'après de `DynamicAdsROI`, qui
   n'est plus une section (créneau de `VehicleAdsResultats`). La rangée 85 %, 7x, 10 h, 3x est retirée.
5. Équipe, études de cas, questions, appel final.

Ne sont plus rendus sur cette page (les données restent dans la fiche) : le « pourquoi » et son
image, les six étapes de `services`, les trois cas d'usage, les trois résultats de `benchmarks`.
Les voitures des maquettes sont dessinées (`ui/VoitureMaquette.astro`, trois teintes, celles de
la chaîne) : le site n'a pas de photo de voiture libre, et une photo de stock d'un client n'a
rien à faire sur une page publique. Le dessin est une berline, les textes disent « berline ».

### Google Ads et Paid Social automobile, sur le même principe (01/10/2026 au soir, `main`)

Paul a validé la page Dynamic Ads (« vraiment, vraiment bien ») et demandé la suite.
- **Google Ads** : le pourquoi et la carte du compte (encre), puis
  `sections/automotive/CampagnesSearch.astro` (blanc), **une campagne par situation** (lancer un
  modèle, écouler l'occasion, remplir des portes ouvertes) avec pour qui, où l'on arrive, les
  mots-clés et l'annonce telle que Google l'affiche. ⚠️ Le build s'arrête si un titre sort de
  22 à 30 caractères ou une description de 80 à 90. Puis `AnnoncesMaquettes variante="google"`
  (brume) : remarketing Display, YouTube, Google Vehicle Ads, chacun avec sa maquette.
- **Paid Social** : le pourquoi (encre), `AnnoncesMaquettes variante="social"` (brume) : vidéo
  verticale, offre du mois, formulaire intégré ; puis le rail du formulaire au CRM (blanc).
- **Les six cartes de `services` et les trois `useCases` ne sont plus rendus sur aucune des trois
  pages** (`AutomotiveServices` et `AutomotiveUseCases` ne sont plus importés ; les données restent
  dans les fiches). Les résultats de `benchmarks` restent sur Google Ads et Paid Social.
- `ui/VoitureMaquette.astro` a trois formats : `paysage`, `carre`, `portrait` (vidéo verticale).

### La carte à trois vitrines sur Dynamic Ads et Paid Social (02/10/2026, `main`)

Demande de Paul en préparant l'audit Hess : la section « À quoi cela ressemble » des audits
automobiles manquait sur le site, « que ce soit pour paid social, mais aussi pour les dynamic ads ».
- **`motion/CarteVitrines.astro`** : le plateau animé des audits (trois repères, le texte, les puces
  de ce que l'acheteur tape ou de l'audience visée, une flèche, puis l'annonce sur une carte qui
  pivote). Elle avance toute seule tant qu'elle est à l'écran, un clic sur un repère y va. Les
  maquettes arrivent par les créneaux `face0`, `face1`, `face2` (noms statiques, Astro refuse un
  `slot name` calculé). Sans script, sous mouvement réduit ou avec `?fige=1` : les trois à la suite.
  Pour vérifier une vitrine : `document.querySelector('[data-carte-vitrines]').__aller(2)`.
- `DynamicAdsChannels` (Google Vehicle Ads, Facebook, Instagram) et `AnnoncesMaquettes
  variante="social"` (vidéo verticale, offre du mois, formulaire intégré) posent leurs maquettes
  existantes sur cette carte : la grille de trois cartes blanches n'est plus rendue sur ces deux
  pages. La variante `google` d'`AnnoncesMaquettes` (page Google Ads) garde sa grille.
- Sous 1024 px : une colonne, la carte à plat, les puces en ligne. Vérifié à 390 px.

### La page Automobile refaite (07/10/2026, en ligne)

Demande de Paul : « une belle description de ce qu'on sait faire dans l'automobile », inspirée
des audits flash et des animations du labo. `src/pages/[lang]/automotive/index.astro` : hero aux
chiffres de l'agence (150+ concessions, confirmé par Paul ; 150 000 € gérés par mois ; 10 600
contacts), rail du parcours, puis les leviers rangés par problème (ceux de
`src/data/etudes-classement.ts`), chacun avec sa scène (labo via `SceneEtude` et son `jeu`, ou
composants du site), un chiffre LU dans la fiche de son étude (le build s'arrête si une fiche
change) et le lien vers elle ; la chaîne du stock, les portes ouvertes au défilement, les trois
leviers, les sept groupes, l'estimateur, la méthode et l'équipe automobile, les verbatims, la FAQ.
Une même scène n'apparaît qu'une fois sur la page. `/{lang}/automotive-apercu` (l'aperçu montré
à Paul) n'est plus qu'un renvoi en `noindex`.
