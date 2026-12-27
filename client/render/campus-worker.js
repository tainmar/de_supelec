// Draws the materials of campus.js away from the main thread, so that the page stays fluid while the map loads.
import { drawCampus } from './campus.js';

self.onmessage = ({ data: id }) => {
  const m = drawCampus(id);
  self.postMessage({ id, ...m }, [m.color.buffer, m.relief.buffer]);
};
