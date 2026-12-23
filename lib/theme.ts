/** Runs before the first paint, so a saved theme doesn't flash the default one first. */
export const APPLY_SAVED_THEME = `try {
  for (const key of ['theme', 'mode']) {
    const saved = localStorage.getItem(key);
    if (saved) document.documentElement.dataset[key] = saved;
  }
} catch {}`;
