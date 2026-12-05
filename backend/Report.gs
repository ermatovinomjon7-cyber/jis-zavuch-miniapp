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
