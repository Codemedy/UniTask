/* UniTask — installable app (PWA)
 *   - registers the service worker that caches the app for offline use
 *   - shows an "Install app" button when the browser offers installation,
 *     and step-by-step instructions on iPhone/iPad (Safari has no install prompt)
 *   - shows an "Offline" pill while the network is gone
 */
(function (UT) {
  'use strict';
  const { $, toast, openModal, icon } = UT.UI;

  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  // registered right away (also on the sign-in screen) so the app works offline from the first visit
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  // the browser may offer installation before the app has finished signing in
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if ($('#install-btn')) render(); });

  function iosHelp() {
    openModal({
      title: 'Install UniTask on iPhone',
      cancelLabel: 'Got it',
      body: `
        <div class="install-hero"><img src="assets/icons/icon-192.png" alt="" width="72" height="72"><div><b>UniTask</b><p class="muted">Opens full screen and works without internet.</p></div></div>
        <ol class="install-steps">
          <li><span class="step-n">1</span>Tap <b>Share</b> <svg class="ios-share" viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9"/></svg> in Safari’s toolbar</li>
          <li><span class="step-n">2</span>Choose <b>Add to Home Screen</b></li>
          <li><span class="step-n">3</span>Tap <b>Add</b> — UniTask appears next to your other apps</li>
        </ol>`
    });
  }

  function render() {
    const btn = $('#install-btn');
    btn.hidden = standalone() || !(deferred || isIOS());
  }

  async function install() {
    if (!deferred) return iosHelp();
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    render();
    if (outcome === 'accepted') toast('UniTask is installed', 'success');
  }

  function renderOnline() { $('#offline-pill').hidden = navigator.onLine; }

  UT.PWA = {
    start() {
      $('.sidebar-foot').insertAdjacentHTML('afterbegin',
        `<button class="btn btn-install btn-block" id="install-btn" type="button" hidden>${icon('download')}<span>Install app</span></button>`);
      $('.topbar-title').insertAdjacentHTML('beforeend', '<span class="offline-pill" id="offline-pill" hidden>Offline — changes are kept</span>');
      $('#install-btn').addEventListener('click', install);
      addEventListener('appinstalled', () => { deferred = null; render(); });
      addEventListener('online', () => { renderOnline(); toast('Back online', 'success'); });
      addEventListener('offline', renderOnline);
      render();
      renderOnline();
    }
  };
})(globalThis.UT = globalThis.UT || {});
