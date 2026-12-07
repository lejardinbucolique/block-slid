# Mesures de fluidité des styles (BS53)

Chrome headless sur ce poste (`C:/Program Files/Google/Chrome/Application/chrome.exe`), CPU ralenti par `RATE` (4 par défaut).

- `styles-pose.mjs <dépôt> [styles] [largeur] [hauteur]` : block-pose au repos, au glisser et à l'effacement d'une ligne (images, temps de tâche).
- `glisse-trace-pose.mjs <dépôt> [styles] 412 800` : profil de trace du glisser ; `LONG=40` liste les images longues et ce qu'elles font, `CSS="…"` injecte une règle pour essayer une piste.
- `anim-slid.mjs <dépôt> [largeur]` (avec `STYLE=laine`) : block-slid, un coup qui efface une ligne.
- `captures-pose.mjs <dépôt> [styles] 412 800` (avec `SORTIE=<dossier>`) puis `python diff-captures.py <avant> <après> [dossier des écarts]` : captures de block-pose au repos et pendant le glisser, comparées au pixel.

# Fluidité du glisser (BS59)

- `glisse-fluide-pose.mjs <dépôt> [styles] 412 800` : un vrai geste continu (doigt posé sur une pièce de la main, tiré vers la grille, entrée, survol de plusieurs places, pause, puis jusqu'à la place qui complète une ligne). Pour chaque style et chaque scénario (`SCENARIOS=milieu,ligne`), le plus long retard entre un mouvement du doigt et son traitement par la page (la pièce suit le doigt à ce moment-là), l'image la plus longue et le nombre d'images au-dessus de 33 ms. Le retard de base, même sur un geste fluide, est d'environ 35 ms (l'événement attend l'image). `GESTE=3` répète le geste, `PHOTOS=<dossier>` garde une capture au moment de la place qui complète une ligne.
- `marquage-pose.mjs <dépôt> [styles]` : le coût du recalcul de style quand 10 puis 40 blocs passent à « allume » puis « efface ». Sans geste ni trace : sert à essayer une règle (`CSS="…"`).
- `glisse-trace-pose.mjs` : `EFFACE=2500` relâche le doigt sur la ligne à compléter et trace la pose et l'effacement ; `INV=1` compte les invalidations de style ; `PROFIL=1` (avec `EFFACE`) liste le temps propre des fonctions JS ; `MIN=<ms>` règle la durée minimale des sous-événements affichés par `LONG`.
- `PLEINES=<n>` (styles-pose, glisse-trace, glisse-fluide, marquage) : le nombre de lignes déjà pleines sous la ligne à compléter (3 par défaut : 4 lignes d'un coup ; 0 : une seule).

# Fluidité, suite (BS61)

- `glisse-fluide-pose.mjs` : `LONG=<ms>` trace le geste, liste les tâches plus longues que ça avec leur contenu, et le décompte des dessins (combien de fois chaque élément est redessiné, ce que coûtent les images de texture : un décompte qui ne dépend pas de la charge du poste, à préférer aux temps pour comparer deux versions) ; `REPERES=1` donne l'instant du pointerdown et des gros dessins ; `MIN=<ms>` règle le plus petit sous-événement montré.
- `tirage-fin-de-tour-pose.mjs [niveaux] [parties] [poses]` : le coût du tirage de fin de tour sur le PC (pas de navigateur) : le robot du simulateur joue, chaque pose qui renouvelle la main est chronométrée (le plus court de `ESSAIS=3` essais, pour écarter les interruptions d'un poste chargé). Rapporte moyenne, médian, 95e centile, pire cas, la part des renouvellements où le filet remplace la main, et une empreinte de tout ce qui a été tiré : elle ne doit pas changer quand on optimise (test/tirage-reference.json le garde aussi).
- `tirage-fin-de-tour-pose.mjs` (BS63) : le tirage de fin de tour est le scénario ; `EN_JEU=1` le mesure avec la recherche réduite de l'appareil (`REGLAGES_EN_JEU`), sans `EN_JEU` avec la recherche entière des essais. `node tools/scenario-pose.js` donne le même coût niveau par niveau, avec la longueur du scénario et un joueur qui le suit.
- `renouvellement-pose.mjs <dépôt> [styles] 412 800` : le moment où la dernière pièce de la main se pose et où la main suivante arrive, à CPU ralenti, après échauffement du code de tirage (`CHAUFFE=25`). Rapporte le traitement du relâchement (pointerup : pose, tirage, redessin), la tâche et l'image les plus longues ; `LONG=<ms>` liste les tâches longues avec leur contenu, `PROFIL=1` les fonctions JS qui coûtent le plus, `NIVEAU=1` le niveau, `TOURS=6` le nombre de renouvellements.

# Rendu d'une pose (BS91)

- `pose-rendu-pose.mjs <dépôt> [styles] [scénarios] 412 800` : vrai geste au doigt, puis la seconde qui suit le relâchement, pour les scénarios `simple` (pose sans effacement), `ligne1`, `lignes2`, `lignes4` (une, deux, quatre lignes effacées) et `fin` (dernière pièce de la main : la future main arrive). Par style : la plus longue image, les temps de trace (style, mise en page, prépeinture, peinture, rastérisation, décodage, couches, commit, JS), les couches et leur mémoire avant la pose et au plus fort (`LayerTree`), les éléments ajoutés, les éléments avec `will-change`, et les animations créées regroupées par propriétés animées. `NIVEAU=1`, `ESSAIS=2` (le pire essai est rapporté), `DETAIL=1`, `GPU=1`.

# Alléger le dessin des textures (BS92)

`pose-rendu-pose.mjs` essaie des prototypes sans toucher au jeu : `PISTE=<nom[,nom]>` pose par-dessus la page chargée `pistes/<nom>.css` (une feuille de style), `pistes/<nom>.js` (du JS de page) et `pistes/<nom>.mjs` (un crochet côté Node : `avant` tourne sur une page à part avant la partie mesurée, `default` après le chargement). Plusieurs pistes se combinent dans l'ordre donné. `CAPTURE=<dossier>` photographie au lieu de mesurer : le repos, le glisser, l'allumage et l'effacement figés à un instant précis de leurs animations, puis la fin du coup ; `python diff-captures.py <avant> <après>` compare au pixel. Le résultat rapporte aussi la médiane des essais (`méd`) à côté du pire.

Les pistes, voir `pistes/LISEZMOI.md`.

# Grille dessinée (BS94)

`pose-rendu-pose.mjs` : `GRILLE=1` allume la case « Grille dessinée d'un seul bloc » (la grille peinte dans un canvas) et attend que sa planche de sprites soit à l'écran avant de mesurer. Avec `CAPTURE`, `INSTANTS="allume:60,160;efface:40,100"` photographie ces instants-là en temps réel (une case qui attend son délai n'a pas encore commencé), dans les deux modes : l'animation CSS figée à cet instant, ou l'horloge du canvas figée au même instant après le début de l'étape (le canvas des effets porte `data-etape` et `data-debut`). `python diff-captures.py <dom> <grille>` compare.

# Effacements du Métal et du Béton dans la grille dessinée (BS95)

`pose-rendu-pose.mjs` : le scénario `colonne` (une colonne qui se complète, la barre de 4 debout) donne les versions verticales de la soudure du Métal et de la fissure du Béton, que `ligne1` ne montre pas. Les captures se comparent comme en BS94 (`GRILLE=1`, `INSTANTS="allume:60,140,220;efface:30,90,160"`, puis `python diff-captures.py <dom> <grille>`) ; `pistes/captures/bs95-*.png` : le DOM (à gauche) et le canvas (à droite) aux mêmes instants. Les chiffres avant/après sont dans `pistes/RESULTATS.md` (section BS95).

# Effacements de la Laine, du Bois, du Bonbon et du Papier dans la grille dessinée (BS96)

Mêmes outils qu'en BS94 et BS95 (`GRILLE=1`, `INSTANTS=`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs96-*.png` : le CSS (à gauche ou au-dessus) et le canvas aux mêmes instants. Les chiffres avant/après et le Bois sans rotation des copeaux sont dans `pistes/RESULTATS.md` (section BS96). Passer un chemin absolu à `pose-rendu-pose.mjs` (une copie du dépôt avec une constante changée, par exemple `ECHARDES_EN_PLUS = 0`) permet de mesurer une variante sans toucher au dépôt.

# Effacements du Verre, du Néon, de la Gemme et d'Uni dans la grille dessinée (BS97)

Mêmes outils qu'en BS94 à BS96 (`GRILLE=1`, `INSTANTS=`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs97-*.png` : le CSS (à gauche ou au-dessus) et le canvas aux mêmes instants. Les chiffres avant/après, le bilan des onze styles et ce qui diffère du CSS sont dans `pistes/RESULTATS.md` (section BS97).

`valeurs-effets-pose.mjs <dépôt> [styles] [genres] [instants]` (`POSITION=<rang dans la ligne>`, `COLONNE=1`) : compare l'effet à Chrome sans passer par une image. Il pose un bloc d'essai dans la grille de la page, met ses animations en pause à chaque instant (`currentTime`, délai compris), lit l'opacité et la transformation calculées de chaque élément animé (le dessin, son `::after`, le `::before` et le `::after` du bloc), joue le module d'effet sur un contexte qui note la matrice et l'opacité de chaque `drawImage`, et imprime les deux côte à côte (✓ si l'écart est sous 0,6 px, 0,01 d'opacité et 0,01 de matrice). C'est le seul moyen sûr de vérifier un allumage : une capture du CSS pendant l'allumage n'est pas fiable (déjà noté en BS94).

# Le Verre éclate (BS100)

Mêmes outils que BS94 à BS99 (`GRILLE=1`, `INSTANTS="efface:40,150,300,700"`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs100-verre-ligne.png` et `bs100-verre-colonne.png` : le canvas aux mêmes instants. Il n'y a plus de CSS à comparer pour l'effacement (cassure tirée au hasard) ; les chiffres avant/après sont dans `pistes/RESULTATS.md` (section BS100).

# Le Papier se froisse puis tombe (BS102)

Mêmes outils que BS94 à BS100 (`GRILLE=1`, `INSTANTS="efface:60,200,320,450,600,700,800,950"`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs102-papier-ligne.png` et `bs102-papier-colonne.png` : le canvas aux mêmes instants. Plus de CSS à comparer pour l'effacement. Les chiffres avant/après sont dans `pistes/RESULTATS.md` (section BS102).

# Le Bonbon fond et dégouline (BS103)

Mêmes outils que BS94 à BS102 (`GRILLE=1`, `INSTANTS="efface:150,350,550,750,950,1150,1350"`, scénarios `ligne1` et `colonne`). Les trois propositions d'aspect au repos sont des pistes CSS : `CAPTURE=<dossier> INSTANTS="repos:0" PISTE=bs103-a node pose-rendu-pose.mjs <dépôt> bonbon ligne1` (puis `-b`, `-c`), sans `GRILLE`.

# Le Bois se casse (BS104)

Mêmes outils que BS94 à BS103 (`GRILLE=1`, `INSTANTS="efface:60,200,320,450,600,750,950,1150"`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs104-bois-ligne.png` et `bs104-bois-colonne.png` : le canvas aux mêmes instants. Plus de CSS à comparer pour l'effacement. Les chiffres avant/après et le choix de ne pas copier de sprite tourné sont dans `pistes/RESULTATS.md` (section BS104).

`micro-effet-pose.mjs <dépôt> [style] [instants]` : le coût d'un effet seul, sans le jeu autour. 40 cases (quatre lignes) dessinées d'un coup, à six instants de l'effacement, dans un vrai canvas de Chrome sans GPU, le tracé forcé à chaque image ; rend les ms par image (médiane de `REPETITIONS=7` passes) à `RATE` (1 : le PC). Bien plus net que `pose-rendu-pose.mjs` (± 50 ms de bruit) pour comparer deux variantes d'un effet : c'est lui qui a montré que les remplissages et les traits par morceau coûtaient trois fois l'ancien effet entier, et qu'un tracé par case les ramène au même niveau.

Aspect au repos du Bois (décidé le 07/12/2026 : un bois naturel, voir `pistes/RESULTATS.md`) : `tools/bois-veines.mjs` dessine le fil (`node tools/bois-veines.mjs --maj` réécrit l'image de style.css et celles de pose.css, entre leurs marqueurs `/*veines-bois*/` et `/*cellules-bois*/`). `NATUREL=1` (`pose-rendu-pose.mjs`) met du bois naturel (la teinte hors palette) dans la grille et la main ; `micro-planche-pose.mjs <dépôt> [styles]` mesure la photographie de la planche d'un style. `CAPTURE=<dossier> INSTANTS="repos:0" node pose-rendu-pose.mjs <dépôt> bois ligne1` (avec `DPR=2.625`, la densité du téléphone, et `GRILLE=1` pour la grille dessinée) donne l'aspect au repos ; `pistes/captures/bs104-aspect-bois.png` (les 20 couleurs, puis le bois naturel). Les quatre propositions de la planche (`bs104-a` à `bs104-d`, non retenues) restent injectables par `PISTE=` : `pistes/captures/bs104-planche-grille.png` et `bs104-planche-main.png`.

# La Laine se détricote en zigzag (BS106)

Mêmes outils que BS94 à BS104 (`GRILLE=1`, `INSTANTS="efface:100,230,440,650,880,1150"`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs106-laine-ligne.png` et `bs106-laine-colonne.png`. Les chiffres et le choix de 5 couches sont dans `pistes/RESULTATS.md` (section BS106).

# La Laine tire un fil hors de la grille (BS107)

Mêmes outils que BS94 à BS106 (`GRILLE=1`, `INSTANTS="efface:100,300,500,700,900,1050,1120,1220"`, `DPR=2.625`, scénarios `ligne1` et `colonne`) ; `pistes/captures/bs107-laine-ligne.png` et `bs107-laine-colonne.png`. Les chiffres et le choix du fil tiré vers une pelote sont dans `pistes/RESULTATS.md` (section BS107).

# Le Bonbon à rubans enroulés (BS105)

`node tools/bonbon-rubans.mjs --maj` réécrit l'aspect au repos du Bonbon de block-pose (la torsade A, `src/pose/pose.css`, entre les marqueurs `/*rubans-bonbon*/`) ; sans argument il écrit les trois pistes de la planche (`pistes/bs105-a.css` à `bs105-c.css`, injectables par `PISTE=`). `CAPTURE=<dossier> INSTANTS="repos:0" DPR=2.625 node pose-rendu-pose.mjs <dépôt> bonbon ligne1` (avec `GRILLE=1` pour la grille dessinée) donne l'aspect au repos ; les captures de l'effacement dans `pistes/captures/bs105-bonbon-ligne.png` et `-colonne.png`.
