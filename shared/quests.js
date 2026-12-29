// The quests: what there is to do, and what the page keeps of it. The server says what was achieved (crates/server/src/quests.rs);
// there are no accounts, so the browser remembers it, and clearing its data starts everything again.
//
// To add one: a line in QUESTS, then the private event { e: 'quest', q: id } from the server when it is achieved.

// The subjects one can sit an exam in, taught to everyone in the first two years around 2010. Questions: crates/server/data/exams.json.
export const EXAMS = {
  maths: 'Mathématiques',
  physique: 'Physique',
  electronique: 'Électronique',
  electrotechnique: 'Électrotechnique',
  informatique: 'Informatique',
  signal: 'Traitement du signal',
  automatique: 'Automatique',
  communications: 'Communications',
};
export const EXAM_QUESTIONS = 10, EXAM_POINTS = 2; // out of 20
export const passed = (grade) => grade > 10;

// steps: { id: title }, each with a grade, for a quest that takes several exams
export const QUESTS = [
  { id: 'cs', title: 'Gagner un match de Counter-Supélec', about: 'Premier à 16 manches, sur le vieux PC du BDE. Il faut avoir joué au moins 8 manches avec les vainqueurs, contre de vrais adversaires.' },
  { id: 'exams', title: 'Valider le tronc commun', about: 'Plus de 10/20 dans chaque matière. Les examens se passent dans les amphis.', steps: EXAMS },
];

// progress: { cs: true, exams: { maths: 14 } }, the best grade of each exam
export function questDone(quest, progress) {
  const got = progress[quest.id];
  return quest.steps ? Object.keys(quest.steps).every((s) => passed(got?.[s] ?? 0)) : got === true;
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
