// Copilot, the extra app: what is said about it, switching it on (lib/copilot.js), its tabs (lib/team.js) and its page (sites/copilot.js, copilot.html).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runPage } from './browser.js';
import { load } from '../lib/brain.js';

const file = readFileSync(new URL('../lib/model.bin', import.meta.url));
const model = load(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));

// ---- A browser with tabs and permissions ----
const heard = [];
const events = {};
const on = (name) => ({ addListener: (f) => { (events[name] ??= []).push(f); } });
const did = [];
const kept = {};
let allowed = false;
let scripts = [];
let tabs = [];
globalThis.chrome = {
  permissions: { contains: async () => allowed, onAdded: on('added'), onRemoved: on('removed') },
  storage: { local: { get: async () => ({}), set: async () => {} }, session: { get: async () => structuredClone(kept), set: async (o) => { Object.assign(kept, structuredClone(o)); }, remove: async () => {} } },
  runtime: { onMessage: { addListener: (f) => heard.push(f) }, onInstalled: on('installed'), onStartup: on('startup'), getURL: (p) => `ext/${p}` },
  windows: { update: async () => {}, create: async ({ url }) => { did.push(`window ${url}`); return { tabs: [{ id: 70 }] }; } },
  tabs: { query: async ({ url }) => tabs.filter((t) => t.url.startsWith([url].flat()[0].replace('*', ''))), create: async ({ url }) => { did.push(url); return { id: 50 }; }, update: async () => {}, sendMessage: async () => null, remove: async () => {} },
  scripting: { getRegisteredContentScripts: async () => scripts, unregisterContentScripts: async () => { scripts = []; }, registerContentScripts: async (list) => { scripts = list; }, executeScript: async ({ target, files }) => { did.push(`run ${target.tabId} ${files.at(-1)}`); return [{}]; } },
};
const { understand } = await import('../lib/understand.js');
(await import('../lib/team.js')).listen();
(await import('../lib/copilot.js')).listen();
const tell = (msg, tab) => new Promise((resolve) => { heard.forEach((l) => l(msg, { tab }, resolve)); });
const read = (text, here = 'chatgpt') => understand(model, `mr octi ${text}`, here);
const { sites } = globalThis.__acbNames;
const { plan, compose, follow } = globalThis.__acbTeam;

test('its name, also with typos, but not GitHub Copilot and the others', () => {
  const of = (t) => sites(t).map((s) => s.site).join();
  assert.equal(of('copilot, Copliot, co-pilot, co pilot and copilt'), 'copilot,copilot,copilot,copilot,copilot');
  assert.equal(of('GitHub Copilot, vs code copilot, office copilot, the copilots, a pilot'), '');
  assert.equal(plan('Make a site. You do the HTML, GitHub Copilot does the CSS.', 'chatgpt'), null);
  assert.deepEqual(plan('Make a site. You do the HTML, let Copilot do the CSS.', 'chatgpt'), { mine: 'the HTML', steps: [{ site: 'copilot', task: 'the CSS' }] });
});

test('make something here and work on it in a new chat', () => {
  const bees = 'make a prompt about bees';
  for (const [t, site, kind, here] of [
    [`${bees} and start working on it in a new copilot window`, 'copilot', 'window'], // how a user asked for this
    [`${bees} and start working on it in new window or new chat`, 'chatgpt', 'chat'],
    [`${bees} and start working on it in new window`, 'copilot', 'window', 'copilot'], [`${bees}, then run it in a new claude chat`, 'claude', 'chat'], [`${bees} and start working on it in copilot`, 'copilot', 'chat'],
    [`${bees} and do it in copilot in a new chat`, 'copilot', 'chat', 'gemini'], [`open a new copilot tab and ${bees} and start on it`, 'copilot', 'chat'], [`${bees}. Start working on it in a separate copilot session.`, 'copilot', 'chat'],
  ]) {
    const got = read(t, here);
    assert.deepEqual([got.mine, got.steps, got.now], [bees, [{ site, task: '', new: kind }], false], t);
  }
  // Nothing to make here first: the new chat gets the words
  for (const [t, text] of [['write a poem about rain in a new copilot chat', 'write a poem about rain'], ['open a new copilot chat and write a poem about rain', 'write a poem about rain'], ['start working on a bakery site in a new copilot window', 'work on a bakery site']]) {
    const { steps: [step], now } = read(t);
    assert.deepEqual([step.site, step.text, now], ['copilot', text, true], t);
  }
  // This chat goes over
  assert.deepEqual(read('continue this in a new chat', 'claude').steps, [{ site: 'claude', task: '', new: 'chat' }]);
  assert.deepEqual(read('send this to a new copilot chat and make it shorter').steps, [{ site: 'copilot', task: 'make it shorter', new: 'chat' }]);
  // What a site does with tabs is no wish for a new chat, and neither is what others do
  for (const t of ['make a site where links open in a new tab', 'make a button that opens a new window', 'how do i open a link in a new tab', 'write a poem about bees and give it to claude', 'make the html, let claude do the css in a new chat', 'get my logo from gemini']) assert.ok(!read(t).steps.some((s) => s.new), t);
  assert.ok(!understand(model, 'open a new window', 'chatgpt').steps.length, 'without his name');
});

