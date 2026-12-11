/* Unit tests for the interface translation layer (assets/js/i18n.js + i18n/*). Run with:  npm test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const FILES = ['i18n.js', 'i18n/ru-rules.js', 'i18n/ru-1.js', 'i18n/ru-2.js', 'i18n/kk-rules.js', 'i18n/kk-1.js', 'i18n/kk-2.js'];

function load(lang) {
  const ctx = { localStorage: { getItem: () => lang, setItem() {} }, navigator: { language: 'en' } };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  FILES.forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'js', f), 'utf8'), ctx, { filename: f }));
  return Object.assign({ dicts: ctx.UT.I18N_DICTS }, ctx.UT.I18n);
}

const ru = load('ru');
const kk = load('kk');

test('Russian plural forms follow the 1 / 2–4 / 5+ rule, including the teens', () => {
  assert.equal(ru.t('1 task'), '1 задача');
  assert.equal(ru.t('3 tasks'), '3 задачи');
  assert.equal(ru.t('11 tasks'), '11 задач');
  assert.equal(ru.t('21 days'), '21 день');
  assert.equal(ru.t('In 5 days'), 'Через 5 дней');
});

test('compound strings are split and translated part by part; user text stays as is', () => {
  assert.equal(ru.t('10 open tasks · 12 completed tasks'), '10 открытых задач · 12 выполненных задач');
  assert.equal(ru.t('Fri, 11 Dec: 1 task done, 50 min focus'), 'Пт, 11 дек: 1 задача выполнена, 50 мин фокуса');
  assert.equal(ru.t('Calculus II: 2 of 3 done'), 'Calculus II: 2 из 3 готово');
  assert.equal(ru.t('Delete Midterm exam'), 'Удалить: Midterm exam');
  assert.equal(kk.t('Fri, 11 Dec: 2 deadlines, 1 class'), 'Жм, 11 жел: 2 мерзім, 1 сабақ');
});

test('validation messages name the translated field', () => {
  assert.equal(ru.t('Title is required'), 'Заполните поле «Название»');
  assert.equal(kk.t('Score must be ≤ 100'), '«Балл»: мәні ≤ 100 болуы керек');
});

test('unknown strings are kept and reported; translated text is left alone', () => {
  assert.equal(ru.t('Problem set 7'), 'Problem set 7');
  assert.ok(ru.missing().includes('Problem set 7'));
  assert.equal(ru.t('Экспорт JSON'), 'Экспорт JSON');
  assert.ok(!ru.missing().includes('Экспорт JSON'));
});

test('both languages translate the same set of whole strings', () => {
  const d = load('en').dicts;
  assert.deepEqual(Object.keys(d.kk.exact).sort(), Object.keys(d.ru.exact).sort());
  assert.deepEqual(Object.keys(d.kk.counted).sort(), Object.keys(d.ru.counted).sort());
});

test('day and month words are replaced only in dates, and "$" in titles is kept', () => {
  assert.equal(ru.t('Read Sun Tzu'), 'Read Sun Tzu');
  assert.equal(ru.t('Changes may not be saved'), 'Changes may not be saved');
  assert.equal(ru.t('Sun, 20 Dec 2026 10:00'), 'Вс, 20 дек 2026 10:00');
  assert.equal(ru.t('Delete A $& B'), 'Удалить: A $& B');
  assert.equal(ru.t('  Budget $$ plan  '), '  Budget $$ plan  ');
});
