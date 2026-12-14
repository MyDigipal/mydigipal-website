/**
 * Les prix donnés par l'assistant du site viennent de la grille, et de nulle part ailleurs.
 * Lancer : npm run test:formation. Un prix de `grille.ts` changé sans que ce bloc suive fait échouer ce test.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GRILLE, DEVISES } from './grille.ts';
import { chiffrer, etatDefaut, montant } from './moteur.ts';
import { ACADEMY_REPLI } from './grille.ts';
import { arrondiAffiche, prixPourAssistant } from './assistant.ts';

const bloc = prixPourAssistant('fr', ['call de diagnostic']);

test('chaque prix de séance du bloc est celui de la grille, dans les trois devises', () => {
  assert.equal(bloc.seances.length, 4);
  for (const s of bloc.seances) for (const d of DEVISES) assert.equal(s.prix[d], GRILLE.durees[s.duree][s.mode][d]);
  assert.deepEqual(bloc.devises, DEVISES);
});

test('le prix par personne est celui que le simulateur affiche, de 1 à 15 personnes', () => {
  for (const p of bloc.parPersonne) {
    for (const d of DEVISES) {
      assert.equal(p.prix[d].length, 15);
      for (let n = 1; n <= 15; n++) {
        // À Londres, le déplacement est compris : le prix par personne du simulateur est celui de la séance seule.
        const r = chiffrer({ ...etatDefaut('fr'), n, duree: p.duree, mode: p.mode, zone: 'londres', devise: d }, ACADEMY_REPLI, 'fr');
        assert.equal(r.seances, 1, `${n} personnes : une seule séance`);
        assert.equal(montant(p.prix[d][n - 1], 'fr', d), montant(r.parPersonne, 'fr', d), `${p.duree} ${p.mode} ${d} n=${n}`);
      }
    }
  }
});

test('les exemples de la page : 100 € à 12, 171 € à 7, $124 à 12', () => {
  const distance3h = bloc.parPersonne.find((p) => p.duree === '3h' && p.mode === 'distance')!;
  assert.equal(distance3h.prix.EUR[11], 100);
  assert.equal(distance3h.prix.EUR[6], 171);
  assert.equal(distance3h.prix.USD[11], 124);
});

test('seuils, remises et majorations suivent la grille', () => {
  assert.equal(bloc.seanceJusqua, 20);
  assert.equal(bloc.parPersonneJusqua, GRILLE.groupeIdeal[1]);
  assert.deepEqual(bloc.remises, GRILLE.remises.map((r) => ({ des: r.des, pourcent: Math.round(r.taux * 100) })));
  assert.deepEqual(bloc.majorations, GRILLE.majorations.map((m) => ({ des: m.des, pourcent: Math.round(m.taux * 100) })));
  assert.equal(bloc.chemin, '/fr/services/ai-training');
});

test('arrondi comme montant()', () => {
  for (const v of [171.4285, 99.5, 9.96, 4.6, 0.365, 1200]) assert.equal(montant(arrondiAffiche(v), 'fr', 'EUR'), montant(v, 'fr', 'EUR'));
});
