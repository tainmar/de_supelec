// The quests: what there is to do, and what the page keeps of it. The server says what was achieved (crates/server/src/quests.rs,
// and crates/play-server/src/room.rs for the mini-games); the browser remembers it, and so does the
// server for somebody with a reserved nickname (crates/server/src/results.rs).
//
// To add one: a line in QUESTS, then the private event { e: 'quest', q: id } from the server when it is achieved
// (from a mini-game, which has its own connection: { t: 'quest', q: id }).

import { PLACES } from './places.js';

// Courses everyone took in the first two years around 2010; the README says where each name comes from. Questions: crates/server/data/exams.json.
// The ids are broader than the names, and stay: the grades already obtained are kept under them, here and in the database.
export const EXAMS = {
  maths: 'Probabilités',
  physique: 'Physique quantique',
  electronique: 'Électronique analogique',
  electrotechnique: 'Électrotechnique',
  informatique: 'Fondements de l’informatique',
  signal: 'Signaux et systèmes',
  automatique: 'Automatique',
  communications: 'Signal et communications',
};
export const EXAM_QUESTIONS = 10, EXAM_POINTS = 2; // out of 20
export const passed = (grade) => grade > 10;

// The panel gives one line to each: title, where, and how far one is.
// steps: { id: title }, each with a grade, for a quest that takes several exams; at: the places (shared/places.js) where the plan shows it
export const QUESTS = [
  { id: 'cs', title: 'Gagner un match de Counter-Supélec', where: 'PC du BDE', at: ['BDE'] },
  { id: 'foot', title: 'Gagner un match de foot', where: 'Cratère', at: ['Gymnase'] },
  { id: 'relais', title: 'Gagner le Trophée Ricard', where: 'La coopé', at: ['La coopé'] },
  { id: 'exams', title: 'Valider le tronc commun', where: 'amphis hors Janet', at: ['Amphi Ferrié', 'Amphi Blondel', 'Amphi Mesny', 'Amphi Boucherot'], steps: EXAMS },
];

// progress: { cs: true, exams: { maths: 14 } }, the best grade of each exam
export function questDone(quest, progress) {
  const got = progress[quest.id];
  return quest.steps ? Object.keys(quest.steps).every((s) => passed(got?.[s] ?? 0)) : got === true;
}

// What is left to say at the end of its line: ✓, or 3/8.
export function questState(quest, progress) {
  if (questDone(quest, progress)) return '✓';
  if (!quest.steps) return '–';
  const steps = Object.keys(quest.steps);
  return `${steps.filter((s) => passed(progress[quest.id]?.[s] ?? 0)).length}/${steps.length}`;
}

// Where the quests that are left take place, the nearest place of each: [{ text, x, y }].
export function goalsLeft(progress, { x, y }) {
  return QUESTS.filter((q) => !questDone(q, progress)).map(({ where, at }) => {
    const spots = PLACES.filter(([name]) => at.includes(name)).map(([, x0, y0, x1, y1]) => ({ text: where, x: (x0 + x1) / 2, y: (y0 + y1) / 2 }));
    return spots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
  });
}

// Progress read back from the browser, which may hold anything.
export function cleanProgress(saved) {
  const out = {};
  for (const { id, steps } of QUESTS) {
    const got = saved?.[id];
    if (!steps) { if (got === true) out[id] = true; continue; }
    out[id] = {};
    for (const s of Object.keys(steps)) if (Number.isFinite(got?.[s])) out[id][s] = Math.max(0, Math.min(20, got[s]));
  }
  return out;
}
