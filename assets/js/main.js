/* BEHAVIOUR: language and theme switching, mobile menu, hero rotation, counters, scroll reveal. */
(function () {
  var D = window.SITE_DATA, I = window.I18N;
  var R = window.SiteRender.create(D, I);
  var root = document.documentElement, body = document.body;
  var app = document.getElementById('app');
  var page = body.getAttribute('data-page') || 'home';
  var slug = body.getAttribute('data-slug') || '';
  var base = body.getAttribute('data-base') || '';
  var lang = root.lang && I[root.lang] ? root.lang : 'en';
  var rm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cleanups = [];

  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function cleanup() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) {} } }
  function $(s, ctx) { return (ctx || app).querySelector(s); }
  function $$(s, ctx) { return [].slice.call((ctx || app).querySelectorAll(s)); }

  /* ---------- mount ---------- */
  function mount(rerender) {
    cleanup();
    var ctx = { lang: lang, page: page, slug: slug, base: base };
    if (rerender) app.innerHTML = R.render(ctx);
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = R.title(ctx);
    var md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', R.description(ctx));
    syncTheme();
    initImages();
    initHero();
    initCounters();
    initReveal();
    initOrder();
    initSearch();
    initOpenBadge();
    root.classList.remove('relang');
  }

  /* ---------- "Open now" badge, from Saudi time (Asia/Riyadh is UTC+3 all year) ---------- */
  function initOpenBadge() {
    var els = $$('[data-open-badge]'); if (!els.length) return;
    function update() {
      var now = new Date(Date.now() + 3 * 3600 * 1000);
      var m = now.getUTCHours() * 60 + now.getUTCMinutes();
      var open = m >= 4 * 60 + 30 && m < 20 * 60 + 30;
      els.forEach(function (el) {
        el.textContent = R.t(lang, open ? 'open.now' : 'open.closed');
        el.classList.toggle('is-open', open);
        el.hidden = false;
      });
    }
    update();
    var id = setInterval(update, 60000);
    cleanups.push(function () { clearInterval(id); });
  }

  /* ---------- product search (product pages) ---------- */
  function initSearch() {
    var input = $('#findInput'); if (!input) return;
    var empty = $('#findEmpty'), status = $('#findStatus'), timer = 0;
    function norm(x) { return (x || '').toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').trim(); }
    function run() {
      var q = norm(input.value), shown = 0;
      $$('.cat-sec').forEach(function (sec) {
        var any = 0;
        $$('.item', sec).forEach(function (li) {
          var ok = !q || norm(li.getAttribute('data-search')).indexOf(q) >= 0;
          li.hidden = !ok; if (ok) { any++; shown++; }
        });
        sec.hidden = !any;
      });
      empty.hidden = !q || shown > 0;
      clearTimeout(timer);
      timer = setTimeout(function () { status.textContent = q ? (shown ? R.t(lang, 'find.count', { n: shown }) : R.t(lang, 'find.none')) : ''; }, 500);
    }
    input.addEventListener('input', run);
    input.addEventListener('search', run);
    cleanups.push(function () { clearTimeout(timer); });
  }

  /* ---------- order list (product pages): kept in localStorage, sent as one WhatsApp message ---------- */
  var ORDER_KEY = 'tg-order';
  var ITEMS = {};
  D.categories.forEach(function (c) { c.items.forEach(function (it) { ITEMS[R.itemId(c.slug, it)] = it; }); });
  function loadOrder() {
    try { var a = JSON.parse(localStorage.getItem(ORDER_KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && ITEMS[x.id]; }) : []; }
    catch (e) { return []; }
  }
  function saveOrder(list) { store(ORDER_KEY, JSON.stringify(list)); }
  function unitText(u, q) {
    if (lang === 'ar') {
      var F = { crate: ['صندوق واحد', 'صندوقان', 'صناديق', 'صندوقًا'], carton: ['كرتون واحد', 'كرتونان', 'كراتين', 'كرتونًا'], kg: ['كيلو واحد', 'كيلوان', 'كيلو', 'كيلو'] }[u] || ['', '', '', ''];
      if (q === 1) return F[0];
      if (q === 2) return F[1];
      if (q % 100 >= 3 && q % 100 <= 10) return q + ' ' + F[2];
      return q + ' ' + F[3];
    }
    return q + ' ' + R.t(lang, 'u.' + u + (q === 1 ? '.1' : '.n'));
  }
  function countText(n) {
    if (n === 1) return R.t(lang, 'ol.count1');
    if (lang === 'ar') { if (n === 2) return R.t(lang, 'ol.count2'); if (n >= 3 && n <= 10) return R.t(lang, 'ol.countFew', { n: n }); }
    return R.t(lang, 'ol.count', { n: n });
  }
  function itemName(id) { var it = ITEMS[id]; return it ? (it.name[lang] || it.name.en) : id; }
  function orderMessage(list) {
    return R.t(lang, 'ol.msgHead') + '\n' + list.map(function (x) { return '- ' + itemName(x.id) + ': ' + unitText(x.u, x.q); }).join('\n') + '\n\n' + R.t(lang, 'ol.msgFoot');
  }
  function initOrder() {
    var bar = $('#olBar');
    body.classList.toggle('has-olbar', false);
    if (!bar) return;
    var panel = $('#olPanel'), toggle = $('#olToggle'), lines = $('#olLines'), count = $('#olCount');
    function clampQ(v) { v = parseInt(v, 10); return isNaN(v) || v < 1 ? 1 : Math.min(v, 9999); }
    function render() {
      var list = loadOrder(), map = {};
      list.forEach(function (x) { map[x.id] = x; });
      $$('.item[data-id]').forEach(function (li) {
        var x = map[li.getAttribute('data-id')], add = $('.ol-add', li), q = $('.ol-q', li);
        add.hidden = !!x; q.hidden = !x;
        li.classList.toggle('in-list', !!x);
        if (x) {
          var n = $('.ol-n', li); if (document.activeElement !== n) n.value = x.q;
          $('.ol-unit', li).value = x.u;
        }
      });
      bar.hidden = !list.length;
      body.classList.toggle('has-olbar', !!list.length);
      if (!list.length) { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); body.classList.remove('ol-open'); }
      count.textContent = countText(list.length);
      lines.innerHTML = list.map(function (x) {
        return '<li><span>' + R.esc(itemName(x.id)) + '</span><b dir="auto">' + R.esc(unitText(x.u, x.q)) + '</b>' +
          '<button type="button" class="ol-line-x" data-remove="' + R.esc(x.id) + '" aria-label="' + R.esc(R.t(lang, 'ol.remove', { name: itemName(x.id) })) + '">&times;</button></li>';
      }).join('');
    }
    function update(id, fn) {
      var list = loadOrder(), i = -1;
      list.forEach(function (x, k) { if (x.id === id) i = k; });
      var cur = i >= 0 ? list[i] : null, next = fn(cur);
      if (next && i >= 0) list[i] = next; else if (next) list.push(next); else if (i >= 0) list.splice(i, 1);
      saveOrder(list); render();
    }
    function onClick(e) {
      var li = e.target.closest('.item[data-id]'), id = li && li.getAttribute('data-id');
      if (li && e.target.closest('.ol-add')) { update(id, function () { return { id: id, q: 1, u: 'crate' }; }); var n = $('.ol-n', li); if (n) n.focus(); return; }
      if (li && e.target.closest('.ol-plus')) { update(id, function (x) { return x && { id: id, q: clampQ(x.q + 1), u: x.u }; }); return; }
      if (li && e.target.closest('.ol-minus')) { update(id, function (x) { return x && x.q > 1 ? { id: id, q: x.q - 1, u: x.u } : null; }); if (!li.classList.contains('in-list')) $('.ol-add', li).focus(); return; }
      if (li && e.target.closest('.ol-x')) { update(id, function () { return null; }); $('.ol-add', li).focus(); return; }
      var rm = e.target.closest('[data-remove]');
      if (rm) { update(rm.getAttribute('data-remove'), function () { return null; }); if (!loadOrder().length) return; var nx = $('.ol-line-x', lines) || toggle; nx.focus(); return; }
      if (e.target.closest('#olToggle')) { var open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); body.classList.toggle('ol-open', open); return; }
      if (e.target.closest('#olClear')) { saveOrder([]); render(); return; }
      if (e.target.closest('#olSend')) {
        var list = loadOrder(); if (!list.length) return;
        /* Open WhatsApp synchronously (inside the user gesture) so popup blockers allow it. */
        window.open('https://wa.me/' + D.company.whatsapp + '?text=' + encodeURIComponent(orderMessage(list)), '_blank', 'noopener');
      }
    }
    function onChange(e) {
      var li = e.target.closest('.item[data-id]'); if (!li) return;
      var id = li.getAttribute('data-id');
      if (e.target.matches('.ol-unit')) update(id, function (x) { return x && { id: id, q: x.q, u: e.target.value }; });
      if (e.target.matches('.ol-n')) update(id, function (x) { return x && { id: id, q: clampQ(e.target.value), u: x.u }; });
    }
    function onStorage(e) { if (e.key === ORDER_KEY) render(); }
    app.addEventListener('click', onClick);
    app.addEventListener('change', onChange);
    window.addEventListener('storage', onStorage);
    render();
    cleanups.push(function () { app.removeEventListener('click', onClick); app.removeEventListener('change', onChange); window.removeEventListener('storage', onStorage); });
  }

  /* ---------- theme ---------- */
  function syncTheme() {
    var dark = root.getAttribute('data-theme') === 'dark';
    var b = $('#themeBtn'); if (b) b.setAttribute('aria-pressed', String(dark));
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#08120C' : '#FFFFFF');
  }

  /* ---------- photo fallback: if a photo file is missing, use the generated artwork ---------- */
  function initImages() {
    $$('img[data-fallback]').forEach(function (img) {
      function swap() { var fb = img.getAttribute('data-fallback'); if (fb && img.getAttribute('src') !== fb) img.setAttribute('src', fb); }
      img.addEventListener('error', swap);
      if (img.complete && img.naturalWidth === 0) swap();
    });
  }

  /* ---------- hero rotation ---------- */
  function initHero() {
    var hero = $('.hero'); if (!hero) return;
    var tabs = $$('.hero-tab', hero);
    if (tabs.length < 2) return;
    var title = $('#heroTitle', hero), sub = $('#heroSub', hero), copy = $('.hero-copy', hero);
    var pauseBtn = $('#heroPause', hero), video = $('video', hero);
    var n = tabs.length, DUR = D.hero.slideMs || 7000;
    var idx = 0, elapsed = 0, last = performance.now(), raf = 0, paused = rm.matches, swapTimer = 0;

    function setText(i) {
      title.innerHTML = R.rich(R.t(lang, 'hero.' + (i + 1) + '.title'));
      sub.textContent = R.t(lang, 'hero.' + (i + 1) + '.sub');
    }
    function show(i, animate) {
      idx = i; elapsed = 0;
      tabs.forEach(function (tb, k) {
        tb.setAttribute('aria-selected', String(k === i));
        tb.classList.toggle('active', k === i);
        tb.querySelector('.bar i').style.transform = 'scaleX(0)';
      });
      clearTimeout(swapTimer);
      if (animate && !rm.matches) {
        copy.classList.add('swap');
        swapTimer = setTimeout(function () { setText(i); copy.classList.remove('swap'); }, 220);
      } else { setText(i); }
    }
    function tick(ts) {
      var dt = ts - last; last = ts;
      if (!paused && !document.hidden && dt < 500) {
        elapsed += dt;
        tabs[idx].querySelector('.bar i').style.transform = 'scaleX(' + Math.min(1, elapsed / DUR) + ')';
        if (elapsed >= DUR) show((idx + 1) % n, true);
      }
      raf = requestAnimationFrame(tick);
    }
    function setPaused(p) {
      paused = p;
      hero.classList.toggle('is-paused', p);
      pauseBtn.setAttribute('aria-pressed', String(p));
      pauseBtn.setAttribute('aria-label', R.t(lang, p ? 'hero.play' : 'hero.pause'));
      if (video) { if (p) video.pause(); else { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); } }
    }
    tabs.forEach(function (tb, k) { tb.addEventListener('click', function () { show(k, true); }); });
    pauseBtn.addEventListener('click', function () { setPaused(!paused); });
    function onRm(e) { if (e.matches) setPaused(true); }
    if (rm.addEventListener) rm.addEventListener('change', onRm);
    setPaused(paused);
    raf = requestAnimationFrame(tick);
    cleanups.push(function () {
      cancelAnimationFrame(raf); clearTimeout(swapTimer);
      if (rm.removeEventListener) rm.removeEventListener('change', onRm);
    });
  }

  /* ---------- counters ---------- */
  function initCounters() {
    var els = $$('.count'); if (!els.length) return;
    if (rm.matches || !('IntersectionObserver' in window)) return; // keep the final numbers
    var fmt = new Intl.NumberFormat('en-US');
    function setVal(el, v) { el.textContent = fmt.format(Math.round(v)) + (el.getAttribute('data-suffix') || ''); }
    function run(el) {
      var to = parseFloat(el.getAttribute('data-to')), start = performance.now(), dur = 1600;
      (function step(ts) {
        var p = Math.min(1, (ts - start) / dur), e = 1 - Math.pow(1 - p, 3);
        setVal(el, to * e);
        if (p < 1) requestAnimationFrame(step);
      })(start);
    }
    els.forEach(function (el) { setVal(el, 0); });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); run(en.target); } });
    }, { threshold: 0.4 });
    els.forEach(function (el) { io.observe(el); });
    cleanups.push(function () { io.disconnect(); });
  }

  /* ---------- scroll reveal ---------- */
  function initReveal() {
    var els = $$('.reveal');
    if (rm.matches || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    els.forEach(function (e) { io.observe(e); });
    cleanups.push(function () { io.disconnect(); });
  }

  /* ---------- global listeners (bound once; the page body is re-rendered, the document is not) ---------- */
  function setMenu(open) {
    var h = $('#siteHeader'), b = $('#menuBtn'); if (!h || !b) return;
    h.classList.toggle('menu-open', open);
    body.classList.toggle('menu-is-open', open);
    b.setAttribute('aria-expanded', String(open));
    b.setAttribute('aria-label', R.t(lang, open ? 'nav.close' : 'nav.menu'));
  }
  document.addEventListener('click', function (e) {
    var lb = e.target.closest('[data-lang]');
    if (lb) {
      var next = lb.getAttribute('data-lang');
      if (next !== lang && I[next]) {
        store('lang', next);
        var altUrl = body.getAttribute('data-alt');
        if (altUrl) { location.href = altUrl; return; } /* each language has its own real URL */
        lang = next;
        var y = window.scrollY; mount(true); window.scrollTo(0, y);
      }
      return;
    }
    if (e.target.closest('#themeBtn')) {
      var toDark = root.getAttribute('data-theme') !== 'dark';
      root.setAttribute('data-theme', toDark ? 'dark' : 'light');
      store('theme', toDark ? 'dark' : 'light');
      syncTheme();
      return;
    }
    if (e.target.closest('#menuBtn')) {
      setMenu(!$('#siteHeader').classList.contains('menu-open'));
      return;
    }
    if (e.target.closest('#nav a')) setMenu(false);
  });
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('#contactForm'); if (!f) return;
    e.preventDefault();
    var v = function (n) { return (f.elements[n].value || '').trim(); };
    var status = $('#formStatus');
    function setErr(n, key) {
      var el = f.elements[n], err = f.querySelector('#e-' + n);
      if (err) err.textContent = key ? R.t(lang, key) : '';
      if (key) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      return !key;
    }
    var digits = v('phone').replace(/[\s\-().]/g, '');
    var phoneOk = !digits || /^(\+|00)?\d{9,15}$/.test(digits);
    var ok = [setErr('name', v('name') ? null : 'form.errName'), setErr('phone', phoneOk ? null : 'form.errPhone'), setErr('msg', v('msg') ? null : 'form.errMsg')];
    var bad = ['name', 'phone', 'msg'].filter(function (n, k) { return !ok[k]; });
    if (bad.length) { if (status) status.textContent = ''; f.elements[bad[0]].focus(); return; }
    var text = R.t(lang, 'form.template', { name: v('name'), phone: v('phone') || '-', msg: v('msg') });
    /* Open WhatsApp synchronously (inside the user gesture) so popup blockers allow it. */
    window.open('https://wa.me/' + D.company.whatsapp + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    if (status) status.textContent = R.t(lang, 'form.thanks');
    f.reset();
  });
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el.closest || !el.closest('#contactForm') || !el.hasAttribute('aria-invalid')) return;
    el.removeAttribute('aria-invalid');
    var err = document.getElementById('e-' + el.name); if (err) err.textContent = '';
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  window.addEventListener('resize', function () { if (window.innerWidth > 960) setMenu(false); });
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return; ticking = true;
    requestAnimationFrame(function () {
      var h = $('#siteHeader'); if (h) h.classList.toggle('scrolled', window.scrollY > 8);
      ticking = false;
    });
  }, { passive: true });

  /* A visitor whose saved or browser language is Arabic lands on the Arabic URL of this page. */
  var altPage = body.getAttribute('data-alt');
  if (lang === 'ar' && !root.hasAttribute('data-page-lang') && altPage) { location.replace(altPage); }
  else mount(lang !== 'en');
})();
