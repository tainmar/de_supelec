---
title: Mini-jeu de référence : le relais, « Trophée Ricard »
status: done
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
files: client/games/relais/, crates/relay/, crates/relay-server/, crates/play-server/, maps/src/poly.map, maps/campus.paths.json, tools/check/scenarios.mjs
merged: 2026-12-31 23:21
---

La mécanique et le nom sont choisis. Dans le jeu, le relais s'appelle **« Trophée Ricard »** et se joue au tempo (mécanique B).

## What the player will see

Deux équipes de trois, deux verres par joueur. J1 boit un verre, J2 un verre, J3 ses deux verres, J2 son deuxième, J1 son deuxième. La première équipe qui a fini gagne. Personnages adultes, ton du campus. Le nom du trophée est le seul vrai nom de marque : ni logo, ni étiquette, ni bouteille copiée.

## Les trois mécaniques

**A. La pente.** On garde le pouce appuyé et on incline le verre en le glissant vers le haut. Plus il penche, plus il se vide vite ; trop, ça déborde et il faut attendre que la mousse retombe. On lâche pile quand il est vide : le verre claque sur la table et le suivant part aussitôt. Lâcher trop tôt laisse un fond à finir, trop tard fait perdre du temps. Geste continu, tout en dosage.

**B. Le tempo.** La salle tape dans ses mains. Une gorgée par appui, sur le temps : bien calée, elle est grande ; à côté, elle est petite. Six gorgées par verre, et le tempo accélère à chaque relais. Sur la dernière, on balaie vers le coéquipier, toujours en rythme : un passage calé garde l'élan de toute l'équipe, un passage raté remet le tempo à zéro. Un cercle qui se referme montre le temps, pour jouer sans le son.

**C. Le témoin.** Celui qui boit va à sa vitesse, et tout se joue au passage. Le pouce gauche le fait accélérer par à-coups, le pouce droit prépare le suivant : il lève la main, prend son élan, et doit saisir son verre à l'instant où l'autre repose le sien. Trop tôt, faux départ : verre reposé, une seconde perdue. Trop tard, l'élan retombe. Cinq passages par course, donc cinq moments de tension.

**Choix : B.** C'est la seule qui mêle le rythme et le passage de relais dans un même geste. Elle se comprend en dix secondes, se joue d'un pouce, fait du bruit et de l'ambiance à regarder, et l'adversaire se règle d'un seul nombre, sa précision. À surveiller : le retard du son sur téléphone, d'où le cercle et une marge d'un dixième de seconde.

## Done when

- La mécanique est choisie : B, le tempo.
- L'écran, le bouton et l'annonce disent « Trophée Ricard ».
- Tutoriel de moins de 15 secondes, en jouant. Adversaire à trois niveaux. Sons, animations, retours visuels, revanche en un appui.
- Une partie dure de 40 à 70 secondes ; le serveur décide du résultat si d'autres personnes jouent.
- Contrôles testés à deux pouces sur un écran de 844 × 390 et de 915 × 412.
- Le contrôle qualité donne au moins 4 partout : c'est le modèle des suivants.

## Where it stands

30 décembre 2026 : trois mécaniques proposées ; JustinPar choisit **B, le tempo**, et garde le nom que les élèves connaissent, **« Trophée Ricard »**, plutôt qu'une marque inventée.

30 décembre 2026, plus tard : écrit, à faire relire et contrôler. JustinPar a précisé le vrai jeu, et c'est celui qui se joue : les deux équipes se font face, chacun a ses deux verres pleins devant lui, et **c'est le verre reposé sur la table qui donne le départ au suivant**.

