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
