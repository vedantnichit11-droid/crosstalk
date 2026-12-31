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

// ---- "Make a prompt about a bakery site and start working on it in a new Copilot window" ----
const FRESH = '(?:(?:brand[ -])?new|fresh|separate|another|different|clean|blank|empty)';
const DO_IT = '(?:please\\s+)?(?:(?:start|begin|go|keep|continue)(?:\\s+(?:to|on|and))?\\s+)?(?:work(?:ing)?(?:\\s+on)?|start(?:ing)?(?:\\s+(?:on|with))?|begin(?:\\s+with)?|continue(?:\\s+(?:on|with))?|do(?:ing)?|run(?:ning)?|us(?:e|ing)|try(?:ing)?|execut(?:e|ing)|carry(?:ing)?\\s+out|follow(?:ing)?|build(?:ing)?|mak(?:e|ing)|creat(?:e|ing)|generat(?:e|ing)|send(?:ing)?|giv(?:e|ing)|put(?:ting)?|past(?:e|ing)|open(?:ing)?|tak(?:e|ing)|mov(?:e|ing)|hand(?:ing)?(?:\\s+over)?)';
const IT = '(?:it|this|that|them|everything|(?:the|this|that|your)\\s+(?:whole\\s+|same\\s+|finished\\s+)?(?:prompt|result|text|chat|conversation|work|project|task|job|idea|plan))';
// "…and start working on it": what comes before that is made here first
const THEN_DO = new RegExp(`^([^]+?)(?:\\s*[,.;]\\s*(?:and\\s+)?(?:then\\s+)?|\\s+(?:and|then)\\s+(?:then\\s+)?)(${DO_IT}(?:\\s+${IT})?(?:\\s+(?:now|directly|right away|there))?|let\\s+(?:it|him|them)\\s+${DO_IT}(?:\\s+${IT})?)$`, 'i');
const ONLY_DO = new RegExp(`^(?:(?:please|pls|plz|now|ok|okay|just|can you|could you)[\\s,]+)*${DO_IT}\\s+${IT}(?:\\s+(?:over|now))?$`, 'i');
const MAKES = /\b(?:make|create|build|write|design|draw|generate|develop|plan|prepare|draft|give me|think of|come up with)\b/i;
const START = /^(?:(?:please|pls|plz|now|ok|okay|just|can you|could you)[\s,]+)*(?:open|start|make|create|begin)\s+$/i; // "open a new Copilot window and…"
const ABOUT_TABS = /\b(?:opens?|opening|opened|links?|buttons?|that|which|when|if|how)\b[^,.;]*$/i; // "a site whose links open in a new tab" is what the site does

const WORKS = /\b(?:start|begin|work|run|do|use|try|execute|carry|follow|continue|build)/i;
const tidy = (s) => s.replace(/^[\s,.:;]*(?:(?:and|then|so|also)\b[\s,]*)*/i, '').replace(/[\s,.;:]+$/, '');

/**
 * What a message says about a new chat, or null:
 *   { mine, step: { site, task, new: 'chat' | 'window' } }: `mine` is made here first, if there is something. site can be the AI you are in.
 *   step.text: nothing is made here, so the new chat only gets these words.
 */
export function anew(said, here) {
  const text = without(said).replace(/\s+/g, ' ').replace(/[\s.!]+$/, '');
  if (text.length > 3000 || /^(?:how|why|what|when|where|who|which|does|did|is|are)\b/i.test(text)) return null;
  const all = sites(text);
  const ai = all.length ? `(?:${[...new Set(all.map((n) => escape(text.slice(n.from, n.to))))].join('|')})` : '(?!)';
  const NEW_CHAT = `(?:(?:an?|the|my|one)\\s+)?${FRESH}\\s+(?:${ai}\\s+)?(?:${CHATS})\\b`;
  const at = `(?:\\s+(?:in|on|of|with|at|using)\\s+${ai}\\b)?`;
  const place = `(?:${NEW_CHAT}(?:\\s+or\\s+(?:(?:an?|the)\\s+)?(?:${FRESH}\\s+)?(?:${ai}\\s+)?(?:${CHATS})\\b)*${at}|(?:(?:an?|the)\\s+)?${FRESH}\\s+${ai}\\b|${ai}\\s*,?\\s+(?:in|on)\\s+${NEW_CHAT})`;
  const m = text.match(new RegExp(`(?:^|\\s)(?:in|into|to|on|inside|with|using)\\s+(?<there>${place})`, 'i'));
  const first = !m && text.match(new RegExp(`(?<there>${place})(?:\\s*[,:]\\s*(?:and\\s+)?|\\s+(?:and|to|where you|then)\\s+)`, 'i'));
  if (!m && !(first && START.test(text.slice(0, first.index)))) {
    // "…and start working on it in Copilot": that opens a new chat too
    const [, job, name] = text.match(new RegExp(`^([^]+?)\\s+(?:in|on|with|using)\\s+(${ai})(?:\\s+(?:now|directly|right away))?$`, 'i')) || [];
    const [, make, go] = job?.match(THEN_DO) || [];
    const site = name && sites(name)[0]?.site;
    return go && site !== here && MAKES.test(make) && WORKS.test(go) && !sites(make).some((n) => n.site !== site) ? { mine: tidy(make), step: { site, task: '', new: 'chat' } } : null;
  }
  const { there: words } = (m || first).groups;
  const named = sites(words)[0]?.site;
  const others = [...new Set(all.map((n) => n.site))].filter((s) => s !== here);
  if (!named && others.length > 1) return null; // who should do what is for the model
  const site = named || others[0] || here;
  const step = { site, task: '', new: /\bwindows?\b/i.test(words) && !/\bor\b/i.test(words) ? 'window' : 'chat' };

  if (!m) { // "open a new Copilot window and make a prompt about bees and start on it"
    const job = tidy(text.slice(first.index + first[0].length));
    const [, make, go] = job.match(THEN_DO) || [];
    return go && MAKES.test(make) ? { mine: tidy(make), step } : job.length > 2 ? { mine: '', step: { ...step, text: job } } : null;
  }
  const before = tidy(text.slice(0, m.index));
  const after = tidy(text.slice(m.index + m[0].length));
  if (!before && !after) return null;
  if (!named && ABOUT_TABS.test(before) && !THEN_DO.test(before)) return null;
  const [, make, go] = before.match(THEN_DO) || [];
  // The name of the other AI can be in the part before: "make a prompt for Copilot and start on it in a new window".
  if (go && MAKES.test(make)) return { mine: tidy(make), step: { ...step, task: after.slice(0, 300) } };
  if (ONLY_DO.test(before)) return { mine: '', step: { ...step, task: after.slice(0, 300) } }; // this chat goes over
  if (sites(before).length || others.some((s) => s !== site)) return null; // someone else has a part too
  if (GIVE.test(before) && !MAKES.test(before)) return null; // "send my logo to a new Claude chat": the model reads it
  const job = [before, after].filter(Boolean).join('. ');
  return MAKES.test(before) || new RegExp(`^${DO_IT}\\s+\\S`, 'i').test(before) || after ? { mine: '', step: { ...step, text: job.replace(/^start\s+(?=work)/i, '').replace(/^working\b/i, 'work') } } : null;
}
