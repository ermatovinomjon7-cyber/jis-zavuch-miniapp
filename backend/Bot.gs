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
  return { inline_keyboard: [[{ text: text || '📋 Ilovani ochish', web_app: { url: webAppUrl_() } }]] };
}
function send_(chatId, text, markup) {
  var p = { chat_id: chatId, text: text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (markup) p.reply_markup = markup;
  return tg_('sendMessage', p);
}
function esc_(s) { return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function roleLabel_(role, employee) {
  if (role === ROLE.ZAVUCH) {
    var e = getSettings_().employees.filter(function (x) { return x.key === employee; })[0];
    return e ? e.fullName + ' (zavuch)' : 'zavuch';
  }
  return { viewer: 'Kuzatuvchi', admin: 'Admin', kutilmoqda: 'Kutilmoqda', 'rad etilgan': 'Rad etilgan' }[role] || role;
}

function notifyAdmins_(text, markup) {
  admins_().forEach(function (a) { send_(a.id, text, markup); });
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

  if (/^\/start\b/.test(text)) return onStart_(from, text.split(/\s+/)[1] || '');
  if (/^\/id\b/.test(text)) return send_(id, 'Sizning Telegram ID: <code>' + id + '</code>');

  var u = activeUser_(id);
  if (/^\/havola\b/.test(text)) {
    if (!u || u.role !== ROLE.ADMIN) return send_(id, "Bu buyruq faqat admin uchun.");
    return sendInvites_(id, true);
  }
  if (/^\/foydalanuvchilar\b/.test(text)) {
    if (!u || u.role !== ROLE.ADMIN) return send_(id, "Bu buyruq faqat admin uchun.");
    var lines = readUsers_().map(function (x) {
      return (x.active ? '🟢' : '⚪️') + ' ' + esc_(x.name) + (x.username ? ' @' + esc_(x.username) : '') +
             ' — ' + esc_(roleLabel_(x.role, x.employee)) + ' (<code>' + x.id + '</code>)';
    });
    return send_(id, '<b>Foydalanuvchilar</b>\n' + (lines.join('\n') || "Hali yo'q") +
                 "\n\nRolni o'zgartirish yoki o'chirish — ilovadagi «Admin» bo'limida.", openAppMarkup_());
  }
  if (u) return send_(id, 'Ilovani ochish uchun quyidagi tugmani bosing.', openAppMarkup_());
  return send_(id, "Sizga hali ruxsat berilmagan. /start bosing.");
}

function onStart_(from, arg) {
  var id = String(from.id), name = displayName_(from), uname = from.username || '';
  var existing = findUser_(id);

  // 1) Admin boshlang'ich kodi (bir martalik)
  var setup = prop_('ADMIN_SETUP_CODE', '');
  if (arg && setup && arg === setup) {
    props_().deleteProperty('ADMIN_SETUP_CODE');
    upsertUser_(id, { name: name, username: uname, role: ROLE.ADMIN, employee: '', active: true });
    return send_(id, '✅ Siz <b>admin</b> sifatida ro\'yxatdan o\'tdingiz.\n\nTaklif havolalari: /havola\nFoydalanuvchilar: /foydalanuvchilar', openAppMarkup_());
  }

  // Allaqachon faol foydalanuvchi
  var active = activeUser_(id);
  if (active) {
    return send_(id, 'Assalomu alaykum, <b>' + esc_(active.name || name) + '</b>!\nRolingiz: ' + esc_(roleLabel_(active.role, active.employee)), openAppMarkup_());
  }

  // 2) Taklif havolasi
  if (arg && arg.charAt(0) === 'i') {
    var inv = consumeInvite_(arg);
    if (inv) {
      upsertUser_(id, { name: name, username: uname, role: inv.role, employee: inv.employee, active: true });
      var label = roleLabel_(inv.role, inv.employee);
      notifyAdmins_('➕ <b>' + esc_(name) + '</b>' + (uname ? ' (@' + esc_(uname) + ')' : '') + ' ' + esc_(label) + " sifatida qo'shildi.\nID: <code>" + id + '</code>');
      return send_(id, "✅ Xush kelibsiz! Siz <b>" + esc_(label) + "</b> sifatida ro'yxatdan o'tdingiz.", openAppMarkup_());
    }
    send_(id, "⚠️ Bu havola yaroqsiz yoki allaqachon ishlatilgan.");
  }

  // 3) Havolasiz — admin tasdiqlashi
  if (existing && existing.role === ROLE.REJECTED) {
    return send_(id, "Sizning so'rovingiz rad etilgan. Savol bo'lsa administratorga murojaat qiling.");
  }
  if (!existing || existing.role !== ROLE.PENDING) {
    upsertUser_(id, { name: name, username: uname, role: ROLE.PENDING, employee: '', active: false });
    notifyAdmins_('🆕 <b>Yangi so\'rov</b>\nIsm: ' + esc_(name) + '\nUsername: ' + (uname ? '@' + esc_(uname) : '—') + '\nID: <code>' + id + '</code>',
                  approvalKeyboard_(id));
  }
  return send_(id, "So'rovingiz administratorga yuborildi. Tasdiqlangach xabar olasiz.");
}

function approvalKeyboard_(id) {
  var row = getSettings_().employees.map(function (e) { return { text: e.key, callback_data: 'ap:' + id + ':' + e.key }; });
  row.push({ text: 'Kuzatuvchi', callback_data: 'ap:' + id + ':viewer' });
  return { inline_keyboard: [row, [{ text: '❌ Rad etish', callback_data: 'ap:' + id + ':reject' }]] };
}

function onCallback_(cq) {
  var adminId = String(cq.from.id), data = String(cq.data || '');
  var admin = activeUser_(adminId);
  if (!admin || admin.role !== ROLE.ADMIN) { tg_('answerCallbackQuery', { callback_query_id: cq.id, text: "Faqat admin uchun" }); return; }

  var m = data.match(/^ap:(\d+):(\w+)$/);
  if (m) {
    var uid = m[1], kind = m[2], target = findUser_(uid);
    if (!target) { tg_('answerCallbackQuery', { callback_query_id: cq.id, text: 'Foydalanuvchi topilmadi' }); return; }
    var result;
    if (kind === 'reject') {
      upsertUser_(uid, { role: ROLE.REJECTED, employee: '', active: false });
      send_(uid, "Afsuski, so'rovingiz rad etildi.");
      result = '❌ Rad etildi';
    } else {
      var role = kind === 'viewer' ? ROLE.VIEWER : ROLE.ZAVUCH, emp = kind === 'viewer' ? '' : kind;
      if (role === ROLE.ZAVUCH) getEmployee_(emp); // mavjudligini tekshirish
      upsertUser_(uid, { role: role, employee: emp, active: true });
      notifyApproved_(uid, role, emp);
      result = '✅ ' + roleLabel_(role, emp) + ' sifatida tasdiqlandi';
    }
    tg_('answerCallbackQuery', { callback_query_id: cq.id, text: result });
    if (cq.message) tg_('editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, parse_mode: 'HTML',
      text: (cq.message.text ? esc_(cq.message.text) : '') + '\n\n<b>' + esc_(result) + '</b> (' + esc_(admin.name) + ')' });
    return;
  }
  var n = data.match(/^inv:(new|off):(\w+)$/);
  if (n) {
    if (n[1] === 'new') createInvite_(n[2]); else revokeInvite_(n[2]);
    tg_('answerCallbackQuery', { callback_query_id: cq.id, text: n[1] === 'new' ? 'Yangi havola yaratildi' : 'Havola bekor qilindi' });
    sendInvites_(adminId, false);
  }
}

function notifyApproved_(uid, role, emp) {
  send_(uid, "✅ So'rovingiz tasdiqlandi! Rolingiz: <b>" + esc_(roleLabel_(role, emp)) + '</b>', openAppMarkup_());
}

/** Admin uchun taklif havolalari (yo'q bo'lsa yaratadi) */
function sendInvites_(chatId, autoCreate) {
  var list = listInvites_();
  if (autoCreate) { list.forEach(function (it) { if (!it.link) createInvite_(it.kind); }); list = listInvites_(); }
  var lines = list.map(function (it) {
    var lim = it.maxUses === 1 ? 'bir martalik' : ('ishlatildi ' + it.uses + '/' + it.maxUses + (it.expires ? ', ' + it.expires + ' gacha' : ''));
    return '<b>' + esc_(it.label) + '</b> (' + lim + '):\n' + (it.link ? esc_(it.link) : "— faol havola yo'q");
  });
  var kb = list.map(function (it) {
    return [{ text: '♻️ ' + it.kind + ' — yangilash', callback_data: 'inv:new:' + it.kind },
            { text: '🚫 bekor qilish', callback_data: 'inv:off:' + it.kind }];
  });
  send_(chatId, '🔗 <b>Taklif havolalari</b>\nHar bir havolani tegishli odamga yuboring.\n\n' + lines.join('\n\n'), { inline_keyboard: kb });
}
