// AVTOMATIK YIG'ILGAN FAYL — o'zgartirishni backend/ papkasida qiling va ./build.sh ni ishga tushiring

// ===== Config.gs =====
/**
 * JIS zavuch Mini App — sozlamalar.
 *
 * Maxfiy va o'zgaruvchan qiymatlar KODDA EMAS, Script Properties'da saqlanadi
 * (Apps Script muharriri → Project Settings → Script Properties):
 *
 *   BOT_TOKEN         — BotFather bergan token (MAJBURIY, hech qayerga yozmang)
 *   SPREADSHEET_ID    — jadval ID (avval TEST nusxa, keyin haqiqiy jadval)
 *   WEBAPP_URL        — Mini App (frontend) manzili, masalan https://<login>.github.io/jis-zavuch-miniapp/
 *   WEBHOOK_SECRET    — tasodifiy satr; setup() avtomatik yaratadi
 *   ADMIN_SETUP_CODE  — birinchi admin uchun kod; setup() avtomatik yaratadi, ishlatilgach o'chadi
 *   REMIND_TIMES      — (ixtiyoriy) zavuch eslatmalari, standart "07:30,12:00,16:00"
 *   REPORT_TIME       — (ixtiyoriy) juma hisoboti vaqti, standart "10:00"
 *   REPORT_WEEKDAY    — (ixtiyoriy) hisobot kuni 1=Du … 5=Ju, standart 5
 */

var TZ = 'Asia/Tashkent';

var MARK = { DONE: '✓', PART: '◯', FAIL: '✗' }; // ✓ ◯ ✗
var VALID_MARKS = [MARK.DONE, MARK.PART, MARK.FAIL];
var NO_TASK_PREFIX = "Vazifa yo'q:";

// Haftalik varaqdagi kun ustunlari (1-asosli ustun raqamlari): belgi / izoh
var DAY_COLS = [
  { mark: 4, note: 5 },   // D/E Dushanba
  { mark: 6, note: 7 },   // F/G Seshanba
  { mark: 8, note: 9 },   // H/I Chorshanba
  { mark: 10, note: 11 }, // J/K Payshanba
  { mark: 12, note: 13 }  // L/M Juma
];
var DAY_NAMES = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma'];

var SHEET_USERS = 'Foydalanuvchilar';
var SHEET_LOG = 'Jurnal';
var SHEET_SETTINGS = 'Sozlamalar';
var SHEET_REPORT = 'Hisobot';

var USERS_HEADER = ['telegram_id', 'ism', 'username', 'rol', 'xodim', 'faol', "qo'shilgan sana"];
var LOG_HEADER = ['vaqt', 'telegram_id', 'ism', 'varaq', 'katak', 'eski qiymat', 'yangi qiymat'];

var ROLE = { ZAVUCH: 'zavuch', VIEWER: 'viewer', ADMIN: 'admin', PENDING: 'kutilmoqda', REJECTED: 'rad etilgan' };

var INIT_DATA_MAX_AGE_SEC = 24 * 3600; // initData 24 soatdan eski bo'lsa rad etiladi

function props_() { return PropertiesService.getScriptProperties(); }
function prop_(key, def) {
  var v = props_().getProperty(key);
  return (v === null || v === '') ? def : v;
}
function requireProp_(key) {
  var v = props_().getProperty(key);
  if (!v) throw new Error('Script Property yo\'q: ' + key);
  return v;
}
var SS_ID_OVERRIDE_ = null; // faqat muharrirdagi sinov funksiyalari uchun (masalan, TEST nusxada sinash)
function ssId_() { return SS_ID_OVERRIDE_ || requireProp_('SPREADSHEET_ID'); }
function ss_() { return SpreadsheetApp.openById(ssId_()); }

// ===== I18n.gs =====
/**
 * Ikki til: o'zbekcha (uz) va русский (ru).
 * Har bir foydalanuvchining tili Script Properties'dagi LANGS ({telegramId: 'uz'|'ru'}) da saqlanadi.
 * Til ilovadagi UZ/RU tugmasi yoki botdagi /til buyrug'i bilan o'zgaradi. Saqlanmagan bo'lsa —
 * Telegram tili (ru/uk/be/kk/ky → ru), aks holda o'zbekcha.
 * Jadvaldagi ma'lumotlar (vazifa nomlari, ismlar, izohlar) tarjima qilinmaydi.
 */

var LANGS_ = ['uz', 'ru'];

var TXT_ = {
  uz: {
    openApp: '📋 Ilovani ochish', openReport: "📊 Batafsil — Mini App'da", menuBtn: 'Vazifalar',
    yourId: 'Sizning Telegram ID: <code>{id}</code>',
    adminOnly: 'Bu buyruq faqat admin uchun.', adminOnlyShort: 'Faqat admin uchun',
    usersTitle: '<b>Foydalanuvchilar</b>', noneYet: "Hali yo'q",
    usersHint: "Rolni o'zgartirish yoki o'chirish — ilovadagi «Admin» bo'limida.",
    pressToOpen: 'Ilovani ochish uchun quyidagi tugmani bosing.',
    notAllowedStart: 'Sizga hali ruxsat berilmagan. /start bosing.',
    adminRegistered: "✅ Siz <b>admin</b> sifatida ro'yxatdan o'tdingiz.\n\nTaklif havolalari: /havola\nFoydalanuvchilar: /foydalanuvchilar\nTil: /til",
    hello: 'Assalomu alaykum, <b>{name}</b>!\nRolingiz: {role}',
    joinedAdmin: "➕ <b>{name}</b>{uname} {role} sifatida qo'shildi.\nID: <code>{id}</code>",
    welcome: "✅ Xush kelibsiz! Siz <b>{role}</b> sifatida ro'yxatdan o'tdingiz.",
    badInvite: '⚠️ Bu havola yaroqsiz yoki allaqachon ishlatilgan.',
    wasRejected: "Sizning so'rovingiz rad etilgan. Savol bo'lsa administratorga murojaat qiling.",
    newRequest: "🆕 <b>Yangi so'rov</b>\nIsm: {name}\nUsername: {uname}\nID: <code>{id}</code>",
    requestSent: "So'rovingiz administratorga yuborildi. Tasdiqlangach xabar olasiz.",
    btnReject: '❌ Rad etish', userNotFound: 'Foydalanuvchi topilmadi',
    rejectedYou: "Afsuski, so'rovingiz rad etildi.", rejectedRes: '❌ Rad etildi',
    approvedRes: '✅ {role} sifatida tasdiqlandi', approvedYou: "✅ So'rovingiz tasdiqlandi! Rolingiz: <b>{role}</b>",
    invCreated: 'Yangi havola yaratildi', invRevoked: 'Havola bekor qilindi',
    invTitle: '🔗 <b>Taklif havolalari</b>\nHar bir havolani tegishli odamga yuboring.',
    oneTime: 'bir martalik', usedOf: 'ishlatildi {u}/{m}', until: ', {d} gacha', noLink: "— faol havola yo'q",
    btnRenew: '♻️ {k} — yangilash', btnRevoke: '🚫 bekor qilish',
    role_zavuch: 'zavuch', role_viewer: 'Kuzatuvchi', role_admin: 'Admin', role_kutilmoqda: 'Kutilmoqda', 'role_rad etilgan': 'Rad etilgan',
    chooseLang: 'Tilni tanlang / Выберите язык:', langSet: "✅ Til: O'zbekcha",
    // eslatmalar
    morning: '🌸 <b>Xayrli tong, {name}!</b>\nBugungi vazifalaringiz: <b>{n} ta</b>.',
    gapsTitle: "⚠️ Oldingi kunlarda to'liq bo'lmaganlar:", nUnmarked: '{n} ta belgilanmagan', nNoNote: '{n} ta izohsiz',
    midday: '⏰ Bugun hali <b>{n} ta</b> vazifa belgilanmagan:', evening: '🌇 <b>Kun yakuni</b>',
    monthlyLeft: "📅 Oy tugashiga <b>{n} ta</b> ish kuni qoldi. Bu oy hali belgilanmagan oylik vazifalar:",
    unmarkedN: 'Belgilanmagan ({n}):', noNoteN: 'Izohsiz ({n}):', andMore: '… va yana {n} ta',
    // juma hisoboti
    repTitle: '📊 <b>Haftalik hisobot</b> — {d}', curWeek: 'Joriy hafta ({a}–{b})', prevWeek: "O'tgan hafta ({a}–{b})",
    personal: 'shaxsiy', joint: 'birgalikda', noData: "ma'lumot yo'q", unmarkedDays: 'belgilanmagan kunlar: {n}', cells: ' ({n} katak)',
    sinceQuarter: '📈 Chorak boshidan: <b>{p}</b>', lowest: '🔻 Eng past: ', failNotes: '✗ izohlari:',
    cameraLine: "📷 Kamera nazorati farqi: joriy hafta <b>{a}</b> kun, o'tgan hafta <b>{b}</b> kun.",
    days: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba']
  },
  ru: {
    openApp: '📋 Открыть приложение', openReport: '📊 Подробнее — в Mini App', menuBtn: 'Задачи',
    yourId: 'Ваш Telegram ID: <code>{id}</code>',
    adminOnly: 'Эта команда только для админа.', adminOnlyShort: 'Только для админа',
    usersTitle: '<b>Пользователи</b>', noneYet: 'Пока нет',
    usersHint: 'Изменить роль или удалить — в разделе «Админ» приложения.',
    pressToOpen: 'Нажмите кнопку ниже, чтобы открыть приложение.',
    notAllowedStart: 'У вас пока нет доступа. Нажмите /start.',
    adminRegistered: '✅ Вы зарегистрированы как <b>админ</b>.\n\nСсылки-приглашения: /havola\nПользователи: /foydalanuvchilar\nЯзык: /til',
    hello: 'Здравствуйте, <b>{name}</b>!\nВаша роль: {role}',
    joinedAdmin: '➕ <b>{name}</b>{uname} добавлен(а) как {role}.\nID: <code>{id}</code>',
    welcome: '✅ Добро пожаловать! Вы зарегистрированы как <b>{role}</b>.',
    badInvite: '⚠️ Ссылка недействительна или уже использована.',
    wasRejected: 'Ваш запрос отклонён. По вопросам обратитесь к администратору.',
    newRequest: '🆕 <b>Новый запрос</b>\nИмя: {name}\nUsername: {uname}\nID: <code>{id}</code>',
    requestSent: 'Ваш запрос отправлен администратору. После подтверждения вы получите сообщение.',
    btnReject: '❌ Отклонить', userNotFound: 'Пользователь не найден',
    rejectedYou: 'К сожалению, ваш запрос отклонён.', rejectedRes: '❌ Отклонено',
    approvedRes: '✅ Подтверждено: {role}', approvedYou: '✅ Ваш запрос подтверждён! Ваша роль: <b>{role}</b>',
    invCreated: 'Создана новая ссылка', invRevoked: 'Ссылка отменена',
    invTitle: '🔗 <b>Ссылки-приглашения</b>\nОтправьте каждую ссылку нужному человеку.',
    oneTime: 'одноразовая', usedOf: 'использовано {u}/{m}', until: ', до {d}', noLink: '— нет активной ссылки',
    btnRenew: '♻️ {k} — обновить', btnRevoke: '🚫 отменить',
    role_zavuch: 'завуч', role_viewer: 'Наблюдатель', role_admin: 'Админ', role_kutilmoqda: 'Ожидает', 'role_rad etilgan': 'Отклонён',
    chooseLang: 'Tilni tanlang / Выберите язык:', langSet: '✅ Язык: русский',
    morning: '🌸 <b>Доброе утро, {name}!</b>\nЗадач на сегодня: <b>{n}</b>.',
    gapsTitle: '⚠️ Незавершённое за прошлые дни:', nUnmarked: 'не отмечено: {n}', nNoNote: 'без комментария: {n}',
    midday: '⏰ Сегодня ещё не отмечено задач: <b>{n}</b>', evening: '🌇 <b>Итоги дня</b>',
    monthlyLeft: '📅 До конца месяца осталось рабочих дней: <b>{n}</b>. Ежемесячные задачи, ещё не отмеченные в этом месяце:',
    unmarkedN: 'Не отмечено ({n}):', noNoteN: 'Без комментария ({n}):', andMore: '… и ещё {n}',
    repTitle: '📊 <b>Еженедельный отчёт</b> — {d}', curWeek: 'Текущая неделя ({a}–{b})', prevWeek: 'Прошлая неделя ({a}–{b})',
    personal: 'личные', joint: 'совместные', noData: 'нет данных', unmarkedDays: 'дней без отметок: {n}', cells: ' ({n} ячеек)',
    sinceQuarter: '📈 С начала четверти: <b>{p}</b>', lowest: '🔻 Самые низкие: ', failNotes: 'Комментарии к ✗:',
    cameraLine: '📷 Расхождение по камерам: текущая неделя <b>{a}</b> дн., прошлая неделя <b>{b}</b> дн.',
    days: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
  }
};

