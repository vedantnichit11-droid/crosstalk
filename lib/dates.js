// Finds a time in a request, such as "yesterday", "last week" or "march 2026". No browser APIs, so it can be tested in Node.
const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = `${FULL.join('|')}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec`;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const PRE = '(?:\\b(?<pre>in|from|on|during|since|before|after|around) )?\\b';
const TH = '(?:st|nd|rd|th)?';
const HOUR = 3600000;
const DAY = 24 * HOUR;
const AMOUNT = { a: 1, an: 1, one: 1, two: 2, couple: 3, three: 3, four: 4, few: 5, five: 5, six: 6 };
const HALF = /^half/i;
const amount = (n) => (HALF.test(n) ? 0.5 : AMOUNT[n.toLowerCase().match(/couple|few/)?.[0] || n.toLowerCase()] ?? Number(n));
const UNIT = '(?<unit>day|week|wk|month|mo|year|yr)s?';
const unitOf = (u) => ({ w: 'week', m: 'month', y: 'year', d: 'day' })[u[0].toLowerCase()];
const AGO = '(?:ago|back(?=$| (?:from|in|with|about|on|when)\\b))'; // "2 days back"
const BIG = '(?:an? )?(?:few|couple(?: of)?)';
const monthOf = (name) => FULL.findIndex((m) => m.startsWith(name.toLowerCase().slice(0, 3)));

// Each rule: what to look for, and [start, end) as dates. `sure` rules always mean a time. The others can also be a topic
// ("september 11 attacks", "march madness"), so they need a word such as "in" before them, or have to be the end of the request.
const at = (y, m, d) => new Date(y, m, d);
const today = (now, plus = 0) => at(now.getFullYear(), now.getMonth(), now.getDate() + plus);
const monday = (now, weeks = 0) => today(now, -((now.getDay() + 6) % 7) + 7 * weeks);
/** The last time this month (and day) came by, if no year was given. */
const yearOf = (now, year, month, day = 1) => (year ? Number(year) : at(now.getFullYear(), month, day) > now ? now.getFullYear() - 1 : now.getFullYear());
const oneDay = (now, y, m, d) => {
  const year = yearOf(now, y, m, d);
  return at(year, m, d).getMonth() === m && d > 0 ? [at(year, m, d), at(year, m, d + 1)] : [NaN, NaN]; // there is no 31 February
};
/** "5/12" is 5 December, or 12 May in America. If only one of them is a real date that has already been, it is that one. */
const inAmerica = () => /^America\/|Honolulu/.test(Intl.DateTimeFormat().resolvedOptions().timeZone);
function numbers(now, { a, b, y }) {
  const year = y && (y.length === 2 ? `20${y}` : y);
  const both = [[b, a], [a, b]].map(([m, d]) => oneDay(now, year, m - 1, Number(d))).map((r, i) => (Number([b, a][i]) > 12 ? [NaN, NaN] : r));
  if (inAmerica()) both.reverse();
  return both.find(([from]) => from <= now) || both.find(([from]) => +from) || both[0];
}
/** From one day to another: "between 1 and 10 December", "from Monday to Wednesday". */
function between(now, { x, y2, z }) {
  const month = new RegExp(`\\b(?:${MONTH})\\b`, 'i');
  const only = /^\d{1,2}(?:st|nd|rd|th)?$/i;
  const named = (day, other) => `on ${only.test(day) ? `${day} ${other.match(month)?.[0] || ''}` : day}${z && month.test(day + other) ? ` ${z}` : ''}`;
  const [first, last] = [takeDates(named(x, y2), now), takeDates(named(y2, x), now)].map((r) => (r.text ? null : r.range));
  if (!first || !last) return [NaN, NaN];
  const week = first.from > last.from && !month.test(x + y2) ? 7 * DAY : 0; // Friday to Monday
  return [new Date(first.from - week), new Date(last.to)];
}
const PARTS = { morning: [0, 12], afternoon: [12, 18], evening: [17, 24], night: [18, 30] };
const DATE = `(?:\\d{1,2}${TH}(?: of)?(?: (?:${MONTH}))?|(?:${MONTH})(?: \\d{1,2}${TH})?|(?:last )?(?:${DAYS.join('|')})|yesterday|today|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?)`;

