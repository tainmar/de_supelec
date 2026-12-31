// The mirror of the weight room, all along its west wall: what it shows, and from where.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// the addresses of the page
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|vendor)\//.test(name) ? new URL('..' + name, import.meta.url).href : name, context) });
globalThis.Path2D ??= class {};
const THREE = await import('../vendor/three.module.js');
const { WorldRenderer, q2t } = await import('../client/render/world.js');
const { PeopleView, Room } = await import('../client/people.js');

// The renderer of the campus, as far as the mirror goes, and a camera at a place of the map
const campus = (open) => Object.assign(Object.create(WorldRenderer.prototype), { mirrorDoor: { angle: open ? -90 : 0 }, gymInMirror: open });
function eye(at, towards) {
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 1, 9000);
  q2t(at, camera.position);
  camera.lookAt(q2t(towards));
  camera.updateMatrixWorld();
  return camera;
}
const box = (from, to) => new THREE.Box3().setFromPoints([q2t(from), q2t(to)]);

test('it is seen from its room, and from the gym through the open door', () => {
  const sees = (open, ...at) => campus(open).seesMirror(eye(at, [-867, 2845, 90]));
  for (const open of [false, true]) {
    assert.ok(sees(open, -740, 2845, 80), 'before it');
    assert.ok(!sees(open, -950, 2845, 80), 'from the corridor behind it');
    assert.ok(!sees(open, -740, 2845, 300), 'from the floor above');
    assert.equal(sees(open, -600, 2100, 80), open, 'from the gym, in line with the door');
    assert.equal(sees(open, 0, 2100, 80), open, 'from the gym, sideways');
    assert.ok(!sees(open, -100, 2332, 80), 'from the gym, along the wall of the door');
    assert.ok(!sees(open, -300, 1300, 80), 'from too far');
    const gym = (...at) => campus(open).seesGym(eye(at, [-867, 2845, 90]));
    assert.equal(gym(-845, 2950, 80), open, 'the gym in it, from the end of the room');
    assert.equal(gym(-740, 2845, 80), open, 'and from the middle: the mirror goes on to the wall of the door');
    assert.ok(!gym(-600, 2100, 80), 'not from the gym');
  }
});

test('it shows what is in its room, and through the open door; not what is behind the walls', () => {
  const shows = (open, from, to) => campus(open).inMirror(box(from, to));
  for (const open of [false, true]) {
    assert.ok(shows(open, [-680, 2700, 17], [-660, 2740, 90]), 'a bench of the room');
    assert.ok(shows(open, [-5000, -4000, -200], [5000, 4000, 900]), 'the walls of the campus, in one piece');
    assert.ok(!shows(open, [-1400, 2700, 17], [-900, 2900, 200]), 'the rooms behind it');
    assert.ok(!shows(open, [-600, 2500, 17], [-300, 2900, 200]), 'the next room');
    assert.ok(!shows(open, [-800, 3100, 17], [-600, 3400, 200]), 'what is north of the room');
    assert.equal(shows(open, [-640, 2000, 17], [-600, 2050, 90]), open, 'a bench of the gym');
    assert.equal(shows(open, [-576, 1041, 16], [669, 3416, 464]), open, 'the lamps of the gym, which go on beyond the room');
    assert.ok(!shows(open, [-860, 1100, 17], [-840, 1200, 200]), 'what is in line with the wall of the mirror');
  }
});

