// La grille dessinée d'un seul bloc (BS94) : les comptes sans DOM (case et pixel, place du canvas, planche des sprites), le choix de
// l'effet d'effacement par style, les effets joués sur un faux canvas, et le branchement dans l'écran.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'
import { caseVersPixel, pixelVersCase, pasDensite, gabaritPlanche, placeCanvas, caseDansCanvas, margeSprite, margeDebord } from '../src/pose/canvas-geo.js'
import { effetDuStyle, EFFETS, generique } from '../src/pose/effets.js'
import { bezier, cles, EASE_IN_OUT, hasard, decomposer, melanger, composer, echelle, rotation, translation, biais, IDENTITE } from '../src/pose/effets-commun.js'
import { regleUtile, MORCEAUX, MORCEAUX_SANS_COULEUR } from '../src/pose/sprites.js'
import { metal, FILETS_MIN, FILETS_MAX, teinte } from '../src/pose/effet-metal.js'
import { beton, GRAINS_EN_PLUS } from '../src/pose/effet-beton.js'
import { laine, RANGS, MAILLES, BALAYAGE, RETRAIT } from '../src/pose/effet-laine.js'
import { bois, decouper as decouperBois, MORCEAUX_MIN as BOIS_MIN, MORCEAUX_MAX as BOIS_MAX, ROTATION_MORCEAUX, CRAQUE } from '../src/pose/effet-bois.js'
import { bonbon, FILETS_MIN as FILETS_BONBON_MIN, FILETS_MAX as FILETS_BONBON_MAX } from '../src/pose/effet-bonbon.js'
import { papier, contour, trajet, POINTS } from '../src/pose/effet-papier.js'
import { verre, ECLATS_MIN, ECLATS_MAX, ESQUILLES, SCINTILLEMENTS, ROTATION_ECLATS } from '../src/pose/effet-verre.js'
import { neon, ETINCELLES_EN_PLUS as ETINCELLES_NEON } from '../src/pose/effet-neon.js'
import { gemme, ETINCELLES_EN_PLUS as ETINCELLES_GEMME, ROTATION_PIERRE } from '../src/pose/effet-gemme.js'
import { uni, PAILLETTES_EN_PLUS } from '../src/pose/effet-uni.js'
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

