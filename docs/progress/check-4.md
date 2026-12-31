---
title: Quatrième point sur téléphone, le campus de Rennes et les vues les plus lourdes de Gif
status: check-utilisateur
priority: P1
domain: gameplay
gpu: no
assignee: tainmar
files: docs/progress/check-4.md
asked: 2026-12-31 22:40
---

## What the player will see

À essayer sur la version qui suivra la prochaine mise en ligne de `dev` (commit `40d6667` du 31 décembre ou plus récent). Ce bilan porte sur `rennes-campus` (#147), et sur ce que `dev` a reçu depuis le troisième point : `far-furniture`, `library-views`, `stairs-down`, `rows-less-straight`, `guide-shows-the-way`, `smaller-files`.

| Essai | Avant | Après |
|---|---|---|
| Le téléporteur devant l'entrée sud de Gif, puis Rennes | rien | [dehors](img/rennes-outside.webp), [dedans](img/rennes-inside.webp) |
| Les tables du RU | [alignées au cordeau](img/rows-ru-before.webp) | [un peu de travers](img/rows-ru-after.webp) |
| Descendre un escalier du campus | les pieds en l'air entre deux marches | les pieds sur chaque marche |

Le campus se charge plus vite : un téléphone qui entre et reste vingt secondes reçoit 11,3 Mo au lieu de 12,55, et `crowd-weight` a encore allégé la foule depuis.

## Done when

- Les trois questions ont une réponse, avec le modèle du téléphone et la version jouée.
- Les réponses figurent ci-dessous, et les devinettes de [rennes-campus](rennes-campus.md) sont corrigées ou confirmées.

## Where it stands

1. **Rennes, au pouce** : prends le téléporteur, traverse le parvis couvert, entre dans l'amphi, descends au restaurant, puis reviens à Gif. Est-ce fluide partout, et le bouton du téléporteur tombe-t-il sous le pouce ?
2. **Rennes, en vrai** : qu'est-ce qui est faux ? Le mobilier et les couleurs de la cafétéria, du restaurant, de la bibliothèque, des salles et du hall, l'intérieur du gymnase et la pente entre le parking et le jardin sont devinés. Un souvenir suffit.
3. **La mesure** : lance `/?bench=medium` en HTTPS, le téléphone à l'horizontale jusqu'au résultat. Quels sont le modèle du téléphone, la moyenne d'images par seconde et le 1 % le plus lent ? Elle ne mesure que Gif : pour Rennes, `/?rennes`, et dis si cela saccade.

Réponses en attente.
