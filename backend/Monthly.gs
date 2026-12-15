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
