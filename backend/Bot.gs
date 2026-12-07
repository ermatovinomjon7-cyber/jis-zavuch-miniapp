/**
 * Telegram bot: /start (taklif havolalari, admin kodi, so'rov), admin tasdiqlash tugmalari,
 * /havola, /foydalanuvchilar, /id buyruqlari.
 */

function tg_(method, payload) {
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + requireProp_('BOT_TOKEN') + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload || {}), muteHttpExceptions: true
  });
  var out = JSON.parse(res.getContentText() || '{}');
  if (!out.ok) console.warn('Telegram ' + method + ': ' + res.getContentText());
  return out;
}

function botUsername_() {
  var u = prop_('BOT_USERNAME', '');
  if (!u) {
    var me = tg_('getMe');
    u = me.ok ? me.result.username : 'bot';
    if (me.ok) props_().setProperty('BOT_USERNAME', u);
  }
  return u;
}

function webAppUrl_() { return requireProp_('WEBAPP_URL'); }
function openAppMarkup_(text) {
  return { inline_keyboard: [[{ text: text || T_('uz', 'openApp'), web_app: { url: webAppUrl_() } }]] };
}
function send_(chatId, text, markup) {
  var p = { chat_id: chatId, text: text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (markup) p.reply_markup = markup;
  return tg_('sendMessage', p);
}
function esc_(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function roleLabel_(role, employee, lang) {
  if (role === ROLE.ZAVUCH) {
    var e = getSettings_().employees.filter(function (x) { return x.key === employee; })[0];
    return e ? e.fullName + ' (' + T_(lang, 'role_zavuch') + ')' : T_(lang, 'role_zavuch');
  }
  var k = 'role_' + role;
  return TXT_.uz[k] !== undefined ? T_(lang, k) : role;
}

/** Har bir adminga o'z tilida: textFn(lang) → matn */
function notifyAdmins_(textFn, markupFn) {
  admins_().forEach(function (a) {
    var l = userLang_(a.id);
    send_(a.id, typeof textFn === 'function' ? textFn(l) : textFn, typeof markupFn === 'function' ? markupFn(l) : markupFn);
  });
}

/* ------------------------------------------------------------------ */

function handleUpdate_(upd) {
  // Takroriy yangilanishlarni e'tiborsiz qoldirish (Apps Script 302 javobi tufayli Telegram qayta yuborishi mumkin)
  var dk = 'upd_' + upd.update_id;
  if (cache_().get(dk)) return;
  cache_().put(dk, '1', 21600);

  if (upd.message) return onMessage_(upd.message);
  if (upd.callback_query) return onCallback_(upd.callback_query);
}

function onMessage_(msg) {
  if (!msg.from || msg.chat.type !== 'private') return;
  var text = String(msg.text || '').trim();
  var from = msg.from, id = String(from.id);
  var L = userLang_(id, from.language_code);

  if (/^\/start\b/.test(text)) return onStart_(from, text.split(/\s+/)[1] || '', L);
  if (/^\/id\b/.test(text)) return send_(id, T_(L, 'yourId', { id: id }));
  if (/^\/(til|lang|language|язык)\b/i.test(text)) return send_(id, T_(L, 'chooseLang'), langKeyboard_());

  var u = activeUser_(id);
  if (/^\/havola\b/.test(text)) {
    if (!u || u.role !== ROLE.ADMIN) return send_(id, T_(L, 'adminOnly'));
    return sendInvites_(id, true);
  }
  if (/^\/foydalanuvchilar\b/.test(text)) {
    if (!u || u.role !== ROLE.ADMIN) return send_(id, T_(L, 'adminOnly'));
    var lines = readUsers_().map(function (x) {
      return (x.active ? '🟢' : '⚪️') + ' ' + esc_(x.name) + (x.username ? ' @' + esc_(x.username) : '') +
             ' — ' + esc_(roleLabel_(x.role, x.employee, L)) + ' (<code>' + x.id + '</code>)';
    });
    return send_(id, T_(L, 'usersTitle') + '\n' + (lines.join('\n') || T_(L, 'noneYet')) +
                 '\n\n' + T_(L, 'usersHint'), openAppMarkup_(T_(L, 'openApp')));
  }
  if (u) return send_(id, T_(L, 'pressToOpen'), openAppMarkup_(T_(L, 'openApp')));
  return send_(id, T_(L, 'notAllowedStart'));
}

function onStart_(from, arg, L) {
  var id = String(from.id), name = displayName_(from), uname = from.username || '';
  var existing = findUser_(id);
  // Birinchi marta: Telegram tilini eslab qolamiz
  if (!storedLang_(id)) { try { setUserLang_(id, L); } catch (e) {} }
  var open = openAppMarkup_(T_(L, 'openApp'));

  // 1) Admin boshlang'ich kodi (bir martalik)
  var setup = prop_('ADMIN_SETUP_CODE', '');
  if (arg && setup && arg === setup) {
    props_().deleteProperty('ADMIN_SETUP_CODE');
    upsertUser_(id, { name: name, username: uname, role: ROLE.ADMIN, employee: '', active: true });
    return send_(id, T_(L, 'adminRegistered'), open);
  }

  // Allaqachon faol foydalanuvchi
  var active = activeUser_(id);
  if (active) {
    return send_(id, T_(L, 'hello', { name: esc_(active.name || name), role: esc_(roleLabel_(active.role, active.employee, L)) }), open);
  }

  // 2) Taklif havolasi
  if (arg && arg.charAt(0) === 'i') {
    var inv = consumeInvite_(arg);
    if (inv) {
      upsertUser_(id, { name: name, username: uname, role: inv.role, employee: inv.employee, active: true });
      notifyAdmins_(function (al) {
        return T_(al, 'joinedAdmin', { name: esc_(name), uname: uname ? ' (@' + esc_(uname) + ')' : '', role: esc_(roleLabel_(inv.role, inv.employee, al)), id: id });
      });
      return send_(id, T_(L, 'welcome', { role: esc_(roleLabel_(inv.role, inv.employee, L)) }), open);
    }
    send_(id, T_(L, 'badInvite'));
  }

  // 3) Havolasiz — admin tasdiqlashi
  if (existing && existing.role === ROLE.REJECTED) return send_(id, T_(L, 'wasRejected'));
  if (!existing || existing.role !== ROLE.PENDING) {
    upsertUser_(id, { name: name, username: uname, role: ROLE.PENDING, employee: '', active: false });
    notifyAdmins_(function (al) {
      return T_(al, 'newRequest', { name: esc_(name), uname: uname ? '@' + esc_(uname) : '—', id: id });
    }, function (al) { return approvalKeyboard_(id, al); });
  }
  return send_(id, T_(L, 'requestSent'));
}

function approvalKeyboard_(id, L) {
  var row = getSettings_().employees.map(function (e) { return { text: e.key, callback_data: 'ap:' + id + ':' + e.key }; });
  row.push({ text: T_(L, 'role_viewer'), callback_data: 'ap:' + id + ':viewer' });
  return { inline_keyboard: [row, [{ text: T_(L, 'btnReject'), callback_data: 'ap:' + id + ':reject' }]] };
}

function onCallback_(cq) {
  var fromId = String(cq.from.id), data = String(cq.data || '');

  // Til tanlash — hamma uchun
  var lm = data.match(/^lang:(uz|ru)$/);
  if (lm) {
    var nl = setUserLang_(fromId, lm[1]);
    tg_('answerCallbackQuery', { callback_query_id: cq.id, text: T_(nl, 'langSet').replace(/<[^>]+>/g, '') });
    var au = activeUser_(fromId);
    if (cq.message) tg_('editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: T_(nl, 'langSet'), parse_mode: 'HTML',
      reply_markup: au ? openAppMarkup_(T_(nl, 'openApp')) : undefined });
    return;
  }

  var admin = activeUser_(fromId), L = userLang_(fromId, cq.from.language_code);
  if (!admin || admin.role !== ROLE.ADMIN) { tg_('answerCallbackQuery', { callback_query_id: cq.id, text: T_(L, 'adminOnlyShort') }); return; }

  var m = data.match(/^ap:(\d+):(\w+)$/);
  if (m) {
    var uid = m[1], kind = m[2], target = findUser_(uid);
    if (!target) { tg_('answerCallbackQuery', { callback_query_id: cq.id, text: T_(L, 'userNotFound') }); return; }
    var UL = userLang_(uid), result;
    if (kind === 'reject') {
      upsertUser_(uid, { role: ROLE.REJECTED, employee: '', active: false });
      send_(uid, T_(UL, 'rejectedYou'));
      result = T_(L, 'rejectedRes');
    } else {
      var role = kind === 'viewer' ? ROLE.VIEWER : ROLE.ZAVUCH, emp = kind === 'viewer' ? '' : kind;
      if (role === ROLE.ZAVUCH) getEmployee_(emp); // mavjudligini tekshirish
      upsertUser_(uid, { role: role, employee: emp, active: true });
      notifyApproved_(uid, role, emp);
      result = T_(L, 'approvedRes', { role: roleLabel_(role, emp, L) });
    }
    tg_('answerCallbackQuery', { callback_query_id: cq.id, text: result });
    if (cq.message) tg_('editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, parse_mode: 'HTML',
      text: (cq.message.text ? esc_(cq.message.text) : '') + '\n\n<b>' + esc_(result) + '</b> (' + esc_(admin.name) + ')' });
    return;
  }
  var n = data.match(/^inv:(new|off):(\w+)$/);
  if (n) {
    if (n[1] === 'new') createInvite_(n[2]); else revokeInvite_(n[2]);
    tg_('answerCallbackQuery', { callback_query_id: cq.id, text: T_(L, n[1] === 'new' ? 'invCreated' : 'invRevoked') });
    sendInvites_(fromId, false);
  }
}

