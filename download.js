(function () {
  const dialog = document.getElementById('download-dialog');
  const openBtn = document.getElementById('download-open');
  const cancelBtn = document.getElementById('download-cancel');
  const closeBtn = document.getElementById('download-close');
  const errorBox = document.getElementById('download-error');
  const emptyBox = document.getElementById('download-empty');
  const loadingBox = document.getElementById('download-loading');
  const choices = document.getElementById('download-choices');
  const countText = document.getElementById('download-count');
  const presets = Array.from(dialog.querySelectorAll('[data-count]'));

  let total = 0;
  let working = false;
  let token = 0; // ignores results from a dialog session the user already closed

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.hidden = !msg;
  }

  function setBusy(on) {
    working = on;
    presets.forEach(function (b) { b.disabled = on || !presetFits(b); });
  }

  function presetFits(btn) {
    return btn.dataset.count === 'all' ? total > 0 : Number(btn.dataset.count) <= total;
  }

  async function load() {
    const my = ++token;
    showError('');
    emptyBox.hidden = true;
    choices.hidden = true;
    loadingBox.hidden = false;
    try {
      total = await window.Db.countChatMessages();
      if (my !== token) return;
      loadingBox.hidden = true;
      if (total === 0) { emptyBox.hidden = false; return; }
      countText.textContent = total + (total === 1 ? ' saved response' : ' saved responses') + '. How many of the most recent do you want?';
      presets.forEach(function (b) { b.disabled = !presetFits(b); });
      choices.hidden = false;
    } catch (err) {
      if (my !== token) return;
      console.warn('Saved response count failed:', err);
      loadingBox.hidden = true;
      showError('We couldn’t load your saved responses. Check your connection and try again.');
    }
  }

  // config.json: oldest first, question / response / citation / reasoning only
  function toExport(rows) {
    return rows.map(function (r) {
      return {
        question: r.question,
        response: r.response,
        citation: Array.isArray(r.citation) ? r.citation : [],
        reasoning: r.reasoning == null ? '' : r.reasoning
      };
    });
  }

  function saveFile(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function download(choice) {
    if (working) return;
    const my = token;
    const limit = choice === 'all' ? total : Number(choice);
    showError('');
    setBusy(true);
    try {
      const rows = await window.Db.recentResponses(limit);
      if (my !== token) return;
      if (!rows.length) throw new Error('No rows returned.');
      saveFile(toExport(rows));
      dialog.close();
    } catch (err) {
      if (my !== token) return;
      console.warn('Download failed:', err);
      showError('We couldn’t download your responses. No file was saved. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  openBtn.addEventListener('click', function () {
    if (!dialog.open) dialog.showModal();
    load();
  });
  presets.forEach(function (b) {
    b.addEventListener('click', function () { download(b.dataset.count); });
  });
  cancelBtn.addEventListener('click', function () { dialog.close(); });
  closeBtn.addEventListener('click', function () { dialog.close(); });
  dialog.addEventListener('mousedown', function (e) { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', function () { token++; working = false; openBtn.focus(); });
})();
