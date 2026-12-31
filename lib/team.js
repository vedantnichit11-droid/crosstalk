// Hands the work from one assistant to the next: collects what was made in this chat and opens the other assistant.
// The page there fills in the message (sites/team.js, sites/bridge.js). You press Enter.
import { chatFiles, lastAnswer } from './find.js';
import { isCut } from './code.js';
import { jobIn } from './job.js';
import { chatgptSource, claudeSource, geminiSource } from './sources.js';
import { closeTabs } from './tabs.js';
import { withAccount } from './account.js';
import { writeLog, NAME } from './log.js';
import { copilotOn } from './copilot.js';

const SITES = {
  chatgpt: { home: 'https://chatgpt.com', fresh: '/', source: (job) => chatgptSource(job, true) },
  claude: { home: 'https://claude.ai', fresh: '/new', source: (job) => claudeSource(job, true) },
  gemini: { home: 'https://gemini.google.com', fresh: '/app', source: (job, account) => geminiSource(job, account, true) },
  copilot: { home: 'https://copilot.com', fresh: '/home' }, // no source: its page reads the chat you are in (sites/copilot.js)
};
const MAX_FILES = 10; // the most Gemini accepts in one message
const MAX_CODE = 1000000; // characters in one file from the text of a chat
const KEEP = 3 * 3600000;
const PATH = /^(\/[\w-]+)*\/?$/;
const MARK = 'I am building something with several AI assistants, one after another.'; // starts the messages of sites/team.js
const UNNAMED = /^picture(?: \(\d+\))?(?:\.\w{1,8})?$/i;
const samePath = (path) => path.replace(/^\/u\/0(?=\/)/, ''); // Gemini uses both forms for the first account
const slot = (tab) => `team${tab}`;

const IN_CHAT = { chatgpt: /\/c\/[\w-]+\/?$/, claude: /^\/chat\/[\w-]+\/?$/, gemini: /\/(?:app|gem\/[\w-]+)\/[0-9a-f]+\/?$/i, copilot: /^\/chat\/conversation\/[\w-]+\/?$/ };
const APP = '(?:ChatGPT|Claude|(?:Google\\s+)?Gemini|(?:Microsoft\\s+)?Copilot)';
/** "Bakery website - Claude" -> "Bakery website". Empty if the tab only has the name of the app. */
const chatName = (title = '') => title.replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(new RegExp(`\\s*[-–—|]\\s*${APP}\\s*$|^\\s*${APP}\\s*[-–—|]\\s*`, 'gi'), '').replace(new RegExp(`^\\s*${APP}\\s*$`, 'i'), '').trim().slice(0, 80);

/** The chats that are open in tabs now, the one that is writing first, then the one you used last: { chats: [{ site, path, name, busy }] }. site: only of this AI. Not the chat that asks. */
async function openChats(site, sender) {
  const found = [];
  for (const [key, { home }] of Object.entries(SITES)) {
    if (site && site !== key) continue;
    for (const tab of await chrome.tabs.query({ url: `${home}/*` })) {
      const path = tab.url && new URL(tab.url).pathname;
      if (!path || tab.id === sender.id || !IN_CHAT[key].test(path) || !PATH.test(path)) continue;
      if (sender.url?.startsWith(home) && samePath(new URL(sender.url).pathname) === samePath(path)) continue; // the same chat in another tab
      if (!found.some((f) => f.site === key && samePath(f.path) === samePath(path))) found.push({ site: key, path, name: chatName(tab.title), tab: tab.id, used: tab.lastAccessed || 0 });
    }
  }
  found.sort((a, b) => b.used - a.used);
  // The page knows if its AI is writing, and how its chat began, because some tabs only say "Gemini". A sleeping tab does not answer.
  await Promise.all(found.slice(0, 20).map(async (c) => {
    const page = await Promise.race([chrome.tabs.sendMessage(c.tab, { type: 'team-name' }).catch(() => null), new Promise((r) => setTimeout(r, 800))]);
    c.busy = !!page?.busy;
    c.name ||= String(page?.said || '').slice(0, 80);
  }));
  const chats = [...found.filter((c) => c.busy), ...found.filter((c) => !c.busy)].slice(0, 6);
  return { chats: chats.map(({ site: s, path, name, busy = false }) => ({ site: s, path, name, busy })) };
}

