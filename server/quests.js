// What the server decides about the quests: the exams and their grades, and who deserves the victory of a match.
// Kept apart from the rooms, which only call these functions. Nothing is stored here: see shared/quests.js.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { EXAM_QUESTIONS, EXAM_POINTS, passed } from '../shared/quests.js';
import { inAmphi } from '../shared/places.js';

// Of each subject: [question, right answer, three wrong ones, explanation]. Never sent as is, nor served over HTTP.
export const POOLS = JSON.parse(fs.readFileSync(new URL('./exams.json', import.meta.url)));

export const ROUNDS_TO_WIN = 8; // rounds to have played in the winning team

function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(0, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// Hands a sheet to the player, in place of the one they had. The answers stay in p.sheet.
export function startExam(p, subject, world) {
  if (typeof subject !== 'string' || !Object.hasOwn(POOLS, subject)) return { t: 'exam', no: 'unknown' };
  if (!inAmphi(world, p.sim)) return { t: 'exam', s: subject, no: 'place' };
  const q = [], right = [], why = [];
  for (const [question, answer, a, b, c, reason] of shuffled(POOLS[subject]).slice(0, EXAM_QUESTIONS)) {
    const choices = shuffled([answer, a, b, c]);
    q.push({ q: question, c: choices });
    right.push(choices.indexOf(answer));
    why.push(reason);
  }
  p.sheet = { subject, right, why };
  return { t: 'exam', s: subject, q };
}

// answers: the index of a choice for each question, anything else for a blank. A sheet is graded once. Null without a sheet.
export function gradeExam(p, answers) {
  const { sheet } = p;
  if (!sheet || !Array.isArray(answers)) return null;
  p.sheet = null;
  const g = sheet.right.filter((r, i) => answers[i] === r).length * EXAM_POINTS;
  return { t: 'grade', s: sheet.subject, g, ok: passed(g), r: sheet.right, w: sheet.why };
}

// At the end of each round: it counts for those who had someone in front of them, there and not away.
export function countRound(players) {
  for (const p of players) if (p.team && players.some((o) => o.team && o.team !== p.team && !o.away)) p.rounds++;
}

export const deservesWin = (p, winner) => p.team === winner && p.rounds >= ROUNDS_TO_WIN;
