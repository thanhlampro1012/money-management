/* Apply saved or system color scheme before first paint without inline script. */
(() => {
  let preference = 'system';
  try {
    const saved = localStorage.getItem('money-management:theme');
    if (['light', 'dark', 'system'].includes(saved)) preference = saved;
  } catch {}
  const dark = preference === 'dark'
    || (preference === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
})();
