---
title: Premier point : la première minute, le foot, les coupures et les dialogues, en ligne depuis le 30 décembre
status: check-utilisateur
priority: P1
domain: gameplay
gpu: no
assignee: JustinPar
files: docs/progress/hall-cost.md, docs/progress/relay-mini-game.md, docs/progress/mini-game-ideas.md
asked: 2026-12-30 18:00
---

## What the player will see

La version à essayer est le vrai site, qui a reçu les livraisons du 30 (#75) et du 31 décembre (#94). En ligne, en plus des nouveaux graphiques :

- **La première minute** : un élève avec un ballon t'accueille et t'emmène au Cratère.
- **Le foot de Robin** : on garde le ballon, quatre gestes, une jauge de style et un super tir.
- **Les coupures** : plus personne n'est éjecté quand le réseau tombe.
- **Le grand plan** : toute l'école, les quêtes, et on le bouge au doigt.
- **De nouveaux dialogues**, sans fautes, et les réglages du tir dans le menu du match.
- **Une foule variée** : jusqu'à 24 personnes en vue, trente-deux corps, et chacun ses habits. Douze habitués ont un nom, un rôle et une histoire à suivre.
- **Le foot plus beau** : parquet verni, numéros, vraies ombres. Le menu s'ouvre avec le deuxième pouce.
- **Le chat** : un bouton « Envoyer », et le texte reste là si on tape à côté.
- **Dans le match** : les balles marquent les murs, les bouteilles et les gobelets se cassent.
- **Sur téléphone** : plus d'image figée à l'arrivée, un tiers de mémoire en moins pour les meubles, plafonds et béton qui ne brillent plus.

![L'accueil, un but, les réglages du tir, une coupure en plein match](img/check-1.webp)

Avant et après : le [grand plan](img/large-plan.webp), les [réglages du tir](img/fps-settings.webp), les [dix vues du campus](img/new-version-ten-views.webp).

## Done when

- `/?bench=medium` a tourné sur le téléphone, sur le vrai site. À battre : 56,7 images par seconde, et 33,8 pour le 1 % le plus lent. Cette mesure dit aussi si `hall-cost` est terminée.
- Une visite de plus de 75 secondes en 4G, sans wifi : personne n'est éjecté, l'image ne se fige pas.
- Les questions ont une réponse.

## Where it stands

Trois questions :

1. **Le relais** : quelle mécanique, la pente, le tempo ou le témoin ? **Réponse du 30 décembre : le tempo.**
2. **Les mini-jeux** : lesquels des huit de `mini-game-ideas.md`, et dans quel ordre ? Conseil : fléchettes, puis cache-cache géant.
3. **L'image du campus** : la lumière de fin d'après-midi partout, et le désordre (chaises tirées, vestes, sacs), on garde comme ça ?

Déjà connu, inutile de le signaler : le gardien et les tacles au foot (`football-gestures`, pour Robin). Le deuxième point, `check-2`, porte sur le demi-tour à la cafèt’ et sur le menu du foot.
