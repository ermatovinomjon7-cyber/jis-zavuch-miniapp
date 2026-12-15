/* JIS zavuch Mini App — tarjimalar (o'zbekcha / русский).
 * Til tanlovi: 1) foydalanuvchi tanlagan (localStorage + serverda saqlanadi), 2) Telegram tili (ru → русский), 3) o'zbekcha.
 * Jadvaldagi ma'lumotlar (vazifa nomlari, ismlar, izohlar) tarjima qilinmaydi — ular Google Sheets'dagidek ko'rsatiladi.
 */
(function () {
  'use strict';

  var D = {
    uz: {
      title: 'Zavuch vazifalari',
      openInTg: 'Telegram orqali oching',
      openInTgText: 'Bu ilova faqat Telegram botidagi «Vazifalar» tugmasi orqali ishlaydi.',
      error: 'Xatolik', retry: '↻ Qayta urinish', retryShort: 'Qayta urinish',
      role_viewer: 'Kuzatuvchi', role_admin: 'Admin', role_zavuch: 'Zavuch',
      notAllowed: 'Sizga hali ruxsat berilmagan',
      pendingText: "So'rovingiz administratorga yuborilgan. Tasdiqlangach botdan xabar olasiz.",
      deniedText: "Botga /start yuboring yoki administratordan taklif havolasini so'rang.",
      tab_report: 'Hisobot', tab_daily: 'Kunlik', tab_camera: 'Kamera farqi', tab_admin: 'Admin',
      prevDay: 'Oldingi kun', nextDay: 'Keyingi kun', today: 'Bugun', loading: 'Yuklanmoqda…',
      weekend: "Dam olish kuni — dars yo'q", notSchoolDay: 'Dars kuni emas', markingOff: "Belgilash o'chirilgan.",
      unmarkedToday: 'Bugun belgilanmagan vazifalar', unmarkedThatDay: 'Bu kuni belgilanmagan vazifalar',
      personalTasks: 'Shaxsiy vazifalar', jointTasks: 'Birgalikdagi vazifalar',
      monthlyTasks: 'Oylik vazifalar', monthlyHint: "Oyda bir marta belgilanadi. Natija jadvalda belgilangan kunda chiqadi, qolgan kunlarda «Vazifa yo'q» turadi.",
      monthNotMarked: 'Bu oy hali belgilanmagan', markedOn: 'belgilangan kun:', markFirst: 'Izoh yozish uchun avval belgilang',
      months: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],
      done: 'Bajarildi', part: 'Qisman', fail: 'Bajarilmadi', noTask: "Vazifa yo'q", noTaskToday: "Bugun vazifa yo'q",
      unmarked: 'Belgilanmagan', needNote: 'izoh kerak', complete: "✓ to'liq", partner: 'hamkor',
      notePh: 'Izoh yozing (majburiy)…', saving: 'Saqlanmoqda…', saved: '✓ Saqlandi', writeNote: ' — izoh yozing',
      notSaved: '⚠️ Saqlanmadi: ', noteNotSaved: '⚠️ Izoh saqlanmadi: ', typing: 'Yozilmoqda…',
      reportLoading: 'Hisobot yuklanmoqda…', refresh: '↻ Yangilash', curWeek: 'Joriy hafta',
      personalShort: 'shaxsiy vazifalar', jointLower: 'birgalikda', cameraDiff: 'Kamera nazorati farqi', days: 'kun',
      byQuarter: "Choraklar bo'yicha", quarter: 'Chorak', persAbbr: 'Shax.', jointAbbr: 'Birg.', totalAbbr: 'Umum.', diff: 'Farq',
      byWeek: "Haftalar bo'yicha", byTask: "Vazifalar bo'yicha", task: 'Vazifa', year: 'Yil', jointMark: 'birg.',
      lowLegend: "Eng past foizli 3 ta vazifa qizil fonda ajratilgan (joriy chorak bo'yicha).",
      noData: "Hali ma'lumot yo'q", seriesPersonal: 'shaxsiy', seriesJoint: 'birgalikda',
      noMismatch: "Mos kelmagan kunlar yo'q 👍", date: 'Sana', total: 'Jami', empty: "bo'sh",
      pendingReq: "Kutilayotgan so'rovlar", noReq: "So'rov yo'q", users: 'Foydalanuvchilar', reject: 'Rad etish',
      rejected: 'Rad etilgan / bloklangan', save: 'Saqlash', del: "O'chirish", invites: 'Taklif havolalari',
      oneTime: 'bir martalik', used: 'ishlatildi', until: 'gacha', noLink: "Faol havola yo'q", copy: 'Nusxa olish',
      share: 'Ulashish', renew: 'Yangilash', create: 'Yaratish', revoke: 'Bekor qilish',
      adminHint: "O'tgan haftalardagi belgilarni tahrirlash: «Kunlik» bo'limida kerakli kunni tanlang — admin uchun tahrirlash ochiq.",
      doneToast: 'Bajarildi', confirmDel: "Foydalanuvchini o'chirasizmi?", copied: 'Nusxa olindi', inviteText: 'JIS zavuch ilovasiga taklif',
      langBtn: 'RU', langName: "O'zbekcha",
      days_full: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'],
      days_short: ['Du', 'Se', 'Ch', 'Pa', 'Ju']
    },
    ru: {
      title: 'Задачи завуча',
      openInTg: 'Откройте через Telegram',
      openInTgText: 'Приложение работает только через кнопку «Задачи» в Telegram-боте.',
      error: 'Ошибка', retry: '↻ Повторить', retryShort: 'Повторить',
      role_viewer: 'Наблюдатель', role_admin: 'Админ', role_zavuch: 'Завуч',
      notAllowed: 'У вас пока нет доступа',
      pendingText: 'Ваш запрос отправлен администратору. После подтверждения бот пришлёт сообщение.',
      deniedText: 'Отправьте боту /start или попросите у администратора ссылку-приглашение.',
      tab_report: 'Отчёт', tab_daily: 'По дням', tab_camera: 'Камеры', tab_admin: 'Админ',
      prevDay: 'Предыдущий день', nextDay: 'Следующий день', today: 'Сегодня', loading: 'Загрузка…',
      weekend: 'Выходной — уроков нет', notSchoolDay: 'Не учебный день', markingOff: 'Отметки отключены.',
      unmarkedToday: 'Не отмечено задач сегодня', unmarkedThatDay: 'Не отмечено задач в этот день',
      personalTasks: 'Личные задачи', jointTasks: 'Совместные задачи',
      monthlyTasks: 'Ежемесячные задачи', monthlyHint: 'Отмечаются один раз в месяц. В таблице результат записывается в день отметки, в остальные дни стоит «Нет задачи».',
      monthNotMarked: 'В этом месяце ещё не отмечено', markedOn: 'дата отметки:', markFirst: 'Чтобы написать комментарий, сначала отметьте',
      months: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
      done: 'Выполнено', part: 'Частично', fail: 'Не выполнено', noTask: 'Нет задачи', noTaskToday: 'Сегодня задачи нет',
      unmarked: 'Не отмечено', needNote: 'нужен комментарий', complete: '✓ готово', partner: 'совместно с',
      notePh: 'Напишите комментарий (обязательно)…', saving: 'Сохранение…', saved: '✓ Сохранено', writeNote: ' — напишите комментарий',
      notSaved: '⚠️ Не сохранено: ', noteNotSaved: '⚠️ Комментарий не сохранён: ', typing: 'Печатает…',
      reportLoading: 'Загрузка отчёта…', refresh: '↻ Обновить', curWeek: 'Текущая неделя',
      personalShort: 'личные задачи', jointLower: 'совместные', cameraDiff: 'Расхождение по камерам', days: 'дн.',
      byQuarter: 'По четвертям', quarter: 'Четверть', persAbbr: 'Личн.', jointAbbr: 'Совм.', totalAbbr: 'Общ.', diff: 'Расх.',
      byWeek: 'По неделям', byTask: 'По задачам', task: 'Задача', year: 'Год', jointMark: 'совм.',
      lowLegend: 'Красным выделены 3 задачи с самым низким процентом (за текущую четверть).',
      noData: 'Данных пока нет', seriesPersonal: 'личные', seriesJoint: 'совместные',
      noMismatch: 'Расхождений нет 👍', date: 'Дата', total: 'Всего', empty: 'пусто',
      pendingReq: 'Ожидающие запросы', noReq: 'Запросов нет', users: 'Пользователи', reject: 'Отклонить',
      rejected: 'Отклонён / заблокирован', save: 'Сохранить', del: 'Удалить', invites: 'Ссылки-приглашения',
      oneTime: 'одноразовая', used: 'использовано', until: 'до', noLink: 'Нет активной ссылки', copy: 'Копировать',
      share: 'Поделиться', renew: 'Обновить', create: 'Создать', revoke: 'Отменить',
      adminHint: 'Изменить отметки прошлых недель: в разделе «По дням» выберите нужный день — админу редактирование доступно.',
      doneToast: 'Готово', confirmDel: 'Удалить пользователя?', copied: 'Скопировано', inviteText: 'Приглашение в приложение завучей JIS',
      langBtn: 'UZ', langName: 'Русский',
      days_full: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'],
      days_short: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт']
    }
  };

  /* Server (Apps Script) o'zbekcha qaytaradigan xabarlar → ruscha. Prefiks bilan tugaydiganlar ': ' dan keyingi qismni saqlaydi. */
  var SRV_RU = {
    "Sizga hali ruxsat berilmagan": 'У вас пока нет доступа',
    "Ruxsat yo'q": 'Нет доступа',
    "Xodim ko'rsatilmagan": 'Сотрудник не указан',
    "Sana noto'g'ri": 'Неверная дата',
    'Vazifa topilmadi': 'Задача не найдена',
    'Foydalanuvchi topilmadi': 'Пользователь не найден',
    "Noto'g'ri rol": 'Неверная роль',
    'Zavuch uchun xodim tanlang': 'Выберите сотрудника для завуча',
    "O'zingizni admin rolidan chiqara olmaysiz": 'Нельзя снять с себя роль админа',
    "O'zingizni o'chira olmaysiz": 'Нельзя удалить самого себя',
    "Noma'lum amal": 'Неизвестное действие',
    "Noto'g'ri so'rov": 'Неверный запрос',
    "initData yo'q": 'Нет данных Telegram (initData)',
    "hash yo'q": 'Нет подписи Telegram',
    "Imzo noto'g'ri": 'Неверная подпись',
    'Sessiya eskirgan, ilovani qayta oching': 'Сессия устарела, откройте приложение заново',
    "Foydalanuvchi yo'q": 'Нет пользователя',
    "Kelajakdagi kunni belgilab bo'lmaydi": 'Нельзя отмечать будущий день',
    "Faqat ko'rish uchun": 'Только просмотр',
    'Bu sizning vazifangiz emas': 'Это не ваша задача',
    "O'tgan hafta — faqat admin o'zgartira oladi": 'Прошлая неделя — изменить может только админ',
    "Noma'lum havola turi": 'Неизвестный тип ссылки',
    'Dam olish kuni': 'Выходной день',
    "Chorakdan tashqari kun (ta'til)": 'Вне четверти (каникулы)',
    'Dars kuni emas': 'Не учебный день',
    "Jadvalda bu kun yo'q": 'Этого дня нет в таблице',
    'Varaq topilmadi': 'Лист не найден',
    'Sana varaqda topilmadi': 'Дата не найдена на листе',
    'Xodim topilmadi': 'Сотрудник не найден',
    "Jadval strukturasi o'zgardi, qayta urinib ko'ring": 'Структура таблицы изменилась, попробуйте ещё раз',
    'Bu katakda formula bor — yozish taqiqlangan': 'В этой ячейке формула — запись запрещена',
    "Noto'g'ri belgi": 'Неверная отметка',
    "O'tgan oy — faqat admin o'zgartira oladi": 'Прошлый месяц — изменить может только админ',
    'Bu oylik vazifa emas': 'Это не ежемесячная задача',
    'Avval belgilang': 'Сначала поставьте отметку',
    "Sozlamalar varag'ini o'qib bo'lmadi": 'Не удалось прочитать лист «Sozlamalar»',
    'Xatolik': 'Ошибка',
    'Failed to fetch': 'Нет связи с сервером',
    'Load failed': 'Нет связи с сервером'
  };

  var lang = 'uz';
  function detect() {
    try { var s = localStorage.getItem('jis_lang'); if (s === 'uz' || s === 'ru') return s; } catch (e) {}
    try {
      var lc = window.Telegram.WebApp.initDataUnsafe.user.language_code || '';
      if (/^(ru|be|uk|kk|ky)/i.test(lc)) return 'ru';
    } catch (e) {}
    return 'uz';
  }
  lang = detect();

  var I = {
    _dicts: D,
    get lang() { return lang; },
    hasStored: function () { try { return !!localStorage.getItem('jis_lang'); } catch (e) { return false; } },
    set: function (l, persist) {
      lang = l === 'ru' ? 'ru' : 'uz';
      if (persist !== false) { try { localStorage.setItem('jis_lang', lang); } catch (e) {} }
      document.documentElement.lang = lang;
    },
    t: function (k) { var v = D[lang][k]; return v === undefined ? D.uz[k] : v; },
    /** Serverdan kelgan o'zbekcha xabarni joriy tilga o'girish */
    srv: function (msg) {
      msg = String(msg == null ? '' : msg);
      if (lang === 'uz') return msg;
      if (SRV_RU[msg]) return SRV_RU[msg];
      var i = msg.indexOf(': ');
      if (i > 0 && SRV_RU[msg.slice(0, i)]) return SRV_RU[msg.slice(0, i)] + msg.slice(i);
      return msg;
    },
    /** Jadvaldagi vazifa nomi: "O'zbekcha nom (Русское название)" → tanlangan tildagi qismi.
     *  Faqat oxirgi, kirill harflari bor qavs hisobga olinadi; "(ijodiy)" kabi lotincha qavslar saqlanadi. */
    name: function (s) {
      s = String(s == null ? '' : s);
      var m = s.match(/^([\s\S]*?)\s*\(([^()]*[\u0400-\u04FF][^()]*)\)\s*$/);
      if (!m || !m[1].trim()) return s;
      return lang === 'ru' ? m[2].trim() : m[1].trim();
    },
    /** Jadvaldan keladigan "2-chorak", "3-hafta" kabi yorliqlar */
    label: function (s) {
      s = String(s == null ? '' : s);
      if (lang === 'uz') return s;
      return s.replace(/(\d+)\s*-\s*chorak/gi, '$1-я четверть').replace(/(\d+)\s*-\s*hafta/gi, '$1-я неделя');
    }
  };
  document.documentElement.lang = lang;
  window.I18N = I;
})();
