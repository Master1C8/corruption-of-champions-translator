// Match the fixed footer destinations only. Game-initiated popups stay blocked.
const contacts = new Set(["https://vnrevival.fun/", "https://t.me/VnRevival", "mailto:master1c8@proton.me"]);

exports.contactWindowHandler = openExternal => ({ url }) => {
  if (contacts.has(url)) {
    openExternal(url).catch(() => console.warn("Could not open the selected contact link."));
  }
  return { action: "deny" };
};
