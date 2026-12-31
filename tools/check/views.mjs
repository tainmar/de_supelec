// The eleven fixed views of views.json: a picture of each, and what drawing it asks of the graphics card.
import fs from 'node:fs';
import path from 'node:path';
import { Phone } from './browser.mjs';

export const VIEWS = JSON.parse(fs.readFileSync(new URL('./views.json', import.meta.url), 'utf8'));
const HIDE = 'body > *:not(#game) { display: none !important }';

export async function takeViews(browser, server, dir, { quality = 'medium', views = VIEWS, sharp = 1 } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const phone = await Phone.open(browser, server, { quality, sharp }), out = {};
  try {
    await phone.enter();
    await phone.settle();
    const { bytes, requests } = phone; // to walk on the campus
    await phone.page.addStyleTag({ content: HIDE });
    await phone.page.evaluate(() => { window.__S.firstPerson = true; });
    for (const [i, v] of views.entries()) {
      await phone.stand(v.at, v.yaw, v.pitch);
      await phone.moment(10 + 2 * i); // the people around have come, and are drawn one after the other
      const most = await phone.hide();
      await phone.frames(1, 0.001, { drawn: true });
      const { textures, buffers, programs } = await phone.page.evaluate(() => window.__check.count());
      const file = path.join(dir, `${v.name}.png`);
      await phone.shot(file);
      out[v.name] = { ...most, textures, buffers, programs, file };
    }
    return { quality, views: out, bytes, requests, problems: [...phone.problems, ...await phone.page.evaluate(() => window.__check.errors)] };
  } finally { await phone.close(); }
}
