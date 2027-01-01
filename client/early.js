// On a slow network the page shows seconds before the game has come. Whoever wants to enter by then is heard: main.js lets them in
// as soon as it is there, and keeps the name they typed. Small, and alone: the rest waits for a hundred files.
(() => {
  const [button, name, says] = ['campusBtn', 'nameInput', 'lobbyMsg'].map((id) => document.getElementById(id)), label = button.textContent;
  const ask = () => { button.dataset.asked = ''; button.textContent = 'Un instant, le campus arrive…'; };
  button.onclick = ask;
  name.onkeydown = (e) => { if (e.key === 'Enter') ask(); };
  // a file of the game did not come: nothing will
  window.addEventListener('error', (e) => {
    if (e.target.type !== 'module') return;
    button.textContent = label;
    says.textContent = 'Le réseau a coupé. Touche le bouton pour réessayer.';
    button.onclick = () => {
      try { if (name.value.trim()) localStorage.setItem('desupelec.name', name.value.trim().slice(0, 20)); } catch { /* storage unavailable */ }
      location.reload();
    };
  }, true);
})();