test('planche : les grands sprites (étincelles du Métal) tiennent dans leur bande, sans chevaucher les autres, sur des pixels entiers', () => {
  for (const densite of [1, 2, 2.625, 3]) {
    for (const cellule of [18, 38, 60]) {
      const g = gabaritPlanche({ cellule, densite, cases: 45, grands: 2 })
      const q = pasDensite(densite)
      assert.equal(g.grands.length, 2)
      assert.ok(Number.isInteger(g.grand.ml / q) && Number.isInteger(g.grand.mt / q), 'le bloc au pas de la densité')
      // le bloc d'une case, plus ses débords : 15 % de côté et 60 % en haut et en bas (le ::before du CSS, inset -60 % -15 %)
      assert.ok(g.grand.ml >= cellule * 0.15 && g.grand.mt >= cellule * 0.6)
      const rects = g.cases.map((c) => ({ x: c.x, y: c.y, l: cellule + 2 * g.marge, h: cellule + 2 * g.marge }))
      rects.push({ x: g.bandeLigne.x, y: g.bandeLigne.y, l: 10 * cellule + 2 * g.marge, h: cellule + 2 * g.marge })
      rects.push({ x: g.bandeColonne.x, y: g.bandeColonne.y, l: cellule + 2 * g.marge, h: 10 * cellule + 2 * g.marge })
      for (const p of g.grands) rects.push({ x: p.x, y: p.y, l: g.grand.l, h: g.grand.h })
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
      // sans grand, la planche reste ce qu'elle était
      const sans = gabaritPlanche({ cellule, densite, cases: 45 })
      assert.equal(sans.grand, null)
      assert.deepEqual(sans.cases, g.cases)
    }
  }
  // la marge d'un morceau qui déborde (la soudure) : au moins 20 % de la case, au pas de la densité, sous celle de l'ombre de l'aperçu
  for (const densite of [1, 2, 2.625, 3]) {
    for (const cellule of [18, 38, 60]) {
      assert.ok(margeDebord(cellule, densite) >= cellule * 0.2 && margeDebord(cellule, densite) <= gabaritPlanche({ cellule, densite, cases: 1 }).marge)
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

test('effets : les onze styles de block-pose ont le leur, seul un style inconnu prend l\'effet générique', () => {
  const styles = stylesDuJeu(JEU_BLOCK_POSE).map((s) => s.id)
  assert.equal(styles.length, 11)
  for (const s of styles) {
    const e = effetDuStyle(s)
    assert.equal(e, EFFETS[s], s)
    assert.notEqual(e, generique, `${s} reste sur l'effet générique`)
    assert.equal(e.nom, s)
    assert.equal(typeof e.allume, 'function')
    assert.equal(typeof e.efface, 'function')
    for (const m of e.morceaux) assert.ok(MORCEAUX.includes(m), `${s} : morceau inconnu ${m}`)
  }
  assert.equal(effetDuStyle('inconnu'), generique)
})

// Un faux canvas : il compte ce qu'on y dessine ; les sprites demandés doivent exister dans la planche du style.
function fauxCanvas() {
  const appels = []
  const traits = [] // pour chaque stroke : la couleur, l'opacité et l'épaisseur du moment
  const pile = []
  const etat = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save() { pile.push([etat.globalAlpha, etat.globalCompositeOperation]) },
    restore() { [etat.globalAlpha, etat.globalCompositeOperation] = pile.pop() },
  }
  const ctx = new Proxy(etat, {
    get: (o, k) => (k in o ? o[k] : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : (...a) => {
      appels.push([k, ...a])
      if (k === 'stroke') traits.push({ style: o.strokeStyle, alpha: o.globalAlpha, largeur: o.lineWidth })
    }),
    set: (o, k, v) => { o[k] = v; return true },
  })
  return { ctx, appels, traits }
}
function caseEffet(effet, t, duree, extra = {}) {
  const { ctx, appels, traits } = fauxCanvas()
  const connus = new Set(['vide', 'ombre', 'bloc:#c33', ...effet.morceaux.map((m) => (MORCEAUX_SANS_COULEUR.includes(m) ? m : `${m}:#c33`))])
  const sprite = (nom) => {
    assert.ok(connus.has(nom), `sprite ${nom} pas dans la planche`)
    appels.push(['sprite', nom])
    return { x: 0, y: 0, l: 100, h: 100, marge: 12, dx: -20, dy: -40 }
  }
  const c = { ctx, planche: {}, sprite, couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t, duree, position: 4, cols: 10, vertical: false, ligne: 9, col: 4, ...extra }
  return { encore: effet[extra.genre ?? 'efface'](c), appels, ctx, traits }
}

test('effets : chaque effet dessine pendant sa durée, puis s\'arrête ; l\'alpha est rendu tel qu\'il était', () => {
  for (const effet of [generique, EFFETS.marbre, metal, beton, laine, bois, bonbon, papier, verre, neon, gemme, uni]) {
    for (const genre of ['allume', 'efface']) {
      for (const vertical of [false, true]) {
        const duree = genre === 'allume' ? 320 : 260
        const pendant = caseEffet(effet, duree * 0.4, duree, { genre, vertical })
        assert.equal(pendant.encore, true, `${effet.nom} ${genre} encore à 40 %`)
        assert.ok(pendant.appels.some(([k]) => k === 'drawImage' || k === 'fill'), `${effet.nom} ${genre} dessine`)
        assert.equal(pendant.ctx.globalAlpha, 1)
        assert.equal(pendant.ctx.globalCompositeOperation, 'source-over')
        const apres = caseEffet(effet, duree * 3, duree, { genre, vertical })
        assert.equal(apres.encore, false, `${effet.nom} ${genre} fini`)
        // une fois effacée, la case ne montre plus rien ; allumée, elle reste (bloc et fissure)
        if (genre === 'efface') assert.ok(!apres.appels.some(([k]) => k === 'drawImage' || k === 'fill'), `${effet.nom} efface : plus rien`)
        else assert.ok(apres.appels.some(([k]) => k === 'drawImage'))
      }
    }
  }
})

test('Marbre : la fissure attend le délai de sa case, les moitiés ne tombent qu\'après 8 % du temps', () => {
  const traits = (r) => r.appels.filter(([k, nom]) => k === 'sprite' && nom === 'fissure').length
  // case 8 de sa ligne : délai 8/10 × 320 × .5 = 128 ms
  assert.equal(traits(caseEffet(EFFETS.marbre, 100, 320, { genre: 'allume', position: 8 })), 0)
  assert.ok(traits(caseEffet(EFFETS.marbre, 160, 320, { genre: 'allume', position: 8 })) > 0)
  // avant 8 % (BS98) : aucune rotation des moitiés ; après, elles tournent
  const rotations = (r) => r.appels.filter(([k, a]) => k === 'rotate' && a !== 0).length
  assert.equal(rotations(caseEffet(EFFETS.marbre, 15, 260)), 0)
  assert.equal(rotations(caseEffet(EFFETS.marbre, 150, 260)), 2)
})

test('Marbre : les grains de poussière partent de la fissure à la fente, d\'un seul tracé, toujours pareils', () => {
  const grains = (r) => r.appels.filter(([k]) => k === 'rect')
  const traces = (r) => r.appels.filter(([k]) => k === 'fill')
  assert.equal(grains(caseEffet(EFFETS.marbre, 15, 260)).length, 0)
  const pendant = caseEffet(EFFETS.marbre, 120, 260)
  assert.equal(grains(pendant).length, 5)
  assert.equal(traces(pendant).length, 1)
  assert.deepEqual(caseEffet(EFFETS.marbre, 120, 260).appels, pendant.appels)
  assert.notDeepEqual(grains(caseEffet(EFFETS.marbre, 120, 260, { col: 5 })), grains(pendant))
  assert.equal(pendant.ctx.globalAlpha, 1)
  // éteints avant la fin de la chute
  assert.equal(grains(caseEffet(EFFETS.marbre, 250, 260)).length, 0)
})

test('Métal : la soudure attend le délai de sa case, la plaque ne tombe qu\'après 8 % du temps, les étincelles passent par-dessus', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // case 8 de sa ligne : délai de la soudure 8/10 × 320 × .4 = 102 ms ; la colonne a la soudure verticale
  assert.equal(nom(caseEffet(metal, 80, 320, { genre: 'allume', position: 8 }), 'soudure'), 0)
  assert.ok(nom(caseEffet(metal, 150, 320, { genre: 'allume', position: 8 }), 'soudure') > 0)
  assert.ok(nom(caseEffet(metal, 150, 320, { genre: 'allume', position: 8, vertical: true }), 'soudureV') > 0)
  assert.equal(nom(caseEffet(metal, 150, 320, { genre: 'allume', position: 8, vertical: true }), 'soudure'), 0)
  // la plaque (BS101) : elle chauffe puis se tasse vers son bord bas (échelle verticale décroissante), sans tourner
  const tasse = (t) => caseEffet(metal, t, 1500, { position: 0 }).appels.filter(([k]) => k === 'scale').map(([, , y]) => y)[0]
  assert.equal(tasse(10), 1)
  assert.ok(tasse(600) < tasse(400) && tasse(400) < 1)
  assert.equal(caseEffet(metal, 600, 1500, { position: 0 }).appels.filter(([k]) => k === 'rotate').length, 0)
  // les filets : par-dessus les plaques quand la grille le demande (c.apres), pas avant 30 % ; de FILETS_MIN à FILETS_MAX par case
  const apres = []
  caseEffet(metal, 300, 1500, { position: 0, apres })
  assert.equal(apres.length, 0)
  caseEffet(metal, 900, 1500, { position: 0, apres })
  assert.equal(apres.length, 1)
  const gouttes = (r) => r.appels.filter(([k]) => k === 'arc').length
  for (let col = 0; col < 10; col++) {
    const n = gouttes(caseEffet(metal, 900, 1500, { position: 0, col }))
    assert.ok(n >= FILETS_MIN && n <= 2 * FILETS_MAX, `col ${col} : ${n}`)
  }
  assert.deepEqual(caseEffet(metal, 900, 1500).appels, caseEffet(metal, 900, 1500).appels)
  assert.notDeepEqual(caseEffet(metal, 900, 1500, { col: 5 }).appels, caseEffet(metal, 900, 1500).appels)
  // le métal chauffe puis refroidit : jaune vif au plus chaud, acier sombre froid
  assert.equal(teinte(0), 'rgb(70,74,82)')
  assert.equal(teinte(1), 'rgb(255,240,160)')
  assert.equal(caseEffet(metal, 3000, 1500, { position: 0 }).encore, false)
  assert.equal(caseEffet(metal, 900, 1500).ctx.globalAlpha, 1)
})

test('Béton : la fissure vient en trois pas après le délai de sa case, la dalle s\'écrase sur son bord bas, la poussière a la couleur du bloc', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // case 8 : délai 8/10 × 320 × .4 = 102 ms ; la fissure dure 160 ms, par pas de 53 ms, invisible au premier
  assert.equal(nom(caseEffet(beton, 100, 320, { genre: 'allume', position: 8 }), 'fissure'), 0)
  assert.equal(nom(caseEffet(beton, 110, 320, { genre: 'allume', position: 8 }), 'fissure'), 0)
  assert.equal(nom(caseEffet(beton, 102 + 60, 320, { genre: 'allume', position: 8 }), 'fissure'), 1)
  assert.equal(nom(caseEffet(beton, 150, 320, { genre: 'allume', position: 8, vertical: true }), 'fissureV'), 0, 'pas encore')
  assert.equal(nom(caseEffet(beton, 300, 320, { genre: 'allume', position: 8, vertical: true }), 'fissureV'), 1)
  // la dalle : elle s'aplatit vers son bord bas (échelle verticale décroissante)
  const echelles = [20, 80, 150, 220].map((t) => caseEffet(beton, t, 260).appels.filter(([k]) => k === 'scale').map(([, , y]) => y).find((y) => y !== undefined && y !== 1))
  for (let i = 1; i < echelles.length; i++) assert.ok(echelles[i] < echelles[i - 1], `dalle de plus en plus plate : ${echelles}`)
  // la poussière : le sprite de la couleur du bloc, une colonne sur deux retournée
  assert.equal(nom(caseEffet(beton, 100, 260, { position: 0 }), 'grains:#c33'), 1)
  const retourne = (r) => r.appels.some(([k, x]) => k === 'scale' && x === -1)
  assert.equal(retourne(caseEffet(beton, 100, 260, { position: 0 })), false)
  assert.equal(retourne(caseEffet(beton, 100, 260, { position: 1 })), true)
  // les grains en plus : d'un seul tracé, toujours pareils, éteints avant la fin
  const carres = (r) => r.appels.filter(([k]) => k === 'rect').length
  assert.equal(carres(caseEffet(beton, 100, 260)), GRAINS_EN_PLUS)
  assert.equal(carres(caseEffet(beton, 250, 260)), 0)
  assert.deepEqual(caseEffet(beton, 100, 260).appels, caseEffet(beton, 100, 260).appels)
  assert.equal(caseEffet(beton, 100, 260).ctx.globalAlpha, 1)
  assert.equal(caseEffet(beton, 300, 260).encore, false)
})

test('Laine : plus de gros fil à l\'allumage, puis le tricot se détricote en zigzag, un fil continu est tiré vers une pelote hors de la grille', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // l'allumage (BS106) : le bloc au repos, rien qui traverse la ligne, en ligne comme en colonne ; la planche ne photographie plus de fil
  assert.deepEqual(laine.morceaux, [])
  for (const vertical of [false, true]) {
    const allume = caseEffet(laine, 200, 450, { genre: 'allume', position: 8, vertical })
    assert.equal(nom(allume, 'bloc:#c33'), 1)
    assert.equal(allume.appels.filter(([k]) => k === 'sprite').length, 1, 'le bloc seul')
    assert.equal(allume.appels.filter(([k]) => k === 'stroke' || k === 'scale').length, 0)
    assert.equal(allume.encore, true)
    assert.equal(caseEffet(laine, 460, 450, { genre: 'allume', position: 8, vertical }).encore, false)
  }
  // les couches : une par rang de mailles du dessin, les passes tiennent dans la durée (le dernier fil éteint avant la fin)
  assert.equal(RANGS, 5)
  assert.equal(MAILLES, 5)
  assert.ok(BALAYAGE + RETRAIT < 1)
  const passe = BALAYAGE / RANGS // la part de la durée d'une passe
  // un appel drawImage rendu en [sx, sy, sw, sh] : le morceau du sprite copié (le sprite fait 100 sur 100)
  const rognes = (r) => r.appels.filter(([k]) => k === 'drawImage').map(([, , sx, sy, sw, sh]) => [sx, sy, sw, sh])
  const traits = (r) => r.appels.filter(([k]) => k === 'stroke').length
  const surface = (r) => rognes(r).reduce((n, [, , sw, sh]) => n + sw * sh, 0)
  // au tout début (case 4, la passe commence par la droite) : tout le dessin du repos, une couche à la fois
  const avant = caseEffet(laine, 0.1 * passe * 1000, 1000, { position: 4 })
  assert.equal(rognes(avant).length, RANGS)
  assert.equal(surface(avant), 100 * 100, 'le sprite entier, sans trou ni recouvrement')
  // la case s'amincit : de moins en moins de dessin, jusqu'à plus aucune maille ; le fil file
  const aires = [0.02, 0.2, 0.4, 0.55, 0.65, 0.9].map((q) => surface(caseEffet(laine, q * 1000, 1000, { position: 4 })))
  for (let i = 1; i < aires.length; i++) assert.ok(aires[i] < aires[i - 1], `la case s'amincit : ${aires}`)
  assert.equal(aires[5], 0, 'plus aucune maille à la fin')
  assert.ok(traits(caseEffet(laine, 0.5 * passe * 1000, 1000, { position: 9 })) > 0, 'le fil file')
  // la première passe va de la droite vers la gauche : à mi-passe, la case 5 (au milieu de la ligne de 10) a perdu sa première couche, la
  // case 4 pas encore ; la couche partielle est rognée par la droite (le dessin restant garde le bord gauche)
  const miPasse = 0.55 * passe * 1000
  assert.equal(rognes(caseEffet(laine, miPasse, 1000, { position: 5 })).length, RANGS - 1)
  assert.equal(rognes(caseEffet(laine, miPasse, 1000, { position: 4 })).length, RANGS)
  const premiere = rognes(caseEffet(laine, 0.46 * passe * 1000, 1000, { position: 5 }))[0] // couche 0, 23 mailles défaites sur 50
  assert.ok(premiere[0] === 0 && premiere[2] < 100, `première passe : bord gauche gardé ${premiere}`)
  // la deuxième passe revient de la gauche vers la droite : à mi-passe, la case 4 a perdu ses deux premières couches, la case 5 une seule
  const retour = 1.55 * passe * 1000
  assert.equal(rognes(caseEffet(laine, retour, 1000, { position: 4 })).length, RANGS - 2)
  assert.equal(rognes(caseEffet(laine, retour, 1000, { position: 5 })).length, RANGS - 1)
  const deuxieme = rognes(caseEffet(laine, 1.34 * passe * 1000, 1000, { position: 5 })).find(([, sy]) => sy > 0 && sy < 40) // couche 1, 17 mailles
  assert.ok(deuxieme === undefined || deuxieme[0] + deuxieme[2] === 100, `deuxième passe : bord droit gardé ${deuxieme}`)
  // la troisième repart vers la gauche : la case 5 a déjà perdu ses trois premières couches, la case 4 deux seulement
  const troisieme = 2.55 * passe * 1000
  assert.equal(rognes(caseEffet(laine, troisieme, 1000, { position: 5 })).length, RANGS - 3)
  assert.equal(rognes(caseEffet(laine, troisieme, 1000, { position: 4 })).length, RANGS - 2)
  // la colonne : les couches sont des bandes verticales, la première passe va du bas vers le haut (le dessin restant garde le bord haut)
  const colonne = rognes(caseEffet(laine, 0.46 * passe * 1000, 1000, { position: 5, vertical: true }))[0]
  assert.ok(colonne[1] === 0 && colonne[3] < 100, `colonne : bord haut gardé ${colonne}`)
  assert.equal(rognes(caseEffet(laine, miPasse, 1000, { position: 5, vertical: true })).length, RANGS - 1)
  assert.equal(rognes(caseEffet(laine, miPasse, 1000, { position: 4, vertical: true })).length, RANGS)
  // le fil tiré (BS107) : un seul par ligne, tracé par-dessus toutes les cases (c.apres), tout de suite sinon
  const apres = []
  const dessine = caseEffet(laine, 450, 1000, { position: 0, apres })
  assert.equal(apres.length, 1)
  assert.equal(traits(dessine), 0, 'pas tracé avant les autres cases')
  for (let p = 1; p < 10; p++) caseEffet(laine, 450, 1000, { position: p, x: 100 + p * 76, apres })
  assert.equal(apres.length, 1, 'les dix cases de la ligne ne demandent qu’un fil')
  caseEffet(laine, 450, 1000, { position: 0, ligne: 8, apres })
  assert.equal(apres.length, 2, 'une autre ligne a le sien')
  caseEffet(laine, 450, 1000, { position: 0, vertical: true, col: 4, apres })
  assert.equal(apres.length, 3, 'une colonne aussi')
  // les chemins tracés (beginPath ... stroke) d'une image : leurs points et le style au moment du trait
  const chemins = (r) => {
    const sorties = []
    let points = []
    let k = 0
    for (const [m, x, y] of r.appels) {
      if (m === 'beginPath') points = []
      else if (m === 'moveTo' || m === 'lineTo') points.push([x, y])
      else if (m === 'stroke') sorties.push({ points, ...r.traits[k++] })
    }
    return sorties
  }
  const corps = (r) => chemins(r).find((p) => p.style === '#c33' && p.points.length > 4)
  // le fil de la couleur de la pièce, opaque, de l'épaisseur d'une maille, d'un seul tenant (pas de saut d'un point au suivant)
  const mi = caseEffet(laine, 0.5 * passe * 1000, 1000, { position: 4 }) // la première passe, à mi-chemin : 25 mailles défaites sur 50
  const fil = corps(mi)
  assert.ok(fil, 'un fil de la couleur de la pièce')
  assert.equal(fil.alpha, 1, 'opaque, jamais estompé')
  assert.ok(fil.largeur >= 10 && fil.largeur <= 16, `l'épaisseur d'une maille : ${fil.largeur}`)
  for (let i = 1; i < fil.points.length; i++) {
    const [[x0, y0], [x1, y1]] = [fil.points[i - 1], fil.points[i]]
    assert.ok(Math.hypot(x1 - x0, y1 - y0) < 76 * 0.2, 'continu')
  }
  // il part du point où la passe défait (25 mailles défaites depuis la fin : la limite entre la 25e maille et la 26e, à y = la couche 0)...
  const [hx, hy] = fil.points.at(-1)
  assert.ok(Math.abs(hx - 178) < 14 && Math.abs(hy - 209) < 14, `attaché au point défait : ${hx}, ${hy}`)
  // ... et sort par le bout de la ligne d'où la passe est partie, vers la pelote
  const [ox, oy] = fil.points[0]
  assert.ok(Math.abs(ox - 588) < 14 && Math.abs(oy - 238) < 14, `sort par le bout : ${ox}, ${oy}`)
  // la même ligne, vue d'une autre case : le même fil au pixel près
  const autre = caseEffet(laine, 0.5 * passe * 1000, 1000, { position: 7, x: 100 + 3 * 76 })
  assert.deepEqual(corps(autre).points, fil.points)
  // la colonne : le fil va vers le bas, la pelote est sous la grille
  const colonne2 = corps(caseEffet(laine, 0.5 * passe * 1000, 1000, { position: 4, vertical: true }))
  assert.ok(colonne2.points[0][1] > colonne2.points.at(-1)[1], 'de la pelote (en bas) à la tête')
  // la torsion et les frisures : de petits traits en biais en plus du fil
  assert.ok(chemins(mi).length >= 4, 'ombre, fil, torsion, reflet')
  // la pelote : rien au premier instant, de plus en plus grosse, puis elle roule hors de la grille quand le fil est tiré jusqu'à elle
  const rayon = (r) => r.appels.filter(([k]) => k === 'arc').map(([, , , R]) => R).sort((a, b) => b - a)[0] ?? 0
  const gros = [0.15, 0.4, 0.7, 0.8].map((q) => rayon(caseEffet(laine, q * 1000, 1000, { position: 0 })))
  assert.equal(rayon(caseEffet(laine, 0, 1000, { position: 0 })), 0)
  for (let i = 1; i < gros.length; i++) assert.ok(gros[i] > gros[i - 1], `la pelote grossit : ${gros}`)
  const placePelote = (q, extra = {}) => caseEffet(laine, q * 1000, 1000, { position: 0, ...extra }).appels.find(([k]) => k === 'arc')
  const [, x1] = placePelote(BALAYAGE + RETRAIT + 0.03)
  const [, x2] = placePelote(0.97)
  assert.ok(x2 > x1 + 20, `la pelote roule vers l'extérieur : ${x1} puis ${x2}`)
  const [, , y1] = placePelote(BALAYAGE + RETRAIT + 0.03, { vertical: true })
  const [, , y2] = placePelote(0.97, { vertical: true })
  assert.ok(y2 > y1 + 20, `en colonne, vers le bas : ${y1} puis ${y2}`)
  // pendant les passes le fil est partout ; le bout libre est tiré jusqu'à la pelote après, il n'en reste que la pelote à la fin
  assert.ok(corps(caseEffet(laine, BALAYAGE * 1000, 1000)), 'le fil est encore là à la dernière maille')
  const aTire = caseEffet(laine, (BALAYAGE + 0.5 * RETRAIT) * 1000, 1000)
  assert.ok(corps(aTire), 'à mi-retrait, une partie du fil reste')
  assert.ok(corps(aTire).points.length < corps(caseEffet(laine, BALAYAGE * 1000, 1000)).points.length, 'plus court')
  assert.equal(corps(caseEffet(laine, (BALAYAGE + RETRAIT + 0.02) * 1000, 1000)), undefined, 'plus de fil, la pelote seule')
  // toujours pareil, alpha rendu tel qu'il était, fini à la durée
  assert.deepEqual(caseEffet(laine, 450, 1000).appels, caseEffet(laine, 450, 1000).appels)
  assert.equal(caseEffet(laine, 450, 1000).ctx.globalAlpha, 1)
  assert.equal(caseEffet(laine, 1100, 1000, { position: 9 }).encore, false)
})