/** "O'zbekcha nom (Русское название)" → tanlangan tildagi qism (faqat kirillcha oxirgi qavs) */
function locName_(s, lang) {
  s = String(s == null ? '' : s);
  var m = s.match(/^([\s\S]*?)\s*\(([^()]*[\u0400-\u04FF][^()]*)\)\s*$/);
  if (!m || !m[1].trim()) return s;
  return normLang_(lang) === 'ru' ? m[2].trim() : m[1].trim();
}

function normLang_(l) { return l === 'ru' ? 'ru' : 'uz'; }

/** Matn: T_('ru', 'hello', {name: 'X'}) */
function T_(lang, key, vars) {
  var d = TXT_[normLang_(lang)], s = d[key] !== undefined ? d[key] : TXT_.uz[key];
  if (s === undefined) return key;
  if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? vars[k] : m; });
  return s;
}

function readLangs_() { try { return JSON.parse(prop_('LANGS', '{}')); } catch (e) { return {}; } }

/** Saqlangan til; bo'lmasa Telegram language_code bo'yicha */
function userLang_(id, tgLangCode) {
  var l = readLangs_()[String(id)];
  if (l) return normLang_(l);
  return /^(ru|uk|be|kk|ky)/i.test(String(tgLangCode || '')) ? 'ru' : 'uz';
}
function storedLang_(id) { return readLangs_()[String(id)] || ''; }

function setUserLang_(id, lang) {
  lang = normLang_(lang);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var m = readLangs_();
    if (m[String(id)] === lang) return lang;
    m[String(id)] = lang;
    props_().setProperty('LANGS', JSON.stringify(m));
  } finally { lock.releaseLock(); }
  // Shu chat uchun menyu tugmasi matnini ham shu tilga o'tkazamiz
  try { tg_('setChatMenuButton', { chat_id: Number(id), menu_button: { type: 'web_app', text: T_(lang, 'menuBtn'), web_app: { url: webAppUrl_() } } }); } catch (e) {}
  return lang;
}

function langKeyboard_() {
  return { inline_keyboard: [[{ text: "🇺🇿 O'zbekcha", callback_data: 'lang:uz' }, { text: '🇷🇺 Русский', callback_data: 'lang:ru' }]] };
}

// ===== Dates.gs =====
/**
 * Sana yordamchilari. Barcha sanalar ichkarida 'yyyy-MM-dd' satr (key) ko'rinishida,
 * Toshkent vaqti bo'yicha. Arifmetika UTC tushda bajariladi (DST muammosi yo'q).
 */

function todayKey_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function nowHM_() { return Utilities.formatDate(new Date(), TZ, 'HH:mm'); }
function nowStamp_() { return Utilities.formatDate(new Date(), TZ, 'dd.MM.yyyy HH:mm:ss'); }

