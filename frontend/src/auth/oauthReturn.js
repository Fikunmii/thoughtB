// Read the provider's answer once and take it out of the address bar.
const match = window.location.hash.match(/^#(oauth|oauth_error)=(.+)$/);
export const oauthReturn = match ? { [match[1]]: match[2] } : null;
if (match) window.history.replaceState(null, "", window.location.pathname);

export const OAUTH_ERRORS = {
  exists: "That email already has an account. Sign in with your password.",
  no_email: "That account didn’t share a verified email address.",
  cancelled: "Sign-in was cancelled.",
  failed: "That sign-in didn’t work. Please try again.",
};
