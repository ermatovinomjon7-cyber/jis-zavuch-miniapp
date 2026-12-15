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
