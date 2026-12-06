# Pistes d'allègement du rendu de block-pose (BS92)

Des prototypes, jamais actifs dans le jeu : ils se posent sur la page par `PISTE=` (voir `../LISEZMOI.md`). Un fichier par piste ; `.css` et `.js` du même nom vont ensemble.

| Fichier | Piste | Ce que c'est |
| --- | --- | --- |
| `s1-sprites` (+ `sprites-capture.mjs`) | 1. textures pré-dessinées | un PNG par couleur et par style, photographié avec le vrai CSS ; le bloc au repos n'est plus qu'une image |
| `s2-canvas` (+ `sprites-capture.mjs`) | 2. grille dans un canvas | un canvas dessine les cases vides, les blocs et leur effacement ; plus de texture dans le DOM de la grille |
| `p3a-sans-filter` | 3. animations | plus de `filter` animé : transform et opacité seulement |
| `p3b-sans-effets-secondaires` | 3. animations | une seule animation par case : ni fissure, ni étincelles, ni poussière |
| `s3c-ligne` (+ `sprites-capture.mjs`) | 3. animations | un calque par ligne ou colonne qui s'efface, au lieu d'une animation par case |
| `s2h-canvas` (+ `sprites-capture.mjs`) | 2. variante | le repos dans le canvas, les cases qui s'effacent restes des éléments du DOM avec l'animation de leur style |
| `p4a-sans-will-change`, `p4b-contain`, `p4c-content-visibility` | 4. calques et confinement | |
| `p5-marbre-bitmap` | 5. simplifier à rendu équivalent | les veines SVG du Marbre en bitmap calculé une fois |
| `abl-*` | diagnostic | une propriété retirée à la fois (images, ombres, pseudo-élément, fond d'image des cases vides, aplat), rendu faux, pour savoir où va le temps |

`sprites-capture.mjs` ne change rien au jeu : il photographie, sur une page à part, un bloc de chacune des vingt couleurs et une case vide dans le style mesuré. Les pistes `s1`, `s2` et `s3c` le précèdent : `PISTE=sprites-capture,s1-sprites`.

`sprites-taille.mjs` donne le poids des sprites de chaque style. `captures/` : une planche par style (repos, allumage, effacement ; actuel, sprites, sans effets secondaires, canvas, calque par ligne), `captures/montage.py` les assemble. Les résultats : `RESULTATS.md`.
