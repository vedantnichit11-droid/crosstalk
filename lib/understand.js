// "Mr Octi, get my logo from Gemini and let Claude write the slogan": turns a message into what he has to do.
// The model (brain.js) labels each word, and this puts the labels together. Labels:
//   y: part of the AI you are in. a, b, ab: tasks of the first and second other AI, and of both. t: what to look for.
//   On the name of an AI: S look there, H it gets this chat, W it does a part, L it goes on if the limit runs out, R back to this one at the end.
import '../sites/names.js';
import '../sites/team.js';
import { load, readAll } from './brain.js';
import { fileType, parseRequest, plain } from './text.js';
import { takeDates } from './dates.js';
import { writeLog, NAME } from './log.js';
import { there, maybeThere, anew } from './there.js';

const { sites, called, without } = globalThis.__acbNames;
const ALL = ['chatgpt', 'gemini', 'claude', 'copilot'];
const LOOK = ALL.filter((s) => s !== 'copilot'); // whose chats can be searched
const DATE = /^\d{1,2}(?:\/\d{1,2}|([/.-])\d{1,2}\1(?:20)?\d\d)$/; // 24/12 or 24.12.2026
const WORD = /(?<![\w/.-])\d{1,2}(?:([/.-])\d{1,2}\1(?:20)?\d\d|\/\d{1,2})(?![\w/-])|[a-z0-9_+#\u00c0-\u024f]+(?:[.'’][a-z0-9_+#\u00c0-\u024f]+)*|->|→|\n|[\p{L}\p{M}]+|[^\s\p{L}\p{M}]/giu; // as in the training. A word in another alphabet stays whole
// Words that say nothing by themselves
const EMPTY = /^(?:(?:a|an|the|this|that|these|those|it|its|them|all|of|my|your|our|me|you|i|we|chats?|conversations?|everything|whole|part|work|job|some|things?|something|stuff|here|there|now|please|pls|rest|where|left|stopped|off)\b[\s.,!?'’]*)*$/i;
// "What did I do in Gemini yesterday?" has nothing to look for, but a time.
const TIME = /\b(?:yesterday|today|(?:last|this|past)\s+(?:night|week|weekend|month|year)|(?:\d+|a|two|three|few)\s+(?:days?|weeks?|months?)\s+ago|(?:very\s+)?first|earliest|oldest)\b/i;
// "A summary of my latest [Gemini chat]": you named the chat, so the words before it are not to look for. A kind of file is: "the PDF from my last chat".
const THAT_CHAT = /^(.+?)\s+(?:from|of|in|on|about)\s+((?:my|the|our)\s+(?:very\s+)?(latest|last|newest|most recent|first|earliest|oldest))$/i;
const COMES_ALONG = /^(?:(?:the|this|that|all|of|my|your|our|whole|and|code|files?|answers?|texts?|results?|project|website|output)\b[\s.,!]*)*$/i;

/** The words as the model knows them. Names become <a>, <b> (in the order they come), <h> for the AI you are in, and <o> for Mr Octi. */
function wordsOf(text, here) {
  const words = [];
  const order = [];
  const put = (from, to) => { for (const m of text.slice(from, to).matchAll(WORD)) words.push({ w: DATE.test(m[0]) && m[0] !== '24/7' ? 'yesterday' : plain(m[0]), from: from + m.index, to: from + m.index + m[0].length }); };
  const him = called(text);
  let at = 0;
  if (him) { put(0, him.from); words.push({ w: '<o>', ...him }); at = him.to; }
  for (const { site, from, to } of sites(text)) {
    if (from < at) continue;
    put(at, from);
    at = to;
    if (site !== here && !order.includes(site)) order.push(site);
    words.push({ w: site === here ? '<h>' : order.indexOf(site) ? '<b>' : '<a>', site, from, to });
  }
  put(at, text.length);
  return { words, order, him: !!him };
}

function ofThatChat(query) {
  const [, what, chat, order] = query.match(THAT_CHAT) || [];
  if (!what) return query;
  const kind = what.split(' ').at(-1);
  return fileType(kind) ? `the ${order} ${kind}` : chat;
}

/** "Send this to both": the two other AIs, if you named none. */
const BOTH = /\b(to|ask|tell|let|with|by|in|from)\s+(?:both|the other (?:two|ones?|ais?)|the others|(?:both|all)(?: of)? (?:the )?(?:others?|them|ais|apps))(?=\s*[,.!?]*\s*(?:$|and\b|to\b|do\b|if\b|what\b|for\b|about\b))/i;
function bothNamed(text, here) {
  if (!called(text) || sites(text).length || !LOOK.includes(here)) return text;
  return text.replace(BOTH, `$1 ${LOOK.filter((s) => s !== here).join(' and ')}`);
}

// Words that say what to do, not what it is about
const DOING = /^(?:summari[sz]e|list|delete|remove|clear|check|compare|read|review|search|explain|continue|helped|help|told|gave|said|say|says|suggested|recommended|mentioned|much|many|again|bring|grab|pull|import|back|over|here|there|earlier|only|please|chat|chats|happened|going|let|lets|see|use|using|based)$/i;
const NEWEST = /\b(?:latest|last|newest|recent(?:ly)?|current(?:ly)?|continue|left off|stopped|this|that|it|again|everything)\b/i;
/**
 * The name of the AI was understood, but not what to look for: "find the chat where Gemini helped me plan my sister's wedding". Opening your
 * latest chat would be wrong, so the words that are left are the topic. '' if there are none.
 */
function leftWords(text) {
  const rest = text.replace(/\bnot (?:the |that )?(?:one|chat)s?\b.*?\bbut\b/i, ' ');
  if (NEWEST.test(rest)) return '';
  const { words, mode } = parseRequest(rest);
  const own = words.filter((w) => !DOING.test(w));
  return mode === 'search' && (own.length > 1 || (own.length && /\b(?:about|on|where|regarding)\b/i.test(rest))) ? own.slice(0, 8).join(' ') : '';
}

/** What to look for, and where: [{ word, query }]. left: the words that got no label. */
function searches(text, here, him, topics, places, left) {
  const found = topics.filter((t) => !EMPTY.test(t.text));
  if (!places.length) { // no AI was named, so look in both. Only if you asked him
    if (!him || !found.length) return [];
    places = LOOK.filter((s) => s !== here).map((site) => ({ site }));
  }
  const names = [...new Set(places.map((p) => p.site))];
  // "The photo from Gemini and the text from Claude" are two different things. "The photo and the text from Gemini and Claude" are not.
  const row = [...found, ...places].sort((a, b) => a.i - b.i);
  const pairs = names.length > 1 && found.length === names.length && row.length === 2 * names.length && row.every((x, i) => !i || !!x.site !== !!row[i - 1].site);
  const query = (list) => ofThatChat(list.map((t, i) => `${!i ? '' : t.more ? ' ' : ' | '}${t.text.replace(/[\s|[\]]+/g, ' ').trim().slice(0, 100)}`).join('')) || text.match(TIME)?.[0] || takeDates(text.replace(/['’]/g, '')).range?.said || leftWords(left) || 'latest';
  return names.map((word) => ({ word, query: query(pairs ? [found[places.findIndex((p) => p.site === word)]] : found) }));
}

/**
 * Reads a message to Mr Octi. "Get the logo from Gemini" while you are in Gemini means your other chats there. The model learned that the name
 * of the AI you are in is no place to search, so then it reads the message once more as if you were in another one.
 */
export function understand(model, text, here) {
  const him = called(text);
  const open = there(text, here); // "to my current Claude chat"
  if (open?.step && (him || (open.step.site && open.step.site !== here))) {
    return { asks: [], anywhere: false, steps: [him ? open.step : { ...open.step, all: true }], now: true, mine: '', backup: [], sure: 0.95 };
  }
  if (open?.text) {
    const found = understand(model, open.text, here);
    if (found.steps.some((s) => s.site === open.site)) return { ...found, steps: found.steps.map((s) => (s.site === open.site && !s.last ? { ...s, open: true } : s)) };
  }
  // "Make a prompt about bees and start working on it in a new Copilot window"
  const fresh = anew(text, here);
  if (fresh && (him || (fresh.mine && fresh.step.site !== here))) return { asks: [], anywhere: false, steps: [fresh.step], now: !fresh.mine, mine: fresh.mine, backup: [], sure: 0.95 };
  // The model knows two other AIs. With three, the simple rules read who does what.
  const row = him && new Set(sites(text).map((s) => s.site).filter((s) => s !== here)).size > 2 && globalThis.__acbTeam.plan(without(text), here);
  if (row) return { asks: [], anywhere: false, steps: row.steps, now: false, mine: row.mine, backup: [], sure: 0.95 };
  if (him?.last || him?.middle) text = `Mr Octi, ${without(text)}`;
  text = bothNamed(text, here);
  const { named, ...found } = reading(model, text, here);
  if (him && !found.asks.length && !found.steps.length && !found.backup.length) { // nothing was understood, but another chat is named
    const other = maybeThere(text);
    if (other) return { ...found, other };
  }
  const names = new Set(sites(text).map((s) => s.site));
  const outside = ALL.find((s) => s !== here && !names.has(s));
  if (!names.has(here) || !outside || !called(text)) return found;
  const { named: places, ...other } = reading(model, text, outside);
  if (!places.includes(here)) return found;
  const own = other.steps.filter((s) => s.site === here).map((s) => s.task);
  return { ...other, steps: other.steps.filter((s) => s.site !== here), mine: [other.mine, ...own].filter(Boolean).join(' ') };
}

// "3 questions here and 3 from Claude", "a second opinion from Claude": that is new work for it, not something to find there.
const SHARE = /^(?:\d+|one|two|three|four|five|six|half|opinions?|feedback|advice|help|input)$/i;

/**
 * { asks: what to search, anywhere: you did not say where, steps: who does what next, now: this chat goes over right away, mine: the part of the AI you are in,
 *   backup: who goes on if the limit runs out, sure: 0 to 1, named: the AIs you named as a place to search }
 */
function reading(model, text, here) {
  const { words, order, him } = wordsOf(text, here);
  const labels = readAll(model, words.map((x) => x.w));
  // "Get the wedding colours from Gemini": you can't hand something over from there, whatever the model thinks.
  words.forEach(({ site }, i) => {
    if (!site || site === here || !/^[WHL]$/.test(labels[i][0])) return;
    let k = i - 1;
    while (/^(?:my|the|our|old|other)$/i.test(words[k]?.w || '')) k--;
    if (!/^from$/i.test(words[k]?.w || '') || SHARE.test(words[k - 1]?.w || '')) return;
    labels[i] = ['S', labels[i][1]];
    if (words.some((x, n) => n !== i && x.site === site && /^[WH]$/.test(labels[n][0]))) return;
    const own = order.indexOf(site) ? 'b' : 'a';
    for (const l of labels) if (l[0] === own) l[0] = 't';
  });
  const places = []; // the names with a role
  const spans = []; // words next to each other with the same label
  let sure = 1;
  words.forEach(({ w, site, from, to }, i) => {
    const [label, p] = labels[i];
    const back = label === 'R' && (site === here || /^(?:you|u)$/i.test(w));
    if (back || (site && site !== here && /^[WHSL]$/.test(label))) {
      places.push({ site: back ? here : site, role: label, i });
      sure = Math.min(sure, p);
    }
    if (!/^(?:y|a|b|ab|t)$/.test(label)) return;
    const open = spans.at(-1);
    // It can miss a word or two in the middle of what to look for.
    const gap = words.slice((open?.end ?? 0) + 1, i);
    const goesOn = open?.label === label && (!gap.length || (label === 't' && gap.length < 3 && !gap.some((x) => x.site || /^(?:and|or|[^a-z0-9])$/i.test(x.w))));
    if (goesOn) { Object.assign(open, { end: i, to }); return; }
    // more: "the PDF from my Claude chat about biology" is one thing, "the PDF from Claude and the logo" are two.
    spans.push({ label, i, end: i, from, to, more: !gap.some((x) => /^(?:and|or|also|[,;.!?\n])$/i.test(x.w)) });
  });
  for (const s of spans) s.text = text.slice(s.from, s.to);
  const part = (...names) => spans.filter((s) => names.includes(s.label)).map((s) => s.text).join(' ').replace(/\s+/g, ' ').slice(0, 300);
  const over = places.some((p) => p.role === 'H');
  const mine = part('y');
  const steps = [];
  for (const { site, role } of places) {
    if (role === 'R') steps.push({ site, last: true });
    if (!/^[WH]$/.test(role) || steps.some((s) => s.site === site && !s.last)) continue;
    const task = part(order.indexOf(site) ? 'b' : 'a', 'ab');
    steps.push({ site, task: EMPTY.test(task) || (over && COMES_ALONG.test(task)) ? '' : task });
  }
  if (steps.every((s) => s.last)) steps.length = 0;
  const look = places.filter((p) => p.role === 'S');
  const asks = searches(text, here, him, spans.filter((s) => s.label === 't'), look, words.filter((x, i) => labels[i][0] === 'O' && !x.site && x.w !== '<o>').map((x) => text.slice(x.from, x.to)).join(' '));
  return {
    asks, anywhere: asks.length > 0 && !look.length, steps, now: over && !mine, mine,
    backup: [...new Set(places.filter((p) => p.role === 'L').map((p) => p.site))], sure, named: look.map((p) => p.site),
  };
}

let brain; // loaded when it is needed for the first time
function theBrain() {
  brain ??= fetch(chrome.runtime.getURL('lib/model.bin')).then((r) => r.arrayBuffer()).then(load);
  brain.catch(() => { brain = undefined; });
  return brain;
}
/** What was understood, for your own log. */
function inWords(found) {
  if (!found) return ['Not clear, or meant for the AI itself'];
  const { asks, steps, now, mine, backup } = found;
  const out = [...asks.map((a) => `Search ${NAME[a.word]} for “${a.query}”`), ...(mine ? [`First, here: “${mine}”`] : []),
    ...steps.map((s) => `${now ? 'Right away' : 'Then'}: ${s.open ? `${NAME[s.site] ? `an open ${NAME[s.site]} chat` : 'an open chat'} gets it${s.task ? `: “${s.task}”` : ''}` : `${s.new ? `a new ${NAME[s.site]} chat` : NAME[s.site]}${s.task || s.text ? ` does “${s.task || s.text}”` : ' takes over'}`}`), ...(backup.length ? [`If a limit comes: ${backup.map((b) => NAME[b] || b).join(', ')}`] : [])];
  return out.length ? out : ['Not clear, or meant for the AI itself'];
}

/** Answers the pages (sites/octi.js). If the model does not work, the answer is null and the message goes to the AI as usual. */
export function listen() {
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg.type !== 'understand' || !ALL.includes(msg.here)) return false;
    theBrain().then((model) => understand(model, String(msg.text), msg.here)).then((found) => {
      if (msg.named) writeLog(sender?.tab, { kind: 'octi', said: msg.text, lines: inWords(found) }); // only what you said to Mr Octi, never your other messages
      respond(found);
    }).catch(() => respond(null));
    return true;
  });
}
