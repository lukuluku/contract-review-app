// Minimal Supabase REST client (no build step). Uses only the publishable/anon key from config.js;
// access is limited by the table RLS policies. Never put a service-role key here.
(function () {
  const CONFIG = window.APP_CONFIG || {};
  const URL_BASE = (CONFIG.SUPABASE_URL || '').replace(/\/+$/, '');
  const KEY = CONFIG.SUPABASE_ANON_KEY || '';
  const TIMEOUT_MS = 15000;

  function configured() {
    return !!URL_BASE && !!KEY && !URL_BASE.startsWith('YOUR_') && !KEY.startsWith('YOUR_');
  }

  async function request(path, options, wantResponse) {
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
      if (wantResponse) return res;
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
    },

    // Total number of saved responses in chat_messages
    async countChatMessages() {
      const res = await request('chat_messages?select=question&limit=1', {
        method: 'GET',
        headers: { Prefer: 'count=exact' }
      }, true);
      const total = Number((res.headers.get('Content-Range') || '').split('/')[1]);
      if (!Number.isInteger(total) || total < 0) throw new Error('Could not read the saved response count.');
      return total;
    },

    // The most recent `limit` responses (question, response, citation, reasoning only), oldest first
    async recentResponses(limit) {
      const q = 'chat_messages?select=question,response,citation,reasoning' +
        '&order=created_at.desc&limit=' + encodeURIComponent(limit);
      const rows = await request(q, { method: 'GET' });
      if (!Array.isArray(rows)) throw new Error('Unexpected reply from Supabase.');
      return rows.reverse();
    }
  };
})();
