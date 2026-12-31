import test from 'node:test';
import assert from 'node:assert/strict';
import { Back } from '../client/back.js';

// The history of a tab, as a browser keeps it: the page before the game, then its own steps.
class Tab extends EventTarget {
  constructor() { super(); this.steps = ['the page before', { state: null }]; this.at = 1; }
  get state() { return this.steps[this.at].state; }
  pushState(state) { this.steps.length = ++this.at; this.steps.push({ state }); }
  go(n) { if (!this.steps[this.at + n]) return; this.at += n; if (this.at) this.dispatchEvent(new Event('popstate')); }
  back() { this.go(-1); }
  forward() { this.go(1); }
  get left() { return this.at === 0; }
}
const play = () => {
  const tab = new Tab(), open = [], back = new Back(() => {
    if (open.length) { open.pop(); return true; }
    open.push('pause');
    return false;
  }, { history: tab, target: tab });
  return { tab, open, back };
};

test('the back button closes what is open, one thing at a time, then asks, then leaves', () => {
  const { tab, open, back } = play();
  back.arrive();
  open.push('chat', 'plan');
  tab.back(); assert.deepEqual(open, ['chat']);
  tab.back(); assert.deepEqual(open, []);
  assert.ok(!tab.left);
  tab.back(); assert.deepEqual(open, ['pause'], 'nothing was open: it asks');
  tab.back(); assert.ok(tab.left, 'a second time, it leaves');
});

test('whoever goes on playing after it asked stays at the next press', () => {
  const { tab, open, back } = play();
  back.arrive();
  tab.back();
  open.pop(); back.stay(); // "Reprendre"
  open.push('plan');
  tab.back();
  assert.ok(!tab.left && !open.length);
});

test('a visit takes one step in the history, however long it is', () => {
  const { tab, open, back } = play();
  for (let i = 0; i < 5; i++) { back.arrive(); open.push('menu'); open.pop(); back.stay(); open.push('plan'); tab.back(); }
  assert.equal(tab.steps.length, 3);
  const again = new Back(() => true, { history: tab, target: new EventTarget() }); // the page is loaded again
  again.arrive();
  assert.equal(tab.steps.length, 3);
});

test('out by the button on screen, the step does not stay behind', () => {
  const { tab, open, back } = play();
  let gone = 0;
  back.arrive();
  back.leave(() => { gone++; });
  assert.deepEqual([gone, tab.at, open.length], [1, 1, 0]);
  tab.back();
  assert.ok(tab.left);
});

test('before arriving, and once out of the game, it goes back as everywhere', () => {
  const tab = new Tab(), back = new Back(() => null, { history: tab, target: tab });
  back.stay();
  assert.equal(tab.steps.length, 2);
  back.arrive();
  tab.back();
  assert.ok(tab.left);
});