test('Bois : la fente attend le délai de sa case ; à l\'effacement la planche craque entière, puis se rompt en 2 ou 3 morceaux qui tombent', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // case 8 : délai 8/10 × 320 × .4 = 102 ms
  assert.equal(nom(caseEffet(bois, 100, 320, { genre: 'allume', position: 8 }), 'fissure'), 0)
  assert.equal(nom(caseEffet(bois, 150, 320, { genre: 'allume', position: 8 }), 'fissure'), 1)
  assert.equal(nom(caseEffet(bois, 150, 320, { genre: 'allume', position: 8, vertical: true }), 'fissureV'), 1)
  // la craque (case 4 : délai 4/10 × 1500 × .18 = 108 ms, durée du reste 1230 ms) : la planche entière, une seule fois, sans découpe
  const craque = caseEffet(bois, 108 + 0.1 * 1230, 1500)
  assert.equal(nom(craque, 'bloc:#c33'), 1)
  assert.equal(craque.appels.filter(([k]) => k === 'clip').length, 0)
  assert.ok(craque.appels.some(([k]) => k === 'stroke'), 'les lignes de rupture s\'ouvrent')
  // la rupture : un morceau par découpe, chacun tracé (rempli, ses veines, son contour) et tourné, sans copie de sprite
  const apres = caseEffet(bois, 108 + 0.5 * 1230, 1500)
  const morceaux = decouperBois({ ligne: 9, col: 4, graine: 0 }).morceaux.length
  assert.ok(morceaux >= BOIS_MIN && morceaux <= BOIS_MAX)
  assert.ok(apres.appels.filter(([k]) => k === 'fill').length >= 1, 'les morceaux se remplissent (une fois par teinte)')
  assert.equal(apres.appels.filter(([k]) => k === 'drawImage').length, 0)
  assert.equal(apres.appels.filter(([k]) => k === 'rotate' || k === 'clip').length, 0, 'sommets tournés à la main : pas de transformation du canvas')
  assert.equal(ROTATION_MORCEAUX, 1)
  // le dessin de la planche entière s'éteint sous les morceaux dans les premiers instants de la rupture
  assert.equal(nom(caseEffet(bois, 108 + (CRAQUE + 0.02) * 1230, 1500), 'bloc:#c33'), 1)
  // alpha rendu tel qu'il était, fini à la durée ; avant son délai la planche attend entière
  assert.equal(apres.ctx.globalAlpha, 1)
  assert.equal(caseEffet(bois, 1500, 1500, { position: 4 }).encore, false)
  assert.equal(nom(caseEffet(bois, 0, 1500, { position: 9 }), 'bloc:#c33'), 1)
  // quand la case est dessinée avec les autres (c.apres), les morceaux attendent le tracé final
  const attente = []
  const avecApres = caseEffet(bois, 108 + 0.5 * 1230, 1500, { apres: attente })
  assert.equal(avecApres.appels.filter(([k]) => k === 'fill').length, 0)
  assert.equal(attente.length, 1)
  assert.deepEqual(caseEffet(bois, 700, 1500).appels, caseEffet(bois, 700, 1500).appels)
})

