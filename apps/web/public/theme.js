// Runs before first paint so a stored theme never flashes. Kept external so a strict CSP can allow it.
try {
  var t = localStorage.getItem('hustings.theme');
  if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t;
} catch {
  /* storage blocked: follow the system */
}
