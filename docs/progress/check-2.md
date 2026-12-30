---
title: Deuxième point sur téléphone, demi-tour à la cafèt’ et menu du foot
status: check-utilisateur
priority: P2
domain: interface
gpu: no
assignee: jeremk
files: docs/progress/check-2.md
asked: 2026-12-30 23:55
---

## What the player will see

À essayer sur `dev` au commit `20ef2d3` du 30 décembre. Ce bilan porte sur les cinq tâches des PR #80, #82, #83, #85 et #89.

| Essai | Avant | Après |
|---|---|---|
| Demi-tour à la cafèt’ en vue subjective | [Les feuilles flottent](img/late-furniture-before.webp) | [Le panneau est là dès la première image](img/late-furniture-after.webp) |
| Même virage avec la caméra derrière soi | [396 585 triangles](img/shoulder-before.webp) | [259 081 triangles](img/shoulder-after.webp) |
| Un pouce sur une commande, l’autre sur le menu | [Le menu reste fermé](img/football-menu-before.webp) | [Le menu s’ouvre](img/football-menu-after.webp) |

Avec la caméra derrière soi, le jeu dessine 35 % de triangles en moins pour une vue presque identique sur un écran simulé de 844 × 390. Le gain en fluidité reste à mesurer.

Le [scénario de la campagne BDE](../campaign.md) propose huit missions. Dès lundi, tu dois choisir entre tenir les scores du blind test du BDA et porter les enceintes de la SONO. Les deux te réclament jeudi juste après la choré. Les missions restent à programmer.

Les [tests automatiques](check-under-load.md) laissent désormais finir un match qui avance lentement sur une machine occupée.

## Done when

- Les deux gestes ont été essayés sur un vrai téléphone et le résultat de la mesure a été relevé.
- Les réponses figurent ci-dessous avec la version jouée.

## Where it stands

1. **À la cafèt’**, sprinte le long des panneaux, puis fais demi-tour deux fois. Les panneaux et les tables restent-ils visibles sans à-coup ?
2. **Au foot** (`/?foot`), garde un pouce sur le joystick ou sur « Tir ». Avec l’autre, ouvre le menu, touche « Reprendre », puis rouvre le menu et choisis « Quitter le match ». Peux-tu repartir à pied sans rester bloqué ?
3. **Après la mise en ligne de cette version**, lance `/?bench=medium` en HTTPS. Garde le téléphone à l’horizontale jusqu’au résultat, environ 45 secondes après le chargement. Quels sont le modèle du téléphone, la moyenne d’images par seconde et le résultat du 1 % le plus lent ?

Réponses en attente. Un [petit bout d’arbre](tree-through-window.md) peut encore apparaître en retard entre deux panneaux. Après une première victoire, [le bandeau de mission](football-mission-banner.md) peut masquer le texte du bouton pour quitter le match.
