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