/** '12.11.2026' (yoki matn ichida) → '2026-11-12'; topilmasa null */
function parseDMY_(s) {
  var m = String(s || '').match(/(\d{2})\.(\d{2})\.(\d{4})/);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : null;
}
function isKey_(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
function keyToUTC_(key) {
  var p = key.split('-');
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12));
}
function utcToKey_(d) { return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd'); }
function addDays_(key, n) {
  var d = keyToUTC_(key); d.setUTCDate(d.getUTCDate() + n); return utcToKey_(d);
}
/** 1 = Dushanba … 7 = Yakshanba */
function isoWeekday_(key) { var w = keyToUTC_(key).getUTCDay(); return w === 0 ? 7 : w; }
function mondayOf_(key) { return addDays_(key, 1 - isoWeekday_(key)); }
function fmtDMY_(key) { var p = key.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
function fmtDM_(key) { var p = key.split('-'); return p[2] + '.' + p[1]; }

// ===== Sheets.gs =====
/**
 * Jadval bilan ishlash: Sozlamalar, haftalik varaqlar xaritasi, o'qish va yozish.
 *
 * MUHIM QOIDALAR:
 *  - Qator raqamlari kodda yozilmagan: har bir varaqning xaritasi
 *    ("N-hafta:" sarlavhalari → B ustunidagi vazifa № → kun ustuni) o'qib quriladi.
 *  - Yozish faqat belgi (D/F/H/J/L) va izoh (E/G/I/K/M) kataklariga, faqat vazifa qatorlariga.
 *  - N–R ustunlari va "Kunlik bajarilish" qatori — formulalar, ularga hech qachon yozilmaydi.
 */

var CACHE_TTL_MAP = 6 * 3600;
var CACHE_TTL_SETTINGS = 600;

function cache_() { return CacheService.getScriptCache(); }
function cacheGetJSON_(k) { var v = cache_().get(k); return v ? JSON.parse(v) : null; }
function cachePutJSON_(k, obj, ttl) {
  try { cache_().put(k, JSON.stringify(obj), ttl); } catch (e) { /* 100KB dan katta bo'lsa keshlanmaydi */ }
}
function cacheKeySuffix_() { return (SS_ID_OVERRIDE_ || prop_('SPREADSHEET_ID', '')).slice(-10); }

/* ------------------------------------------------------------------ */
/* Sozlamalar                                                          */
/* ------------------------------------------------------------------ */

/**
 * @return {{quarters: Array, employees: Array}}
 *  quarters:  [{name:'2-chorak', n:2, start:'2026-11-12', end:'2026-12-25'}]
 *  employees: [{key:'Lola', fullName:'Lola Kadirova', personalCount:20,
 *               tasks:[{no:1, name:'…', joint:false, partner:'', monthly:false}]}]
 */
function getSettings_(force) {
  var ck = 'settings_' + cacheKeySuffix_();
  if (!force) { var c = cacheGetJSON_(ck); if (c) return c; }
  var sh = ss_().getSheetByName(SHEET_SETTINGS);
  if (!sh) throw new Error("'" + SHEET_SETTINGS + "' varag'i topilmadi");
  var v = sh.getRange(1, 1, sh.getLastRow(), 5).getDisplayValues();
  var quarters = [], employees = [];
  for (var r = 0; r < v.length; r++) {
    var a = String(v[r][0]).trim();
    if (a === 'Chorak' && String(v[r][1]).trim() === 'Boshlanish') {
      for (var q = r + 1; q < v.length; q++) {
        var m = String(v[q][0]).trim().match(/^(\d+)-chorak$/);
        if (!m) break;
        quarters.push({ name: m[0], n: +m[1], start: parseDMY_(v[q][1]), end: parseDMY_(v[q][2]) });
      }
    }
    if (a === 'Xodim' && v[r][1]) {
      var fullName = String(v[r][1]).trim();
      var emp = { key: fullName.split(/\s+/)[0], fullName: fullName,
                  personalCount: parseInt(v[r][3], 10) || 0, tasks: [] };
      var h = r + 1;
      while (h < v.length && String(v[h][0]).trim() !== '№') h++;
      for (var t = h + 1; t < v.length; t++) {
        var no = parseInt(v[t][0], 10);
        if (!no || String(v[t][0]).trim() !== String(no)) break;
        emp.tasks.push({ no: no, name: String(v[t][1]).trim(),
                         joint: /^birgalik/i.test(String(v[t][2]).trim()),
                         partner: String(v[t][3] || '').trim(),
                         monthly: /oylik/i.test(String(v[t][4] || '')) }); // E ustuni: "Oylik" — oyda bir marta
      }
      employees.push(emp);
    }
  }
  if (!quarters.length || !employees.length) throw new Error("Sozlamalar varag'ini o'qib bo'lmadi");
  var res = { quarters: quarters, employees: employees };
  cachePutJSON_(ck, res, CACHE_TTL_SETTINGS);
  return res;
}

function getEmployee_(key) {
  var e = getSettings_().employees.filter(function (x) { return x.key === key; })[0];
  if (!e) throw new Error('Xodim topilmadi: ' + key);
  return e;
}

/* ------------------------------------------------------------------ */
/* Kun ma'lumoti                                                       */
/* ------------------------------------------------------------------ */

/** Sana dars kunimi, qaysi chorak varag'iga tegishli. Varaq tanlash HAFTA bo'yicha emas, chorak SANALARI bo'yicha. */
function dayInfo_(key) {
  var wd = isoWeekday_(key);
  var info = { date: key, weekday: wd, school: false, quarter: null, reason: '' };
  if (wd > 5) { info.reason = 'Dam olish kuni'; return info; }
  var q = getSettings_().quarters.filter(function (x) { return x.start && x.end && key >= x.start && key <= x.end; })[0];
  if (!q) { info.reason = "Chorakdan tashqari kun (ta'til)"; return info; }
  info.quarter = q.name;
  info.school = true;
  return info;
}

function sheetNameFor_(empKey, quarterName) { return empKey + ' ' + quarterName; }

/* ------------------------------------------------------------------ */
/* Haftalik varaq xaritasi                                             */
/* ------------------------------------------------------------------ */

/**
 * Varaq xaritasi: [{week, headerRow, days:[key×5], tasks:{no: row}, joint:{no:true},
 *                   firstRow, lastRow, summaryRow}]
 */
function getSheetMap_(sheetName, force) {
  var ck = 'map_' + cacheKeySuffix_() + '_' + sheetName;
  if (!force) { var c = cacheGetJSON_(ck); if (c) return c; }
  var sh = ss_().getSheetByName(sheetName);
  if (!sh) return null;
  var v = sh.getRange(1, 1, sh.getLastRow(), 12).getDisplayValues();
  var blocks = [], cur = null, inJoint = false;
  for (var r = 0; r < v.length; r++) {
    var b = String(v[r][1]).trim(), c = String(v[r][2]).trim();
    var hm = b.match(/^(\d+)-hafta:/);
    if (hm) {
      cur = { week: +hm[1], headerRow: r + 1, days: [], tasks: {}, joint: {}, firstRow: 0, lastRow: 0, summaryRow: 0 };
      var dr = v[r + 1] || [];
      for (var d = 0; d < 5; d++) cur.days.push(parseDMY_(dr[DAY_COLS[d].mark - 1]));
      blocks.push(cur); inJoint = false;
      continue;
    }
    if (!cur || cur.summaryRow) continue;
    if (c === 'Birgalikdagi vazifalar') { inJoint = true; continue; }
    if (c === 'Kunlik bajarilish') { cur.summaryRow = r + 1; continue; }
    var no = parseInt(b, 10);
    if (no && b === String(no) && r + 1 > cur.headerRow + 2) {
      cur.tasks[no] = r + 1;
      if (inJoint) cur.joint[no] = true;
      if (!cur.firstRow) cur.firstRow = r + 1;
      cur.lastRow = r + 1;
    }
  }
  cachePutJSON_(ck, blocks, CACHE_TTL_MAP);
  return blocks;
}

/** Sana uchun blok va kun indeksini topadi */
function findBlock_(map, dateKey) {
  for (var i = 0; i < (map || []).length; i++) {
    var idx = map[i].days.indexOf(dateKey);
    if (idx >= 0) return { block: map[i], dayIdx: idx };
  }
  return null;
}

/**
 * Katak manzilini topadi va jadvalda tekshiradi (B ustunida aynan shu № turibdimi).
 * Struktura o'zgargan bo'lsa xarita qayta quriladi.
 */
function locateCell_(empKey, dateKey, taskNo) {
  var info = dayInfo_(dateKey);
  if (!info.school) throw new Error(info.reason || 'Dars kuni emas');
  var sheetName = sheetNameFor_(empKey, info.quarter);
  for (var attempt = 0; attempt < 2; attempt++) {
    var map = getSheetMap_(sheetName, attempt > 0);
    if (!map) throw new Error("Varaq topilmadi: " + sheetName);
    var f = findBlock_(map, dateKey);
    if (!f) { if (attempt) throw new Error('Sana varaqda topilmadi: ' + fmtDMY_(dateKey)); continue; }
    var row = f.block.tasks[taskNo];
    if (!row) { if (attempt) throw new Error('Vazifa topilmadi: №' + taskNo); continue; }
    var sh = ss_().getSheetByName(sheetName);
    var check = sh.getRange(row, 2).getDisplayValue();
    if (String(check).trim() !== String(taskNo)) continue; // xarita eskirgan → qayta qurish
    return { sheet: sh, sheetName: sheetName, row: row,
             markCol: DAY_COLS[f.dayIdx].mark, noteCol: DAY_COLS[f.dayIdx].note, block: f.block };
  }
  throw new Error("Jadval strukturasi kutilganidek emas (" + sheetName + ")");
}

/* ------------------------------------------------------------------ */
/* Katak holati                                                        */
/* ------------------------------------------------------------------ */

function stripNoTask_(note) {
  note = String(note || '');
  return note.indexOf(NO_TASK_PREFIX) === 0 ? note.slice(NO_TASK_PREFIX.length).trim() : note;
}

/** {mark, note(asl), text(prefiksiz), noTask, state: 'empty'|'incomplete'|'done'} */
function cellState_(mark, note) {
  mark = String(mark || '').trim(); note = String(note || '');
  var noTask = !mark && note.indexOf(NO_TASK_PREFIX) === 0;
  var text = noTask ? stripNoTask_(note) : note.trim();
  var known = VALID_MARKS.indexOf(mark) >= 0;
  var state = (!known && !noTask) ? 'empty' : (text ? 'done' : 'incomplete');
  return { mark: known ? mark : '', raw: mark && !known ? mark : undefined,
           note: note, text: text, noTask: noTask, state: state };
}

/* ------------------------------------------------------------------ */
/* Haftani o'qish                                                      */
/* ------------------------------------------------------------------ */

/**
 * Xodimning anchorKey sanasi tushgan haftasi (Du–Ju). Chorak chegarasidagi haftada
 * har bir kun o'z chorak varag'idan o'qiladi.
 */
function readWeek_(empKey, anchorKey) {
  var emp = getEmployee_(empKey);
  var monday = mondayOf_(anchorKey);
  var days = [], groups = {};
  for (var d = 0; d < 5; d++) {
    var key = addDays_(monday, d);
    var info = dayInfo_(key);
    var day = { date: key, name: DAY_NAMES[d], school: info.school, reason: info.reason, quarter: info.quarter };
    if (info.school) {
      var sheetName = sheetNameFor_(empKey, info.quarter);
      var map = getSheetMap_(sheetName);
      var f = map && findBlock_(map, key);
      if (!f) { day.school = false; day.reason = "Jadvalda bu kun yo'q"; }
      else {
        var gk = sheetName + '#' + f.block.headerRow;
        groups[gk] = groups[gk] || { sheetName: sheetName, block: f.block, dayIdx: [] };
        groups[gk].dayIdx.push(d);
        day.week = f.block.week;
      }
    }
    days.push(day);
  }
  // Har bir (varaq, blok) uchun bitta o'qish
  var cells = {}; // cells[taskNo][d] = state
  Object.keys(groups).forEach(function (gk) {
    var g = groups[gk], b = g.block;
    var sh = ss_().getSheetByName(g.sheetName);
    var vals = sh.getRange(b.firstRow, 1, b.lastRow - b.firstRow + 1, 13).getDisplayValues();
    Object.keys(b.tasks).forEach(function (no) {
      var row = vals[b.tasks[no] - b.firstRow];
      if (String(row[1]).trim() !== String(no)) { // eskirgan xarita
        getSheetMap_(g.sheetName, true);
        throw new Error("Jadval strukturasi o'zgardi, qayta urinib ko'ring");
      }
      g.dayIdx.forEach(function (d) {
        cells[no] = cells[no] || {};
        cells[no][d] = cellState_(row[DAY_COLS[d].mark - 1], row[DAY_COLS[d].note - 1]);
      });
    });
  });
  var tasks = emp.tasks.map(function (t) {
    return { no: t.no, name: t.name, joint: t.joint, partner: t.partner, monthly: !!t.monthly,
             cells: days.map(function (day, d) { return day.school ? ((cells[t.no] || {})[d] || cellState_('', '')) : null; }) };
  });
  return { employee: emp.key, fullName: emp.fullName, monday: monday, days: days, tasks: tasks };
}

/* ------------------------------------------------------------------ */
/* Yozish                                                              */
/* ------------------------------------------------------------------ */

/**
 * Bitta vazifa-kun katagiga yozadi. op: {type:'mark', value:'✓'|'◯'|'✗'|''|'none'} yoki {type:'note', text}
 * Lock ostida bajariladi, har bir o'zgarish Jurnalga yoziladi.
 * @return yangi holat (cellState_)
 */
function writeCell_(user, empKey, dateKey, taskNo, op) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var loc = locateCell_(empKey, dateKey, taskNo);
    var rng = loc.sheet.getRange(loc.row, loc.markCol, 1, 2);
    var formulas = rng.getFormulas()[0];
    if (formulas[0] || formulas[1]) throw new Error('Bu katakda formula bor — yozish taqiqlangan');
    var cur = rng.getValues()[0];
    var oldMark = String(cur[0] || ''), oldNote = String(cur[1] || '');
    var st = cellState_(oldMark, oldNote);
    var newMark = oldMark, newNote = oldNote;

    if (op.type === 'mark') {
      if (op.value === 'none') { newMark = ''; newNote = (NO_TASK_PREFIX + ' ' + st.text).trim(); }
      else if (op.value === '' || VALID_MARKS.indexOf(op.value) >= 0) { newMark = op.value; newNote = st.text; }
      else throw new Error("Noto'g'ri belgi");
    } else if (op.type === 'note') {
      var text = String(op.text || '').replace(/\s+$/, '').slice(0, 1000);
      newNote = st.noTask ? (NO_TASK_PREFIX + ' ' + text).trim() : text;
    } else throw new Error("Noma'lum amal");

    var changes = [];
    if (newMark !== oldMark) {
      loc.sheet.getRange(loc.row, loc.markCol).setValue(newMark);
      changes.push([loc.markCol, oldMark, newMark]);
    }
    if (newNote !== oldNote) {
      loc.sheet.getRange(loc.row, loc.noteCol).setValue(asText_(newNote));
      changes.push([loc.noteCol, oldNote, newNote]);
    }
    if (changes.length) {
      SpreadsheetApp.flush();
      changes.forEach(function (c) {
        logChange_(user, loc.sheetName, colLetter_(c[0]) + loc.row, c[1], c[2]);
      });
    }
    return cellState_(newMark, newNote);
  } finally {
    lock.releaseLock();
  }
}