test('Copilot next to the others', () => {
  assert.deepEqual(read('send this to copilot').steps, [{ site: 'copilot', task: '' }]);
  assert.deepEqual(read('tell my open copilot chat to use blue').steps, [{ site: 'copilot', task: '', open: true, text: 'use blue' }]);
  assert.deepEqual(read('get my logo from gemini', 'copilot').asks, [{ word: 'gemini', query: 'my logo' }]);
  assert.deepEqual(read('find my notes about bees', 'chatgpt').asks.map((a) => a.word), ['gemini', 'claude'], 'its chats cannot be searched, so he does not try');
  assert.deepEqual(read('find my notes about bees', 'copilot').asks.map((a) => a.word), ['chatgpt', 'gemini', 'claude']);
  const four = read('make a shop. You do the html, claude the css, gemini the js and copilot the texts');
  assert.deepEqual([four.mine, four.steps], ['the html', [{ site: 'claude', task: 'the css' }, { site: 'gemini', task: 'the js' }, { site: 'copilot', task: 'the texts' }]]);
});

test('the same AI again, in a new chat', () => {
  const steps = [{ site: 'copilot', task: 'make a prompt about bees' }, { site: 'copilot', task: '', new: 'chat' }];
  assert.deepEqual(follow({ steps, at: 0, fixed: true }, []), steps, 'it is not dropped as work for itself');
  const text = compose({ goal: 'make a prompt about bees and start working on it in a new chat', steps, at: 1, note: 'Draw a bee.' });
  assert.match(text, /do what the prompt that Copilot wrote says[^\n]*Do not rewrite or improve the prompt\./);
  assert.match(text, /\[start\]\nDraw a bee\.\n\[end\]/);
});

test('switching it on: only then his scripts are on its page', async () => {
  const run = async (name) => { for (const f of events[name]) await f({}); };
  await run('installed');
  assert.deepEqual(scripts, [], 'off at first');
  tabs = [{ id: 9, url: 'https://copilot.com/home' }];
  allowed = true;
  await run('added');
  assert.deepEqual([scripts[0].matches, scripts[0].js.at(-1)], [['https://copilot.com/*'], 'sites/copilot.js']);
  assert.deepEqual(did.splice(0), ['run 9 sites/copilot.js'], 'a page that is open already needs no refresh');
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)));
  assert.deepEqual(manifest.optional_host_permissions, scripts[0].matches);
  assert.deepEqual(scripts[0].js.slice(0, -1), manifest.content_scripts[0].js.slice(0, -1), 'the same parts as on the other pages');
  // At the start of the browser the scripts stay, so a page that loads right then has them
  const same = scripts;
  await run('startup');
  assert.equal(scripts, same);
  // The popup was opened, maybe because he is missing on a page
  assert.deepEqual(await tell({ type: 'copilot-state' }), { on: true });
  assert.deepEqual(await tell({ type: 'copilot-arrive' }), { error: '' });
  assert.deepEqual(did.splice(0), ['run 9 sites/copilot.js']);
  // The browser keeps him off the page, or a file is missing: he passes on what it says
  const { executeScript, registerContentScripts } = chrome.scripting;
  chrome.scripting.executeScript = async () => { throw new Error('Extensions are not allowed on copilot.com'); };
  assert.deepEqual(await tell({ type: 'copilot-arrive' }), { error: 'Extensions are not allowed on copilot.com' });
  Object.assign(chrome.scripting, { executeScript, registerContentScripts: async () => { throw new Error('Could not load file'); } });
  [scripts, tabs] = [[], []];
  assert.deepEqual(await tell({ type: 'copilot-arrive' }), { error: 'Could not load file' });
  Object.assign(chrome.scripting, { registerContentScripts });
  assert.deepEqual(await tell({ type: 'copilot-arrive' }), { error: '' }, 'and it is fine again');
  allowed = false;
  await run('removed');
  assert.deepEqual(scripts, []);
  assert.deepEqual(await tell({ type: 'copilot-state' }), { on: false });
});

