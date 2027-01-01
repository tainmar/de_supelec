---
title: Septième point sur téléphone, le premier appui, les retours de coupure, les passants et leurs vêtements
status: check-utilisateur
priority: P1
domain: gameplay
gpu: no
assignee: tainmar
files: docs/progress/check-7.md
asked: 2027-01-01 12:00
---

## What the player will see

À essayer sur la version en ligne depuis le 1er janvier après-midi. Ce bilan porte sur ce qui est arrivé depuis le sixième point : `first-tap-lost`, `grey-ground-first`, `people-go-round`, `after-a-cut`, `student-cars-finish`, `slab-outline`, `people-leftovers`, `people-last-details` et les barreaux des amphis.

| Essai | Avant | Après |
|---|---|---|
| Toucher « Entrer sur le campus » dès que le bouton apparaît, en 4G faible | l'appui se perdait, et le nom tapé avec | le bouton dit qu'il a entendu, et l'on entre |
| La première image du campus | [un sol gris](img/first-picture.webp) | [le rouge du parvis](img/first-picture.webp), tout de suite |
| Les passants de l'entrée sud et de la cafétéria | ils se traversaient | ils se contournent |
| Une coupure de réseau à la fin d'un match | on ne savait pas qui avait gagné | [on l'apprend en revenant](img/who-won.webp) |
| Le bord de la piste d'athlétisme | [un trait noir](img/slab-outline.webp) | [la pelouse monte jusqu'au bord](img/slab-outline.webp) |
| Les vêtements des étudiants et des cantinières | [des vestes en jean roses, des bottes de la couleur du pantalon](img/people-leftovers.webp) | [chaque chose a sa couleur](img/people-leftovers.webp) |
| Parler à un étudiant | « Élève de 1A », comme les autres | chacun a un prénom et son année |
| Les voisins assis dans un amphi | « Passer un examen », même à côté de quelqu'un | [on leur parle](img/people-last-details-amphi.webp) |
| Les voitures du parking | des formes plus simples, sans poignées ni essuie-glaces | [le A rouge, et trois modèles plus soignés](img/student-cars-finish.webp) |

## Done when

- Les trois questions ont une réponse, avec le modèle du téléphone et la version jouée.
- Les réponses figurent ci-dessous, et chaque défaut signalé a sa tâche.

## Where it stands

1. **L'arrivée** : ouvre le lien sans wifi et touche le bouton dès que tu le vois. Entres-tu du premier coup, et quelque chose change-t-il de couleur sous tes yeux ?
2. **Les passants** : reste une minute à l'entrée sud, puis dans le grand hall. Quelqu'un traverse-t-il quelqu'un d'autre, tourne-t-il de façon bizarre, ou porte-t-il une couleur qui fait tache ?
3. **La mesure** : lance `/?bench=medium` en HTTPS, le téléphone à l'horizontale jusqu'au résultat. Quels sont le modèle du téléphone, la moyenne d'images par seconde et le 1 % le plus lent ?

Les points [quatre](check-4.md), [cinq](check-5.md) et [six](check-6.md) attendent toujours leurs réponses : un seul passage sur le téléphone suffit pour les quatre.

Réponses en attente.
