// Asks the browser to show its own "Save password?" box.
// The browser keeps the password, not this app, and fills it in on the next login.
// Chrome and Edge support this. Other browsers decide by themselves when to ask.
export function offerToSavePassword(user, password) {
  if (typeof window === "undefined" || !window.PasswordCredential) return;
  try {
    const credential = new window.PasswordCredential({ id: user.email, name: user.name, password });
    // The user may choose "Never", which isn't an error
    navigator.credentials.store(credential).catch(() => {});
  } catch {}
}