test('Bois : la cassure d\'une case est tirée pour elle et pour le coup, de 2 ou 3 morceaux qui recouvrent la planche sans se recouvrir', () => {
  const aire = (poly) => Math.abs(poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0)) / 2
  const genres = new Set()
  const formes = new Set()
  for (let graine = 0; graine < 60; graine++) {
    const d = decouperBois({ ligne: 3, col: 5, graine })
    genres.add(d.genre)
    assert.ok(d.morceaux.length >= BOIS_MIN && d.morceaux.length <= BOIS_MAX, `${d.genre} : ${d.morceaux.length} morceaux`)
    // le bloc grossi de 4 % de chaque côté : (1,08)² d'aire, entièrement couvert par les morceaux
    const total = d.morceaux.reduce((s, m) => s + aire(m.poly), 0)
    assert.ok(Math.abs(total - 1.08 * 1.08) < 1e-6, `aire ${total} (${d.genre})`)
    for (const m of d.morceaux) assert.ok(aire(m.poly) > 0.04, 'pas de miette')
    assert.ok(d.fibres.length > 0 && d.coupes.length >= 1)
    formes.add(JSON.stringify(d.morceaux[0].poly))
  }
  assert.deepEqual([...genres].sort(), ['fil', 'mixte', 'travers'])
  assert.equal(formes.size, 60, 'une cassure différente d\'un coup à l\'autre')
  // la même case, le même coup : toujours la même cassure
  assert.deepEqual(decouperBois({ ligne: 3, col: 5, graine: 7 }).morceaux[0].poly, decouperBois({ ligne: 3, col: 5, graine: 7 }).morceaux[0].poly)
  assert.notDeepEqual(decouperBois({ ligne: 3, col: 5, graine: 7 }).morceaux[0].poly, decouperBois({ ligne: 3, col: 6, graine: 7 }).morceaux[0].poly)
  assert.ok(CRAQUE > 0 && CRAQUE < 0.5)
})