const RULES = [
  { find: `(?:between|from) (?<x>${DATE}) (?:and|to|until|till) (?<y2>${DATE}|now)(?: (?<z>20\\d\\d))?`, sure: true, make: (g, now) => between(now, { ...g, y2: g.y2.replace(/^now$/i, 'today') }) },
  { find: '(?<a>\\d{1,2})(?<sep>[/.-])(?<b>\\d{1,2})\\k<sep>(?<y>20\\d\\d|\\d\\d)', sure: true, make: (g, now) => numbers(now, g) },
  { find: '(?<a>\\d{1,2})/(?<b>\\d{1,2})', needsPre: true, make: (g, now) => numbers(now, g) },
  { find: `(?:the )?(?:(?<early>early|(?:start|beginning) of)|(?<mid>mid|middle of)|(?<late>late|end of)) (?<m>${MONTH})(?: (?<y>20\\d\\d))?`, sure: true, make: (g, now) => {
    const m = monthOf(g.m);
    const y = yearOf(now, g.y, m);
    return g.early ? [at(y, m, 1), at(y, m, 13)] : g.mid ? [at(y, m, 9), at(y, m, 23)] : [at(y, m, 19), at(y, m + 1, 1)];
  } },
  { find: `(?<w>${DAYS.join('|')}),?(?: of)? last week|last week,?(?: on)? (?<w2>${DAYS.join('|')})`, sure: true, make: (g, now) => {
    const day = +monday(now, -1) + ((DAYS.indexOf((g.w || g.w2).toLowerCase()) + 6) % 7) * DAY + DAY / 2;
    return [today(new Date(day)), today(new Date(day), 1)];
  } },
  { find: '(?:the )?week before last', sure: true, make: (g, now) => [monday(now, -2), monday(now, -1)] },
  { find: '(?:the )?other day', sure: true, make: (g, now) => [today(now, -10), today(now)] },
  { find: '(?:early |late )?(?<day>this|yesterday|today) (?<part>morning|afternoon|evening|night)', sure: true, make: (g, now) => {
    const start = +today(now, /^y/i.test(g.day) ? -1 : 0);
    return PARTS[g.part.toLowerCase()].map((h) => new Date(start + h * HOUR));
  } },
  { find: `(?<n>\\d{1,2}|half an?|${BIG}|an?|one|two|three|four|five|six) (?<unit>hour|hr|minute|min)s? ${AGO}`, sure: true, make: (g, now) => [new Date(now - (amount(g.n) * 1.5 + 0.5) * (/^h/i.test(g.unit) ? HOUR : HOUR / 60) - HOUR / 4), new Date(+now + 1)] },
  { find: '(?:last|past) (?:(?<n>\\d{1,2}|few|couple of|two|three|four|five|six) )?hours?', sure: true, make: (g, now) => [new Date(now - amount(g.n || 'one') * HOUR), new Date(+now + 1)] },
  { find: '(?:just now|a (?:moment|minute|second) ago)', sure: true, make: (g, now) => [new Date(now - 2 * HOUR), new Date(+now + 1)] },
  { find: '(?<y>20\\d\\d)-(?<m>\\d\\d)-(?<d>\\d\\d)', sure: true, make: (g, now) => oneDay(now, g.y, g.m - 1, Number(g.d)) },
  { find: `(?<d>\\d{1,2})${TH}(?: of)? (?<m>${MONTH}),? (?<y>20\\d\\d)`, sure: true, make: (g, now) => oneDay(now, g.y, monthOf(g.m), Number(g.d)) },
  { find: `(?<m>${MONTH}) (?<d>\\d{1,2})${TH},? (?<y>20\\d\\d)`, sure: true, make: (g, now) => oneDay(now, g.y, monthOf(g.m), Number(g.d)) },
  { find: `(?<m>${MONTH}),? (?:of )?(?<y>20\\d\\d)`, sure: true, make: (g) => [at(g.y, monthOf(g.m), 1), at(g.y, monthOf(g.m) + 1, 1)] },
  { find: `(?<d>\\d{1,2})${TH}(?: of)? (?<m>${MONTH})`, make: (g, now) => oneDay(now, null, monthOf(g.m), Number(g.d)) },
  { find: `(?<m>${MONTH}) (?<d>\\d{1,2})${TH}`, make: (g, now) => oneDay(now, null, monthOf(g.m), Number(g.d)) },
  { find: '(?:the )?day before yesterday', sure: true, make: (g, now) => [today(now, -2), today(now, -1)] },
  { find: '(?:yesterdays?|yday)', sure: true, make: (g, now) => [today(now, -1), today(now)] },
  { find: 'last night', sure: true, make: (g, now) => [new Date(+today(now, -1) + 17 * 3600000), new Date(+today(now) + 6 * 3600000)] },
  { find: '(?:earlier )?(?:todays?|tonight)', sure: true, make: (g, now) => [today(now), today(now, 1)] },
  { find: '(?:the )?(?:last|past) (?<n>\\d{1,3}|two|three|four|five|six) (?<unit>day|week|month|year)s?', sure: true, make: (g, now) => back(now, amount(g.n), g.unit) },
  { find: '(?:the )?(?:last|past) (?:few|couple(?: of)?) (?<unit>day|week|month|year)s', sure: true, make: (g, now) => back(now, 4, g.unit) },
  { find: '(?:the )?past (?<unit>day|week|month|year)', sure: true, make: (g, now) => back(now, 1, g.unit) },
  { find: `(?<n>${BIG}) ${UNIT} ${AGO}`, sure: true, make: (g, now) => back(now, amount(g.n) + 1, unitOf(g.unit)) },
  { find: `(?<n>\\d{1,3}|an?|one|two|three|four|five|six) ${UNIT} ${AGO}`, sure: true, make: (g, now) => ago(now, amount(g.n), unitOf(g.unit)) },
  { find: '(?<which>last|this) (?<unit>week|month|year)s?', sure: true, make: (g, now) => {
    const n = g.which === 'last' ? -1 : 0;
    if (g.unit === 'week') return [monday(now, n), monday(now, n + 1)];
    if (g.unit === 'month') return [at(now.getFullYear(), now.getMonth() + n, 1), at(now.getFullYear(), now.getMonth() + n + 1, 1)];
    return [at(now.getFullYear() + n, 0, 1), at(now.getFullYear() + n + 1, 0, 1)];
  } },
  { find: '(?<which>last|this) weekend', sure: true, make: (g, now) => {
    const start = +monday(now) + 5 * DAY;
    const saturday = today(new Date(start > +now || g.which === 'last' ? start - 7 * DAY + DAY / 2 : start + DAY / 2));
    return [saturday, today(saturday, 2)];
  } },
  { find: `(?:last |this )?(?<w>${DAYS.join('|')})`, needsPre: true, make: (g, now) => {
    const back1 = (now.getDay() - DAYS.indexOf(g.w.toLowerCase()) + 7) % 7 || 7;
    return [today(now, -back1), today(now, 1 - back1)];
  } },
  { find: `(?:last |this )?(?<m>${MONTH})`, make: (g, now) => { const y = yearOf(now, null, monthOf(g.m)); return [at(y, monthOf(g.m), 1), at(y, monthOf(g.m) + 1, 1)]; } },
  { find: '(?<y>20[12]\\d)', needsPre: true, make: (g) => [at(g.y, 0, 1), at(Number(g.y) + 1, 0, 1)] },
  // Only after "on": "christmas gift list" and "the 5th" of something else are topics.
  { find: '(?:(?<eve>christmas eve|new years? eve)|christmas(?: day)?|(?<ny>new years?(?: day)?)|(?<hw>halloween)|(?<val>valentines?(?: day)?))', only: 'on', make: (g, now) => {
    const [m, d] = g.eve ? (/^c/i.test(g.eve) ? [11, 24] : [11, 31]) : g.ny ? [0, 1] : g.hw ? [9, 31] : g.val ? [1, 14] : [11, 25];
    return oneDay(now, null, m, d);
  } },
  { find: '(?:the )?(?<d>\\d{1,2})(?:st|nd|rd|th)', only: 'on', make: (g, now) => {
    const back = Number(g.d) > now.getDate() ? 1 : 0;
    const from = at(now.getFullYear(), now.getMonth() - back, Number(g.d));
    return from.getDate() === Number(g.d) ? [from, today(from, 1)] : [NaN, NaN];
  } },
].map((r) => ({ ...r, find: new RegExp(`${PRE}${r.find}\\b(?!-)`, 'i') }));

