// La grille dessinée d'un seul bloc (BS94) : les comptes sans DOM (case et pixel, place du canvas, planche des sprites), le choix de
// l'effet d'effacement par style, les effets joués sur un faux canvas, et le branchement dans l'écran.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { caseVersPixel, pixelVersCase, pasDensite, gabaritPlanche, placeCanvas, caseDansCanvas, margeSprite } from '../src/pose/canvas-geo.js'
import { effetDuStyle, EFFETS, generique } from '../src/pose/effets.js'
import { bezier, cles, EASE_IN_OUT, hasard } from '../src/pose/effets-commun.js'
import { regleUtile } from '../src/pose/sprites.js'
import { stylesDuJeu } from '../src/ui/styles.js'
import { JEU_BLOCK_POSE } from '../src/jeux.js'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const lire = (chemin) => readFileSync(join(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n')

// --- Case et pixel --------------------------------------------------------------------------------

test('case et pixel : le bloc d\'une case et la case sous un pixel se répondent, hors de la grille rien', () => {
  for (const cellule of [18, 36, 38, 41]) {
    for (let l = 0; l < 10; l++) {
      for (let c = 0; c < 10; c++) {
        const b = caseVersPixel(l, c, cellule)
        assert.deepEqual(b, { x: c * cellule, y: l * cellule, cote: cellule })
        // le coin, le centre et le dernier pixel du bloc tombent dans la case ; le pixel d'après, dans la suivante
        for (const [dx, dy] of [[0, 0], [cellule / 2, cellule / 2], [cellule - 0.01, cellule - 0.01]]) {
          assert.deepEqual(pixelVersCase(b.x + dx, b.y + dy, cellule), { ligne: l, col: c })
        }
        if (c < 9) assert.deepEqual(pixelVersCase(b.x + cellule, b.y, cellule), { ligne: l, col: c + 1 })
      }
    }
    for (const [x, y] of [[-0.5, 3], [3, -1], [10 * cellule, 3], [3, 10 * cellule]]) assert.equal(pixelVersCase(x, y, cellule), null)
  }
})

test('densité : le pas en px CSS qui tombe sur un pixel entier de l\'écran', () => {
  assert.equal(pasDensite(1), 1)
  assert.equal(pasDensite(2), 1)
  assert.equal(pasDensite(3), 1)
  assert.equal(pasDensite(2.625), 8)
  assert.equal(pasDensite(2.75), 4)
  assert.equal(pasDensite(1.5), 2)
})

// La grille de la page à densité 2 : le coin à 123,96875 px (la mise en page relevée dans Chrome), les cases du DOM peintes au
// pixel arrondi de leur position.
test('canvas : posé avec la même fraction de pixel que la grille, chaque case tombe où le navigateur peint celle du DOM', () => {
  for (const densite of [1, 2, 2.625, 2.75, 3]) {
    for (const [gauche, haut] of [[16, 123.96875], [11.5, 80.25], [0, 0]]) {
      const cellule = 38
      const debord = 61
      const p = placeCanvas({ gauche, haut, cellule, densite, debord })
      const q = pasDensite(densite)
      // un nombre entier de px CSS plus haut et plus à gauche que la grille, au moins `debord`, multiple du pas
      assert.equal(p.gauche, p.haut)
      assert.ok(-p.gauche >= debord && Number.isInteger(-p.gauche / q))
      // une taille entière en pixels de l'écran, qui couvre la grille et son débord
      assert.ok(Math.abs(p.largeur * densite - p.largeurDev) < 1e-9 && Number.isInteger(p.largeurDev))
      assert.ok(p.largeur >= 10 * cellule + 2 * debord && p.hauteur >= 10 * cellule + 2 * debord)
      for (let l = 0; l < 10; l++) {
        const { x, y } = caseDansCanvas(l, l, { gauche, haut, cellule, densite, origine: p.origine })
        // la case (le bloc + 1 px CSS, arrondi) dans la page : là où le DOM la peint
        assert.equal(p.origine.y + y + Math.round(densite), Math.round((haut + l * cellule + 1) * densite))
        assert.equal(p.origine.x + x + Math.round(densite), Math.round((gauche + l * cellule + 1) * densite))
        assert.ok(x >= 0 && y >= 0 && x + cellule * densite <= p.largeurDev + 1 && y + cellule * densite <= p.hauteurDev + 1)
      }
    }
  }
})

test('planche : les sprites ne se chevauchent pas, tiennent dans la planche et tombent sur des pixels entiers', () => {
  for (const densite of [1, 2, 2.625, 3]) {
    for (const cellule of [18, 38, 60]) {
      const cases = 45
      const g = gabaritPlanche({ cellule, densite, cases })
      const q = pasDensite(densite)
      assert.ok(g.marge >= margeSprite(cellule) && Number.isInteger(g.marge / q))
      const rects = g.cases.map((c) => ({ x: c.x, y: c.y, l: cellule + 2 * g.marge, h: cellule + 2 * g.marge }))
      rects.push({ x: g.bandeLigne.x, y: g.bandeLigne.y, l: 10 * cellule + 2 * g.marge, h: cellule + 2 * g.marge })
      rects.push({ x: g.bandeColonne.x, y: g.bandeColonne.y, l: cellule + 2 * g.marge, h: 10 * cellule + 2 * g.marge })
      for (const r of rects) {
        assert.ok(Number.isInteger(r.x / q) && Number.isInteger(r.y / q), 'un coin sur un pixel entier')
        assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.l <= g.largeur && r.y + r.h <= g.hauteur, 'dans la planche')
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i]
          const b = rects[j]
          assert.ok(a.x + a.l <= b.x || b.x + b.l <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `sprites ${i} et ${j} se chevauchent`)
        }
      }
    }
  }
})

