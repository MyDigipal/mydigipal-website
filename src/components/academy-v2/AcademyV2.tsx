import { useEffect, useState } from 'react';
import { avecSuffixe, taxeDe } from '../academy/taxe';
import {
  AVIS_REPLI,
  ENDPOINT,
  SYMBOLE,
  prixDe,
  prixEntree,
  type Devise,
  leconsGratuit,
  leconsComplement,
  leconsProgramme,
  temoignagesPublics,
  type Jour30Data,
  type Locale,
} from '../academy/data';
import { formatPrice } from '../academy/offres';
import { captureAdClickIds, useLienApp } from '../academy/track';
// ⚠️ Les sections viennent de la page EXISTANTE, elles ne sont pas réécrites.
// Le câblage MCP animé, le récit avec ses cartes et son rail, les logos
// clients, le sélecteur de langue et le vrai logo vivent là-dedans, et une
// version « simplifiée » écrite à côté les perd tous (erreur du 06/09/2026).
// Cette page ne fait que CHANGER L'ORDRE et ajouter deux sections.
import { allerA } from '../academy/ancre';
import Hero from '../academy/Hero';
import LeCompte from '../academy/LeCompte';
import Diplome from '../academy/Diplome';
import Maison from '../academy/Maison';
import AppelFlottant from '../academy/AppelFlottant';
import { copyV2 } from './copy-v2';
import { ETAPES, MODULES, modulesDe } from './modules';
import Profil from './Profil';
import Questionnaire from './Questionnaire';
import Programme from './Programme';
import Tarifs from './Tarifs';
import OutilsCartes, { type CarteOutil } from './OutilsCartes';
import Preuves, { type LogoPreuve } from './Preuves';
import { FilmsSalle } from './SectionsFilms';
import Presentation from './Presentation';
import Anime from './Anime';
import { AgentsAnimes, FilmsGalerie, VisiteAnimee } from './SectionsAnimees';
import OffreCourte from './OffreCourte';
import RecitCourt from './RecitCourt';
import { jour30Copy } from '../academy/copy';
import './vente.css';

/**
 * La page de vente, seconde formule.
 *
 * ⚠️ Elle NE REMPLACE PAS `/{lang}/academy`, qui reste en ligne et reçoit les
 * campagnes. Paul, 06/09/2026 : « tu ne remplaces pas la page existante, tu
 * builds une nouvelle page qui soit à l'effigie de cette nouvelle formule ».
 *
 * ⚠️ Et surtout : « tu reprends la page existante, tu fais des améliorations
 * dans la STRUCTURE ». Une première tentative avait réécrit chaque section en
 * version simplifiée. Elle a perdu le câblage MCP animé, les cartes du récit,
 * le rail de progression, les logos clients, le sélecteur de langue et le logo
 * lui-même. Ne pas recommencer : ici on importe les sections existantes et on
 * change leur ORDRE.
 *
 * Ce qui est réellement neuf, et pourquoi : la page mesurée le 06/09 faisait
 * 21 235 px, dont 37 % pour le récit et 3,8 % pour décrire la formation. Google
 * dit la même chose de son côté (`post_click_quality_score` BELOW_AVERAGE sur
 * les vingt mots-clés notés). Donc deux ajouts, et deux seulement :
 *   1. une section « Le programme », qui décrit les vingt-trois modules des deux
 *      parcours, avec « Mettre en œuvre » qui porte enfin les agents, les
 *      serveurs MCP et les chaînes ;
 *   2. une grille de tarifs à deux formules et un nombre de licences, sans la
 *      session ni l'audit flash.
 */
