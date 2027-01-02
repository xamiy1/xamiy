/* XAMİY cloud-sync test — audit observation 17 (first-contact data loss).
 *
 * Loads the real app.js + cloud-sync.js in jsdom with an in-memory fake
 * Supabase client (window.supabase stub), then drives the REAL login path
 * (XCloud.tryAuth) from a device that has never synced and holds only
 * partial local data. The cloud holds an extra bucket + entity rows + a
 * company this device has never seen. Before the fix, pushAll deleted them;
 * after the fix the login pulls+merges first, and pushAll's delete loops are
 * gated on isSynced(), so nothing is lost. A synced device must still be
 * able to delete buckets it intentionally removed.
 *
 * Run: npm run test:sync
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const assert = (cond, msg) => { if (!cond) throw new Error(msg || 'assertion failed'); };

const EM = 'sync@test.dev';
const UID = '11111111-2222-3333-4444-555555555555';
const NOW = new Date().toISOString();

/* ---------- in-memory fake Supabase (postgrest-ish subset) ---------- */
const tables = {
  profiles: [{ id: UID, email: EM, name: 'Cloud User', cur: 'USD', secs: ['personal'], setup: 1, sec: 'personal', locked: false }],
  user_data: [
    { user_id: UID, bucket: '', data: { tag: 'cloud-personal' }, updated_at: NOW },
    { user_id: UID, bucket: ':cloudonly', data: { secret: 'keep-me' }, updated_at: NOW },
  ],
  sync_rows: [
    { user_id: UID, bucket: ':cloudonly', field: 'items', row_id: '1', ord: 0, hash: 'h1', data: { id: 1, label: 'cloud-item' }, updated_at: NOW },
  ],
  bp_companies: [
    { id: 'co-cloud-1', owner_id: UID, owner_email: EM, data: { id: 'co-cloud-1', name: 'CloudCo', codeHash: 'ch', ownerEmail: EM, email: EM, employees: [] }, updated_at: NOW },
  ],
  bp_members: [],
};

let failTables = new Set();
let failRpc = false;
function makeBuilder(table) {
  const b = { _filters: [], _op: 'select', _payload: null, _oc: null, _single: false, _maybe: false, _range: null, _p: null };
  const match = (r) => b._filters.every((f) => (f[0] === '__in' ? f[2].includes(r[f[1]]) : f[0] === '__neq' ? r[f[1]] !== f[2] : r[f[0]] === f[1]));
  function exec() {
    if (!b._p) b._p = (async () => {
      const rows = tables[table] || (tables[table] = []);
      if (b._op === 'select') {
        if (failTables.has(table)) return { data: null, error: { message: 'fake read failure', code: 'FAKE_ERR' } };
        let out = rows.filter(match).map((r) => ({ ...r }));
        if (b._range) out = out.slice(b._range[0], b._range[1] + 1);
        if (b._single) return out.length ? { data: out[0], error: null } : { data: null, error: { message: 'no rows' } };
        if (b._maybe) return { data: out[0] || null, error: null };
        return { data: out, error: null, count: out.length };
      }
      if (b._op === 'insert') { const ps = [].concat(b._payload); ps.forEach((p) => rows.push({ ...p })); return { data: ps, error: null }; }
      if (b._op === 'upsert') {
        const keys = String(b._oc).split(',').map((s) => s.trim());
        [].concat(b._payload).forEach((p) => {
          const ix = rows.findIndex((r) => keys.every((k) => r[k] === p[k]));
          if (ix >= 0) rows[ix] = { ...rows[ix], ...p }; else rows.push({ ...p });
        });
        return { data: b._payload, error: null };
      }
      if (b._op === 'update') { rows.forEach((r) => { if (match(r)) Object.assign(r, b._payload); }); return { data: null, error: null }; }
      if (b._op === 'delete') { tables[table] = rows.filter((r) => !match(r)); return { data: null, error: null }; }
      return { data: null, error: null };
    })();
    return b._p;
  }
  const api = {
    select() { b._op = 'select'; return api; },
    insert(p) { b._op = 'insert'; b._payload = p; return api; },
    upsert(p, o) { b._op = 'upsert'; b._payload = p; b._oc = (o && o.onConflict) || 'id'; return api; },
    update(p) { b._op = 'update'; b._payload = p; return api; },
    delete() { b._op = 'delete'; return api; },
    eq(c, v) { b._filters.push([c, v]); return api; },
    in(c, vs) { b._filters.push(['__in', c, vs]); return api; },
    neq(c, v) { b._filters.push(['__neq', c, v]); return api; },
    order() { return api; },
    limit() { return api; },
    range(a, z) { b._range = [a, z]; return api; },
    single() { b._single = true; return exec(); },
    maybeSingle() { b._maybe = true; return exec(); },
    then(res, rej) { return exec().then(res, rej); },
  };
  return api;
}