/** What a tab is working on. Kept in memory only, never written to disk, and forgotten after three hours. */
async function keep(tab, team) {
  const all = await chrome.storage.session.get(null);
  const old = Object.keys(all).filter((k) => /^team\d+$/.test(k) && !(Date.now() - all[k].time < KEEP));
  if (!team) old.push(slot(tab));
  if (old.length) await chrome.storage.session.remove(old);
  if (!team) return;
  const save = () => chrome.storage.session.set({ [slot(tab)]: { ...team, time: Date.now() } });
  // There is room for 10 MB. The chats that were read last can be read again.
  await save().catch(async () => { await chrome.storage.session.remove('reads'); await save(); });
}

let opening = Promise.resolve(); // a new page may ask for its work before it is stored
async function take(tab) {
  await opening.catch(() => {});
  const { [slot(tab)]: team } = await chrome.storage.session.get(slot(tab));
  return team && Date.now() - team.time < KEEP ? team : null;
}

/**
 * The files after this step: new ones from this chat first, then the ones that were already there and did not change.
 * stopped: the assistant did not finish. Files that break off are marked (cut), and the last complete version of them goes along.
 */
function filesAfter(team, page, from, stopped = false) {
  const before = new Map((team.files || []).map((f) => [f.name.toLowerCase(), f]));
  const now = new Map();
  // A picture without a name is "picture" here, but it was attached as "picture.png".
  const known = (key) => before.has(key) || before.has(key.replace(/\.\w{1,8}$/, ''));
  // In a chat that was used before, only what was made since the work came back: its older files may be out of date by now.
  const start = team.at > 0 ? page.turns.findLastIndex((t) => t.role === 'You' && t.text.includes(MARK)) : -1;
  const all = chatFiles(start > 0 ? { ...page, turns: page.turns.slice(start) } : page, [], true).filter((f) => !f.web && !(f.text?.length > MAX_CODE));
  const list = all.filter((f) => !f.old && !f.other);
  if (stopped) {
    const newest = Math.max(...list.filter((x) => !x.mine).map((x) => x.turn ?? 0)); // what came before was finished
    for (const f of list.filter((x) => !x.mine && (x.open || (x.turn ?? 0) === newest) && isCut(x))) {
      f.cut = true;
      const whole = f.text && all.find((x) => x.old && x.name === f.name && x.text && !isCut(x) && x.text.length > 200);
      if (whole) list.push({ ...whole, name: f.name.replace(/(\.\w+)$/, ' (last complete version)$1') });
    }
  }
  const drawn = list.filter((f) => !f.mine && f.name === 'picture');
  const latest = Math.max(...drawn.map((f) => f.turn)); // several pictures in one answer belong together, older ones are earlier tries
  for (const f of [...list.filter((x) => !x.mine), ...list.filter((x) => x.mine)]) {
    const n = f.turn === latest ? drawn.filter((x) => x.turn === latest).indexOf(f) : 0;
    const name = n > 0 ? `picture (${n + 1})` : f.name;
    const key = name.toLowerCase();
    if (now.has(key) || (f.mine && known(key))) continue; // you attached that one here, it is not new
    const { turn, mine, old, open, ...file } = f;
    now.set(key, { ...file, name, from, by: mine ? 'you' : from });
  }
  const stays = ([key]) => !now.has(key) && !(drawn.length && UNNAMED.test(key));
  return [...now.values(), ...[...before].filter(stays).map(([, f]) => f)];
}

/** What to tell the next assistant about an answer that was not finished: { note, tail, files }. */
function unfinished(page, files, from) {
  const clip = (s) => (s.length > 3000 ? `${s.slice(0, 1200)}\n[…]\n${s.slice(-1700)}` : s);
  const answered = page.turns.length > 0 && page.turns.at(-1).role !== 'You';
  const answer = answered ? lastAnswer(page.turns) : '';
  const out = [];
  let room = 7500;
  for (const t of page.turns.slice(-8).reverse()) {
    const text = `${t.role}: ${clip(noteFrom(t.text, files, Infinity))}`;
    if (!t.text.trim() || (room -= text.length) < 0) continue;
    out.unshift(text);
  }
  // A long text, such as an essay, would not fit into the message.
  const said = noteFrom(answer, files, Infinity);
  const whole = said.length > 3000 ? [{ name: 'answer so far.txt', text: said, size: said.length, from, by: from, cut: true }] : [];
  return { note: out.join('\n\n'), tail: answer.replace(/^\[file: [^\n]*\]$/gm, '').trim().slice(-500), files: [...whole, ...files] };
}

