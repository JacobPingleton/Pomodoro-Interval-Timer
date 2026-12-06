'use strict';

const IntervalStorage = (() => {
  const key = 'interval-prototype-v1';

  function read(storage) {
    const raw = storage.getItem(key);
    if (raw === null) return { active: '', accounts: {}, demo: null };
    const state = JSON.parse(raw);
    if (!state || typeof state.active !== 'string' || !state.accounts ||
        typeof state.accounts !== 'object' || Array.isArray(state.accounts)) {
      throw new Error('Invalid workspace data');
    }
    return state;
  }

  function write(storage, state) {
    storage.setItem(key, JSON.stringify(state));
  }

  return { read, write };
})();

if (typeof module === 'object' && module.exports) module.exports = IntervalStorage;
