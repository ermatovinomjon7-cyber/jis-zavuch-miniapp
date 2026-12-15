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
