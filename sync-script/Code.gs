// Garage log sync. This runs in your own Google account and keeps your
// garage in one file in your Google Drive, so your iPhone and Macs stay in step.
// Your car data lives only in that Drive file and on your devices, never on GitHub.

const DATA_FILE_ID = 'PASTE_DATA_FILE_ID';          // "Garage Log Data.json" in your Drive's Garage Log folder
const RECEIPTS_FOLDER_ID = 'PASTE_RECEIPTS_FOLDER_ID'; // Garage Log > Receipts
const APP_URL = 'https://absinthe-007.github.io/Garage-Log/';
// If the setup link says to, paste your web app URL here (Deploy > Manage deployments > Web app URL).
const WEB_APP_URL = '';

const COLS = ['vehicles', 'items', 'logs', 'upgrades'];

function doGet() { return out({ ok: true, app: 'garage-log' }); }

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, error: 'bad request' }); }
  const key = PropertiesService.getScriptProperties().getProperty('SYNC_KEY');
  if (!key || !b || b.k !== key) return out({ ok: false, error: 'this device isn’t linked; open your setup link again' });
  if (b.op === 'sync') return out(sync(b.state));
  if (b.op === 'upload') return out(upload(b));
  return out({ ok: false, error: 'unknown request' });
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function sync(incoming) {
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    const f = DriveApp.getFileById(DATA_FILE_ID);
    let st;
    try { st = JSON.parse(f.getBlob().getDataAsString()); } catch (x) { st = {}; }
    st = norm(st);
    mergeInbox(st, f);
    if (incoming) merge(st, norm(incoming));
    st.app = 'garage-log'; st.v = 1; st.exported = Date.now();
    f.setContent(JSON.stringify(st));
    return { ok: true, state: st };
  } finally { lock.releaseLock(); }
}

// Claude can drop "Garage Log Inbox ....json" files (same format) next to the data file;
// they're merged here once, then moved to the trash.
function mergeInbox(st, dataFile) {
  const parents = dataFile.getParents();
  if (!parents.hasNext()) return;
  const files = parents.next().getFiles();
  while (files.hasNext()) {
    const g = files.next();
    if (g.getName().indexOf('Garage Log Inbox') !== 0 || g.isTrashed()) continue;
    try { merge(st, norm(JSON.parse(g.getBlob().getDataAsString()))); } catch (x) {}
    g.setTrashed(true);
  }
}

function okId(id) { return typeof id === 'string' && /^[A-Za-z0-9_.~:@+-]{1,120}$/.test(id) && id !== '.' && id !== '..'; }

function norm(s) {
  const r = { records: {}, tombs: {} };
  const t = (s && s.tombs) || {};
  for (const k in t) if (typeof t[k] === 'number') r.tombs[k] = t[k];
  for (const c of COLS) {
    let v = (s && s.records && s.records[c]) || {};
    const o = {};
    (Array.isArray(v) ? v : Object.values(v)).forEach(function (x) { if (x && okId(x.id)) o[x.id] = x; });
    r.records[c] = o;
  }
  return r;
}

// Newer edit wins; a deletion wins over anything older than it.
function merge(st, src) {
  for (const c of COLS) for (const rec of Object.values(src.records[c] || {})) {
    const cur = st.records[c][rec.id], t = st.tombs[c + '/' + rec.id] || 0;
    if (t && (rec.upd || 0) <= t) continue;
    if (!cur || (rec.upd || 0) >= (cur.upd || 0)) st.records[c][rec.id] = rec;
  }
  for (const k in src.tombs) {
    const t = src.tombs[k], parts = k.split('/'), c = parts[0], id = parts[1];
    if (COLS.indexOf(c) < 0) continue;
    if (!(st.tombs[k] >= t)) st.tombs[k] = t;
    const cur = st.records[c][id];
    if (cur && (cur.upd || 0) <= t) delete st.records[c][id];
  }
}

function upload(b) {
  const type = String(b.type || '');
  if (!/^image\/|^application\/pdf$/.test(type)) return { ok: false, error: 'pictures or PDFs only' };
  const bytes = Utilities.base64Decode(String(b.data || ''));
  if (bytes.length > 15 * 1024 * 1024) return { ok: false, error: 'that file is too big' };
  const name = new Date().toISOString().slice(0, 10) + ' ' + String(b.name || 'receipt').replace(/[\/\\]/g, '-').slice(0, 80);
  const file = DriveApp.getFolderById(RECEIPTS_FOLDER_ID).createFile(Utilities.newBlob(bytes, type, name));
  return { ok: true, id: file.getId() };
}

// Run this once after deploying. It emails you the link that links each iPhone and Mac.
function showSetupLink() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('SYNC_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); p.setProperty('SYNC_KEY', k); }
  const u = WEB_APP_URL || ScriptApp.getService().getUrl() || '';
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u)) {
    Logger.log('First deploy this as a web app (Deploy > New deployment > Web app). If you already did, copy the Web app URL from Deploy > Manage deployments into WEB_APP_URL at the top, save, and run showSetupLink again.');
    return;
  }
  const tok = Utilities.base64EncodeWebSafe(JSON.stringify({ u: u, k: k })).replace(/=+$/, '');
  const link = APP_URL + '#setup=' + tok;
  const me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(me, 'Garage log setup link',
    'Open this link on your iPhone and each Mac to link it to your Garage log:\n\n' + link +
    '\n\nKeep this email to yourself: anyone with the link can see and change your Garage log.');
  Logger.log('Setup link emailed to ' + me + '.');
}

// If the setup link ever gets out, run this: old links stop working and a new one is emailed.
function newSetupLink() {
  PropertiesService.getScriptProperties().deleteProperty('SYNC_KEY');
  showSetupLink();
}