test('planche : seules les règles de la grille et du style photographié y entrent', () => {
  assert.ok(regleUtile('#pose[data-style="marbre"] .pose-bloc > i', 'marbre'))
  assert.ok(regleUtile('#plateau[data-style="marbre"] .bloc > i, #pose[data-style="marbre"] .pose-bloc > i', 'marbre'))
  assert.ok(regleUtile('#pose .pose-case', 'metal'))
  assert.ok(regleUtile('#pose[data-style="metal"]', 'metal'))
  assert.ok(!regleUtile('#pose[data-style="marbre"] .pose-bloc > i', 'metal'))
  assert.ok(!regleUtile('#plateau[data-style="marbre"] .bloc > i', 'marbre'))
  assert.ok(!regleUtile('#pose[data-avant="marbre"]::after', 'marbre'))
  assert.ok(!regleUtile('.bloc > i', 'marbre'))
})

// --- Effets ------------------------------------------------------------------------------------

test('effets : le Marbre a le sien, chaque autre style de block-pose l\'effet générique', () => {
  const styles = stylesDuJeu(JEU_BLOCK_POSE).map((s) => s.id)
  assert.equal(styles.length, 11)
  for (const s of styles) {
    const e = effetDuStyle(s)
    assert.equal(e, s === 'marbre' ? EFFETS.marbre : generique, s)
    assert.equal(typeof e.allume, 'function')
    assert.equal(typeof e.efface, 'function')
    for (const m of e.morceaux) assert.ok(['fissure', 'fissureV', 'moitieHaut', 'moitieBas', 'poussiere'].includes(m), `${s} : morceau inconnu ${m}`)
  }
  assert.equal(effetDuStyle('inconnu'), generique)
})

// Un faux canvas : il compte ce qu'on y dessine ; les sprites demandés doivent exister dans la planche du style.
function fauxCanvas() {
  const appels = []
  const pile = []
  const etat = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() { pile.push([etat.globalAlpha, etat.globalCompositeOperation]) },
    restore() { [etat.globalAlpha, etat.globalCompositeOperation] = pile.pop() },
  }
  const ctx = new Proxy(etat, {
    get: (o, k) => (k in o ? o[k] : (...a) => { appels.push([k, ...a]) }),
    set: (o, k, v) => { o[k] = v; return true },
  })
  return { ctx, appels }
}
function caseEffet(effet, t, duree, extra = {}) {
  const { ctx, appels } = fauxCanvas()
  const connus = new Set(['vide', 'ombre', 'bloc:#c33', ...effet.morceaux.map((m) => (['poussiere', 'fissure', 'fissureV'].includes(m) ? m : `${m}:#c33`))])
  const sprite = (nom) => {
    assert.ok(connus.has(nom), `sprite ${nom} pas dans la planche`)
    appels.push(['sprite', nom])
    return { x: 0, y: 0, l: 100, h: 100, marge: 12 }
  }
  const c = { ctx, planche: {}, sprite, couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t, duree, position: 4, cols: 10, vertical: false, ligne: 9, col: 4, ...extra }
  return { encore: effet[extra.genre ?? 'efface'](c), appels, ctx }
}

test('effets : chaque effet dessine pendant sa durée, puis s\'arrête ; l\'alpha est rendu tel qu\'il était', () => {
  for (const effet of [generique, EFFETS.marbre]) {
    for (const genre of ['allume', 'efface']) {
      for (const vertical of [false, true]) {
        const duree = genre === 'allume' ? 320 : 260
        const pendant = caseEffet(effet, duree * 0.4, duree, { genre, vertical })
        assert.equal(pendant.encore, true, `${effet.nom} ${genre} encore à 40 %`)
        assert.ok(pendant.appels.some(([k]) => k === 'drawImage'), `${effet.nom} ${genre} dessine`)
        assert.equal(pendant.ctx.globalAlpha, 1)
        assert.equal(pendant.ctx.globalCompositeOperation, 'source-over')
        const apres = caseEffet(effet, duree * 3, duree, { genre, vertical })
        assert.equal(apres.encore, false, `${effet.nom} ${genre} fini`)
        // une fois effacée, la case ne montre plus rien ; allumée, elle reste (bloc et fissure)
        if (genre === 'efface') assert.ok(!apres.appels.some(([k]) => k === 'drawImage'), `${effet.nom} efface : plus rien`)
        else assert.ok(apres.appels.some(([k]) => k === 'drawImage'))
      }
    }
  }
})

