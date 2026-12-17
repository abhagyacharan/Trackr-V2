// Plain wording, no marketing. Text first; the HTML is the same words with one link.

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function html(paragraphs: string[], link: { url: string; label: string }) {
  const p = paragraphs.map((t) => `<p>${escapeHtml(t)}</p>`).join('\n');
  const a = `<p><a href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a></p>`;
  return `<!doctype html>\n<html><body style="font-family:sans-serif;line-height:1.5">\n${p}\n${a}\n</body></html>`;
}

export function verifyEmailMessage(url: string) {
  const intro = 'Confirm your email for Trackr by opening this link:';
  const after =
    'The link works once, for 24 hours. If you did not make a Trackr account, ignore this email.';
  return {
    subject: 'Confirm your email for Trackr',
    text: `${intro}\n\n${url}\n\n${after}\n`,
    html: html([intro, after], { url, label: 'Confirm email' }),
  };
}

export function resetPasswordMessage(url: string) {
  const intro = 'Choose a new password for Trackr by opening this link:';
  const after =
    'The link works once, for 1 hour. If you did not ask for this, ignore this email: your password stays the same.';
  return {
    subject: 'Choose a new password for Trackr',
    text: `${intro}\n\n${url}\n\n${after}\n`,
    html: html([intro, after], { url, label: 'Choose a new password' }),
  };
}

/** 4i: sent to the old address once the account is gone. No link: there is nothing to open. */
export function accountDeletedMessage() {
  const paragraphs = [
    'Your Trackr account has been deleted, with all its data: lifts, habits, preferences and Fitbit days.',
    'Encrypted backups age out within 30 days.',
  ];
  const p = paragraphs.map((t) => `<p>${escapeHtml(t)}</p>`).join('\n');
  return {
    subject: 'Your Trackr account is deleted',
    text: `${paragraphs.join('\n\n')}\n`,
    html: `<!doctype html>\n<html><body style="font-family:sans-serif;line-height:1.5">\n${p}\n</body></html>`,
  };
}
