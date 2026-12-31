// Copilot is an extra: you switch it on in the popup, so nobody else is asked for one more permission.
const ORIGINS = ['https://copilot.com/*'];
const FILES = ['sites/buddy.js', 'sites/limit.js', 'sites/team.js', 'sites/guide.js', 'sites/names.js', 'sites/octi.js', 'sites/bridge.js', 'sites/copilot.js'];

export const copilotOn = () => chrome.permissions.contains({ origins: ORIGINS }).catch(() => false);
/** Only works right after a click in one of the extension's own pages. */
export const turnOn = () => chrome.permissions.request({ origins: ORIGINS });
export const turnOff = () => chrome.permissions.remove({ origins: ORIGINS });

/** Mr Octi is on Copilot's page only while it is switched on. An update of the extension forgets this, so it is done again then. */
export async function sync() {
  const [on, known] = await Promise.all([copilotOn(), chrome.scripting.getRegisteredContentScripts({ ids: ['copilot'] })]);
  if (known.length) await chrome.scripting.unregisterContentScripts({ ids: ['copilot'] });
  if (on) await chrome.scripting.registerContentScripts([{ id: 'copilot', matches: ORIGINS, js: FILES, runAt: 'document_idle' }]);
}

export function listen() {
  let last = Promise.resolve(); // one after the other
  const later = () => { last = last.then(sync).catch(() => {}); return last; };
  chrome.runtime.onInstalled.addListener(later);
  chrome.runtime.onStartup.addListener(later);
  chrome.permissions.onRemoved.addListener(later);
  chrome.permissions.onAdded.addListener(async () => {
    await later();
    if (!await copilotOn()) return;
    // Copilot pages that are already open need no refresh
    for (const tab of await chrome.tabs.query({ url: ORIGINS })) chrome.scripting.executeScript({ target: { tabId: tab.id }, files: FILES }).catch(() => {});
  });
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'copilot-on') chrome.tabs.create({ url: chrome.runtime.getURL('popup.html#copilot') });
  });
}