test('Marbre : la fissure attend le délai de sa case, les moitiés ne tombent qu\'après 15 % du temps', () => {
  const traits = (r) => r.appels.filter(([k, nom]) => k === 'sprite' && nom === 'fissure').length
  // case 8 de sa ligne : délai 8/10 × 320 × .5 = 128 ms
  assert.equal(traits(caseEffet(EFFETS.marbre, 100, 320, { genre: 'allume', position: 8 })), 0)
  assert.ok(traits(caseEffet(EFFETS.marbre, 160, 320, { genre: 'allume', position: 8 })) > 0)
  // avant 15 % : aucune rotation des moitiés ; après, elles tournent
  const rotations = (r) => r.appels.filter(([k, a]) => k === 'rotate' && a !== 0).length
  assert.equal(rotations(caseEffet(EFFETS.marbre, 30, 260)), 0)
  assert.equal(rotations(caseEffet(EFFETS.marbre, 150, 260)), 2)
})

test('Marbre : les grains de poussière partent de la fissure à la fente, d\'un seul tracé, toujours pareils', () => {
  const grains = (r) => r.appels.filter(([k]) => k === 'rect')
  const traces = (r) => r.appels.filter(([k]) => k === 'fill')
  assert.equal(grains(caseEffet(EFFETS.marbre, 30, 260)).length, 0)
  const pendant = caseEffet(EFFETS.marbre, 120, 260)
  assert.equal(grains(pendant).length, 5)
  assert.equal(traces(pendant).length, 1)
  assert.deepEqual(caseEffet(EFFETS.marbre, 120, 260).appels, pendant.appels)
  assert.notDeepEqual(grains(caseEffet(EFFETS.marbre, 120, 260, { col: 5 })), grains(pendant))
  assert.equal(pendant.ctx.globalAlpha, 1)
  // éteints avant la fin de la chute
  assert.equal(grains(caseEffet(EFFETS.marbre, 250, 260)).length, 0)
})

test('courbes : cubic-bezier et clés d\'animation comme le CSS', () => {
  const lineaire = bezier(0, 0, 1, 1)
  for (const p of [0, 0.1, 0.5, 0.9, 1]) assert.ok(Math.abs(lineaire(p) - p) < 1e-3)
  assert.ok(Math.abs(EASE_IN_OUT(0.5) - 0.5) < 1e-3)
  assert.ok(EASE_IN_OUT(0.2) < 0.2 && EASE_IN_OUT(0.8) > 0.8)
  const k = [{ a: 0, v: 0 }, { a: 0.25, v: 1 }, { a: 1, v: 0 }]
  assert.equal(cles(k, 0), 0)
  assert.equal(cles(k, 0.25), 1)
  assert.ok(Math.abs(cles(k, 0.625) - 0.5) < 1e-9)
  assert.equal(cles(k, 2), 0)
  const h = hasard(3, 4, 1)
  assert.ok(h >= 0 && h < 1 && h === hasard(3, 4, 1) && h !== hasard(4, 3, 1))
})

// --- Branchement ---------------------------------------------------------------------------------

test('écran : la case d\'essai, éteinte par défaut, branche la grille dessinée sans toucher au DOM quand elle est éteinte', () => {
  const ecran = lire('src/pose/ecran.js')
  assert.match(ecran, /id="pose-grille-dessinee" type="checkbox"/)
  assert.match(ecran, /Grille dessinée d'un seul bloc \(essai\)/)
  assert.match(ecran, /retenirGrilleDessineePose\(grilleDessinee\)\s*\n\s*dessin\.activer\(grilleDessinee\)/)
  // le journal des incidents dit dans quel mode la page tournait
  assert.match(ecran, /dire\(\(\) => `block-pose [^`]*\$\{texteGrille\(\)\}`\)/)
  // chaque dessin de la grille passe la main au canvas seulement quand il est à l'écran
  for (const f of ['montrerBandes', 'marquerEffacement', 'pop']) {
    assert.match(ecran, new RegExp(`function ${f}\\([^)]*\\) \\{\\n    if \\(dessine\\(\\)\\) \\{`), f)
  }
  const css = lire('src/pose/pose.css')
  assert.match(css, /#pose\.grille-dessinee #pose-grille \.pose-case > \.pose-bloc,/)
  assert.match(css, /#pose \.pose-dessin \{ position: absolute; display: none;/)
})