test('Bonbon : l\'anneau naît sans délai pendant que la bulle gonfle ; à l\'effacement il se tasse sous un sirop et dégouline en filets qui passent par-dessus la grille', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // case 8 : la bulle gonfle après 8/10 × 320 × .3 = 77 ms, l'anneau tout de suite
  assert.equal(nom(caseEffet(bonbon, 20, 320, { genre: 'allume', position: 8 }), 'anneau:#c33'), 1)
  assert.equal(nom(caseEffet(bonbon, 400, 320, { genre: 'allume', position: 8 }), 'anneau:#c33'), 0)
  // le bonbon (BS103) : luisant puis tassé vers son bord bas (échelle verticale décroissante), sans tourner ; il a disparu sous le sirop
  const tasse = (t) => caseEffet(bonbon, t, 1500, { position: 0 }).appels.filter(([k]) => k === 'scale').map(([, , y]) => y)[0]
  assert.equal(tasse(10), 1)
  assert.ok(tasse(600) < tasse(300) && tasse(300) < 1)
  assert.equal(caseEffet(bonbon, 600, 1500, { position: 0 }).appels.filter(([k]) => k === 'rotate').length, 0)
  assert.equal(nom(caseEffet(bonbon, 1000, 1500, { position: 0 }), 'bloc:#c33'), 0)
  // les filets : par-dessus les bonbons quand la grille le demande (c.apres), pas avant 22 % ; de FILETS_MIN à FILETS_MAX par case
  const apres = []
  caseEffet(bonbon, 200, 1500, { position: 0, apres })
  assert.equal(apres.length, 0)
  caseEffet(bonbon, 900, 1500, { position: 0, apres })
  assert.equal(apres.length, 1)
  const gouttes = (r) => r.appels.filter(([k]) => k === 'arc').length
  for (let col = 0; col < 10; col++) {
    const n = gouttes(caseEffet(bonbon, 900, 1500, { position: 0, col }))
    assert.ok(n >= FILETS_BONBON_MIN && n <= 4 * FILETS_BONBON_MAX + 1, `col ${col} : ${n}`)
  }
  assert.deepEqual(caseEffet(bonbon, 900, 1500).appels, caseEffet(bonbon, 900, 1500).appels)
  assert.notDeepEqual(caseEffet(bonbon, 900, 1500, { col: 5 }).appels, caseEffet(bonbon, 900, 1500).appels)
  assert.equal(caseEffet(bonbon, 900, 1500).ctx.globalAlpha, 1)
  assert.equal(caseEffet(bonbon, 3000, 1500, { position: 0 }).encore, false)
})

test('Papier : la feuille se rabat après le délai de sa case, puis se froisse en boule à facettes qui saute et tombe', () => {
  // la feuille se rétrécit en largeur pendant l'allumage d'une ligne, en hauteur pour une colonne
  const matrices = (r) => r.appels.filter(([k]) => k === 'transform')
  const ligne = matrices(caseEffet(papier, 130, 320, { genre: 'allume', position: 0 }))[0]
  assert.ok(ligne[1] < 1 && ligne[4] === 1, `ligne ${ligne}`)
  const colonne = matrices(caseEffet(papier, 130, 320, { genre: 'allume', position: 0, vertical: true }))[0]
  assert.ok(colonne[4] < 1 && colonne[1] === 1, `colonne ${colonne}`)
  // case 8 : délai 8/10 × 320 × .35 = 90 ms : avant, la feuille est entière
  const entiere = matrices(caseEffet(papier, 60, 320, { genre: 'allume', position: 8 }))[0]
  assert.deepEqual(entiere.slice(1, 7), [1, 0, 0, 1, 0, 0])

  // l'effacement (BS102) : la feuille entière attend son délai (case 8 : 8/10 × 1200 × .18 = 173 ms), sans pli ni facette
  const nb = (r, nom) => r.appels.filter(([k]) => k === nom).length
  const attend = caseEffet(papier, 100, 1200, { position: 8 })
  assert.equal(attend.encore, true)
  assert.equal(nb(attend, 'drawImage'), 1)
  assert.equal(nb(attend, 'fill'), 0)
  // le froissage : le contour passe du carré de la feuille à une boule bien plus petite ; chaque case a le sien
  const c = { ligne: 9, col: 4 }
  const demi = 35
  const etendue = (ph, cc = c) => Math.max(...contour(cc, ph, demi).haut.map(([x, y]) => Math.hypot(x, y)))
  assert.equal(contour(c, 0, demi).haut.length, POINTS)
  // au début, la feuille à plat de l'allumage : le coin (-1, -1), tourné de -3° puis réduit à .82 × .9
  const [x0, y0] = contour(c, 0, demi).haut[0]
  const a = (-3 * Math.PI) / 180
  assert.ok(Math.abs(x0 - 0.82 * (-Math.cos(a) + Math.sin(a)) * demi) < 1e-9 && Math.abs(y0 - 0.9 * (-Math.sin(a) - Math.cos(a)) * demi) < 1e-9, `coin ${x0} ${y0}`)
  assert.ok(etendue(1) < 0.55 * demi * Math.SQRT2 && etendue(1) > 0.4 * demi, `boule : ${etendue(1)}`)
  assert.notDeepEqual(contour(c, 1, demi).haut, contour({ ligne: 2, col: 7 }, 1, demi).haut)
  // les facettes et les plis se creusent peu à peu, la feuille se découpe du contour
  const plis = (t) => nb(caseEffet(papier, t, 1200, { position: 0 }), 'fill')
  assert.equal(plis(1), 0, 'feuille lisse')
  assert.ok(plis(300) >= 3 && plis(550) >= 3, 'facettes')
  assert.equal(nb(caseEffet(papier, 300, 1200, { position: 0 }), 'clip'), 1)
  // la chute : la boule monte un peu (le saut), puis tombe de plus en plus vite sous la grille ; elle tourne
  const t = (p) => trajet({ ...c, cote: 76 }, p)
  assert.equal(t(0).dy, 0)
  assert.equal(t(0.48).dy, 0)
  assert.ok(t(0.56).dy < 0, `saut : ${t(0.56).dy}`)
  assert.ok(t(0.9).dy > t(0.8).dy && t(0.8).dy > t(0.7).dy && t(0.7).dy > 0, 'elle tombe')
  assert.ok(t(0.99).dy > 2.4 * 76, `sous la grille : ${t(0.99).dy}`)
  assert.ok(Math.abs(t(0.99).angle) > Math.abs(t(0.5).angle) + 100, 'elle tourne en tombant')
  // la boule tombée passe par-dessus les cases voisines : son tracé est remis à `apres` ; avant la chute, il est direct
  const traces = []
  const avant = []
  const test1 = (tms, liste) => {
    const { ctx, appels } = fauxCanvas()
    const cc = { ctx, planche: {}, sprite: () => ({ x: 0, y: 0, l: 100, h: 100, marge: 12 }), couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t: tms, duree: 1200, position: 0, cols: 10, vertical: false, ligne: 9, col: 4, apres: liste }
    papier.efface(cc)
    return appels.length
  }
  assert.ok(test1(200, avant) > 0 && avant.length === 0)
  assert.equal(test1(900, traces), 0)
  assert.equal(traces.length, 1)
  assert.equal(caseEffet(papier, 900, 1200, { position: 0 }).ctx.globalAlpha, 1)
  // elle s'estompe à la fin, puis la case ne montre plus rien
  assert.equal(caseEffet(papier, 970, 1200, { position: 0 }).encore, true)
  assert.equal(caseEffet(papier, 1000, 1200, { position: 0 }).encore, false)
})

