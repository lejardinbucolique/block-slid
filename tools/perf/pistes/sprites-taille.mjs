// BS92 : affiche le poids des sprites de chaque style mesuré (PISTE=sprites-taille ESSAIS=1 … simple).
import { avant as photographier, poids } from './sprites-capture.mjs'
export async function avant(ctx) {
  await photographier(ctx)
  const p = poids(ctx.style), somme = p.couleurs.reduce((a, b) => a + b, 0)
  console.log(`sprites ${ctx.style}: 20 couleurs ${(somme / 1024).toFixed(0)} Ko (de ${Math.min(...p.couleurs)} à ${Math.max(...p.couleurs)} octets), case vide ${p.vide} octets`)
}
export default async function () {}
