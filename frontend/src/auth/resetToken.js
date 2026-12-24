// Read the token once and take it out of the address bar before analytics loads.
export const resetToken = window.location.hash.startsWith("#reset=") ? window.location.hash.slice(7) : null;
if (resetToken) window.history.replaceState(null, "", window.location.pathname);