function colLetter_(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = (n - m - 1) / 26; } return s; }

/* ------------------------------------------------------------------ */
/* Foydalanuvchilar va Jurnal varaqlari                                */
/* ------------------------------------------------------------------ */

/** Faqat shu ikki varaq yaratiladi, boshqa varaqlarga tegilmaydi */
function ensureAppSheets_() {
  var ss = ss_();
  [[SHEET_USERS, USERS_HEADER], [SHEET_LOG, LOG_HEADER]].forEach(function (p) {
    var sh = ss.getSheetByName(p[0]);
    if (!sh) {
      sh = ss.insertSheet(p[0], ss.getNumSheets());
      sh.getRange(1, 1, 1, p[1].length).setValues([p[1]]).setFontWeight('bold');
      sh.setFrozenRows(1);
      sh.getRange('A:A').setNumberFormat('@'); // telegram_id matn sifatida
    }
  });
}

function logChange_(user, sheetName, a1, oldV, newV) {
  var sh = ss_().getSheetByName(SHEET_LOG);
  if (!sh) { ensureAppSheets_(); sh = ss_().getSheetByName(SHEET_LOG); }
  sh.appendRow([nowStamp_(), asText_(user.id), asText_(user.name || ''), sheetName, a1, asText_(oldV), asText_(newV)]);
}

/** Matn formula yoki son sifatida talqin qilinmasligi uchun (=, +, -, @ bilan boshlansa yoki faqat raqam bo'lsa) */
function asText_(v) {
  var s = String(v === undefined || v === null ? '' : v);
  return (/^[=+\-@]/.test(s) || /^\d+$/.test(s)) ? "'" + s : s;
}

// ===== Monthly.gs =====
/**
 * Oylik vazifalar — oyda bir marta "Bajarildi" (✓) yoki "Bajarilmadi" (✗) deb belgilanadi.
 *
 * Qaysi vazifa oylik: Sozlamalar varag'ining E ustunida (vazifa qatorida) "Oylik" deb yozilgan.
 * Jadvalda:
 *  - natija belgilangan KUNNING katagiga yoziladi (belgi + izoh);
 *  - oyning boshqa dars kunlarida shu vazifa katagida "Vazifa yo'q:" turadi (foizga ta'sir qilmaydi).
 *    Bo'sh kataklarni setupMonthly() bir marta to'ldiradi, tick() esa har kuni bugungi katakni tekshiradi.
 * Oy ichida qayta o'zgartirilsa — o'sha belgilangan kunning katagi o'zgaradi (yangi kunga ko'chmaydi).
 */

var MONTHLY_MARKS = [MARK.DONE, MARK.FAIL];

function monthOf_(key) { return String(key).slice(0, 7); }
function monthEnd_(key) {
  var p = monthOf_(key).split('-');
  return utcToKey_(new Date(Date.UTC(+p[0], +p[1], 0, 12)));
}

/** Oy ichidagi dars kunlari soni: fromKey..oy oxiri (ikkalasi ham kiradi) */
function schoolDaysLeftInMonth_(fromKey) {
  var end = monthEnd_(fromKey), n = 0;
  for (var d = fromKey; d <= end; d = addDays_(d, 1)) if (dayInfo_(d).school) n++;
  return n;
}

/**
 * Xodimning oylik vazifalari va shu oydagi holati.
 * @return [{no, name, joint, partner, monthly:true, date: 'yyyy-MM-dd'|null, mark, text}]
 *  date — oy ichida belgi (✓/◯/✗) qo'yilgan eng oxirgi kun; belgilanmagan bo'lsa null.
 */
function readMonthly_(empKey, anyKey) {
  var tasks = getEmployee_(empKey).tasks.filter(function (t) { return t.monthly; });
  if (!tasks.length) return [];
  var m = monthOf_(anyKey), found = {};
  getSettings_().quarters.forEach(function (q) {
    if (!q.start || !q.end || monthOf_(q.end) < m || monthOf_(q.start) > m) return;
    var name = sheetNameFor_(empKey, q.name), map = getSheetMap_(name);
    if (!map) return;
    var sh = null;
    map.forEach(function (b) {
      var idx = [];
      b.days.forEach(function (d, i) { if (d && monthOf_(d) === m && d >= q.start && d <= q.end) idx.push(i); });
      if (!idx.length || !b.firstRow) return;
      sh = sh || ss_().getSheetByName(name);
      var vals = sh.getRange(b.firstRow, 1, b.lastRow - b.firstRow + 1, 13).getDisplayValues();
      tasks.forEach(function (t) {
        var r = b.tasks[t.no]; if (!r) return;
        var row = vals[r - b.firstRow];
        if (String(row[1]).trim() !== String(t.no)) return;
        idx.forEach(function (i) {
          var st = cellState_(row[DAY_COLS[i].mark - 1], row[DAY_COLS[i].note - 1]);
          if (st.mark && (!found[t.no] || b.days[i] > found[t.no].date)) found[t.no] = { date: b.days[i], st: st };
        });
      });
    });
  });
  return tasks.map(function (t) {
    var f = found[t.no];
    return { no: t.no, name: t.name, joint: t.joint, partner: t.partner, monthly: true,
             date: f ? f.date : null, mark: f ? f.st.mark : '', text: f ? f.st.text : '' };
  });
}

/** Oylik vazifani tahrirlash huquqi: zavuch — faqat o'zinikini, joriy oy ichida; admin — istalgan kun */
function canEditMonthly_(user, empKey, dateKey, task) {
  if (!user) return { ok: false, reason: "Ruxsat yo'q" };
  var info = dayInfo_(dateKey);
  if (!info.school) return { ok: false, reason: info.reason };
  var today = todayKey_();
  if (dateKey > today) return { ok: false, reason: "Kelajakdagi kunni belgilab bo'lmaydi" };
  if (user.role === ROLE.ADMIN) return { ok: true, reason: '' };
  if (user.role !== ROLE.ZAVUCH) return { ok: false, reason: "Faqat ko'rish uchun" };
  var own = user.employee === empKey;
  var jointDelegate = prop_('DIRECTOR_JOINT_EDIT', '') === '1' && user.employee === 'Direktor' && task && task.joint;
  if (!own && !jointDelegate) return { ok: false, reason: 'Bu sizning vazifangiz emas' };
  if (monthOf_(dateKey) !== monthOf_(today)) return { ok: false, reason: "O'tgan oy — faqat admin o'zgartira oladi" };
  return { ok: true, reason: '' };
}

/**
 * Oylik vazifani belgilash yoki izoh yozish.
 * dateKey — ilovada tanlangan kun. Shu oyda allaqachon belgilangan bo'lsa, o'sha kun katagi o'zgaradi.
 * op: {type:'mark', value:'✓'|'✗'|''} ('' — belgini olib tashlash, katak yana "Vazifa yo'q" bo'ladi)
 *     {type:'note', text}
 */
function writeMonthly_(user, empKey, dateKey, taskNo, op) {
  var task = getEmployee_(empKey).tasks.filter(function (t) { return t.no === taskNo; })[0];
  if (!task) throw new Error('Vazifa topilmadi');
  if (!task.monthly) throw new Error('Bu oylik vazifa emas');
  var cur = readMonthly_(empKey, dateKey).filter(function (m) { return m.no === taskNo; })[0];
  var target = cur.date || dateKey;
  var ce = canEditMonthly_(user, empKey, target, task);
  if (!ce.ok) throw forbidden_(ce.reason);
  if (op.type === 'mark') {
    if (op.value && MONTHLY_MARKS.indexOf(op.value) < 0) throw new Error("Noto'g'ri belgi");
    writeCell_(user, empKey, target, taskNo, { type: 'mark', value: op.value || 'none' });
  } else {
    if (!cur.date) throw new Error('Avval belgilang');
    writeCell_(user, empKey, target, taskNo, { type: 'note', text: op.text });
  }
  invalidateReportCache_();
  var res = readMonthly_(empKey, dateKey).filter(function (m) { return m.no === taskNo; })[0];
  res.editable = true;
  return res;
}

