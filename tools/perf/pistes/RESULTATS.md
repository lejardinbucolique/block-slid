# Résultats BS92 : alléger le dessin des textures de block-pose

Mesures du 06/12/2026 sur ce PC (Chrome headless, i7-4700MQ, écran émulé 412x800 à densité 2, CPU ralenti x6, niveau 1, `pose-rendu-pose.mjs`). « CPU » : rastérisation logicielle (`--disable-gpu`, le défaut du banc) ; « GPU » : `GPU=1`, accélération graphique du poste (une puce Intel HD 4600, très loin d'un téléphone : elle révèle des calages que le logiciel cachait, elle ne les mesure pas à l'échelle du téléphone). Le chiffre est la plus longue image (ms) dans la seconde qui suit le relâchement : **médiane de 3 essais** (6 pour « pose simple GPU »), Marbre / Métal / Béton. Une image normale dure 17 ms ; le bruit d'une mesure est d'environ ± 50 ms sur un effacement, et un essai isolé de pose simple peut sauter à 150 ms sans cause.

| Piste | pose simple CPU | pose simple GPU | 1 ligne CPU | 1 ligne GPU | 4 lignes CPU (pire essai) | 4 lignes GPU |
| --- | --- | --- | --- | --- | --- | --- |
| Actuel | 33/33/33 | 161/36/230 | 183/183/150 | 194/212/193 | 383/583/483 (433/633/500) | 350/636/404 |
| 4a sans will-change | 50/33/33 | 88/35/125 | 183/200/133 | | 400/683/483 | |
| 4b contain layout style | 50/33/33 | 158/35/176 | 250/200/150 | | 483/650/417 | |
| 3a sans filter animé | 33/33/33 | | 167/150/133 | | 383/633/467 | |
| 3b sans effets secondaires | 50/17/33 | | 150/167/100 | 234/176/211 | 267/533/300 (317/567/400) | 246/509/262 |
| 1 sprites | 33/33/33 | **35/35/35** | 133/200/150 | 106/157/107 | 383/533/333 (433/533/350) | 315/487/350 |
| 1 + 3b + 4a | 33/33/33 | | 83/100/67 | 70/105/89 | 233/367/217 (300/450/250) | 316/366/229 |
| 2 canvas | 33/50/50 | 36/35/18 | **67/67/67** | 52/52/36 | **117/167/117** (117/200/117) | **123/156/87** |
| 2h canvas hybride | 50/50/50 | | 167/200/167 | 194/212/159 | 383/617/433 | 400/599/401 |
| 3c calque par ligne | 33/33/33 | | 133/150/133 | 140/140/105 | 317/483/333 (367/583/367) | 352/490/368 |

Uni, pour mémoire : actuel 33 (pose simple), 50 (1 ligne), 150 (4 lignes) ; canvas 50, 67, 100 ; il n'a presque rien à gagner. « Fin de main » (dernière pièce posée, la main suivante arrive, CPU) : actuel 200/183/250 pire, sprites 167/183/183, canvas 233/217/250 (la main reste faite d'éléments du DOM : le canvas n'y change rien), calque par ligne 217/250/167.

## Où va le temps (diagnostics `abl-*`, rendu faux, 4 lignes CPU, Marbre/Métal/Béton, médiane de 2 essais)

Actuel 383/583/483 ; sans les images (veines, grain) 400/583/400 ; sans ombres 400/550/400 ; sans le pseudo-élément statique 450/517/417 ; **tout en aplat 350/283/400** ; cases vides sans motif 383/600/500. À l'effacement, les textures ne sont donc pas la cause principale (sauf pour le Métal : la moitié) : un Uni en aplat qui efface 4 lignes monte déjà à 150 ms. Ce qui coûte, c'est d'animer quarante cases, chacune avec son `<i>`, ses pseudo-éléments et ses variables recalculées (le « style » de la trace, 270 à 650 ms, ne baisse que quand les cases quittent le DOM). Pour la pose simple en GPU, au contraire, ce sont bien les textures : tout en aplat ramène le Béton de 230 à 35 ms et le Marbre de 161 à 35, comme les sprites.

`p5-marbre-bitmap` (veines SVG de 43 Ko en bitmap calculé une fois) : pose simple GPU Marbre 230 pire / 36 médiane (contre 316/161), 4 lignes CPU 417 pire / 333 médiane (contre 433/383) : un gain partiel, que les sprites rendent inutile. Piège rencontré : une image en `data:` de plusieurs centaines de Ko dans une déclaration qui lit des variables est relue pour chaque bloc, le style passe de 500 ms à près de 4 s (même règle que BS53) ; une adresse courte (`blob:` ou fichier) évite cela.

## Beauté (captures dans `captures/`)

Au repos, les sprites, le calque par ligne, le canvas et « sans effets secondaires » sont identiques au pixel près à l'actuel (0 à 0,3 % de pixels différents de plus de 8, sur les bords : demi-pixel de rééchantillonnage). À l'allumage et à l'effacement : sprites = mêmes animations, mêmes effets (2 à 12 % de pixels différents, surtout des décalages de phase) ; sans effets secondaires = plus de fissure (Marbre, Béton), de soudure et d'étincelles (Métal), de poussière (Béton) ; canvas = la case rétrécit et s'estompe, aucun effet propre au style ; calque par ligne = la ligne entière tombe et s'estompe d'un bloc, sans le décalage de case en case.

## Poids des sprites (PNG, 20 couleurs, densité 2)

Uni 18 Ko, Métal 92, Gemme 90, Bois 99, Verre 104, Papier 144, Marbre 151, Néon 172, Béton 176, Bonbon 203, Laine 247 : environ 1,5 Mo pour les onze styles, à charger style par style (ou à produire au premier lancement par le même CSS et garder en cache, ce qui évite de les livrer). En WebP, environ la moitié.

# BS95 : les effacements du Métal et du Béton dans la grille dessinée

Mesures du 06/12/2026, même banc que ci-dessus (`pose-rendu-pose.mjs`, Chrome headless CPU, 412x800 densité 2, CPU ralenti x6, niveau 1), **5 essais** : plus longue image en ms, pire essai / médiane, Métal / Béton. Une image normale dure 17 ms, le bruit d'une mesure est d'environ ± 50 ms.