export default function AcademyV2({
  locale,
  initial,
  outils = [],
  logos = [],
}: {
  locale: Locale;
  initial: Jour30Data;
  /** Les pages outils publiées, passées par la page Astro. */
  outils?: CarteOutil[];
  /** Les logos de la bande sous le hero, préparés par la page Astro. */
  logos?: LogoPreuve[];
}) {
  const [data, setData] = useState(initial);
  // La devise du visiteur : l'euro sur la page française, le DOLLAR sur la page
  // anglaise (Paul, 16/09/2026 : « pour la page anglaise, même sur tous les
  // endroits où il y a les prix, ça devrait être en dollar »). Elle se change
  // dans la barre, et elle suit jusqu'au tunnel, où seul le pays décide la TVA.
  const [devise, setDevise] = useState<Devise>(locale === 'en' ? 'USD' : 'EUR');
  // Une annonce peut imposer la devise de son pays (Paul, 27/09/2026 : « quand on
  // fait les campagnes vers le UK, ça devrait ramener vers la devise en pound ») :
  // `?devise=GBP` dans l'URL de l'annonce. Lu après le montage, sinon le HTML
  // statique et le premier rendu ne s'accorderaient pas.
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get('devise')?.toUpperCase();
    if (d === 'EUR' || d === 'GBP' || d === 'USD') setDevise(d);
  }, []);
  // La devise est publiée pour le chat du site, qui porte le sélecteur dans la capsule de
  // son visage et s'en sert pour les prix de sa FAQ (02/10/2026, un seul chat sur le site).
  // Il vit hors de cet îlot : la page lui dit sa devise, et il lui dit quand on en change.
  useEffect(() => {
    document.documentElement.dataset.devise = devise;
    window.dispatchEvent(new Event('mdp-devise'));
  }, [devise]);
  useEffect(() => {
    const choisir = (e: Event) => {
      const d = (e as CustomEvent<Devise>).detail;
      if (d === 'EUR' || d === 'GBP' || d === 'USD') setDevise(d);
    };
    window.addEventListener('mdp-devise:choisir', choisir);
    return () => {
      window.removeEventListener('mdp-devise:choisir', choisir);
      delete document.documentElement.dataset.devise;
    };
  }, []);
  const c = copyV2(locale);
  // L'essai gratuit se choisit dans le tunnel depuis le 27/09/2026 (Paul : « je
  // veux rien d'avoir deux pages de checkout ») : le lien ouvre /checkout avec
  // l'accès gratuit présélectionné. /start y redirige aussi, pour les liens
  // déjà partis.
  const gratuit = useLienApp(`https://academy.mydigipal.com/checkout?items=free&lang=${locale}`);

  // Les apparitions au défilement (vente.css) ne s'arment qu'une fois React
  // monté : sans JavaScript, rien ne reste invisible.
  const [anime, setAnime] = useState(false);
  useEffect(() => {
    setAnime(true);
    if (typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver(
      (entrees) =>
        entrees.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('est-la');
            o.unobserve(e.target);
          }
        }),
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    document.querySelectorAll('.vente-v2 .v2-reveal').forEach((el) => o.observe(el));
    return () => o.disconnect();
  }, []);
  const maison = jour30Copy(locale).maison;

  // Le bouton de l'en-tête du site mène aux tarifs (01/10/2026, retour du menu
  // habituel sur cette page). L'en-tête est en Astro, hors de cet îlot : son lien
  // d'ancre natif arriverait trop court (voir `ancre.ts`), donc le clic est repris
  // ici. Le menu du téléphone se referme, sinon il couvrirait la section demandée.
  useEffect(() => {
    const surClic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const lien = (e.target as Element | null)?.closest?.('#header a[href="#tarifs"]');
      if (!lien || !document.getElementById('tarifs')) return;
      e.preventDefault();
      const menu = document.getElementById('mobile-menu');
      if (menu && !menu.classList.contains('hidden')) {
        menu.classList.add('hidden');
        document.getElementById('menu-icon')?.classList.remove('hidden');
        document.getElementById('close-icon')?.classList.add('hidden');
      }
      allerA('tarifs');
      if (window.location.hash !== '#tarifs') window.history.replaceState(null, '', '#tarifs');
    };
    document.addEventListener('click', surClic);
    return () => document.removeEventListener('click', surClic);
  }, []);

  useEffect(() => {
    captureAdClickIds();
    const ctrl = new AbortController();
    fetch(`${ENDPOINT}?lang=${locale}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Jour30Data | null) => {
        if (d && d.lang === locale && Array.isArray(d.etats) && d.etats.length) setData(d);
      })
      .catch(() => {
        /* l'instantané du build reste affiché */
      });
    return () => ctrl.abort();
  }, [locale]);

  const avis = data.avis ?? AVIS_REPLI;
  const fin = data.etats[data.etats.length - 1];
  const programme = data.offres.find((o) => o.id === 'programme');
  const construire = data.offres.find((o) => o.id === 'construire');
  /**
   * Le prix des deux programmes ensemble, et le prix plein qu'on barre.
   *
   * ⚠️ Ils VIENNENT DE L'APP depuis le 11/09/2026. La page les additionnait,
   * ce qui était juste tant que le lot valait la somme : depuis qu'il porte une
   * remise de 60 €, l'addition aurait affiché 540 € au-dessus d'un bouton qui
   * mène à une caisse à 480 €. Le repli sur l'addition ne sert qu'aux
   * instantanés de build d'avant ce jour.
   */
  // Hors taxes ou toutes taxes : c'est l'API qui le dit, la page ne le suppose pas.
  const taxe = taxeDe(data, devise, locale);
  const somme = (programme ? prixDe(programme, devise) : 0) + (construire ? prixDe(construire, devise) : 0);
  const prixLot = data.lot?.prix?.[devise] ?? somme;
  const pleinLot = data.lot?.plein?.[devise] ?? somme;
  const nbAuto = MODULES.filter((m) => m.palier === 'pro').length;
  // Les domaines de l'attestation : une colonne par étape, et les modules
  // nommés. Les quatre modules outils comptent pour une seule ligne, puisque
  // l'apprenant n'en suit qu'un.
  // Les faits de la formation, pour la FAQ du chat du site : il vit hors de cet îlot.
  useEffect(() => {
    (window as unknown as { __mdpAcademy?: { d: Jour30Data; auto: number } }).__mdpAcademy = { d: data, auto: nbAuto };
    window.dispatchEvent(new Event('mdp-academy'));
  }, [data, nbAuto]);
  const domaines = ETAPES.map((e) => ({
    titre: e.titre[locale],
    modules: modulesDe(e.id)
      .filter((m) => !m.auChoix || m.id === 'M4C')
      .map((m) => (m.auChoix ? (locale === 'fr' ? 'Le parcours de votre outil' : 'Your tool’s path') : m.titre[locale])),
  }));

  return (
    <div data-theme="nuit" data-anime={anime ? '' : undefined} className="vente-v2 j30 overflow-x-clip bg-salle text-corps-nuit">
      {/* La barre propre à la page a laissé la place au menu du site le 01/10/2026
          (posé par `academy.astro`). La devise se change dans la capsule du chat
          du site (`site-assistant/Assistant.tsx`), en bas à droite. */}
      {/* ⚠️ Le bouton du hero pointait sur #pricing, ancre absente de cette
          page : il ne menait nulle part. Même défaut que le retournement et
          l'appel flottant (relevé le 07/09). */}
      <Hero
        locale={locale}
        data={data}
        ancreTarifs="tarifs"
        sousEntete
        cta2={c.tarifs.gratuitCourt(leconsGratuit(data), data.essai_heures ?? 48)}
        prixAffiche={avecSuffixe(`${formatPrice(prixEntree(data.offres, devise) ?? 0, locale)} ${SYMBOLE[devise]}`, taxe)}
        film={
          c.films.presentation ? (
            <Presentation video={c.films.presentation} lire={c.films.lire} pause={c.films.pause ?? c.films.lire} />
          ) : undefined
        }
        urlCadre={c.films.urlCadre}
      />

      {/* La preuve sous le hero : la note et les logos, repris de la nouvelle
          page d'accueil (25/09/2026). */}
      {logos.length ? (
        <Preuves locale={locale} avis={avis} logos={logos} titreLogos={maison.logosTitre} ligne={maison.avisLigne(avis)} />
      ) : null}

      {/* La section qui manquait, et la raison d'être de cette page. */}
      <Programme
        locale={locale}
        modules={data.faits.modules}
        heures={data.faits.heures}
        leconsGratuit={leconsGratuit(data)}
        minutesGratuit={data.faits.minutesGratuit ?? 0}
        durees={data.modulesDurees}
      />

      {/* L'offre, juste après le programme (06/10/2026) : les prix arrivaient au
          22e écran du téléphone, pour 28 s d'attention moyenne. */}
      <OffreCourte
        locale={locale}
        devise={devise}
        taxe={taxe}
        prixProgrammeMinor={programme ? prixDe(programme, devise) : 0}
        prixAutoMinor={construire ? prixDe(construire, devise) : 0}
        prixLotMinor={prixLot}
        pleinLotMinor={pleinLot}
        accesJours={data.acces_jours ?? 90}
        leconsProgramme={leconsProgramme(data)}
        leconsComplement={leconsComplement(data)}
        leconsGratuit={leconsGratuit(data)}
        essaiHeures={data.essai_heures ?? 48}
        lienGratuit={gratuit}
        garantie={{ heures: data.garantie?.heures ?? 48, seuilPct: data.garantie?.seuil_pct ?? 5 }}
      />

      {/* Les quatre outils, juste après le programme. Le programme vient de
          dire « vous choisissez un outil, et le parcours ne garde que celui-là » :
          la question « lequel ? » se pose exactement ici, et chaque carte ouvre
          la page de son outil. Quatre lignes et un lien, pas un chapitre : la
          section entière consacrée aux outils avait été retirée le 07/09. */}
      <OutilsCartes locale={locale} outils={outils} />

      {/* Le questionnaire de profil, juste après le programme : il montre les
          vingt modules en les triant, donc il faut les avoir vus une fois pour
          que le tri veuille dire quelque chose. Et il mène au tunnel, ce qui
          n'a de sens qu'une fois la formation décrite. */}
      <Questionnaire
        locale={locale}
        devise={devise}
        taxe={taxe}
        prixMethodeMinor={programme ? prixDe(programme, devise) : 0}
        prixAvanceeMinor={prixLot}
        accesJours={data.acces_jours ?? 90}
        durees={data.modulesDurees}
      />

      {/* L'espace apprenant, qu'on visite au survol. C'est la cible de l'entrée
          « L'Académie » du menu : ce qu'on ouvre après avoir acheté.

          ⚠️ La section des quatre parcours outils (`Outils`) était ici et a été
          retirée le 07/09 (Paul : « on n'a pas besoin d'une section entière
          pour parler des différents outils »). Le composant reste dans
          `academy/` : la première page de vente s'en sert toujours, et les
          quatre parcours sont de toute façon nommés dans Le programme. */}
      {/* ⚠️ LA VISITE ET LES AGENTS SONT ANIMÉS depuis le 06/10/2026 (direction B
          du labo, Paul : « fais un maximum de mise à jour »). La visite survolée
          (`Visite`) et le schéma des prises (`Mcp`) restent dans le dépôt pour la
          page academy-v1, ils ne sont plus montés ici. Voir `SectionsAnimees`. */}
      <VisiteAnimee
        locale={locale}
        titre={c.preuves.visiteTitre}
        texte={c.animations.visiteTexte}
        alt={c.animations.visiteAlt}
      />

      <AgentsAnimes locale={locale} titre={c.mcp.titre} texte={c.mcp.texte} alt={c.animations.agentsAlt} />

      {/* Page anglaise : les films de Paul en galerie, au lieu de trois grands
          blocs l'un sous l'autre (Paul, 06/10/2026). */}
      <FilmsGalerie
        titre={c.animations.galerieTitre}
        chapeau={c.animations.galerieChapeau}
        films={[c.films.tour, c.films.produit, c.films.mcp].filter((f): f is NonNullable<typeof f> => !!f)}
        lire={c.films.lire}
        voir={c.films.voir}
      />

      {/* ⚠️ LE RÉCIT DE CLARA TIENT EN UN ÉCRAN depuis le 06/10/2026 (Paul : « le
          récit de Clara, il est beaucoup trop long »). Le ruban, les quinze jours
          et « Fin de la démonstration » (2 830 px sur bureau, 4 469 sur
          téléphone) deviennent trois moments, la carte de son compte et l'appel.
          La frise complète (`LeCompte`) ne se monte qu'au clic. */}
      <RecitCourt
        kicker={jour30Copy(locale).mention.kicker}
        titre={c.trajet.titre}
        chapeau={c.recit.chapeau}
        anime={<Anime nom="recit" locale={locale} alt={c.animations.recitAlt} />}
        moments={[
          { jour: c.trajet.jour(2), etape: ETAPES[0].titre[locale], phrase: jour30Copy(locale).compte.j2.phrase },
          { jour: c.trajet.jour(11), etape: ETAPES[1].titre[locale], phrase: jour30Copy(locale).compte.j11.phrase },
          { jour: c.trajet.jour(21), etape: ETAPES[2].titre[locale], phrase: jour30Copy(locale).compte.j21.phrase },
        ]}
        profil={
          data.parcours && fin ? (
            <Profil
              locale={locale}
              parcours={data.parcours}
              fin={fin}
              jeu={data.jeu}
              copy={c.preuves.profil}
              totalTrophees={data.faits.trophees}
            />
          ) : null
        }
        appel={jour30Copy(locale).retournement.titre}
        ouvrir={jour30Copy(locale).retournement.ouvrir}
        gratuit={c.tarifs.gratuitCourt(leconsGratuit(data), data.essai_heures ?? 48)}
        lienGratuit={gratuit}
        voirTout={c.recit.voirTout}
        replier={c.recit.replier}
        frise={
        <LeCompte
          locale={locale}
          avis={avis}
          etats={data.etats}
          faits={{
            lessons: data.faits.lessons,
            prompts: data.faits.prompts,
            trophees: data.faits.trophees,
            secrets: data.faits.secrets,
            relectures: data.faits.relectures,
          }}
          jeu={data.jeu}
          frise
          photoQuinzaine2="/academy/visuels/apprenante-cartes_paysage.webp"
          titreQuinzaine2={c.trajet.quinzaine2}
        />
        }
      />

      {/* L'attestation en petit, avec son texte à côté (06/10/2026). La carte de
          profil qui l'accompagnait est passée dans le récit, juste au-dessus. */}
      <Diplome
        locale={locale}
        lessons={data.faits.lessons}
        modules={data.faits.modules}
        exercices={data.faits.exercices}
        relus={data.faits.relectures}
        heures={data.faits.heures}
        mention={data.jeu.mention}
        domaines={domaines}
        domainesTitre={c.preuves.domainesTitre}
        compact={{
          titre: c.attestation.titre,
          texte: c.attestation.texte,
          points: c.attestation.points(ETAPES.map((e) => e.titre[locale].toLowerCase()).join(', ')),
        }}
      />

      {/* Page française : la méthode devant une salle, juste avant « Une
          méthode née en salle », dont elle est la preuve. */}
      {c.films.salle ? <FilmsSalle salle={c.films.salle} lire={c.films.lire} voir={c.films.voir} /> : null}

      {/* Qui enseigne : les logos clients et les verbatims. */}
      <Maison locale={locale} temoignages={temoignagesPublics(data.temoignages)} avis={avis} />

      <Tarifs
        locale={locale}
        devise={devise}
        taxe={taxe}
        prixProgrammeMinor={programme ? prixDe(programme, devise) : 0}
        prixAutoMinor={construire ? prixDe(construire, devise) : 0}
        prixLotMinor={prixLot}
        pleinLotMinor={pleinLot}
        accesJours={data.acces_jours ?? 90}
        paliersEquipe={data.equipe?.paliers ?? []}
        leconsProgramme={leconsProgramme(data)}
        heuresProgramme={data.faits.heuresProgramme ?? data.faits.heures}
        leconsComplement={leconsComplement(data)}
        exercices={data.faits.exercices}
        leconsGratuit={leconsGratuit(data)}
        essaiHeures={data.essai_heures ?? 48}
        modulesAuto={nbAuto}
        lienGratuit={gratuit}
        assistantUn={data.assistant_questions?.un ?? 300}
        assistantDeux={data.assistant_questions?.deux ?? 500}
        garantie={{ heures: data.garantie?.heures ?? 48, seuilPct: data.garantie?.seuil_pct ?? 5 }}
      />

      {/* Le panneau « Une question ? » propre à cette page a été supprimé le
          02/10/2026 : c'est le chat du site qui s'affiche ici, en mode Academy
          (chargé par `BaseLayout.astro`). */}
      <AppelFlottant locale={locale} ancreTarifs="tarifs" />
    </div>
  );
}
