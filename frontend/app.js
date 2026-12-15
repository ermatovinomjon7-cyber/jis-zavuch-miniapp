/* JIS zavuch Mini App — frontend.
 * Ma'lumotlarning yagona manbai — Google Sheets. Ilova o'zida hech narsa saqlamaydi:
 * har safar serverdan (Apps Script) o'qiydi, belgilarni darhol sheetsga yozadi.
 * Rol va huquqlarni FAQAT server aniqlaydi; bu yerda faqat ko'rinish.
 */
(function () {
  'use strict';

  var tg = window.Telegram && window.Telegram.WebApp;
  var API = (window.JIS_CONFIG || {}).API_URL;
  var M = { OK: '✓', PART: '◯', FAIL: '✗' };
  var I = window.I18N, tx = I.t;
  function DAY_SHORT() { return tx('days_short'); }
  var NOTE_DEBOUNCE = 1500, REFRESH_MS = 30000;

  var S = {
    me: null, tab: null, date: null, emp: null,
    weeks: {},          // `${emp}|${monday}` → hafta ma'lumoti
    saving: 0, noteTimers: {}, report: null, reportEmp: null, admin: null
  };
  var $app = document.getElementById('app'), $tabs = document.getElementById('tabs');

  /* ---------------- yordamchilar ---------------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function kToUTC(k) { var p = k.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)); }
  function addDays(k, n) { var d = kToUTC(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function wd(k) { var w = kToUTC(k).getUTCDay(); return w === 0 ? 7 : w; }
  function monday(k) { return addDays(k, 1 - wd(k)); }
  function dmy(k) { var p = k.split('-'); return p[2] + '.' + p[1] + '.' + p[0]; }
  function dm(k) { var p = k.split('-'); return p[2] + '.' + p[1]; }
  function pct(x) { return x == null ? '—' : Math.round(x * 100) + '%'; }
  function pctCls(x) { return x == null ? '' : x >= 0.85 ? 'g' : x >= 0.6 ? 'y' : 'r'; }
  function haptic(t) { try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred(t || 'light'); } catch (e) {} }
  function toast(msg) {
    var t = el('<div class="toast">' + esc(msg) + '</div>'); document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function dayName(k) { return tx('days_full')[wd(k) - 1]; }

  function api(action, params) {
    var body = Object.assign({ action: action, initData: tg ? tg.initData : '' }, params || {});
    return fetch(API, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
      .catch(function (e) { throw new Error(I.srv(e.message)); })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res.ok) { var e = new Error(I.srv(res.error || 'Xatolik')); e.code = res.code; throw e; }
        return res.data;
      });
  }

  /* ---------------- holat (server bilan bir xil mantiq) ---------------- */
  function computeState(c) {
    var marked = !!c.mark || c.noTask;
    c.state = !marked ? 'empty' : (c.text ? 'done' : 'incomplete');
    return c;
  }

  /* ---------------- ishga tushirish ---------------- */
  function boot() {
    if (tg) {
      tg.ready(); tg.expand();
      applyTheme(); tg.onEvent('themeChanged', applyTheme);
      try { tg.setHeaderColor('#C21E2D'); tg.setBackgroundColor(tg.colorScheme === 'dark' ? '#1E1416' : '#F0E8DC'); } catch (e) {}
    }
    applyStaticTexts();
    if (!tg || !tg.initData) {
      hideSplash();
      $app.innerHTML = '<div class="denied"><h2>' + tx('openInTg') + '</h2><p>' + tx('openInTgText') + '</p></div>';
      return;
    }
    api('me').then(function (me) {
      S.me = me; S.date = me.today;
      if (me.lang && !I.hasStored() && me.lang !== I.lang) { I.set(me.lang, false); applyStaticTexts(); }
      if (!me.lang && me.status === 'ok') api('setLang', { lang: I.lang }).catch(function () {});
      hideSplash();
      if (me.status !== 'ok') return renderDenied(me);
      setWho();
      if (me.role === 'zavuch') { S.emp = me.employee; S.tab = 'daily'; }
      else { S.emp = (me.employees[0] || {}).key; S.tab = 'report'; S.reportEmp = S.emp; }
      renderTabs(); render();
      setInterval(autoRefresh, REFRESH_MS);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) autoRefresh(); });
    }).catch(function (e) {
      hideSplash();
      $app.innerHTML = '<div class="denied"><h2>' + tx('error') + '</h2><p>' + esc(e.message) + '</p><button class="refresh" onclick="location.reload()">' + tx('retry') + '</button></div>';
    });
  }
  function applyTheme() { document.body.classList.toggle('dark', tg && tg.colorScheme === 'dark'); }
  function hideSplash() { var s = document.getElementById('splash'); s.classList.add('hide'); setTimeout(function () { s.remove(); }, 400); }
  function roleName(r) { return { viewer: tx('role_viewer'), admin: tx('role_admin'), zavuch: tx('role_zavuch') }[r] || r; }
  function setWho() {
    var me = S.me; if (!me || me.status !== 'ok') return;
    document.getElementById('who').textContent = (me.fullName || me.name) + (me.role === 'zavuch' ? '' : ' · ' + roleName(me.role));
  }
  /* ---------------- til ---------------- */
  function applyStaticTexts() {
    document.getElementById('h1').textContent = tx('title');
    document.title = 'JIS — ' + tx('title');
    var b = document.getElementById('lang');
    b.textContent = tx('langBtn');
    b.setAttribute('aria-label', I.lang === 'uz' ? 'Русский язык' : "O'zbek tili");
  }
  function switchLang() {
    I.set(I.lang === 'uz' ? 'ru' : 'uz');
    applyStaticTexts(); haptic();
    if (!S.me) return;
    if (S.me.status !== 'ok') return renderDenied(S.me);
    setWho(); renderTabs(); render();
    api('setLang', { lang: I.lang }).catch(function () {});
  }
  document.getElementById('lang').onclick = switchLang;

  function renderDenied(me) {
    document.getElementById('who').textContent = me.name || '';
    $app.innerHTML = '<div class="denied"><h2>' + tx('notAllowed') + '</h2><p>' +
      (me.status === 'pending' ? tx('pendingText') : tx('deniedText')) +
      '</p><p style="color:var(--muted);font-size:13px">Telegram ID: ' + esc(me.id) + '</p></div>';
  }

  function renderTabs() {
    var me = S.me;
    if (me.role === 'zavuch') { $tabs.hidden = true; return; }
    var tabs = [['report', tx('tab_report')], ['daily', tx('tab_daily')], ['camera', tx('tab_camera')]];
    if (me.isAdmin) tabs.push(['admin', tx('tab_admin')]);
    $tabs.hidden = false;
    $tabs.innerHTML = tabs.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (S.tab === t[0] ? 'active' : '') + '">' + t[1] + '</button>'; }).join('');
    $tabs.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      S.tab = b.dataset.t; renderTabs(); render(); haptic();
    };
  }

  function render() {
    if (S.tab === 'daily') return renderDaily();
    if (S.tab === 'report') return renderReport();
    if (S.tab === 'camera') return renderCamera();
    if (S.tab === 'admin') return renderAdmin();
  }

  /* ================================================================== */
  /* KUNLIK KO'RINISH (zavuch: tahrirlash; kuzatuvchi: o'qish)          */
  /* ================================================================== */

  function weekKey(emp, date) { return emp + '|' + monday(date); }

  function loadWeek(force) {
    var k = weekKey(S.emp, S.date);
    if (S.weeks[k] && !force) return Promise.resolve(S.weeks[k]);
    return api('week', { employee: S.emp, date: S.date }).then(function (w) {
      w.tasks.forEach(function (t) { t.cells.forEach(function (c) { if (c) computeState(c); }); });
      S.weeks[k] = w; return w;
    });
  }

  function renderDaily() {
    var me = S.me;
    var top = '';
    if (me.role !== 'zavuch' || me.employee === 'Direktor') {
      top += '<div class="select-row" id="empSel">' + me.employees.map(function (e) {
        return '<button data-e="' + esc(e.key) + '" class="' + (S.emp === e.key ? 'active' : '') + '">' + esc(e.fullName) + '</button>';
      }).join('') + '</div>';
    }
    top += '<div class="datebar"><button id="prev" aria-label="' + tx('prevDay') + '">‹</button>' +
      '<div class="title"><b>' + dayName(S.date) + ', ' + dmy(S.date) + '</b><small>' + (S.date === me.today ? tx('today') : '&nbsp;') + '</small></div>' +
      '<button id="next" aria-label="' + tx('nextDay') + '">›</button></div>' +
      '<div class="week" id="week"></div><div id="list"><div class="notice">' + tx('loading') + '</div></div>';
    $app.innerHTML = top;
    if (S.date !== me.today) {
      var tb = el('<button class="today-btn">' + tx('today') + '</button>');
      tb.onclick = function () { S.date = me.today; renderDaily(); };
      $app.querySelector('.datebar').appendChild(tb);
    }
    var sel = document.getElementById('empSel');
    if (sel) sel.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.emp = b.dataset.e; renderDaily(); };
    document.getElementById('prev').onclick = function () { S.date = shiftSchoolDay(S.date, -1); renderDaily(); haptic(); };
    document.getElementById('next').onclick = function () { S.date = shiftSchoolDay(S.date, 1); renderDaily(); haptic(); };
    var k = weekKey(S.emp, S.date);
    if (S.weeks[k]) drawDay(S.weeks[k]);
    loadWeek(true).then(function (w) { if (weekKey(S.emp, S.date) === k) drawDay(w); })
      .catch(function (e) { document.getElementById('list').innerHTML = '<div class="notice warn">' + esc(e.message) + '</div>'; });
  }

  function shiftSchoolDay(k, dir) {
    var d = addDays(k, dir);
    while (wd(d) > 5) d = addDays(d, dir);
    return d;
  }

  function drawDay(w) {
    var di = wd(S.date) - 1;
    var $week = document.getElementById('week'), $list = document.getElementById('list');
    if (!$week || !$list) return;
    // Hafta paneli: har kun uchun belgilangan/jami
    $week.innerHTML = w.days.map(function (d, i) {
      var cls = [], sub;
      if (d.date === S.date) cls.push('sel');
      if (d.date === S.me.today) cls.push('today');
      if (!d.school) { cls.push('off'); sub = '—'; }
      else {
        var tot = 0, marked = 0, full = 0;
        w.tasks.forEach(function (t) { var c = t.cells[i]; if (!c || t.monthly) return; tot++; if (c.state !== 'empty') marked++; if (c.state === 'done') full++; });
        sub = marked + '/' + tot;
        if (tot && full === tot) cls.push('full');
      }
      return '<button data-d="' + d.date + '" class="' + cls.join(' ') + '">' + DAY_SHORT()[i] + ' ' + dm(d.date) + '<b>' + sub + '</b></button>';
    }).join('');
    $week.onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.date = b.dataset.d; renderDaily(); };

    if (di > 4) { $list.innerHTML = '<div class="notice">' + tx('weekend') + '</div>'; return; }
    var day = w.days[di];
    if (!day.school) { $list.innerHTML = '<div class="notice">' + esc(day.reason ? I.srv(day.reason) : tx('notSchoolDay')) + '. ' + tx('markingOff') + '</div>'; return; }

    $list.innerHTML = '';
    var me = S.me;
    var daily = w.tasks.filter(function (t) { return !t.monthly; });
    if (me.role !== 'zavuch') {
      var empty = 0;
      daily.forEach(function (t) { var c = t.cells[di]; if (c && c.state === 'empty') empty++; });
      $list.appendChild(el('<div class="notice ' + (empty ? 'warn' : '') + '">' + (S.date === me.today ? tx('unmarkedToday') : tx('unmarkedThatDay')) +
        ': <b>' + empty + '</b> / ' + daily.length + '</div>'));
    }
    var personal = daily.filter(function (t) { return !t.joint; }), joint = daily.filter(function (t) { return t.joint; });
    if (personal.length) $list.appendChild(el('<h2 class="section">' + tx('personalTasks') + '</h2>'));
    personal.forEach(function (t) { $list.appendChild(taskCard(w, t, di)); });
    if (joint.length) $list.appendChild(el('<h2 class="section">' + tx('jointTasks') + '</h2>'));
    joint.forEach(function (t) { $list.appendChild(taskCard(w, t, di)); });
    if (w.monthly && w.monthly.length) $list.appendChild(monthlySection(w));
  }

  /* ---------------- Oylik vazifalar (oyda bir marta belgilanadi) ---------------- */
  function monthlySection(w) {
    var marked = w.monthly.filter(function (m) { return m.date; }).length;
    var mon = tx('months')[+S.date.slice(5, 7) - 1];
    var box = el('<details class="monthly"' + (S.monthlyOpen ? ' open' : '') + '><summary><span class="t">📅 ' + tx('monthlyTasks') + '</span>' +
      '<span class="cnt' + (marked === w.monthly.length ? ' all' : '') + '">' + esc(mon) + ': ' + marked + '/' + w.monthly.length + '</span></summary>' +
      '<div class="legend mhint">' + tx('monthlyHint') + '</div></details>');
    box.addEventListener('toggle', function () { S.monthlyOpen = box.open; });
    w.monthly.forEach(function (m) { box.appendChild(monthlyCard(w, m)); });
    return box;
  }
  function monthlyChip(m) {
    if (!m.date) return '<span class="chip empty">' + tx('monthNotMarked') + '</span>';
    return (m.mark === M.OK ? '<span class="chip ok">✓ ' + tx('done') + '</span>' : m.mark === M.FAIL ? '<span class="chip fail">✗ ' + tx('fail') + '</span>' : '<span class="chip part">' + esc(m.mark) + '</span>') +
      ' <span class="mdate">' + tx('markedOn') + ' ' + dmy(m.date) + '</span>';
  }
  function monthlyCard(w, m) {
    var st = !m.date ? 'empty' : (m.text ? 'done' : 'incomplete');
    var card = el('<div class="task ' + st + '"></div>');
    var html = '<div class="head"><div class="no">' + m.no + '</div><div class="name">' + esc(I.name(m.name)) + '</div></div>' +
      '<div class="ro-mark mstate">' + monthlyChip(m) + '</div>';
    if (m.editable) {
      html += '<div class="marks two">' +
        '<button class="m-ok' + (m.mark === M.OK ? ' on' : '') + '" data-v="' + M.OK + '"><span class="sym">✓</span>' + tx('done') + '</button>' +
        '<button class="m-fail' + (m.mark === M.FAIL ? ' on' : '') + '" data-v="' + M.FAIL + '"><span class="sym">✗</span>' + tx('fail') + '</button></div>' +
        '<div class="note"><textarea rows="1" placeholder="' + esc(m.date ? tx('notePh') : tx('markFirst')) + '"' + (m.date ? '' : ' disabled') + '>' + esc(m.text) + '</textarea></div>' +
        '<div class="status"></div>';
    } else {
      html += (m.text ? '<div class="note"><div class="ro">' + esc(m.text) + '</div></div>' : '') +
        (m.lock && S.me.role !== 'viewer' ? '<div class="lock">🔒 ' + esc(I.srv(m.lock)) + '</div>' : '');
    }
    card.innerHTML = html;
    if (m.editable) wireMonthly(card, w, m);
    return card;
  }
  function replaceMonthly(w, m, card) {
    var i = w.monthly.findIndex(function (x) { return x.no === m.no; });
    w.monthly[i] = m;
    var nc = monthlyCard(w, m); card.replaceWith(nc);
    var box = nc.closest('details'); if (box) {
      var marked = w.monthly.filter(function (x) { return x.date; }).length, cnt = box.querySelector('.cnt');
      cnt.textContent = cnt.textContent.replace(/\d+\/\d+$/, marked + '/' + w.monthly.length);
      cnt.classList.toggle('all', marked === w.monthly.length);
    }
    return nc;
  }
  function wireMonthly(card, w, m) {
    var emp = w.employee, date = S.date;
    card.querySelector('.marks').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var value = m.mark === b.dataset.v ? '' : b.dataset.v; // qayta bosish — belgini olib tashlash
      card.querySelectorAll('.marks button').forEach(function (x) { x.disabled = true; x.classList.toggle('on', x.dataset.v === value); });
      haptic(value ? 'medium' : 'light');
      var send = function () {
        setStatus(card, tx('saving')); S.saving++;
        api('mMark', { employee: emp, date: date, taskNo: m.no, value: value }).then(function (res) {
          var nc = replaceMonthly(w, res, card);
          setStatus(nc, tx('saved') + (res.date && !res.text ? tx('writeNote') : ''));
        }).catch(function (err) {
          card.querySelectorAll('.marks button').forEach(function (x) { x.disabled = false; x.classList.toggle('on', x.dataset.v === m.mark); });
          setStatus(card, tx('notSaved') + err.message, true, send);
          try { tg.HapticFeedback.notificationOccurred('error'); } catch (x) {}
        }).finally(function () { S.saving--; });
      };
      send();
    };
    var ta = card.querySelector('textarea'), tkey = 'm' + emp + m.no;
    var autoGrow = function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 220) + 'px'; };
    setTimeout(autoGrow, 0);
    var saved = m.text;
    var flush = function () {
      clearTimeout(S.noteTimers[tkey]); delete S.noteTimers[tkey];
      var text = ta.value.trim(); if (text === saved) return;
      var sendNote = function () {
        setStatus(card, tx('saving')); S.saving++;
        api('mNote', { employee: emp, date: date, taskNo: m.no, text: text }).then(function (res) {
          saved = res.text; m.text = res.text;
          card.className = 'task ' + (!res.date ? 'empty' : (res.text ? 'done' : 'incomplete'));
          setStatus(card, tx('saved'));
        }).catch(function (err) { setStatus(card, tx('noteNotSaved') + err.message, true, sendNote); })
          .finally(function () { S.saving--; });
      };
      sendNote();
    };
    ta.addEventListener('input', function () {
      autoGrow(); setStatus(card, tx('typing'));
      clearTimeout(S.noteTimers[tkey]); S.noteTimers[tkey] = setTimeout(flush, NOTE_DEBOUNCE);
    });
    ta.addEventListener('blur', flush);
  }

  function markLabel(c) {
    if (c.mark === M.OK) return '<span class="chip ok">✓ ' + tx('done') + '</span>';
    if (c.mark === M.PART) return '<span class="chip part">◯ ' + tx('part') + '</span>';
    if (c.mark === M.FAIL) return '<span class="chip fail">✗ ' + tx('fail') + '</span>';
    if (c.noTask) return '<span class="chip none">— ' + tx('noTask') + '</span>';
    return '<span class="chip empty">' + tx('unmarked') + '</span>';
  }
  function badge(c) {
    if (c.state === 'incomplete') return '<span class="badge incomplete">' + tx('needNote') + '</span>';
    if (c.state === 'done') return '<span class="badge done">' + tx('complete') + '</span>';
    return '';
  }

  function taskCard(w, t, di) {
    var c = t.cells[di];
    var card = el('<div class="task ' + c.state + '"></div>');
    var partner = t.partner ? '<div class="partner">' + tx('partner') + ': ' + esc(t.partner) + '</div>' : '';
    var html = '<div class="head"><div class="no">' + t.no + '</div><div class="name">' + esc(I.name(t.name)) + partner + '</div><span class="bwrap">' + badge(c) + '</span></div>';
    if (c.editable) {
      var on = function (v) { return (v === 'none' ? c.noTask : c.mark === v) ? ' on' : ''; };
      html += '<div class="marks">' +
        '<button class="m-ok' + on(M.OK) + '" data-v="' + M.OK + '"><span class="sym">✓</span>' + tx('done') + '</button>' +
        '<button class="m-part' + on(M.PART) + '" data-v="' + M.PART + '"><span class="sym">◯</span>' + tx('part') + '</button>' +
        '<button class="m-fail' + on(M.FAIL) + '" data-v="' + M.FAIL + '"><span class="sym">✗</span>' + tx('fail') + '</button>' +
        '<button class="m-none' + on('none') + '" data-v="none">— ' + tx('noTaskToday') + '</button></div>' +
        '<div class="note"><textarea rows="1" placeholder="' + esc(tx('notePh')) + '">' + esc(c.text) + '</textarea></div>' +
        '<div class="status"></div>';
    } else {
      html += '<div class="ro-mark">' + markLabel(c) + '</div>' +
        (c.text ? '<div class="note"><div class="ro">' + esc(c.text) + '</div></div>' : '') +
        (c.lock && S.me.role !== 'viewer' ? '<div class="lock">🔒 ' + esc(I.srv(c.lock)) + '</div>' : '');
    }
    card.innerHTML = html;
    if (c.editable) wireCard(card, w, t, di);
    return card;
  }

  function setStatus(card, txt, err, retry) {
    var s = card.querySelector('.status'); if (!s) return;
    s.className = 'status' + (err ? ' err' : '');
    s.innerHTML = esc(txt);
    if (retry) { var b = el('<button>' + tx('retryShort') + '</button>'); b.onclick = retry; s.appendChild(b); }
  }
  function refreshCardLook(card, c) {
    card.className = 'task ' + c.state;
    card.querySelector('.bwrap').innerHTML = badge(c);
    card.querySelectorAll('.marks button').forEach(function (b) {
      var v = b.dataset.v; b.classList.toggle('on', v === 'none' ? c.noTask : c.mark === v);
    });
  }
  function redrawWeekStrip(w) { var keep = S.date; if (weekKey(S.emp, keep) === weekKey(w.employee, keep)) drawWeekOnly(w); }
  function drawWeekOnly(w) {
    var $week = document.getElementById('week'); if (!$week) return;
    w.days.forEach(function (d, i) {
      var b = $week.children[i]; if (!b || !d.school) return;
      var tot = 0, marked = 0, full = 0;
      w.tasks.forEach(function (t) { var c = t.cells[i]; if (!c || t.monthly) return; tot++; if (c.state !== 'empty') marked++; if (c.state === 'done') full++; });
      b.querySelector('b').textContent = marked + '/' + tot;
      b.classList.toggle('full', tot > 0 && full === tot);
    });
  }

  function wireCard(card, w, t, di) {
    var c = t.cells[di], date = w.days[di].date, emp = w.employee;

    card.querySelector('.marks').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var v = b.dataset.v;
      var value = v === 'none' ? (c.noTask ? '' : 'none') : (c.mark === v ? '' : v); // qayta bosish — tozalash
      var prev = { mark: c.mark, noTask: c.noTask, text: c.text };
      // optimistic update
      c.mark = (value === 'none' || value === '') ? '' : value;
      c.noTask = value === 'none';
      computeState(c); refreshCardLook(card, c); drawWeekOnly(w); haptic(value ? 'medium' : 'light');
      var send = function () {
        setStatus(card, tx('saving')); S.saving++;
        api('mark', { employee: emp, date: date, taskNo: t.no, value: value }).then(function (st) {
          Object.assign(c, { mark: st.mark, noTask: st.noTask, text: st.text }); computeState(c);
          refreshCardLook(card, c); drawWeekOnly(w);
          setStatus(card, tx('saved') + (c.state === 'incomplete' ? tx('writeNote') : ''));
        }).catch(function (err) {
          Object.assign(c, prev); computeState(c); refreshCardLook(card, c); drawWeekOnly(w);
          setStatus(card, tx('notSaved') + err.message, true, send);
          try { tg.HapticFeedback.notificationOccurred('error'); } catch (x) {}
        }).finally(function () { S.saving--; });
      };
      send();
    };

    var ta = card.querySelector('textarea'), tkey = emp + date + t.no;
    var autoGrow = function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 220) + 'px'; };
    setTimeout(autoGrow, 0);
    var flush = function () {
      clearTimeout(S.noteTimers[tkey]); delete S.noteTimers[tkey];
      var text = ta.value.trim();
      if (text === (c._savedText != null ? c._savedText : c.text)) return;
      var sendNote = function () {
        setStatus(card, tx('saving')); S.saving++;
        api('note', { employee: emp, date: date, taskNo: t.no, text: text }).then(function (st) {
          c._savedText = st.text; c.text = st.text; c.noTask = st.noTask; c.mark = st.mark; computeState(c);
          refreshCardLook(card, c); drawWeekOnly(w); setStatus(card, tx('saved'));
        }).catch(function (err) { setStatus(card, tx('noteNotSaved') + err.message, true, sendNote); })
          .finally(function () { S.saving--; });
      };
      sendNote();
    };
    ta.addEventListener('input', function () {
      autoGrow();
      c.text = ta.value.trim(); computeState(c); refreshCardLook(card, c);
      setStatus(card, tx('typing'));
      clearTimeout(S.noteTimers[tkey]);
      S.noteTimers[tkey] = setTimeout(flush, NOTE_DEBOUNCE);
    });
    ta.addEventListener('blur', flush);
    c._savedText = c.text;
  }

  /** Har ~30 soniyada sheetsdan qayta o'qish (qo'lda kiritilgan o'zgarishlar ham ko'rinsin) */
  function autoRefresh() {
    if (document.hidden || S.saving > 0 || Object.keys(S.noteTimers).length) return;
    var ae = document.activeElement; if (ae && ae.tagName === 'TEXTAREA') return;
    if (S.tab === 'daily') {
      var k = weekKey(S.emp, S.date), snap = function (x) { return JSON.stringify(x && [x.tasks, x.monthly]); }, old = snap(S.weeks[k]);
      loadWeek(true).then(function (w) {
        if (weekKey(S.emp, S.date) === k && snap(w) !== old && S.tab === 'daily') drawDay(w);
      }).catch(function () {});
    }
  }

  /* ================================================================== */
  /* HISOBOT (faqat kuzatuvchi/admin)                                   */
  /* ================================================================== */

  function loadReport(force) {
    if (S.report && !force) return Promise.resolve(S.report);
    return api('report').then(function (r) { S.report = r; return r; });
  }

  function renderReport() {
    $app.innerHTML = '<div class="notice">' + tx('reportLoading') + '</div>';
    loadReport(true).then(drawReport).catch(function (e) { $app.innerHTML = '<div class="notice warn">' + esc(e.message) + '</div>'; });
  }

  function drawReport(r) {
    if (S.tab !== 'report') return;
    var h = r.hisobot, names = S.me.employees.map(function (e) { return e.fullName; });
    var out = '<button class="refresh" id="rf">' + tx('refresh') + '</button>';
    // Joriy hafta
    var cur = h.current || {};
    out += '<h2 class="section">' + tx('curWeek') + '</h2><div class="card"><h3>' + esc(I.label(cur.quarter || '')) + ' · ' + esc(I.label(cur.week || '')) + '</h3><div class="kpis">';
    names.forEach(function (n) {
      var p = (cur.people || {})[n] || {};
      out += '<div class="kpi"><div class="n">' + esc(n) + '</div><div class="v pct ' + pctCls(p.personal) + '">' + pct(p.personal) + '</div><div class="n">' + tx('personalShort') + '</div><div class="n">' + tx('jointLower') + ': <b class="pct ' + pctCls(p.joint) + '">' + pct(p.joint) + '</b></div></div>';
    });
    out += '</div><div class="legend" style="margin-top:8px">' + tx('cameraDiff') + ': <b>' + (cur.farq == null ? '—' : cur.farq) + ' ' + tx('days') + '</b></div></div>';

    // Choraklar
    out += '<h2 class="section">' + tx('byQuarter') + '</h2><div class="card"><table><tr><th class="l">' + tx('quarter') + '</th>';
    names.forEach(function (n) { out += '<th colspan="3">' + esc(n.split(' ')[0]) + '</th>'; });
    out += '<th>' + tx('diff') + '</th></tr><tr><th></th>';
    names.forEach(function () { out += '<th>' + tx('persAbbr') + '</th><th>' + tx('jointAbbr') + '</th><th>' + tx('totalAbbr') + '</th>'; });
    out += '<th>' + tx('days') + '</th></tr>';
    (h.quarters || []).forEach(function (q) {
      out += '<tr><td class="l" style="white-space:nowrap">' + esc(I.label(q.quarter)) + '</td>';
      names.forEach(function (n) {
        var p = q.people[n] || {};
        out += '<td class="pct ' + pctCls(p.personal) + '">' + pct(p.personal) + '</td><td class="pct ' + pctCls(p.joint) + '">' + pct(p.joint) + '</td><td class="pct ' + pctCls(p.total) + '">' + pct(p.total) + '</td>';
      });
      out += '<td>' + (q.farq == null ? '—' : q.farq) + '</td></tr>';
    });
    out += '</table></div>';

    // Haftalar dinamikasi
    out += '<h2 class="section">' + tx('byWeek') + '</h2><div class="card">' + weeksChart(h.weeks || [], names, r.today) + '</div>';

    // Vazifalar
    out += '<h2 class="section">' + tx('byTask') + '</h2><div class="select-row" id="rEmp">' + S.me.employees.map(function (e) {
      return '<button data-e="' + esc(e.key) + '" class="' + (S.reportEmp === e.key ? 'active' : '') + '">' + esc(e.fullName) + '</button>';
    }).join('') + '</div><div class="card" id="rTasks"></div>';
    $app.innerHTML = out;
    document.getElementById('rf').onclick = function () { renderReport(); };
    document.getElementById('rEmp').onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return; S.reportEmp = b.dataset.e;
      document.querySelectorAll('#rEmp button').forEach(function (x) { x.classList.toggle('active', x === b); });
      drawTasksTable(r);
    };
    drawTasksTable(r);
  }

  function drawTasksTable(r) {
    var emp = S.me.employees.filter(function (e) { return e.key === S.reportEmp; })[0] || S.me.employees[0];
    var list = (r.hisobot.tasks[emp.fullName] || []).slice();
    var curQ = (r.hisobot.current || {}).quarter;
    var qKeys = list.length ? Object.keys(list[0].q) : [];
    var sortKey = function (t) { var v = t.q[curQ]; if (v == null) v = t.year; return v == null ? 9 : v; };
    list.sort(function (a, b) { return sortKey(a) - sortKey(b); });
    var lowN = 0;
    var html = '<table><tr><th>№</th><th class="l">' + tx('task') + '</th>' + qKeys.map(function (q) { return '<th>' + esc(I.lang === 'uz' ? q.replace('-chorak', '-ch') : q.replace(/(\d+)-chorak/, '$1-я ч.')) + '</th>'; }).join('') + '<th>' + tx('year') + '</th><th>✓</th><th>◯</th><th>✗</th></tr>';
    list.forEach(function (t) {
      var low = sortKey(t) < 9 && lowN < 3; if (low) lowN++;
      html += '<tr class="' + (low ? 'low' : '') + '"><td>' + t.no + '</td><td class="l">' + esc(I.name(t.name)) + (t.type === 'Birgalikda' ? ' <small>(' + tx('jointMark') + ')</small>' : '') + '</td>' +
        qKeys.map(function (q) { return '<td class="pct ' + pctCls(t.q[q]) + '">' + pct(t.q[q]) + '</td>'; }).join('') +
        '<td class="pct ' + pctCls(t.year) + '">' + pct(t.year) + '</td><td>' + (t.done || 0) + '</td><td>' + (t.part || 0) + '</td><td>' + (t.fail || 0) + '</td></tr>';
    });
    html += '</table><div class="legend">' + tx('lowLegend') + '</div>';
    document.getElementById('rTasks').innerHTML = html;
  }

  function weeksChart(weeks, names, today) {
    var pts = weeks.filter(function (w) { return w.monday && w.monday <= today; });
    if (!pts.length) return '<div class="notice">' + tx('noData') + '</div>';
    var W = 340, H = 170, L = 30, R = 20, T = 10, B = 28;
    var xs = function (i) { return L + (pts.length === 1 ? (W - L - R) / 2 : i * (W - L - R) / (pts.length - 1)); };
    var ys = function (v) { return T + (1 - v) * (H - T - B); };
    var colors = ['#C21E2D', '#2E8B57', '#E29A95', '#D9A21B'];
    var series = [];
    names.forEach(function (n, k) {
      series.push({ label: n.split(' ')[0] + ': ' + tx('seriesPersonal'), color: colors[k * 2 % 4], dash: '', get: function (w) { return (w.people[n] || {}).personal; } });
      series.push({ label: n.split(' ')[0] + ': ' + tx('seriesJoint'), color: colors[(k * 2 + 1) % 4], dash: '4 3', get: function (w) { return (w.people[n] || {}).joint; } });
    });
    var svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" width="100%">';
    [0, .5, 1].forEach(function (g) { svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + ys(g) + '" y2="' + ys(g) + '" stroke="currentColor" stroke-opacity=".12"/><text x="2" y="' + (ys(g) + 3) + '">' + g * 100 + '%</text>'; });
    pts.forEach(function (w, i) { if (pts.length <= 12 || i % 2 === 0) svg += '<text x="' + xs(i) + '" y="' + (H - 10) + '" text-anchor="middle">' + dm(w.monday) + '</text>'; });
    series.forEach(function (s) {
      var d = '', pen = false;
      pts.forEach(function (w, i) { var v = s.get(w); if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + xs(i).toFixed(1) + ' ' + ys(v).toFixed(1) + ' '; pen = true; });
      if (d) svg += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="2" stroke-dasharray="' + s.dash + '"/>';
      pts.forEach(function (w, i) { var v = s.get(w); if (v != null) svg += '<circle cx="' + xs(i) + '" cy="' + ys(v) + '" r="2.5" fill="' + s.color + '"/>'; });
    });
    svg += '</svg><div class="legend">' + series.map(function (s) {
      return '<span><i style="background:' + s.color + (s.dash ? ';opacity:.7' : '') + '"></i>' + esc(s.label) + '</span>';
    }).join('') + '</div>';
    return svg;
  }

  /* ================================================================== */
  /* KAMERA FARQI                                                       */
  /* ================================================================== */

  function renderCamera() {
    $app.innerHTML = '<div class="notice">' + tx('loading') + '</div>';
    loadReport(true).then(function (r) {
      if (S.tab !== 'camera') return;
      var c = r.camera || {};
      var html = '<h2 class="section">' + tx('cameraDiff') + '</h2><div class="card"><h3>' + esc(I.name(c.task || '')) + '</h3>';
      if (!c.items || !c.items.length) html += '<div class="notice">' + tx('noMismatch') + '</div>';
      else {
        html += '<table><tr><th class="l">' + tx('date') + '</th><th>' + esc((c.a || '').split(' ')[0]) + '</th><th>' + esc((c.b || '').split(' ')[0]) + '</th></tr>' +
          c.items.map(function (it) {
            return '<tr><td class="l">' + dayName(it.date) + ', ' + dmy(it.date) + '</td><td>' + chip(it.a) + '</td><td>' + chip(it.b) + '</td></tr>';
          }).join('') + '</table><div class="legend">' + tx('total') + ': ' + c.items.length + ' ' + tx('days') + '</div>';
      }
      $app.innerHTML = html + '</div>';
    }).catch(function (e) { $app.innerHTML = '<div class="notice warn">' + esc(e.message) + '</div>'; });
  }
  function chip(m) {
    if (m === M.OK) return '<span class="chip ok">✓</span>';
    if (m === M.PART) return '<span class="chip part">◯</span>';
    if (m === M.FAIL) return '<span class="chip fail">✗</span>';
    return '<span class="chip empty">' + tx('empty') + '</span>';
  }

  /* ================================================================== */
  /* ADMIN                                                              */
  /* ================================================================== */

  function renderAdmin() {
    $app.innerHTML = '<div class="notice">' + tx('loading') + '</div>';
    api('adminUsers').then(function (d) { S.admin = d; drawAdmin(); })
      .catch(function (e) { $app.innerHTML = '<div class="notice warn">' + esc(e.message) + '</div>'; });
  }

  function roleOptions(u) {
    var opts = S.admin.employees.map(function (e) { return ['zavuch:' + e.key, e.fullName + ' (' + tx('role_zavuch').toLowerCase() + ')']; });
    opts.push(['viewer:', tx('role_viewer')], ['admin:', tx('role_admin')], ['rad etilgan:', tx('rejected')]);
    var cur = u.role + ':' + (u.role === 'zavuch' ? u.employee : '');
    return opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('');
  }

  function drawAdmin() {
    if (S.tab !== 'admin') return;
    var d = S.admin;
    var pending = d.users.filter(function (u) { return u.role === 'kutilmoqda'; });
    var others = d.users.filter(function (u) { return u.role !== 'kutilmoqda'; });
    var html = '<h2 class="section">' + tx('pendingReq') + '</h2><div class="card">';
    if (!pending.length) html += '<div class="legend">' + tx('noReq') + '</div>';
    pending.forEach(function (u) {
      html += '<div class="user-row" data-id="' + esc(u.id) + '"><div class="u"><b>' + esc(u.name) + '</b> ' + (u.username ? '@' + esc(u.username) : '') + ' <small>ID ' + esc(u.id) + '</small></div>' +
        d.employees.map(function (e) { return '<button class="primary" data-act="approve" data-role="zavuch" data-emp="' + esc(e.key) + '">' + esc(e.key) + '</button>'; }).join('') +
        '<button class="primary" data-act="approve" data-role="viewer">' + tx('role_viewer') + '</button><button data-act="approve" data-role="rad etilgan">' + tx('reject') + '</button></div>';
    });
    html += '</div><h2 class="section">' + tx('users') + '</h2><div class="card">';
    others.forEach(function (u) {
      html += '<div class="user-row" data-id="' + esc(u.id) + '"><div class="u">' + (u.active ? '🟢' : '⚪️') + ' <b>' + esc(u.name) + '</b> ' + (u.username ? '@' + esc(u.username) : '') +
        ' <small>ID ' + esc(u.id) + ' · ' + esc(u.added || '') + '</small></div>' +
        '<select>' + roleOptions(u) + '</select><button class="primary" data-act="save">' + tx('save') + '</button><button data-act="del">' + tx('del') + '</button></div>';
    });
    html += '</div><h2 class="section">' + tx('invites') + '</h2><div class="card">';
    d.invites.forEach(function (it) {
      html += '<div class="inv" data-kind="' + esc(it.kind) + '"><b>' + esc(it.kind === 'viewer' ? tx('role_viewer') : it.label) + '</b> <small>(' + (it.maxUses === 1 ? tx('oneTime') : tx('used') + ' ' + it.uses + '/' + it.maxUses + (it.expires ? ', ' + (I.lang === 'uz' ? esc(it.expires) + ' ' + tx('until') : tx('until') + ' ' + esc(it.expires)) : '')) + ')</small>' +
        '<div class="link">' + (it.link ? esc(it.link) : tx('noLink')) + '</div>' +
        (it.link ? '<button data-act="copy">' + tx('copy') + '</button> <button data-act="share">' + tx('share') + '</button> ' : '') +
        '<button class="primary" data-act="newinv">' + (it.link ? tx('renew') : tx('create')) + '</button> ' +
        (it.link ? '<button data-act="revoke">' + tx('revoke') + '</button>' : '') + '</div>';
    });
    html += '</div><div class="legend">' + tx('adminHint') + '</div>';
    $app.innerHTML = html;
    $app.onclick = adminClick;
  }

  function adminClick(e) {
    if (S.tab !== 'admin') return;
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var act = b.dataset.act, row = b.closest('[data-id]'), inv = b.closest('[data-kind]');
    var busy = function (p) { b.disabled = true; return p.then(function (r) { Object.assign(S.admin, r); drawAdmin(); toast(tx('doneToast')); })
      .catch(function (err) { b.disabled = false; toast(err.message); }); };
    if (act === 'approve') return busy(api('adminSetUser', { id: row.dataset.id, role: b.dataset.role, employee: b.dataset.emp || '' }));
    if (act === 'save') {
      var v = row.querySelector('select').value.split(':');
      return busy(api('adminSetUser', { id: row.dataset.id, role: v[0], employee: v[1] || '' }));
    }
    if (act === 'del') {
      return confirmTg(tx('confirmDel'), function () { busy(api('adminDeleteUser', { id: row.dataset.id })); });
    }
    var it = inv && S.admin.invites.filter(function (x) { return x.kind === inv.dataset.kind; })[0];
    if (act === 'newinv') return busy(api('adminCreateInvite', { kind: inv.dataset.kind }));
    if (act === 'revoke') return busy(api('adminRevokeInvite', { kind: inv.dataset.kind }));
    if (act === 'copy' && it) { (navigator.clipboard ? navigator.clipboard.writeText(it.link) : Promise.reject()).then(function () { toast(tx('copied')); }, function () { toast(it.link); }); }
    if (act === 'share' && it && tg) tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(it.link) + '&text=' + encodeURIComponent(tx('inviteText')));
  }
  function confirmTg(msg, cb) {
    if (tg && tg.showConfirm) tg.showConfirm(msg, function (ok) { if (ok) cb(); });
    else if (window.confirm(msg)) cb();
  }

  boot();
})();