| Version | pose simple | 1 ligne | 4 lignes |
| --- | --- | --- | --- |
| DOM (case d'essai éteinte, v82) | 50/33 · 50/33 | 217/200 · 167/150 | 683/550 · 450/433 |
| Grille dessinée, effet générique (v82) | 67/50 · 67/50 | 100/83 · 67/67 | 117/117 · 117/100 |
| **Grille dessinée, Métal et Béton, CSS seul** (v83, sans les ajouts) | 67/50 · 50/33 | 100/67 · 67/67 | 183/183 · 117/100 |
| **Grille dessinée, Métal et Béton, enrichis** (v83) | 50/33 · 83/33 | 100/67 · 83/50 | 217/183 · 117/100 |

- Les ajouts (traits d'étincelles du Métal, grains et éclats du Béton) ne coûtent rien de mesurable : 4 lignes 183/183 contre 183/183 pour le Métal, 117/100 contre 117/100 pour le Béton.
- Le Béton redessiné rejoint l'effet générique (117/100 à 4 lignes, contre 450/433 en DOM). Le Métal est plus lourd que le générique à 4 lignes (183 contre 117 en médiane : la soudure et le nuage d'étincelles sont de grands sprites, copiés quarante fois par image) mais reste à un tiers du DOM (550) et au niveau du prototype canvas de BS92 (167 pour le Métal).
- Les captures côte à côte (le DOM à gauche ou au-dessus, le canvas à l'autre place, aux mêmes instants) : `captures/bs95-metal-ligne.png`, `bs95-metal-colonne.png`, `bs95-beton-ligne.png`, `bs95-beton-colonne.png`.

## Ce que le canvas fait comme le CSS, et autrement

- Métal : la soudure et la fissure de la colonne, les étincelles, la chute de la plaque (pivot du coin haut gauche, 18 % de côté, 120 % de chute, 9°) suivent les mêmes durées, délais et courbes. Les dessins sont photographiés avec le CSS du style (aucun fichier d'image) ; les étincelles, plus grandes que le bloc, ont leur propre bande dans la planche (`grands`).
- Béton : trois pas de fissure, tressaillement de la dalle, dalle qui s'écrase sur son bord bas, nuage de poussière teinté de la couleur du bloc (un sprite par couleur) ; le CSS décale les grains du nuage d'une colonne à l'autre, le canvas retourne une colonne sur deux.
- Dans le canvas, une plaque qui tombe passe par-dessus les cases voisines ; au DOM, le fond des cases suivantes en cachait le bas (visible sur une colonne qui s'efface).
- Dans le DOM, les étincelles du Métal grossissent en gros ronds flous (leur couche est dessinée petite puis agrandie) ; dans le canvas elles restent nettes, à la taille que donne le CSS.
- En plus : le Métal lance six traits d'étincelles avec leur traîne (trois couleurs, un tracé chacune) ; le Béton lâche douze grains et éclats de la couleur du bloc (un seul tracé). Des constantes de `effet-metal.js` et `effet-beton.js` (`ETINCELLES_EN_PLUS`, `GRAINS_EN_PLUS`) les éteignent.

## Le décalage d'un pixel du Métal au repos (relevé de BS94), non résolu

`DPR=<densité>` (nouveau, `pose-rendu-pose.mjs`) fixe la densité de l'écran émulé ; écart au repos entre le DOM et la grille dessinée (pixels différents de plus de 8, sur tout l'écran) :

| Densité | Béton | Métal | Papier | Verre |
| --- | --- | --- | --- | --- |
| 1 | 0 | 34 435 | 15 529 | 17 316 |
| 2 | 40 | 91 624 | 59 649 | 67 227 |
| 2,625 | 108 937 | 254 106 | 159 953 | 195 118 |
| 3 | 51 | 252 510 | 136 994 | 142 359 |

- Pour les trois styles dessinés en inset de 1,5 px (Métal, Papier, Verre), le décalage existe à toutes les densités, y compris 1 et 3 : ce n'est donc pas la fraction de la position de la grille. À densité 2, le meilleur recalage du canvas sur le DOM est de 1 pixel à gauche et 1 pixel plus bas, seulement là où il y a des blocs ; les cases libres sont identiques. Le DOM peint le dessin du Métal à (112, 630) alors que sa boîte de mise en page est à (111, 630,94) (`getBoundingClientRect`) : c'est le DOM qui s'écarte de sa propre mise en page, le canvas la suit. Les ombres adoucies y sont aussi échantillonnées autrement (le trait sombre d'un pixel du canvas devient deux pixels moins foncés dans le DOM). Je n'ai pas trouvé de règle de Chrome qui l'explique, donc pas de correction : un décalage ajusté à la main pour la densité 2 serait faux ailleurs.
- **À 2,625** (le Pixel et plusieurs téléphones), même le Béton, au pixel près partout ailleurs, diffère sur les rangées du bas (écart moyen de 4 à 5 sur 255, contre 1 à 1,6 en haut ; aucun recalage d'ensemble ne le corrige) : les arrondis de la position de chaque case ne tombent pas comme ceux du navigateur. C'est le socle de BS94 (`caseDansCanvas`), pas les effets ; à reprendre séparément, avec la densité 2,625.

# BS96 : les effacements de la Laine, du Bois, du Bonbon et du Papier dans la grille dessinée

Mesures du 06/12/2026, même banc que ci-dessus (`pose-rendu-pose.mjs`, Chrome headless CPU, 412x800 densité 2, CPU ralenti x6, niveau 1), **5 essais** : plus longue image / médiane en ms, Laine · Bois · Bonbon · Papier. Une image normale dure 17 ms, le bruit d'une mesure est d'environ ± 50 ms.

| Version | pose simple | 1 ligne | 4 lignes |
| --- | --- | --- | --- |
| DOM (case d'essai éteinte, v83) | 67/50 · 83/33 · 50/33 · 33/33 | 150/133 · 167/150 · 117/100 · 100/83 | 317/267 · 300/283 · 383/333 · 350/317 |
| Grille dessinée, effet générique (v83) | 83/50 · 50/50 · 50/50 · 50/33 | 67/50 · 83/50 · 67/50 · 83/83 | 117/100 · 133/117 · 150/100 · 117/100 |
| **Grille dessinée, CSS seul** (v84, sans les ajouts, avec la rotation des copeaux) | 67/50 · 83/33 · 50/50 · 67/33 | 67/67 · 100/83 · 67/67 · 133/50 | 117/100 · 300/250 · 183/150 · 117/117 |
| **Grille dessinée, enrichie** (v84) | 50/50 · 50/33 · 50/50 · 33/33 | 83/67 · 167/67 · 100/83 · 67/67 | 133/100 · 167/150 · 167/150 · 117/100 |

- Les ajouts (brins de laine, échardes du bois, gouttelettes du bonbon, bouts de papier) ne coûtent rien de mesurable : les lignes « CSS seul » et « enrichie » se recouvrent à ± 50 ms près, et à 4 lignes l'enrichie est au niveau de l'effet générique pour la Laine et le Papier (100 de médiane).
- Le Bois a coûté : refaire la rotation de ses copeaux (10 à 28°) dans le canvas le met à 250 de médiane à 4 lignes, presque le DOM (283). Essais à 4 lignes (médiane) : avec la rotation 250, sans lissage des copeaux 200, un seul des deux copeaux 167, **sans rotation 133**. La volée de copeaux ne fait donc que se déplacer (`ROTATION_COPEAUX = 0` dans `effet-bois.js`, 1 la rend telle que le CSS) : 150 de médiane, contre 283 au DOM. Les échardes tournantes en plus compensent un peu cette rotation perdue.
- Le Bonbon reste à 150 de médiane à 4 lignes (générique 100, DOM 333) : retirer les gouttes ou l'anneau ne change rien d'un essai à l'autre, le coût est dans la bulle qui grossit jusqu'à 1,4 × 1,5 fois (un grand sprite redimensionné, copié quarante fois par image).
- Les captures côte à côte (le CSS à gauche ou au-dessus, le canvas à l'autre place, aux mêmes instants) : `captures/bs96-laine-ligne.png`, `-colonne.png`, et de même pour `bois`, `bonbon`, `papier`. Celles de l'allumage prises en CSS ne sont pas fiables (déjà noté en BS94) : le canvas y suit la formule du CSS, vérifiée par les tests.

## Ce que le canvas fait comme le CSS, et autrement

- Laine : le fil (photographié, `fil`, `filV`) se faufile de bloc en bloc, puis la bande se resserre sur lui et retombe en pivotant. **Le CSS annonce un rétrécissement par crans (`steps(5, end)`) que le navigateur n'applique pas** : la clé 0 % qui le porte ne déclare aucune propriété, et Chrome la joue en continu (mesuré, écart exact avec les crans). Le canvas fait comme l'écran (`CRANS = 0` dans `effet-laine.js` ; 5 donne les cinq crans voulus).
- Bois : fente (même sprite que la fissure du Marbre et du Béton) qui avance de bloc en bloc, planche qui tressaille puis s'ouvre en s'aplatissant, deux volées de copeaux (`copeauxA` par-dessus la planche, `copeauxB` dessous, comme les deux pseudo-éléments).
- Bonbon : la bulle gonfle (délai de case en case), l'anneau clair (sans délai, il suit le gonflement) ; à l'effacement la bulle s'ouvre en 55 % de la durée et les gouttes giclent sous elle.
- Papier : la feuille se rabat en accordéon (sans la perspective du CSS, qu'un canvas 2D n'a pas : elle se rétrécit du cosinus de l'angle), puis se froisse en boule (le coin s'arrondit par une découpe arrondie, comme le `border-radius`) qui monte en tournant. Les transformations que le navigateur interpole par matrices (Laine : de l'échelle à la chute pivotée ; Papier : toute l'envolée) passent par des matrices 2D (`effets-commun.js`), **comparées aux matrices calculées par Chrome pour les vraies animations** : écart de 0,02 px au plus (papier-envol et laine-efface), opacités identiques.
- En plus du CSS : cinq brins de laine qui se détachent, sept échardes du bois, six gouttelettes du bonbon, cinq bouts de papier, chacun d'un seul tracé (`BRINS_EN_PLUS`, `ECHARDES_EN_PLUS`, `GOUTTES_EN_PLUS`, `BOUTS_EN_PLUS`, mis à 0 pour retrouver le CSS).

## Le décalage d'un pixel du Papier au repos (relevé de BS94), non repris

BS95 l'a documenté sans le résoudre (voir plus haut : il existe à toutes les densités pour Métal, Papier et Verre, le DOM s'écarte de sa propre mise en page, le canvas la suit). Je n'ai rien changé pour le Papier : pas de correction à la main.

# BS97 : les effacements du Verre, du Néon, de la Gemme et d'Uni dans la grille dessinée

Mesures du 06/12/2026, même banc que ci-dessus (`pose-rendu-pose.mjs`, Chrome headless CPU, 412x800 densité 2, CPU ralenti x6, niveau 1) : plus longue image / médiane en ms, Verre · Néon · Gemme · Uni. Le poste manquait de mémoire : les mesures de la version rendue (DOM, enrichie) ont été prises à **3 essais**, un Chrome à la fois (un style et un scénario par passe, Chrome et node fermés entre les passes) ; l'effet générique et le « CSS seul » viennent d'une première passe à 5 essais. Une image normale dure 17 ms, le bruit d'une mesure est d'environ ± 50 ms.

| Version | pose simple | 1 ligne | 4 lignes |
| --- | --- | --- | --- |
| DOM (case d'essai éteinte, v84) | 33/33 · 50/50 · 67/33 · 83/33 | 233/217 · 117/100 · 133/117 · 83/67 | 267/250 · 383/233 · 417/300 · 250/183 |
| Grille dessinée, effet générique (v84, 5 essais) | 67/33 · 50/33 · 67/50 · 67/50 | 100/67 · 84/50 · 83/67 · 100/67 | 117/100 · 100/100 · 100/100 · 133/100 |
| Grille dessinée, CSS seul, rotations jouées (5 essais) | 100/50 · 50/50 · 50/50 · 67/50 | 83/67 · 67/50 · 83/67 · 283/233 | 183/183 · 117/100 · 200/183 · 167/150 |
| **Grille dessinée, enrichie** (v85) | 67/50 · 67/50 · 50/33 · 67/33 | 100/50 · 100/67 · 83/67 · 100/67 | 167/133 · 150/117 · 150/117 · 233/183 |

- **Le coût était dans les rotations, pas dans les ajouts.** Avec leurs rotations, l'enrichie rejoint le CSS seul (Verre 217/217 contre 183/183, Gemme 250/200 contre 200/183 à 4 lignes, 3 essais) : les ajouts ne coûtent rien de mesurable. Mais trois éclats de verre qui tournent par case, ou la pierre qui tourne en se réduisant, doublent le coût de l'effet générique, comme les copeaux du Bois en BS96. Essais à 4 lignes (3 essais, médiane) : Verre sans la rotation des éclats **100** (le générique : 100) ; Gemme sans la rotation de la pierre 150, sans la gerbe d'étoiles 133 (avec les deux : 200). `ROTATION_ECLATS = 0` (`effet-verre.js`) et `ROTATION_PIERRE = 0` (`effet-gemme.js`) : les éclats et la pierre se déplacent, s'estompent et se réduisent, sans tourner ; 1 les rend comme au CSS. La gerbe de la Gemme est gardée (c'est l'étincelle du style), mais ne copie plus que ce qu'elle occupe (les 30 % de marge transparente sur ses côtés sont rognés).
- **Uni** : son DOM est déjà le plus léger (183 de médiane à 4 lignes) : le canvas n'a presque rien à gagner, et chaque ajout se paie (233/200 avec les paillettes, 183/167 sans, 167/133 sans éclat ni voile, générique 133/100). `PAILLETTES_EN_PLUS = 0` par défaut (6 les rend). Le filtre `brightness()` du canvas, exact, a été essayé pour l'éclat du bloc qui s'estompe : 2,4 s de tâches à 4 lignes, abandonné.
- Le Verre, le Néon et la Gemme sont à la moitié du DOM à 4 lignes (167/133 contre 267/250, 150/117 contre 383/233, 150/117 contre 417/300), et le Néon et la Gemme à 20 ms de l'effet générique.
- Les captures côte à côte (le CSS à gauche, le canvas à droite, aux mêmes instants de l'effacement, une rangée par instant) : `captures/bs97-verre-ligne.png`, `-colonne.png`, et de même pour `neon`, `gemme`, `uni`. Ni l'allumage ni les « +104 » ne s'y comparent : la capture du CSS en plein allumage n'est pas fiable (la page passe à l'effacement pendant la prise, déjà noté en BS94), et les points qui montent ne sont pas dans le canvas. L'allumage et l'effacement se vérifient par les valeurs, ci-dessous.

## Vérifié contre Chrome, valeur par valeur

`valeurs-effets-pose.mjs` (nouveau) pose un bloc d'essai dans la grille de la page, met ses animations CSS en pause à chaque instant (délai compris), lit l'opacité et la transformation calculées de chaque élément animé (le dessin, son `::after`, le `::before` et le `::after` du bloc), joue le module d'effet sur un contexte qui note la matrice et l'opacité de chaque `drawImage`, et compare : opacité, translation du centre du bloc, matrice. Pour les quatre styles, en ligne et en colonne, de 20 à 300 ms : **écart de 0,02 px au plus pour une translation, 0,0002 pour une opacité ou une matrice** (Verre : trois éclats, bande de lumière avec son délai ; Néon : les sauts de lumière du tube, le tube qui grossit puis s'éteint à 31 %, le halo, dont l'opacité se multiplie à celle du tube et qui grossit avec lui ; Gemme : le scintillement, le balayage de la pierre, la pierre et la gerbe ; Uni : l'échelle, l'opacité et l'éclat). Les seules différences voulues sont les rotations éteintes (Verre, Gemme) et, pour Uni, le voile blanc qui remplace l'éclat pendant que le bloc s'estompe.

## Ce que le canvas fait comme le CSS, et autrement

- Verre : la bande de lumière en biais (photographiée, `eclat`, `eclatV`) traverse la dalle de gauche à droite (de haut en bas pour une colonne), coupée à son coin arrondi ; la dalle se brise en trois éclats (photographiés avec leur découpe, `eclatA`, `eclatB`, `eclatC`, peints dans l'ordre des couches du DOM : B, A, C) qui tombent chacun de leur côté (translation du CSS, sans rotation) et s'estompent.
- Néon : le tube hésite par ses sauts de lumière ; à l'effacement le halo enfle, le tube grossit de 7 %, tout s'éteint à 31 %, et une rémanence pâle s'estompe. Le second tube, fin, que le CSS remplace par le halo à l'effacement, n'est plus dessiné non plus (sprite `eteint` : le tube sans lui ; sprite `halo` : le halo seul, avec son ombre qui déborde).
- Gemme : la pierre scintille, un balayage de lumière en biais la traverse, coupé au bord du bloc ; à l'effacement elle se réduit à .35 en s'éteignant sous la gerbe d'étincelles et d'étoiles, retournée une colonne sur deux (le CSS décale ses étoiles d'une colonne à l'autre).
- Uni : le bloc s'éclaire (brightness 1,8 puis 2,2), grossit de 12 %, puis se réduit à .2 en s'éteignant. Tant qu'il est opaque l'éclat est exact (une ou deux passes « lighter ») ; **« lighter » n'éclaire que ce qui est opaque** (sur un pixel à demi transparent il l'opacifie, la couleur reste la même : trouvé en comparant les captures), le bloc qui s'estompe se couvre donc d'un voile blanc de sa forme, d'autant plus clair que l'éclat du CSS est fort.
- En plus du CSS (constantes à 0 pour le retrouver) : un éclair blanc le long des cassures du Verre et sept esquilles de verre (`ECLATS_EN_PLUS`), des arcs électriques sur le tube du Néon, une flambée à chaque reprise du tube et six jets à l'extinction (`ETINCELLES_EN_PLUS`), huit losanges d'étincelles de la Gemme (`ETINCELLES_EN_PLUS`). Uni : les paillettes, éteintes (voir plus haut).

## Bilan des onze styles à 4 lignes : DOM contre grille dessinée

Plus longue image / médiane en ms, CPU x6. Les chiffres ne sont pas tous pris le même jour ni avec le même nombre d'essais (chaque tâche a mesuré les siens avec le DOM de son époque) : à lire comme des ordres de grandeur, le bruit est d'environ ± 50 ms.

| Style | DOM | Grille dessinée | Source |
| --- | --- | --- | --- |
| Uni | 250/183 | 233/183 | BS97 (3 essais) |
| Marbre | 383 (pire essai de 3, BS92) | 117/117 : l'effet générique du prototype de BS92 ; l'effet propre du Marbre (BS94) n'a pas été mesuré à 4 lignes | BS92, BS94 |
| Métal | 683/550 | 217/183 | BS95 |
| Béton | 450/433 | 117/100 | BS95 |
| Laine | 317/267 | 133/100 | BS96 |
| Bois | 300/283 | 167/150 | BS96 |
| Bonbon | 383/333 | 167/150 | BS96 |
| Papier | 350/317 | 117/100 | BS96 |
| Verre | 267/250 | 167/133 | BS97 (3 essais) |
| Néon | 383/233 | 150/117 | BS97 (3 essais) |
| Gemme | 417/300 | 150/117 | BS97 (3 essais) |

Aucun style ne reste sur l'effet générique (`test/pose-grille-dessinee.test.js`, « les onze styles de block-pose ont le leur »). À 4 lignes, la grille dessinée est plus légère que le DOM pour les dix styles texturés, de moitié ou davantage pour la plupart ; Uni reste au niveau de son DOM, déjà fluide. Le Métal (183 de médiane) reste le plus lourd des onze, puis le Bois, le Bonbon et le Verre (133 à 150).

## Les décalages au repos du Verre et de la Gemme (relevés de BS94), non repris

La consigne de BS97 les laisse de côté (ne pas chercher la cause dans cette tâche) : rien n'a été cherché ni changé. Mesure, pour qui voudra les reprendre : `CAPTURE=<dossier> INSTANTS="repos:0"` dans `pose-rendu-pose.mjs`, avec et sans `GRILLE=1`, puis `python diff-captures.py`.

# BS99 : la Laine se détricote (grille dessinée)

L'effacement de la Laine ne suit plus son CSS : le tricot se défait couche par couche (`RANGS = 10`, deux couches par rang de mailles du dessin), du haut vers le bas pour une ligne (de la gauche vers la droite pour une colonne), chaque couche maille par maille le long de la ligne ; ce qui reste de la case est le dessin du repos rogné. Chaque maille défaite devient du fil, qui file en arrière du défaire en ondulant, monte et s'éteint en trois tiers de vie. Réglages : `BALAYAGE`, `ETALEMENT`, `VIE` dans `src/pose/effet-laine.js`. Captures : `captures/bs99-laine-ligne.png` (la ligne aux instants 100, 320, 540, 760, 980 et 1200 ms de l'effacement) et `bs99-laine-colonne.png` (320, 540, 760 ms).

Coût, même banc que BS96 (`GRILLE=1 RATE=6`, 412x800, niveau 1), plus longue image / médiane en ms, avant (BS96, 5 essais) puis après (7 essais) ; le bruit d'une mesure est d'environ ± 50 ms :

| Scénario | Avant | Après |
| --- | --- | --- |
| 1 ligne | 133/100 | 133/83 |
| 4 lignes | 200/150 | 183/167 |

Le fil est tracé d'un seul tracé par tiers de vie et par case (trois), sans brin clair au cœur : avec, la médiane à 4 lignes montait à 250. Pas de nouveau calage. L'ancien rendu (case d'essai éteinte, animation CSS du DOM) n'est pas refait : un fil ondulé qui part demande des éléments en plus, et c'est précisément ce que le canvas évite.

# BS100 : le Verre éclate (grille dessinée)

L'effacement du Verre ne suit plus les trois éclats du CSS (`src/pose/effet-verre.js`) : l'impact d'abord (12 % du temps : un éclair au point frappé, l'étoile de fêlures qui s'étend sur la dalle entière), puis la dalle éclate en 8 à 15 éclats (`ECLATS_MIN`, `ECLATS_MAX`) découpés par cases de Voronoï autour de points tirés pour la case et pour le coup (plus serrés près de l'impact : beaucoup de petits éclats au centre, quelques gros sur les bords). Chaque éclat part de l'impact, ralentit (frottement), tourne (`ROTATION_ECLATS = 1`, d'un à plus d'un tour, les petits plus vite), retombe en rapetissant et s'estompe à son heure (trois vagues) ; il est teinté du verre, avec un reflet clair et un liseré blanc. Sept esquilles fines (`ESQUILLES`) et cinq scintillements en croix (`SCINTILLEMENTS`) par case. Le tirage vient de `hasard(ligne, col, coup)` : le même tout au long d'un coup, différent d'une case, d'un coup et d'une partie à l'autre (`graine`, posée par `marquer` : un allumage et l'effacement qui le suit partagent la leur). Durée de BS98 suivie (1,5 s au cran « Normal », le curseur de vitesse), l'allumage (bande de lumière et délai de case) est inchangé. Captures : `captures/bs100-verre-ligne.png` (la ligne à 40, 150, 200, 300, 450, 700, 1000 et 1300 ms de l'effacement) et `bs100-verre-colonne.png` (40, 150, 300, 700, 1000 ms).

La rotation, coupée en BS97 (Verre à 4 lignes 217 ms au lieu de 117 avec les trois sprites tournés), revient à bas prix : les éclats ne sont plus des sprites découpés mais des polygones tracés (sommets tournés à la main, un seul tracé par vague pour le fond, un pour les reflets, un pour les lisérés) ; la dalle entière du repos ne se copie que pendant l'impact et pendant 6 % de l'éclatement, sous les éclats (raccord). Les morceaux `eclatA`, `eclatB`, `eclatC` ne sont donc plus photographiés (planche plus légère). La cassure d'une case (le découpage) se calcule pendant l'allumage, quand la bande de sa case part (le délai étale les cases d'une ligne), pour que la première image de l'effacement ne coûte pas plus que les suivantes (40 cases : de 40 à 100 ms d'un coup à CPU x6 sinon).

Coût, même banc que BS97 à BS99 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 5 essais, deux séries sur un poste chargé), plus longue image / médiane en ms, avant (BS99, trois éclats sans rotation) puis après ; le bruit d'une mesure est d'environ ± 50 ms :

| Scénario | Avant | Après |
| --- | --- | --- |
| 1 ligne | 117 à 133 / 83 | 150 à 167 / 83 |
| 4 lignes | 183 à 217 / 133 à 167 | 217 à 233 / 167 |

Un cran d'image (16,7 ms) de plus au pire à 4 lignes, médiane inchangée à une ligne. Essayés sans que la médiane ne bouge au-delà du bruit : sans lisérés, sans reflets, sans esquilles ni scintillements, deux vagues ou une seule au lieu de trois. Pas de nouveau calage. L'ancien rendu (case d'essai éteinte, animation CSS du DOM) n'est pas refait : une cassure différente pour chaque case et des dizaines d'éclats par case demandent des éléments (et des `clip-path`) créés à chaque coup, ce que le canvas évite précisément. `tools/perf/valeurs-effets-pose.mjs` ne compare plus l'effacement du Verre au CSS (le tirage au hasard n'a plus de pendant).

# BS102 : le Papier se froisse puis tombe (grille dessinée)

L'effacement du Papier ne suit plus le CSS (`src/pose/effet-papier.js`) : la feuille de l'allumage se froisse (12 points de son contour se replient vers le centre, coins d'abord, avec 36 facettes claires et sombres et des plis qui se creusent), devient une boule irrégulière, saute un peu, puis tombe en tournant sous la grille et s'estompe ; décalage de case en case (18 % de la durée), contour, facettes, sens de rotation et dérive propres à chaque case. La déchirure en petits morceaux n'est pas faite. Le rendu en éléments (case d'essai éteinte) garde l'effacement du CSS, partagé avec block-slid : non refait.

Coût, même banc que BS96 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 3 essais), plus longue image / médiane en ms (images > 33 ms), avant (BS96) puis après ; le bruit d'une mesure est d'environ ± 50 ms :

| Scénario | Avant | Après |
| --- | --- | --- |
| 1 ligne | 100/83 (10) | 117/100 (27) |
| 4 lignes | 167/167 (30) | 217/217 (19) |

Plus d'images moyennes, un cran de plus au pire à 4 lignes (les boules tombent par-dessus toute la grille). Les tirages d'une case sont gardés d'une image à l'autre. Pas de nouveau calage.

# BS103 : le Bonbon fond et dégouline (grille dessinée)

L'effacement du Bonbon ne suit plus le CSS (`src/pose/effet-bonbon.js`) : le bonbon se mouille (reflet humide), s'affaisse en gelée vers le bas de sa case sous un sirop de sa couleur, puis coule en 2 à 4 filets épais par case terminés d'une goutte brillante, avec une petite goutte qui s'en détache ; les filets passent sous la grille et s'estompent. Les gouttelettes de BS96 (`GOUTTES_EN_PLUS`) disparaissent. L'allumage (bulle et anneau) ne change pas.

Coût, même banc que BS96 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 3 essais, ancien et nouveau rendu mesurés l'un après l'autre sur le même poste), plus longue image / médiane en ms (images > 33 ms, > 100 ms) :

| Scénario | Avant | Après |
| --- | --- | --- |
| 1 ligne | 133/100 (18, 1) | 150/100 (17, 1) |
| 4 lignes | 250/217 (12, 9) | 233/183 (21, 3) |

Pas de nouveau calage : même médiane à 1 ligne, un peu plus d'images moyennes et moins de longues images à 4 lignes. Captures : `pistes/captures/bs103-bonbon-ligne.png` et `bs103-bonbon-colonne.png` (150 à 1350 ms).

Planche de l'aspect au repos, à choisir (non appliquée) : trois prototypes CSS injectables, `PISTE=bs103-a` (gélifié enrobé de sucre), `bs103-b` (acidulé translucide), `bs103-c` (gomme brillante), à comparer à l'actuel : `pistes/captures/bs103-planche-grille.png` (grille) et `bs103-planche-main.png` (pièces de la main, encore rondes dans les prototypes : leur règle `a1`/`a2` n'est pas reprise).

# BS104 : le Bois se casse (grille dessinée)

L'effacement du Bois ne suit plus les copeaux du CSS (`src/pose/effet-bois.js`). Au début la planche entière vibre pendant que les lignes de rupture, tirées pour la case et pour le coup, s'ouvrent en noir (22 % de l'effacement). Puis elle se rompt en 2 ou 3 morceaux : fendue dans le sens du fil (deux lattes, 36 % des cases), rompue en travers (deux moitiés, 20 %) ou les deux (une latte entière et une latte rompue, 44 %). Les bords sont déchiquetés, irréguliers, avec une ou deux longues échardes ; entre les morceaux des fibres du bois pendent, s'étirent et cèdent ; de la sciure (9 grains, trois tons) et 3 éclats dans la couleur du bloc partent de la cassure. Les morceaux basculent et tombent par-dessus la grille, en s'estompant. De case en case : le décalage de la ligne et une cassure propre à chaque case et à chaque coup. L'allumage (la planche qui tressaille, la fente de CSS) ne change pas.

Coût. Le premier essai copiait le sprite de la planche, découpé du contour de chaque morceau et tourné : 317 ms de médiane à 4 lignes contre 167 à 183 pour l'ancien effet (267 ms sans la rotation, 200 à 217 sans clip ni rotation). Même une copie de la seule boîte du morceau, avec ou sans clip, sans lissage, ne changeait rien : la rotation d'une image coûte en rendu logiciel, comme BS96 l'avait vu. Les morceaux sont donc tracés (sommets tournés à la main, comme le Verre en BS100) : remplis des trois teintes du bois (le dégradé de style.css recalculé en sRGB : la planche de sprites ne se lit pas, son canvas est marqué « pollué »), avec leurs veines coupées au contour, leur contour et le bois frais des cassures. La rotation revient donc à bas prix.

Les remplissages et les traits un par morceau coûtaient encore 30 ms par image (`micro-effet-pose.mjs`, 40 cases, CPU x1) contre 11 pour l'ancien effet ; sommets placés à la main et un tracé par case et par trait (un remplissage par teinte, veines, contours, bois frais) : 17 ms.

Coût, même banc que BS96 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 3 essais, ancien et nouveau rendu mesurés l'un après l'autre sur le même poste, trois séries), plus longue image / médiane en ms (images > 33 ms) ; le bruit d'une mesure est d'environ ± 50 ms :

| Scénario | Avant | Après |
| --- | --- | --- |
| 1 ligne | 99 à 167 / 67 à 117 | 117 / 83 |
| 4 lignes | 200 à 283 / 167 à 200 | 217 à 250 / 200 |

Pas de nouveau calage. Captures : `pistes/captures/bs104-bois-ligne.png` et `bs104-bois-colonne.png` (60 à 1150 ms). L'ancien rendu (case d'essai éteinte, animation CSS du DOM : copeaux qui s'envolent) n'est pas refait : son CSS est partagé avec block-slid, et une cassure tirée au hasard demande des éléments en plus.

Aspect au repos, décidé le 07/12/2026 : aucune des quatre propositions (`bs104-planche-grille.png`, `bs104-planche-main.png`, pistes `bs104-a` à `bs104-d` : non retenues, gardées pour mémoire) mais un bois naturel d'après la photo de l'utilisateur (une planche de bois brut beige miel, fil en flammes et arches emboîtées, cernes autour des nœuds, fente naturelle). Constat qui l'explique : en block-pose les blocs n'ont ni `data-couleur` ni largeur autre que 1, donc le Bois de BS52 montrait *le même morceau de planche sur chaque bloc*, un tampon répété, ce qui ne ressemble pas à du bois.

- Le fil (`tools/bois-veines.mjs`, 36 Ko dans style.css) : une bande de dix cases de bois, chacune différente (arches emboîtées, deux flammes, flammes inversées, nœuds à cernes concentriques, fentes avec leur bord éclairé). Dans block-slid, chaque largeur et chaque couleur en montre un autre morceau, comme avant. Dans block-pose, un bloc a 5 aspects (`VARIANTES`, `src/pose/sprites.js`), choisis d'après sa case (`(ligne + 2 × col) % 5` : aucune case n'a la même variante que sa voisine en ligne, en colonne ou en diagonale), chacun étant l'image d'une case seule (pose.css, 18 Ko ; la bande entière à chaque bloc faisait passer la planche de 0,95 à 5,6 s à CPU x6).
- La couleur de la pièce est de la lasure : sa couleur (mêlée de blanc) *multiplie* le bois miel (`background-blend-mode: multiply`), le fil se voit donc en entier à travers la peinture, ce que le lavis à 52 % de BS52 cachait. Les 20 couleurs de la palette restent distinctes (`bs104-aspect-bois.png`, à gauche).
- Le DOM et la grille dessinée montrent le même Bois (le même CSS photographié) ; les pièces de la main et les boutons sont identiques au pixel, dans la grille 17 % des pixels diffèrent de plus de 8 (1,7 % de plus de 40) comme avant le changement, des écarts de l'ordre du pixel aux bords des cases. Les morceaux de l'effacement (tracés) reprennent les teintes de ce dégradé, recalculées (`teintesDe`, `src/pose/effet-bois.js`).
- La planche de sprites du Bois : 5 aspects × 21 teintes + les morceaux, 111 sprites (69 avant), 1470×7308 px (1470×4536). Sa photographie, refaite quand le style, la taille de case ou la densité changent : 245 ms sur le PC, 2,1 s à CPU x6 (0,95 s avant) ; `micro-planche-pose.mjs` la mesure. Le Bois seul est concerné, les autres styles n'ont qu'un aspect et la même planche qu'avant. La grille du DOM s'affiche (avec le même aspect) tant que la planche n'est pas prête.
- Le glisser et la dernière pose (`glisse-fluide-pose.mjs`, `pose-rendu-pose.mjs` `fin`, CPU x6) ne bougent pas au-delà du bruit (retard max au milieu 107 ms contre 47, ligne 159 contre 135, `fin` 350 contre 317).

La teinte « bois naturel » (`BOIS_NATUREL`, `src/pose/couleurs.js`) : id `bois-naturel`, valeur `#ffffff`, c'est-à-dire une lasure incolore, qui laisse le bois miel tel quel (`bs104-aspect-bois.png`, à droite : `NATUREL=1 node pose-rendu-pose.mjs <dépôt> bois ligne1`, une case sur quatre de la grille et la première pièce de la main). Elle est hors de la palette, hors de la liste de choix et hors du tirage : le jeu ne la tire jamais, seul le rendu du Bois la connaît (son sprite n'est photographié que pour le Bois). Pour qu'on la tire il faut décider :
1. La palette (`PALETTE`, 20 couleurs) : une 21e entrée. Ses `nom` et `valeur` valent dans tous les styles : le blanc de la lasure incolore ne dit rien pour les autres matériaux, qui demanderaient un beige miel à eux (une valeur par style, ou un rendu spécial comme celui du Bois).
2. La liste de choix des réglages (`LISTE`, 22 entrées : 20 unies et deux spéciales, aux rangs 5 et 11) : 23 entrées. Une grille entièrement vidée passe à l'entrée suivante, dans l'ordre la première fois (le premier tour : 22 grilles, 23 avec elle), puis au hasard ; l'état gardé d'une partie est `{ entree, avances }`, un rang de la liste. Ajouter l'entrée à la fin garde le sens des parties déjà sauvegardées, l'insérer plus tôt décalerait leurs couleurs. Les modes « une couleur par pièce » (tirage sans remise parmi la palette) et « couleurs mélangées » tirent dans la palette : ils la tireraient dans tous les styles.
3. Le tirage des couleurs a son hasard à part de celui des pièces (`hasardCouleurs`) : les pièces tirées ne changeraient pas, mais pour une même partie la suite des couleurs, si.
4. La lisibilité : le bois naturel est beige miel comme les cases vides du décor du Bois ; il s'en distingue par son fil et son liseré (voir la capture), moins nettement que les autres couleurs. Les tests de la palette (couleurs bien distinctes, lisibles sous un fond rose) auraient à le dire.
5. Les autres styles : il faudrait lui dessiner un aspect dans chacun (un bloc non peint de laine, de béton, de verre...) : c'est l'idée « bois naturel pour les autres matériaux », à décider plus tard.

# BS106 : la Laine se détricote en zigzag, sans gros fil au départ

Retour du 07/12/2026 sur BS99. Le « gros machin au milieu de la ligne » était le fil retordu de l'allumage (BS96, d'après le CSS) : il est supprimé, l'allumage de la Laine n'est plus que le bloc au repos (`morceaux: []`, les sprites `fil` et `filV` ne sont plus photographiés). L'effacement ne défait plus les couches toutes ensemble avec un décalage : un seul fil défait la première couche de toute la ligne d'un bout à l'autre (de la droite vers la gauche, du bas vers le haut en colonne), fait demi-tour, défait la suivante en sens inverse, et ainsi de suite (`RANGS` passes l'une après l'autre, `BALAYAGE = 0,82` de la durée, `VIE = 0,16` pour qu'un bout de fil s'éteigne). Le fil se raccorde d'une couche à la suivante au bout de la ligne.

`RANGS` passe de 10 à 5, un par rang de mailles du dessin : à la durée de BS98 (1,3 s d'effacement à « Normal »), 10 passes de 0,13 s ne se suivent pas à l'œil, 5 passes durent 0,21 s chacune. Garder 10 couches demanderait environ 2,6 s d'effacement (0,21 s par passe) ; non fait, la durée de BS98 est gardée.

Mesure, même banc que BS99 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 5 essais), plus longue image / médiane en ms : 1 ligne 133/83, 4 lignes 217/167 (BS99 : 133/83 et 183/167, bruit d'environ ± 50 ms). Pas de nouveau calage. Captures : `captures/bs106-laine-ligne.png` (la ligne à 100, 230, 440, 650, 880 et 1150 ms de l'effacement) et `bs106-laine-colonne.png` (mêmes instants, en deux colonnes).

# BS107 : la Laine tire un vrai fil continu hors de la grille

Retour du 07/12/2026 sur BS106 : le fil défait ressemblait à une gerbe de poussière qui s'évapore (des points par maille qui s'éteignaient en trois tiers d'opacité). Il est remplacé par **un fil par ligne, continu et opaque**, de l'épaisseur d'une maille (80 % d'un rang) et de la couleur de la pièce :

- Il reste attaché au point où la passe défait les mailles (la limite exacte entre mailles défaites et mailles du dessin, au rang de la passe), monte en une courbe au-dessus de la ligne (d'autant plus haut que la ligne est longue, au plus 0,9 côté de case) et sort par le bout d'où la première passe est partie (à droite d'une ligne, en bas d'une colonne), où il s'enroule en **pelote** (rayon 0,3 côté de case à la fin, qui grossit avec la racine des mailles défaites). Sur un téléphone la pelote d'une ligne est à moitié sous le bord de l'écran : le fil sort de l'écran.
- Frisures : une ondulation de 0,42 côté de case, plus marquée près du bout libre (les mailles viennent de se défaire). Elles glissent vers la pelote à 7 côtés de case par seconde, comme un fil tiré (suivre la maille défaite à 60 côtés par seconde les rendrait illisibles, image après image). Torsion : de petits traits en biais qui glissent avec lui ; ombre dessous, reflet dessus (le fil se voit sur un tricot de la même couleur). Plus de grains, de traînée ni de fondu : l'opacité est de 1 du début à la fin.
- À la fin des passes (80 % de la durée), le bout libre est tiré jusqu'à la pelote (`RETRAIT`, 7 % de la durée), qui roule alors hors de la grille (vers l'extérieur de la ligne, 1,6 côté de case, de plus en plus vite) pendant le reste.
- Une seule case de la ligne trace son fil : le fil est calculé d'après la place de la case dans sa ligne, et la liste `c.apres` d'une image retient les lignes déjà demandées. Un croisement de lignes et de colonnes garde le fil de chacune (la colonne n'a plus besoin de sa case de croisement).
- Gardé tel quel : le zigzag rang par rang (BS106), pas de trait au départ, la durée de BS98 (`BALAYAGE` passe de 0,82 à 0,8 pour laisser place au retrait), ligne et colonne.

Mesure, même banc que BS99 et BS106 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 5 essais), plus longue image / médiane en ms :

| Scénario | BS106 | BS107 |
| --- | --- | --- |
| 1 ligne | 133 / 83 | 117 / 83 |
| 4 lignes | 217 / 167 | 200 / 167 |

Pas de nouveau calage. Captures : `captures/bs107-laine-ligne.png` (la ligne à 100, 300, 500, 700, 900, 1050, 1120 et 1220 ms de l'effacement, de gauche à droite puis de haut en bas) et `bs107-laine-colonne.png` (mêmes instants).

# BS105 : le Bonbon à rubans enroulés

Aspect au repos, décidé le 07/12/2026 (planche de trois propositions, `pistes/captures/bs105-planche-grille.png` et `bs105-planche-main.png` ; pistes `bs105-a` à `bs105-c`, injectables par `PISTE=`) : la torsade à rubans larges (A). Un bonbon aux rubans enroulés autour d'un centre pincé, d'après les photos de l'utilisateur ; B (spirale de sucette à filets fins) et C (intermédiaire) ne sont pas retenues, gardées pour mémoire.

- Le dessin : `tools/bonbon-rubans.mjs` (`node tools/bonbon-rubans.mjs --maj` réécrit la règle de `src/pose/pose.css` entre `/*rubans-bonbon*/` et `/*fin-rubans-bonbon*/`). Un SVG, sans filtre : 3 périodes de 5 rubans (blanc large, vert, blanc fin, jaune, blanc fin) répétées par rotation, bords adoucis par trois tracés de moins en moins transparents. Le fond de la case est la couleur de la pièce (`--c1`) : c'est la dominante ; les rubans en laissent voir de moins en moins en s'enroulant vers le bord, et le reflet et l'ombre du bonbon sont gardés. Block-pose seulement : block-slid garde son bonbon gélifié (style.css).
- Les petites pièces de la main reprennent le même dessin (rondes, comme avant). Les sprites de la grille dessinée en sont photographiés avec le CSS du jeu : le repos y est le même qu'en éléments, un peu plus doux (la photographie de la planche adoucit tout, déjà vrai de l'ancien Bonbon : 12 000 pixels de plus de 32 d'écart avant, 43 000 après sur la grille entière).
- L'effacement de BS103 est gardé : le sirop et les filets prennent la dominante du bonbon (`--c1`, la couleur de la pièce à 80 % et 20 % de blanc), non la couleur brute de la palette. Captures : `pistes/captures/bs105-bonbon-ligne.png` et `bs105-bonbon-colonne.png` (150 à 1350 ms).

Coût, même banc que BS96 (`GRILLE=1 RATE=6`, 412x800, niveau 1, 3 essais, ancien et nouveau mesurés l'un après l'autre sur le même poste), plus longue image / médiane en ms (images > 33 ms, > 100 ms) ; bruit d'environ ± 50 ms :

| Scénario | Avant | Après |
| --- | --- | --- |
| pose simple | 83/83 (1, 0) | 67/50 (1, 0) |
| 4 lignes | 350/217 (20, 6) | 300/250 (22, 6) |

Pas de nouveau calage. La photographie de la planche du Bonbon (`micro-planche-pose.mjs`, CPU x6) passe de 438 à 849 ms de médiane (une fois au chargement ou au changement de style, comme celle du Bois).
