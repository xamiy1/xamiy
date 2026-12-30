/* XAMİY — durable local key/value store on IndexedDB.
   localStorage (5-10MB, string-only) stays as a synchronous boot shadow;
   IndexedDB is the authoritative copy so large state (full account data,
   Business Pro companies) never hits the localStorage quota. Values are
   stored as {t: epochMs, v: serializedString}; writers only advance the
   shadow timestamp after a successful shadow write, so a newer IDB record
   always means the shadow is stale and hydration should swap it in. */
(function () {
  'use strict';
  var DBN = 'xamiy-kv', STORE = 'kv';
  var dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('no indexeddb'));
      var r = window.indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () { try { r.result.createObjectStore(STORE); } catch (e) {} };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error); };
    });
    dbp.catch(function () {});
    return dbp;
  }
  function store(mode) {
    return open().then(function (db) { return db.transaction(STORE, mode).objectStore(STORE); });
  }
  function req(p) {
    return new Promise(function (resolve, reject) {
      p.onsuccess = function () { resolve(p.result); };
      p.onerror = function () { reject(p.error); };
    });
  }
  window.XIDB = {
    available: function () { return !!window.indexedDB; },
    get: function (k) {
      return store('readonly').then(function (st) { return req(st.get(k)); }).then(function (v) { return v == null ? null : v; }).catch(function () { return null; });
    },
    set: function (k, v) {
      return store('readwrite').then(function (st) { return req(st.put(v, k)); }).then(function () { return true; }).catch(function () { return false; });
    },
    del: function (k) {
      return store('readwrite').then(function (st) { return req(st.delete(k)); }).then(function () { return true; }).catch(function () { return false; });
    }
  };
})();
