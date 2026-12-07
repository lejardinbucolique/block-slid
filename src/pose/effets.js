// Les effets d'effacement de la grille dessinée (BS94), un module par style : les onze styles de block-pose ont le leur (BS97 : Verre, Néon,
// Gemme, Uni) ; l'effet générique (rétrécir et estomper) ne sert plus qu'à un style qu'on ajouterait sans lui écrire le sien.
//
// Un effet : { nom, morceaux, allume(c), efface(c) }. `morceaux` : les sprites en plus du bloc qu'il demande à la planche
// (src/pose/sprites.js : « moitieHaut », « moitieBas », « poussiere », « fissure », « soudure », « grains », « etincelles »...). allume et efface dessinent une case à l'instant c.t et rendent vrai tant que
// l'image change encore (faux : leur dernière image reste telle quelle, inutile de redessiner). La case, c :
//   ctx, planche (le canvas des sprites), sprite(clé), couleur (la valeur CSS du bloc),
//   x, y (le coin du bloc, pixels du canvas), cote (la case, pixels du canvas), densite (pixels de l'écran par px CSS),
//   t (ms depuis le début de l'étape), duree (ms, celle de l'étape), position (rang de la case le long de sa ligne ou colonne),
//   cols (la longueur d'une ligne), vertical (une colonne), ligne, col, graine (BS100 : le rang du coup, pour un tirage au hasard qui change d'un coup à l'autre),
//   apres (BS95) : la liste des tracés à faire une fois toutes les cases dessinées, pour ce qui passe par-dessus les cases voisines (les
//   étincelles du Métal) ; absente d'un appel sans grille, l'effet trace alors tout de suite.

import { generique } from './effet-generique.js'
import { marbre } from './effet-marbre.js'
import { metal } from './effet-metal.js'
import { beton } from './effet-beton.js'
import { laine } from './effet-laine.js'
import { bois } from './effet-bois.js'
import { bonbon } from './effet-bonbon.js'
import { papier } from './effet-papier.js'
import { verre } from './effet-verre.js'
import { neon } from './effet-neon.js'
import { gemme } from './effet-gemme.js'
import { uni } from './effet-uni.js'

export const EFFETS = Object.freeze({ marbre, metal, beton, laine, bois, bonbon, papier, verre, neon, gemme, uni })

export const effetDuStyle = (style) => EFFETS[style] ?? generique

export { generique }
