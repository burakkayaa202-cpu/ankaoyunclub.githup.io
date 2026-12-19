/* ANKA APK - GitHub Pages çalışma zamanı (Blogger yerine geçer)
   Rotalar: #/  #/post/<slug>  #/p/<sayfa>  #/label/<etiket>  #/search/<kelime> */
(function () {
  'use strict';
  var APP = document.getElementById('ankaApp');
  if (!APP) return;

  var POSTS = null, postsP = null, lastKey = null, lastPage = false;
  var PLACE = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="#0d1424"/><text x="200" y="112" font-size="30" text-anchor="middle" fill="#00f0ff" font-family="sans-serif">ANKA APK</text></svg>');
  var EMOJIS = ['\uD83D\uDC26\u200D\uD83D\uDD25 Anka', '\uD83E\uDDE0 AnkaZeka', '\uD83D\uDD25 Yak\u0131yosun', '\uD83C\uDDF9\uD83C\uDDF7 T\u00FCrkiyem', '\uD83E\uDEE1', '\uD83D\uDE80', '\uD83D\uDDFF', '\uD83D\uDC51', '\uD83C\uDFAE'];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function baseUrl() { return location.href.split('#')[0]; }
  function norm(s) { return String(s || '').toLocaleLowerCase('tr'); }

  function loadPosts() {
    if (postsP) return postsP;
    postsP = fetch('posts.json', { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .catch(function () { return []; })
      .then(function (a) {
        POSTS = (a || []).sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });
        return POSTS;
      });
    return postsP;
  }

  /* Arama widget'ı Blogger feed'i yerine bunu kullanır */
  window.ankaFeedLoad = function (ok, fail) {
    loadPosts().then(function (list) {
      var items = list.filter(function (p) { return p.type !== 'page'; });
      if (!items.length) return fail();
      ok({ feed: { entry: items.map(function (p) {
        return {
          title: { $t: p.title },
          content: { $t: p.html },
          media$thumbnail: p.image ? { url: p.image } : undefined,
          link: [{ rel: 'alternate', href: baseUrl() + '#/post/' + p.slug }]
        };
      }) } });
    });
  };

  function parse() {
    var h = location.hash || '';
    if (h.indexOf('#/') !== 0) return { t: 'home', arg: '' };
    var p = h.slice(2).split('/');
    var t = p[0], arg = '';
    try { arg = decodeURIComponent(p.slice(1).join('/')); } catch (e) { arg = p.slice(1).join('/'); }
    if (t === 'post' || t === 'p' || t === 'label' || t === 'search') return { t: t, arg: arg };
    return { t: 'home', arg: '' };
  }

  function card(p) {
    return '<a class="post-card" href="#/post/' + esc(p.slug) + '" onclick="earnPoints()">' +
      '<div class="img-box"><img src="' + esc(p.image || PLACE) + '" loading="lazy" decoding="async" style="pointer-events:none;"></div>' +
      '<div style="padding:18px;"><h2 style="color:var(--text); font-family:Orbitron; font-size:15px; margin:0;">' + esc(p.title) + '</h2></div></a>';
  }

  function listView(title, items) {
    var head = title ? '<div style="font-family:Orbitron; font-size:12px; color:var(--accent); margin:0 0 16px; letter-spacing:1px;">' + esc(title) + ' (' + items.length + ')</div>' : '';
    if (!items.length) return head + '<div style="text-align:center; color:#64748b; padding:30px; font-size:13px;">Sonu\u00E7 bulunamad\u0131.</div>';
    return head + items.map(card).join('');
  }

  function commentsHtml() {
    var emo = EMOJIS.map(function (e) {
      return '<button class="anka-emoji-btn" type="button" data-e="' + esc(e) + '">' + esc(e) + '</button>';
    }).join('');
    return '<div class="cyber-comments-section" id="ankaCommentsSectionBox">' +
      '<div style="font-family:Orbitron; font-size:13px; color:var(--accent); margin-bottom:14px; display:flex; align-items:center; gap:8px;"><span>\uD83D\uDCAC</span> ANKA YORUMLAR <span id="commentCount">0</span></div>' +
      '<div class="cyber-comment-form" id="cyberCommentFormContainer" style="display:none;">' +
      '<div class="replying-banner" id="replyingBanner"><span id="replyingToText">@Kullan\u0131c\u0131 yan\u0131tlan\u0131yor...</span><span onclick="cancelReply()" style="cursor:pointer; font-weight:bold; color:#ef4444;">\u2716 \u0130PTAL</span></div>' +
      '<div class="anka-emoji-bar" id="ankaEmojiBar">' + emo + '</div>' +
      '<div class="whatsapp-input-row"><textarea id="cyberCommentInput" placeholder="Bir yorum b\u0131rak\u0131n..." style="margin:0;"></textarea>' +
      '<button class="whatsapp-send-btn" onclick="postCyberComment()" title="G\u00F6nder" type="button">\u27A4</button></div>' +
      '<div id="spamBanInfo" style="margin-top:6px;"></div></div>' +
      '<div id="cyberLoginWarning" style="font-size:11px; color:#f59e0b; font-family:Orbitron; margin-bottom:14px; display:none;">* Yorum yapmak i\u00E7in <span onclick="toggleAuth(\'login\')" style="color:var(--accent); cursor:pointer; text-decoration:underline;">sisteme giri\u015F yapmal\u0131s\u0131n</span>.</div>' +
      '<div id="cyberCommentsList" style="margin-top:18px;"></div></div>';
  }

  function runScripts(root) {
    Array.prototype.slice.call(root.querySelectorAll('script')).forEach(function (old) {
      var n = document.createElement('script');
      Array.prototype.forEach.call(old.attributes, function (a) { n.setAttribute(a.name, a.value); });
      n.async = false;
      n.text = old.text;
      old.parentNode.replaceChild(n, old);
    });
  }

  function showPost(p, isPage) {
    APP.innerHTML = '<article class="post-detail" style="background:var(--card); padding:24px; border-radius:16px; border:1.5px solid var(--border); box-shadow:0 10px 30px rgba(0,0,0,0.5);">' +
      '<div id="dynamicAnkaInspectorArea"></div>' +
      '<h1 style="font-family:Orbitron; color:var(--accent); font-size:21px; margin-bottom:22px;">' + esc(p.title) + '</h1>' +
      '<div class="post-body"></div>' + commentsHtml() + '</article>' +
      '<div class="blog-pager"><a href="#/">ANA SAYFA</a></div>';
    var body = APP.querySelector('.post-body');
    body.innerHTML = p.html || '';
    window.ANKA_COMMENT_PATH = p.path || (isPage ? '/p/' + p.slug + '.html' : '/' + p.slug + '.html');
    runScripts(body);
    var bar = document.getElementById('ankaEmojiBar');
    if (bar) bar.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-e]') : null;
      if (b && typeof sendEmojiInstant === 'function') sendEmojiInstant(b.getAttribute('data-e'));
    });
    if (typeof wrapPostVideos === 'function') wrapPostVideos();
    if (typeof initAnkaInspector === 'function') initAnkaInspector();
    if (typeof initCyberComments === 'function') initCyberComments();
  }

  function route() {
    var h = location.hash || '';
    if (h && h.indexOf('#/') !== 0) return; /* Google OAuth vb. dönüş hash'leri */
    var r = parse(), key = r.t + '/' + r.arg, isPage = r.t === 'p';
    if (lastKey !== null && key === lastKey) return;
    if (lastKey !== null && (isPage || lastPage)) { lastKey = key; location.reload(); return; }
    lastKey = key; lastPage = isPage;

    var w = document.getElementById('ankaPxSearch');
    if (w) w.style.display = r.t === 'home' ? '' : 'none';
    var sm = document.getElementById('sideMenu'), ov = document.getElementById('ovl');
    if (sm) sm.classList.remove('active');
    if (ov) ov.classList.remove('active');
    window.ANKA_COMMENT_PATH = '';
    APP.innerHTML = '<div style="text-align:center; color:#64748b; padding:30px; font-size:13px;">Y\u00FCkleniyor...</div>';

    loadPosts().then(function (all) {
      if (key !== lastKey) return;
      var posts = all.filter(function (p) { return p.type !== 'page'; });
      document.title = 'Anka APK';
      if (r.t === 'home') {
        APP.innerHTML = listView('', posts);
      } else if (r.t === 'label') {
        document.title = r.arg + ' - Anka APK';
        APP.innerHTML = listView('ETİKET: ' + r.arg.toUpperCase(), posts.filter(function (p) { return (p.labels || []).indexOf(r.arg) !== -1; }));
      } else if (r.t === 'search') {
        var q = norm(r.arg);
        APP.innerHTML = listView('ARAMA: ' + r.arg, posts.filter(function (p) { return norm(p.title).indexOf(q) !== -1; }));
      } else {
        var want = r.t === 'p' ? 'page' : 'post';
        var p = all.filter(function (x) { return (x.type || 'post') === want && x.slug === r.arg; })[0];
        if (!p) {
          APP.innerHTML = '<div style="text-align:center; color:#64748b; padding:30px;">Sayfa bulunamad\u0131. <a href="#/" style="color:var(--accent);">Ana sayfa</a></div>';
          return;
        }
        document.title = p.title + ' - Anka APK';
        showPost(p, want === 'page');
      }
      window.scrollTo(0, 0);
    });
  }

  window.addEventListener('hashchange', route);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', route);
  else route();
})();
