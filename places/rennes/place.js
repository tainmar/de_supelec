export default {
  "id": "rennes",
  "name": "Supélec, Rennes (Cesson-Sévigné)",
  "space": [-50000, -20000],
  "plan": { "scale": 40, "origin": [-30000, -1600] },
  "floors": { "ground": 17, "storey": 168 },
  "maps": [
    {
      "id": "rennes",
      "name": "Campus de Rennes (balade)",
      "about": "Le campus de Supélec à Cesson-Sévigné",
      "file": "rennes",
      "stroll": true,
      "fine": true,
      "zones": ["rennes"]
    }
  ],
  "words": {
    "sign": "RENNES",
    "tag": "Le campus de Rennes, à Cesson-Sévigné, avec ceux qui y sont",
    "enter": "Entrer sur le campus de Rennes",
    "go": "Partir au campus de Rennes",
    "welcome": ["Supélec, Rennes", "Le téléporteur ramène à Gif"]
  },
  "gates": [
    { "on": "rennes", "to": "campus", "at": [-31160, -100, 181], "yaw": 135, "look": 0 }
  ],
  "places": [
    ["Amphi", 14.5, 47, 33, 65.4, -1e9, 260],
    ["Foyer des élèves", 2.8, 49.7, 10.5, 57, 120],
    ["Salle 218", 17.3, 35.6, 24.7, 43.1, 120],
    ["Salle 221", 30.1, 28.5, 37.6, 35.9, 120],
    ["Hall", -18.8, 43.1, 30.3, 65.4, 120],
    ["Sous le hall", -4, 43.1, 30.1, 72, -1e9, 120],
    ["Couloir", 14.2, 65.4, 29.2, 68.4, 120],
    ["Salles de cours", 24.7, 14.8, 37.6, 47, 120],
    ["Couloir", 24.7, 14.8, 37.6, 47, -1e9, 120],
    ["Cafétéria", 10.3, -14, 32.5, 14.9, 120],
    ["Restaurant", 10.3, -14, 32.5, 14.9, -1e9, 120],
    ["Gymnase", -37.4, -22.2, 2.9, -0.2],
    ["Hall du gymnase", -19, -6.4, 10.6, 11.7],
    ["Bibliothèque", -67.6, 9.4, -41.5, 34.8],
    ["Jardin", -17.8, 7.9, 24.7, 49.7],
    ["Parvis", -33.5, 35, -3.8, 62.5],
    ["Parking", -128, 28, -58, 82]
  ],
  "area": {
    "box": [-31400, -260, -28750, 1060],
    "z": [-40, 340],
    "low": 176,
    "faces": [-31700, -1400, -28500, 1300],
    "school": null,
    "air": [
      [[-36000, -33024, 96], [-33024, -28224, 48], [-28224, -26016, 96]],
      [[-5056, -2560, 96], [-2560, 1472, 48], [1472, 5504, 96]],
      [[45, 493, 56]]
    ],
    "sunny": [],
    "soft": true,
    "shade": { "x": [-36000, -23720], "y": [-6720, 5760], "z": 1200 },
    "sight": { "size": [256, 256, 84], "floor": 9 },
    "cells": -37
  }
};
