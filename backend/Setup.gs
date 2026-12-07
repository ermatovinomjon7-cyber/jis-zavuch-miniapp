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
