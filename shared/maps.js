// The maps of the game, all compiled from the same zones (maps/src/<zone>.map), so a fix to a building reaches them all.
// zones: files used. drop: entity classes left out of some zones. stroll: open world without rounds, everyone can walk around.
// portes-fixes, portes: the swing doors of the school stay as they are in a match, and open on the campus walk.
const SCHOOL = ['salles', 'ailes-est', 'ailes-ouest', 'amphis', 'bibliotheque', 'cafeteria', 'gymnase', 'hall-bleu', 'hall-est', 'entree-nord', 'janet', 'ru', 'muscu-td', 'facades'];

export const MAPS = {
  ecole: { name: 'École', about: 'Match dans les couloirs, le gymnase et les amphis', file: 'de_supelec', zones: [...SCHOOL, 'exterieur', 'porte-fermee', 'portes-fixes'] },
  residences: { name: 'Résidences', about: 'Match entre les résidences et le bois', file: 'residences', zones: ['exterieur', 'match-residences', 'residence-1', 'residence-2', 'sport'] },
  campus: {
    name: 'Campus entier (balade)', about: 'Tout est ouvert, sans manches ni bombe', file: 'campus', stroll: true,
    zones: [...SCHOOL, 'exterieur', 'porte-ouverte', 'portes', 'residence-1', 'residence-2', 'sport', 'balade'],
    drop: { zones: SCHOOL, classes: ['func_bomb_target', 'info_player_start', 'info_player_deathmatch'] },
  },
};
export const DEFAULT_MAP = 'ecole';