test('its picture leaves out what it cannot show, and everything is as before afterwards', () => {
  const world = campus(false), scene = new THREE.Scene(), part = (name, from, to, visible) => {
    const b = box(from, to), mesh = new THREE.Mesh(new THREE.BoxGeometry(...b.getSize(new THREE.Vector3())).translate(...b.getCenter(new THREE.Vector3())));
    mesh.geometry.computeBoundingSphere();
    return Object.assign(mesh, { name, visible });
  };
  const bench = part('bench', [-680, 2700, 17], [-660, 2740, 90], false), door = part('door', [-690, 2745, 17], [-660, 2750, 90], false), beds = part('beds', [-1400, 2700, 17], [-1300, 2800, 60], false), walls = part('walls', [-1500, 2700, 17], [-1000, 2900, 200], true), self = part('self', [-750, 2840, 17], [-730, 2860, 90], false), [tests, trees] = ['tests', 'trees'].map((name) => part(name, [-680, 2700, 17], [-660, 2740, 90], true));
  Object.assign(world, { group: new THREE.Group().add(bench, door, beds, walls, tests, trees), trees: { group: trees }, shown: [{ mesh: bench }], details: [{ mesh: beds }], doors: [{ hinges: [door] }], walls: [{ mesh: walls }], occlusion: { group: tests }, world: { brushEnts: [{ keys: { targetname: 'muscu' }, angle: 0 }] } });
  world.addMirror();
  world.mirror.visible = true;
  world.reflected = [self];
  scene.add(world.group, self).updateMatrixWorld();
  let drawn;
  const renderer = { xr: {}, shadowMap: {}, state: { buffers: { depth: { setMask() {} } } }, getRenderTarget() {}, setRenderTarget() {}, render: () => { drawn = []; scene.traverseVisible((o) => o.isMesh && drawn.push(o.name)); } };
  world.mirror.onBeforeRender(renderer, scene, eye([-740, 2845, 80], [-867, 2845, 80]));
  assert.deepEqual(drawn, ['bench', 'door', 'self']);
  assert.deepEqual([bench, door, beds, walls, self, tests, trees, world.mirror].map((o) => o.visible), [false, false, false, true, false, true, true, true]);
  assert.equal(world.reflections, 1);
});

test('somebody behind the player is not drawn for them, but shows in the mirror', () => {
  const people = new PeopleView(new THREE.Scene(), null, { room: new Room(8, 8), far: 3000 }), clear = { traceLine: () => ({ fraction: 1 }) }, camera = eye([-815, 2845, 80], [-867, 2845, 80]);
  people.setRoster([[1, 'prof1', 'behind'], [2, 'prof2', 'in the next room']]);
  for (const p of people.all.values()) p.body = { root: new THREE.Group(), do() {}, settle() {}, update() {}, detail() {} };
  people.news(1000, [[1, -695, 2820, 17, 180, 0, 0], [2, -500, 2820, 17, 180, 0, 0]]);
  const [behind, next] = [...people.all.values()].map((p) => p.body.root);
  people.update(1100, 0.016, camera, clear, campus(false));
  assert.deepEqual(people.behind, [behind]);
  assert.ok(!behind.visible && !next.visible);
  assert.equal(behind.position.x, -695);
  people.update(1100, 0.016, camera, clear, null); // the mirror is not on show
  assert.deepEqual(people.behind, []);
  people.update(1100, 0.016, eye([-815, 2845, 80], [-695, 2820, 80]), clear, campus(false));
  assert.deepEqual(people.behind, [], 'drawn already');
  assert.ok(behind.visible);
});

test('the furniture of a hall of residence is drawn from inside, and behind its panes for whoever walks along them; the cars from anywhere', () => {
  const world = Object.assign(Object.create(WorldRenderer.prototype), { row: null, fine: { models: {} }, details: [], doors: [], walls: [] }), home = [-5100, -490, -4196, 1886];
  const part = (from, to, more) => {
    const b = box(from, to), mesh = new THREE.Mesh(new THREE.BoxGeometry(...b.getSize(new THREE.Vector3())).translate(...b.getCenter(new THREE.Vector3())));
    mesh.geometry.computeBoundingSphere();
    mesh.geometry.computeBoundingBox();
    return { mesh, ...more };
  };
  world.shown = [part([-5014, 1012, 62], [-4528, 1468, 144], { home }), part([-5014, 1012, 62], [-4528, 1468, 144], {}), part([-4072, 21, 61], [-3910, 202, 122], { far: true })];
  const seen = (...at) => { world.showSeen({ position: q2t(at) }); return world.shown.map(({ mesh }) => mesh.visible); };
  assert.deepEqual(seen(-5560, 2810, 134), [false, true, true], 'from the door of the poly');
  assert.deepEqual(seen(-5200, 2200, 134), [true, true, true], 'from the lawn in front of it');
  assert.deepEqual(seen(-4700, -400, 134), [true, true, true], 'from the other end of the building');
});