test('its tabs: a new one, a new window, and what its page has read', async () => {
  const gpt = { id: 1, windowId: 1, index: 0, url: 'https://chatgpt.com/c/one' };
  const team = (step) => ({ goal: 'x', steps: [{ site: 'copilot', task: 'make a prompt' }, step], at: 0, files: [], chats: {} });
  const off = await tell({ type: 'team-next', team: team({ site: 'copilot', task: '' }), from: 'chatgpt', path: '/c/one', plain: 'Draw a bee.' }, gpt);
  assert.ok(off.turnOn && /not switched on/.test(off.error));
  assert.deepEqual(did.splice(0), [], 'nothing is opened');

  allowed = true;
  const me = { id: 2, windowId: 1, index: 1, url: 'https://copilot.com/chat/conversation/ab-1' };
  const page = '<!DOCTYPE html>\n<html>\n<body>\n<h1>Bees</h1>\n<p>They fly.</p>\n</body>\n</html>';
  const turns = [{ role: 'You', text: 'make a page about bees' }, { role: 'Copilot', text: `Here it is, bees.html:\n\`\`\`html\n${page}\n\`\`\`` }];
  const send = (step, more) => tell({ type: 'team-next', team: team(step), from: 'copilot', path: '/chat/conversation/ab-1', turns, ...more }, me);
  assert.deepEqual(await send({ site: 'copilot', task: '', new: 'window' }), { ok: true });
  assert.deepEqual(did.splice(0), ['window https://copilot.com/home'], 'not back to the chat that asks');
  assert.equal(kept.team70.path, undefined);
  assert.deepEqual(kept.team70.files.map((f) => [f.name, f.text.trim()]), [['bees.html', page]], 'its code goes along as a file');
  assert.deepEqual(await send({ site: 'claude', task: 'check it' }), { ok: true });
  assert.deepEqual(did.splice(0), ['https://claude.ai/new']);
  assert.match((await send({ site: 'claude', task: '' }, { turns: [] })).error, /could not read this chat/);

  tabs = [me, { id: 3, index: 2, url: 'https://copilot.com/chat/conversation/cd-2', title: 'Bakery website' }, { id: 4, index: 3, url: 'https://copilot.com/home', title: 'Microsoft Copilot' }];
  assert.deepEqual((await tell({ type: 'team-open', site: 'copilot' }, me)).chats, [{ site: 'copilot', path: '/chat/conversation/cd-2', name: 'Bakery website', busy: false }]);
});

const page = (scene) => runPage(`${new URL('./copilot.html', import.meta.url).href}#${scene}`);
test('the page: a prompt here, and the work in a new chat', async () => {
  const r = await page('new');
  assert.equal(r.error, undefined);
  assert.match(r.own[0], /^make a prompt about bees\n\(Give me only the finished prompt, in one code block\. Do not carry it out/);
  assert.match(r.own[1], /Copilot makes it first\. When it is done, I’ll offer to take it to a new Copilot chat/);
  assert.equal(r.own[2], 0, 'nothing was sent by itself');
  assert.match(r.offer[0], /Copilot … → Copilot|Copilot ✓ → Copilot \(new chat\)/);
  assert.ok(r.offer[1].includes('Hand over to a new Copilot chat'));
  assert.deepEqual([r.off.slice(0, 2), r.asked], [['Switch on Copilot', 'Try again'], 1]);
  assert.equal(r.next[0], 'copilot');
  assert.deepEqual(r.next[1][1], { site: 'copilot', task: '', new: 'window' });
  assert.match(r.next[2].at(-1).text, /^Here is your prompt:\n```html\nDraw a bee\.\nMake it round\.\n```$/);
  assert.match(r.search[0], /can’t search your old Copilot chats yet/);
  assert.deepEqual([r.search[2], r.sent], [0, 1]);
});
test('the page: long code is read completely, though only some lines are there', async () => {
  const r = await page('read');
  assert.equal(r.error, undefined);
  assert.ok(r.drawn, 'the test page is like the real one');
  assert.equal(r.turns[0].text, 'a page about bees');
  const [before, code, after] = r.turns[1].text.split('```');
  assert.equal(before, 'Bees\n- One: they fly\n- Two\n');
  assert.equal(code.split('\n').length, 122);
  assert.ok(code.startsWith('html\n<!DOCTYPE html>\n  <p>line 1</p>\n') && code.endsWith('  <p>line 118</p>\n</html>\n'));
  assert.equal(after, '\nSave it as bees.html.');
  assert.ok(r.clean, 'nothing is left on the page');
});
test('the page: work from another AI arrives', async () => {
  const [text, news, sent] = (await page('arrive')).filled;
  assert.match(text, /do what the prompt that ChatGPT wrote says/);
  assert.match(news, /The message is ready\. Check it and press Enter\./);
  assert.equal(sent, 0);
});