const fakeClient = {
  from: (t) => makeBuilder(t),
  rpc: async (fn) => (failRpc ? { data: null, error: { message: 'fake rpc failure', code: 'FAKE_ERR' } } : { data: fn === 'bp_list_member_companies' ? [] : null, error: null }),
  auth: {
    signInWithPassword: async ({ email: em }) => ({ data: { user: { id: UID, email: em, identities: [{ provider: 'email' }], app_metadata: { providers: ['email'] } }, session: { access_token: 't' } }, error: null }),
    signUp: async ({ email: em }) => ({ data: { user: { id: UID, email: em }, session: { access_token: 't' } }, error: null }),
    signOut: async () => ({ error: null }),
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: { id: UID, email: EM } }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    resetPasswordForEmail: async () => ({ error: null }),
  },
  functions: { invoke: async () => ({ data: {}, error: null }) },
  channel: () => ({ on() { return this; }, subscribe() { return this; } }),
  removeChannel: async () => {},
};

(async () => {
  const pageErrors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => {
    const m = String((e && e.message) || e);
    if (/Could not load|resource|not implemented/i.test(m)) return;
    pageErrors.push(m);
  });

  const html = read('index.html')
    .replace(/<link href="https:\/\/fonts[^>]*>/g, '')
    .replace(/<script src="assets\/js\/[^"]*"><\/script>/g, '');

  const dom = new JSDOM(html, { url: 'https://xamiy.com/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc });
  const { window } = dom;
  const { document } = window;
  if (!window.TextEncoder) window.TextEncoder = TextEncoder;
  if (!window.crypto || !window.crypto.subtle) {
    const { webcrypto } = require('crypto');
    Object.defineProperty(window, 'crypto', {
      value: { getRandomValues: (arr) => webcrypto.getRandomValues(arr), subtle: { digest: (alg, data) => webcrypto.subtle.digest(alg, Buffer.from(data)) } },
      configurable: true,
    });
  }
  window.IntersectionObserver = class { constructor() {} observe() {} unobserve() {} disconnect() {} };
  window.scrollTo = () => {};
  window.confirm = () => true;
  window.alert = () => {};
  window.open = () => null;
  if (!window.matchMedia) window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  window.Element.prototype.scrollIntoView = () => {};
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });

  // Fake cloud BEFORE the app scripts evaluate (cloud-sync builds its client lazily via window.supabase).
  window.XAM_SUPA = { url: 'https://fake.supabase.co', anonKey: 'anon-test' };
  window.supabase = { createClient: () => fakeClient };

  for (const src of ['assets/js/app.js', 'assets/js/cloud-sync.js']) {
    const el = document.createElement('script');
    el.textContent = read(src);
    document.body.appendChild(el);
  }
  const bridge = document.createElement('script');
  bridge.textContent = 'window.__T={get S(){return S},save};';
  document.body.appendChild(bridge);

  const w = window;
  const S = w.__T.S;
  assert(w.XCloud && typeof w.XCloud.tryAuth === 'function', 'XCloud.tryAuth exposed');

  // Local device state: a local account with only partial data, never synced (no flag).
  S.users[EM] = { pw: 'x', name: 'Local', plan: 'free', cur: 'USD', secs: ['personal'], setup: 1, sec: 'personal' };
  S.sess = EM;
  S.d = S.d || {};
  S.d[EM] = { tag: 'local-personal' };
  w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify({ companies: [{ id: 'co-local-1', name: 'LocalCo', codeHash: 'ch', ownerEmail: EM, email: EM, employees: [] }] }));
  w.localStorage.removeItem('xamiy-cloud-synced-' + EM);

  // Scenario 1: first-contact login must pull+merge before pushing (obs 17).
  const r = await w.XCloud.tryAuth('login', EM, 'Password1!');
  assert(r && r.action === 'enter', 'login entered, got ' + JSON.stringify(r));
  assert(tables.user_data.some((x) => x.bucket === ':cloudonly'), 'cloud-only bucket survived first-contact push');
  assert(tables.sync_rows.some((x) => x.bucket === ':cloudonly'), 'cloud-only entity rows survived first-contact push');
  assert(tables.bp_companies.some((x) => x.id === 'co-cloud-1'), 'cloud company survived first-contact push');
  assert(tables.bp_companies.some((x) => x.id === 'co-local-1'), 'local company was pushed up');
  assert(S.d[EM + ':cloudonly'] && S.d[EM + ':cloudonly'].secret === 'keep-me', 'cloud bucket pulled into local state');
  assert(S.d[EM + ':cloudonly'].items && S.d[EM + ':cloudonly'].items[0].label === 'cloud-item', 'cloud entity rows pulled into local state');
  const bpLocal = JSON.parse(w.localStorage.getItem('xamiy-business-pro-v1'));
  assert(bpLocal.companies.some((c) => c.id === 'co-cloud-1') && bpLocal.companies.some((c) => c.id === 'co-local-1'), 'companies merged locally');
  console.log('  ok  first-contact login pulls before pushing (obs 17)');

  // Scenario 2: a push from a device with NO synced flag must not delete cloud rows,
  // even when the bucket is absent locally (e.g. flag was cleared).
  w.localStorage.removeItem('xamiy-cloud-synced-' + EM);
  delete S.d[EM + ':cloudonly'];
  await w.XCloud.pushNow();
  assert(tables.user_data.some((x) => x.bucket === ':cloudonly'), 'unsynced push did not delete the cloud bucket');
  assert(tables.sync_rows.some((x) => x.bucket === ':cloudonly'), 'unsynced push did not delete cloud entity rows');
  console.log('  ok  unsynced push cannot delete cloud rows (obs 17 gate)');

  // Scenario 3: once synced, intentionally removed buckets DO get deleted (no over-blocking).
  w.localStorage.setItem('xamiy-cloud-synced-' + EM, UID);
  await w.XCloud.pushNow();
  assert(!tables.user_data.some((x) => x.bucket === ':cloudonly'), 'synced push deletes an intentionally removed bucket');
  assert(!tables.sync_rows.some((x) => x.bucket === ':cloudonly'), 'synced push deletes its entity rows');
  console.log('  ok  synced push still deletes intentionally removed buckets');

  // Scenario 4-8 (obs 32): ANY core read error must fail the pull — no synced
  // flag, no pushAll (hence no delete loops), login still enters locally.
  async function errScenario(name, setup, localCoId) {
    tables.user_data.push({ user_id: UID, bucket: ':err-' + name, data: { secret: 'keep-' + name }, updated_at: NOW });
    tables.sync_rows.push({ user_id: UID, bucket: ':err-' + name, field: 'items', row_id: '1', ord: 0, hash: 'h1', data: { id: 1 }, updated_at: NOW });
    const beforeUD = tables.user_data.length, beforeSR = tables.sync_rows.length;
    w.localStorage.removeItem('xamiy-cloud-synced-' + EM);
    S.d[EM] = { tag: 'local-partial' };
    delete S.d[EM + ':err-' + name];
    const bp = JSON.parse(w.localStorage.getItem('xamiy-business-pro-v1') || '{"companies":[]}');
    bp.companies.push({ id: localCoId, name: 'LocalErr', codeHash: 'ch', ownerEmail: EM, email: EM, employees: [] });
    w.localStorage.setItem('xamiy-business-pro-v1', JSON.stringify(bp));
    setup();
    const rr = await w.XCloud.tryAuth('login', EM, 'Password1!');
    failTables.clear(); failRpc = false;
    assert(rr && rr.action === 'enter', name + ': login still enters locally');
    assert(tables.user_data.length === beforeUD && tables.user_data.some((x) => x.bucket === ':err-' + name), name + ': no cloud bucket deleted on failed pull');
    assert(tables.sync_rows.length === beforeSR, name + ': no entity rows deleted on failed pull');
    assert(!tables.bp_companies.some((x) => x.id === localCoId), name + ': pushAll skipped after failed pull');
    assert(!w.localStorage.getItem('xamiy-cloud-synced-' + EM), name + ': device not marked synced after failed pull');
    console.log('  ok  failed pull (' + name + ') blocks push + synced flag (obs 32)');
  }
  await errScenario('profiles', () => failTables.add('profiles'), 'co-err-profiles');
  await errScenario('userdata', () => failTables.add('user_data'), 'co-err-userdata');
  await errScenario('syncrows', () => failTables.add('sync_rows'), 'co-err-syncrows');
  await errScenario('bpcompanies', () => failTables.add('bp_companies'), 'co-err-bpco');
  await errScenario('memberrpc', () => { failRpc = true; }, 'co-err-memberrpc');

  // Scenarios 9-11 (obs 46): pullAll is two-phase atomic — any fetch failure
  // must leave local state (profile fields, buckets, BP storage) completely
  // untouched, never a torn mix of freshly pulled buckets + stale companies.
  async function atomicScenario(name, setup) {
    tables.user_data.push({ user_id: UID, bucket: ':atom-' + name, data: { secret: 'atom-' + name }, updated_at: NOW });
    S.d[EM] = { tag: 'local-atom' };
    delete S.d[EM + ':atom-' + name];
    S.users[EM].name = 'LocalAtomic';
    const bpBefore = w.localStorage.getItem('xamiy-business-pro-v1');
    w.localStorage.removeItem('xamiy-cloud-synced-' + EM);
    setup();
    const rr = await w.XCloud.tryAuth('login', EM, 'Password1!');
    failTables.clear(); failRpc = false;
    assert(rr && rr.action === 'enter', name + ': login still enters locally');
    assert(S.users[EM].name === 'LocalAtomic', name + ': profile fields not applied on failed pull');
    assert(!S.d[EM + ':atom-' + name], name + ': scalar bucket not applied on failed pull');
    assert(S.d[EM] && S.d[EM].tag === 'local-atom', name + ': local bucket untouched on failed pull');
    assert(w.localStorage.getItem('xamiy-business-pro-v1') === bpBefore, name + ': BP storage untouched on failed pull');
    console.log('  ok  failed pull leaves local state untouched (' + name + ') (obs 46)');
  }
  await atomicScenario('syncrows', () => failTables.add('sync_rows'));
  await atomicScenario('bpcompanies', () => failTables.add('bp_companies'));
  await atomicScenario('memberrpc', () => { failRpc = true; });

  // Scenario 12 (obs 10): a MISSING profile row must not short-circuit into
  // pushAll - the full pull still runs so cloud buckets/entities are fetched
  // and staged before anything is ever pushed back.
  {
    tables.profiles = [];
    tables.user_data.push({ user_id: UID, bucket: ':noprof', data: { secret: 'keep-noprof' }, updated_at: NOW });
    tables.sync_rows.push({ user_id: UID, bucket: ':noprof', field: 'items', row_id: '1', ord: 0, hash: 'h1', data: { id: 1, label: 'noprof-item' }, updated_at: NOW });
    S.d[EM] = { tag: 'local-noprof' };
    delete S.d[EM + ':noprof'];
    w.localStorage.removeItem('xamiy-cloud-synced-' + EM);
    const rr = await w.XCloud.tryAuth('login', EM, 'Password1!');
    assert(rr && rr.action === 'enter', 'noprof: login still enters');
    assert(S.d[EM + ':noprof'] && S.d[EM + ':noprof'].secret === 'keep-noprof', 'noprof: cloud bucket pulled despite missing profile');
    assert(S.d[EM + ':noprof'].items && S.d[EM + ':noprof'].items[0].label === 'noprof-item', 'noprof: cloud entity rows pulled despite missing profile');
    assert(tables.user_data.some((x) => x.bucket === ':noprof'), 'noprof: cloud bucket not deleted');
    console.log('  ok  missing profile still pulls everything before any push (obs 10)');
  }

  if (pageErrors.length) console.log('  (page errors ignored: ' + pageErrors.slice(0, 3).join(' | ') + ')');
  console.log('CLOUD SYNC TEST ALL PASSED');
  process.exit(0);
})().catch((e) => {
  console.error('CLOUD SYNC TEST FAILED:', e && e.stack || e);
  process.exit(1);
});
