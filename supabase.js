// Minimal Supabase REST client (no build step). Uses only the publishable/anon key from config.js;
// access is limited by the table RLS policies. Never put a service-role key here.
(function () {
  const CONFIG = window.APP_CONFIG || {};
  const URL_BASE = (CONFIG.SUPABASE_URL || '').replace(/\/+$/, '');
  const KEY = CONFIG.SUPABASE_ANON_KEY || '';
  const TIMEOUT_MS = 15000;

  function configured() {
    return !!URL_BASE && !!KEY && !URL_BASE.startsWith('PASTE_') && !KEY.startsWith('PASTE_');
  }

  async function request(path, options) {
    if (!configured()) throw new Error('Supabase is not configured. Add SUPABASE_URL and SUPABASE_ANON_KEY to config.js.');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(URL_BASE + '/rest/v1/' + path, Object.assign({}, options, {
        signal: ctrl.signal,
        headers: Object.assign({
          apikey: KEY,
          Authorization: 'Bearer ' + KEY,
          'Content-Type': 'application/json'
        }, options && options.headers)
      }));
      if (!res.ok) throw new Error('Supabase returned ' + res.status + '.');
      return res.status === 204 ? null : res.json().catch(() => null);
    } finally {
      clearTimeout(timer);
    }
  }

  function insert(table, row) {
    // return=minimal: the anon role has no SELECT on feedback, so nothing is read back.
    return request(table, { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  }

  window.Db = {
    configured,

    insertFeedback(row) {
      return insert('feedback', row);
    },

    saveChatMessage(row) {
      return insert('chat_messages', row);
    },

    // One entry per contract: { contract_name, question_count, last_message_at }, newest activity first
    listContracts() {
      return request('rpc/chat_history_summary', { method: 'POST', body: '{}' });
    },

    // Latest 200 messages for a contract, returned oldest to newest
    async loadConversation(contractName) {
      const q = 'chat_messages?select=id,question,response,citation,reasoning,created_at' +
        '&contract_name=eq.' + encodeURIComponent(contractName) +
        '&order=created_at.desc&limit=200';
      const rows = await request(q, { method: 'GET' });
      return (rows || []).reverse();
    }
  };
})();