// Un contexte dont on relève l'opacité de chaque drawImage : { ctx, vus }.
function contexteAlpha() {
  const { ctx } = fauxCanvas()
  const vus = []
  const proxy = new Proxy(ctx, {
    get: (o, k) => (k === 'drawImage' ? (...a) => { vus.push(o.globalAlpha); return o.drawImage(...a) } : o[k]),
    set: (o, k, v) => { o[k] = v; return true },
  })
  return { proxy, vus }
}
const spriteBidon = () => ({ x: 0, y: 0, l: 100, h: 100, marge: 12 })

test('Verre : la bande de lumière attend le délai de sa case et se coupe à la dalle, la dalle éclate en 8 à 15 éclats après l\'impact (BS100)', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // case 8 : délai 8/10 × 320 × .4 = 102 ms ; la colonne a la bande verticale
  assert.equal(nom(caseEffet(verre, 100, 320, { genre: 'allume', position: 8 }), 'eclat'), 0)
  assert.equal(nom(caseEffet(verre, 160, 320, { genre: 'allume', position: 8 }), 'eclat'), 1)
  assert.equal(nom(caseEffet(verre, 160, 320, { genre: 'allume', position: 8, vertical: true }), 'eclatV'), 1)
  assert.equal(nom(caseEffet(verre, 160, 320, { genre: 'allume', position: 8, vertical: true }), 'eclat'), 0)
  assert.ok(caseEffet(verre, 160, 320, { genre: 'allume', position: 8 }).appels.some(([k]) => k === 'clip'), 'coupée à la dalle')
  // la bande avance de gauche à droite (en colonne, de haut en bas) : sa translation croît
  const marche = (t, vertical) => caseEffet(verre, t, 320, { genre: 'allume', position: 0, vertical }).appels.find(([k]) => k === 'translate')?.[vertical ? 2 : 1]
  assert.ok(marche(100, false) < marche(200, false) && marche(200, false) < marche(300, false))
  assert.ok(marche(100, true) < marche(200, true) && marche(200, true) < marche(300, true))
  // l'effacement (BS100) : la dalle entière tant que dure l'impact (12 %), puis elle éclate en 8 à 15 éclats tracés
  const tracesDe = (r, k) => r.appels.filter(([n]) => n === k).length
  const sprites = (r) => r.appels.filter(([k]) => k === 'sprite').map(([, x]) => x)
  assert.deepEqual(sprites(caseEffet(verre, 20, 260)), ['bloc:#c33'], 'impact : la dalle entière')
  assert.ok(tracesDe(caseEffet(verre, 20, 260), 'arc') === 1, 'l’éclair de l’impact')
  assert.ok(caseEffet(verre, 30, 260).appels.some(([k]) => k === 'stroke'), 'l’étoile de fêlures')
  assert.deepEqual(sprites(caseEffet(verre, 200, 260)), [], 'plus de dalle une fois éclatée')
  // les éclats : un polygone fermé chacun, et son reflet (un triangle fermé aussi), plus les esquilles d'un seul tracé : de 8 à 15 éclats selon la case
  const nombres = new Set()
  for (let ligne = 0; ligne < 10; ligne++) {
    for (let col = 0; col < 10; col++) {
      const eclats = (tracesDe(caseEffet(verre, 110, 260, { ligne, col }), 'closePath') - ESQUILLES) / 2
      assert.ok(Number.isInteger(eclats) && eclats >= ECLATS_MIN - 4 && eclats <= ECLATS_MAX, `éclats d'une case : ${eclats}`)
      nombres.add(eclats)
    }
  }
  assert.ok(nombres.size >= 4, `le nombre d'éclats varie d'une case à l'autre : ${[...nombres]}`)
  // une cassure différente pour chaque case et chaque coup, la même d'une image à l'autre
  const trace = (extra, t = 90) => JSON.stringify(caseEffet(verre, t, 260, extra).appels.filter(([k]) => k === 'moveTo'))
  assert.equal(trace({ ligne: 3, col: 4, graine: 5 }), trace({ ligne: 3, col: 4, graine: 5 }))
  assert.notEqual(trace({ ligne: 3, col: 4, graine: 5 }), trace({ ligne: 3, col: 5, graine: 5 }), 'une autre case')
  assert.notEqual(trace({ ligne: 3, col: 4, graine: 5 }), trace({ ligne: 3, col: 4, graine: 6 }), 'un autre coup')
  // les éclats partent, tournent (si ROTATION_ECLATS le veut) et s'éloignent de l'impact : les sommets bougent d'une image à l'autre
  const sommets = (t) => caseEffet(verre, t, 260, { ligne: 2, col: 2, graine: 1 }).appels.filter(([k]) => k === 'lineTo' || k === 'moveTo')
  assert.notDeepEqual(sommets(80), sommets(140))
  assert.ok(ROTATION_ECLATS === 0 || ROTATION_ECLATS === 1)
  // les scintillements : au plus SCINTILLEMENTS étoiles à quatre branches (deux segments chacune), éteints en fin de chute
  const croix = (t) => tracesDe(caseEffet(verre, t, 260, { ligne: 2, col: 2, graine: 1 }), 'lineTo')
  assert.ok(croix(120) > 0)
  assert.ok(SCINTILLEMENTS > 0)
  assert.equal(caseEffet(verre, 120, 260).ctx.globalAlpha, 1)
  assert.equal(caseEffet(verre, 300, 260).encore, false)
  assert.equal(caseEffet(verre, 259, 260).encore, true)
})

