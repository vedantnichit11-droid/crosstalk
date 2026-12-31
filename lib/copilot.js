// Copilot is an extra: you switch it on in the popup, so nobody else is asked for one more permission.
const ORIGINS = ['https://copilot.com/*'];
const FILES = ['sites/buddy.js', 'sites/limit.js', 'sites/team.js', 'sites/guide.js', 'sites/names.js', 'sites/octi.js', 'sites/bridge.js', 'sites/copilot.js'];

export const copilotOn = () => chrome.permissions.contains({ origins: ORIGINS }).catch(() => false);
/** Only works right after a click in one of the extension's own pages. */
export const turnOn = () => chrome.permissions.request({ origins: ORIGINS });
/** New files were copied over the old ones, but the browser still runs the old version. It would refuse without asking you. */
export const outdated = () => !(chrome.runtime.getManifest().optional_host_permissions || []).includes(ORIGINS[0]);
export const turnOff = () => chrome.permissions.remove({ origins: ORIGINS });

/** Mr Octi is on Copilot's page only while it is switched on. An update of the extension forgets this, so it is done again then. */
export async function sync() {
  const [on, known] = await Promise.all([copilotOn(), chrome.scripting.getRegisteredContentScripts({ ids: ['copilot'] })]);
  if (on && known.length && String(known[0].js) === String(FILES)) return; // a page that loads right now would miss him
  if (known.length) await chrome.scripting.unregisterContentScripts({ ids: ['copilot'] });
  if (on) await chrome.scripting.registerContentScripts([{ id: 'copilot', matches: ORIGINS, js: FILES, runAt: 'document_idle' }]);
}

export function listen() {
  let last = Promise.resolve(); // one after the other
  let wrong = ''; // why he could not be put on the page
  const later = () => { last = last.then(sync).then(() => { wrong = ''; }, (e) => { wrong = e.message; }); return last; };
  chrome.runtime.onInstalled.addListener(later);
  chrome.runtime.onStartup.addListener(later);
  chrome.permissions.onRemoved.addListener(later);
  /** Copilot pages that are already open need no refresh. Returns what went wrong, or ''. Some versions of Edge keep every extension off Copilot. */
  const arrive = async () => {
    await later();
    if (!await copilotOn()) return '';
    const tabs = await chrome.tabs.query({ url: ORIGINS });
    const said = await Promise.all(tabs.map((tab) => chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES }).then(() => '', (e) => e.message)));
    return wrong || said.find(Boolean) || '';
  };
  chrome.permissions.onAdded.addListener(arrive);
  chrome.runtime.onMessage.addListener((msg, _, respond) => {
    if (msg.type === 'copilot-state') { copilotOn().then((on) => respond({ on })); return true; }
    if (msg.type === 'copilot-arrive') { arrive().then((error) => respond({ error }), (e) => respond({ error: e.message })); return true; } // you opened the popup, maybe because he is missing
    if (msg.type === 'copilot-on') chrome.tabs.create({ url: chrome.runtime.getURL('popup.html#copilot') });
  });
}
