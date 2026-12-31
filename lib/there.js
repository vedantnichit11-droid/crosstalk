// "Send this to my current Claude chat" and "tell my working chat to use blue": a chat that is already open, and not a new one.
// These are rules and not the language model, because the model only knows the names of the AIs and not which chat is meant.
import '../sites/names.js';
import { oneTypo } from './text.js';

const { sites, called, without } = globalThis.__acbNames;
const CHATS = 'chats?|chta|caht|cht|sessions?|conversations?|convos?|threads?|tabs?|windows?';
const NOWS = 'already|currently|still|current|ongoing|on-going|open|opened|running|active|existing|working|other';
const LONG = { chat: ['session', 'conversation'], now: ['currently', 'current', 'ongoing', 'running', 'existing', 'working'] }; // "wokring" is meant too
const IS_OPEN = "(?:(?:that|which)\\s+)?(?:(?:is|i have|i['’]?ve|i am|i['’]?m|that['’]?s)\\s+)?(?:(?:already|currently|still)\\s+)?(?:open|going on|ongoing|running|active|in progress|working (?:in|on))(?:\\s+(?:right\\s+)?now)?";
const GIVE = /^(?:(?:please|pls|plz|ok|okay|now|then|and|can you|could you|i want you to|just)[\s,]+)*(?:send|give|paste|put|move|pass|hand|share|transfer|forward|get|bring|take|copy|add|drop|insert)\b/i;
const ALL_OF_IT = /\b(?:chat|conversation|discussion|everything|whole|all|work)\b/i;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Where an open chat is named: { from, to, site }, or null. site is '' if you did not say which AI.
 */
function place(text, lead = '\\b(?:to|into|in|inside|on)\\s+') {
  const typed = [...new Set(text.slice(0, 200).toLowerCase().match(/[a-z]{6,13}/g) || [])];
  const typos = (right) => typed.filter((w) => right.some((r) => r !== w && r[0] === w[0] && oneTypo(r, w))).map((w) => `|${w}`).join('');
  const CHAT = `(?:${CHATS}${typos(LONG.chat)})`;
  const NOW = `(?:${NOWS}${typos(LONG.now)})`;
  const names = sites(text.slice(0, 400));
  const ai = names.length ? `(?:${[...new Set(names.map((n) => escape(text.slice(n.from, n.to))))].join('|')})` : '(?!)';
  const at = `(?:\\s+(?:in|on|of|with|at)\\s+${ai}\\b)?`;
  const forms = [
    `(?:(?:the|my|that|an?)\\s+)?(?:${NOW}\\s+)+(?:${ai}\\s+)?(?:${NOW}\\s+)*${CHAT}\\b${at}(?:\\s+${IS_OPEN}\\b)?${at}`, // my current Claude chat
    `(?:(?:the|my|that|an?)\\s+)?(?:${ai}\\s+)?${CHAT}\\b${at}\\s+${IS_OPEN}\\b${at}`, // the Claude chat that is open
    `(?:(?:the|my|that)\\s+)?${ai}\\s+(?:tab|window)\\b`, // my Claude tab
    `${ai}\\s*,?\\s+(?:in|into)\\s+(?:the|my|that)\\s+(?:${NOW}\\s+)+${CHAT}\\b`, // to Claude in the current chat
  ];
  const m = text.slice(0, 600).match(new RegExp(`${lead}(?<there>${forms.join('|')})`, 'i'));
  if (!m) return null;
  const to = m.index + m[0].length;
  const from = to - m.groups.there.length;
  return { from, to, start: m.index, site: names.find((n) => n.from >= from && n.to <= to)?.site || '' };
}

/**
 * "Tell my working chat to stop", "ask my open Claude chat to use blue": the chat gets these words as a message, whatever they are.
 */
function tell(text) {
  const found = place(text, '^(?:(?:please|pls|plz|ok|okay|now|then|and|can you|could you|just|go)[\\s,]+)*(?:tell|ask|message|inform|warn|notify|let)\\s+');
  const words = found && text.slice(found.to).replace(/^[\s,:]*(?:(?:to|that|know(?:\s+that)?)\b[\s,:]*)?/i, '').trim();
  if (!words || words.length < 2) return null;
  const step = { site: found.site, task: '', open: true };
  // "…to use this style": then what is here has to go along
  return /\b(?:this|these)\b/i.test(words) ? { ...step, task: words.replace(/[\s.!?]+$/, '').slice(0, 300) } : { ...step, text: words };
}

/**
 * Said in another way, such as "my working chat should stop": { site, text }, or null. Only a guess, so he shows the text and asks.
 */
export function maybeThere(said) {
  const text = without(said);
  const found = place(text, '\\b');
  if (!found) return null;
  const before = text.slice(0, found.from).replace(/\b(?:to|into|in|inside|on|with|for|at|of)\s*$/i, '').replace(/^\s*(?:(?:please|pls|can you|could you|make|have|get|say|write)\b[\s,]*)+/i, '').trim();
  const after = text.slice(found.to).replace(/^[\s,:]*(?:(?:to|that|should|must|shall|has to|needs? to|can)\b[\s,:]*)?/i, '').trim();
  return { site: found.site, text: `${before} ${after}`.trim() || text };
}

/**
 * What a message to Mr Octi says about an open chat, or null.
 *   step: all it asks for is to take something there: { site, task, open: true, all: the whole chat and not only the last answer, text: this and nothing else }
 *   text, site: it asks for more, so the model has to read it, with only the name of the AI in the place of the chat.
 */
export function there(said, here) {
  const text = without(said);
  const told = tell(text);
  if (told) return { step: told };
  const found = place(text);
  if (!found) return null;
  const { from, to, start, site } = found;
  const thing = text.slice(0, start).match(GIVE) && text.slice(0, start).replace(GIVE, '').trim();
  const simple = thing !== null && thing.split(/\s+/).length <= 12 && !sites(thing).length && !/\b(?:and|then|from)\b|[.;\n]/i.test(thing);
  if (!simple) return site && site !== here ? { site, text: `${called(said) ? 'Mr Octi, ' : ''}${text.slice(0, from)}${site}${text.slice(to)}` } : null;
  const step = { site, task: '', open: true, ...(ALL_OF_IT.test(thing) ? { all: true } : {}) };
  const rest = text.slice(to);
  const own = rest.match(/^\s*(?::|\n)\s*([^]{2,})$/)?.[1].trim();
  if (own) return { step: { ...step, text: own } };
  step.task = rest.replace(/^[\s,.!?-]+/, '').replace(/^(?:(?:please|pls|plz|now|and|then|so(?:\s+that)?|to|for|it|can|should|(?:ask|tell|let)\s+(?:it|him|her|them)(?:\s+to)?)\b[\s,]*)+/i, '').replace(/[\s.!?]+$/, '').slice(0, 300);
  return { step };
}
