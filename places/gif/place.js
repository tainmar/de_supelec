export default {
  "id": "gif",
  "name": "Supélec, Gif-sur-Yvette",
  "space": [-20000, 50000],
  "floors": { "ground": 17, "storey": 220 },
  "sets": {
    "school": ["salles", "ailes-est", "ailes-ouest", "amphis", "bibliotheque", "cafeteria", "gymnase", "hall-bleu", "hall-est", "entree-nord", "janet", "ru", "muscu-td", "facades"]
  },
  "maps": [
    {
      "id": "ecole",
      "name": "École",
      "about": "Match dans les couloirs, le gymnase et les amphis",
      "file": "de_supelec",
      "zones": ["school", "aile-b", "exterieur", "ciel-est", "porte-fermee", "portes-fixes"]
    },
    {
      "id": "residences",
      "name": "Résidences",
      "about": "Match entre les résidences et le bois",
      "file": "residences",
      "zones": ["exterieur", "ciel-est", "match-residences", "residence-1", "residence-2", "sport"]
    },
    {
      "id": "campus",
      "name": "Campus entier (balade)",
      "about": "Tout est ouvert, sans manches ni bombe",
      "file": "campus",
      "stroll": true,
      "fine": true,
      "zones": ["school", "fosse", "exterieur", "porte-ouverte", "portes", "residence-1", "residence-2", "sport", "poly", "nord", "sud", "balade", "rugby"],
      "drop": { "zones": ["school"], "classes": ["func_bomb_target", "info_player_start", "info_player_deathmatch"], "groups": ["poly-fermee", "nord-ferme", "sud-ferme"] }
    }
  ],
  "words": {
    "sign": "GIF",
    "tag": "Le campus de Gif, en ligne, avec ceux qui y sont",
    "enter": "Entrer sur le campus",
    "go": "Rentrer au campus de Gif"
  },
  "gates": [
    { "on": "campus", "to": "rennes", "at": [290, -2600, 70], "yaw": 215, "look": 135 },
    { "on": "campus", "to": "metz", "at": [-192, -2600, 70], "yaw": 325, "look": 45 }
  ],
  "places": [
    ["Entrée nord", 616, 3990, 1746, 4640, 200],
    ["Self du RU", -334, -545, 421, -224, -1e9, 130],
    ["Restaurant U", -334, -1356, 421, -545, -1e9, 130],
    ["Escalier du RU", -800, -1250, -334, -576, -1e9, 130],
    ["Escalier du RU", 421, -1250, 897, -528, -1e9, 130],
    ["Sous-sol", 421, -528, 897, 740, -1e9, 130],
    ["Amphi Janet", -2010, 4100, -236, 5262],
    ["Parvis nord", -1700, 4640, 1960, 6160, 80],
    ["Parvis nord", 616, 3990, 1746, 4640, -1e9, 200],
    ["Parking", -4010, 4880, -1812, 6690],
    ["Gymnase", -570, 1148, 670, 3240],
    ["Salle de muscu", -869, 2336, -630, 3005, -1e9, 130],
    ["Salles de TD", -1489, 2336, -885, 3568, -1e9, 130],
    ["Bibliothèque", -1521, 1344, -576, 3650, 130],
    ["BDE", -1489, 257, -1200, 481, 130],
    ["J2S", -1489, 17, -1200, 241, 130],
    ["BDA", -931, -219, -640, 1, 130],
    ["BDS", -931, 17, -640, 241, 130],
    ["Court-Circuit", -931, 257, -640, 481, 130],
    ["Couloir des assos", -1489, -245, -640, 485, 130],
    ["Forum", 1195, 1243, 1587, 1549, 130],
    ["CESAL", 1195, 2853, 1587, 3158, 130],
    ["Salles est", 1195, 1549, 1587, 3158, 130],
    ["Bureaux", -427, 514, 554, 740, 130],
    ["Hall bleu", -1521, 118, -132, 1344, 130],
    ["Stand pizza", -330, -1070, 425, -795, 130],
    ["Cafétéria", -976, -1375, 992, -245, 130],
    ["Entrée sud", -320, -1860, 418, -1375, 130],
    ["Amphi Ferrié", -1085, -2118, -320, -1375, 130],
    ["Amphi Blondel", 418, -2118, 1180, -1375, 130],
    ["Amphi Mesny", -1875, -2118, -1085, -1080, 130],
    ["Amphi Boucherot", 1180, -2118, 1991, -1080, 130],
    ["Aile ouest", -1856, -1420, -651, 715],
    ["Aile est", 669, -1400, 1626, 490],
    ["Grand hall", 671, 490, 1619, 3997],
    ["Hall nord", -1521, 3240, 671, 4100],
    ["La fosse", 3800, 2916, 4725, 4244],
    ["Sous-sol", -1521, 640, 671, 2336, -1e9, 130],
    ["Galerie du gymnase", -651, 740, 671, 1148, 130],
    ["Cour intérieure", -651, -245, 671, 1148],
    ["Court de tennis", -5560, -4400, -4500, -3450],
    ["Terrain de basket", -6560, -4400, -5860, -3500],
    ["Terrain de sport", -7253, -4929, -2622, -3300],
    ["Résidence A", -7980, 866, -5604, 1870],
    ["Résidence B", -5100, -490, -4196, 1886],
    ["Résidence C", -6620, -2060, -4244, -1150],
    ["Résidence D", -8620, -4750, -7590, -3400],
    ["Terrain de rugby", -12980, -5760, -10420, -1440],
    ["Résidence I", -11672, -3238, -7272, 1722],
    ["Le stu", -5696, 2618, -5168, 2960, 190],
    ["La radio", -5923, 2891, -5507, 3247, 190],
    ["La coopé", -6264, 2850, -5657, 3674, -1e9, 190],
    ["Toilettes", -5207, 2850, -4600, 3682, -1e9, 190],
    ["La poly", -6264, 2680, -4600, 4282],
    ["Parvis", -900, -3300, 1100, -1860]
  ],
  "outlines": [
    ["La coopé", [[-6032, 2850], [-5657, 2850], [-5657, 3300], [-6031, 3674], [-6264, 3450], [-6032, 3218]]],
    ["Toilettes", [[-5207, 2850], [-4832, 2850], [-4832, 3218], [-4600, 3450], [-4832, 3682], [-4832, 3465], [-5127, 3170], [-5207, 3150]]],
    ["Le stu", [[-5507, 2960], [-5696, 2891], [-5432, 2618], [-5168, 2891], [-5357, 2960]]],
    ["La radio", [[-5507, 2960], [-5795, 3247], [-5923, 3119], [-5696, 2891]]]
  ],
  "matches": {
    "ecole": { "shows": [-2600, null], "sites": [["A", 167, 2166], ["B", -1603, -1557]] },
    "residences": { "shows": [-10400, -2600], "sites": [["A", -9288, -1190], ["B", -5420, -830]] }
  },
  "quiet": ["Terrain de sport", "Terrain de rugby"],
  "games": {
    "tennis": { "at": [-4732, -3924, 62.1], "other": -5382 }
  },
  "shut": ["La poly", "La coopé", "Toilettes", "Le stu", "La radio"],
  "area": {
    "box": [-900, -3400, 1100, -900],
    "z": [50, 480],
    "low": 160,
    "faces": [-1110, -3800, 1240, -900],
    "school": -2400,
    "air": [
      [[-10240, -4096, 96], [-4096, -2304, 128], [-2304, 2544, 48], [2544, 3744, 120], [3744, 4752, 48]],
      [[-4096, -2560, 96], [-2560, 4736, 48], [4736, 7136, 150]],
      [[-68, 647, 55]]
    ],
    "reflections": [[624, -928, 206], [-528, -928, 206], [2216, 3848, 189], [36, 3261, 78], [20, 3264, 250], [1175, 4270, 222], [1175, 4440, 125], [60, -2480, 134], [-2900, 5790, 126], [220, -350, 78]],
    "sunny": [[3790, 2906, 4735, 4254, 237, 470], [-10170, -2070, -8410, -320, 60, 63]],
    "sight": { "size": [256, 256, 110], "floor": 10 }
  }
};
