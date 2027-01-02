// Keep sprinting past the display boards and across the forecourt, turning twice on the way.
import assert from 'node:assert/strict';
import { VIEWS } from './views.mjs';

// Compare the first picture after turning with the same view once the card has answered.
// Pause the clock, not the renderer. Read the canvas before the browser takes the picture away.
async function turn(phone, sign, shot) {
  await phone.page.evaluate(() => {
    const { __S: s, __check: c } = window;
    s.yaw = (s.yaw + 180) % 360;
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = Math.round(innerWidth / 2);
    canvas.height = Math.round(innerHeight / 2);
    c.seen = () => ctx.drawImage(s.renderer.domElement, 0, 0, canvas.width, canvas.height);
    c.picture = () => ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  });
  await phone.stick(sign * 0.9, sign * 0.35);
  await phone.frames(1, 1000 / 60, { drawn: true });
  await shot();
  return phone.page.evaluate(async () => {
    const c = window.__check, a = c.picture(), most = c.count();
    // A full cycle (12 frames when visible, 3 when hidden) keeps the next turn on the same schedule.
    for (let i = 0; i < 12; i++) {
      await c.frame(0.001);
      const { draws, triangles } = c.count();
      most.draws = Math.max(most.draws, draws);
      most.triangles = Math.max(most.triangles, triangles);
    }
    const b = c.picture();
    c.seen = c.picture = null;
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) n++;
    }
    return { ...most, changed: n * 4 / a.length };
  });
}

export async function furniture(phone, report) {
  await phone.enter();
  await phone.settle();
  for (const firstPerson of [true, false]) await sprint(phone, report, firstPerson);
}

async function sprint(phone, { note, shot, tell }, firstPerson) {
  await phone.page.evaluate((first) => { window.__S.firstPerson = first; }, firstPerson);
  for (const { name: place, at, yaw, pitch } of [
    { name: 'cafeteria', at: [340, -400, 237], yaw: 200, pitch: 4 },
    VIEWS.find((v) => v.name === 'parvis'),
  ]) {
    const name = firstPerson ? place : place + ' over the shoulder';
    await phone.stand(at, yaw, pitch);
    await phone.hide();
    // Nobody arrives there by magic in the game: the bodies of the people around have come while one walked, one every two seconds
    // (askBody in players.js). Here somebody who is still being downloaded would count as a missing piece of furniture.
    const missing = () => phone.page.evaluate(() => [...window.__S.people.all.values()].filter((p) => p.seen && p.d < 700 && !p.body && !p.ready).length);
    for (let i = 0; i < 40 && (!i || await missing()); i++) { await phone.seconds(0.5); await new Promise((r) => setTimeout(r, 100)); }
    await phone.stick(0.9, 0.35);
    await phone.tap('.t-sprint');
    await phone.page.evaluate(() => window.__check.count());
    let draws = 0, triangles = 0, changed = 0;
    for (let frame = 0; frame < 48; frame++) {
      let count;
      if (frame === 12 || frame === 28) {
        count = await turn(phone, frame === 12 ? -1 : 1, () => shot(name + (frame === 12 ? ' looking back' : ' on return')));
        changed = Math.max(changed, count.changed);
      } else {
        await phone.frames(1, 1000 / 60, { drawn: true });
        count = await phone.page.evaluate(() => window.__check.count());
      }
      draws = Math.max(draws, count.draws);
      triangles = Math.max(triangles, count.triangles);
    }
    await phone.stick();
    const [x, y] = await phone.at();
    assert.ok(Math.hypot(x - at[0], y - at[1]) > 75, 'stuck during the sprint in ' + name);
    const result = `${name}: ${(changed * 100).toFixed(2)}% of the view changed, ${draws} draws, ${triangles} triangles`;
    note(result);
    assert.ok(changed < 0.01, result); // a little movement at the edges, never a missing piece of furniture
    tell('draws', draws);
    tell('triangles', triangles);
  }
}
