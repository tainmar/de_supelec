// What one sees while lifting: the count, where the bar is, the energy left and a word of what to do. The whole screen is the
// button: on a phone the thumb may be anywhere.
import { LIFT } from '/shared/benchpress.js';
import { onTap } from '../../touch.js';

const STYLE = new URL('./style.css', import.meta.url).href;

export class Screen {
  // on: { push(whether), leave() }
  constructor(game, on) {
    this.phone = game.phone;
    const box = this.box = document.createElement('div');
    box.className = 'muscu';
    box.innerHTML = `<link rel="stylesheet" href="${STYLE}">
      <div class="count"><b></b><span></span><small></small></div>
      <div class="track" aria-hidden="true"><i></i><b></b></div>
      <div class="bottom"><div class="hint" role="status"></div><div class="energy"><span>Énergie</span><div><i></i></div></div>
        ${this.phone ? '' : '<small><b>Espace</b> ou <b>clic</b> maintenu : pousser · <b>E</b> : se relever</small>'}</div>
      ${this.phone ? '<div class="push"></div>' : ''}<button class="up">Se relever</button>`;
    for (const [name, where] of Object.entries({ reps: '.count b', unit: '.count span', best: '.count small', low: '.track i', bar: '.track b', hint: '.hint', energy: '.energy i', thumb: '.push' })) this[name] = box.querySelector(where);
    this.low.style.height = LIFT.low * 100 + '%';
    box.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('.up')) return;
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      this.finger = e.pointerId;
      on.push(true);
    });
    for (const type of ['pointerup', 'pointercancel']) box.addEventListener(type, (e) => { if (e.pointerId === this.finger) on.push(false); });
    box.addEventListener('contextmenu', (e) => e.preventDefault());
    onTap(box.querySelector('.up'), () => on.leave());
    game.root.append(box);
  }

  say(what, text) { if (this[what] && this[what].textContent !== text) this[what].textContent = text; }

  show({ set: s, record }, best) {
    const tired = s.still > LIFT.rest, push = this.phone ? 'l’écran' : 'Espace';
    this.say('reps', String(s.reps));
    this.say('unit', s.reps > 1 ? 'répétitions' : 'répétition');
    this.say('best', best ? `Record : ${best}` : '');
    this.say('thumb', s.over ? 'Recommencer' : 'Pousser');
    this.say('hint', s.over ? (record ? 'Nouveau record ! ' : 'Plus d’énergie. ') + `Appuie sur ${push} pour recommencer`
      : !s.begun ? `${this.phone ? 'Garde le doigt appuyé' : 'Maintiens Espace'} pour soulever la barre, relâche pour la laisser descendre`
        : s.h === 0 ? 'La barre est sur ta poitrine : pousse !'
          : tired ? 'Bras tendus trop longtemps : tu perds de l’énergie !'
            : s.reps ? '' : s.low ? `Appuie sur ${push} avant qu’elle touche la poitrine` : 'Relâche : elle doit descendre dans la zone verte');
    this.box.classList.toggle('losing', !s.over && (tired || (s.begun && s.h === 0)));
    this.box.classList.toggle('pushing', s.push);
    this.energy.style.width = s.energy + '%';
    this.bar.style.bottom = s.h * 100 + '%';
  }

  close() { this.box.remove(); }
}
