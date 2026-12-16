/* =========================================================
   2027 KBO FA·샐러리캡 현황판 — app.js
   데이터: data/kbo-2027-fa.json (이 파일만 갱신하면 화면 자동 반영)
   ========================================================= */
(function () {
  'use strict';

  var DATA_URL = 'data/kbo-2027-fa.json';
  var GRADE_RANK = { A: 0, B: 1, C: 2 };
  var CLUB_ORDER = ['KIA', '삼성', 'LG', '한화', '두산', 'KT', 'SSG', 'NC', '롯데', '키움'];

  var state = {
    data: null,
    tab: 'fa',
    club: '전체',
    grade: '전체',
    q: '',
    compGrade: 'A',
    compSalary: null,
    capClub: 'KIA',
    capRows: [],
    teamClub: 'KIA',
    asiaYears: 0,
    asiaAmount: null,
    drawer: null
  };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function num(value) {
    if (value === '' || value == null) return null;
    var n = Number(value);
    return isFinite(n) ? n : null;
  }

  function fmtNum(n) {
    return Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  }

  /* 억 단위 → "2억 5,000만 원" */
  function fmtEok(value) {
    if (value == null || !isFinite(value)) return '—';
    var totalMan = Math.round(value * 10000);
    var eok = Math.floor(totalMan / 10000);
    var man = totalMan % 10000;
    if (eok === 0) return man.toLocaleString('ko-KR') + '만 원';
    if (man === 0) return eok.toLocaleString('ko-KR') + '억 원';
    return eok.toLocaleString('ko-KR') + '억 ' + man.toLocaleString('ko-KR') + '만 원';
  }

  /* 억 단위 → {num:"5억", unit:"원"} 형태 (큰 숫자 표시용) */
  function eokParts(value) {
    var totalMan = Math.round(value * 10000);
    var eok = Math.floor(totalMan / 10000);
    var man = totalMan % 10000;
    if (eok === 0) return { num: man.toLocaleString('ko-KR'), unit: '만 원' };
    if (man === 0) return { num: eok.toLocaleString('ko-KR'), unit: '억 원' };
    return { num: eok.toLocaleString('ko-KR') + '억 ' + man.toLocaleString('ko-KR'), unit: '만 원' };
  }

  /* 만 달러 표기 */
  function fmtDollar(value) {
    if (value == null || !isFinite(value)) return '미정';
    return fmtNum(value) + '만$';
  }

  /* 구단 색 → 카드 틴트·진한 글자색 */
  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6 || /[^0-9a-f]/i.test(h)) return { r: 148, g: 163, b: 189 };
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16)
    };
  }

  /* 구단 색의 상대 휘도 → 유니폼 위 글자색 결정 */
  function relLuminance(c) {
    var f = function (v) {
      v = v / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }

  function onColor(hex) {
    return relLuminance(hexToRgb(hex)) > 0.22 ? '#16211b' : '#fbf8ee';
  }

  function clubVars(hex) {
    var c = hexToRgb(hex);
    var dark = function (v) { return Math.max(0, Math.min(255, Math.round(v * 0.68))); };
    return '--club:' + esc(hex || '#94a3bd') +
      ';--club-on:' + onColor(hex) +
      ';--club-ink:rgb(' + dark(c.r) + ',' + dark(c.g) + ',' + dark(c.b) + ')' +
      ';--club-tint:rgba(' + c.r + ',' + c.g + ',' + c.b + ',0.12)' +
      ';--club-line:rgba(' + c.r + ',' + c.g + ',' + c.b + ',0.24)';
  }

  /* ---------------- 포지션 약자 · 유니폼 배지 ---------------- */

  var POS_ABBR = {
    '포수': '포수', '투수': '투수', '내야수': '내야', '외야수': '외야', '지명타자': '지명',
    '1루수': '내야', '2루수': '내야', '3루수': '내야', '유격수': '내야',
    '외야': '외야', '내야': '내야', '투타': '투수'
  };

  function posAbbr(pos) {
    var key = String(pos || '').trim();
    if (POS_ABBR[key]) return POS_ABBR[key];
    if (!key) return '';
    return key.slice(0, 2);
  }

  /* 투수는 선발/불펜을 데이터 role로 구분하고, 나머지는 포지션 2글자 */
  function badgeLabel(p) {
    if (!p) return '';
    if (p.pos === '투수' && p.role) return p.role;
    return posAbbr(p.pos);
  }

  /* 이름 아래 줄: 투수 · 선발 / 포수 / 내야수 / 외야수 */
  function posLine(p) {
    if (!p) return '';
    if (p.pos === '투수' && p.role) return '투수 · ' + p.role;
    return p.pos || '';
  }

  var JERSEY_PATH = 'M23 8.6c-3.2 0-5.7 1.2-7.6 3.5L6 22.6l6.2 6.2 5.2-4.9v25.4c0 1.9 1.3 3.1 3.2 3.1h21.8c1.9 0 3.2-1.2 3.2-3.1V23.9l5.2 4.9 6.2-6.2-9.4-10.5C45.7 9.8 43.2 8.6 40 8.6z';

  /* 구단 컬러 유니폼 배지 — 얼굴·등번호 대신 포지션 약자(팩트)만 */
  function jerseySvg(hex, abbr, extraClass) {
    var color = hex || '#94a3bd';
    var ink = onColor(color);

    /* 한글은 글자폭이 font-size와 거의 같아 글자 수에 맞춰 줄인다.
       유니폼 가슴 판 폭은 viewBox 64 기준 약 29단위(17.4~46.6). */
    var label = String(abbr || '');
    var n = Array.from(label).length;
    var latin = /^[0-9A-Za-z]+$/.test(label);
    var fs, ls;
    if (!n) { fs = 17; ls = 0.5; }
    else if (latin) { fs = n >= 3 ? 12 : 17; ls = 0.5; }
    else if (n >= 3) { fs = 9.6; ls = -0.2; }
    else { fs = 13.4; ls = 0.3; }
    var baseline = (37 + fs * 0.35).toFixed(2);

    var text = label
      ? '<text x="32" y="' + baseline + '" text-anchor="middle" font-size="' + fs + '" font-weight="900"' +
          ' fill="' + ink + '" stroke="rgba(0,0,0,.16)" stroke-width="1.4" paint-order="stroke"' +
          ' font-family="-apple-system,BlinkMacSystemFont,\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif"' +
          ' letter-spacing="' + ls + '">' + esc(label) + '</text>'
      : '';
    return '<svg class="jersey' + (extraClass ? ' ' + extraClass : '') + '" viewBox="0 0 64 64"' +
        ' aria-hidden="true" focusable="false">' +
      '<path d="' + JERSEY_PATH + '" fill="' + esc(color) + '" stroke="rgba(22,33,27,.38)" stroke-width="1.2"/>' +
      '<path d="M25.6 9.2c1 4 3.2 6.2 6.4 6.2s5.4-2.2 6.4-6.2" fill="#faf8f3" stroke="rgba(22,33,27,.28)" stroke-width="1"/>' +
      '<path d="M12.4 22.4l6 6M51.6 22.4l-6 6M19.4 54h25.2" stroke="rgba(250,248,243,.34)" stroke-width="1.3" fill="none"/>' +
      text +
    '</svg>';
  }

  /* ---------------- boot ---------------- */

  function boot() {
    initTabs();

    fetch(DATA_URL, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.data = data;
        initAll();
      })
      .catch(function (err) {
        showLoadError(err);
      });
  }

  function showLoadError(err) {
    var panel = $('#panel-fa .wrap');
    var box = document.createElement('div');
    box.className = 'load-error';
    box.innerHTML = '<b>데이터를 불러오지 못했습니다.</b><br>' +
      'data/kbo-2027-fa.json 파일을 읽지 못했어요 (' + esc(err && err.message ? err.message : 'unknown') + ').<br>' +
      '로컬에서 파일을 직접 열었다면 브라우저가 fetch를 막습니다. ' +
      '<code>python3 -m http.server</code> 같은 로컬 서버로 열거나 GitHub Pages·Vercel에 올려 주세요.';
    panel.insertBefore(box, panel.firstChild);
    var label = $('#updated-text');
    if (label) label.textContent = '데이터 로드 실패';
  }

  function initAll() {
    var data = state.data;

    $('#updated-text').textContent = data.meta.updatedLabel + ' 업데이트';
    $('#footer-updated').textContent = '데이터 ' + data.meta.updatedLabel + ' · ' + data.meta.note;

    renderOverview();
    renderClubFilters();
    initClubSummary();
    initGradeFilters();
    initSearch();
    initCardJumps();
    initBoardToggles();

    renderFA();
    renderPosting();

    initComp();
    renderCompTable();

    initCap();
    initAsia();
    renderAsiaTable();
    initTeamCap();

    applyHash();
  }

  /* ---------------- tabs ---------------- */

  function initTabs() {
    var tabs = $$('.tab');

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        switchTab(tab.getAttribute('data-tab'));
      });
      tab.addEventListener('keydown', function (e) {
        var idx = tabs.indexOf(tab);
        var next = null;
        if (e.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          next.focus();
          switchTab(next.getAttribute('data-tab'));
        }
      });
    });

    window.addEventListener('hashchange', applyHash);
  }

  function switchTab(name, opts) {
    if (!name) return;
    var prevTab = state.tab;
    var isUserSwitch = !(opts && opts.silent) && prevTab !== name;
    state.tab = name;

    $$('.tab').forEach(function (tab) {
      var on = tab.getAttribute('data-tab') === name;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.tabIndex = on ? 0 : -1;
    });

    $$('.panel').forEach(function (panel) {
      var on = panel.id === 'panel-' + name;
      panel.classList.toggle('is-active', on);
      if (on) panel.removeAttribute('hidden');
      else panel.setAttribute('hidden', '');
    });

    if (!(opts && opts.silent)) {
      if (history.replaceState) history.replaceState(null, '', '#' + name);
      else location.hash = name;
      var main = $('#main');
      if (main && main.getBoundingClientRect().top < -20) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }

    if (isUserSwitch && typeof gtag === 'function') {
      try {
        gtag('event', 'tab_switch', { tab_name: name, tab_from: prevTab || '' });
      } catch (e) { /* 애널리틱스 오류가 화면 동작에 영향 주지 않도록 */ }
    }
  }

  function applyHash() {
    var name = (location.hash || '').replace('#', '');
    if (['fa', 'comp', 'cap', 'team'].indexOf(name) >= 0) switchTab(name, { silent: true });
  }

  /* ---------------- overview board (전체 현황 요약) ---------------- */

  function overviewData() {
    var players = state.data.players;
    var total = players.length;
    var signed = players.filter(function (p) { return p.status === '계약 완료'; }).length;
    var remain = total - signed;
    var watch = players.filter(function (p) { return p.watch; }).length;

    var remainGrades = { A: 0, B: 0, C: 0 };
    var clubs = {};
    var order = CLUB_ORDER.slice();
    CLUB_ORDER.forEach(function (club) {
      clubs[club] = { total: 0, signed: 0, remain: 0, A: 0, B: 0, C: 0 };
    });

    players.forEach(function (p) {
      var isSigned = p.status === '계약 완료';
      if (!isSigned && remainGrades[p.grade] != null) remainGrades[p.grade] += 1;

      var c = clubs[p.club];
      if (!c) {
        /* 구단 목록에 없는 새 구단이 데이터에 생겨도 빠지지 않게 */
        c = clubs[p.club] = { total: 0, signed: 0, remain: 0, A: 0, B: 0, C: 0 };
        order.push(p.club);
      }
      c.total += 1;
      if (isSigned) c.signed += 1;
      else {
        c.remain += 1;
        if (c[p.grade] != null) c[p.grade] += 1;
      }
    });

    return {
      total: total,
      signed: signed,
      remain: remain,
      watch: watch,
      pct: total ? Math.round((signed / total) * 100) : 0,
      remainGrades: remainGrades,
      clubs: clubs,
      order: order
    };
  }

  function renderOverview() {
    var ov = overviewData();

    $('#ov-total').innerHTML = ov.total + '<small>명</small>';
    $('#ov-signed').innerHTML = ov.signed + '<small>명</small>';
    $('#ov-remain').innerHTML = ov.remain + '<small>명</small>';

    $('#ov-bar-fill').style.width = ov.pct + '%';
    $('#ov-barcap').innerHTML = '계약 완료율 <b>' + ov.pct + '%</b> · ★ 관심 선수 ' +
      ov.watch + '명 추적';

    $('#ov-grades').innerHTML = ['A', 'B', 'C'].map(function (g) {
      var n = ov.remainGrades[g];
      var share = ov.remain ? Math.round((n / ov.remain) * 100) : 0;
      return '<div class="g-row g-' + g.toLowerCase() + '" title="' +
          esc(g + '등급 잔여 ' + n + '명 (' + share + '%)') + '">' +
        '<span class="g-tag">' + g + '</span>' +
        '<span class="g-num">' + n + '<small>명</small></span>' +
        '<span class="g-bar"><i style="width:' + share + '%"></i></span>' +
        '<span class="g-pct">' + share + '%</span></div>';
    }).join('');

    $('#club-summary').innerHTML = ov.order.map(function (club) {
      var c = ov.clubs[club];
      var color = (state.data.clubColors && state.data.clubColors[club]) || '#94a3bd';
      var active = state.club === club;

      var body;
      if (c.total === 0) {
        body = '<span class="cc-mid">현황판 기준 FA 대상 없음</span>';
      } else {
        body = '<span class="cc-mid">전체 <b>' + c.total + '</b> · 완료 <b>' + c.signed + '</b></span>' +
          (c.remain === 0
            ? '<span class="cc-grades"><span class="cc-done">전원 계약 완료</span></span>'
            : '<span class="cc-grades">' +
                ['A', 'B', 'C'].map(function (g) {
                  return '<span class="cc-g g-' + g.toLowerCase() + '">' + g + ' ' + c[g] + '</span>';
                }).join('') +
              '</span>');
      }

      return '<button type="button" class="club-card' + (c.total === 0 ? ' is-zero' : '') +
        (active ? ' is-active' : '') + '" data-club="' + esc(club) + '"' +
        ' aria-pressed="' + (active ? 'true' : 'false') + '"' +
        ' title="' + esc(club) + ' 선수 목록 보기"' +
        ' style="' + clubVars(color) + '">' +
        '<span class="cc-top"><span class="cc-name">' + esc(club) + '</span>' +
          '<span class="cc-remain">잔여 <b>' + c.remain + '</b></span></span>' +
        body +
        '</button>';
    }).join('');

    renderSummaryDrawers();
  }

  /* ---------------- 전광판 아래 요약 명단 (계약 완료 / 미계약) ---------------- */

  function sortForSummary(list, mode) {
    return list.slice().sort(function (a, b) {
      if (mode === 'signed') {
        var ta = a.contract && a.contract.total != null ? a.contract.total : -1;
        var tb = b.contract && b.contract.total != null ? b.contract.total : -1;
        if (ta !== tb) return tb - ta;
      }
      var ca = CLUB_ORDER.indexOf(a.club), cb = CLUB_ORDER.indexOf(b.club);
      if (ca !== cb) return (ca < 0 ? 99 : ca) - (cb < 0 ? 99 : cb);
      if (GRADE_RANK[a.grade] !== GRADE_RANK[b.grade]) return GRADE_RANK[a.grade] - GRADE_RANK[b.grade];
      return a.name.localeCompare(b.name, 'ko');
    });
  }

  function summaryRow(p, mode) {
    var color = (state.data.clubColors && state.data.clubColors[p.club]) || '#94a3bd';
    var result;

    if (mode === 'signed') {
      var c = p.contract || {};
      var extra = [];
      if (c.guaranteed != null) extra.push('보장 ' + fmtNum(c.guaranteed) + '억');
      if (c.option != null) extra.push('옵션 ' + fmtNum(c.option) + '억');
      result = '<span class="sl-res">' +
        '<b>' + esc(c.years || '계약') + ' · ' + (c.total != null ? fmtNum(c.total) + '억' : '금액 미공개') + '</b>' +
        (extra.length ? esc(extra.join(' · ')) : '') +
        (p.date ? '<span class="date">' + esc(p.date) + '</span>' : '') +
        '</span>';
    } else {
      result = '<span class="sl-res nego">' +
        '<b>' + esc(p.status) + '</b>' +
        (p.date ? '<span class="date">' + esc(p.date) + '</span>' : '') +
        esc(p.note || '') +
        '</span>';
    }

    return '<li class="sum-row" style="--club:' + esc(color) + '">' +
      '<button type="button" class="sum-btn" data-player="' + esc(p.id) + '"' +
      ' aria-label="' + esc(p.name) + ' 카드로 이동">' +
        '<span class="sl-player">' + jerseySvg(color, '', 'sl-jersey') +
          '<span class="sl-name"><b>' + esc(p.name) + '</b></span></span>' +
        '<span class="sl-team"><span class="dot"></span>' + esc(p.club) +
          '<span class="sep">·</span><span class="g-chip g-' + esc(p.grade) + '">' + esc(p.grade) + '</span>' +
          '<span class="sep">·</span><span class="pos">' + esc(p.pos) + '</span></span>' +
        result +
      '</button></li>';
  }

  function renderSummaryDrawers() {
    var all = state.data.players;
    var signed = sortForSummary(all.filter(function (p) { return p.status === '계약 완료'; }), 'signed');
    var nego = sortForSummary(all.filter(function (p) { return p.status !== '계약 완료'; }), 'nego');

    function block(list, mode) {
      var head = '<div class="sum-head" aria-hidden="true"><span>선수</span>' +
        '<span>구단 · 등급 · 포지션</span><span>계약 결과 / 협상 상황</span></div>';
      var rows = list.length
        ? '<ul class="sum-list">' + list.map(function (p) { return summaryRow(p, mode); }).join('') + '</ul>'
        : '<p class="empty">해당하는 선수가 없습니다.</p>';
      return head + rows;
    }

    $('#drawer-signed').innerHTML = block(signed, 'signed');
    $('#drawer-nego').innerHTML = block(nego, 'nego');

    var total = signed.reduce(function (acc, p) {
      return acc + (p.contract && p.contract.total != null ? p.contract.total : 0);
    }, 0);
    var avg = signed.length ? Math.round((total / signed.length) * 10) / 10 : 0;
    $('#drawer-signed').setAttribute('data-foot',
      '계약 완료 ' + signed.length + '명 · 계약 총액 ' + fmtNum(total) + '억 · 1인당 평균 ' + fmtNum(avg) + '억');

    var g = { A: 0, B: 0, C: 0 };
    nego.forEach(function (p) { if (g[p.grade] != null) g[p.grade] += 1; });
    $('#drawer-nego').setAttribute('data-foot',
      '미계약 ' + nego.length + '명 · A ' + g.A + ' / B ' + g.B + ' / C ' + g.C + ' · 전원 원소속 구단과 협상 중');
  }

  function initBoardToggles() {
    $$('.board-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var which = btn.getAttribute('data-target');
        openDrawer(state.drawer === which ? null : which);
      });
    });

    document.addEventListener('click', function (e) {
      var row = e.target.closest('button[data-player]');
      if (!row) return;
      focusPlayer(row.getAttribute('data-player'));
    });
  }

  function openDrawer(which) {
    state.drawer = which || null;
    var on = !!which;

    $('#drawer').hidden = !on;
    if (on) {
      $('#drawer-signed').hidden = which !== 'signed';
      $('#drawer-nego').hidden = which !== 'nego';
      $('#drawer-title').textContent = which === 'signed' ? '계약 완료 명단' : '미계약 협상 명단';
      var body = which === 'signed' ? $('#drawer-signed') : $('#drawer-nego');
      $('#drawer-foot').textContent = body.getAttribute('data-foot') || '';
    }

    $$('.board-toggle').forEach(function (btn) {
      var active = btn.getAttribute('data-target') === which;
      btn.classList.toggle('is-open', active);
      btn.setAttribute('aria-expanded', active ? 'true' : 'false');
      var foot = btn.querySelector('.bt-foot');
      if (foot) foot.textContent = active ? '명단 접기' : '명단 펼치기';
    });
  }

  /* 명단에서 선수를 누르면 필터를 초기화하고 해당 카드로 이동 */
  function focusPlayer(id) {
    if (!id) return;

    if (state.club !== '전체' || state.grade !== '전체' || state.q) {
      state.club = '전체';
      state.grade = '전체';
      state.q = '';
      $('#search').value = '';
      $$('#club-filters .chip').forEach(function (c) {
        var on = c.getAttribute('data-club') === '전체';
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      $$('#grade-filters .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-grade') === '전체');
      });
      $$('#club-summary .club-card').forEach(function (c) {
        var on = c.getAttribute('data-club') === '전체';
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      renderFA();
    }

    var card = $$('.player-card').filter(function (el) {
      return el.getAttribute('data-id') === id;
    })[0];
    if (!card) return;

    card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    card.classList.remove('is-flash');
    void card.offsetWidth;
    card.classList.add('is-flash');
    setTimeout(function () { card.classList.remove('is-flash'); }, 1800);
  }

  function initClubSummary() {
    $('#club-summary').addEventListener('click', function (e) {
      var card = e.target.closest('button[data-club]');
      if (!card) return;
      setClub(card.getAttribute('data-club'));
    });
  }

  /* 필터 상태를 칩·구단 카드 양쪽에 반영 */
  function setClub(club) {
    state.club = club;

    $$('#club-filters .chip').forEach(function (c) {
      var on = c.getAttribute('data-club') === club;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    $$('#club-summary .club-card').forEach(function (c) {
      var on = c.getAttribute('data-club') === club;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    renderFA();
  }

  /* ---------------- FA board ---------------- */

  function renderClubFilters() {
    var players = state.data.players;
    var counts = {};
    players.forEach(function (p) { counts[p.club] = (counts[p.club] || 0) + 1; });

    var clubs = Object.keys(counts).sort(function (a, b) {
      return CLUB_ORDER.indexOf(a) - CLUB_ORDER.indexOf(b);
    });

    var html = chipHtml('전체', null, state.club === '전체');
    clubs.forEach(function (club) {
      html += chipHtml(club, state.data.clubColors[club], state.club === club);
    });
    $('#club-filters').innerHTML = html;

    $('#club-filters').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-club]');
      if (!btn) return;
      setClub(btn.getAttribute('data-club'));
    });
  }

  function chipHtml(label, color, active) {
    var dot = color
      ? '<span class="chip-dot" style="--c:' + esc(color) + '"></span>'
      : '';
    return '<button type="button" class="chip' + (active ? ' is-active' : '') +
      '" data-club="' + esc(label) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
      dot + esc(label) + '</button>';
  }

  function initGradeFilters() {
    $('#grade-filters').addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-grade]');
      if (!btn) return;
      state.grade = btn.getAttribute('data-grade');
      $$('#grade-filters .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b === btn);
      });
      renderFA();
    });
  }

  function initSearch() {
    $('#search').addEventListener('input', function (e) {
      state.q = e.target.value.trim();
      renderFA();
    });
  }

  function initCardJumps() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-jump-grade]');
      if (!btn) return;
      var grade = btn.getAttribute('data-jump-grade');
      var salary = btn.getAttribute('data-jump-salary');

      state.compGrade = grade;
      $$('#comp-grade .seg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-comp-grade') === grade);
      });

      if (salary !== '') {
        state.compSalary = Number(salary);
        $('#comp-salary').value = salary;
        var pid = btn.getAttribute('data-jump-id') || '';
        var known = pid && $$('#comp-player option').some(function (o) { return o.value === pid; });
        $('#comp-player').value = known ? pid : '';
      } else {
        state.compSalary = null;
        $('#comp-salary').value = '';
        $('#comp-player').value = '';
      }

      renderComp();
      switchTab('comp');
    });
  }

  function filteredPlayers() {
    var q = state.q.toLowerCase();
    return state.data.players.filter(function (p) {
      if (state.club !== '전체' && p.club !== state.club) return false;
      if (state.grade !== '전체' && p.grade !== state.grade) return false;
      if (q && p.name.toLowerCase().indexOf(q) === -1) return false;
      return true;
    }).sort(function (a, b) {
      if (a.watch !== b.watch) return a.watch ? -1 : 1;
      var ca = CLUB_ORDER.indexOf(a.club), cb = CLUB_ORDER.indexOf(b.club);
      if (ca !== cb) return (ca < 0 ? 99 : ca) - (cb < 0 ? 99 : cb);
      if (GRADE_RANK[a.grade] !== GRADE_RANK[b.grade]) return GRADE_RANK[a.grade] - GRADE_RANK[b.grade];
      return a.name.localeCompare(b.name, 'ko');
    });
  }

  function renderFA() {
    if (!state.data) return;

    var list = filteredPlayers();
    var signed = list.filter(function (p) { return p.status === '계약 완료'; });
    var nego = list.filter(function (p) { return p.status !== '계약 완료'; });

    $('#cards-signed').innerHTML = signed.map(playerCard).join('');
    $('#cards-nego').innerHTML = nego.map(playerCard).join('');
    $('#count-signed').textContent = signed.length;
    $('#count-nego').textContent = nego.length;
    $('#empty-nego').hidden = nego.length !== 0;

    var cond = [];
    if (state.club !== '전체') cond.push(state.club);
    if (state.grade !== '전체') cond.push(state.grade + '등급');
    if (state.q) cond.push('“' + esc(state.q) + '”');

    $('#fa-summary').innerHTML = '전체 ' + state.data.players.length + '명 중 <strong>' +
      list.length + '명</strong> 표시' +
      (cond.length ? ' · ' + cond.join(' · ') : '') +
      ' · 계약 완료 ' + signed.length + '명 / 협상 중 ' + nego.length + '명';

    renderNonFA();
  }

  function renderNonFA() {
    var sec = $('#section-nonfa');
    if (!sec) return;
    var list = (state.data && state.data.nonFaMultiYear) ? state.data.nonFaMultiYear : [];
    if (!list.length || state.grade !== '전체') {
      sec.hidden = true;
      return;
    }
    var q = state.q.trim().toLowerCase();
    var filtered = list.filter(function (p) {
      if (state.club !== '전체' && p.club !== state.club) return false;
      if (q && (p.name + p.club + p.pos + (p.note || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    if (!filtered.length) {
      sec.hidden = true;
      return;
    }
    sec.hidden = false;
    $('#count-nonfa').textContent = filtered.length;
    $('#cards-nonfa').innerHTML = filtered.map(nonFaCard).join('');
  }

  function nonFaCard(p) {
    var color = state.data.clubColors[p.club] || '#94a3bd';
    var abbr = badgeLabel(p);
    var contract = '';
    if (p.contract) {
      var extra = [];
      if (p.contract.guaranteed != null) extra.push('연봉 ' + p.contract.guaranteed.toLocaleString('ko-KR') + '억');
      if (p.contract.option != null) extra.push('인센티브 ' + p.contract.option.toLocaleString('ko-KR') + '억');
      contract = '<div class="pc-contract"><b>' + esc(p.contract.years) + ' · ' +
        p.contract.total.toLocaleString('ko-KR') + '억</b>' +
        (extra.length ? '<span>' + esc(extra.join(' · ')) + '</span>' : '') + '</div>';
    }
    var links = '';
    if (p.press) {
      links += '<a class="card-press" href="' + esc(p.press.url) + '" target="_blank" rel="noopener noreferrer"' +
        ' title="' + esc(p.press.title) + '">관련 보도 · ' + esc(p.press.source) + ' <span aria-hidden="true">↗</span></a>';
      links = '<div class="pc-links">' + links + '</div>';
    }
    return '<article class="player-card" data-id="' + esc(p.id) + '" style="' + clubVars(color) + '">' +
      '<header class="pc-head">' +
        '<span class="pc-club">' + esc(p.club) + '</span>' +
        '<span class="grade-plate grade-nonfa" title="비FA 다년계약">비FA</span>' +
      '</header>' +
      '<div class="pc-body">' +
        '<div class="pc-top">' +
          jerseySvg(color, abbr) +
          '<div class="pc-ident">' +
            '<h4 class="pc-name">' + esc(p.name) + '</h4>' +
            '<p class="pc-pos">' + esc(posLine(p)) + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="pc-status"><span class="status-chip is-signed">' + esc(p.status) + '</span>' +
        (p.date ? '<span class="pc-date">' + esc(p.date) + ' 기준</span>' : '') + '</div>' +
        '<p class="pc-note">' + esc(p.note) + '</p>' +
        contract + links +
      '</div>' +
      '</article>';
  }

  function playerCard(p) {
    var color = state.data.clubColors[p.club] || '#94a3bd';
    var abbr = badgeLabel(p);

    var contract = '';
    if (p.contract) {
      var extra = [];
      if (p.contract.guaranteed != null) extra.push('보장 ' + p.contract.guaranteed.toLocaleString('ko-KR') + '억');
      if (p.contract.option != null) extra.push('옵션 ' + p.contract.option.toLocaleString('ko-KR') + '억');
      contract = '<div class="pc-contract"><b>' + esc(p.contract.years) + ' · ' +
        p.contract.total.toLocaleString('ko-KR') + '억</b>' +
        (extra.length ? '<span>' + esc(extra.join(' · ')) + '</span>' : '') + '</div>';
    }

    var jump = '';
    if (p.status !== '계약 완료' && p.salary2026 != null) {
      jump = '<button type="button" class="card-link" data-jump-grade="' + esc(p.grade) +
        '" data-jump-salary="' + p.salary2026 +
        '" data-jump-id="' + esc(p.id) + '">이 선수 연봉으로 보상금 계산 →</button>';
    }

    /* 블로그 상세 글이 있으면 메인 버튼, 없으면 기사만 */
    var links = '';
    if (p.blog) {
      links += '<a class="card-cta" href="' + esc(p.blog.url) + '" target="_blank" rel="noopener noreferrer"' +
        ' title="' + esc(p.blog.title) + '">블로그 상세 분석 보기 <span aria-hidden="true">↗</span></a>';
    }
    if (p.press) {
      links += '<a class="card-press" href="' + esc(p.press.url) + '" target="_blank" rel="noopener noreferrer"' +
        ' title="' + esc(p.press.title) + '">관련 보도 · ' + esc(p.press.source) + ' <span aria-hidden="true">↗</span></a>';
    }
    if (links) links = '<div class="pc-links">' + links + '</div>';

    return '<article class="player-card' + (p.watch ? ' is-watch' : '') + '"' +
        ' data-id="' + esc(p.id) + '" style="' + clubVars(color) + '">' +
      '<header class="pc-head">' +
        '<span class="pc-club">' + esc(p.club) + '</span>' +
        (p.watch ? '<span class="watch-star">★ 관심</span>' : '') +
        '<span class="grade-plate grade-' + esc(p.grade) + '" title="' + esc(p.grade) + '등급">' +
          esc(p.grade) + '</span>' +
      '</header>' +
      '<div class="pc-body">' +
        '<div class="pc-top">' +
          jerseySvg(color, abbr) +
          '<div class="pc-ident">' +
            '<h4 class="pc-name">' + esc(p.name) + '</h4>' +
            '<p class="pc-pos">' + esc(posLine(p)) + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="pc-status"><span class="status-chip ' +
          (p.status === '계약 완료' ? 'is-signed' : 'is-nego') + '">' + esc(p.status) + '</span>' +
        (p.date ? '<span class="pc-date">' + esc(p.date) + ' 기준</span>' : '') + '</div>' +
        '<p class="pc-note">' + esc(p.note) + '</p>' +
        (p.rumor ? '<span class="rumor">보도 · ' + esc(p.rumor) + '</span>' : '') +
        (p.salary2026 != null ? '<p class="pc-salary">2026 연봉 <b>' + fmtEok(p.salary2026) + '</b></p>' : '') +
        contract + jump + links +
      '</div>' +
      '</article>';
  }

  function renderPosting() {
    var post = state.data.posting;
    if (!post) { $('#posting').hidden = true; return; }

    var diff = new Date(post.deadline).getTime() - Date.now();
    var days = Math.ceil(diff / 86400000);
    var dday = days > 0 ? 'D-' + days : (days === 0 ? 'D-DAY' : '마감');
    var color = state.data.clubColors[post.club] || '#94a3bd';

    $('#posting').innerHTML =
      '<div>' +
        '<div class="p-head"><span class="pill pill-posting">포스팅</span>' +
          '<h3>' + esc(post.name) + ' · MLB 포스팅</h3>' +
          '<span class="p-club"><span class="chip-dot" style="--c:' + esc(color) + '"></span> ' + esc(post.club) + '</span>' +
        '</div>' +
        '<p class="p-note">' + esc(post.note) + '</p>' +
        '<p class="p-detail">' + esc(post.detail) + '</p>' +
        (post.blog
          ? '<a class="p-blog" href="' + esc(post.blog.url) + '" target="_blank" rel="noopener noreferrer"' +
            ' title="' + esc(post.blog.title) + '">블로그 상세 분석 보기 <span aria-hidden="true">↗</span></a>'
          : '') +
      '</div>' +
      '<div class="dday"><b>' + esc(dday) + '</b><span>마감 ' + esc(post.deadlineLabel) + '</span></div>';
  }

  /* ---------------- compensation calculator ---------------- */

  function initComp() {
    $$('#comp-grade .seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.compGrade = btn.getAttribute('data-comp-grade');
        $$('#comp-grade .seg-btn').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        $('#comp-player').value = '';
        renderComp();
      });
    });

    $('#comp-salary').addEventListener('input', function (e) {
      var v = num(e.target.value);
      state.compSalary = v != null && v > 0 ? v : null;
      renderComp();
    });

    $$('.quick-chips .chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = Number(chip.getAttribute('data-salary'));
        $('#comp-salary').value = v;
        state.compSalary = v;
        renderComp();
      });
    });

    var select = $('#comp-player');
    var options = state.data.players.filter(function (p) {
      return p.salary2026 != null && p.status !== '계약 완료';
    });
    select.innerHTML = '<option value="">직접 입력</option>' + options.map(function (p) {
      return '<option value="' + esc(p.id) + '" data-grade="' + esc(p.grade) +
        '" data-salary="' + p.salary2026 + '">' +
        esc(p.name) + ' (' + esc(p.club) + '·' + esc(p.grade) + '·' + fmtEok(p.salary2026) + ')</option>';
    }).join('');

    select.addEventListener('change', function () {
      var opt = select.options[select.selectedIndex];
      if (!opt) return;
      var grade = opt.getAttribute('data-grade');
      var salary = opt.getAttribute('data-salary');
      if (grade) {
        state.compGrade = grade;
        $$('#comp-grade .seg-btn').forEach(function (b) {
          b.classList.toggle('is-active', b.getAttribute('data-comp-grade') === grade);
        });
      }
      if (salary) {
        state.compSalary = Number(salary);
        $('#comp-salary').value = salary;
      }
      renderComp();
    });

    renderComp();
  }

  function renderComp() {
    if (!state.data) return;
    var rules = state.data.rules.compensation;
    var g = rules[state.compGrade];

    if (state.compGrade === 'C') {
      $('#comp-rule').textContent = 'C등급 · 전년도 연봉의 150% 현금만. 보상선수는 없습니다.';
    } else {
      $('#comp-rule').textContent = state.compGrade + '등급 · 전년도 연봉의 ' +
        Math.round(g.withPlayer * 100) + '% + 보상선수(보호선수 ' + g.protected + '명 제외) 또는 연봉의 ' +
        Math.round(g.noPlayer * 100) + '% 현금만.';
    }

    var out = $('#comp-output');
    var salary = state.compSalary;

    if (!salary) {
      out.innerHTML = '<div class="comp-empty"><b>' + esc(state.compGrade) + '등급 보상금을 계산해 보세요</b>' +
        '전년도 연봉을 입력하면 현금 보상과 보상선수 조건이 바로 나옵니다.</div>';
      return;
    }

    var html = '';
    if (g.withPlayer != null) {
      var withMoney = salary * g.withPlayer;
      var noMoney = salary * g.noPlayer;
      var diff = noMoney - withMoney;

      html += optionHtml({
        primary: true,
        tag: '방식 1',
        title: '보상선수 + 현금',
        amount: withMoney,
        extra: [
          ['보상선수', '1명 (보호선수 ' + g.protected + '명 제외)'],
          ['현금', '전년도 연봉의 ' + Math.round(g.withPlayer * 100) + '%']
        ]
      });

      html += optionHtml({
        primary: false,
        tag: '방식 2',
        title: '현금만',
        amount: noMoney,
        extra: [
          ['보상선수', '없음'],
          ['현금', '전년도 연봉의 ' + Math.round(g.noPlayer * 100) + '%']
        ]
      });

      html += '<div class="diff-line">보상선수를 주지 않으면 현금이 <b>' + fmtEok(diff) + '</b> 늘어납니다.</div>';
      html += '<p class="mini-note">어느 방식을 택할지는 보상을 받는 원소속 구단이 정합니다(보상선수 명단 제시 후 3일 이내).</p>';
    } else {
      var cMoney = salary * g.noPlayer;
      html += optionHtml({
        primary: true,
        tag: 'C등급',
        title: '현금 보상만',
        amount: cMoney,
        extra: [
          ['보상선수', '없음'],
          ['현금', '전년도 연봉의 ' + Math.round(g.noPlayer * 100) + '%']
        ]
      });
      html += '<p class="mini-note">C등급은 보상선수 없이 보상금만 지급합니다. 만 35세 이상 신규 FA도 같은 기준이 적용됩니다.</p>';
    }

    html += '<p class="mini-note" style="margin-top:10px">보상금은 영입 구단이 원소속 구단에 지급하며, 전년도 연봉 기준입니다. 새 계약의 연봉·옵션과는 별개로 계산됩니다.</p>';
    out.innerHTML = html;
  }

  function optionHtml(o) {
    var parts = eokParts(o.amount);
    return '<div class="option' + (o.primary ? ' primary' : '') + '">' +
      '<div class="option-head"><span class="option-tag">' + esc(o.tag) + '</span></div>' +
      '<p class="option-title">' + esc(o.title) + '</p>' +
      '<p class="option-amount">' + parts.num + '<span class="unit">' + parts.unit + '</span></p>' +
      o.extra.map(function (row) {
        return '<p class="option-extra"><span class="k">' + esc(row[0]) + '</span><span class="v">' + esc(row[1]) + '</span></p>';
      }).join('') +
      '</div>';
  }

  function renderCompTable() {
    var rules = state.data.rules.compensation;
    var tbody = $('#comp-table tbody');
    tbody.innerHTML = ['A', 'B', 'C'].map(function (g) {
      var r = rules[g];
      var withPlayer = r.withPlayer != null
        ? Math.round(r.withPlayer * 100) + '% + 보상선수 1명'
        : '—';
      var noPlayer = Math.round(r.noPlayer * 100) + '%';
      var prot = r.protected != null ? r.protected + '명' : '—';
      return '<tr><td><span class="grade grade-' + g + '">' + g + '</span></td>' +
        '<td>' + withPlayer + '</td><td>' + noPlayer + '</td><td>' + prot + '</td></tr>';
    }).join('');
  }

  /* ---------------- foreign salary cap ---------------- */

  function initCap() {
    var select = $('#cap-club');
    select.innerHTML = state.data.foreignClubs.map(function (c) {
      return '<option value="' + esc(c.club) + '">' + esc(c.club) + '</option>';
    }).join('') + '<option value="__custom">직접 입력</option>';

    select.addEventListener('change', function () {
      state.capClub = select.value;
      if (select.value === '__custom') {
        loadRows([
          { name: '', amount: null, renew: 0 },
          { name: '', amount: null, renew: 0 },
          { name: '', amount: null, renew: 0 }
        ], '');
      } else {
        var preset = state.data.foreignClubs.filter(function (c) { return c.club === select.value; })[0];
        loadRows(preset.players.map(function (p) {
          return { name: p.name, amount: p.amount, renew: p.renew, status: p.status };
        }), preset.note);
      }
      renderCapSummary();
    });

    $('#cap-rows').addEventListener('input', onCapInput);
    $('#cap-rows').addEventListener('change', onCapInput);

    var preset = state.data.foreignClubs.filter(function (c) { return c.club === state.capClub; })[0];
    loadRows(preset.players.map(function (p) {
      return { name: p.name, amount: p.amount, renew: p.renew, status: p.status };
    }), preset.note);
    renderCapSummary();
  }

  function loadRows(rows, note) {
    state.capRows = rows;
    $('#cap-club-note').textContent = note || '선수 이름·총액·재계약 연차를 직접 입력하세요.';

    var options = state.data.rules.foreignCap.maxRenewalYears;
    var renewSelect = function (value) {
      var html = '';
      for (var i = 0; i <= options; i++) {
        var label = i === 0 ? '신규' : i + '년차 (+' + (i * 10) + ')';
        html += '<option value="' + i + '"' + (value === i ? ' selected' : '') + '>' + label + '</option>';
      }
      return html;
    };

    $('#cap-rows').innerHTML =
      '<div class="roster-head"><span>선수</span><span>총액(만 달러)</span><span>재계약 연차</span></div>' +
      rows.map(function (row, i) {
        return '<div class="roster-row" data-index="' + i + '">' +
          '<input class="name" type="text" value="' + esc(row.name) + '" placeholder="선수 ' + (i + 1) + '" aria-label="선수 ' + (i + 1) + ' 이름">' +
          '<input class="amount" type="number" min="0" max="500" step="0.5" inputmode="decimal" value="' +
            (row.amount == null ? '' : row.amount) + '" placeholder="총액(만$)" aria-label="선수 ' + (i + 1) + ' 총액(만 달러)">' +
          '<select class="renew" aria-label="선수 ' + (i + 1) + ' 재계약 연차">' + renewSelect(row.renew) + '</select>' +
          '</div>';
      }).join('');

  }

  function onCapInput(e) {
    var rowEl = e.target.closest('.roster-row');
    if (!rowEl) return;
    var i = Number(rowEl.getAttribute('data-index'));
    var row = state.capRows[i];
    if (!row) return;

    if (e.target.classList.contains('name')) row.name = e.target.value;
    if (e.target.classList.contains('amount')) {
      var v = num(e.target.value);
      row.amount = v != null && v >= 0 ? v : null;
    }
    if (e.target.classList.contains('renew')) row.renew = Number(e.target.value);

    renderCapSummary();
  }

  function renderCapSummary() {
    var rules = state.data.rules.foreignCap;
    var base = rules.base;
    var step = rules.renewalStep;

    var renewSum = state.capRows.reduce(function (acc, r) { return acc + (Number(r.renew) || 0); }, 0);
    var cap = base + step * renewSum;
    var known = state.capRows.filter(function (r) { return r.amount != null; });
    var total = state.capRows.reduce(function (acc, r) { return acc + (r.amount || 0); }, 0);
    var anyUnknown = state.capRows.some(function (r) { return r.amount == null; });

    var remain = cap - total;
    var over = total > cap;
    var excess = Math.max(0, total - cap);
    var fine = excess * rules.penalty[0];

    var pct = cap > 0 ? Math.min(100, (total / cap) * 100) : 0;

    var html = '<h3>샐러리캡 계산 결과</h3>' +
      '<div class="cap-big"><span class="value">' + fmtNum(total) + '</span>' +
      '<span class="unit">만 달러 사용</span>' +
      '<span class="cap-sub">상한 ' + fmtNum(cap) + '만$</span></div>' +
      '<span class="status-badge ' + (over ? 'status-over' : 'status-ok') + '">' +
        (over ? '한도 초과 ' + fmtNum(excess) + '만$' : '한도 내 · 여유 ' + fmtNum(remain) + '만$') +
      '</span>' +
      '<div class="gauge"><div class="gauge-fill' + (over ? ' over' : '') + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '<div class="gauge-labels"><span>0</span><span>상한 ' + fmtNum(cap) + '만$</span></div>' +
      '<dl class="kv-grid">' +
        '<div class="kv"><dt>기본 한도</dt><dd>' + base + '<small>만$</small></dd></div>' +
        '<div class="kv"><dt>재계약 가산</dt><dd>' + (step * renewSum) + '<small>만$</small></dd></div>' +
        '<div class="kv"><dt>적용 상한</dt><dd>' + fmtNum(cap) + '<small>만$</small></dd></div>' +
        '<div class="kv"><dt>3인 합계</dt><dd>' + fmtNum(total) + '<small>만$</small></dd></div>' +
      '</dl>';

    if (!over && known.length > 0) {
      html += '<div class="fine-line"><span class="k">남은 여유 (3인 기준)</span><span class="v">' +
        fmtNum(remain) + '만$</span></div>' +
        '<div class="fine-line"><span class="k">한 명당 평균 여유</span><span class="v">' +
        fmtNum(Math.round((remain / 3) * 10) / 10) + '만$</span></div>';
    }

    if (over) {
      html += '<div class="penalty"><b>제재금 1회 기준 ' + fmtNum(fine) + '만$</b> (초과분의 ' +
        Math.round(rules.penalty[0] * 100) + '%)' +
        '<ul>' +
          '<li>1회 초과: 초과분의 ' + Math.round(rules.penalty[0] * 100) + '% 제재금</li>' +
          '<li>2회 연속: 초과분의 ' + Math.round(rules.penalty[1] * 100) + '% + 다음해 2라운드 지명권 9단계 하락</li>' +
          '<li>3회 이상: 초과분의 ' + Math.round(rules.penalty[2] * 100) + '% + 지명권 9단계 하락</li>' +
        '</ul></div>';
    }

    if (anyUnknown) {
      html += '<p class="hint" style="margin-top:12px">금액이 비어 있는 선수는 0으로 계산했습니다. 실제 계약 총액을 넣으면 결과가 바뀝니다.</p>';
    }

    html += '<p class="hint" style="margin-top:10px">아시아쿼터 선수는 이 3인 한도에 포함되지 않고 별도 규정이 적용됩니다.</p>';

    $('#cap-summary').innerHTML = html;
  }

  /* ---------------- team competitive balance (경쟁균형세) ---------------- */

  function initTeamCap() {
    var rules = state.data.rules.competitiveBalance;
    var rows = state.data.teamPayroll || [];
    if (!rules || !rows.length) {
      $('#panel-team').hidden = true;
      return;
    }

    $('#team-rule').textContent = rules.season + '시즌 상한 ' + fmtEok(rules.cap) +
      ' · 하한 ' + fmtEok(rules.floor) + '. 초과 시 야구발전기금 1회 ' +
      Math.round(rules.penalty[0] * 100) + '% · 2회 연속 ' + Math.round(rules.penalty[1] * 100) +
      '% · 3회 연속 ' + Math.round(rules.penalty[2] * 100) + '%(지명권 9단계 하락). 신규 다년계약은 총액÷연수로 반영합니다.';

    var select = $('#team-club');
    select.innerHTML = rows.map(function (r) {
      return '<option value="' + esc(r.club) + '">' + esc(r.club) + '</option>';
    }).join('');

    state.teamClub = rows[0].club;
    select.value = state.teamClub;
    applyTeamClub(state.teamClub);

    select.addEventListener('change', function () {
      state.teamClub = select.value;
      applyTeamClub(select.value);
    });

    ['#team-base', '#team-fa-total', '#team-fa-years', '#team-exempt'].forEach(function (sel) {
      var el = $(sel);
      if (el) el.addEventListener('input', renderTeamCap);
    });

    renderTeamTable();
    renderTeamCap();
  }

  function teamPayrollRow(club) {
    return (state.data.teamPayroll || []).filter(function (r) { return r.club === club; })[0] || null;
  }

  function applyTeamClub(club) {
    var row = teamPayrollRow(club);
    if (!row) return;
    $('#team-base').value = row.total2025 != null ? row.total2025 : '';
    $('#team-club-note').textContent = row.note || '';
    renderTeamCap();
  }

  function fmtEok2(value) {
    if (value == null || !isFinite(value)) return '—';
    return (Math.round(value * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }) + '억';
  }

  function renderTeamCap() {
    var rules = state.data.rules.competitiveBalance;
    if (!rules || !$('#team-summary')) return;

    var cap = rules.cap;
    var floor = rules.floor;
    var base = num($('#team-base').value);
    var faTotal = num($('#team-fa-total').value);
    var faYears = num($('#team-fa-years').value);
    var exempt = num($('#team-exempt').value);

    if (base == null) base = 0;
    if (exempt == null) exempt = 0;

    var years = faYears && faYears > 0 ? faYears : 1;
    var perYear = null;
    if (faTotal != null && faTotal > 0) perYear = faTotal / years;

    var exemptCut = exempt > 0 ? exempt * (rules.exemptRatio || 0.5) : 0;
    var applied = base + (perYear || 0) - exemptCut;

    var over = applied > cap;
    var excess = Math.max(0, applied - cap);
    var remain = cap - applied;
    var under = applied < floor;
    var short = Math.max(0, floor - applied);
    var pct = cap > 0 ? Math.min(100, (applied / cap) * 100) : 0;

    var html = '<h3>경쟁균형세 계산 결과</h3>' +
      '<div class="cap-big"><span class="value">' + fmtEok2(applied) + '</span>' +
      '<span class="unit">적용 총액</span>' +
      '<span class="cap-sub">상한 ' + fmtEok2(cap) + '</span></div>' +
      '<span class="status-badge ' + (over ? 'status-over' : 'status-ok') + '">' +
        (over ? '상한 초과 ' + fmtEok2(excess) : '상한 내 · 여유 ' + fmtEok2(remain)) +
      '</span>' +
      '<div class="gauge"><div class="gauge-fill' + (over ? ' over' : '') + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '<div class="gauge-labels"><span>0</span><span>상한 ' + fmtEok2(cap) + '</span></div>' +
      '<dl class="kv-grid">' +
        '<div class="kv"><dt>기준 보수 총액</dt><dd>' + fmtEok2(base).replace('억', '') + '<small>억</small></dd></div>' +
        '<div class="kv"><dt>신규 FA 연평균</dt><dd>' +
          (perYear == null ? '—' : fmtEok2(perYear).replace('억', '') + '<small>억</small>') + '</dd></div>' +
        '<div class="kv"><dt>예외 선수 차감</dt><dd>' +
          (exemptCut ? '-' + fmtEok2(exemptCut).replace('억', '') + '<small>억</small>' : '—') + '</dd></div>' +
        '<div class="kv"><dt>적용 총액</dt><dd>' + fmtEok2(applied).replace('억', '') + '<small>억</small></dd></div>' +
      '</dl>';

    if (perYear != null) {
      html += '<div class="fine-line"><span class="k">' + fmtNum(faTotal) + '억 ÷ ' + years + '년 = 연평균 반영액</span>' +
        '<span class="v">' + fmtEok2(perYear) + '</span></div>';
    }

    html += '<div class="fine-line"><span class="k">' + rules.season + ' 상한(' + fmtEok2(cap) + ') 대비</span>' +
      '<span class="v">' + (over ? '초과 ' + fmtEok2(excess) : '여유 ' + fmtEok2(remain)) + '</span></div>';

    html += '<div class="fine-line"><span class="k">하한(' + fmtEok2(floor) + ') 대비</span>' +
      '<span class="v">' + (under ? '미달 ' + fmtEok2(short) : '충족 +' + fmtEok2(applied - floor)) + '</span></div>';

    if (over) {
      html += '<div class="penalty"><b>야구발전기금(상한 초과) 1회 기준 ' + fmtEok2(excess * rules.penalty[0]) + '</b>' +
        '<ul>' +
          '<li>1회 초과: 초과분의 ' + Math.round(rules.penalty[0] * 100) + '% = ' + fmtEok2(excess * rules.penalty[0]) + '</li>' +
          '<li>2회 연속: 초과분의 ' + Math.round(rules.penalty[1] * 100) + '% = ' + fmtEok2(excess * rules.penalty[1]) + '</li>' +
          '<li>3회 연속: 초과분의 ' + Math.round(rules.penalty[2] * 100) + '% = ' + fmtEok2(excess * rules.penalty[2]) + ' + ' + esc(rules.pickDrop) + '</li>' +
        '</ul></div>';
    } else {
      html += '<div class="fine-line"><span class="k">상한까지 남은 연평균 여유</span><span class="v">' + fmtEok2(remain) + '</span></div>';
      html += '<p class="hint" style="margin-top:10px">상한을 넘어도 계약 자체가 막히지는 않습니다. 초과분에 따른 야구발전기금과 연속 초과 시 지명권 제재를 감수하는 선택입니다.</p>';
    }

    if (under) {
      html += '<div class="penalty" style="margin-top:12px"><b>하한 미달 ' + fmtEok2(short) + '</b> — 1회 ' +
        Math.round(rules.floorPenalty[0] * 100) + '% · 2회 연속 ' + Math.round(rules.floorPenalty[1] * 100) +
        '% · 3회 연속 ' + Math.round(rules.floorPenalty[2] * 100) + '%를 유소년 발전기금으로 납부합니다.</div>';
    }

    html += '<p class="hint" style="margin-top:10px">' + esc(rules.scope) + '. 외국인·아시아쿼터 비용은 이 상한과 별도로 계산합니다.</p>';

    $('#team-summary').innerHTML = html;
  }

  function renderTeamTable() {
    var rules = state.data.rules.competitiveBalance;
    var rows = (state.data.teamPayroll || []).slice().sort(function (a, b) {
      return b.total2025 - a.total2025;
    });

    $('#team-table tbody').innerHTML = rows.map(function (r) {
      var color = state.data.clubColors[r.club] || '#94a3bd';
      var gap = rules.cap - r.total2025;
      return '<tr>' +
        '<td><span class="club-cell" style="--club:' + esc(color) + '"><i></i>' + esc(r.club) + '</span></td>' +
        '<td class="num">' + fmtEok(r.total2025) + '</td>' +
        '<td class="num ' + (gap < 0 ? 'is-over' : 'is-ok') + '">' +
          (gap < 0 ? '초과 ' + fmtEok2(Math.abs(gap)) : '여유 ' + fmtEok2(gap)) +
        '</td></tr>';
    }).join('');

    $('#team-table-note').textContent =
      '2026시즌 KBO 공시(2026-12-15) 기준 상위 40명 합계입니다(2026 상한 143억 9,723만 원 초과 구단 없음). 2027시즌 상한은 151억 1,709만 원이며 이번 겨울 FA 계약은 2027년부터 반영됩니다.';
  }

  /* ---------------- asia quota ---------------- */

  function initAsia() {
    $('#asia-years').addEventListener('change', function (e) {
      state.asiaYears = Number(e.target.value);
      renderAsia();
    });

    $('#asia-amount').addEventListener('input', function (e) {
      var v = num(e.target.value);
      state.asiaAmount = v != null && v >= 0 ? v : null;
      renderAsia();
    });

    renderAsia();
  }

  function renderAsia() {
    var rules = state.data.rules.asiaQuota;
    var cap = rules.base + rules.renewalStep * state.asiaYears;
    var amount = state.asiaAmount;
    var out = $('#asia-result');

    if (amount == null) {
      out.innerHTML = '<p class="label">계약 상한</p>' +
        '<p class="big">' + cap + '만$</p>' +
        '<p class="muted-msg">총액을 입력하면 한도 초과 여부를 판정합니다.</p>';
      return;
    }

    var over = amount > cap;
    out.innerHTML =
      '<p class="label">' + (over ? '한도 초과' : '한도 내') + '</p>' +
      '<p class="big" style="color:' + (over ? 'var(--red)' : 'var(--green)') + '">' +
        (over ? '+' + fmtNum(amount - cap) + '만$' : '여유 ' + fmtNum(cap - amount) + '만$') + '</p>' +
      '<p class="row"><span>이번 계약 상한</span><span>' + cap + '만$</span></p>' +
      '<p class="row"><span>입력한 총액</span><span>' + fmtNum(amount) + '만$</span></p>' +
      '<p class="mini-note" style="margin-top:4px">신규 20만$에서 재계약 1년차마다 10만$씩 상한이 올라갑니다. 계약금·연봉·옵션·이적료를 모두 포함(세금 제외)합니다.</p>';
  }

  function renderAsiaTable() {
    var rows = state.data.asiaQuota;
    var tbody = $('#asia-table tbody');
    tbody.innerHTML = rows.map(function (r) {
      var color = state.data.clubColors[r.club] || '#94a3bd';
      var statusClass = r.status.indexOf('확정') >= 0 ? 'pill-signed'
        : (r.status === '협상 중' || r.status === '임박' || r.status === '저울질' ? 'pill-nego' : 'pill-neutral');
      return '<tr>' +
        '<td><span class="club-cell" style="--club:' + esc(color) + '"><i></i>' + esc(r.club) + '</span></td>' +
        '<td>' + esc(r.name) + '</td>' +
        '<td class="num">' + (r.amount != null ? fmtNum(r.amount) + '만$' : '미정') + '</td>' +
        '<td><span class="pill ' + statusClass + '">' + esc(r.status) + '</span></td>' +
        '</tr>';
    }).join('');
  }

  /* ---------------- start ---------------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