/**
 * Oylik vazifalarning bo'sh kataklariga "Vazifa yo'q:" yozadi (fromKey..toKey dars kunlari).
 * Faqat belgisi ham, izohi ham bo'sh kataklar to'ldiriladi — mavjud ma'lumotga tegilmaydi.
 * @return to'ldirilgan kataklar soni
 */
function fillMonthlyNoTask_(fromKey, toKey) {
  var n = 0, settings = getSettings_(true);
  settings.employees.forEach(function (emp) {
    var mt = emp.tasks.filter(function (t) { return t.monthly; });
    if (!mt.length) return;
    settings.quarters.forEach(function (q) {
      if (!q.start || !q.end || q.end < fromKey || (toKey && q.start > toKey)) return;
      var name = sheetNameFor_(emp.key, q.name), map = getSheetMap_(name, true);
      if (!map) return;
      var sh = ss_().getSheetByName(name), a1 = [];
      map.forEach(function (b) {
        var idx = [];
        b.days.forEach(function (d, i) {
          if (d && d >= fromKey && (!toKey || d <= toKey) && d >= q.start && d <= q.end && isoWeekday_(d) <= 5) idx.push(i);
        });
        if (!idx.length || !b.firstRow) return;
        var vals = sh.getRange(b.firstRow, 1, b.lastRow - b.firstRow + 1, 13).getValues();
        mt.forEach(function (t) {
          var r = b.tasks[t.no]; if (!r) return;
          var row = vals[r - b.firstRow];
          if (String(row[1]).trim() !== String(t.no)) return;
          idx.forEach(function (i) {
            var mk = String(row[DAY_COLS[i].mark - 1] || '').trim(), nt = String(row[DAY_COLS[i].note - 1] || '').trim();
            if (!mk && !nt) a1.push(colLetter_(DAY_COLS[i].note) + r);
          });
        });
      });
      if (a1.length) { sh.getRangeList(a1).setValue(NO_TASK_PREFIX); n += a1.length; }
    });
  });
  if (n) { SpreadsheetApp.flush(); invalidateReportCache_(); }
  return n;
}

/** Apps Script muharriridan BIR MARTA ishga tushiriladi: bugundan chorak oxirlarigacha bo'sh kataklarni to'ldiradi */
function setupMonthly() {
  var n = fillMonthlyNoTask_(todayKey_(), null);
  console.log("Oylik vazifalar: " + n + " ta katakka \"Vazifa yo'q\" yozildi");
  return n;
}

/** Ertalabki eslatma uchun: oy oxiriga ≤3 dars kuni qolganda belgilanmagan oylik vazifalar */
function monthlyReminder_(empKey, today, L) {
  var unmarked = readMonthly_(empKey, today).filter(function (m) { return !m.date; });
  if (!unmarked.length) return '';
  var left = schoolDaysLeftInMonth_(today);
  if (left < 1 || left > 3) return '';
  return T_(L, 'monthlyLeft', { n: left }) + '\n' + listTasks_(unmarked, 8, L);
}

/**
 * Muharrirdan ishga tushiriladigan sinov: TEST nusxada (TEST_SPREADSHEET_ID yoki quyidagi standart ID)
 * oylik vazifalarni to'ldiradi, bugungi kunda №8 ni belgilab, o'qib ko'radi. Haqiqiy jadvalga tegmaydi.
 */
function testMonthlyOnCopy() {
  SS_ID_OVERRIDE_ = prop_('TEST_SPREADSHEET_ID', '1Suws5tW_u3KWTqQSxP67-QD0QR5fO3gLKukKBb7JaXc');
  try {
    var today = todayKey_(), out = [];
    var emp = getSettings_(true).employees.filter(function (e) { return e.tasks.some(function (t) { return t.monthly; }); })[0];
    out.push('Oylik: ' + emp.key + ' ' + JSON.stringify(emp.tasks.filter(function (t) { return t.monthly; }).map(function (t) { return t.no; })));
    out.push('To\'ldirildi: ' + fillMonthlyNoTask_(today, null));
    out.push('Qayta to\'ldirish: ' + fillMonthlyNoTask_(today, null));
    var admin = { id: 'test', name: 'TEST', role: ROLE.ADMIN };
    var no = emp.tasks.filter(function (t) { return t.monthly; })[0].no;
    out.push('Belgi: ' + JSON.stringify(writeMonthly_(admin, emp.key, today, no, { type: 'mark', value: MARK.DONE })));
    out.push('Izoh: ' + JSON.stringify(writeMonthly_(admin, emp.key, today, no, { type: 'note', text: 'Sinov izohi' })));
    out.push('Oy holati: ' + JSON.stringify(readMonthly_(emp.key, today).map(function (m) { return [m.no, m.date, m.mark]; })));
    out.push('Bugun (oyliksiz) jami: ' + dayStatus_(emp.key, today).total);
    console.log(out.join('\n'));
    return out.join('\n');
  } finally { SS_ID_OVERRIDE_ = null; }
}

// ===== Users.gs =====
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

// ===== Report.gs =====
/**
 * Hisobot varag'ini o'qish. Raqamlar FORMULALAR hisoblagan qiymatlardan olinadi,
 * qayta hisoblanmaydi. Bo'limlar sarlavha matni bo'yicha topiladi (qator raqami bo'yicha emas).
 */

function readHisobot_() {
  var ck = 'hisobot_' + cacheKeySuffix_();
  var c = cacheGetJSON_(ck); if (c) return c;
  var sh = ss_().getSheetByName(SHEET_REPORT);
  if (!sh) throw new Error("'Hisobot' varag'i topilmadi");
  var rng = sh.getDataRange();
  var val = rng.getValues(), disp = rng.getDisplayValues();
  var settings = getSettings_();
  var names = settings.employees.map(function (e) { return e.fullName; });
  var A = function (r) { return String(disp[r][0]).trim(); };
  var num = function (r, c) { var x = val[r][c]; return (x === '' || x === null || isNaN(x)) ? null : Number(x); };
  var findRow = function (label, from) {
    for (var r = from || 0; r < disp.length; r++) if (A(r) === label) return r;
    return -1;
  };
  var out = { current: {}, quarters: [], tasks: {}, weeks: [] };

  // --- Joriy hafta
  var kr = findRow("Ko'rsatkich");
  if (kr >= 0) {
    var cols = {}; for (var c = 1; c < disp[kr].length; c++) if (disp[kr][c]) cols[String(disp[kr][c]).trim()] = c;
    var cur = { today: disp[findRow('Bugun')] ? disp[findRow('Bugun')][1] : '', people: {} };
    for (var r = kr + 1; r < Math.min(kr + 10, disp.length); r++) {
      var lab = A(r);
      if (lab === 'Chorak') cur.quarter = disp[r][1];
      if (lab === 'Hafta') cur.week = disp[r][1];
      if (lab === 'Farq (kun)') cur.farq = num(r, 1);
      names.forEach(function (n) {
        var cc = cols[n]; if (cc === undefined) return;
        cur.people[n] = cur.people[n] || {};
        if (lab === 'Shaxsiy vazifalar %') cur.people[n].personal = num(r, cc);
        if (lab === 'Birgalikdagi vazifalar %') cur.people[n].joint = num(r, cc);
      });
    }
    out.current = cur;
  }

  // --- Choraklar bo'yicha
  var qr = findRow("Choraklar bo'yicha");
  if (qr >= 0) {
    var nameRow = disp[qr + 1], subRow = disp[qr + 2];
    var starts = {}; names.forEach(function (n) { var i = nameRow.indexOf(n); if (i >= 0) starts[n] = i; });
    var farqCol = nameRow.indexOf('Farq (kun)');
    for (var r2 = qr + 3; r2 < disp.length && A(r2); r2++) {
      var row = { quarter: A(r2), people: {}, farq: farqCol >= 0 ? num(r2, farqCol) : null };
      names.forEach(function (n) {
        var s = starts[n]; if (s === undefined) return;
        var p = {};
        for (var k = s; k < s + 6; k++) {
          var h = String(subRow[k]).trim();
          var key = { '✓': 'done', '◯': 'part', '✗': 'fail', 'Shaxsiy %': 'personal', 'Birgalikda %': 'joint', 'Umumiy %': 'total' }[h];
          if (key) p[key] = num(r2, k);
        }
        row.people[n] = p;
      });
      out.quarters.push(row);
    }
  }

  // --- Vazifalar bo'yicha: <ism>
  names.forEach(function (n) {
    var tr = findRow("Vazifalar bo'yicha: " + n);
    if (tr < 0) return;
    var hdr = disp[tr + 1].map(function (x) { return String(x).trim(); });
    var list = [];
    for (var r3 = tr + 2; r3 < disp.length && A(r3); r3++) {
      var t = { no: parseInt(disp[r3][0], 10), name: disp[r3][1], type: disp[r3][2], q: {} };
      hdr.forEach(function (h, i) {
        var m = h.match(/^(\d+-chorak) %$/); if (m) t.q[m[1]] = num(r3, i);
        if (h === 'Yil %') t.year = num(r3, i);
        if (h === '✓') t.done = num(r3, i);
        if (h === '◯') t.part = num(r3, i);
        if (h === '✗') t.fail = num(r3, i);
      });
      list.push(t);
    }
    out.tasks[n] = list;
  });

  // --- Haftalar bo'yicha
  var wr = findRow("Haftalar bo'yicha");
  if (wr >= 0) {
    var wh = disp[wr + 1].map(function (x) { return String(x).trim(); });
    var ix = function (label) { return wh.indexOf(label); };
    for (var r4 = wr + 2; r4 < disp.length && A(r4); r4++) {
      var w = { quarter: A(r4), week: parseInt(disp[r4][ix('Hafta')], 10), range: disp[r4][ix("Sana oralig'i")],
                monday: parseDMY_(disp[r4][ix('Dushanba')]), people: {}, farq: num(r4, ix('Farq (kun)')) };
      settings.employees.forEach(function (e) {
        w.people[e.fullName] = { personal: num(r4, ix(e.key + ': shaxsiy %')), joint: num(r4, ix(e.key + ': birgalikda %')) };
      });
      out.weeks.push(w);
    }
  }
  cachePutJSON_(ck, out, 60);
  return out;
}

