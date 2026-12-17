(function () {
  const dialog = document.getElementById('history-dialog');
  const openBtn = document.getElementById('history-open');
  const closeBtn = document.getElementById('history-close');
  const backBtn = document.getElementById('history-back');
  const body = document.getElementById('history-body');
  const title = document.getElementById('history-title');
  const sub = document.getElementById('history-sub');
  let token = 0; // ignores results from a view the user has already left

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function formatTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function setHeader(isDetail, name, count) {
    backBtn.hidden = !isDetail;
    title.textContent = isDetail ? name : 'Chat history';
    sub.textContent = isDetail ? count + (count === 1 ? ' question' : ' questions') : 'Past questions, grouped by contract';
  }

  function showSkeleton(rows) {
    body.replaceChildren();
    body.setAttribute('aria-busy', 'true');
    for (let i = 0; i < rows; i++) {
      const r = el('div', 'skeleton-row');
      r.appendChild(el('span', 'skeleton skeleton-line'));
      r.appendChild(el('span', 'skeleton skeleton-line short'));
      body.appendChild(r);
    }
  }

  function showError(retry) {
    body.removeAttribute('aria-busy');
    body.replaceChildren();
    const box = el('div', 'history-state');
    box.appendChild(el('p', 'history-state-title', 'We couldn’t load your chat history'));
    box.appendChild(el('p', 'history-state-text', 'Check your connection and try again.'));
    const btn = el('button', 'btn btn-outline', 'Try again');
    btn.type = 'button';
    btn.addEventListener('click', retry);
    box.appendChild(btn);
    body.appendChild(box);
  }

  function showEmpty(text, hint) {
    body.removeAttribute('aria-busy');
    body.replaceChildren();
    const box = el('div', 'history-state');
    box.appendChild(el('p', 'history-state-title', text));
    box.appendChild(el('p', 'history-state-text', hint));
    body.appendChild(box);
  }

  async function showList() {
    const my = ++token;
    setHeader(false);
    showSkeleton(4);
    try {
      const rows = await window.Db.listContracts();
      if (my !== token) return;
      body.removeAttribute('aria-busy');
      if (!rows || !rows.length) return showEmpty('No chat history yet', 'Questions you ask about a contract will be saved here.');
      body.replaceChildren();
      const list = el('ul', 'history-list');
      rows.forEach(function (c) {
        const li = el('li');
        const b = el('button', 'history-item');
        b.type = 'button';
        const main = el('span', 'history-item-main');
        main.appendChild(el('span', 'history-item-name', c.contract_name));
        main.appendChild(el('span', 'history-item-meta',
          c.question_count + (c.question_count === 1 ? ' question' : ' questions') + ' · Last message ' + formatTime(c.last_message_at)));
        b.appendChild(main);
        b.insertAdjacentHTML('beforeend', '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>');
        b.addEventListener('click', function () { showConversation(c.contract_name); });
        li.appendChild(b);
        list.appendChild(li);
      });
      body.appendChild(list);
    } catch (err) {
      if (my !== token) return;
      console.warn('History list failed:', err);
      showError(showList);
    }
  }

  async function showConversation(name) {
    const my = ++token;
    setHeader(true, name, 0);
    sub.textContent = 'Loading…';
    showSkeleton(3);
    try {
      const rows = await window.Db.loadConversation(name);
      if (my !== token) return;
      setHeader(true, name, rows.length);
      body.removeAttribute('aria-busy');
      if (!rows.length) return showEmpty('No messages for this contract', 'There is nothing saved under this name yet.');
      body.replaceChildren();
      const thread = el('div', 'history-thread');
      rows.forEach(function (r) {
        // Same message components as the live chat
        thread.appendChild(window.ContractChat.buildUserMessage(r.question));
        thread.appendChild(window.ContractChat.buildAssistantReply(r));
      });
      body.appendChild(thread);
      body.scrollTop = 0;
    } catch (err) {
      if (my !== token) return;
      console.warn('History conversation failed:', err);
      showError(function () { showConversation(name); });
    }
  }

  openBtn.addEventListener('click', function () {
    if (!dialog.open) dialog.showModal();
    showList(); // refetch on every open so new messages appear without a manual refresh
  });
  backBtn.addEventListener('click', showList);
  closeBtn.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('mousedown', function (e) { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', function () { token++; body.replaceChildren(); openBtn.focus(); });
})();
