// After cargo build --release -p server, run node tools/check/errands.mjs [--gpu].
// A tap on the word itself used to fall through to the stick. Then the network message covered Fermer.
import assert from 'node:assert/strict';
import { Phone, launch, startServer } from './browser.mjs';
import { wire } from './wire.mjs';

async function play(phone, network) {
  const { page } = phone;
  await phone.enter();
  await phone.settle();
  await phone.tap('.t-quests');
  await phone.tap('#errands .stops button');
  await phone.tap('#questClose');
  await phone.stand(await page.evaluate(() => window.__S.quests.followed.at), 90);
  await phone.until(() => document.getElementById('errandTouch').textContent === 'Parler');
  await phone.tap('#errandTouch');
  assert.ok(await phone.visible('#questMenu'), 'touching Parler opens the dialogue');
  await phone.until(() => document.querySelector('#errands .answers button'));
  network.cut();
  await phone.until(() => window.__S.link.lost);
  await phone.tap('#errands .answers button');
  const toast = await page.locator('#toast.show').boundingBox();
  const close = await page.locator('#questClose').boundingBox();
  const panel = await page.locator('#questMenu .panel').boundingBox();
  assert.ok(close.y + close.height <= toast.y && toast.y + toast.height <= phone.height, 'the message fits below Fermer');
  assert.ok(close.y + close.height <= panel.y + panel.height, 'the panel does not clip the button');
  network.mend();
  await phone.until(() => window.__S.quests.followed?.n === 1);
  assert.ok(!await phone.visible('#toast.show'), 'the reply is no longer waiting');
  await phone.tap('#questClose');
  assert.ok(!await phone.visible('#questMenu'));
}

const browser = await launch({ gpu: process.argv.includes('--gpu') });
try {
  for (const [width, height] of [[844, 390], [915, 412], [568, 320]]) {
    const server = await startServer(), network = await wire(server.url);
    try {
      const phone = await Phone.open(browser, { ...server, url: network.url }, { width, height });
      await play(phone, network);
      await phone.close();
      console.log(width, height, 'Parler, cut, reply and return passed');
    } finally { network.close(); server.stop(); }
  }
} finally { await browser.close(); }
