/* Retrace · entry point */
import './fx.js?v=10';
import './ui.js?v=10';
import './ai.js?v=10';
import './tools.js?v=10';
import './tour.js?v=10';

export const VERSION = '1.6.0';
const ver = document.getElementById('ver');
if (ver) ver.textContent = 'v' + VERSION;

// offline support + installable app (only on https, e.g. GitHub Pages)
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
let deferred = null;
const btn = document.getElementById('install');
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn?.classList.remove('hide'); });
btn?.addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; btn.classList.add('hide'); });
addEventListener('appinstalled', () => btn?.classList.add('hide'));
