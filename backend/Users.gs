/**
 * Foydalanuvchilar, rollar, initData tekshiruvi va taklif havolalari.
 * Rolni FAQAT server aniqlaydi (Foydalanuvchilar varag'idan) — frontend'dan kelgan rolga ishonilmaydi.
 */

/* ------------------------------------------------------------------ */
/* Telegram initData tekshiruvi (rasmiy algoritm)                      */
/* https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app */
/* ------------------------------------------------------------------ */

/** @return {{id:string, first_name, last_name, username}} yoki xato tashlaydi */
function verifyInitData_(initData) {
  if (!initData) throw authError_('initData yo\'q');
  var pairs = String(initData).split('&'), data = {}, hash = '';
  pairs.forEach(function (p) {
    var i = p.indexOf('=');
    if (i < 0) return;
    var k = decodeURIComponent(p.slice(0, i)), v = decodeURIComponent(p.slice(i + 1));
    if (k === 'hash') hash = v; else data[k] = v;
  });
  if (!hash) throw authError_('hash yo\'q');
  var dcs = Object.keys(data).sort().map(function (k) { return k + '=' + data[k]; }).join('\n');
  var secret = Utilities.computeHmacSha256Signature(
    Utilities.newBlob(requireProp_('BOT_TOKEN')).getBytes(), Utilities.newBlob('WebAppData').getBytes());
  var sig = Utilities.computeHmacSha256Signature(Utilities.newBlob(dcs).getBytes(), secret);
  var hex = sig.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
  if (!safeEqual_(hex, hash)) throw authError_("Imzo noto'g'ri");
  var age = Math.floor(Date.now() / 1000) - parseInt(data.auth_date || '0', 10);
  if (!(age >= -300 && age <= INIT_DATA_MAX_AGE_SEC)) throw authError_('Sessiya eskirgan, ilovani qayta oching');
  var u = JSON.parse(data.user || '{}');
  if (!u.id) throw authError_('Foydalanuvchi yo\'q');
  u.id = String(u.id);
  return u;
}
function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function authError_(msg) { var e = new Error(msg); e.code = 401; return e; }
function forbidden_(msg) { var e = new Error(msg || "Ruxsat yo'q"); e.code = 403; return e; }

/* ------------------------------------------------------------------ */
/* Foydalanuvchilar varag'i                                            */
/* ------------------------------------------------------------------ */

function readUsers_() {
  var sh = ss_().getSheetByName(SHEET_USERS);
  if (!sh || sh.getLastRow() < 2) return [];
  var v = sh.getRange(2, 1, sh.getLastRow() - 1, USERS_HEADER.length).getDisplayValues();
  return v.map(function (r, i) {
    return { row: i + 2, id: String(r[0]).replace(/^'/, '').trim(), name: r[1], username: r[2],
             role: String(r[3]).trim(), employee: String(r[4]).trim(), active: isTruthy_(r[5]), added: r[6] };
  }).filter(function (u) { return u.id; });
}
function isTruthy_(v) { return /^(ha|true|1|yes|faol)$/i.test(String(v).trim()); }

function findUser_(id) {
  id = String(id);
  return readUsers_().filter(function (u) { return u.id === id; })[0] || null;
}

/** Foydalanuvchini qo'shadi yoki yangilaydi. fields: {name, username, role, employee, active} */
function upsertUser_(id, fields) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    ensureAppSheets_();
    var sh = ss_().getSheetByName(SHEET_USERS);
    var u = findUser_(id);
    var row = u ? u.row : sh.getLastRow() + 1;
    var cur = u || { name: '', username: '', role: '', employee: '', active: false, added: nowStamp_() };
    var rec = [
      "'" + String(id),
      asText_(fields.name !== undefined ? fields.name : cur.name),
      asText_(fields.username !== undefined ? fields.username : cur.username),
      fields.role !== undefined ? fields.role : cur.role,
      fields.employee !== undefined ? (fields.employee || '—') : (cur.employee || '—'),
      (fields.active !== undefined ? fields.active : cur.active) ? 'ha' : "yo'q",
      cur.added || nowStamp_()
    ];
    sh.getRange(row, 1, 1, rec.length).setValues([rec]);
    return findUser_(id);
  } finally { lock.releaseLock(); }
}

function deleteUser_(id) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var u = findUser_(id);
    if (u) ss_().getSheetByName(SHEET_USERS).deleteRow(u.row);
  } finally { lock.releaseLock(); }
}

