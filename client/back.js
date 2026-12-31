// The back button of Android, and the swipe of an iPhone from the edge of the screen: they close what is in front, as Escape
// does, instead of leaving the game. The page keeps one step ahead of itself in the history for them to take back, only one
// however many menus are opened, and takes it again at once. When nothing is open, press() asks whether to leave and the
// step is not taken again: one more press leaves, and whoever goes on playing calls stay().
export class Back {
  // press(): closes what is in front. Whether to stay on the page at the next press; null when there is nothing to come back from.
  constructor(press, { history = window.history, target = window } = {}) {
    this.history = history;
    target.addEventListener('popstate', () => {
      if (this.leaving) { this.leaving(); return; }
      if (this.ahead) return; // it is the step that is taken again
      const stays = press();
      if (stays === null) history.back(); else if (stays) this.stay();
    });
  }

  get ahead() { return !!this.history.state?.ahead; }

  // Somebody arrives in the game. A page loaded again is still where it was.
  arrive() {
    if (this.arrived) this.stay(); else if (!this.ahead) this.history.pushState({ ahead: true }, '');
    this.arrived = true;
  }

  // Out of the game by its own button: go() opens another page, and the step is not left behind.
  leave(go) { if (this.ahead) { this.leaving = go; this.history.back(); } else go(); }

  stay() { if (this.arrived && !this.ahead) this.history.forward(); }
}

// The address changes, the step stays the same.
export function setAddress(path) { history.replaceState(history.state, '', path); }
