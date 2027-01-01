// The pictures of the clothes, the heaviest ones after the map: a phone closes a page that takes too much memory.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import { ACTS, LOOKS } from '../shared/campus.js';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
// for the shadow under the feet
const paper = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
globalThis.document ??= { createElement: () => ({ getContext: () => paper }) };
const { DefaultLoadingManager } = await import('../vendor/three.module.js');
const { limitTextureSize } = await import('../client/render/materials.js');
DefaultLoadingManager.setURLModifier((url) => 'http://game' + url);

let busy = 0; // files on their way or being decoded, whichever page asked for them
const counted = (work) => async (...a) => { busy++; try { return await work(...a); } finally { busy--; } };

// A page that only counts: which files are decoded, at what height, how many at a time, and what reaches the graphics card.
function page() {
  const decoded = [], sent = [], held = [], asked = [], lost = new Set();
  let now = 0;
  globalThis.fetch = counted(async (address) => {
    const file = new URL(address.url ?? address, 'http://game').pathname;
    await Promise.all(held.filter(([which]) => which.test(file)).map(([, come]) => come));
    asked.push(file.split('/').pop());
    for (const name of lost) if (file.includes(name)) { lost.delete(name); throw new TypeError('Failed to fetch'); }
    const data = fs.readFileSync(new URL('..' + file, import.meta.url));
    return { ok: true, status: 200, blob: async () => file, json: async () => JSON.parse(data), arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.length) };
  });
  globalThis.createImageBitmap = counted(async (file, { resizeHeight = 1024 } = {}) => {
    assert.equal(++now, 1, 'one at a time');
    await new Promise((r) => setTimeout(r, 1));
    now--;
    decoded.push(file.match(/(\w+)\.webp/)[1]);
    return { height: resizeHeight, width: 1.5 * resizeHeight };
  });
  const megabytes = () => sent.reduce((sum, { width, height }) => sum + width * height * 4 * 4 / 3, 0) / 1e6;
  // files that do not come before one says so
  const hold = (which) => { let come; held.push([which, new Promise((r) => { come = r; })]); return () => come(); };
  // lose: the next time each of these files is asked for, the network loses it
  return { decoded, asked, megabytes, hold, lose: (...names) => names.forEach((name) => lost.add(name)), renderer: { initTexture: (t) => sent.push(t.image) } };
}

const later = () => new Promise((r) => setTimeout(r, 30));
// The same, or longer on a computer that does ten other things.
const until = async (there) => { do await later(); while (!there() && performance.now() < 60000); };
// What a page still had to decode would be counted by the next one, which allows one at a time: on a busy computer, its own were refused.
afterEach(async () => { for (let calm = 0; calm < 3;) { await later(); calm = busy ? 0 : calm + 1; } });

test('a phone gets the clothes of everybody before it sees them, scaled down', async () => {
  for (const [size, most] of [[512, 26], [256, 7]]) {
    limitTextureSize(size);
    const { decoded, megabytes, renderer } = page(), players = await import('../client/render/players.js?phone' + size);
    await players.loadPlayers(renderer, { normals: false, teams: [1], looks: ['eleve3'], people: true });
    assert.equal(decoded.length, 7 + 1, 'and where the clothes are');
    assert.equal(decoded[0], 'eleve3', 'the player first');
    assert.ok(decoded.filter((name) => name !== 'regions').every((name) => players.dressed(name)));
    // somebody comes near: one waits a little for their own body, or sees them in the clothes of somebody else
    assert.ok(!players.personReady('prof5', true));
    assert.ok(players.personReady('prof5'), 'in the clothes of somebody else');
    await until(() => players.personReady('prof5', true));
    assert.ok(players.personReady('prof5', true) && players.hasBody('prof5'));
    // the whole campus goes by: with pictures that are not compressed, the phone stops before it has too many
    for (let i = 1; i <= 19; i++) { assert.ok(players.personReady('eleve' + i), 'nobody is missing'); await until(() => players.personReady('eleve' + i, true)); }
    assert.ok(players.personReady('eleve19', true), 'no use waiting for one that will not come');
    assert.equal(decoded.length, 10 + 1);
    assert.ok(megabytes() < most, `${megabytes()} MB`);
  }
});