/* ------------------------------------------------------------------ */
/* Kamera nazorati farqi: Lola va Guli belgilari mos kelmagan kunlar   */
/* ------------------------------------------------------------------ */

/** Ikki xodimning bir-biriga hamkor bo'lgan birgalikdagi vazifasi (kamera nazorati) */
function sharedTaskPair_() {
  var emps = getSettings_().employees;
  if (emps.length < 2) return null;
  var a = emps[0], b = emps[1];
  var ta = a.tasks.filter(function (t) { return t.joint && t.partner.indexOf(b.fullName) >= 0; })[0];
  var tb = b.tasks.filter(function (t) { return t.joint && t.partner.indexOf(a.fullName) >= 0; })[0];
  return ta && tb ? { a: a, b: b, ta: ta, tb: tb } : null;
}

/** Bugungacha bo'lgan, belgilar farq qilgan kunlar ro'yxati (chorak ichidagi dars kunlari) */
function cameraDiff_() {
  var ck = 'camdiff_' + cacheKeySuffix_();
  var c = cacheGetJSON_(ck); if (c) return c;
  var pair = sharedTaskPair_();
  if (!pair) return { task: null, items: [] };
  var today = todayKey_(), items = [];
  getSettings_().quarters.forEach(function (q) {
    var ma = getSheetMap_(sheetNameFor_(pair.a.key, q.name)), mb = getSheetMap_(sheetNameFor_(pair.b.key, q.name));
    if (!ma || !mb) return;
    var sa = ss_().getSheetByName(sheetNameFor_(pair.a.key, q.name)).getDataRange().getDisplayValues();
    var sb = ss_().getSheetByName(sheetNameFor_(pair.b.key, q.name)).getDataRange().getDisplayValues();
    ma.forEach(function (blk) {
      var f = mb.filter(function (x) { return x.week === blk.week; })[0];
      if (!f) return;
      var ra = sa[blk.tasks[pair.ta.no] - 1], rb = sb[f.tasks[pair.tb.no] - 1];
      if (!ra || !rb) return;
      blk.days.forEach(function (d, i) {
        if (!d || d > today || d < q.start || d > q.end) return;
        var x = String(ra[DAY_COLS[i].mark - 1]).trim(), y = String(rb[DAY_COLS[i].mark - 1]).trim();
        if (x !== y) items.push({ date: d, a: x, b: y });
      });
    });
  });
  items.sort(function (p, q2) { return p.date < q2.date ? 1 : -1; });
  var res = { task: pair.ta.name, a: pair.a.fullName, b: pair.b.fullName, items: items };
  cachePutJSON_(ck, res, 60);
  return res;
}

function invalidateReportCache_() {
  cache_().removeAll(['hisobot_' + cacheKeySuffix_(), 'camdiff_' + cacheKeySuffix_()]);
}

// ===== Api.gs =====
/**
 * Web App kirish nuqtalari.
 *  - POST ?hook=<WEBHOOK_SECRET>  → Telegram webhook (bot yangilanishlari)
 *  - POST (JSON matn)             → Mini App API: {action, initData, ...}
 * Frontend so'rovlarni Content-Type: text/plain bilan yuboradi (CORS preflight bo'lmasligi uchun).
 */

function doGet() {
  return json_({ ok: true, app: 'JIS zavuch Mini App', time: nowStamp_() });
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  if (p.hook !== undefined) {
    if (p.hook !== prop_('WEBHOOK_SECRET', '#')) return ContentService.createTextOutput('forbidden');
    try { handleUpdate_(JSON.parse(e.postData.contents)); } catch (err) { console.error('webhook', err && err.stack || err); }
    return ContentService.createTextOutput('ok');
  }
  var body;
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json_({ ok: false, error: "Noto'g'ri so'rov" }); }
  try {
    return json_({ ok: true, data: api_(body) });
  } catch (err) {
    if (!err.code) console.error('api', body.action, err && err.stack || err);
    return json_({ ok: false, code: err.code || 500, error: String(err.message || err) });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function api_(body) {
  var tg = verifyInitData_(body.initData);
  var action = body.action;

  if (action === 'me') return me_(tg);
  if (action === 'setLang') {
    if (LANGS_.indexOf(body.lang) < 0) throw new Error("Noto'g'ri so'rov");
    return { lang: setUserLang_(tg.id, body.lang) };
  }

  var user = activeUser_(tg.id);
  if (!user) throw forbidden_('Sizga hali ruxsat berilmagan');
  var isAdmin = user.role === ROLE.ADMIN;

  switch (action) {
    case 'week': {
      // Zavuch faqat o'zinikini ko'radi (frontend nima yuborishidan qat'i nazar)
      var empKey = (user.role === ROLE.ZAVUCH && user.employee !== 'Direktor') ? user.employee : body.employee;
      getEmployee_(empKey);
      var date = isKey_(body.date) ? body.date : todayKey_();
      var wk = readWeek_(empKey, date);
      // Har bir katak uchun tahrirlash huquqi (UI uchun; serverda yana tekshiriladi)
      wk.tasks.forEach(function (t) {
        t.cells.forEach(function (c, i) {
          if (!c) return;
          var ce = canEdit_(user, empKey, wk.days[i].date, t);
          c.editable = ce.ok; if (!ce.ok) c.lock = ce.reason;
        });
        if (user.role === ROLE.ZAVUCH && user.employee === 'Direktor' && !t.joint) t.hidden = true;
      });
      if (user.role === ROLE.ZAVUCH && user.employee === 'Direktor') wk.tasks = wk.tasks.filter(function (t) { return !t.hidden; });
      // Oylik vazifalar: oyda bir marta belgilanadi (kundalik ro'yxatda ko'rsatilmaydi)
      var visible = {}; wk.tasks.forEach(function (t) { visible[t.no] = true; });
      wk.monthly = readMonthly_(empKey, date).filter(function (m) { return visible[m.no]; });
      wk.monthly.forEach(function (m) {
        var ce = canEditMonthly_(user, empKey, m.date || date, m);
        m.editable = ce.ok; if (!ce.ok) m.lock = ce.reason;
      });
      wk.today = todayKey_();
      return wk;
    }

    case 'mark':
    case 'note': {
      var emp = user.role === ROLE.ADMIN || user.employee === 'Direktor' ? body.employee : user.employee;
      if (!emp) throw new Error('Xodim ko\'rsatilmagan');
      if (!isKey_(body.date)) throw new Error("Sana noto'g'ri");
      var taskNo = parseInt(body.taskNo, 10);
      var task = getEmployee_(emp).tasks.filter(function (t) { return t.no === taskNo; })[0];
      if (!task) throw new Error('Vazifa topilmadi');
      var ce2 = canEdit_(user, emp, body.date, task);
      if (!ce2.ok) throw forbidden_(ce2.reason);
      var op = action === 'mark' ? { type: 'mark', value: String(body.value === undefined ? '' : body.value) }
                                 : { type: 'note', text: String(body.text || '') };
      var st = writeCell_(user, emp, body.date, taskNo, op);
      invalidateReportCache_();
      return st;
    }

    case 'mMark':
    case 'mNote': {
      var memp = user.role === ROLE.ADMIN || user.employee === 'Direktor' ? body.employee : user.employee;
      if (!memp) throw new Error('Xodim ko\'rsatilmagan');
      if (!isKey_(body.date)) throw new Error("Sana noto'g'ri");
      return writeMonthly_(user, memp, body.date, parseInt(body.taskNo, 10),
        action === 'mMark' ? { type: 'mark', value: String(body.value || '') } : { type: 'note', text: String(body.text || '') });
    }

    case 'report': {
      if (!isViewerLike_(user)) throw forbidden_();
      return { hisobot: readHisobot_(), camera: cameraDiff_(), today: todayKey_() };
    }

    case 'pending': { // bugun belgilanmaganlar soni (kuzatuvchi uchun)
      if (!isViewerLike_(user)) throw forbidden_();
      return getSettings_().employees.map(function (e) {
        var s = dayStatus_(e.key, todayKey_());
        return { employee: e.key, fullName: e.fullName, school: s.school, total: s.total, empty: s.empty.length, incomplete: s.incomplete.length };
      });
    }

    // ---------------- Admin ----------------
    case 'adminUsers': {
      if (!isAdmin) throw forbidden_();
      return { users: readUsers_(), invites: listInvites_(), employees: getSettings_().employees.map(function (e) { return { key: e.key, fullName: e.fullName }; }) };
    }
    case 'adminSetUser': {
      if (!isAdmin) throw forbidden_();
      var target = findUser_(body.id);
      if (!target) throw new Error('Foydalanuvchi topilmadi');
      var role = body.role, empl = body.employee || '';
      if ([ROLE.ZAVUCH, ROLE.VIEWER, ROLE.ADMIN, ROLE.REJECTED].indexOf(role) < 0) throw new Error("Noto'g'ri rol");
      if (role === ROLE.ZAVUCH && !empl) throw new Error('Zavuch uchun xodim tanlang');
      if (String(body.id) === String(user.id) && role !== ROLE.ADMIN) throw new Error("O'zingizni admin rolidan chiqara olmaysiz");
      var wasPending = target.role === ROLE.PENDING;
      upsertUser_(body.id, { role: role, employee: role === ROLE.ZAVUCH ? empl : '', active: role !== ROLE.REJECTED && body.active !== false });
      if (wasPending) notifyApproved_(body.id, role, empl);
      return { users: readUsers_() };
    }
    case 'adminDeleteUser': {
      if (!isAdmin) throw forbidden_();
      if (String(body.id) === String(user.id)) throw new Error("O'zingizni o'chira olmaysiz");
      deleteUser_(body.id);
      return { users: readUsers_() };
    }
    case 'adminCreateInvite': {
      if (!isAdmin) throw forbidden_();
      createInvite_(body.kind);
      return { invites: listInvites_() };
    }
    case 'adminRevokeInvite': {
      if (!isAdmin) throw forbidden_();
      revokeInvite_(body.kind);
      return { invites: listInvites_() };
    }
  }
  throw new Error("Noma'lum amal: " + action);
}

/** Ilova ochilganda: kim ekanligi va nima ko'rishi mumkinligi */
function me_(tg) {
  var u = findUser_(tg.id);
  var base = { id: tg.id, name: displayName_(tg), today: todayKey_(), lang: storedLang_(tg.id) };
  if (!u || !u.active || [ROLE.ZAVUCH, ROLE.VIEWER, ROLE.ADMIN].indexOf(u.role) < 0) {
    base.status = u && u.role === ROLE.PENDING ? 'pending' : 'denied';
    return base;
  }
  base.status = 'ok';
  base.role = u.role;
  base.name = u.name || base.name;
  base.employee = u.employee && u.employee !== '—' ? u.employee : '';
  base.isAdmin = u.role === ROLE.ADMIN;
  base.canViewReport = isViewerLike_(u);
  base.employees = getSettings_().employees.map(function (e) { return { key: e.key, fullName: e.fullName }; });
  if (base.employee) {
    var emp = base.employees.filter(function (e) { return e.key === base.employee; })[0];
    if (emp) base.fullName = emp.fullName;
  }
  return base;
}

/** Bir kun bo'yicha xodim holati (eslatmalar va kuzatuvchi uchun) */
function dayStatus_(empKey, dateKey) {
  var wk = readWeek_(empKey, dateKey);
  var d = (isoWeekday_(dateKey)) - 1;
  var res = { school: d < 5 && !!wk.days[d] && wk.days[d].school, total: 0, empty: [], incomplete: [] };
  if (!res.school) return res;
  wk.tasks.forEach(function (t) {
    var c = t.cells[d]; if (!c || t.monthly) return;
    res.total++;
    if (c.state === 'empty') res.empty.push(t);
    else if (c.state === 'incomplete') res.incomplete.push(t);
  });
  return res;
}

// ===== Bot.gs =====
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

// ===== Reminders.gs =====
/**
 * Eslatmalar va juma hisoboti. setup() har 5 daqiqada ishlaydigan bitta trigger o'rnatadi (tick),
 * tick vaqti kelgan xabarlarni bir martadan yuboradi. Vaqtlarni Script Properties orqali o'zgartirish mumkin:
 *   REMIND_TIMES  = "07:30,12:00,16:00"
 *   REPORT_TIME   = "10:00",  REPORT_WEEKDAY = "5" (juma)
 * Hammasi Toshkent vaqti bo'yicha va faqat dars kunlarida (Du–Ju, chorak ichida).
 */

var SEND_WINDOW_MIN = 60; // vaqt o'tib ketgan bo'lsa ham shu daqiqa ichida yuboriladi

function tick() {
  var today = todayKey_(), now = nowHM_();
  var info = dayInfo_(today);
  if (!info.school) return;
  if (markOnce_('fill_' + today)) {
    try { fillMonthlyNoTask_(today, today); } catch (e) { console.error('fillMonthly', e && e.stack || e); }
  }
  var times = prop_('REMIND_TIMES', '07:30,12:00,16:00').split(',').map(function (s) { return s.trim(); });
  times.forEach(function (t, i) {
    if (due_(now, t) && markOnce_('rem_' + today + '_' + t)) {
      var kind = i === 0 ? 'morning' : (i === times.length - 1 ? 'evening' : 'midday');
      sendZavuchReminders_(kind, today);
    }
  });
  var rt = prop_('REPORT_TIME', '10:00'), rw = parseInt(prop_('REPORT_WEEKDAY', '5'), 10);
  if (isoWeekday_(today) === rw && due_(now, rt) && markOnce_('rep_' + today)) sendWeeklyReport_(today);
}

function due_(now, t) {
  var toMin = function (s) { var p = s.split(':'); return (+p[0]) * 60 + (+p[1]); };
  var d = toMin(now) - toMin(t);
  return d >= 0 && d < SEND_WINDOW_MIN;
}
/** Kalit bo'yicha faqat bir marta true qaytaradi */
function markOnce_(key) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sent = JSON.parse(prop_('SENT_FLAGS', '{}'));
    if (sent[key]) return false;
    sent[key] = 1;
    var keep = {}; Object.keys(sent).slice(-60).forEach(function (k) { keep[k] = 1; }); // ro'yxat cheksiz o'smasin
    props_().setProperty('SENT_FLAGS', JSON.stringify(keep));
    return true;
  } finally { lock.releaseLock(); }
}

