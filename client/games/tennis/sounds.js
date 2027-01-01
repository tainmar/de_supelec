// What one hears on the court, all of it made here.
import { toMap } from './stage.js';

export class Sounds {
  constructor(audio) { this.audio = audio; }

  play(kind, at = null, v = 1) {
    const { audio } = this;
    if (!audio.ready()) return;
    const d = audio.out(at && toMap(at), kind === 'back' || kind === 'bounce' ? 2.6 : 1);
    const noise = (how) => audio.noiseBurst(d, how), tone = (how) => audio.tone(d, how);
    if (kind === 'hit' || kind === 'back') { // the strings, then the frame
      tone({ dur: 0.08, freq: 420 + 120 * v, freqEnd: 170, gain: 0.8 }); noise({ dur: 0.03, type: 'bandpass', freq: 2200 + 900 * v, q: 0.8, gain: 0.9 });
      tone({ t0: 0.005, dur: 0.12, type: 'triangle', freq: 610, freqEnd: 560, gain: 0.16 });
    } else if (kind === 'effort') noise({ dur: 0.22, attack: 0.03, type: 'bandpass', freq: 460, freqEnd: 300, q: 4, gain: 0.8 });
    else if (kind === 'bounce') tone({ dur: 0.06, freq: 230, freqEnd: 110, gain: 0.7 });
    else if (kind === 'net') noise({ dur: 0.2, freq: 900, freqEnd: 300, gain: 0.6 });
    else if (kind === 'frame') { tone({ dur: 0.12, type: 'triangle', freq: 1150, freqEnd: 980, gain: 0.4 }); noise({ dur: 0.05, freq: 3000, gain: 0.4 }); }
    else if (kind === 'perfect') tone({ dur: 0.09, type: 'triangle', freq: 1180, gain: 0.16 });
    else if (kind === 'fault') tone({ dur: 0.22, type: 'square', freq: 196, freqEnd: 165, gain: 0.09 });
    else if (kind === 'crowd') { noise({ dur: 1.7, attack: 0.08, type: 'bandpass', freq: 950, freqEnd: 620, gain: 0.55 * v }); for (let i = 0; i < 12 * v; i++) noise({ t0: 0.12 + i * 0.09 + (i * 7 % 5) * 0.012, dur: 0.04, type: 'bandpass', freq: 1200 + (i * 37 % 7) * 110, q: 1.1, gain: 0.32 }); }
    else if (kind === 'ooh') noise({ dur: 0.8, attack: 0.1, type: 'bandpass', freq: 520, freqEnd: 380, q: 2.4, gain: 0.5 });
  }
}
