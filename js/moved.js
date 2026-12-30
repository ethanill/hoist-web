// The site used to be at flags.ethanillingworth.com. A browser keeps what is saved apart for each address, so the page left
// there (see moved/) sends visitors on with their progress packed into the end of the link: #moved=<progress>&to=<page>
let sent = null;
const link = location.hash.match(/^#moved=([\w-]*)&to=(.*)$/);
if (link) {
  try {
    // Only the old address may hand anything over.
    if (new URL(document.referrer).hostname === location.hostname.replace(/^hoist\./, 'flags.')) sent = unpack(link[1]);
  } catch { /* no word of where it came from, or damaged */ }
  let to = '';
  try { to = decodeURIComponent(link[2]); } catch { /* damaged */ }
  history.replaceState(history.state, '', to.startsWith('#/') ? to : '#/flags');
}

function unpack(text) {
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
}

/** The progress that came along from the old address, if any did. */
export const brought = sent;
