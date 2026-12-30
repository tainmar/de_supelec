// How much of a picture has changed, and where: writes the new one in grey with the changes in red.
import fs from 'node:fs';

const FAR = 12; // of 255: less is not seen
export async function compare(browser, before, after, out) {
  const page = await browser.newPage();
  try {
    const both = [before, after].map((f) => 'data:image/png;base64,' + fs.readFileSync(f, 'base64'));
    const { share, picture } = await page.evaluate(async ([both, far]) => {
      const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { willReadFrequently: true });
      const [a, b] = await Promise.all(both.map(async (src) => {
        const i = new Image(); i.src = src; await i.decode();
        canvas.width = i.width; canvas.height = i.height; c.drawImage(i, 0, 0);
        return c.getImageData(0, 0, i.width, i.height);
      }));
      if (a.width !== b.width || a.height !== b.height) return { share: 1 };
      let n = 0;
      for (let i = 0; i < b.data.length; i += 4) {
        const d = Math.max(...[0, 1, 2].map((k) => Math.abs(a.data[i + k] - b.data[i + k]))), grey = (b.data[i] + b.data[i + 1] + b.data[i + 2]) / 6 + 100;
        if (d > far) n++;
        b.data.set(d > far ? [230, 30, 30] : [grey, grey, grey], i);
      }
      c.putImageData(b, 0, 0);
      return { share: n / (b.data.length / 4), picture: canvas.toDataURL('image/png').split(',')[1] };
    }, [both, FAR]);
    if (picture) fs.writeFileSync(out, picture, 'base64');
    return share;
  } finally { await page.close(); }
}