function shortName_(t, L) { var n = locName_(t.name, L); return n.length > 48 ? n.slice(0, 46) + '…' : n; }
function listTasks_(tasks, max, L) {
  var out = tasks.slice(0, max).map(function (t) { return '• №' + t.no + ' ' + esc_(shortName_(t, L)); });
  if (tasks.length > max) out.push(T_(L, 'andMore', { n: tasks.length - max }));
  return out.join('\n');
}

/** Joriy haftaning bugundan oldingi dars kunlaridagi to'liq bo'lmagan vazifalar */
function earlierGaps_(empKey, today) {
  var wk = readWeek_(empKey, today), out = [];
  wk.days.forEach(function (d, i) {
    if (!d.school || d.date >= today) return;
    var empty = 0, inc = 0;
    wk.tasks.forEach(function (t) { var c = t.cells[i]; if (!c || t.monthly) return; if (c.state === 'empty') empty++; else if (c.state === 'incomplete') inc++; });
    if (empty || inc) out.push({ date: d.date, name: d.name, empty: empty, incomplete: inc });
  });
  return out;
}

function sendZavuchReminders_(kind, today) {
  readUsers_().filter(function (u) { return u.active && u.role === ROLE.ZAVUCH && u.employee && u.employee !== 'Direktor'; })
    .forEach(function (u) {
      try {
        var s = dayStatus_(u.employee, today);
        if (!s.school) return;
        var L = userLang_(u.id), text = '';
        if (kind === 'morning') {
          text = T_(L, 'morning', { name: esc_(u.name), n: s.total });
          var gaps = earlierGaps_(u.employee, today);
          if (gaps.length) {
            text += '\n\n' + T_(L, 'gapsTitle') + '\n' + gaps.map(function (g) {
              return '• ' + T_(L, 'days')[isoWeekday_(g.date) - 1] + ' (' + fmtDM_(g.date) + '): ' + (g.empty ? T_(L, 'nUnmarked', { n: g.empty }) : '') +
                     (g.empty && g.incomplete ? ', ' : '') + (g.incomplete ? T_(L, 'nNoNote', { n: g.incomplete }) : '');
            }).join('\n');
          }
          var mrem = monthlyReminder_(u.employee, today, L);
          if (mrem) text += '\n\n' + mrem;
        } else if (kind === 'midday') {
          if (!s.empty.length) return; // hammasi belgilangan — xabar yubormaymiz
          text = T_(L, 'midday', { n: s.empty.length }) + '\n' + listTasks_(s.empty, 8, L);
        } else {
          if (!s.empty.length && !s.incomplete.length) return;
          text = T_(L, 'evening');
          if (s.empty.length) text += '\n\n' + T_(L, 'unmarkedN', { n: s.empty.length }) + '\n' + listTasks_(s.empty, 8, L);
          if (s.incomplete.length) text += '\n\n' + T_(L, 'noNoteN', { n: s.incomplete.length }) + '\n' + listTasks_(s.incomplete, 8, L);
        }
        send_(u.id, text, openAppMarkup_(T_(L, 'openApp')));
      } catch (e) { console.error('reminder ' + u.id, e && e.stack || e); }
    });
}

/* ------------------------------------------------------------------ */
/* Juma hisoboti                                                       */
/* ------------------------------------------------------------------ */

function pct_(x) { return x === null || x === undefined || x === '' ? '—' : Math.round(x * 100) + '%'; }

/** Hafta bloklarining "Kunlik bajarilish" qatoridagi N/O/P (✓/◯/✗) formula natijalari */
function weekCounts_(empKey, monday) {
  var sum = { done: 0, part: 0, fail: 0 };
  getSettings_().quarters.forEach(function (q) {
    var name = sheetNameFor_(empKey, q.name), map = getSheetMap_(name);
    if (!map) return;
    map.forEach(function (b) {
      if (b.days[0] !== monday || !b.summaryRow) return;
      var v = ss_().getSheetByName(name).getRange(b.summaryRow, 14, 1, 3).getValues()[0];
      sum.done += Number(v[0]) || 0; sum.part += Number(v[1]) || 0; sum.fail += Number(v[2]) || 0;
    });
  });
  return sum;
}

function weekSection_(hs, emp, monday, uptoKey, title, L) {
  var rows = hs.weeks.filter(function (w) { return w.monday === monday; });
  var p = rows.map(function (w) {
    var x = w.people[emp.fullName] || {};
    return (rows.length > 1 ? qLabel_(w.quarter, L) + ': ' : '') + T_(L, 'personal') + ' ' + pct_(x.personal) + ', ' + T_(L, 'joint') + ' ' + pct_(x.joint);
  }).join('; ') || T_(L, 'noData');
  var c = weekCounts_(emp.key, monday);
  var wk = readWeek_(emp.key, monday), unmarkedDays = 0, unmarkedCells = 0, fails = [];
  wk.days.forEach(function (d, i) {
    if (!d.school || d.date > uptoKey) return;
    var e = 0;
    wk.tasks.forEach(function (t) {
      var cell = t.cells[i]; if (!cell) return;
      if (cell.state === 'empty' && !t.monthly) e++;
      if (cell.mark === MARK.FAIL && cell.text) fails.push('№' + t.no + ' (' + fmtDM_(d.date) + '): ' + cell.text);
    });
    if (e) { unmarkedDays++; unmarkedCells += e; }
  });
  return { line: '<i>' + title + '</i>: ' + p + '\n   ✓' + c.done + ' ◯' + c.part + ' ✗' + c.fail +
                  ' · ' + T_(L, 'unmarkedDays', { n: unmarkedDays }) + (unmarkedCells ? T_(L, 'cells', { n: unmarkedCells }) : ''),
           fails: fails };
}