**Le jeu.** `/?game=relais`, ou « Faire un relais » devant la table. Un tutoriel de douze secondes la première fois, une course de 40 à 70 secondes, trois niveaux (1A, 2A, 3A), la revanche en un appui, le lien pour inviter, et une quête, « Gagner le Trophée Ricard ». Seul, on boit pour trois ; à deux ou trois du même côté, on se relaie et l'écran dit à qui c'est. Le code est dans `client/games/relais/` (le mode d'emploi est dans `client/games/README.md`), les règles dans `crates/relay/`, les tables dans `crates/relay-server/`.

**La place.** La table est dans la coopé, entre les banquettes et le bar : c'est là que ça se jouait. Dans l'image, le bar est derrière notre équipe. `PLACE` dans `client/games/relais/index.js`. La table et son style ne sont chargés que quand on s'en approche, pour ne pas alourdir l'arrivée. Elle est solide, comme les autres : un bloc invisible dans `maps/src/poly.map`, et les élèves en font le tour.

**Changé par rapport au dessin de départ.** Les verres vides sont reposés debout, pas retournés ; seul le dernier finit sur la tête. Qui lit la fin d'une course n'est plus pris pour un absent : le serveur attend 30 secondes avant de croire quelqu'un parti, sinon « Revanche » partait sans lui. Les ordinateurs sont toujours des élèves, jamais des profs.

**Vérifié.** Les scénarios `relais` (le tutoriel, une course entière au doigt, la fin sur six tailles d'écran, la revanche, le retour sur le campus), `duel` (deux téléphones l'un contre l'autre, même score sur les deux écrans, l'un s'en va) et `games` ; `test/relais.test.mjs` fait courir deux pages contre le vrai serveur sur un réseau lent. Joué en temps réel à quatre, téléphones et clavier, dont un arrivé pendant la course. Par le lien, six visages différents en moins de deux secondes sur l'ordinateur. La vue la plus chargée du jeu : 117 dessins et 211 000 triangles en qualité moyenne.

**31 décembre 2026, relu par le contrôle qualité, refusé puis réparé.** Le cercle se fermait aux pieds de celui qui boit, à moitié hors de l'écran : `Person` avait reçu entre-temps un `tall` qui n'est pas la même chose. Le scénario `relais` vérifie maintenant à chaque gorgée que le cercle est entier et sur la bouche, sur quatre tailles d'écran couché ; il échoue avec l'ancien code. Aussi : une gorgée à côté dit de quel côté (« Un peu tôt », « Trop tard »), et le panneau de fin le redit à qui se trompe toujours dans le même sens ; celui qui n'a pas fini son verre le repose, il ne flotte plus ; dormir ne rapporte plus que 2,8 verres contre les 1A, moins que taper mal (3,7) ; la demande de revanche se voit chez l'autre, avec le compte à rebours ; en cas de victoire, le panneau laisse voir le verre sur la tête. Tenu debout, le téléphone demande à être tourné, comme pour tous les jeux.

**Relu trois fois de plus, puis accepté.** Le verre du gagnant ne s'enfonce plus dans sa tête quand il saute, le mot de chaque gorgée a sa place, et qui n'a pas touché l'écran s'entend dire de le faire. La quête menait encore à la cafétéria, où la table était d'abord : elle mène à la coopé, et un test compare les deux.

**Pas vérifié.** Un vrai téléphone, et le son avec une oreille humaine : les claps sont mesurés à 8 ms près sur l'ordinateur, mais des écouteurs Bluetooth ajoutent leur retard et seul le cercle le compense.

**Ce qui manque.** Ceux qui passent voient la table, pas la course des autres. La basse qualité dessine le même public que la moyenne.

## Proof

- [Le tutoriel, un passage de relais, la victoire et le panneau de fin](img/trophee-ricard.webp), sur un écran de téléphone.
- `node tools/check/index.mjs --gpu --against origin/dev` : 57 étapes sur 57, aucun budget relevé. La course demande 76 dessins et 98 000 triangles ; la page, 219 fichiers à l'arrivée pour 220 permis.
- Règles : `crates/relay/src/tests.rs`, `crates/relay-server/src/tests.rs`. Page : `test/relais.test.mjs`. Scénarios : `relais`, `duel`, `games`.
