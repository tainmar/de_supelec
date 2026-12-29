// The nickname one reserves with an email address, under the nickname field. The server sends a code, and this browser stays
// signed in by a cookie that this page cannot read (crates/server/src/account_routes.rs). Without it, one plays all the same.
const $ = (id) => document.getElementById(id);

const NO = {
  closed: 'Ça ne marche pas pour le moment. Réessaie plus tard ; tu peux jouer sans.',
  name: 'Ce pseudo ne peut pas être réservé. Choisis-en un autre.',
  nametaken: 'Ce pseudo est déjà réservé par quelqu’un d’autre. Change-le ci-dessus et valide à nouveau.',
  email: 'Cette adresse n’a pas l’air d’en être une.',
  wait: 'Trop de codes demandés. Attends une minute, et regarde aussi dans les indésirables.',
  code: 'Ce code n’est pas le bon, ou il a plus de 10 minutes.',
  signedout: 'Tu n’es plus connecté.',
};

export class Account {
  // onChange(): signed in, out, or renamed; onDone(progress): what the server remembers of their quests
  constructor({ onChange, onDone }) {
    Object.assign(this, { onChange, onDone });
    this.name = null; // the reserved nickname
    this.step = 'idle'; // then 'email', 'code'; 'rename' once signed in
    $('accountForm').addEventListener('submit', (e) => { e.preventDefault(); this.submit(); });
    $('accountIdle').addEventListener('click', () => this.go('email'));
    $('accountCancel').addEventListener('click', () => this.go('idle'));
    $('accountRename').addEventListener('click', () => this.go('rename'));
    $('accountOut').addEventListener('click', () => this.leave('out'));
    $('accountDelete').addEventListener('click', () => {
      if (confirm('Supprimer ton compte ? Ton pseudo redevient libre et tout ce que le serveur garde sur toi est effacé.')) this.leave('delete');
    });
    this.render();
    this.load();
  }

  async load() {
    try {
      const { on, name, done } = await (await fetch('/account', { cache: 'no-store' })).json();
      this.on = on;
      if (name) { this.signed(name); this.onDone(done); }
    } catch { this.on = false; }
    this.render();
  }

  async ask(what, body = {}) {
    try {
      const res = await fetch('/account/' + what, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return await res.json();
    } catch { return { no: 'closed' }; }
  }

  signed(name) {
    this.name = name;
    $('nameInput').value = name;
    try { localStorage.setItem('desupelec.name', name); } catch { /* ignore */ }
  }

  go(step, message = '') {
    this.step = step;
    if (step === 'idle' && this.name) $('nameInput').value = this.name;
    this.render(message);
    ({ email: $('emailInput'), code: $('mailCodeInput'), rename: $('nameInput') })[step]?.focus();
  }

  async submit() {
    if (this.busy) return;
    this.busy = true;
    this.render(this.step === 'email' ? 'Envoi…' : 'Vérification…');
    const { step } = this, email = $('emailInput').value, name = $('nameInput').value;
    const m = step === 'email' ? await this.ask('code', { email })
      : step === 'code' ? await this.ask('open', { email, name, code: $('mailCodeInput').value })
        : await this.ask('rename', { name });
    this.busy = false;
    if (m.no) { this.go(step, NO[m.no] ?? NO.closed); return; }
    if (step === 'email') { $('mailCodeInput').value = ''; this.go('code', `Code envoyé à ${email.trim()}. Il arrive en général en quelques secondes.`); return; }
    this.signed(m.name);
    this.go('idle', step === 'code' && m.name !== name.trim() ? `Cette adresse avait déjà réservé « ${m.name} » : te revoilà.` : '');
    $('emailInput').value = '';
    if (step === 'code') this.load();
    this.onChange();
  }

  async leave(how) {
    const m = await this.ask(how);
    if (m.no) { this.go('idle', NO[m.no] ?? NO.closed); return; }
    this.name = null;
    $('nameInput').value = 'Joueur' + Math.floor(100 + Math.random() * 900);
    this.go('idle', how === 'delete' ? 'Compte supprimé.' : '');
    this.onChange();
  }

  // The server refused the nickname: here is the way to sign in, for its owner.
  refused() { this.go(this.on ? 'email' : 'idle', this.on ? 'Ce pseudo est réservé. S’il est à toi, connecte-toi avec ton adresse ; sinon, choisis-en un autre.' : ''); }

  render(message = '') {
    const { step, name } = this, show = (id, on) => $(id).classList.toggle('hidden', !on);
    show('account', !!this.on);
    for (const e of document.querySelectorAll('.with-accounts')) e.classList.toggle('hidden', !this.on);
    $('questKept').textContent = name ? 'Ce que tu réussis est gardé avec ton pseudo, sur tous tes appareils.'
      : 'Ta progression est gardée dans ce navigateur, sur cet appareil.' + (this.on ? ' Réserve ton pseudo à l’accueil pour la garder partout et entrer dans les classements.' : '');
    show('accountIdle', step === 'idle' && !name);
    show('accountMine', step === 'idle' && !!name);
    show('accountForm', step !== 'idle');
    show('emailInput', step === 'email');
    show('mailCodeInput', step === 'code');
    show('accountWhy', step === 'email');
    $('nameInput').disabled = !!name && step !== 'rename';
    $('emailInput').disabled = step !== 'email'; // a hidden field that is required would block the form
    $('mailCodeInput').disabled = step !== 'code';
    $('accountSubmit').textContent = { email: 'Recevoir un code', code: 'Valider', rename: 'Garder ce pseudo' }[step] ?? '';
    $('accountSubmit').disabled = $('accountCancel').disabled = !!this.busy;
    $('accountMsg').textContent = message;
  }
}