/** The last messages of a chat, newest first in line for the room there is. For work that is handed over in the middle. */
function lastMessages(turns) {
  const out = [];
  let room = 7000;
  for (const t of turns.slice(-8).reverse()) {
    const text = `${t.role}: ${t.text.length > 3000 ? `${t.text.slice(0, 3000)}…` : t.text}`;
    if (!t.text.trim() || (room -= text.length) < 0) continue;
    out.unshift(text);
  }
  return out.join('\n\n');
}

/** What the assistant said, without the code that goes along as a file. */
function noteFrom(text, files, most = files.length ? 3000 : 8000) {
  const code = files.some((f) => f.text);
  const bare = (s) => s.replace(/\s+/g, '');
  // A prompt or a text in such a block is no file, so it has to stay.
  const kept = (block) => /^`{3,}\s*(?:text|txt|plaintext|plain|markdown|md|prompt)?\s*\n/i.test(block) && !files.some((f) => f.text && bare(f.text).includes(bare(block.replace(/^[^\n]*\n/, '')).slice(0, 80)));
  const said = (code ? text.replace(/(`{3,})[^\n]*\n[^]*?(?:\n\s*\1`*(?=\n|$)|$)/g, (block) => (block.length > 300 && !kept(block) ? '(code: see the attached files)' : block)) : text)
    .replace(/^\[file: [^\n]*\]$/gm, '').replace(/\[\[\s*(?:next\s|(?:chatgpt|gemini|claude)\s*[:：])(?:[^\]\n]|\](?!\]))*\]\]/gi, '').replace(/\n{3,}/g, '\n\n').trim();
  if (/^(?:\s*\((?:picture|code)\b[^()]*\))+$/.test(said)) return ''; // nothing but what is attached anyway
  return said.length > most ? `${said.slice(0, most)}…` : said;
}

/** Goes to the tab with this chat if it is still open, otherwise opens one. */
async function open(site, path, team, sender, inWindow = false) {
  const { home, fresh } = SITES[site];
  if (path) {
    const tab = (await chrome.tabs.query({ url: `${home}/*` })).find((t) => t.url && samePath(new URL(t.url).pathname) === samePath(path));
    if (tab) {
      await keep(tab.id, team);
      await chrome.tabs.update(tab.id, { active: true });
      if (tab.windowId !== sender.windowId) await chrome.windows?.update(tab.windowId, { focused: true });
      // A page that was open before the extension was updated does not answer, so it is loaded again.
      const heard = await chrome.tabs.sendMessage(tab.id, { type: 'team' }).catch(() => false);
      if (!heard) await chrome.tabs.reload(tab.id);
      return;
    }
  }
  let url = `${home}${path || fresh}`;
  if (site === 'gemini' && !path) {
    const { account } = await chrome.storage.local.get('account');
    url = withAccount(url, Number(account) || 0);
  }
  opening = (async () => {
    const tab = inWindow && chrome.windows?.create ? (await chrome.windows.create({ url, focused: true, incognito: !!sender.incognito })).tabs[0]
      : await chrome.tabs.create({ url, active: true, ...(sender.index === undefined ? {} : { index: sender.index + 1 }) });
    await keep(tab.id, team).catch(async () => { // an empty page would say nothing about it
      await chrome.tabs.remove(tab.id).catch(() => {});
      throw new Error('This is too much to hand over at once.');
    });
  })();
  await opening;
}

/**
 * from: the assistant that just finished, in the chat at `path`. plain: its answer as the page shows it, to hand over without
 * reading the chat, if that did not work. pass: it could not start, so the next one gets what this one got.
 * turns: the messages of this chat, if only its own page can read them.
 */
async function next({ team, from, path, plain, pass = false, turns: onPage }, sender) {
  const step = team.steps[team.at + 1];
  if (!SITES[from] || !SITES[step?.site]) throw new Error('There is no next step.');
  if (step.site === 'copilot' && !await copilotOn()) throw Object.assign(new Error('Copilot is not switched on yet. It is an extra, so I need your permission once.'), { turnOn: true });
  let { files = [], tail = '' } = team;
  let note = pass ? team.note : plain;
  let { goal, left = [] } = team;
  if (!pass) tail = '';
  if (plain === undefined && !pass) {
    const id = path.match(/\/(?:c|chat\/conversation|chat|app|gem\/[^/]+)\/([\w-]+)/)?.[1];
    if (!id || !PATH.test(path)) throw new Error('This chat has no address yet. Wait until the answer is finished and try again.');
    const job = { cancelled: false, tabs: new Set(), page: null };
    try {
      const account = Number(path.match(/^\/u\/(\d+)\//)?.[1] || 0);
      if (!SITES[from].source && !onPage?.length) throw new Error('I could not read this chat. Scroll to its end and try again.');
      const read = async () => (!SITES[from].source ? { turns: onPage.map(({ role, text }) => ({ role: String(role), text: String(text) })) } : SITES[from].source(job, account).read({ id, url: `${SITES[from].home}${path}` }, () => true));
      let page = await read();
      if (SITES[from].source && !lastAnswer(page.turns).trim()) { // just finished, and the site has not saved it yet
        await new Promise((r) => setTimeout(r, 2000));
        page = await read();
      }
      if (team.at === 0) { // the chat may be about other things too
        const { turns, left: others } = jobIn(page.turns, { start: team.said, mine: step.rescue ? '' : team.steps[0].task, asked: team.asked });
        left = others.filter((f) => !(f.text?.length > MAX_CODE / 5)).slice(0, MAX_FILES).map(({ turn, mine, ...f }) => ({ ...f, from, by: from }));
        // "how the chat began … what you said now"
        if (turns[0] !== page.turns[0] && goal.includes(' … ')) goal = `${turns.find((t) => t.role === 'You')?.text.slice(0, 1200) || ''} … ${goal.split(' … ').slice(1).join(' … ')}`;
        page = { ...page, turns };
      }
      files = filesAfter(team, page, from, !!step.rescue);
      if (step.rescue) ({ note, tail, files } = unfinished(page, files, from));
      else note = step.only && (!step.open || step.all) ? lastMessages(page.turns) : lastAnswer(page.turns);
      if (step.open && !step.all) { // a long prompt must arrive whole
        const whole = noteFrom(note, files, Infinity);
        if (whole.length > 8000) { files = [{ name: `text from ${NAME[from]}.txt`, text: whole, size: whole.length, from, by: from }, ...files]; note = ''; }
      }
    } finally { await closeTabs(job); }
  }
  const chats = { ...team.chats, ...(PATH.test(path) && !pass ? { [from]: path } : {}) };
  const more = [...files.slice(MAX_FILES).map((f) => f.name), ...(pass && team.more || [])].slice(0, 30);
  files = files.slice(0, MAX_FILES);
  if (step.open && step.path && !IN_CHAT[step.site].test(step.path)) throw new Error('I can’t find that chat any more.');
  const known = step.new ? undefined : (step.open && step.path) || chats[step.site]; // the chat you chose, or this assistant already worked on it, so go back to that chat
  await open(step.site, known, { goal, left, steps: team.steps, fixed: team.fixed, at: team.at + 1, files, more, tail, backup: team.backup, note: noteFrom(note || '', files, step.only || step.rescue ? 8000 : undefined), chats, path: known, sent: false }, sender, step.new === 'window');
  await keep(sender.id, null);
}

/** Writes in your own log how a handover went. */
const inLog = ({ team, from, pass }, tab) => {
  const step = team.steps[team.at + 1];
  const write = (...lines) => writeLog(tab, { kind: 'handover', said: team.said || team.goal, lines: [`From ${NAME[from]} to ${step?.open && step.path ? `the open ${NAME[step.site]} chat${step.name ? ` “${step.name}”` : ''}` : NAME[step?.site]}${step?.task ? `: ${step.task}` : ''}${pass ? ' (passed on unfinished)' : ''}`, ...lines] });
  return [(r) => { write('Its page was opened with the work'); return r; }, (e) => { write(`Did not work: ${e.message}`); throw e; }];
};

export function listen() {
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    const work = {
      'team-next': () => next(msg, sender.tab).then(() => ({ ok: true })).then(...inLog(msg, sender.tab)),
      'team-keep': () => keep(sender.tab.id, msg.team),
      'team-take': () => take(sender.tab.id),
      'team-open': () => openChats(SITES[msg.site] ? msg.site : '', sender.tab),
    }[msg.type];
    if (!work) return false;
    work().then(respond, (e) => respond(msg.type === 'team-next' ? { error: e.message, ...(e.turnOn ? { turnOn: true } : {}) } : null));
    return true;
  });
}