function qLabel_(s, L) { return L === 'ru' ? String(s || '').replace(/(\d+)\s*-\s*chorak/gi, '$1-я четверть') : s; }

function buildWeeklyReport_(today, L) {
  var hs = readHisobot_(), settings = getSettings_();
  var monday = mondayOf_(today), prevMonday = addDays_(monday, -7);
  var curQ = dayInfo_(today).quarter;
  var farqOf = function (m) { return hs.weeks.filter(function (w) { return w.monday === m; }).reduce(function (s, w) { return s + (w.farq || 0); }, 0); };
  var yesterday = addDays_(today, -1);
  var parts = [T_(L, 'repTitle', { d: fmtDMY_(today) })];
  settings.employees.forEach(function (emp) {
    var cur = weekSection_(hs, emp, monday, yesterday, T_(L, 'curWeek', { a: fmtDM_(monday), b: fmtDM_(yesterday) }), L);
    var prev = weekSection_(hs, emp, prevMonday, addDays_(prevMonday, 4), T_(L, 'prevWeek', { a: fmtDM_(prevMonday), b: fmtDM_(addDays_(prevMonday, 4)) }), L);
    var lines = ['\n👤 <b>' + esc_(emp.fullName) + '</b>', cur.line, prev.line];
    var qrow = hs.quarters.filter(function (q) { return q.quarter === curQ; })[0];
    if (qrow && qrow.people[emp.fullName]) lines.push(T_(L, 'sinceQuarter', { p: pct_(qrow.people[emp.fullName].total) }));
    var low = (hs.tasks[emp.fullName] || []).filter(function (t) { return t.q[curQ] !== null && t.q[curQ] !== undefined; })
      .sort(function (a, b) { return a.q[curQ] - b.q[curQ]; }).slice(0, 3);
    if (low.length) lines.push(T_(L, 'lowest') + low.map(function (t) { return '№' + t.no + ' ' + esc_(shortName_(t, L)) + ' — ' + pct_(t.q[curQ]); }).join('; '));
    var fails = cur.fails.concat(prev.fails).slice(0, 5);
    if (fails.length) lines.push(T_(L, 'failNotes') + '\n' + fails.map(function (f) { return '   • ' + esc_(f.length > 90 ? f.slice(0, 88) + '…' : f); }).join('\n'));
    parts.push(lines.join('\n'));
  });
  parts.push('\n' + T_(L, 'cameraLine', { a: farqOf(monday), b: farqOf(prevMonday) }));
  return parts.join('\n');
}

function sendWeeklyReport_(today) {
  var texts = {};
  viewers_().forEach(function (v) {
    try {
      var L = userLang_(v.id);
      if (!texts[L]) texts[L] = buildWeeklyReport_(today || todayKey_(), L);
      send_(v.id, texts[L], openAppMarkup_(T_(L, 'openReport')));
    } catch (e) { console.error('report ' + v.id, e); }
  });
}

// ===== Setup.gs =====
/**
 * Bir martalik sozlash. Apps Script muharririda funksiyani tanlab ▶ Run bosing.
 *
 *  1) setup()            — Foydalanuvchilar/Jurnal varaqlari, webhook, menyu tugmasi, buyruqlar, trigger.
 *                          Natijada Log'da ADMIN havolasi chiqadi — uni Telegram'da oching.
 *  2) status()           — hozirgi sozlamalar va webhook holatini ko'rsatadi.
 *  3) testStructure()    — jadval xaritasini tekshiradi (hech narsa yozmaydi).
 *
 * Kerakli Script Properties: BOT_TOKEN, SPREADSHEET_ID, WEBAPP_URL, API_URL (Web App /exec manzili).
 */

function setup() {
  ['BOT_TOKEN', 'SPREADSHEET_ID', 'WEBAPP_URL', 'API_URL'].forEach(requireProp_);
  var p = props_();
  if (!p.getProperty('WEBHOOK_SECRET')) p.setProperty('WEBHOOK_SECRET', Utilities.getUuid().replace(/-/g, ''));
  var hasAdmin = false;
  try { hasAdmin = admins_().length > 0; } catch (e) {}
  if (!hasAdmin && !p.getProperty('ADMIN_SETUP_CODE')) p.setProperty('ADMIN_SETUP_CODE', 'adm' + Utilities.getUuid().replace(/-/g, '').slice(0, 20));

  ensureAppSheets_();
  getSettings_(true);

  // Webhook
  var hookUrl = requireProp_('API_URL') + '?hook=' + p.getProperty('WEBHOOK_SECRET');
  Logger.log('setWebhook: ' + JSON.stringify(tg_('setWebhook', { url: hookUrl, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true })));

  // Menyu tugmasi va buyruqlar
  tg_('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Vazifalar', web_app: { url: webAppUrl_() } } });
  setupCommands_();
  props_().deleteProperty('BOT_USERNAME');
  var uname = botUsername_();

  // Trigger: har 5 daqiqada tick()
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();

  Logger.log('Bot: @' + uname);
  if (p.getProperty('ADMIN_SETUP_CODE')) {
    Logger.log('ADMIN havolasi (faqat o\'zingiz oching, bir martalik): https://t.me/' + uname + '?start=' + p.getProperty('ADMIN_SETUP_CODE'));
  } else {
    Logger.log('Admin allaqachon mavjud.');
  }
}

/** Bot buyruqlari ikki tilda (Telegram tili ru bo'lsa — ruscha tavsiflar) */
function setupCommands_() {
  tg_('setMyCommands', { commands: [
    { command: 'start', description: 'Boshlash / ilovani ochish' },
    { command: 'til', description: 'Tilni tanlash / Выбор языка' },
    { command: 'id', description: 'Telegram ID ni bilish' },
    { command: 'havola', description: 'Taklif havolalari (admin)' },
    { command: 'foydalanuvchilar', description: "Foydalanuvchilar ro'yxati (admin)" }
  ] });
  tg_('setMyCommands', { language_code: 'ru', commands: [
    { command: 'start', description: 'Начать / открыть приложение' },
    { command: 'til', description: 'Выбор языка / Tilni tanlash' },
    { command: 'id', description: 'Узнать Telegram ID' },
    { command: 'havola', description: 'Ссылки-приглашения (админ)' },
    { command: 'foydalanuvchilar', description: 'Список пользователей (админ)' }
  ] });
  // Har bir foydalanuvchining menyu tugmasi — o'z tilida
  var langs = readLangs_();
  Object.keys(langs).forEach(function (id) {
    if (langs[id] === 'ru') tg_('setChatMenuButton', { chat_id: Number(id), menu_button: { type: 'web_app', text: T_('ru', 'menuBtn'), web_app: { url: webAppUrl_() } } });
  });
}

/** Ikki tilli versiyaga o'tgach bir marta ishga tushiring (setup() ni qayta ishlatish shart emas) */
function updateLanguages() {
  setupCommands_();
  Logger.log("Buyruqlar ikki tilda o'rnatildi. Saqlangan tillar: " + JSON.stringify(readLangs_()));
}

function status() {
  var p = props_().getProperties();
  Logger.log('SPREADSHEET_ID=' + p.SPREADSHEET_ID + '\nWEBAPP_URL=' + p.WEBAPP_URL + '\nAPI_URL=' + p.API_URL +
             '\nBOT_TOKEN ' + (p.BOT_TOKEN ? "o'rnatilgan" : "YO'Q") + '\nADMIN_SETUP_CODE ' + (p.ADMIN_SETUP_CODE ? 'hali ishlatilmagan' : "yo'q"));
  Logger.log('Webhook: ' + JSON.stringify(tg_('getWebhookInfo').result));
  Logger.log('Triggerlar: ' + ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); }).join(', '));
}

/** Jadvalni faqat O'QIB, xaritani tekshiradi */
function testStructure() {
  var s = getSettings_(true);
  Logger.log('Choraklar: ' + JSON.stringify(s.quarters));
  s.employees.forEach(function (e) {
    Logger.log(e.fullName + ': ' + e.tasks.length + ' vazifa (' + e.tasks.filter(function (t) { return t.joint; }).length + ' birgalikda)');
    s.quarters.forEach(function (q) {
      var m = getSheetMap_(sheetNameFor_(e.key, q.name), true);
      if (!m) return Logger.log('  ' + q.name + ': varaq yo\'q');
      var bad = m.filter(function (b) { return Object.keys(b.tasks).length !== e.tasks.length || !b.summaryRow || b.days.some(function (d) { return !d; }); });
      Logger.log('  ' + q.name + ': ' + m.length + ' hafta' + (bad.length ? ', MUAMMO: ' + JSON.stringify(bad[0]) : ', OK'));
    });
  });
  Logger.log('29.03.2027 → ' + dayInfo_('2027-03-29').quarter + ', 01.04.2027 → ' + dayInfo_('2027-04-01').quarter);
}

/** Qo'lda sinash: juma hisobotini faqat o'zingizga (adminlarga) yuborish */
function testWeeklyReportToAdmins() {
  admins_().forEach(function (a) {
    var L = userLang_(a.id);
    send_(a.id, buildWeeklyReport_(todayKey_(), L), openAppMarkup_(T_(L, 'openReport')));
  });
}
