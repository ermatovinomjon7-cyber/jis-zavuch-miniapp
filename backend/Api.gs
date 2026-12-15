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
