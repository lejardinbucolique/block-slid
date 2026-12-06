// Les effets d'effacement de la grille dessinée (BS94), un module par style : le style qui a le sien le joue, les autres prennent
// l'effet générique (rétrécir et estomper) en attendant le leur (BS95 Métal et Béton, BS96 Laine, Bois, Bonbon, Papier, BS97 Verre,
// Néon, Gemme, Uni).
//
// Un effet : { nom, morceaux, allume(c), efface(c) }. `morceaux` : les sprites en plus du bloc qu'il demande à la planche
// (src/pose/sprites.js : « moitieHaut », « moitieBas », « poussiere »). allume et efface dessinent une case à l'instant c.t et rendent vrai tant que
// l'image change encore (faux : leur dernière image reste telle quelle, inutile de redessiner). La case, c :
//   ctx, planche (le canvas des sprites), sprite(clé), couleur (la valeur CSS du bloc),
//   x, y (le coin du bloc, pixels du canvas), cote (la case, pixels du canvas), densite (pixels de l'écran par px CSS),
//   t (ms depuis le début de l'étape), duree (ms, celle de l'étape), position (rang de la case le long de sa ligne ou colonne),
//   cols (la longueur d'une ligne), vertical (une colonne), ligne, col.

import { generique } from './effet-generique.js'
import { marbre } from './effet-marbre.js'

export const EFFETS = Object.freeze({ marbre })

export const effetDuStyle = (style) => EFFETS[style] ?? generique

export { generique }
