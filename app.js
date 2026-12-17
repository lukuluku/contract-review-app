(function () {
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const viewer = document.getElementById('viewer');
  const frame = document.getElementById('pdf-frame');
  const fileMeta = document.getElementById('file-meta');
  const errorEl = document.getElementById('upload-error');
  const replaceBtn = document.getElementById('replace-btn');
  const status = document.getElementById('status');
  const statusText = document.getElementById('status-text');

  const form = document.getElementById('chat-form');
  const input = document.getElementById('chat-input');
  const messages = document.getElementById('messages');
  const sendBtn = form.querySelector('button[type="submit"]');

  // The webhook addresses live in config.js (kept out of GitHub). See config.example.js.
  const CONFIG = window.APP_CONFIG || {};
  const INGEST_WEBHOOK_URL = CONFIG.INGEST_WEBHOOK_URL || '';
  const CHAT_WEBHOOK_URL = CONFIG.CHAT_WEBHOOK_URL || '';
  let currentUrl = null;
  let currentFile = null; // set only once the contract has been indexed successfully
  let ingestId = 0; // identifies the latest upload, so a stale ingestion result is ignored
  let busy = false;

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.hidden = !msg;
  }

  function formatSize(bytes) {
    if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function setChatEnabled(enabled) {
    input.disabled = !enabled;
    sendBtn.disabled = !enabled;
  }

  // Send the PDF once to the ingestion webhook (binary form-data, field "data")
  async function ingestFile(file) {
    if (!INGEST_WEBHOOK_URL || INGEST_WEBHOOK_URL.startsWith('YOUR_')) {
      throw new Error('The ingestion webhook address is not set. Add it to config.js.');
    }
    const body = new FormData();
    body.append('data', file, file.name);
    const res = await fetch(INGEST_WEBHOOK_URL, { method: 'POST', body });
    if (!res.ok) throw new Error('The server returned ' + res.status + '.');
  }

  async function handleFile(file) {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      showError('That file is not a PDF. Please choose a .pdf contract.');
      return;
    }
    showError('');
    currentFile = null;
    const myId = ++ingestId;
    setChatEnabled(false);
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(file);
    frame.src = currentUrl + '#view=FitH';

    fileMeta.textContent = file.name + ' · ' + formatSize(file.size);
    dropZone.hidden = true;
    viewer.hidden = false;
    replaceBtn.hidden = false;
    status.classList.remove('loaded');
    statusText.textContent = 'Indexing contract…';
    const indexing = addMessage('bot', 'Indexing contract…');
    indexing.classList.add('pending');

    try {
      await ingestFile(file);
      if (myId !== ingestId) { indexing.remove(); return; }
      indexing.remove();
      currentFile = file;
      status.classList.add('loaded');
      statusText.textContent = '1 document loaded';
      addMessage('bot', 'Loaded "' + file.name + '". What would you like to know?');
      setChatEnabled(true);
      input.focus();
      restoreHistory(file, myId);
    } catch (err) {
      if (myId !== ingestId) { indexing.remove(); return; }
      indexing.classList.remove('pending');
      indexing.classList.add('error-msg');
      indexing.textContent = 'Sorry, the contract could not be indexed. ' + (err.message || '') +
        ' Please upload it again.';
      statusText.textContent = 'Indexing failed';
      showError('Indexing failed. Use "Replace file" to upload the contract again.');
    }
  }

  // Upload interactions
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  replaceBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    handleFile(fileInput.files[0]);
    fileInput.value = '';
  });

  // Drag & drop works on the whole left panel once a file is loaded, too
  const leftPanel = dropZone.closest('.panel');
  ['dragenter', 'dragover'].forEach((ev) =>
    leftPanel.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    leftPanel.addEventListener(ev, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    })
  );
  leftPanel.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));

  // Chat
  function addMessage(who, text) {
    const el = document.createElement('div');
    el.className = 'msg ' + who;
    el.textContent = text;
    messages.appendChild(el);
    messages.scrollTop = messages.scrollHeight;
    return el;
  }

  // Assistant reply: answer, then citations and reasoning beneath it
  function buildAssistantReply(data) {
    const el = document.createElement('div');
    el.className = 'msg bot';

    const answer = document.createElement('div');
    answer.textContent = String(data.response || '');
    el.appendChild(answer);

    const citations = Array.isArray(data.citation) ? data.citation.filter(Boolean) : [];
    if (citations.length) {
      const label = document.createElement('div');
      label.className = 'meta-label';
      label.textContent = 'Citations';
      el.appendChild(label);
      citations.forEach((c) => {
        const q = document.createElement('blockquote');
        q.className = 'citation';
        q.textContent = String(c);
        el.appendChild(q);
      });
    }

    if (data.reasoning) {
      const label = document.createElement('div');
      label.className = 'meta-label';
      label.textContent = 'Reasoning';
      el.appendChild(label);
      const r = document.createElement('div');
      r.className = 'reasoning';
      r.textContent = String(data.reasoning);
      el.appendChild(r);
    }
    return el;
  }

  function addAssistantReply(data) {
    messages.appendChild(buildAssistantReply(data));
    messages.scrollTop = messages.scrollHeight;
  }

  // Contract name from the uploaded file: extension stripped, trimmed
  function contractNameOf(file) {
    const name = file && file.name ? file.name.replace(/\.pdf$/i, '').trim() : '';
    return name || 'Untitled contract';
  }

  // Save the exchange to Supabase. Fire-and-forget: a failure is only logged, never shown,
  // and never delays the answer that is already on screen.
  function saveExchange(question, data, file) {
    try {
      const citations = Array.isArray(data.citation) ? data.citation.filter(Boolean).map(String) : [];
      window.Db.saveChatMessage({
        contract_name: contractNameOf(file),
        question: question,
        response: String(data.response || ''),
        citation: citations.length ? citations : null,
        reasoning: data.reasoning ? String(data.reasoning) : null
      }).catch((err) => console.warn('Chat history save failed:', err));
    } catch (err) {
      console.warn('Chat history save failed:', err);
    }
  }

  // Show earlier saved messages for the same contract above the new conversation
  async function restoreHistory(file, myId) {
    try {
      const rows = await window.Db.loadConversation(contractNameOf(file));
      if (!rows.length || myId !== ingestId) return;
      const frag = document.createDocumentFragment();
      const note = document.createElement('div');
      note.className = 'history-divider';
      note.textContent = 'Earlier conversation';
      frag.appendChild(note);
      rows.forEach((r) => {
        const q = document.createElement('div');
        q.className = 'msg user';
        q.textContent = r.question;
        frag.appendChild(q);
        frag.appendChild(buildAssistantReply(r));
      });
      const end = document.createElement('div');
      end.className = 'history-divider';
      end.textContent = 'This session';
      frag.appendChild(end);
      messages.insertBefore(frag, messages.children[1] || null);
    } catch (err) {
      console.warn('Chat history load failed:', err);
    }
  }

  window.ContractChat = {
    buildAssistantReply: buildAssistantReply,
    buildUserMessage: function (text) {
      const el = document.createElement('div');
      el.className = 'msg user';
      el.textContent = text;
      return el;
    }
  };

  async function askWebhook(message) {
    if (!CHAT_WEBHOOK_URL || CHAT_WEBHOOK_URL.startsWith('YOUR_')) {
      throw new Error('The chat webhook address is not set. Add it to config.js.');
    }
    const body = new FormData();
    body.append('message', message);

    const res = await fetch(CHAT_WEBHOOK_URL, { method: 'POST', body });
    if (!res.ok) throw new Error('The server returned ' + res.status + '.');

    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      // Tolerate stray text or ``` fences around the JSON object
      const start = raw.indexOf('{');
      const end = raw.lastIndexOf('}');
      try {
        data = JSON.parse(raw.slice(start, end + 1));
      } catch (__) {
        const preview = raw.trim() ? ' It sent: "' + raw.trim().slice(0, 120) + '"' : ' The reply was empty.';
        throw new Error('The server did not return valid JSON.' + preview);
      }
    }
    // n8n may wrap the object in an array
    if (Array.isArray(data)) data = data[0];
    if (!data || typeof data.response !== 'string') {
      throw new Error('The reply was missing a "response" field.');
    }
    return data;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;

    if (!currentFile) {
      addMessage('user', text);
      input.value = '';
      addMessage('bot', 'Please upload a PDF contract first, then ask your question again.');
      return;
    }

    addMessage('user', text);
    input.value = '';
    busy = true;
    sendBtn.disabled = true;
    const pending = addMessage('bot', 'Reviewing the contract…');
    pending.classList.add('pending');

    const askedId = ingestId;
    const askedFile = currentFile;

    try {
      const data = await askWebhook(text);
      pending.remove();
      // The contract was replaced while this question was in flight: drop the stale answer
      if (askedId !== ingestId) return;
      addAssistantReply(data);
      saveExchange(text, data, askedFile);
    } catch (err) {
      pending.classList.remove('pending');
      pending.classList.add('error-msg');
      pending.textContent = 'Sorry, something went wrong. ' + (err.message || '') +
        ' Please try again.';
    } finally {
      busy = false;
      setChatEnabled(!!currentFile);
      if (currentFile) input.focus();
    }
  });
})();
