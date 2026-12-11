/* UniTask — interface languages: English, Русский, Қазақша
 * The app is written in English. This layer translates the interface in the page itself:
 * every text node and the placeholder / aria-label / title / data-tip attributes are
 * looked up in the language's dictionary (assets/js/i18n-ru.js, i18n-kk.js):
 *   exact     — whole strings ("Add task" → "Добавить задачу")
 *   patterns  — strings with numbers or names ("3 open tasks" → "3 открытые задачи"),
 *               with real plural forms
 *   words     — day / month names inside dates ("Fri, 11 Dec" → "Пт, 11 дек")
 * User content (task titles, notes, course names …) is never translated: it is marked
 * with translate="no" or one of the NO_TRANSLATE classes. Switching language reloads the page.
 */
(function (UT) {
  'use strict';

  const KEY = 'unitask.lang';
  const LANGS = { en: 'EN', ru: 'RU', kk: 'KZ' };
  const ATTRS = ['placeholder', 'aria-label', 'title', 'data-tip'];
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE']);
  const NO_TRANSLATE = '[translate="no"], option[value^="crs_"], option[value^="tsk_"], .task-title, .task-meta .chip, .kcard-title, .kcard-desc, .chip, .glist-title, .fc-name, .cal-chip, .cal-classes b, .note-title, .note-body, .note-preview, .account-email, .bell-title, .gcard-head h3, .gpa-stats b, .course-name, .lbl';
  const DICTS = UT.I18N_DICTS = UT.I18N_DICTS || {};

  function detect() {
    try { const saved = localStorage.getItem(KEY); if (LANGS[saved]) return saved; } catch (e) { /* storage blocked */ }
    const nav = (navigator.language || 'en').slice(0, 2);
    return nav === 'ru' ? 'ru' : nav === 'kk' ? 'kk' : 'en';
  }
  const lang = detect();
  const missing = new Set();

  /** Plural form for ru/kk: forms = [one, few, many] (Kazakh nouns do not change: pass one form) */
  function plural(n, forms) {
    if (forms.length === 1) return forms[0];
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return forms[0];
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
    return forms[2];
  }

  const SEPARATORS = [': ', ' · ', ', '];
  // day / month words are replaced only in date-shaped strings: "Fri", "11 Dec", "11 Dec 2026 18:00"
  const DATE_SHAPE = /^(?:[A-Za-z]{3}|\d{1,2} [A-Za-z]{3}(?: \d{4})?(?: \d{1,2}:\d\d)?)$/;

  /** Dictionary of the current language, with its lookup tables built on first use */
  function dict() {
    const d = DICTS[lang];
    if (d && !d.nouns) {
      d.nouns = {};
      Object.entries(d.counted || {}).forEach(([keys, forms]) => keys.split('|').forEach((k) => { d.nouns[k] = forms; }));
      const alt = `\\b(${Object.keys(d.words || {}).join('|')})\\b`;
      d.wordsTest = new RegExp(alt);
      d.wordsRe = new RegExp(alt, 'g');
    }
    return d;
  }

  /** Counted noun in the current language: n(3, 'task') → "3 задачи" */
  function count(n, noun) {
    const d = dict();
    const forms = d && d.nouns[noun];
    return forms ? `${n} ${plural(n, forms)}` : `${n} ${noun}`;
  }

  /** Translation of one trimmed string, or undefined. Compound strings ("3 credits · CSE 214",
   *  "Fri, 11 Dec: 2 deadlines, 1 class") are split and translated part by part. */
  function lookup(key, d) {
    if (!/[A-Za-z]/.test(key)) return key;
    if (d.exact[key] !== undefined) return d.exact[key];
    for (const [re, rep] of d.patterns) {
      const m = key.match(re);
      if (m) return typeof rep === 'function' ? rep(...m) : key.replace(re, rep);
    }
    const c = key.match(/^(\d+) (.+)$/);
    if (c && d.nouns[c[2]]) return count(Number(c[1]), c[2]);
    for (const sep of SEPARATORS) {
      if (!key.includes(sep)) continue;
      const parts = key.split(sep);
      const out = parts.map((p) => lookup(p, d));
      if (out.some((x) => x !== undefined)) return out.map((x, i) => (x === undefined ? parts[i] : x)).join(sep);
    }
    if (DATE_SHAPE.test(key) && d.wordsTest.test(key)) return key.replace(d.wordsRe, (w) => d.words[w]);
    return undefined;
  }

  function translate(str) {
    const d = dict();
    const key = str.trim();
    // strings with Cyrillic are already translated (the observer also sees our own edits)
    if (!d || !key || !/[A-Za-z]/.test(key) || /[\u0400-\u04FF]/.test(key)) return str;
    const out = lookup(key, d);
    if (out === undefined) { missing.add(key); return str; }
    return str.replace(key, () => out);
  }

  /** For dictionary patterns: translate a fragment, keeping it as is when unknown */
  const tr = (s) => { const d = dict(); return (d && lookup(s, d)) || s; };

  const skip = (el) => !el || SKIP_TAGS.has(el.tagName) || el.isContentEditable || (el.closest && el.closest(NO_TRANSLATE));

  function translateNode(node) {
    if (node.nodeType === 3) {
      if (skip(node.parentElement)) return;
      const t = translate(node.data);
      if (t !== node.data) node.data = t;
      return;
    }
    if (node.nodeType !== 1 || skip(node)) return;
    ATTRS.forEach((a) => {
      if (!node.hasAttribute(a)) return;
      const v = node.getAttribute(a);
      const t = translate(v);
      if (t !== v) node.setAttribute(a, t);
    });
    if (node.tagName === 'INPUT' && (node.type === 'submit' || node.type === 'button')) node.value = translate(node.value);
    for (let c = node.firstChild; c; c = c.nextSibling) translateNode(c);
  }

  /** EN / RU / KZ buttons; any [data-lang] button switches the language */
  function switcher(cls) {
    return `<div class="segmented ${cls}" role="group" aria-label="Language" translate="no">${Object.entries(LANGS).map(([k, label]) =>
      `<button type="button" data-lang="${k}" aria-pressed="${k === lang}">${label}</button>`).join('')}</div>`;
  }

  function start() {
    document.documentElement.lang = lang;
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lang]');
      if (b && b.dataset.lang !== lang) UT.I18n.set(b.dataset.lang);
    });
    const foot = document.querySelector('.sidebar-foot');
    if (foot) foot.insertAdjacentHTML('afterbegin', switcher('lang-switch'));
    if (lang === 'en' || !DICTS[lang]) return;
    const titleEl = document.querySelector('title');
    translateNode(document.body);
    document.title = translate(document.title);
    new MutationObserver((list) => {
      list.forEach((m) => {
        if (m.type === 'childList') m.addedNodes.forEach(translateNode);
        else translateNode(m.target);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    // page titles are set from code (document.title = …)
    new MutationObserver(() => { const t = translate(document.title); if (t !== document.title) document.title = t; })
      .observe(titleEl, { childList: true, characterData: true, subtree: true });
  }

  UT.I18n = {
    lang,
    LANGS,
    plural,
    t: translate,
    tr,
    n: count,
    switcher,
    set(next) {
      try { localStorage.setItem(KEY, next); } catch (e) { /* storage blocked */ }
      location.reload();
    },
    /** Strings seen on screen that have no translation yet (for translators) */
    missing: () => [...missing].sort(),
    start
  };
})(globalThis.UT = globalThis.UT || {});