test('Néon : le tube hésite par sauts de lumière après le délai de sa case, puis le halo enfle et tout s\'éteint d\'un coup à 30 %', () => {
  // l'opacité du tube à l'allumage : 30 % de lumière entre 14 et 22 % du temps, 20 % entre 68 et 74 %, plein ailleurs
  const opaciteTube = (t, extra = {}) => {
    const { proxy, vus } = contexteAlpha()
    neon.allume({ ctx: proxy, planche: {}, sprite: spriteBidon, couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t, duree: 320, position: 0, cols: 10, vertical: false, ligne: 9, col: 4, ...extra })
    return vus[0]
  }
  assert.equal(opaciteTube(0.1 * 320), 1)
  assert.ok(Math.abs(opaciteTube(0.18 * 320) - 0.3) < 1e-9)
  assert.equal(opaciteTube(0.3 * 320), 1)
  assert.ok(Math.abs(opaciteTube(0.71 * 320) - 0.2) < 1e-9)
  // case 8 : délai 8/10 × 320 × .25 = 64 ms ; avant lui le tube est plein
  assert.ok(Math.abs(opaciteTube(64 + 0.18 * 320, { position: 8 }) - 0.3) < 1e-9)
  assert.equal(opaciteTube(0.18 * 320, { position: 8 }), 1, 'avant son délai il est plein')
  // l'effacement : le tube puis son halo avant 30 %, le tube seul après ; le second tube (bloc) est remplacé par le halo
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  assert.equal(nom(caseEffet(neon, 40, 260), 'eteint:#c33'), 1)
  assert.equal(nom(caseEffet(neon, 40, 260), 'halo:#c33'), 1)
  assert.equal(nom(caseEffet(neon, 40, 260), 'bloc:#c33'), 0)
  assert.equal(nom(caseEffet(neon, 150, 260), 'halo:#c33'), 0, 'le halo s\'est éteint à 31 %')
  assert.equal(nom(caseEffet(neon, 150, 260), 'eteint:#c33'), 1)
  // le tube s'éteint d'un coup : 100 % jusqu'à 30 %, 8 % à 31 %
  const { proxy: avant, vus: v1 } = contexteAlpha()
  neon.efface({ ctx: avant, planche: {}, sprite: spriteBidon, couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t: 0.29 * 260, duree: 260, position: 0, cols: 10, vertical: false, ligne: 9, col: 4 })
  assert.equal(v1[0], 1)
  const { proxy: apres, vus: v2 } = contexteAlpha()
  neon.efface({ ctx: apres, planche: {}, sprite: spriteBidon, couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t: 0.31 * 260, duree: 260, position: 0, cols: 10, vertical: false, ligne: 9, col: 4 })
  assert.ok(Math.abs(v2[0] - 0.08) < 1e-9)
  // les arcs avant l'extinction (deux zigzags de trois segments), les jets après : un trait chacun
  const traits = (r) => r.appels.filter(([k]) => k === 'lineTo').length
  assert.equal(traits(caseEffet(neon, 40, 260)), 2 * 3)
  assert.equal(traits(caseEffet(neon, 150, 260)), ETINCELLES_NEON)
  assert.equal(traits(caseEffet(neon, 255, 260)), 0)
  assert.deepEqual(caseEffet(neon, 150, 260).appels, caseEffet(neon, 150, 260).appels)
  assert.equal(caseEffet(neon, 40, 260).ctx.globalAlpha, 1)
  assert.equal(caseEffet(neon, 300, 260).encore, false)
})

test('Gemme : la pierre scintille, le balayage attend le délai de sa case et traverse le bloc, la pierre éclate sous sa gerbe', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  // case 8 : délai du balayage 8/10 × 320 × .45 = 115 ms ; il dure 55 % de 320
  assert.equal(nom(caseEffet(gemme, 100, 320, { genre: 'allume', position: 8 }), 'balayage'), 0)
  assert.equal(nom(caseEffet(gemme, 150, 320, { genre: 'allume', position: 8 }), 'balayage'), 1)
  assert.equal(nom(caseEffet(gemme, 150, 320, { genre: 'allume', position: 8, vertical: true }), 'balayageV'), 1)
  assert.equal(nom(caseEffet(gemme, 300, 320, { genre: 'allume', position: 8 }), 'balayage'), 0, 'passé : plus rien')
  assert.ok(caseEffet(gemme, 150, 320, { genre: 'allume', position: 8 }).appels.some(([k]) => k === 'clip'), 'coupé au bloc')
  const marche = (t, vertical) => caseEffet(gemme, t, 320, { genre: 'allume', position: 0, vertical }).appels.find(([k]) => k === 'translate')?.[vertical ? 2 : 1]
  assert.ok(marche(60, false) < marche(110, false) && marche(110, false) < marche(160, false))
  assert.ok(marche(60, true) < marche(110, true))
  // la pierre scintille : son opacité baisse à 82 % à 30 % du temps
  const { proxy, vus } = contexteAlpha()
  gemme.allume({ ctx: proxy, planche: {}, sprite: spriteBidon, couleur: '#c33', x: 100, y: 200, cote: 76, densite: 2, t: 0.3 * 320, duree: 320, position: 0, cols: 10, vertical: false, ligne: 9, col: 4 })
  assert.ok(Math.abs(vus[0] - 0.82) < 1e-9)
  // l'effacement : la pierre puis la gerbe par-dessus ; la gerbe est retournée une colonne sur deux
  const ordre = caseEffet(gemme, 100, 260).appels.filter(([k]) => k === 'sprite').map(([, x]) => x)
  assert.deepEqual(ordre, ['bloc:#c33', 'etoiles:#c33'])
  const retourne = (r) => r.appels.some(([k, x]) => k === 'scale' && x === -1)
  assert.equal(retourne(caseEffet(gemme, 100, 260, { col: 4 })), false)
  assert.equal(retourne(caseEffet(gemme, 100, 260, { col: 5 })), true)
  // la pierre tourne (jusqu'à 8°) après 25 % du temps et se réduit : sa matrice se resserre
  const matrice = (t) => caseEffet(gemme, t, 260).appels.find(([k]) => k === 'transform')
  const echelles = [100, 140, 190, 240].map((t) => Math.hypot(matrice(t)[1], matrice(t)[2]))
  for (let i = 1; i < echelles.length; i++) assert.ok(echelles[i] < echelles[i - 1], `pierre de plus en plus petite : ${echelles}`)
  const angle = (t) => (Math.atan2(matrice(t)[2], matrice(t)[1]) * 180) / Math.PI
  assert.equal(angle(40), 0, 'pas de rotation avant 25 %')
  // la rotation de 8° ne se joue que si ROTATION_PIERRE le veut (0 : la pierre se réduit seulement, pour le coût)
  if (ROTATION_PIERRE) assert.ok(angle(240) > 5 && angle(240) < 8)
  else assert.equal(angle(240), 0)
  // les étincelles en plus : un losange chacune, blanches puis de la couleur de la pierre, éteintes avant la fin
  const losanges = (r) => r.appels.filter(([k]) => k === 'closePath').length
  assert.equal(losanges(caseEffet(gemme, 100, 260)), ETINCELLES_GEMME)
  assert.equal(losanges(caseEffet(gemme, 255, 260)), 0)
  assert.deepEqual(caseEffet(gemme, 100, 260).appels, caseEffet(gemme, 100, 260).appels)
  assert.equal(caseEffet(gemme, 100, 260).ctx.globalAlpha, 1)
  assert.equal(caseEffet(gemme, 300, 260).encore, false)
})

