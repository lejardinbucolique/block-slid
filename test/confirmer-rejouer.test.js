import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join, dirname } from 'node:path'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')
const lire = (chemin) => readFileSync(join(RACINE, chemin), 'utf8').replace(/\r\n/g, '\n')

// Un DOM minimal, juste ce que la fenêtre de confirmation emploie.
function fauxDom() {
  const ecouteurs = []
  const element = () => {
    const el = {
      enfants: [], ecoute: {}, parent: null,
      set innerHTML(_) { this.texte = el.p; },
      querySelector: (sel) => el.sous[sel],
      addEventListener(type, f) { this.ecoute[type] = f },
      append(e) { e.parent = this; this.enfants.push(e) },
      remove() { if (this.parent) this.parent.enfants = this.parent.enfants.filter((x) => x !== this) },
      focus() { globalThis.focusSur = this },
    }
    return el
  }
  globalThis.document = {
    createElement() {
      const voile = element()
      voile.sous = { '#confirmer-texte': element(), '.confirmer-continuer': element(), '.confirmer-recommencer': element() }
      return voile
    },
    addEventListener: (t, f) => ecouteurs.push(f),
    removeEventListener: (t, f) => { const i = ecouteurs.indexOf(f); if (i >= 0) ecouteurs.splice(i, 1) },
  }
  return { parent: element(), ecouteurs }
}

const { confirmerRejouer, TEXTE_REJOUER } = await import('../src/ui/confirmer.js')

test('confirmation : « Continuer la partie » est mis en avant et répond non, sans rien laisser', async () => {
  const { parent, ecouteurs } = fauxDom()
  const reponse = confirmerRejouer(parent)
  const voile = parent.enfants[0]
  assert.equal(voile.sous['#confirmer-texte'].textContent, TEXTE_REJOUER)
  assert.equal(globalThis.focusSur, voile.sous['.confirmer-continuer'])
  voile.sous['.confirmer-continuer'].ecoute.click()
  assert.equal(await reponse, false)
  assert.equal(parent.enfants.length, 0)
  assert.equal(ecouteurs.length, 0)
})

test('confirmation : « Recommencer » répond oui', async () => {
  const { parent } = fauxDom()
  const reponse = confirmerRejouer(parent)
  parent.enfants[0].sous['.confirmer-recommencer'].ecoute.click()
  assert.equal(await reponse, true)
})

test('confirmation : toucher hors de la fenêtre ou Échap vaut « Continuer »', async () => {
  let { parent } = fauxDom()
  let reponse = confirmerRejouer(parent)
  const voile = parent.enfants[0]
  voile.ecoute.click({ target: voile })
  assert.equal(await reponse, false)
  const dom = fauxDom()
  reponse = confirmerRejouer(dom.parent)
  let arrete = false
  dom.ecouteurs[0]({ key: 'Escape', stopImmediatePropagation: () => { arrete = true } })
  assert.equal(await reponse, false)
  assert.ok(arrete, 'Échap ne ferme pas aussi les réglages')
})

test('« Rejouer » des réglages passe par la confirmation, celui de fin de partie non (deux jeux)', () => {
  const pose = lire('src/pose/ecran.js')
  assert.match(pose, /\$\('pose-fin-rejouer'\)\.addEventListener\('click', rejouer\)/)
  assert.match(pose, /\$\('pose-rejouer'\)\.addEventListener\('click', async \(\) => \{\n\s+if \(await confirmerRejouer\(racine\)\) rejouer\(\)/)
  const slid = lire('src/ui/jeu.js')
  assert.match(slid, /\$\('fin-rejouer'\)\.addEventListener\('click', rejouer\)/)
  assert.match(slid, /\$\('rejouer'\)\.addEventListener\('click', async \(\) => \{\n\s+if \(await confirmerRejouer\(document\.body\)\) rejouer\(\)/)
})
