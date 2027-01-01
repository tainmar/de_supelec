export default {
  "id": "metz",
  "name": "Supélec, Metz (Technopôle)",
  "space": [-80000, -50000],
  "plan": { "scale": 40, "origin": [-65000, 0] },
  "floors": { "ground": 17, "storey": 168 },
  "maps": [
    {
      "id": "metz",
      "name": "Campus de Metz (balade)",
      "about": "Le campus de Supélec à Metz, au bord du lac",
      "file": "metz",
      "stroll": true,
      "zones": ["metz"]
    }
  ],
  "words": {
    "sign": "METZ",
    "tag": "Le campus de Metz, entre la route et le lac Symphonie",
    "enter": "Entrer sur le campus de Metz",
    "go": "Partir au campus de Metz",
    "welcome": ["Supélec, Metz", "Le téléporteur ramène à Gif"]
  },
  "gates": [
    { "on": "metz", "to": "campus", "at": [-63160, 280, 182], "yaw": 225, "look": 180 }
  ],
  "places": [
    ["Amphi G", -32.4, 23.2, -16.3, 39.9, -1e9, 260],
    ["Bibliothèque", -10.2, 9.3, 4, 21.6, 120],
    ["Bibliothèque", -2.2, 21.6, 4, 27.7, 120],
    ["Salle D021", 22.5, -21.5, 34.7, -9.1, 120],
    ["Salle D027", 4, -15.3, 11.8, -9.4, 120],
    ["Salle E004", -10.2, -21.4, -2.1, -15.3, 120],
    ["Diamant", -10.2, -5.7, 10.1, 5.7, 120],
    ["Accueil", 10.1, 9.3, 16.3, 15.4, 120],
    ["Hall", -10.2, -9.3, 16.3, 9.3, 120],
    ["Couloir", 11.8, -21.5, 22.4, -9.3, 120],
    ["Cafétéria", -26.8, -46.1, -8.3, -21.5, 120],
    ["Grand couloir", -16.3, -21.5, -10.2, 40, 120],
    ["Gymnase", -37.1, -21.5, -16.4, 21.4, -1e9, 120],
    ["Restaurant", -26.8, -46.1, -5.9, -21.5, -1e9, 120],
    ["Restaurant", -16.1, -21.5, -8.3, -8.8, -1e9, 120],
    ["Hall du gymnase", -16.1, -16.6, -6.9, 21.8, -1e9, 120],
    ["Jardin", 16.7, -8.7, 34.1, 8.7],
    ["Parvis", 34.1, -18, 66, 24],
    ["Pelouse", -62, -60, -27.1, 44, -1e9, 120],
    ["Lac Symphonie", -290, -75, -100, 200],
    ["Parking", 3, 20, 130, 150]
  ],
  "area": {
    "box": [-66600, -1900, -63450, 1640],
    "z": [-40, 400],
    "low": 176,
    "faces": [-67000, -2100, -63000, 3400],
    "school": null,
    "air": [
      [[-72000, -66560, 96], [-66560, -63456, 48], [-63456, -60000, 96]],
      [[-4992, -1920, 96], [-1920, 1632, 48], [1632, 5472, 96]],
      [[45, 493, 56]]
    ],
    "sunny": [],
    "soft": true,
    "shade": { "x": [-72600, -58000], "y": [-5200, 6400], "z": 1200 },
    "sight": { "size": [256, 256, 84], "floor": 9 },
    "cells": -37
  }
};