test('Uni : le bloc s\'éclaire en grossissant de 12 % à 35 % du temps, puis se réduit en s\'éteignant, sous ses paillettes', () => {
  const nom = (r, n) => r.appels.filter(([k, x]) => k === 'sprite' && x === n).length
  assert.equal(nom(caseEffet(uni, 100, 300), 'bloc:#c33'), 1)
  // le bloc grossit jusqu'à 35 % du temps (1,12), puis rétrécit : la largeur dessinée suit (drawImage : l'image, 4 de découpe, x, y, largeur)
  const largeur = (t) => caseEffet(uni, t, 300).appels.find(([k]) => k === 'drawImage')[8]
  assert.ok(largeur(60) > largeur(1) && largeur(105) > largeur(60), 'il grossit')
  assert.ok(Math.abs(largeur(105) / 100 - 1.12) < 1e-6, 'à 35 % : 1,12')
  assert.ok(largeur(150) < largeur(105) && largeur(250) < largeur(150), 'puis il rétrécit')
  // l'éclat : brightness 1,8 au début (une passe « lighter » à 80 %), 2,2 à 35 % (deux passes), puis il retombe vers 1
  const images = (t) => caseEffet(uni, t, 300).appels.filter(([k]) => k === 'drawImage').length
  assert.equal(images(1), 2, 'bloc + une passe pour 1,8')
  assert.equal(images(105), 3, 'bloc + deux passes pour 2,2')
  assert.ok(images(250) <= 2, "l'éclat retombe (une passe à peine)")
  // le bloc qui s'estompe se couvre d'un voile blanc de sa forme (« lighter » ne ferait que l'opacifier) : un tracé de plus, plus clair au début
  const voiles = (t) => caseEffet(uni, t, 300).appels.filter(([k]) => k === 'roundRect').length
  assert.equal(voiles(105), 0, 'bloc opaque : éclat par « lighter », pas de voile')
  assert.equal(voiles(150), 1)
  assert.equal(voiles(299), 0, "plus d'éclat à la fin")
  // les paillettes : un carré chacune, deux couleurs d'un tracé chacune, éteintes avant la fin
  const carres = (r) => r.appels.filter(([k]) => k === 'rect').length
  assert.equal(carres(caseEffet(uni, 100, 300)), PAILLETTES_EN_PLUS)
  assert.equal(carres(caseEffet(uni, 290, 300)), 0)
  assert.equal(caseEffet(uni, 100, 300).appels.filter(([k]) => k === 'fill').length, PAILLETTES_EN_PLUS ? 2 : 0)
  assert.deepEqual(caseEffet(uni, 100, 300).appels, caseEffet(uni, 100, 300).appels)
  assert.equal(caseEffet(uni, 100, 300).ctx.globalAlpha, 1)
  assert.equal(caseEffet(uni, 400, 300).encore, false)
})

test('matrices : décomposer et mélanger redonnent les extrémités, la rotation prend le plus court chemin', () => {
  const proche = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6)
  const m = composer(translation(5, -3), rotation(35), echelle(0.7, 1.2))
  const d = decomposer(m)
  assert.ok(proche(melanger(m, m, 0.5), m), 'même matrice, même résultat')
  assert.ok(proche(melanger(IDENTITE, m, 0), IDENTITE))
  assert.ok(proche(melanger(IDENTITE, m, 1), m))
  assert.ok(Math.abs(d.angle - 35) < 1e-6 && Math.abs(d.sx - 0.7) < 1e-6 && Math.abs(d.sy - 1.2) < 1e-6)
  // de 170° à -170° : 20° par le chemin court, non 340° à rebours
  const milieu = decomposer(melanger(rotation(170), rotation(-170), 0.5))
  assert.ok(Math.abs(Math.abs(milieu.angle) - 180) < 1e-6, `${milieu.angle}`)
  // une rotation et une réduction : le milieu est la moitié de chaque
  const demi = decomposer(melanger(IDENTITE, composer(rotation(90), echelle(0.5)), 0.5))
  assert.ok(Math.abs(demi.angle - 45) < 1e-6 && Math.abs(demi.sx - 0.75) < 1e-6, `${demi.angle} ${demi.sx}`)
  // un biais se retrouve
  assert.ok(Math.abs(decomposer(biais(10, 0)).skew - Math.tan((10 * Math.PI) / 180)) < 1e-6)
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

// --- Le fil du Bois (BS104) ------------------------------------------------------------------------

test('Bois : un bloc a 5 aspects, jamais le même que celui de sa case voisine (en ligne, en colonne, en diagonale), seul le Bois en a', async () => {
  const { VARIANTES, variantesDe, varianteDe, cleBloc } = await import('../src/pose/sprites.js')
  assert.equal(variantesDe('bois'), VARIANTES)
  for (const s of ['uni', 'laine', 'beton', 'bonbon', 'papier', 'metal', 'verre', 'marbre', 'neon', 'gemme']) assert.equal(variantesDe(s), 1, s)
  const vus = new Set()
  for (let l = 0; l < 10; l++) {
    for (let c = 0; c < 10; c++) {
      const v = varianteDe(l, c)
      assert.ok(Number.isInteger(v) && v >= 0 && v < VARIANTES)
      vus.add(v)
      for (const [dl, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        if (l + dl < 10 && c + dc >= 0 && c + dc < 10) assert.notEqual(varianteDe(l + dl, c + dc), v, `(${l},${c}) et sa voisine (${l + dl},${c + dc})`)
      }
    }
  }
  assert.equal(vus.size, VARIANTES)
  // la variante 0 garde la clé d'avant ; les autres s'y ajoutent
  assert.equal(cleBloc('#c33'), 'bloc:#c33')
  assert.equal(cleBloc('#c33', 0), 'bloc:#c33')
  assert.equal(cleBloc('#c33', 3), 'bloc:#c33~3')
})

test('Bois : la teinte « bois naturel » est à part, ni dans la palette ni dans la liste de choix, et le tirage des couleurs ne la connaît pas', async () => {
  const { BOIS_NATUREL, PALETTE, LISTE, couleursDePieces, couleursDepart } = await import('../src/pose/couleurs.js')
  assert.equal(BOIS_NATUREL.id, 'bois-naturel')
  assert.ok(!PALETTE.some((c) => c.id === BOIS_NATUREL.id || c.valeur === BOIS_NATUREL.valeur))
  assert.ok(!LISTE.some((e) => e.couleur === BOIS_NATUREL.id))
  assert.equal(PALETTE.length, 20)
  assert.equal(LISTE.length, 22)
  // sur un tour entier de la liste et au hasard, jamais tirée
  let etat = couleursDepart()
  const vues = new Set()
  for (let i = 0; i < 30; i++) {
    for (const p of couleursDePieces(etat, [1, 2, 3], () => 0.37 + i / 97)) vues.add(p.couleur)
    etat = { entree: (etat.entree + 1) % LISTE.length, avances: etat.avances + 1 }
  }
  assert.ok(!vues.has(BOIS_NATUREL.id))
})
