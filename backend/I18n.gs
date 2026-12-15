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
