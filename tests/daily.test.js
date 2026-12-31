// What people type on an ordinary day: words in other forms, times in many ways, and messages that were misread before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aboutTime, fileType, matchedWords, nameWords, parseRequest, parseTasks } from '../lib/text.js';
import { takeDates } from '../lib/dates.js';
import { load } from '../lib/brain.js';
import { understand } from '../lib/understand.js';
import '../sites/limit.js';

const file = readFileSync(new URL('../lib/model.bin', import.meta.url));
const model = load(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const get = (text, here = 'chatgpt') => understand(model, `mr octi ${text}`, here);

test('the same word in another form', () => {
  const same = (w, text) => matchedWords(text, parseRequest(`"${w}"`).words).length > 0;
  for (const [w, text] of [['dogs', 'my dog is ill'], ['dog', 'names for dogs'], ['mom’s', 'a card for my mom'], ['stories', 'a short story'], ['tax', 'taxes 2026'], ['boxes', 'a box'], ['resume', 'My Résumé'], ['résumé', 'resume tips'], ['cafe', 'Café menu'],
    ['wifi', 'Wi-Fi password'], ['wi-fi', 'wifi password'], ['email', 'e-mail'], ['todo', 'my to-do list'], ['पनीर', 'पनीर की सब्जी']]) assert.ok(same(w, text), `${w}: ${text}`);
  for (const [w, text] of [['css', 'cs'], ['gas', 'ga'], ['cat', 'category list'], ['car', 'career advice'], ['tax', 'taxi'], ['news', 'a new car']]) assert.ok(!same(w, text), `${w}: ${text}`);
  assert.deepEqual(matchedWords(nameWords('marksheet10th.pdf'), ['10th', 'marksheet']), ['10th', 'marksheet']);
  assert.deepEqual(matchedWords('invoice#1042.pdf', ['invoice', '1042']), ['invoice', '1042']);
});

test('a time, said in many ways', () => {
  const now = new Date(2026, 11, 27, 14); // a Sunday
  const time = (t) => { const { text, range } = takeDates(t, now); assert.ok(range && !text, `${t}: ${text}`); return [range.from, range.to].map((x) => new Date(x).toLocaleString('sv').slice(5, 16)); };
  for (const [t, from, to] of [['this morning', '12-27 00:00', '12-27 12:00'], ['yesterday evening', '12-26 17:00', '12-27 00:00'], ['yesterdays', '12-26 00:00', '12-27 00:00'], ['2 days back', '12-25 00:00', '12-26 00:00'],
    ['24/12', '12-24 00:00', '12-25 00:00'], ['24.12.2026', '12-24 00:00', '12-25 00:00'], ['12/24/2026', '12-24 00:00', '12-25 00:00'], ['between december 1 and 10', '12-01 00:00', '12-11 00:00'], ['from 1st to 10th december', '12-01 00:00', '12-11 00:00'],
    ['from monday to wednesday', '12-21 00:00', '12-24 00:00'], ['from friday to monday', '12-18 00:00', '12-22 00:00'], ['the week before last', '12-07 00:00', '12-14 00:00'], ['tuesday last week', '12-15 00:00', '12-16 00:00'], ['on christmas', '12-25 00:00', '12-26 00:00'], ['on the 20th', '12-20 00:00', '12-21 00:00'], ['end of november', '11-19 00:00', '12-01 00:00']]) assert.deepEqual(time(t), [from, to], t);
  for (const t of ['an hour ago', 'half an hour ago', '10 minutes ago', 'a couple of days ago', 'just now', 'last 3 hours', '2 yrs ago', 'the other day']) { const { range, text } = takeDates(t, now); assert.ok(range && !text && range.from < +now, t); }
  for (const t of ['24/7 gym', '1/2 cup sugar', '50/30/20 rule', 'christmas gift list', 'new year party', 'good morning message', 'from 1 to 10', 'friday the 13th', 'the 5th element', '31/02/2026', 'back pain', 'week 3 assignment']) assert.equal(takeDates(t, now).range, undefined, t);
});

test('words that are no topic, and topics that sound like a time', () => {
  const words = (t) => parseRequest(t).words.join(' ');
  for (const [t, want] of [['last minute gift ideas', 'last minute gift ideas'], ['the last samurai review', 'last samurai review'], ['my old fitness', 'fitness'], ['the second version of my essay', 'essay'], ['the chat named party plan', 'party plan'], ['my notes for tomorrow’s biology test', 'notes biology test'], ['my 5 most recent', '']]) assert.equal(words(t), want, t);
  const [one, ...more] = parseTasks('my chat about python | the one from last month');
  assert.deepEqual([one.words, !!one.range, more.length], [['python'], true, 0]);
  assert.equal(aboutTime(parseTasks('my files')[0], '').mode, 'recent');
  for (const [t, want] of [['chat about python from claude', ''], ['the python script', 'Python'], ['the gif', 'picture'], ['my presentation', 'PowerPoint'], ['the video', 'video'], ['the video script about dogs', ''], ['the json file', 'JSON'], ['the txt file', 'text']]) assert.equal(fileType(t, t), want, t);
});

test('messages that were misread', () => {
  const asks = (t, here) => get(t, here).asks.map((a) => `${a.word}: ${a.query}`).join(' + ');
  assert.equal(asks('get the wedding colours from gemini'), 'gemini: the wedding colours', 'nothing can be handed over from there');
  assert.equal(asks('get the quote about courage from claude'), 'claude: the quote about courage');
  assert.deepEqual(get('i want a second opinion from claude').steps.map((s) => s.site), ['claude'], 'an opinion is new work');
  assert.deepEqual(get('lets solve the acm assignmnet from gemini solve 3 question here and 3 from claude and 1 from gemini').steps.map((s) => s.site), ['claude', 'gemini'], 'a share of the work');
  assert.equal(asks('can you find the conversation where Gemini helped me plan my sister\'s wedding?'), 'gemini: plan sisters wedding', 'not simply the latest chat');
  assert.equal(asks('get my gemini chat, not the one about football but the one about cricket'), 'gemini: cricket');
  for (const t of ['list my gemini chats', 'continue where i left off in gemini', 'compare this with what gemini said']) assert.equal(asks(t), 'gemini: latest', t);
  assert.equal(asks('get the chat from 24/12/2026 in gemini'), 'gemini: the chat from 24/12/2026');
  assert.equal(asks('get my resumé from gemini'), 'gemini: my resumé');
  assert.match(asks('get the पर्यावरण essay from gemini'), /पर्यावरण essay$/, 'words are never cut in half');
  assert.equal(asks('get my essay about claude monet from gemini'), 'gemini: my essay about claude monet');
  for (const t of ['send this to both', 'send this to the others', 'ask both if this is right']) assert.deepEqual(get(t).steps.map((s) => s.site), ['gemini', 'claude'], t);
  assert.equal(globalThis.__acbLimit.limitIn('You can’t generate more images today.')?.what, 'pictures');
});
