(() => {
  const storageKey = 'nccpPreviewSession';
  const payloadElement = document.getElementById('preview-payload');
  const form = document.querySelector('[data-preview-unlock]');
  const input = form?.querySelector('input[type="password"]');
  const button = form?.querySelector('button[type="submit"]');
  const status = document.getElementById('preview-status');
  if (!payloadElement || !form || !input || !button || !status) return;

  const payload = JSON.parse(payloadElement.textContent);
  const textEncoder = new TextEncoder();
  const bytes = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), character => character.charCodeAt(0));
  const encode = value => btoa(String.fromCharCode(...new Uint8Array(value))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const showError = message => {
    status.textContent = message;
    status.hidden = false;
  };
  const clearSession = () => {
    try { sessionStorage.removeItem(storageKey); } catch {}
  };
  const storedSession = () => {
    try {
      const session = JSON.parse(sessionStorage.getItem(storageKey));
      if (session?.version === 1 && session.buildId === payload.buildId && typeof session.key === 'string' && bytes(session.key).length === 32) return session;
      clearSession();
    } catch { clearSession(); }
    return null;
  };

  if (!crypto?.subtle || payload.version !== 1 || payload.iterations < 210000) {
    showError('Please open this preview’s HTTPS link in a current browser.');
    button.disabled = true;
    return;
  }

  async function openPage(key) {
    const plaintext = await crypto.subtle.decrypt({
      name:'AES-GCM',
      iv:bytes(payload.iv),
      additionalData:textEncoder.encode(payload.aad),
      tagLength:128,
    }, key, bytes(payload.ciphertext));
    return new TextDecoder().decode(plaintext);
  }

  function showPage(html) {
    document.open();
    document.write(html);
    document.close();
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    status.hidden = true;
    input.removeAttribute('aria-invalid');
    try {
      const material = await crypto.subtle.importKey('raw', textEncoder.encode(input.value), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({name:'PBKDF2', salt:bytes(payload.salt), iterations:payload.iterations, hash:'SHA-256'}, material, {name:'AES-GCM', length:256}, true, ['decrypt']);
      const html = await openPage(key);
      const rawKey = await crypto.subtle.exportKey('raw', key);
      try { sessionStorage.setItem(storageKey, JSON.stringify({version:1, buildId:payload.buildId, key:encode(rawKey)})); } catch {}
      input.value = '';
      showPage(html);
    } catch {
      showError('That password didn’t match. Please try again.');
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', 'preview-status');
      input.focus();
      input.select();
      button.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });

  const session = storedSession();
  if (session) {
    button.disabled = true;
    form.setAttribute('aria-busy', 'true');
    crypto.subtle.importKey('raw', bytes(session.key), {name:'AES-GCM'}, false, ['decrypt'])
      .then(openPage)
      .then(showPage)
      .catch(() => {
        clearSession();
        button.disabled = false;
        form.removeAttribute('aria-busy');
      });
  }
})();