function displayName_(tgUser) {
  return [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || ('ID ' + tgUser.id);
}

/** Faol va tasdiqlangan foydalanuvchi; aks holda null */
function activeUser_(id) {
  var u = findUser_(id);
  if (!u || !u.active) return null;
  if ([ROLE.ZAVUCH, ROLE.VIEWER, ROLE.ADMIN].indexOf(u.role) < 0) return null;
  return u;
}
function isViewerLike_(u) { return u && (u.role === ROLE.VIEWER || u.role === ROLE.ADMIN); }
function admins_() { return readUsers_().filter(function (u) { return u.active && u.role === ROLE.ADMIN; }); }
function viewers_() { return readUsers_().filter(function (u) { return u.active && isViewerLike_(u); }); }

/* ------------------------------------------------------------------ */
/* Tahrirlash huquqi (serverda tekshiriladi)                           */
/* ------------------------------------------------------------------ */

/**
 * user empKey xodimning taskNo vazifasini dateKey kuni o'zgartira oladimi.
 * @return {ok:boolean, reason:string}
 *
 * Keyinchalik Direktorga birgalikdagi vazifalarni belgilash huquqini berish uchun:
 * Script Properties'da DIRECTOR_JOINT_EDIT=1 qo'ying va Direktorning "xodim" ustuniga
 * "Direktor", rolini "zavuch" qiling — u ikkala zavuchning birgalikdagi vazifalarini
 * zavuch qoidalari bo'yicha belgilay oladi.
 */
function canEdit_(user, empKey, dateKey, task) {
  if (!user) return { ok: false, reason: "Ruxsat yo'q" };
  var info = dayInfo_(dateKey);
  if (!info.school) return { ok: false, reason: info.reason };
  var today = todayKey_();
  if (dateKey > today) return { ok: false, reason: "Kelajakdagi kunni belgilab bo'lmaydi" };
  if (user.role === ROLE.ADMIN) return { ok: true, reason: '' };
  if (user.role !== ROLE.ZAVUCH) return { ok: false, reason: 'Faqat ko\'rish uchun' };
  var own = user.employee === empKey;
  var jointDelegate = prop_('DIRECTOR_JOINT_EDIT', '') === '1' && user.employee === 'Direktor' && task && task.joint;
  if (!own && !jointDelegate) return { ok: false, reason: "Bu sizning vazifangiz emas" };
  if (dateKey < mondayOf_(today)) return { ok: false, reason: "O'tgan hafta — faqat admin o'zgartira oladi" };
  return { ok: true, reason: '' };
}

/* ------------------------------------------------------------------ */
/* Taklif havolalari (Script Properties'da saqlanadi)                  */
/* ------------------------------------------------------------------ */

var VIEWER_INVITE_USES = 3;
var VIEWER_INVITE_DAYS = 14;

function inviteKinds_() {
  var kinds = getSettings_().employees.map(function (e) {
    return { kind: e.key, label: e.fullName, role: ROLE.ZAVUCH, employee: e.key, maxUses: 1 };
  });
  kinds.push({ kind: 'viewer', label: 'Kuzatuvchi', role: ROLE.VIEWER, employee: '', maxUses: VIEWER_INVITE_USES, days: VIEWER_INVITE_DAYS });
  return kinds;
}
function readInvites_() { return JSON.parse(prop_('INVITES', '{}')); }
function saveInvites_(inv) { props_().setProperty('INVITES', JSON.stringify(inv)); }

function inviteValid_(inv) {
  return inv && inv.active && inv.uses < inv.maxUses && (!inv.expiresAt || Date.now() < inv.expiresAt);
}

/** kind uchun yangi havola yaratadi, eski faollarini bekor qiladi */
function createInvite_(kind) {
  var k = inviteKinds_().filter(function (x) { return x.kind === kind; })[0];
  if (!k) throw new Error("Noma'lum havola turi: " + kind);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var inv = readInvites_();
    Object.keys(inv).forEach(function (c) { if (inv[c].kind === kind) inv[c].active = false; });
    var code = 'i' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    inv[code] = { kind: kind, role: k.role, employee: k.employee, maxUses: k.maxUses, uses: 0, active: true,
                  createdAt: Date.now(), expiresAt: k.days ? Date.now() + k.days * 864e5 : 0 };
    // eski, yaroqsiz yozuvlarni tozalash
    Object.keys(inv).forEach(function (c) { if (!inviteValid_(inv[c]) && Date.now() - inv[c].createdAt > 30 * 864e5) delete inv[c]; });
    saveInvites_(inv);
    return code;
  } finally { lock.releaseLock(); }
}

function revokeInvite_(kind) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var inv = readInvites_();
    Object.keys(inv).forEach(function (c) { if (inv[c].kind === kind) inv[c].active = false; });
    saveInvites_(inv);
  } finally { lock.releaseLock(); }
}

/** Taklifni ishlatadi (atomik). @return invite yoki null */
function consumeInvite_(code) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var inv = readInvites_(), it = inv[code];
    if (!inviteValid_(it)) return null;
    it.uses++;
    if (it.uses >= it.maxUses) it.active = false;
    saveInvites_(inv);
    return it;
  } finally { lock.releaseLock(); }
}

function inviteLink_(code) { return 'https://t.me/' + botUsername_() + '?start=' + code; }

/** Har bir tur uchun hozirgi faol havola (bo'lmasa null) */
function listInvites_() {
  var inv = readInvites_();
  return inviteKinds_().map(function (k) {
    var code = Object.keys(inv).filter(function (c) { return inv[c].kind === k.kind && inviteValid_(inv[c]); })[0];
    var it = code ? inv[code] : null;
    return { kind: k.kind, label: k.label, link: code ? inviteLink_(code) : null,
             uses: it ? it.uses : 0, maxUses: k.maxUses,
             expires: it && it.expiresAt ? Utilities.formatDate(new Date(it.expiresAt), TZ, 'dd.MM.yyyy') : '' };
  });
}
