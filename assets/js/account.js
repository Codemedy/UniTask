/* UniTask — account.js
 * Sign-in / registration screen and the account box in the sidebar.
 * The backend is the UniTask server (UT.Sync) or, without a server, accounts
 * kept in this browser (UT.LocalAuth). Both have login / register / logout.
 */
(function (UT) {
  'use strict';

  const { U, UI } = UT;
  const esc = U.esc;

  const STATUS_TEXT = {
    synced: 'All changes saved to the server',
    pending: 'Saving…',
    offline: 'Offline: changes will be sent when the connection is back',
    error: 'Changes are not syncing'
  };

  UT.Account = {
    /** Full-screen sign-in form. Resolves when the user continues without an account. */
    showAuthScreen(backend) {
      return new Promise((resolve) => {
        let mode = 'login';
        const root = document.createElement('div');
        root.className = 'auth-screen';
        document.body.appendChild(root);
        document.body.classList.add('auth-open');

        const render = () => {
          const login = mode === 'login';
          root.innerHTML = `
            <form class="auth-card card" novalidate>
              <div class="brand auth-brand"><span class="brand-mark"><svg><use href="#i-check"/></svg></span>
                <span class="brand-text">UniTask<small>Student productivity</small></span>${UT.I18n.switcher('auth-lang')}</div>
              <h1>${login ? 'Sign in' : 'Create an account'}</h1>
              <p class="muted small">${backend.local
                ? 'Accounts are stored in this browser: each account has its own tasks, schedule and notes on this device.'
                : login ? 'Your tasks, schedule and notes on every device.' : 'Free. Your data is stored on the UniTask server and synced to every device you sign in on.'}</p>
              ${UI.F.input('email', 'email', 'Email', '', 'autocomplete="email" required autofocus')}
              ${UI.F.input('password', 'password', login ? 'Password' : 'Password (at least 8 characters)', '', `minlength="8" autocomplete="${login ? 'current-password' : 'new-password'}" required`)}
              <p class="form-error" hidden></p>
              <button class="btn btn-primary btn-block" type="submit">${login ? 'Sign in' : 'Create account'}</button>
              <p class="small auth-switch">${login ? 'New to UniTask?' : 'Already have an account?'}
                <a href="#" data-switch>${login ? 'Create an account' : 'Sign in'}</a></p>
              <button class="btn btn-ghost btn-block" type="button" data-guest>Continue without an account</button>
              <p class="muted tiny">Without an account data stays only in this browser.</p>
            </form>`;
          setTimeout(() => root.querySelector('[name=email]').focus(), 30);
        };

        root.addEventListener('click', (e) => {
          if (e.target.closest('[data-switch]')) { e.preventDefault(); mode = mode === 'login' ? 'register' : 'login'; render(); }
          if (e.target.closest('[data-guest]')) {
            root.remove();
            document.body.classList.remove('auth-open');
            resolve();
          }
        });
        root.addEventListener('submit', async (e) => {
          e.preventDefault();
          const form = e.target;
          const btn = form.querySelector('[type=submit]');
          const { email, password } = UI.readForm(form);
          btn.disabled = true;
          try {
            await (mode === 'login' ? backend.login(email.trim(), password) : backend.register(email.trim(), password));
            location.reload();
          } catch (ex) {
            const errorBox = form.querySelector('.form-error');
            errorBox.textContent = ex.status ? ex.message : 'Cannot reach the server';
            errorBox.hidden = false;
            btn.disabled = false;
          }
        });
        render();
      });
    },

    /** Sidebar box: signed-in email + sync status, or a sign-in button for guests. */
    mountSidebar(account, backend) {
      const box = UI.$('#account-box');
      box.hidden = false;
      if (!account) {
        box.innerHTML = `<button class="btn btn-ghost btn-block" type="button" data-signin>${backend.local ? 'Sign in' : 'Sign in to sync'}</button>`;
        box.querySelector('[data-signin]').addEventListener('click', () => {
          try { sessionStorage.removeItem('unitask.guest'); } catch (e) { /* ignore */ }
          location.reload();
        });
        return;
      }
      box.innerHTML = `
        <p class="account-email" title="${esc(account.email)}">${esc(account.email)}</p>
        <p class="tiny sync-status" id="sync-status"></p>
        <button class="btn btn-ghost btn-block" type="button" data-signout>Sign out</button>`;
      box.querySelector('[data-signout]').addEventListener('click', () => backend.logout());
      if (backend.local) {
        box.querySelector('#sync-status').textContent = 'Saved in this browser';
        UI.$('#storage-note').textContent = 'Account data is saved in this browser (LocalStorage).';
        return;
      }
      const el = box.querySelector('#sync-status');
      UT.Sync.onStatus((s) => {
        el.className = `tiny sync-status sync-${s}`;
        el.textContent = STATUS_TEXT[s];
      });
      UI.$('#storage-note').textContent = 'Synced with the UniTask server.';
    }
  };
})(globalThis.UT = globalThis.UT || {});