// People along a line, seen by the camera of a phone. picture(turned): with one's back to them
async function street(people, room = 9) {
  const THREE = await import('../vendor/three.module.js'), { PeopleView, Room } = await import('../client/people.js');
  const view = new PeopleView(new THREE.Scene(), { set() {} }, { room: new Room(room, room), far: 2600, phone: true }), camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 9000);
  view.setRoster(people.map(([model], i) => [i, model, 'Élève']));
  let time = 0;
  const picture = (turned = false) => {
    time += 1000 / 60;
    camera.position.set(0, 64, 0); camera.lookAt(turned ? -900 : 900, 64, 0); camera.updateMatrixWorld();
    view.news(time, people.map(([, x], i) => [i, x, 0, 0, 0, ACTS.indexOf('idle'), 0]));
    view.update(time, 1 / 60, camera, { traceLine: () => ({ fraction: 1 }) });
  };
  return { view, picture, who: () => [...view.all.values()] };
}

test('on a slow network, nobody is there before their clothes, nor becomes somebody else under one’s eyes', async () => {
  limitTextureSize(512);
  const { renderer, hold } = page(), { loadPlayers, hasBody, dressed, peopleReady } = await import('../client/render/players.js'), { picture, who } = await street([['eleve8', 300], ['eleve9', 360]]);
  let come = hold(/regions/);
  const loaded = loadPlayers(renderer, { normals: false, teams: [1], looks: ['eleve3'], people: true });
  await until(() => hasBody('prof3') && hasBody('etudiant2') && hasBody('eleve3'));
  for (let i = 0; i < 1200; i++) picture(); // 20 seconds
  assert.ok(!peopleReady() && who().every((p) => !p.body), 'nobody without the colours of their clothes');
  come();
  await loaded;
  come = hold(/eleve[89]\./);
  for (let i = 0; i < 300; i++) picture();
  assert.ok(who().every((p) => !p.shown), 'for a while, one waits for their own body');
  await until(() => { for (let i = 0; i < 300; i++) picture(); return who().every((p) => p.shown); });
  const before = who().map((p) => p.body);
  assert.ok(before.every((b) => b.standIn) && before[0].wears !== before[1].wears, 'two who wait do not look the same');
  come();
  await until(() => { picture(); return dressed('eleve8') && dressed('eleve9'); });
  for (let i = 0; i < 300; i++) picture();
  assert.deepEqual(who().map((p) => p.body === before[p.id]), [true, true], 'the same as long as one sees them');
  for (let i = 0; i < 60; i++) picture(true);
  for (let i = 0; i < 60; i++) picture();
  assert.deepEqual(who().map((p) => p.body.wears), ['eleve8', 'eleve9'], 'themselves once one has looked elsewhere');
});

test('while their own bodies are on the way, a crowd is not made of copies of one', async () => {
  limitTextureSize(512);
  const { renderer, hold } = page(), { loadPlayers, hasBody } = await import('../client/render/players.js');
  await loadPlayers(renderer, { normals: false, teams: [1], looks: ['eleve3'], people: true });
  const there = ['etudiant1', 'etudiant2', 'etudiante', ...Array.from({ length: 19 }, (_, i) => `eleve${i + 1}`)].filter(hasBody), most = 2 * there.length;
  const come = hold(/eleve10\./), { picture, who } = await street(Array.from({ length: most + 3 }, (_, i) => ['eleve10', 300 + 20 * i]), most + 3);
  const shown = () => who().filter((p) => p.shown).map((p) => p.body.wears);
  await until(() => { for (let i = 0; i < 300; i++) picture(); return shown().length >= most; });
  for (let i = 0; i < 1200; i++) picture();
  assert.deepEqual(shown().sort(), [...there, ...there].sort(), 'two of each, and the others wait');
  come();
  await until(() => { picture(); return shown().length === most + 3; });
  assert.equal(shown().filter((name) => name === 'eleve10').length, 3, 'then everybody is there');
});

test('what makes people move is asked for again when the network loses it', async () => {
  limitTextureSize(512);
  const { renderer, lose } = page(), { loadPlayers, peopleReady, visitorReady } = await import('../client/render/players.js?lost');
  lose('moves.glb', 'gestures.glb', 'regions.json');
  await loadPlayers(renderer, { normals: false, teams: [], looks: ['eleve3'], people: true });
  assert.ok(peopleReady() && visitorReady('eleve3'));
});

