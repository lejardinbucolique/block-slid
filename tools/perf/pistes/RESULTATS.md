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
