// BS72 : le « + points » gagné reste lisible environ 2 secondes et passe au-dessus des bandeaux, lu dans les sources.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const ecran = readFileSync(new URL('../src/pose/ecran.js', import.meta.url), 'utf8')
const css = readFileSync(new URL('../src/pose/pose.css', import.meta.url), 'utf8')

test('BS72 : les points restent environ 2 secondes, l animation CSS et le minuteur d accord', () => {
  const ms = Number(/const DUREE_POINTS_MS = (\d+)/.exec(ecran)[1])
  assert.ok(ms >= 1800 && ms <= 2500, `durée ${ms} ms`)
  const anim = /animation: pose-points ([\d.]+)s/.exec(css)
  assert.equal(Number(anim[1]) * 1000, ms)
})

test('BS72 : la couche des points est au-dessus des bandeaux', () => {
  const z = (id) => {
    const debut = css.indexOf(`
${id} {`)
    assert.ok(debut >= 0, `${id} absent`)
    return Number(/z-index:\s*(\d+)/.exec(css.slice(debut, css.indexOf('}', debut)))[1])
  }
  assert.ok(z('#pose-points-couche') > z('#pose-infos'))
  assert.match(ecran, /pointsCouche\.append\(el\)/)
})
