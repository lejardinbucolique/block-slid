// BS98 : la durée des effacements de block-pose (de 1,5 à 2 s), son curseur de vitesse, et le jeu qui reste libre pendant qu'ils se jouent.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { VITESSES, VITESSE_DEFAUT, dureesEffacement } from '../src/pose/vitesse-effacement.js'
import { VITESSE_EFFACEMENT_MAX, VITESSE_EFFACEMENT_DEFAUT } from '../src/ui/stockage.js'
import { EFFETS } from '../src/pose/effets.js'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const lire = (chemin) => readFileSync(join(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n')
const STYLES = Object.keys(EFFETS)
const total = (style, vitesse) => {
  const d = dureesEffacement(style, vitesse)
  return d.allume + d.efface
}

test('durée : à « Normal », chaque style s\'efface en 1,2 à 2 s, la Laine en 2 s', () => {
  assert.equal(STYLES.length, 11)
  for (const style of STYLES) {
    const t = total(style, VITESSE_DEFAUT)
    assert.ok(t >= 1200 && t <= 2000, `${style} : ${t} ms`)
  }
  assert.equal(total('laine', VITESSE_DEFAUT), 2000)
  // Ceux qui n'ont pas de raison de s'étirer en font 1,5 s ; le Papier et le Marbre, qui s'envolent et s'écroulent, un peu plus.
  assert.equal(total('metal', VITESSE_DEFAUT), 1500)
  assert.ok(total('papier', VITESSE_DEFAUT) > 1500 && total('marbre', VITESSE_DEFAUT) > 1500)
})

test('durée : l\'allumage (ce qui casse d\'abord) est plus court que l\'effacement (ce qui tombe ou part), sauf l\'Uni qui n\'a que lui', () => {
  for (const style of STYLES) {
    const { allume, efface } = dureesEffacement(style)
    if (style === 'uni') assert.equal(allume, 0)
    else assert.ok(allume >= 400 && allume < efface, style)
  }
})

test('curseur : cinq crans, de « Rapide » (à peu près l\'ancienne durée) à « Très lent » (plus de 2 s), « Normal » par défaut', () => {
  assert.equal(VITESSES.length, VITESSE_EFFACEMENT_MAX + 1)
  assert.equal(VITESSE_DEFAUT, VITESSE_EFFACEMENT_DEFAUT)
  assert.equal(VITESSES[VITESSE_DEFAUT].nom, 'Normal')
  assert.equal(VITESSES[VITESSE_DEFAUT].facteur, 1)
  for (const style of STYLES) {
    for (let v = 1; v < VITESSES.length; v++) assert.ok(total(style, v) > total(style, v - 1), `${style} : le cran ${v} dure plus que le précédent`)
  }
  // Avant BS98 : 580 ms (Laine 1050) ; « Rapide » reste dans ces eaux-là.
  assert.ok(total('metal', 0) >= 500 && total('metal', 0) <= 750)
  assert.ok(total('laine', 0) >= 750 && total('laine', 0) <= 1100)
  assert.ok(total('metal', VITESSES.length - 1) > 2000)
  assert.ok(total('laine', VITESSES.length - 1) > 2500)
})

test('durée : un cran inconnu retombe sur « Normal », un style inconnu sur la durée de base', () => {
  assert.deepEqual(dureesEffacement('metal', 99), dureesEffacement('metal', VITESSE_DEFAUT))
  assert.deepEqual(dureesEffacement('style-inconnu'), dureesEffacement('metal'))
})

test('écran : le curseur de vitesse est dans les réglages, appliqué tout de suite et gardé', () => {
  const ecran = lire('src/pose/ecran.js')
  assert.match(ecran, /<label for="pose-vitesse">Vitesse des effacements<\/label>/)
  assert.match(ecran, /<input id="pose-vitesse" type="range" min="0" max="\$\{VITESSE_EFFACEMENT_MAX\}" step="1"/)
  assert.match(ecran, /retenirVitesseEffacementPose\(vitesse\)/)
  assert.match(ecran, /let vitesse = vitesseEffacementPose\(\)/)
  // chaque coup qui efface prend les durées du style à la vitesse du moment
  assert.match(ecran, /dureesEffacement\(style, vitesse\)/)
})

test('écran : le jeu ne retient rien pendant un effacement, qu\'aucun geste ne coupe', () => {
  const ecran = lire('src/pose/ecran.js')
  // plus de lecture qui bloque, ni de coupure au toucher
  assert.doesNotMatch(ecran, /\blecture\b/)
  assert.doesNotMatch(ecran, /\bconclure\b/)
  const prise = ecran.slice(ecran.indexOf('function debutGlisse'), ecran.indexOf('const source = slot.querySelector'))
  assert.doesNotMatch(prise, /couperEffacements|dessinerTout\(\)|dessinerGrille\(\)/)
  const bonus = ecran.slice(ecran.indexOf('function utiliserBonus'), ecran.indexOf('function appliquerSurPiece'))
  assert.doesNotMatch(bonus, /couperEffacements/)
  // un coup qui n'efface rien, un bonus qui ne touche pas la grille, le choix d'un bonus : les effacements en cours continuent
  assert.match(ecran, /dessinerTout\(etat\.dernierBonus\?\.sorte !== 'annuler'\)/)
  assert.match(ecran, /choix\.hidden = true\n    dessinerTout\(true\)/)
  const jouer = ecran.slice(ecran.indexOf('function jouerCoup'), ecran.indexOf('function marquerEffacement'))
  assert.match(jouer, /dessinerTout\(true\)\n      apresCoup\(avant, coup\)\n      if \(!sansMouvement\(\)\) pop\(coup\.casesPosees\)/)
  // le score, la main, les bonus, le défi et les gains se montrent dès l'allumage, sans attendre la fin de l'effacement
  const allumage = jouer.slice(jouer.indexOf('apres(DUREE_POSE_MS'), jouer.indexOf('apres(allume'))
  for (const appel of ['dessinerTout(true)', 'pointsFlottants(coup)', 'apresCoup(avant, coup)']) assert.ok(allumage.includes(appel), appel)
  // seuls une partie neuve, un coup annulé et la grille elle-même (sans `garder`) coupent tout
  assert.match(ecran, /if \(!garder\) couperEffacements\(\)/)
  assert.match(ecran, /function rejouer\(\)[^]*?couperEffacements\(\)/)
  // les voiles (fin de partie, choix d'un bonus) attendent la fin de l'effacement qu'ils cacheraient
  assert.match(ecran, /function afficherFin\(\) \{\n    minuteurFin = null\n    if \(effacements\.size > 0\)/)
  assert.match(ecran, /function ouvrirChoix\(\) \{\n    minuteurChoix = null\n[^]*?effacements\.size > 0/)
})

test('grille dessinée : avec `garder`, la grille d\'après le coup laisse jouer les effacements en cours', () => {
  const dessin = lire('src/pose/grille-dessinee.js')
  assert.match(dessin, /grille\(nouvelles, garder = false\) \{/)
  // une case reprise par un bloc neuf arrête son animation ; sans `garder`, tout s'arrête comme avant
  assert.match(dessin, /a\.genre === 'pop' \? valeurs\[a\.ligne\]\[a\.col\] === null : valeurs\[a\.ligne\]\[a\.col\] !== null/)
  assert.match(dessin, /\} else animees\.clear\(\)/)
  // la couleur de l'étape suivante vient de l'étape qui finit : la grille n'a plus ce bloc
  assert.match(dessin, /m\.couleur \?\? animees\.get\(cle\(m\.ligne, m\.col\)\)\?\.couleur \?\? valeurs\[m\.ligne\]\[m\.col\]/)
  // une case qui a fini de disparaître sort des animations, sans attendre la prochaine grille
  assert.match(dessin, /else if \(a\.genre === 'efface'\) \{\n[^\n]*\n        animees\.delete\(k\)/)
})

test('ancien rendu : l\'Uni et les textures lisent la durée de l\'étape dans --duree', () => {
  const pose = lire('src/pose/pose.css')
  assert.match(pose, /\.pose-bloc\.efface > i \{ animation: pose-efface var\(--duree, \.3s\) ease-in forwards; \}/)
  const style = lire('style.css')
  assert.ok((style.match(/var\(--duree/g) ?? []).length >= 40)
})
