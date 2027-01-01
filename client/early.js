// On a slow network the page shows seconds before the game has come. Whoever wants to enter by then is heard: main.js lets them in
// as soon as it is there, and keeps the name they typed. Small, and alone: the rest waits for a hundred files.
(() => {
  const [button, name, ...says] = ['campusBtn', 'nameInput', 'lobbyMsg', 'pcMsg'].map((id) => document.getElementById(id)), label = button.textContent;
  const say = (what) => { for (const where of says) where.textContent = what; };
  try { name.value ||= localStorage.getItem('desupelec.name') ?? ''; } catch { /* storage unavailable */ }
  const wait = () => { say(''); button.textContent = 'Un instant, le campus arrive…'; };
  const ask = () => { button.dataset.asked = ''; wait(); };
  button.onclick = ask;
  name.onkeydown = (e) => { if (e.key === 'Enter') button.click(); };

  // The page loads again, once the server answers: without a network, the browser would only show an error of its own.
  const again = async () => {
    try { if (name.value.trim()) localStorage.setItem('desupelec.name', name.value.trim().slice(0, 20)); } catch { /* storage unavailable */ }
    wait();
    let there = false;
    try { there = (await fetch('/health', { cache: 'no-store', signal: AbortSignal.timeout?.(8000) })).ok; } catch { /* no network yet */ }
    if (there) location.reload(); else stuck('Toujours pas de réseau. Touche le bouton pour réessayer.');
  };
  const stuck = (why) => { button.textContent = label; say(why); button.onclick = again; };
  window.addEventListener('error', (e) => {
    if ('there' in button.dataset) return;
    if (e.target.type === 'module') stuck('Le réseau a coupé. Touche le bouton pour réessayer.'); // a file of the game did not come: nothing will
    else if (e.filename?.startsWith(`${location.origin}/`)) stuck('Le jeu n’a pas pu démarrer. Touche le bouton pour réessayer.');
  }, true);
})();