/** The last few days, weeks and so on, up to now. */
function back(now, n, unit) {
  const start = unit === 'day' ? today(now, -n) : unit === 'week' ? today(now, -7 * n)
    : unit === 'month' ? at(now.getFullYear(), now.getMonth() - n, now.getDate()) : at(now.getFullYear() - n, now.getMonth(), now.getDate());
  return [start, today(now, 1)];
}

/** Around that time. The longer ago, the less exact people mean it. */
function ago(now, n, unit) {
  if (unit === 'day') return [today(now, -n), today(now, 1 - n)];
  if (unit === 'week') return [today(now, -7 * n - 3), today(now, -7 * n + 4)];
  if (unit === 'month') return [at(now.getFullYear(), now.getMonth() - n, 1), at(now.getFullYear(), now.getMonth() - n + 1, 1)];
  return [at(now.getFullYear() - n, 0, 1), at(now.getFullYear() - n + 1, 0, 1)];
}

/** Takes a time out of a request. Returns { text, range }: range is { from, to, label } in milliseconds, or undefined. */
export function takeDates(text, now = new Date()) {
  for (const { find, sure, needsPre, only, make } of RULES) {
    const m = text.match(find);
    if (!m) continue;
    const { pre } = m.groups;
    const whole = m[0].length === text.length;
    const atEnd = m.index + m[0].length === text.length;
    const word = m[0].toLowerCase();
    if (!sure && !pre && !whole && !/^(last|this) /.test(word) && (needsPre || !atEnd || /^(may|march|mar|sun|dec)$/.test(word))) continue;
    if (only && pre?.toLowerCase() !== only) continue;
    let [from, to] = make(m.groups, now).map(Number);
    if (!(from < to)) continue; // not a real date
    const when = pre?.toLowerCase();
    if (when === 'since') to = +today(now, 1);
    if (when === 'after') [from, to] = [to, +today(now, 1)];
    if (when === 'before') [from, to] = [0, from];
    if (!(from < to)) continue;
    const label = /^(since|before|after)$/.test(when) ? m[0].trim() : m[0].slice(pre ? pre.length : 0).trim();
    return { text: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(), range: { from, to, label, said: m[0].trim() } };
  }
  return { text, range: undefined };
}

/**
 * Was a chat used at that time? 2: yes, it was started or last used then, or was going on before and after.
 * 1: perhaps, because a date is not known. 0: no.
 */
export function timeFit({ made, used }, range) {
  if (!range) return 2;
  const known = (t) => t !== undefined && t !== null;
  const inside = (t) => known(t) && t >= range.from && t < range.to;
  if (inside(made) || inside(used) || (known(made) && known(used) && made < range.from && used >= range.to)) return 2;
  return !known(made) && (!known(used) || used >= range.to) ? 1 : 0;
}
