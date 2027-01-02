/* XAMİY — Supabase cloud sync (Phase 1: Auth + profile/data/BP mirrors).
   Inert unless window.XAM_SUPA has a url + anonKey and supabase-js loaded.
   Local storage stays the offline source of truth on this device; cloud
   rows are mirrors keyed by auth user id with Row Level Security. */
(function () {
  'use strict';
  var BP_KEY = 'xamiy-business-pro-v1';
  var client = null, clientKey = '', uid = null, email = null;
  var bpSnapshot = '', lastPush = 0, pushing = false, suppress = false;
  var noticesChan = null;

  function cfg() { return (typeof window !== 'undefined' && window.XAM_SUPA) || {}; }
  function enabled() {
    var c = cfg();
    return !!(c.url && c.anonKey && window.supabase && typeof window.supabase.createClient === 'function');
  }
  function getClient() {
    if (!enabled()) return null;
    var c = cfg(), key = c.url + '|' + c.anonKey;
    if (!client || clientKey !== key) {
      client = window.supabase.createClient(c.url, c.anonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      clientKey = key;
    }
    return client;
  }
  function syncFlag(em) { return 'xamiy-cloud-synced-' + em; }
  function markSynced(em, id) { try { localStorage.setItem(syncFlag(em), id); } catch (e) {} }
  function isSynced(em, id) { try { return localStorage.getItem(syncFlag(em)) === id; } catch (e) { return false; } }
  function isNetworkErr(e) {
    var m = String((e && (e.message || e)) || '').toLowerCase();
    return /fetch|network|failed to fetch|load failed|timeout|unavailable/.test(m);
  }
  function cloudErr(e) {
    var m = String((e && (e.message || e)) || '');
    if (/invalid login credentials/i.test(m)) return t('cloudBadCred');
    if (isNetworkErr(e)) return t('cloudNet');
    return m || t('cloudFail');
  }
  var loginLoadN = 0;
  function showLoginLoading() {
    try {
      loginLoadN++;
      if (window.xVeilShow) window.xVeilShow(t('loadingData'));
    } catch (e) {}
  }
  function hideLoginLoading(force) {
    try {
      if (force) loginLoadN = 0; else loginLoadN = Math.max(0, loginLoadN - 1);
      if (loginLoadN === 0 && window.xVeilHide) window.xVeilHide();
    } catch (e) {}
  }
  function toastOk() { try { toast(t('loginOk')); } catch (e) {} }

  function regKey(em) { return 'xamiy-auth-method:' + em; }
  function regGet(em) { try { return localStorage.getItem(regKey(em)); } catch (e) { return null; } }
  function regSet(em, v) { try { localStorage.setItem(regKey(em), v); } catch (e) {} }
  function providersOf(user) {
    var out = [];
    try { (user.identities || []).forEach(function (idn) { if (idn && idn.provider) out.push(idn.provider); }); } catch (e) {}
    return out;
  }
  function identityOf(user, provider) {
    try {
      var list = user.identities || [];
      for (var i = 0; i < list.length; i++) if (list[i].provider === provider) return list[i];
    } catch (e) {}
    return null;
  }
  function justLinked(user, freshProvider, otherProvider) {
    var fresh = identityOf(user, freshProvider), other = identityOf(user, otherProvider);
    if (!fresh || !other) return null;
    var f = Date.parse(fresh.created_at || ''), o = Date.parse(other.created_at || '');
    if (!f || !o) return null;
    if (Date.now() - f < 120000 && o < f - 1000) return fresh;
    return null;
  }
  var pendingHint = '';
  async function blockByMethod(em, key, identity) {
    var cl = getClient();
    try { if (identity && cl && cl.auth.unlinkIdentity) await cl.auth.unlinkIdentity(identity); } catch (e) {}
    try { if (cl) await cl.auth.signOut(); } catch (e) {}
    uid = null; email = null; enteredFor = ''; try { resetSyncState(); } catch (e) {}
    try { toast(t(key), true); } catch (e) {}
    return false;
  }

  function bpDBLocal() {
    try { return JSON.parse(localStorage.getItem(BP_KEY) || '') || { companies: [] }; }
    catch (e) { return { companies: [] }; }
  }
  function bpOwnedLocal(em) {
    var low = String(em || '').toLowerCase();
    return (bpDBLocal().companies || []).filter(function (c) {
      // Sanitized member snapshots (no codeHash) are never pushed back as owner rows.
      return c.codeHash && (c.ownerEmail === em || String(c.email || '').toLowerCase() === low);
    });
  }
  function bpSanitizeMember(c, empId) {
    var x;
    try { x = JSON.parse(JSON.stringify(c || {})); } catch (e) { x = {}; }
    delete x.codeHash;
    x.employees = (x.employees || []).map(function (e) {
      var y = Object.assign({}, e);
      delete y.sealed;
      delete y.keyHashFast;
      delete y.keyHashGlobal;
      if (y.id !== empId) { delete y.keyHash; delete y.email; }
      return y;
    });
    return x;
  }
  function bpMemberRows(owned) {
    var rows = [];
    (owned || []).forEach(function (c) {
      (c.employees || []).forEach(function (e) {
        var em = String(e.email || '').trim().toLowerCase();
        if (e.keyHash && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
          rows.push({ company_id: String(c.id), email: em, employee_id: e.id, access: { employeeId: e.id, active: !!e.active, perms: e.perms || {}, via: 'owner' } });
        }
      });
    });
    return rows;
  }
  async function syncBpMembers(cl, owned) {
    try {
      if (!owned || !owned.length) return;
      var rows = bpMemberRows(owned);
      if (rows.length) {
        var ur2 = await cl.from('bp_members').upsert(rows, { onConflict: 'company_id,email' });
        if (ur2 && ur2.error) throw ur2.error;
      }
      var ownedIds = owned.map(function (c) { return String(c.id); });
      var want = {};
      rows.forEach(function (r) { want[r.company_id + '|' + r.email] = 1; });
      var exm = await cl.from('bp_members').select('company_id,email').in('company_id', ownedIds);
      var existingRows = (exm && exm.data) || [];
      for (var i = 0; i < existingRows.length; i++) {
        var row = existingRows[i];
        if (!want[String(row.company_id) + '|' + String(row.email).toLowerCase()]) {
          await cl.from('bp_members').delete().eq('company_id', row.company_id).eq('email', row.email);
        }
      }
    } catch (e) {
      try { console.warn('[xamiy-cloud] bp_members sync failed', e); } catch (_) {}
    }
  }
  function saveLocal() { suppress = true; try { save(); } catch (e) {} window.__xDirty = 0; suppress = false; }

  // ---- entity (delta) sync -------------------------------------------------
  // Array fields whose items carry a stable id (or sale number) sync as
  // individual rows in sync_rows(user_id,bucket,field,row_id) — only changed
  // rows are uploaded, instead of the whole bucket JSON on every push.
  // Everything else (scalars, id-less arrays like audit) stays in user_data.
  // While ENTITY_CUTOVER is off, user_data also keeps the FULL bucket
  // (dual-write) so older clients keep working; pull prefers sync_rows
  // unless user_data is clearly newer (an old client pushed meanwhile).
  var ENTITY_CUTOVER = true;
  var entSnap = null;    // {suffix:{fields:{field:{rows:{rowId:{h,o}}}}, scalarHash}}
  var profSnap = '';     // serialized profiles payload last pushed
  var bpCompSnap = {};   // companyId -> serialized company last pushed
  var udKnown = null;    // {bucketSuffix:1} known on server (null = unknown)
  var bpKnown = null;    // {companyId:1} known on server (null = unknown)
  var snapUid = '';

  function resetSyncState() {
    entSnap = null; profSnap = ''; bpCompSnap = {}; udKnown = null; bpKnown = null; snapUid = '';
  }
  function noteUid(id) {
    if (id && snapUid && snapUid !== id) resetSyncState();
    if (id) snapUid = id;
  }
  function hash53(str) {
    var h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (var i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  function canonStr(v) {
    if (v === undefined) return 'null';
    if (v == null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(canonStr).join(',') + ']';
    var ks = Object.keys(v).sort(), parts = [];
    for (var i = 0; i < ks.length; i++) { var val = v[ks[i]]; if (val !== undefined) parts.push(JSON.stringify(ks[i]) + ':' + canonStr(val)); }
    return '{' + parts.join(',') + '}';
  }
  function rowKeyOf(r) {
    if (!r || typeof r !== 'object') return null;
    if (r.id != null && String(r.id) !== '') return 'i#' + String(r.id);
    if (r.number != null && String(r.number) !== '') return 'n#' + String(r.number);
    return null;
  }
  function entityKeys(v) {
    if (!Array.isArray(v)) return null;
    var seen = {}, keys = new Array(v.length);
    for (var i = 0; i < v.length; i++) {
      var k = rowKeyOf(v[i]);
      if (k == null || seen[k]) return null;
      seen[k] = 1; keys[i] = k;
    }
    return keys;
  }
  function splitBucket(data) {
    var scalar = {}, entities = {};
    Object.keys(data || {}).forEach(function (f) {
      var v = data[f], keys = entityKeys(v);
      if (keys) {
        entities[f] = v.map(function (r, i) { return { key: keys[i], row: r, ord: i, hash: hash53(canonStr(r)) }; });
      } else {
        scalar[f] = v;
      }
    });
    return { scalar: scalar, entities: entities };
  }
  function strippedScalar(data, parts) {
    var out = {};
    Object.keys(data || {}).forEach(function (f) { out[f] = parts.entities[f] ? [] : data[f]; });
    return out;
  }
  function snapFieldsFromSplit(parts) {
    var fields = {};
    Object.keys(parts.entities).forEach(function (f) {
      var rows = {};
      parts.entities[f].forEach(function (e) { rows[e.key] = { h: e.hash, o: e.ord }; });
      fields[f] = { rows: rows };
    });
    return fields;
  }
  function snapFieldsFromPulled(rowsByField) {
    var fields = {};
    Object.keys(rowsByField).forEach(function (f) {
      var rows = {};
      rowsByField[f].forEach(function (r) { rows[r.row_id] = { h: r.hash || '', o: r.ord || 0 }; });
      fields[f] = { rows: rows };
    });
    return fields;
  }
  async function fetchAllRows(cl, table, cols, filters) {
    var out = [], PAGE = 1000, from = 0;
    while (true) {
      var q = cl.from(table).select(cols);
      filters.forEach(function (fl) { q = q.eq(fl[0], fl[1]); });
      var r = await q.order('field', { ascending: true }).order('row_id', { ascending: true }).range(from, from + PAGE - 1);
      if (r && r.error) throw r.error;
      var batch = (r && r.data) || [];
      out = out.concat(batch);
      if (batch.length < PAGE) break;
      from += PAGE;
    }
    return out;
  }
  async function reconcileBucket(cl, id, suffix) {
    var rows = await fetchAllRows(cl, 'sync_rows', 'field,row_id,hash,ord', [['user_id', id], ['bucket', suffix]]);
    var byField = {};
    rows.forEach(function (r) { (byField[r.field] = byField[r.field] || []).push(r); });
    if (!entSnap) entSnap = {};
    entSnap[suffix] = { fields: snapFieldsFromPulled(byField), scalarHash: null };
  }
  async function pushEntities(cl, id, suffix, dataObj, nowIso) {
    var parts = splitBucket(dataObj);
    var old = (entSnap && entSnap[suffix]) || { fields: {}, scalarHash: null };
    var ups = [], delGroups = {}, newFields = {};
    Object.keys(parts.entities).forEach(function (f) {
      var cur = {}, rowsSnap = {};
      parts.entities[f].forEach(function (e) { cur[e.key] = 1; rowsSnap[e.key] = { h: e.hash, o: e.ord }; });
      newFields[f] = { rows: rowsSnap };
      var oldRows = (old.fields[f] && old.fields[f].rows) || {};
      parts.entities[f].forEach(function (e) {
        var o = oldRows[e.key];
        if (!o || o.h !== e.hash || o.o !== e.ord) {
          ups.push({ user_id: id, bucket: suffix, field: f, row_id: e.key, ord: e.ord, hash: e.hash, data: e.row, updated_at: nowIso });
        }
      });
      Object.keys(oldRows).forEach(function (k) { if (!cur[k]) (delGroups[f] = delGroups[f] || []).push(k); });
    });
    Object.keys(old.fields).forEach(function (f) {
      if (!parts.entities[f]) {
        var ks = Object.keys(old.fields[f].rows || {});
        if (ks.length) delGroups[f] = ks;
      }
    });
    for (var i = 0; i < ups.length; i += 200) {
      var ur = await cl.from('sync_rows').upsert(ups.slice(i, i + 200), { onConflict: 'user_id,bucket,field,row_id' });
      if (ur && ur.error) throw ur.error;
    }
    for (var f2 in delGroups) {
      var ids = delGroups[f2];
      for (var j = 0; j < ids.length; j += 200) {
        var dr = await cl.from('sync_rows').delete().eq('user_id', id).eq('bucket', suffix).eq('field', f2).in('row_id', ids.slice(j, j + 200));
        if (dr && dr.error) throw dr.error;
      }
    }
    return { fields: newFields, scalarHash: old.scalarHash };
  }

  function profBodyOf(u, id, em, nowIso) {
    return {
      id: id, email: em, name: u.name || '', cur: u.cur || 'USD',
      secs: u.secs || null, setup: u.setup ? 1 : 0, sec: u.sec || 'personal',
      sec_tools: u.secTools || null, tool_order: u.toolOrder || null,
      sec_cfg: u.secCfg || null, links: u.links || null, bizs: u.bizs || null,
      cur_biz: u.curBiz || null, sec9: u.sec9 || null, ref_code: (u.refCode || (typeof referralCode === 'function' ? (u.refCode = referralCode()) : null)), updated_at: nowIso
    };
  }

  async function pushAll(id, em) {
    var cl = getClient(); if (!cl || !em) return false;
    try {
      noteUid(id);
      var u = S.users[em]; if (!u) return false;
      var mayDelete = isSynced(em, id); // audit 17: only a device with known-synced state may delete cloud rows
      var now = new Date().toISOString();
      var profBody = profBodyOf(u, id, em, now);
      var profSer = JSON.stringify(Object.assign({}, profBody, { updated_at: '' }));
      if (profSer !== profSnap) {
        var pr = await cl.from('profiles').upsert(profBody, { onConflict: 'id' });
        if (pr && pr.error) throw pr.error;
        profSnap = profSer;
      }
      if (!entSnap) entSnap = {};
      if (!udKnown) {
        var ex0 = await cl.from('user_data').select('bucket').eq('user_id', id);
        udKnown = {};
        ((ex0 && ex0.data) || []).forEach(function (r) { udKnown[r.bucket || ''] = 1; });
      }
      var keys = Object.keys(S.d || {}).filter(function (k) { return k === em || k.indexOf(em + ':') === 0; });
      var suffixes = {};
      for (var ki = 0; ki < keys.length; ki++) {
        var k = keys[ki], suffix = k.slice(em.length);
        suffixes[suffix] = 1;
        var dataObj = S.d[k] || {};
        if (!entSnap[suffix]) await reconcileBucket(cl, id, suffix);
        var newSnap = await pushEntities(cl, id, suffix, dataObj, now);
        var parts = splitBucket(dataObj);
        var payload = ENTITY_CUTOVER ? strippedScalar(dataObj, parts) : dataObj;
        var sHash = hash53(canonStr(payload));
        if (sHash !== newSnap.scalarHash) {
          var ur2 = await cl.from('user_data').upsert({ user_id: id, bucket: suffix, data: payload, updated_at: now }, { onConflict: 'user_id,bucket' });
          if (ur2 && ur2.error) throw ur2.error;
          newSnap.scalarHash = sHash;
        }
        entSnap[suffix] = newSnap;
        udKnown[suffix] = 1;
      }
      if (mayDelete) for (var bs in udKnown) {
        if (!suffixes[bs]) {
          await cl.from('user_data').delete().eq('user_id', id).eq('bucket', bs);
          await cl.from('sync_rows').delete().eq('user_id', id).eq('bucket', bs);
          delete udKnown[bs];
          delete entSnap[bs];
        }
      }
      var owned = bpOwnedLocal(em);
      var changedCos = [];
      owned.forEach(function (c) {
        var ser = JSON.stringify(c);
        if (bpCompSnap[String(c.id)] !== ser) changedCos.push({ c: c, ser: ser });
      });
      if (changedCos.length) {
        var br = await cl.from('bp_companies').upsert(changedCos.map(function (x) { return { id: String(x.c.id), owner_id: id, owner_email: em, data: x.c, updated_at: now }; }), { onConflict: 'id' });
        if (br && br.error) throw br.error;
        changedCos.forEach(function (x) { bpCompSnap[String(x.c.id)] = x.ser; });
        await syncBpMembers(cl, owned);
      }
      if (!bpKnown) {
        var exb = await cl.from('bp_companies').select('id').eq('owner_id', id);
        bpKnown = {};
        ((exb && exb.data) || []).forEach(function (r) { bpKnown[String(r.id)] = 1; });
      }
      var myIds = {};
      owned.forEach(function (c) { myIds[String(c.id)] = 1; });
      if (mayDelete) for (var cid in bpKnown) {
        if (!myIds[cid]) {
          await cl.from('bp_companies').delete().eq('id', cid).eq('owner_id', id);
          delete bpKnown[cid];
          delete bpCompSnap[cid];
        }
      }
      markSynced(em, id);
      bpSnapshot = localStorage.getItem(BP_KEY) || '';
      lastPush = Date.now();
      return true;
    } catch (e) {
      try { console.warn('[xamiy-cloud] push failed', e); } catch (_) {}
      return false;
    }
  }

  async function pullAll(id, em, pwHash) {
    var cl = getClient(); if (!cl || !em) return false;
    try { noteUid(id); } catch (e) {}
    try {
      var pr = await cl.from('profiles').select('*').eq('id', id).maybeSingle();
      if (pr && pr.error) throw pr.error;
      var row = pr && pr.data;
      // ---- phase 1: fetch everything, stage the next state (audit 46) ----
      // Nothing mutates S, the sync snapshots or BP storage until EVERY fetch
      // below has succeeded, so a failure mid-pull can no longer leave a torn
      // mix of server buckets + stale companies persisted on the device.
      var existingU = S.users[em];
      var nu = existingU ? Object.assign({}, existingU) : { pw: pwHash || '', name: em.split('@')[0], plan: 'free', cur: 'USD', secs: ['personal'], setup: 1, sec: 'personal' };
      if (pwHash) nu.pw = pwHash;
      if (!row) {
        // Batch S (obs 10): a missing profile row no longer short-circuits
        // into pushAll. The full pull below still runs (user_data,
        // sync_rows, companies) so cloud state is fetched and staged before
        // anything is ever pushed back; local-only state must never become
        // the deletion reference for cloud data we have not fetched yet.
        row = {};
        if (!nu.setup) { nu.setup = 1; nu.secs = nu.secs && nu.secs.length ? nu.secs : ['personal']; }
      }
      if (row.name) nu.name = row.name;
      if (row.cur) nu.cur = row.cur;
      if (Array.isArray(row.secs) && row.secs.length) nu.secs = row.secs;
      if (row.setup) nu.setup = row.setup;
      if (row.sec) nu.sec = row.sec;
      if (row.sec_tools) nu.secTools = row.sec_tools;
      if (row.tool_order) nu.toolOrder = row.tool_order;
      if (row.sec_cfg) nu.secCfg = row.sec_cfg;
      if (row.links) nu.links = row.links;
      if (row.bizs) nu.bizs = row.bizs;
      if (row.cur_biz) nu.curBiz = row.cur_biz;
      if (row.sec9) nu.sec9 = row.sec9;
      if (row.ref_code) nu.refCode = row.ref_code;
      nu.plan = nu.plan || 'free';
      var dr = await cl.from('user_data').select('*').eq('user_id', id);
      if (dr && dr.error) throw dr.error;
      var stagedD = {}, udAt = {};
      ((dr && dr.data) || []).forEach(function (r) { stagedD[em + (r.bucket || '')] = r.data; udAt[r.bucket || ''] = r.updated_at || ''; });
      // Entity rows (sync_rows) are authoritative per array-field, unless the
      // scalar copy is clearly newer (an older client pushed after the last
      // entity sync — dual-write transition only).
      var stagedSnap = Object.assign({}, entSnap || {});
      try {
        var erows = await fetchAllRows(cl, 'sync_rows', 'bucket,field,row_id,ord,hash,data,updated_at', [['user_id', id]]);
        var grouped = {};
        erows.forEach(function (r) {
          var b = grouped[r.bucket || ''] = grouped[r.bucket || ''] || { fields: {}, maxAt: '' };
          (b.fields[r.field] = b.fields[r.field] || []).push(r);
          if (!b.maxAt || String(r.updated_at || '') > b.maxAt) b.maxAt = String(r.updated_at || ''); });
        Object.keys(grouped).forEach(function (suffix) {
          var g = grouped[suffix], key = em + suffix;
          var base = (key in stagedD) ? stagedD[key] : (S.d[key] || {});
          var scalarNewer = !ENTITY_CUTOVER && udAt[suffix] && g.maxAt && (new Date(udAt[suffix]).getTime() > new Date(g.maxAt).getTime() + 2000);
          if (scalarNewer) {
            var parts0 = splitBucket(base || {});
            var payload0 = ENTITY_CUTOVER ? strippedScalar(base || {}, parts0) : (base || {});
            stagedSnap[suffix] = { fields: snapFieldsFromSplit(parts0), scalarHash: hash53(canonStr(payload0)) };
            return;
          }
          var cur = Object.assign({}, base);
          Object.keys(g.fields).forEach(function (f) {
            cur[f] = g.fields[f].slice().sort(function (a, b) { return (a.ord || 0) - (b.ord || 0); }).map(function (r) { return r.data; });
          });
          stagedD[key] = cur;
          var parts1 = splitBucket(cur);
          var payload1 = ENTITY_CUTOVER ? strippedScalar(cur, parts1) : cur;
          stagedSnap[suffix] = { fields: snapFieldsFromPulled(g.fields), scalarHash: hash53(canonStr(payload1)) };
        });
      } catch (e) { try { console.warn('[xamiy-cloud] entity pull failed', e); } catch (_) {} throw e; }
      var br = await cl.from('bp_companies').select('*').eq('owner_id', id);
      if (br && br.error) throw br.error;
      var cloudCos = ((br && br.data) || []).map(function (r) { return r.data; }).filter(Boolean);
      var stagedBP = null, stagedCompSnap = {}, stagedKnown = {};
      if (cloudCos.length) {
        var db = bpDBLocal();
        var byId = {};
        (db.companies || []).forEach(function (c) { byId[String(c.id)] = c; });
        cloudCos.forEach(function (c) { byId[String(c.id)] = c; });
        db.companies = Object.keys(byId).map(function (k) { return byId[k]; });
        stagedBP = db;
        cloudCos.forEach(function (c) { if (c && c.id != null) { stagedCompSnap[String(c.id)] = JSON.stringify(c); stagedKnown[String(c.id)] = 1; } });
      }
      var mr = await cl.rpc('bp_list_member_companies');
      if (mr && mr.error) throw mr.error;
      var memberSnaps = Array.isArray(mr && mr.data) ? mr.data : [];
      if (memberSnaps.length) {
        var mdb = stagedBP || bpDBLocal();
        var mbyId = {};
        (mdb.companies || []).forEach(function (c) { mbyId[String(c.id)] = c; });
        memberSnaps.forEach(function (item) {
          if (!(item && item.company && item.company.id && item.employeeId)) return;
          var snap = bpSanitizeMember(item.company, item.employeeId);
          var existingCo = mbyId[String(snap.id)];
          if (existingCo && existingCo.codeHash) return; // full owner copy wins
          mbyId[String(snap.id)] = snap;
        });
        mdb.companies = Object.keys(mbyId).map(function (k) { return mbyId[k]; });
        stagedBP = mdb;
      }
      // ---- phase 2: commit the staged state in one go ----
      var u = existingU || nu;
      if (existingU) Object.assign(existingU, nu); else S.users[em] = nu;
      Object.keys(stagedD).forEach(function (k) { S.d[k] = stagedD[k]; });
      entSnap = stagedSnap;
      S.sess = em;
      try { profSnap = JSON.stringify(Object.assign({}, profBodyOf(u, id, em, ''), { updated_at: '' })); } catch (e) {}
      saveLocal();
      if (stagedBP) {
        try { localStorage.setItem(BP_KEY, JSON.stringify(stagedBP)); } catch (e) {}
        bpSnapshot = localStorage.getItem(BP_KEY) || '';
        Object.keys(stagedCompSnap).forEach(function (k) { bpCompSnap[k] = stagedCompSnap[k]; });
        if (Object.keys(stagedKnown).length) {
          if (!bpKnown) bpKnown = {};
          Object.keys(stagedKnown).forEach(function (k) { bpKnown[k] = 1; });
        }
      }
      markSynced(em, id);
      return true;
    } catch (e) {
      try { console.warn('[xamiy-cloud] pull failed', e); } catch (_) {}
      return false;
    }
  }

  async function tryAuth(mode, em, password) {
    var cl = getClient(); if (!cl) return { action: 'fallback' };
    if (mode === 'signup') {
      try {
        if (!(typeof document !== 'undefined' && document.querySelector('#agree') && document.querySelector('#agree').checked)) return { action: 'msg', text: t('agreeReq') };
        if (typeof pwOk === 'function' && !pwOk(password)) return { action: 'msg', text: t('pwBad') };
      } catch (e) {}
      var secs = [];
      try { secs = ALLSEC4.filter(function (x) { return suSecs.has(x); }); } catch (e) { secs = ['personal']; }
      if (!secs.length) return { action: 'msg', text: t('secPickReq') };
      var fn1 = '', ln1 = '';
      try { fn1 = ((document.querySelector('#suFirst') || {}).value || '').trim(); ln1 = ((document.querySelector('#suLast') || {}).value || '').trim(); } catch (e) {}
      if (!fn1 || !ln1) return { action: 'msg', text: t('nameReq') };
      var nm = (fn1 + ' ' + ln1).trim();
      var s9 = '';
      try { s9 = ((document.querySelector('#suSec9') || {}).value || '').replace(/\D/g, ''); } catch (e) {}
      if (s9 && s9.length !== 9) return { action: 'msg', text: t('sec9Bad') };
      var su = await cl.auth.signUp({ email: em, password: password, options: { data: { name: nm, first_name: fn1, last_name: ln1, secs: secs } } });
      if (su.error) return { action: 'msg', text: cloudErr(su.error) };
      if (!su.data || !su.data.session) return { action: 'msg', text: t('cloudConfirm') };
      uid = su.data.user.id; email = em;
      var H = '';
      try { H = await hash(password); } catch (e) {}
      S.users[em] = { pw: H, name: nm || em.split('@')[0], first: fn1, last: ln1, plan: 'free', cur: 'USD', secs: secs, setup: 1, sec: secs.find(function (x) { return x !== 'businesspro'; }) || secs[0] };
      try { if (intentSec == 'businesspro' && secs.indexOf('businesspro') >= 0) intentBp = 1; } catch (e) {}
      if (s9) { try { S.users[em].sec9 = await hash('sec9:' + s9); } catch (e) {} }
      regSet(em, 'password');
      markSynced(em, uid);
      showLoginLoading();
      await pushAll(uid, em);
      hideLoginLoading(true);
      toastOk();
      return { action: 'enter' };
    }
    if (mode === 'login') {
      var si = await cl.auth.signInWithPassword({ email: em, password: password });
      if (si.error) {
        if (isNetworkErr(si.error)) return { action: 'fallback' };
        // Cloud rejected the credentials. If they are valid for the LOCAL
        // account (e.g. account created before cloud sync, or cloud account
        // not confirmed yet), never lock the user out: auto-provision the
        // cloud account with the same password and migrate, or fall back
        // to the normal local login.
        var local2 = S.users[em];
        var H3 = '';
        try { H3 = await (window.__pwNew ? window.__pwNew(password) : hash(password)); } catch (e) {}
        var localOk = false; if (local2 && local2.pw) { try { localOk = window.__pwVerify ? await window.__pwVerify(local2.pw, password) : (local2.pw === H3); } catch (e) { localOk = false; } }
        if (!localOk) return { action: 'msg', text: cloudErr(si.error) };
          try {
          var su2 = await cl.auth.signUp({ email: em, password: password, options: { data: { name: local2.name || em.split('@')[0] } } });
          if (su2 && !su2.error && su2.data && su2.data.session && su2.data.user) {
            uid = su2.data.user.id; email = em;
            try { var lq = await cl.from('profiles').select('locked').eq('id', uid).single(); if (lq && lq.data) { var lu9 = S.users[em]; if (lu9) lu9.locked = !!lq.data.locked; if (lq.data.locked) { try { await cl.auth.signOut(); } catch (e) {} uid = null; try { hideLoginLoading(false); } catch (e) {} return { action: 'msg', text: t('accLocked') }; } } } catch (e) {}
            local2.pw = H3;
            try { if (local2.lock) delete local2.lock; } catch (e) {}
            var provs2 = providersOf(su2.data.user);
            regSet(em, provs2.indexOf('google') >= 0 ? 'both' : 'password');
            markSynced(em, uid);
            saveLocal();
            showLoginLoading();
            await pushAll(uid, em);
            hideLoginLoading(true);
            toastOk();
            return { action: 'enter' };
          }
        } catch (e) {}
        return { action: 'fallback' };
      }
      uid = si.data.user.id; email = em;
      var provsL = providersOf(si.data.user);
      var hasGL = provsL.indexOf('google') >= 0, hasEL = provsL.indexOf('email') >= 0;
            if (hasGL && hasEL) regSet(em, 'both');
      else if (hasEL) regSet(em, 'password');
      else if (hasGL) regSet(em, 'google');
      try { var lu0 = S.users[em]; if (lu0 && lu0.lock) delete lu0.lock; } catch (e) {}
      var H2 = '';
      try { H2 = await (window.__pwNew ? window.__pwNew(password) : hash(password)); } catch (e) {}
      try { var lq = await cl.from('profiles').select('locked').eq('id', uid).single(); if (lq && lq.data) { var lu9 = S.users[em]; if (lu9) lu9.locked = !!lq.data.locked; if (lq.data.locked) { try { await cl.auth.signOut(); } catch (e) {} uid = null; try { hideLoginLoading(false); } catch (e) {} return { action: 'msg', text: t('accLocked') }; } } } catch (e) {}
      var local = S.users[em];
      showLoginLoading();
      if (local && !isSynced(em, uid)) {
        // First contact from this device: pull+merge cloud state BEFORE pushing,
        // so pushAll can never delete cloud buckets/companies this device has
        // not seen yet (audit 17). pullAll marks synced only on success;
        // pushAll additionally gates its delete loops on isSynced().
        if (H2) local.pw = H2;
        saveLocal();
        var pulledOk = await pullAll(uid, em, H2);
        if (pulledOk) await pushAll(uid, em);
        else { try { toast(t('cloudFail'), true); } catch (e) {} }
        hideLoginLoading(true);
        toastOk();
        return { action: 'enter' };
      }
      var pulledOk2 = await pullAll(uid, em, H2);
      if (!pulledOk2) { try { toast(t('cloudFail'), true); } catch (e) {} }
      hideLoginLoading(true);
      toastOk();
      return { action: 'enter' };
    }
    return { action: 'fallback' };
  }

  async function sendReset(em) {
    var cl = getClient(); if (!cl) return { ok: false, text: t('cloudOff') };
    try {
      var r = await cl.auth.resetPasswordForEmail(em, { redirectTo: location.origin + '/?auth=login' });
      if (r.error) return { ok: false, text: cloudErr(r.error) };
      return { ok: true, text: t('cloudResetSent') };
    } catch (e) { return { ok: false, text: cloudErr(e) }; }
  }

  async function sendOtp(em) {
    var cl = getClient(); if (!cl) return { ok: false, text: t('cloudOff') };
    try {
      var lang = 'ar';
      try { lang = (typeof S !== 'undefined' && S.p && S.p.lang) || 'ar'; } catch (e) {}
      var r = await cl.functions.invoke('password-reset-otp', { body: { action: 'send', email: em, lang: lang } });
      if (r.error) return { ok: false, text: t('cloudFail') };
      var d = r.data || {};
      if (d.ok === false) return { ok: false, text: d.text || t('cloudFail') };
      return { ok: true };
    } catch (e) { return { ok: false, text: cloudErr(e) }; }
  }

  async function verifyOtp(em, token) {
    var cl = getClient(); if (!cl) return { ok: false, text: t('cloudOff') };
    try {
      var lang = 'ar';
      try { lang = (typeof S !== 'undefined' && S.p && S.p.lang) || 'ar'; } catch (e) {}
      var r = await cl.functions.invoke('password-reset-otp', { body: { action: 'verify', email: em, code: token, lang: lang } });
      if (r.error) return { ok: false, text: t('cloudFail') };
      var d = r.data || {};
      if (!d.ok || !d.hashed_token) return { ok: false, text: d.text || t('cloudFail') };
      var v = await cl.auth.verifyOtp({ token_hash: d.hashed_token, type: 'recovery' });
      if (v.error) return { ok: false, text: cloudErr(v.error) };
      if (v.data && v.data.user) { uid = v.data.user.id; email = em; }
      return { ok: true };
    } catch (e) { return { ok: false, text: cloudErr(e) }; }
  }

  async function social(p) {
    var cl = getClient(); if (!cl) return { ok: false, text: t('cloudOff') };
    var provider = p === 'x' ? 'twitter' : p;
    try {
      var r = await cl.auth.signInWithOAuth({ provider: provider, redirectTo: location.origin + '/' });
      if (r && r.error) return { ok: false, text: isNetworkErr(r.error) ? t('cloudNet') : t('socFail') };
      return { ok: true };
    } catch (e) { return { ok: false, text: isNetworkErr(e) ? t('cloudNet') : t('socFail') }; }
  }

  async function sendLoginLink(em) {
    var cl = getClient(); if (!cl) return { ok: false, text: t('cloudOff') };
    try {
      var r = await cl.auth.signInWithOtp({ email: em, options: { shouldCreateUser: true, emailRedirectTo: location.origin + '/' } });
      if (r && r.error) return { ok: false, text: cloudErr(r.error) };
      return { ok: true };
    } catch (e) { return { ok: false, text: cloudErr(e) }; }
  }

  async function verifyCode(em, code) {
    var cl = getClient(); if (!cl) return { ok: false };
    try {
      var r = await cl.auth.verifyOtp({ email: em, token: code, type: 'email' });
      if (r && !r.error && r.data && r.data.session && r.data.user) {
        uid = r.data.user.id; email = r.data.user.email || em;
        pendingHint = 'otp';
        return { ok: true };
      }
    } catch (e) {}
    return { ok: false };
  }

  async function checkEmail(em) {
    var cl = getClient(); if (!cl || !em) return null;
    try {
      var r = await cl.rpc('email_registered', { p_email: em });
      if (r && r.error) return null;
      return !!r.data;
    } catch (e) { return null; }
  }

  async function updatePassword(pw) {
    var cl = getClient(); if (!cl) return { ok: false, text: t('cloudOff') };
    try {
      var r = await cl.auth.updateUser({ password: pw });
      if (r && r.error) return { ok: false, text: cloudErr(r.error) };
      pendingHint = 'password';
      return { ok: true };
    } catch (e) { return { ok: false, text: cloudErr(e) }; }
  }

  var enteredFor = '';
  async function enterWithSession(user, hint, alreadyShown) {
    var cl = getClient(); if (!cl) return false;
    if (!alreadyShown) showLoginLoading();
    var usr = user;
    if (!usr) {
      try {
        var ses = await cl.auth.getSession();
        usr = ses && ses.data && ses.data.session && ses.data.session.user;
      } catch (e) {}
    }
    if (!usr || !usr.email || typeof S === 'undefined') { hideLoginLoading(true); return false; }
    uid = usr.id; email = usr.email;
    var em = String(usr.email).toLowerCase();
    var hintUse = hint || pendingHint || '';
    pendingHint = '';
    var provs = providersOf(usr);
    var hasG = provs.indexOf('google') >= 0, hasE = provs.indexOf('email') >= 0;
    var serverMethod = hasG && hasE ? 'both' : hasG ? 'google' : hasE ? 'password' : '';
    var reg = regGet(em);
    if (reg !== 'both') {
      if (hintUse === 'google' && hasG && hasE) {
        var jg = justLinked(usr, 'google', 'email');
        if (jg) { hideLoginLoading(true); return await blockByMethod(em, 'authByPw', jg); }
      }
      if (hintUse === 'otp' && hasG && hasE) {
        var je = justLinked(usr, 'email', 'google');
        if (je) { hideLoginLoading(true); return await blockByMethod(em, 'authByGoogle', je); }
      }
      if (serverMethod === 'google' && reg === 'password') { hideLoginLoading(true); return await blockByMethod(em, 'authByPw', null); }
      if (serverMethod === 'password' && reg === 'google') { hideLoginLoading(true); return await blockByMethod(em, 'authByGoogle', null); }
    }
    if (serverMethod) regSet(em, serverMethod);
    else if (hintUse === 'google') regSet(em, reg || 'google');
    else if (hintUse) regSet(em, reg || 'password');
    if (enteredFor === em + '|' + uid && S.sess === em) { hideLoginLoading(true); return true; }
    enteredFor = em + '|' + uid;
    try { if (S.users[em] && S.users[em].lock) delete S.users[em].lock; } catch (e) {}
    if (!S.users[em]) {
      var md = usr.user_metadata || {};
      var nm = md.full_name || md.name || md.preferred_username || em.split('@')[0];
      S.users[em] = { pw: '', name: nm, plan: 'free', cur: 'USD', secs: ['personal'], setup: 1, sec: 'personal' };
    }
    S.sess = em;
    saveLocal();
    try { var lq2 = await cl.from('profiles').select('locked').eq('id', uid).single(); if (lq2 && lq2.data) { var lu8 = S.users[em]; if (lu8) lu8.locked = !!lq2.data.locked; if (lq2.data.locked) { try { await cl.auth.signOut(); } catch (e) {} uid = null; S.sess = null; try { saveLocal(); } catch (e) {} try { hideLoginLoading(false); } catch (e) {} try { toast(t('accLocked'), true); } catch (e) {} return false; } } } catch (e) {}
    var pulledOk3 = await pullAll(uid, em, '');
    if (!pulledOk3) { try { toast(t('cloudFail'), true); } catch (e) {} }
    hideLoginLoading(true);
    toastOk();
    // Route into the app exactly like password login does (enter -> afterEnter
    // -> openApp). refresh() alone cannot leave the landing page because it
    // only re-renders when #app is already visible.
    try { if (typeof enter === 'function') { enter(em); return true; } } catch (e) {}
    try { if (typeof ov !== 'undefined') ov.hidden = true; } catch (e) {}
    try { if (typeof refresh === 'function') refresh(); } catch (e) {}
    return true;
  }

  function loadGIS() {
    return new Promise(function (resolve) {
      if (window.google && window.google.accounts && window.google.accounts.id) return resolve(true);
      var sc = document.createElement('script');
      sc.src = 'https://accounts.google.com/gsi/client';
      sc.async = true;
      sc.onload = function () { resolve(true); };
      sc.onerror = function () { resolve(false); };
      document.head.appendChild(sc);
      setTimeout(function () { resolve(!!(window.google && window.google.accounts && window.google.accounts.id)); }, 8000);
    });
  }

  function showGisFallback(finish) {
    try {
      var cancel = function () {
        var w = document.getElementById('gisFbWrap');
        if (w) w.remove();
        finish({ fallback: false, ok: false, cancelled: true });
      };
      var wrap = document.getElementById('gisFbWrap');
      if (!wrap) {
        var st = document.getElementById('gisFbStyle');
        if (!st) {
          st = document.createElement('style');
          st.id = 'gisFbStyle';
          st.textContent = '@keyframes gfIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}#gisFbCard{animation:gfIn .22s ease-out}';
          document.head.appendChild(st);
        }
        wrap = document.createElement('div');
        wrap.id = 'gisFbWrap';
        wrap.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
        wrap.innerHTML =
          '<div id="gisFbCard" role="dialog" aria-modal="true" style="position:relative;background:var(--c,#14161f);color:var(--tx,#eef0f7);border:1px solid var(--b,#262a38);border-radius:18px;padding:26px 20px 20px;max-width:340px;width:100%;text-align:center;box-shadow:0 20px 55px rgba(0,0,0,.5)">' +
          '<button id="gisFbX" type="button" aria-label="close" style="position:absolute;top:10px;inset-inline-end:10px;width:32px;height:32px;border-radius:50%;border:1px solid var(--b,#262a38);background:transparent;color:var(--tx,#eef0f7);font-size:14px;cursor:pointer;line-height:1">✕</button>' +
          '<div style="display:flex;justify-content:center;margin-bottom:12px"><span style="width:46px;height:46px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;color:#4285F4;font-size:24px;box-shadow:0 4px 14px rgba(0,0,0,.25)">G</span></div>' +
          '<h3 style="margin:0 0 6px;font-size:17px;font-weight:700">' + t('gisT') + '</h3>' +
          '<p style="margin:0 0 16px;font-size:13px;opacity:.72;line-height:1.6">' + t('gisD') + '</p>' +
          '<div id="gisFbBtn" style="display:flex;justify-content:center;min-height:44px"></div></div>';
        document.body.appendChild(wrap);
        wrap.addEventListener('click', function (e) { if (e.target === wrap) cancel(); });
        var xBtn = wrap.querySelector('#gisFbX');
        if (xBtn) xBtn.addEventListener('click', cancel);
      }
      var slot = wrap.querySelector('#gisFbBtn');
      slot.innerHTML = '';
      var bw = Math.max(200, Math.min(280, (document.documentElement.clientWidth || 360) - 96));
      window.google.accounts.id.renderButton(slot, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', width: bw });
    } catch (e) { finish({ fallback: false, ok: false, text: t('gisFail') }); }
  }

  async function gisGoogle() {
    var cl = getClient(); if (!cl || !cfg().googleClientId) return { fallback: false, ok: false, text: t('gisFail') };
    try { if (!(await loadGIS())) return { fallback: false, ok: false, text: t('gisFail') }; } catch (e) { return { fallback: false, ok: false, text: t('gisFail') }; }
    var raw = '';
    try {
      var arr = new Uint8Array(16);
      crypto.getRandomValues(arr);
      raw = Array.from(arr).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
    } catch (e) {}
    var hashed = raw;
    if (raw && window.crypto && crypto.subtle) {
      try {
        var h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
        hashed = Array.from(new Uint8Array(h)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      } catch (e) {}
    }
    return await new Promise(function (resolve) {
      var done = false;
      function finish(v) { if (!done) { done = true; resolve(v); } }
      try {
        window.google.accounts.id.initialize({
          client_id: cfg().googleClientId,
          nonce: hashed,
          context: 'signin',
          callback: async function (resp) {
            try { var w0 = document.getElementById('gisFbWrap'); if (w0) w0.remove(); } catch (e) {}
            try {
              showLoginLoading();
              var r = await cl.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: raw });
              if (r && r.error) { hideLoginLoading(true); return finish({ fallback: false, ok: false, text: t('socFail') }); }
              uid = r.data.user.id; email = r.data.user.email;
              await enterWithSession(r.data.user, 'google', true);
              finish({ fallback: false, ok: true });
            } catch (e) { hideLoginLoading(true); finish({ fallback: false, ok: false, text: t('socFail') }); }
          }
        });
        window.google.accounts.id.prompt(function (n) {
          try {
            var displayed = false;
            try { displayed = !!(n && n.isDisplayed && n.isDisplayed()); } catch (e) {}
            if (!displayed) showGisFallback(finish);
          } catch (e) { finish({ fallback: false, ok: false, text: t('gisFail') }); }
        });
      } catch (e) { finish({ fallback: false, ok: false, text: t('gisFail') }); }
    });
  }

  async function signOut() {
    var cl = getClient(); uid = null; email = null; enteredFor = ''; try { resetSyncState(); } catch (e) {}
    if (cl) { try { await cl.auth.signOut(); } catch (e) {} }
  }

  function urlB64ToUint8(b64) { const pad = '='.repeat((4 - b64.length % 4) % 4); const s = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/'); const raw = window.atob(s); const out = new Uint8Array(raw.length); for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i); return out; }
  async function ensureUid() { if (uid) return uid; const cl = getClient(); if (!cl) return null; try { const ses = await cl.auth.getSession(); const usr = ses && ses.data && ses.data.session && ses.data.session.user; if (usr) { uid = usr.id; email = usr.email; } } catch (e) {} return uid; }
  function pushToast(k, err) { try { toast(t(k), err); } catch (e) {} }
  function pushSetStatus(k) { try { const el = document.getElementById('pushStatus'); if (el) el.textContent = t(k); } catch (e) {} }
  window.enablePushNotifications = async function () {
    try {
      const cfg = window.XAM_SUPA || {};
      if (!cfg.vapidPublicKey) return pushToast('pushFail', true);
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return pushToast('pushUnsupported', true);
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return pushToast('denied', true);
      const id = await ensureUid(); if (!id) return pushToast('pushFail', true);
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8(cfg.vapidPublicKey) });
      const cl = getClient(); if (!cl) return pushToast('pushFail', true);
      const r = await cl.from('push_subscriptions').upsert({ user_id: id, endpoint: sub.endpoint, subscription: sub.toJSON(), updated_at: new Date().toISOString() }, { onConflict: 'endpoint' });
      if (r.error) return pushToast('pushFail', true);
      pushSetStatus('pushStatusOn'); pushToast('pushOn');
    } catch (e) { pushToast('pushFail', true); }
  };
  window.testPushNotification = async function () {
    try {
      const cl = getClient(); if (!cl) return pushToast('pushFail', true);
      const id = await ensureUid(); if (!id) return pushToast('pushFail', true);
      const r = await cl.functions.invoke('send-push', { body: { title: 'XAMİY', body: t('pushTestBody'), url: './' } });
      if (r.error) return pushToast('pushFail', true);
      pushToast('pushTestBody');
    } catch (e) { pushToast('pushFail', true); }
  };
  try { if ('serviceWorker' in navigator && 'PushManager' in window) { let __pt = 0; const __piv = setInterval(() => { const __el = document.getElementById('pushStatus'); if (__el) { clearInterval(__piv); navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription()).then((s) => { if (s) pushSetStatus('pushStatusOn'); else pushSetStatus('pushStatusOff'); }).catch(() => {}); } else if (++__pt > 60) clearInterval(__piv); }, 1000); } } catch (e) {}
  function startNoticesRt() {
    if (!uid || noticesChan) return;
    var cl = getClient(); if (!cl) return;
    try {
      noticesChan = cl.channel('xamiy-inbox-' + uid).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inbox_messages', filter: 'user_id=eq.' + uid }, function (payload) {
        var m = payload && payload.new; if (!m || !m.id) return;
        try { if (typeof notifyXamiy === 'function') notifyXamiy('system', m.title || 'XAMİY', m.body || ''); } catch (e) {}
        try { if (typeof toast === 'function') toast((m.title || 'XAMİY') + ' — ' + (m.body || '')); } catch (e) {}
        try { if (window.XCloudExtra && window.XCloudExtra.markNoticesRead) window.XCloudExtra.markNoticesRead([m.id]); } catch (e) {}
      }).subscribe(function (st) { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') { try { cl.removeChannel(noticesChan); } catch (e) {} noticesChan = null; } });
    } catch (e) { noticesChan = null; }
  }

  function stopNoticesRt() {
    if (!noticesChan) return;
    try { var cl = getClient(); if (cl) cl.removeChannel(noticesChan); } catch (e) {}
    noticesChan = null;
  }

  async function pushNow() {
    var cl = getClient(); if (!cl) return false;
    try {
      if (!uid) {
        var ses = await cl.auth.getSession();
        var usr = ses && ses.data && ses.data.session && ses.data.session.user;
        if (usr) { uid = usr.id; email = usr.email; }
      }
    } catch (e) {}
    if (!uid || !S.sess) return false;
    pushing = true;
    try { var r = await pushAll(uid, S.sess); if (r) { try { localStorage.setItem('xamiy-cloud-lastpush', String(Date.now())); } catch (e) {} } return r; } finally { pushing = false; }
  }

  async function pullNow() {
    var cl = getClient(); if (!cl || !uid || !S.sess) return false;
    var ok = await pullAll(uid, S.sess, '');
    if (ok) { try { refresh(); } catch (e) {} }
    return ok;
  }

  async function syncNow() {
    if (!enabled()) { try { toast(t('cloudOff'), true); } catch (e) {} return false; }
    if (!uid) { try { toast(t('cloudFail'), true); } catch (e) {} return false; }
    return pushNow();
  }

  function loop() {
    setInterval(function () {
      try {
        if (!enabled() || pushing || !uid || typeof S === 'undefined' || !S.sess) return;
        var bpRaw = '';
        try { bpRaw = localStorage.getItem(BP_KEY) || ''; } catch (e) {}
        var bpChanged = bpRaw !== bpSnapshot;
        if ((window.__xDirty || bpChanged) && Date.now() - lastPush > 1500) {
          window.__xDirty = 0;
          pushNow();
        }
      } catch (e) {}
    }, 2500);
    try {
      window.addEventListener('online', function () { window.__xDirty = 1; });
    } catch (e) {}
  }

  async function init() {
    try { bpSnapshot = localStorage.getItem(BP_KEY) || ''; } catch (e) {}
    loop();
    var cl = getClient(); if (!cl) { try { window.__xBootPullPending = 0; if (window.__xBootVeilDone) window.__xBootVeilDone(); } catch (e) {} return; }
    try {
      cl.auth.onAuthStateChange(function (ev, sess) {
        try {
          var usr = sess && sess.user;
          if (usr) { uid = usr.id; email = usr.email; try { startNoticesRt(); } catch (e) {} } else { try { stopNoticesRt(); } catch (e) {} }
          if (ev === 'PASSWORD_RECOVERY') {
            if (typeof window !== 'undefined' && window.xOnRecovery) window.xOnRecovery();
            return;
          }
          try { if (usr && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && localStorage.getItem('xamiy-otp-reset') == '1') { if (window.xOnRecovery) window.xOnRecovery(); return; } } catch (e) {}
          if (usr && usr.email && typeof S !== 'undefined' && (!S.sess || !S.users[S.sess]) && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION')) {
            var u0 = usr;
            setTimeout(function () { try { if (typeof S !== 'undefined' && (!S.sess || !S.users[S.sess])) enterWithSession(u0); } catch (e) {} }, 700);
          }
        } catch (e) {}
      });
    } catch (e) {}
    try {
      var ses = await cl.auth.getSession();
      var usr = ses && ses.data && ses.data.session && ses.data.session.user;
      if (usr && typeof S !== 'undefined' && S.sess === usr.email && S.users[S.sess]) {
        uid = usr.id; email = usr.email;
        try { startNoticesRt(); } catch (e) {}
        window.__xBootPullPending = 1;
        try {
          if (!window.__xDirty) await pullAll(uid, usr.email, '');
          else await pushAll(uid, usr.email);
          try { if (typeof refresh === 'function') refresh(); } catch (e) {}
        } finally {
          window.__xBootPullPending = 0;
          try { if (window.__xBootVeilDone) window.__xBootVeilDone(); } catch (e) {}
        }
      }
    } catch (e) {} finally {
      try { window.__xBootPullPending = 0; if (window.__xBootVeilDone) window.__xBootVeilDone(); } catch (e) {}
    }
  }

  window.XCloud = {
    enabled: enabled,
    tryAuth: tryAuth,
    sendReset: sendReset, sendOtp: sendOtp, verifyOtp: verifyOtp,
    checkEmail: checkEmail,
    signOut: signOut,
    pushNow: pushNow,
    pullNow: pullNow,
    syncNow: syncNow,
    social: social,
    gisGoogle: gisGoogle,
    sendLoginLink: sendLoginLink,
    verifyCode: verifyCode,
    updatePassword: updatePassword,
    enterWithSession: enterWithSession,
    sessionEmail: function () { return email; },
    get uid() { return uid; }
  };
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { init(); });
  } else { init(); }
  function tok24(){var a=new Uint8Array(18);crypto.getRandomValues(a);var s='';a.forEach(function(x){s+=String.fromCharCode(x)});return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
  async function fxInvoke(name, body) { var cl = getClient(); if (!cl) return { configured: false }; try { var r = await cl.functions.invoke(name, { body: body || {} }); if (r && r.error) return { configured: false }; return r.data || { configured: false }; } catch (e) { return { configured: false }; } }
  window.XCloudExtra = {
    sendEmailReport: async function (p) { return fxInvoke('email-report', p || {}); },
    assistant: async function (p) { return fxInvoke('assistant', p || {}); },
    fetchPro: async function () { var cl = getClient(); if (!cl || !uid) return; try { var r = await cl.from('profiles').select('plan,pro_until,plan_since,bp_trial_start,bp_trial_wiped,locked').eq('id', uid).single(); if (r.data && S.users && S.users[email]) { S.users[email].proUntil = r.data.pro_until || null; if (r.data.plan) S.users[email].plan = r.data.plan; S.users[email].planSince = r.data.plan_since || null; S.users[email].bpTrialStart = r.data.bp_trial_start || null; if ('bp_trial_wiped' in r.data) S.users[email].bpTrialWiped = !!r.data.bp_trial_wiped; S.users[email].locked = !!r.data.locked; if (!r.data.locked) { try { localStorage.removeItem('xamiy-locked'); } catch (e) {} } save(); try { if (window.__vipRefresh) window.__vipRefresh(); } catch (e) {} try { if (window.__bpTrialCheck) window.__bpTrialCheck(); } catch (e) {} try { if (window.__lockedCheck) window.__lockedCheck(); } catch (e) {} } } catch (e) {} },
    upsertEmailSettings: async function (to) { var cl = getClient(); if (!cl || !uid) return false; try { var r = await cl.from('email_reports').upsert({ user_id: uid, recipient: to, active: true, updated_at: new Date().toISOString() }, { onConflict: 'user_id' }); return !(r && r.error); } catch (e) { return false; } },
    createSharedSnapshot: async function (data) { var cl = getClient(); if (!cl || !uid) return null; try { var token = tok24(); var r = await cl.from('shared_snapshots').insert({ owner_id: uid, token: token, title: (data && data.title) || 'XAMIY', data: data, expires_at: new Date(Date.now() + 30 * 864e5).toISOString() }).select('token').single(); return (r && r.data) || null; } catch (e) { return null; } },
    revokeSharedSnapshots: async function () { var cl = getClient(); if (!cl || !uid) return false; try { var r = await cl.from('shared_snapshots').delete().eq('owner_id', uid); return !(r && r.error); } catch (e) { return false; } },
    inviteMember: async function (em) { var cl = getClient(); if (!cl || !uid) return false; try { var r = await cl.from('workspace_members').insert({ owner_id: uid, owner_email: email, member_email: String(em || '').toLowerCase(), role: 'viewer' }); return !(r && r.error); } catch (e) { return false; } },
    recordReferral: async function (code) { var cl = getClient(); if (!cl || !uid || !code) return false; try { var rpc = await cl.rpc('referral_referrer', { p_code: code }); var rid = rpc && rpc.data; if (!rid || rid === uid) return false; var r = await cl.from('referrals').insert({ code: code, referrer_id: rid, referred_id: uid, referred_email: email }); return !(r && r.error); } catch (e) { return false; } },
    fetchReferralCount: async function () { var cl = getClient(); if (!cl || !uid) return; try { var r = await cl.from('referrals').select('id', { count: 'exact', head: true }).eq('referrer_id', uid); if (r && !r.error && S.users && S.users[email]) { var n = r.count || 0; S.users[email].refCount = n; try { localStorage.setItem('xamiy-refcount-' + email, String(n)); } catch (e) {} save(); } } catch (e) {} }
  };
  try { setInterval(function () { try { if (window.__saveDirty && email && uid && !suppress && !pushing) { window.__saveDirty = 0; pushNow(); } } catch (e) {} }, 4000); } catch (e) {}
  try { Object.assign(window.XCloudExtra, {
    fetchMyNotices: async function () { var cl = getClient(); if (!cl || !uid) return []; try { var r = await cl.from('inbox_messages').select('id,title,body,url').eq('user_id', uid).is('read_at', null).order('created_at', { ascending: true }).limit(5); return (r && r.data) || []; } catch (e) { return []; } },
    markNoticesRead: async function (ids) { var cl = getClient(); if (!cl || !uid || !ids || !ids.length) return false; try { var r = await cl.from('inbox_messages').update({ read_at: new Date().toISOString() }).in('id', ids).eq('user_id', uid); return !(r && r.error); } catch (e) { return false; } },
    geoInfo: async function () { var cl = getClient(); if (!cl) return null; try { var r = await cl.functions.invoke('geo-info', { method: 'POST', body: {} }); return (r && r.data) || null; } catch (e) { return null; } }, 
    redeemCode: async function (code) { var cl = getClient(); if (!cl || !uid) return { ok: false, error: 'auth' }; try { var r = await cl.rpc('redeem_code', { p_code: code }); if (r && r.error) return { ok: false, error: 'invalid' }; return (r && r.data) || { ok: false, error: 'invalid' }; } catch (e) { return { ok: false, error: 'invalid' }; } }, 
    myReferralDetails: async function () { var cl = getClient(); if (!cl || !uid) return null; try { var r = await cl.rpc('my_referral_details'); if (r && r.error) return null; return (r && r.data) || null; } catch (e) { return null; } },
    wipeBpTrial: async function () { var cl = getClient(); if (!cl || !uid) return { ok: false, error: 'auth' }; try { var r = await cl.rpc('wipe_bp_trial'); if (r && r.error) return { ok: false, error: 'invalid' }; return (r && r.data) || { ok: false }; } catch (e) { return { ok: false, error: 'invalid' }; } },
    saveReportSnapshot: async function (summary) { var cl = getClient(); if (!cl || !uid || !summary) return false; try { var wk = new Date().toISOString().slice(0, 10); var r = await cl.from('report_snapshots').upsert({ user_id: uid, week: wk, summary: summary }, { onConflict: 'user_id,week' }); return !(r && r.error); } catch (e) { return false; } },
    upsertProfileFields: async function (fields) { var cl = getClient(); if (!cl || !uid) return false; try { var body = Object.assign({ id: uid }, fields || {}); var r = await cl.from('profiles').upsert(body, { onConflict: 'id' }); return !(r && r.error); } catch (e) { return false; } },
    uploadReceipt: async function (txId, dataUrl) { var cl = getClient(); if (!cl || !uid) return null; try { var blob = await (await fetch(dataUrl)).blob(); var path = uid + '/' + txId + '.jpg'; var r = await cl.storage.from('receipts').upload(path, blob, { upsert: true, contentType: 'image/jpeg' }); if (r && r.error) return null; return path; } catch (e) { return null; } },
    deleteReceipt: async function (path) { var cl = getClient(); if (!cl || !path) return false; try { var r = await cl.storage.from('receipts').remove([path]); return !(r && r.error); } catch (e) { return false; } },
    receiptSignedUrl: async function (path) { var cl = getClient(); if (!cl || !path) return null; try { var r = await cl.storage.from('receipts').createSignedUrl(path, 3600); return (r && r.data && r.data.signedUrl) || null; } catch (e) { return null; } },
    fetchSharedWithMe: async function () { var cl = getClient(); if (!cl || !uid || !email) return []; try { var r = await cl.from('workspace_members').select('owner_id,owner_email,role').eq('member_email', email); return (r && r.data) || []; } catch (e) { return []; } },
    getOwnerSummary: async function (ownerId) { var cl = getClient(); if (!cl || !uid || !ownerId) return null; try { var tx = []; try { var from2 = 0; while (true) { var er = await cl.from('sync_rows').select('ord,data').eq('user_id', ownerId).eq('bucket', '').eq('field', 'tx').order('ord', { ascending: true }).range(from2, from2 + 999); if (!er || er.error || !er.data || !er.data.length) break; tx = tx.concat(er.data); if (er.data.length < 1000) break; from2 += 1000; } tx.sort(function (a, b) { return (a.ord || 0) - (b.ord || 0); }); tx = tx.map(function (r) { return r.data; }); } catch (e) {} if (!tx.length) { var r = await cl.from('user_data').select('bucket,data').eq('user_id', ownerId); if (!r || r.error || !r.data) return null; var main = null; for (var i = 0; i < r.data.length; i++) if (r.data[i].bucket === '') main = r.data[i]; var d2 = (main && main.data) || {}; tx = d2.tx || []; } var inc = 0, out = 0; tx.forEach(function (x) { if (x.t === 'i') inc += +x.a || 0; else out += +x.a || 0; }); var rows = tx.slice(-10).reverse().map(function (x) { return '<div class="li"><span>' + String(x.n || '').replace(/</g, '&lt;') + '</span><b>' + (+x.a || 0) + '</b></div>'; }).join(''); var html = '<div class="li"><span>' + t('bal') + '</span><b>' + (inc - out) + '</b></div><div class="li"><span>' + t('tin') + '</span><b class="pos">' + inc + '</b></div><div class="li"><span>' + t('tout') + '</span><b class="neg">' + out + '</b></div>' + rows; return { email: ownerId, html: html }; } catch (e) { return null; } }
  }); } catch (e) {}

})();