function notifyApproved_(uid, role, emp) {
  var L = userLang_(uid);
  send_(uid, T_(L, 'approvedYou', { role: esc_(roleLabel_(role, emp, L)) }), openAppMarkup_(T_(L, 'openApp')));
}

/** Admin uchun taklif havolalari (yo'q bo'lsa yaratadi) */
function sendInvites_(chatId, autoCreate) {
  var L = userLang_(chatId);
  var list = listInvites_();
  if (autoCreate) { list.forEach(function (it) { if (!it.link) createInvite_(it.kind); }); list = listInvites_(); }
  var lines = list.map(function (it) {
    var lim = it.maxUses === 1 ? T_(L, 'oneTime') : T_(L, 'usedOf', { u: it.uses, m: it.maxUses }) + (it.expires ? T_(L, 'until', { d: it.expires }) : '');
    var label = it.kind === 'viewer' ? T_(L, 'role_viewer') : it.label;
    return '<b>' + esc_(label) + '</b> (' + lim + '):\n' + (it.link ? esc_(it.link) : T_(L, 'noLink'));
  });
  var kb = list.map(function (it) {
    return [{ text: T_(L, 'btnRenew', { k: it.kind }), callback_data: 'inv:new:' + it.kind },
            { text: T_(L, 'btnRevoke'), callback_data: 'inv:off:' + it.kind }];
  });
  send_(chatId, T_(L, 'invTitle') + '\n\n' + lines.join('\n\n'), { inline_keyboard: kb });
}
