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
