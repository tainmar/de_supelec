---
title: Mini-jeu de référence : le relais, « Trophée Ricard »
status: blocked
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
files: client/games/relais/, crates/
---

Bloqué seulement par `mini-game-interface` : la mécanique et le nom sont choisis. Dans le jeu, le relais s'appelle **« Trophée Ricard »** et se joue au tempo (mécanique B).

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
