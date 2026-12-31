// "Send this to my current Claude chat": reading it, and the message that arrives there. The tabs are in team.test.js, the pages in octi.html and team.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../lib/brain.js';
import { understand } from '../lib/understand.js';
import '../sites/limit.js';
import '../sites/team.js';

const file = readFileSync(new URL('../lib/model.bin', import.meta.url));
const model = load(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const read = (text, here = 'chatgpt') => understand(model, text, here);
const { compose, plan, MARK } = globalThis.__acbTeam;

test('into a chat that is open', () => {
  for (const [t, want, here] of [
    ['send this to my current claude chat', { site: 'claude' }], ['paste this prompt in the ongoing claude session', { site: 'claude' }], ['send these files to the claude chat that is open', { site: 'claude' }],
    ['paste it in the claude session that is going on', { site: 'claude' }], ['send this to claude in the current chat', { site: 'claude' }], ['put this in my cluade tab and ask it to fix the css', { site: 'claude', task: 'fix the css' }],
    ['send this whole chat to the session i have open in claude', { site: 'claude', all: true }], ['send this to my other claude chat', { site: 'claude' }, 'claude'],
    ['get this to the current working session', { site: '' }, 'claude'], // how a user asked for this, from one Claude chat to another
    ['paste this into my open claude chat: Make an apple.\nCompare gemini and claude.', { site: 'claude', text: 'Make an apple.\nCompare gemini and claude.' }],
  ]) {
    const got = read(`mr octi ${t}`, here);
    assert.deepEqual([got.steps, got.now, got.asks], [[{ task: '', open: true, ...want }], true, []], t);
  }
  assert.equal(read('send this to my current claude chat, mr octi').steps[0].open, true);
  // As a part of more
  const html = read('mr octi make the html and send it to my open claude chat to add css');
  assert.deepEqual([html.mine, html.steps, html.now], ['make the html', [{ site: 'claude', task: 'add css', open: true }], false]);
  const logo = read('mr octi get my logo from gemini and send it to my current claude chat');
  assert.deepEqual([logo.asks, logo.steps], [[{ word: 'gemini', query: 'my logo' }], [{ site: 'claude', task: '', open: true }]]);
  const apple = read('write a prompt for an apple and mr octi give it to my current gemini chat');
  assert.deepEqual([apple.mine, apple.steps], ['write a prompt for an apple', [{ site: 'gemini', task: '', open: true }]]);
});

test('telling a chat something: it gets your words, whatever they are', () => {
  for (const [t, want, here] of [
    ['tell my current wokring chat to stop', { site: '', text: 'stop' }], // how a user asked for this
    ['tell my current claude chat to stop and use blue instead', { site: 'claude', text: 'stop and use blue instead' }], ['ask the ongoing gemini sesion to add a map', { site: 'gemini', text: 'add a map' }],
    ['tell my other chatgpt chat to write shorter', { site: 'chatgpt', text: 'write shorter' }, 'chatgpt'], ['let my current claude chat know that the logo is ready', { site: 'claude', text: 'the logo is ready' }],
    ['tell my open claude chat to use this style', { site: 'claude', task: 'use this style' }],
  ]) {
    const got = read(`mr octi ${t}`, here);
    assert.deepEqual([got.steps, got.now, got.asks], [[{ task: '', open: true, ...want }], true, []], t);
  }
  // Said in another way: he shows the text and asks
  for (const [t, site, text] of [['my working chat should stop', '', 'stop'], ['make my current chat stop', '', 'stop'], ['do something with my other chat', '', 'do something']]) {
    const got = read(`mr octi ${t}`);
    assert.deepEqual([got.steps, got.asks, got.other], [[], [], { site, text }], t);
  }
  for (const t of ['stop', 'tell my current boss to stop', 'stop writing']) { const got = read(`mr octi ${t}`); assert.ok(!got.other && !got.steps.some((s) => s.open), t); }
});

test('a new chat, a search, and what is not for him stay as they are', () => {
  for (const t of ['send this chat to claude', 'send the current chat to claude', 'hand this over to claude']) assert.deepEqual(read(`mr octi ${t}`).steps, [{ site: 'claude', task: '' }], t);
  assert.deepEqual(read('mr octi what did i say in my current claude chat about bees').asks, [{ word: 'claude', query: 'bees' }]);
  assert.deepEqual(read('mr octi find my logo in the open gemini chat').asks, [{ word: 'gemini', query: 'my logo' }]);
  for (const [t, here] of [['send this to my other claude chat', 'claude'], ['put this in the current conversation'], ['write an email to the other session chair']]) assert.deepEqual(read(t, here).steps, [], t);
});

test('the message for a chat that knows what it is about', () => {
  const to = (step, from = 'chatgpt', more = {}) => compose({ goal: 'x', steps: [{ site: from, task: '' }, { site: 'claude', task: '', open: true, only: true, ...step }], at: 1, note: 'A red apple [[claude: x]]', ...more });
  const t = to({}, 'chatgpt', { files: [{ name: 'index.html' }] });
  assert.equal(t, 'I am bringing this over from my chat with ChatGPT. Everything you need is in this message, so do not search my other chats.\nUse it for what we are doing here.\nAttached files: index.html\nWhat ChatGPT wrote there:\n[start]\nA red apple [ [claude: x]]\n[end]');
  assert.match(to({ task: 'fix the css.' }, 'claude'), /from another chat with you\.[^\n]*\nWhat to do with it: fix the css\.\n/);
  assert.match(to({ all: true }), /The last messages of that chat:/);
  for (const m of [to({}), to({}, 'claude')]) { assert.match(m, MARK); assert.equal(plan(m, 'claude'), null, 'it starts nothing there'); }
});
