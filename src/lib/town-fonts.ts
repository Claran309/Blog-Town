let pending: Promise<void> | undefined;

/** Load crisp editorial typefaces after first paint without competing with town cold start. */
export function requestTownFonts() {
  pending ??= (async () => {
    if (document.documentElement.classList.contains('has-site-entry')) {
      await new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          if (document.documentElement.classList.contains('has-site-entry')) return;
          observer.disconnect();
          resolve();
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      });
    }
    window.dispatchEvent(new Event('town:load-fonts'));
    // ?inline prevents Astro from hoisting this stylesheet into the initial HTML.
    const { default: css } = await import('../styles/fonts.css?inline');
    const style = document.createElement('style');
    style.dataset.townFonts = 'true';
    // IBM's split font CSS omits font-display; enforce swap without duplicating existing rules.
    style.textContent = css.replace(/@font-face\s*\{(?![^}]*font-display)/g, '@font-face{font-display:swap;');
    document.head.append(style);
  })().catch(() => {
    pending = undefined; // Native Windows/macOS fallbacks remain sharp; a later navigation can retry.
  });
  return pending;
}