test('a body that does not come leaves its turn to the others', async () => {
  limitTextureSize(512);
  const { renderer, asked, lose } = page(), { hasBody, loadPlayers, personReady } = await import('../client/render/players.js?missing');
  await loadPlayers(renderer, { normals: false, teams: [], looks: ['eleve3'], people: true });
  const missing = ['eleve1.glb', 'eleve2.glb', 'eleve4.glb'], others = ['eleve5', 'eleve6', 'eleve7'];
  lose(...missing);
  const end = performance.now() + 3000;
  await until(() => { for (const name of [...missing.map((f) => f.slice(0, -4)), ...others]) personReady(name, true); return others.every(hasBody) || performance.now() > end; });
  assert.ok(others.every(hasBody), 'the others are there');
  for (const file of missing) assert.equal(asked.filter((f) => f === file).length, 1, file + ' is not asked for again at once');
});

test('on the campus, one’s own body comes first, and the others as one meets them', async () => {
  limitTextureSize(512);
  const { decoded, renderer, hold } = page(), { loadPlayers, visitorReady, hasBody } = await import('../client/render/players.js?campus');
  assert.ok(!visitorReady('eleve3'), 'nothing there yet');
  await loadPlayers(renderer, { normals: false, teams: [], looks: ['eleve3'], people: true });
  assert.deepEqual([...decoded].sort(), ['eleve3', 'regions'], 'no use waiting for anybody else');
  assert.ok(visitorReady('eleve3'));
  const come = hold(/prof[56]\./);
  assert.ok(!visitorReady('prof5') && !visitorReady('prof6'), 'one waits for their own bodies');
  assert.ok(!visitorReady('prof5', 0), 'nobody of their age to stand in for them');
  await until(() => visitorReady('prof5', 0));
  assert.ok(hasBody('prof1') && !hasBody('prof5'), 'then there is');
  come();
  await until(() => visitorReady('prof5') && visitorReady('prof6'));
  assert.ok(hasBody('prof5') && hasBody('prof6'));
  assert.ok(!hasBody('etudiant1'), 'not needed');
});

test('on a phone, the bodies of people in the picture come before those of people behind', async () => {
  limitTextureSize(512);
  const { renderer } = page(), { loadPlayers, hasBody } = await import('../client/render/players.js');
  await loadPlayers(renderer, { normals: false, teams: [1], looks: ['eleve3'], people: true });
  const people = [['eleve8', 500], ['eleve9', 540], ['eleve10', 580], ['eleve11', -200], ['eleve12', -240], ['eleve13', -280]];
  const { picture } = await street(people);
  await until(() => { picture(); return hasBody('eleve8') && hasBody('eleve9') && hasBody('eleve10'); });
  assert.deepEqual(people.map(([model]) => model).filter(hasBody), ['eleve8', 'eleve9', 'eleve10'], 'though the others are nearer');
});

test('a computer only gets the clothes of those it is about to see, at full size', async () => {
  limitTextureSize(Infinity);
  const { decoded, megabytes, renderer } = page(), { dressed, loadPlayers, personReady, playersReady, visitorReady, hasBody } = await import('../client/render/players.js?computer');
  await loadPlayers(renderer, { teams: [1], looks: ['prof2'], people: true });
  assert.deepEqual(decoded, ['prof2', 'prof2_n', 'regions']);
  assert.ok(['etudiant1', 'prof1', 'etudiante', 'prof2', 'etudiant2', 'prof3'].every((name) => visitorReady(name)));
  assert.ok(!personReady('eleve1', true), 'asked for, not there yet');
  const before = megabytes();
  await until(() => hasBody('eleve1'));
  assert.ok(hasBody('eleve1') && !hasBody('eleve2'), 'only those who are near');
  assert.ok(!personReady('eleve1', true));
  await until(() => personReady('eleve1', true));
  assert.ok(personReady('eleve1', true));
  assert.deepEqual(decoded.slice(3), ['eleve1', 'eleve1_n']);
  assert.ok(megabytes() - before > 16);
  // another visitor: whatever character they have chosen comes too
  for (const [name] of LOOKS) { if (!dressed(name)) await until(() => dressed(name)); assert.ok(dressed(name), name); }
  assert.equal(decoded.length, 1 + 2 * LOOKS.length);
  await loadPlayers(renderer, { teams: [1, 2] }); // a match: everybody at once
  assert.ok(playersReady(2));
  assert.equal(decoded.length, 1 + 2 * (LOOKS.length + 2), 'each of them once');
});
