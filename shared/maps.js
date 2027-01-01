// The maps of the game, all compiled from the same zones (maps/src/<zone>.map), so a fix to a building reaches them all.
// zones: files used. drop: entity classes left out of some zones, and groups of walls left out of all. stroll: open world without rounds, everyone can walk around.
// fine: its light was computed by Blender, and what is seen from where is known (npm run light, npm run sight).
// aile-b, fosse: the north-east wing is a front with nothing behind it in a match, and leads to the lab on the campus walk.
// ciel-est: the sky to the east, which that wing goes through on the campus walk.
// poly-fermee (a group of residence-2), poly: the party hall is a white box in a match, and one goes in on the campus walk.
// portes-fixes, portes: the swing doors of the school stay as they are in a match, and open on the campus walk.
const SCHOOL = ['salles', 'ailes-est', 'ailes-ouest', 'amphis', 'bibliotheque', 'cafeteria', 'gymnase', 'hall-bleu', 'hall-est', 'entree-nord', 'janet', 'ru', 'muscu-td', 'facades'];

export const MAPS = {
  ecole: { name: 'École', about: 'Match dans les couloirs, le gymnase et les amphis', file: 'de_supelec', zones: [...SCHOOL, 'aile-b', 'exterieur', 'ciel-est', 'porte-fermee', 'portes-fixes'] },
  residences: { name: 'Résidences', about: 'Match entre les résidences et le bois', file: 'residences', zones: ['exterieur', 'ciel-est', 'match-residences', 'residence-1', 'residence-2', 'sport'] },
  campus: {
    name: 'Campus entier (balade)', about: 'Tout est ouvert, sans manches ni bombe', file: 'campus', stroll: true, fine: true,
    zones: [...SCHOOL, 'fosse', 'exterieur', 'porte-ouverte', 'portes', 'residence-1', 'residence-2', 'sport', 'poly', 'balade'],
    drop: { zones: SCHOOL, classes: ['func_bomb_target', 'info_player_start', 'info_player_deathmatch'], groups: ['poly-fermee'] },
  },
  rennes: { name: 'Campus de Rennes (balade)', about: 'Le campus de Supélec à Cesson-Sévigné', file: 'rennes', stroll: true, fine: true, zones: ['rennes'] },
};
export const DEFAULT_MAP = 'ecole';
