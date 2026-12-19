/* =========================================================
   views.js — 大厅 / 相册 / 名册 / 寄语 / 回忆录 / 账单 / 互动骨架
   ========================================================= */
(function () {
  'use strict';
  var MY = window.MY;
  var $ = MY.$, esc = MY.esc;

  function d() { return MY.state.data || {}; }

  /* ---------------- 首页 ---------------- */
  var typed = false;
  MY.typeQuote = function (text) {
    var el = $('#heroQuote');
    if (!el || typed) return;
    typed = true;
    el.innerHTML = '<span class="caret"></span>';
    var caret = el.querySelector('.caret'), i = 0;
    (function tick() {
      if (i < text.length) {
        caret.insertAdjacentText('beforebegin', text.charAt(i));
        i++;
        setTimeout(tick, 78);
      } else {
        setTimeout(function () { caret.style.display = 'none'; }, 1400);
      }
    })();
  };

  MY.renderHome = function () {
    var x = d();
    var p = x.prologue || {};
    var host = $('#v-home');
    if (!host) return;
    var today = MY.dayKey();
    var checkins = x.checkins || [];
    var todayCount = checkins.filter(function (c) { return (c.date || '').slice(0, 10) === today; }).length;
    var gb = (x.guestbook || []).slice(0, 5);
    var cks = checkins.slice(0, 3);
    var photos = (x.photos || []).slice(-2).reverse();

    var feed = [];
    gb.forEach(function (g) {
      feed.push({ t: g.created_at, kind: '留言', av: g.name, body: '<b>' + esc(g.name) + '</b> 留下一句：' + MY.parseRich(g.content), go: 'interact' });
    });
    cks.forEach(function (c) {
      feed.push({ t: c.created_at || c.date, kind: '签到', av: c.name, body: '<b>' + esc(c.name) + '</b> 来签到了 ' + esc(c.mood || ''), go: 'interact' });
    });
    photos.forEach(function (ph) {
      feed.push({ t: ph.date, kind: '相册', av: '📷', body: '新照片 <b>' + esc(ph.title || '无题') + '</b>', go: 'gallery' });
    });
    feed.sort(function (a, b) {
      var ta = MY.parseTime(a.t), tb = MY.parseTime(b.t);
      return (tb ? tb.getTime() : 0) - (ta ? ta.getTime() : 0);
    });
    feed = feed.slice(0, 6);

    host.innerHTML =
      '<div class="hero reveal">' +
        '<div class="year">' + esc(p.year || '2023 — 2027') + '</div>' +
        '<h1 class="serif">' + esc(p.title || '我们的四年') + '</h1>' +
        '<p class="quote" id="heroQuote"></p>' +
        '<div class="countdown" id="countdown">' +
          '<div class="cd"><b id="cdD">0</b><span>天</span></div>' +
          '<div class="cd"><b id="cdH">0</b><span>时</span></div>' +
          '<div class="cd"><b id="cdM">0</b><span>分</span></div>' +
          '<div class="cd"><b id="cdS">0</b><span>秒</span></div>' +
          '<div class="cd-note">距离毕业</div>' +
        '</div>' +
      '</div>' +

      '<div class="dash reveal">' +
        tile('同班同学', (x.classmates || []).length, '在这本册子里', '') +
        tile('相册照片', (x.photos || []).length, '张还在增加', 'warm') +
        tile('留言寄语', (x.guestbook || []).length, '条想说的话', '') +
        tile('今日签到', todayCount, todayCount ? '人已经来过' : '还没人签到', 'mint') +
      '</div>' +

      '<div class="lobby-grid">' +
        '<div class="card panel reveal">' +
          '<div class="p-head"><h3>最近发生</h3><span class="more" data-go="interact">全部 <i data-lucide="arrow-right" style="width:13px;height:13px"></i></span></div>' +
          '<div class="feed">' + (feed.length ? feed.map(function (f) {
            return '<div class="feed-item" data-go="' + f.go + '">' +
              '<div class="av">' + esc((f.av || '?').slice(0, 1)) + '</div>' +
              '<div class="body"><div class="who">' + f.kind + ' · <span class="when">' + MY.fmtWhen(f.t) + '</span></div>' +
              '<div class="txt">' + f.body + '</div></div></div>';
          }).join('') : '<div class="empty" style="grid-column:1/-1"><i data-lucide="coffee"></i><div>还没有动静，去留下第一句话吧</div></div>') +
          '</div>' +
        '</div>' +
        '<div class="reveal">' +
          '<div class="quick">' +
            quick('images', '翻相册', '按年份看照片', 'gallery') +
            quick('message-circle', '聊天室', '现在在线聊两句', 'chat') +
            quick('heart-crack', '情绪回收站', '匿名倒一倒', 'mood') +
            quick('rotate-ccw', '回忆格式化', '如果一切重来', 'format') +
            quick('user', '我的资料', '完善同学录', 'profile') +
            quick('dices', '随机回忆', '抽一段旧时光', 'random') +
          '</div>' +
          '<div class="today-quote" id="todayQuote"></div>' +
        '</div>' +
      '</div>';

    host.querySelectorAll('[data-go]').forEach(function (n) {
      n.addEventListener('click', function () {
        var g = n.getAttribute('data-go');
        if (g === 'mood') MY.overlay && MY.overlay('mood');
        else if (g === 'format') MY.overlay && MY.overlay('format');
        else if (g === 'profile') MY.profile && MY.profile.open();
        else if (g === 'random') MY.randomMemory && MY.randomMemory();
        else MY.go(g);
      });
    });

    MY.typeQuote(p.quote || '四年不长，够记住每个人的脸。');
    MY.startCountdown(x.graduationDate || '2027-04-01 09:00:00');
    MY.rollFortune();
    function tile(k, v, s, cls) {
      return '<div class="card tile ' + (cls || '') + '"><div class="k">' + k + '</div><div class="v">' + (v || 0) + '</div><div class="s">' + s + '</div></div>';
    }
    function quick(icon, t, s, go) {
      return '<div class="q" data-go="' + go + '"><i data-lucide="' + icon + '"></i><b>' + t + '</b><span>' + s + '</span></div>';
    }
  };

  MY.startCountdown = function (dateStr) {
    var target = MY.parseTime(dateStr);
    if (!target) return;
    clearInterval(MY._cd);
    function tick() {
      var diff = Math.max(0, target.getTime() - Date.now());
      var e = {
        cdD: Math.floor(diff / 86400000),
        cdH: Math.floor(diff / 3600000) % 24,
        cdM: Math.floor(diff / 60000) % 60,
        cdS: Math.floor(diff / 1000) % 60
      };
      Object.keys(e).forEach(function (id) {
        var n = document.getElementById(id);
        if (n) n.textContent = e[id];
      });
    }
    tick();
    MY._cd = setInterval(tick, 1000);
  };

  MY.rollFortune = function () {
    var box = $('#todayQuote');
    if (!box) return;
    var list = d().fortunes || [];
    if (!list.length) {
      box.style.display = 'none';
      return;
    }
    var f = list[Math.floor(Math.random() * list.length)];
    box.innerHTML = '<div class="tiny" style="color:var(--amber);margin-bottom:10px">今日一句</div>' +
      '<div class="t">' + esc(f.text) + '</div>' +
      '<span class="tag">' + esc(f.tag || '好运') + '</span>' +
      '<span class="re" id="reFortune">换一句 ↻</span>';
    $('#reFortune').addEventListener('click', MY.rollFortune);
  };

  /* ---------------- 相册 ---------------- */
  var galleryFilter = 'all';
  MY.renderGallery = function () {
    var host = $('#v-gallery');
    if (!host) return;
    var photos = (d().photos || []).slice();
    var years = [];
    photos.forEach(function (p) {
      var y = String(p.date || '').slice(0, 4);
      if (y && years.indexOf(y) < 0) years.push(y);
    });
    years.sort();
    if (years.length < 1) years = ['全部'];

    host.innerHTML =
      '<div class="head reveal"><div class="row"><div>' +
        '<div class="eyebrow">Chapter 02</div><h2>班级相册</h2>' +
        '<p>没几张正经的，但每张都是当时的我们。</p></div>' +
        '<button class="btn sm" id="uploadPhoto"><i data-lucide="camera"></i> 上传照片</button>' +
      '</div></div>' +
      '<div class="filters" id="photoFilters"></div>' +
      '<div class="gallery" id="galleryGrid"></div>' +
      '<div class="empty" id="galleryEmpty" style="display:none"><i data-lucide="image-off"></i><div>这一年还没有照片</div></div>';

    var f = $('#photoFilters');
    var opts = [['all', '全部']].concat(years.map(function (y) { return [y, y]; }));
    f.innerHTML = opts.map(function (o) {
      return '<span class="chip clickable' + (galleryFilter === o[0] ? ' on' : '') + '" data-y="' + o[0] + '">' + o[1] + '</span>';
    }).join('');
    f.querySelectorAll('[data-y]').forEach(function (c) {
      c.addEventListener('click', function () {
        galleryFilter = c.getAttribute('data-y');
        MY.renderGallery();
      });
    });

    var list = photos.filter(function (p) {
      return galleryFilter === 'all' || String(p.date || '').slice(0, 4) === galleryFilter;
    });
    var grid = $('#galleryGrid');
    grid.innerHTML = list.map(function (p, i) {
      var st = pStat(p.id);
      var badge = (st.likes || st.comments)
        ? '<span class="pstat">' + (st.likes ? '♥ ' + st.likes : '') +
          (st.likes && st.comments ? ' · ' : '') + (st.comments ? '💬 ' + st.comments : '') + '</span>'
        : '';
      return '<figure class="ph loading" data-i="' + i + '" style="aspect-ratio:4 / 3">' +
        '<img data-src="' + esc(p.url) + '" alt="' + esc(p.title || '') + '" decoding="async">' +
        '<span class="num">' + MY.pad(i + 1) + '</span>' + badge +
        '<div class="film"></div>' +
        '<figcaption class="cap"><b>' + esc(p.title || '无题') + '</b><span>' + esc(p.date || '') + '</span></figcaption>' +
        '</figure>';
    }).join('');
    $('#galleryEmpty').style.display = list.length ? 'none' : 'block';

    // 图片分批加载：进入视野前 600px 就开始取，限制并发（每张都要服务器解密，太多并发反而慢）
    // 加载完成前显示骨架微光并保持 4:3 占位，不会先塌成一条再跳开；加载完淡入并恢复真实比例
    var queue = [], active = 0, MAX = 4;
    function pump() {
      while (active < MAX && queue.length) {
        active++;
        (function (fig) {
          startLoad(fig, function () { active--; pump(); });
        })(queue.shift());
      }
    }
    function startLoad(fig, settled) {
      if (fig._started) { if (settled) settled(); return; }
      fig._started = true;
      fig.classList.remove('err');
      fig.classList.add('loading');
      var img = fig.querySelector('img');
      var src = img.getAttribute('data-src');
      img._retried = 0;
      var finished = false;
      function finish(ok) {
        if (finished) return; finished = true;
        if (ok) {
          var w = img.naturalWidth || 4, h = img.naturalHeight || 3;
          fig.style.aspectRatio = w + ' / ' + h;
          fig.classList.remove('loading', 'err');
          fig.classList.add('loaded');
        } else {
          fig.classList.remove('loading');
          fig.classList.add('err');
        }
        settled && settled();
      }
      img.onload = function () { finish(true); };
      img.onerror = function () {
        if (!img._retried) {
          img._retried = 1;
          img.src = src + (src.indexOf('?') >= 0 ? '&' : '?') + 'r=' + Date.now();
        } else { finish(false); }
      };
      img.src = src;
    }
    function enqueue(fig) { queue.push(fig); pump(); }

    if (MY._galleryIO) { try { MY._galleryIO.disconnect(); } catch (e) {} MY._galleryIO = null; }
    var figs = grid.querySelectorAll('.ph');
    if (window.IntersectionObserver) {
      MY._galleryIO = new IntersectionObserver(function (ents) {
        ents.forEach(function (en) {
          if (en.isIntersecting) {
            MY._galleryIO.unobserve(en.target);
            enqueue(en.target);
          }
        });
      }, { rootMargin: '600px 0px' });
      figs.forEach(function (f) { MY._galleryIO.observe(f); });
    } else {
      figs.forEach(enqueue);
    }

    figs.forEach(function (n) {
      n.addEventListener('click', function () {
        if (n.classList.contains('err')) {
          n._started = false;
          enqueue(n);
          return;
        }
        MY.lightbox(list, parseInt(n.getAttribute('data-i'), 10));
      });
    });
    var up = $('#uploadPhoto');
    if (up) up.addEventListener('click', MY.uploadPhoto);
    MY.icons(host);
  };

  /* ---------------- 名册 ---------------- */
  MY.renderRoster = function () {
    var host = $('#v-roster');
    if (!host) return;
    var q = (MY._rosterQ || '').trim().toLowerCase();
    var list = (d().classmates || []).slice();
    if (q) {
      list = list.filter(function (c) {
        return [c.name, c.role, c.zodiac, c.location, c.hometown, c.motto, c.quote]
          .join(' ').toLowerCase().indexOf(q) >= 0;
      });
    }
    list.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'zh'); });

    var groups = {};
    list.forEach(function (c) {
      var k = String(c.name || '#').charAt(0);
      if (/[a-z]/i.test(k)) k = k.toUpperCase();
      (groups[k] = groups[k] || []).push(c);
    });

    var teachers = (d().teachers || []).slice();
    var tHtml = '';
    if (teachers.length) {
      tHtml = '<div class="group-title">老师 · ' + teachers.length + ' 位</div>' +
        '<div class="roster" id="teacherGrid">' +
        teachers.map(function (t) {
          var sub = [t.subject, t.title].filter(Boolean).join(' · ');
          return '<div class="card hover person teacher-card" data-tid="' + t.id + '">' +
            '<div class="avatar">' + MY.initial(t.name, t.avatar) + '</div>' +
            '<b>' + esc(t.name) + '</b>' +
            '<div class="role">' + esc(sub || '老师') + '</div>' +
            '<div class="motto">' + esc(t.motto || t.quote || '老师还没有留下寄语') + '</div>' +
            '</div>';
        }).join('') + '</div>';
    }

    host.innerHTML =
      '<div class="head reveal"><div class="eyebrow">Chapter 03</div><h2>同学名册</h2>' +
      '<p>一个个对号入座，看看少了谁。点开是他们的同学录。</p></div>' +
      '<div class="search"><i data-lucide="search"></i>' +
      '<input class="input" id="rosterSearch" placeholder="搜索名字、星座、座右铭、现居地…" value="' + esc(MY._rosterQ || '') + '">' +
      '<span class="clear" id="rosterClear"><i data-lucide="x" style="width:14px;height:14px"></i></span></div>' +
      tHtml +
      '<div class="group-title">' + (q ? '搜索结果' : '全部同学') + ' · ' + list.length + ' 人</div>' +
      '<div class="roster" id="rosterGrid"></div>';

    host.querySelectorAll('#teacherGrid .teacher-card').forEach(function (n) {
      n.addEventListener('click', function () {
        var tid = parseInt(n.getAttribute('data-tid'), 10);
        var t = (d().teachers || []).filter(function (x) { return +x.id === tid; })[0];
        if (t) MY.teacherModal(t);
      });
    });

    var g = $('#rosterGrid');
    if (!list.length) {
      g.innerHTML = '<div class="empty" style="grid-column:1/-1"><i data-lucide="user-x"></i><div>没有找到这个人</div></div>';
    } else {
      list.forEach(function (c) {
        g.insertAdjacentHTML('beforeend',
          '<div class="card hover person" data-id="' + c.id + '">' +
          '<div class="avatar">' + MY.initial(c.name, c.avatar) + '</div>' +
          '<b>' + esc(c.name) + '</b>' +
          '<div class="role">' + esc(c.role || '同学') + (c.zodiac ? ' · ' + esc(c.zodiac) : '') + '</div>' +
          '<div class="motto">' + esc(c.motto || c.quote || '还没有留下座右铭') + '</div>' +
          '</div>');
      });
      g.querySelectorAll('.person').forEach(function (n) {
        n.addEventListener('click', function () {
          var id = parseInt(n.getAttribute('data-id'), 10);
          var c = (d().classmates || []).filter(function (x) { return +x.id === id; })[0];
          if (c) MY.personModal(c);
        });
      });
    }

    var input = $('#rosterSearch');
    input.addEventListener('input', function () {
      MY._rosterQ = this.value;
      $('#rosterClear').classList.toggle('on', !!this.value);
      clearTimeout(MY._rq);
      MY._rq = setTimeout(function () {
        MY.renderRoster();
        var el = $('#rosterSearch');
        el.focus();
        try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {}
      }, 220);
    });
    $('#rosterClear').addEventListener('click', function () {
      MY._rosterQ = '';
      MY.renderRoster();
    });
    MY.icons(host);
  };

  MY.personModal = function (c) {
    var rows = [
      ['现在在', c.location], ['家乡', c.hometown], ['星座', c.zodiac],
      ['生日', c.birthday], ['梦想', c.dream], ['喜欢吃的', c.food],
      ['喜欢听的', c.song], ['座右铭', c.motto], ['一句话', c.quote]
    ].filter(function (r) { return r[1]; });
    MY.modal(
      '<h3>' + esc(c.name) + '</h3><div class="sub">' + esc(c.role || '同学') + '</div>' +
      '<div class="avatar lg" style="margin:0 auto 20px">' + MY.initial(c.name, c.avatar) + '</div>' +
      rows.map(function (r) { return '<div class="kv"><span class="k">' + r[0] + '</span><span class="v">' + esc(r[1]) + '</span></div>'; }).join('') +
      '<div style="display:flex;gap:10px;margin-top:22px">' +
      '<button class="btn wide" id="pmChat"><i data-lucide="message-circle"></i> 发消息</button>' +
      '<button class="btn primary wide" id="pmHi"><i data-lucide="hand"></i> 打个招呼</button>' +
      '</div>'
    );
    $('#pmChat').addEventListener('click', function () {
      MY.closeModal();
      MY.go('chat');
      setTimeout(function () { MY.chat && MY.chat.setTarget(c.name); }, 120);
    });
    $('#pmHi').addEventListener('click', function () {
      MY.closeModal();
      MY.interactTab('guestbook');
      setTimeout(function () {
        var t = $('#gbContent');
        if (t) { t.value = '@' + c.name + ' '; t.focus(); }
      }, 150);
    });
  };

  // 老师卡片：只展示教师资料（不进同学录、不参与猜同学、不算同班同学人数）
  MY.teacherModal = function (t) {
    var rows = [
      ['任教学科', t.subject], ['职称 / 身份', t.title],
      ['给学生的一句话', t.motto], ['老师寄语', t.quote]
    ].filter(function (r) { return r[1]; });
    MY.modal(
      '<h3>' + esc(t.name) + '</h3><div class="sub">老师</div>' +
      '<div class="avatar lg" style="margin:0 auto 20px">' + MY.initial(t.name, t.avatar) + '</div>' +
      (rows.length ? rows.map(function (r) { return '<div class="kv"><span class="k">' + r[0] + '</span><span class="v">' + esc(r[1]) + '</span></div>'; }).join('')
                  : '<div class="sub" style="text-align:center">老师还没有填写资料</div>')
    );
  };

  /* ---------------- 班级公众号（嵌在纪念册里） ---------------- */
  MY.renderGzh = function () {
    var host = $('#v-gzh');
    if (!host) return;
    var headHtml = '<div class="head reveal"><div class="eyebrow">Chapter 09</div><h2>班级公众号</h2>' +
      '<p>老师公众号里的文章，直接搬进纪念册里看。</p></div>';
    host.innerHTML = headHtml + '<div class="gzh-empty">正在加载文章…</div>';
    fetch('gzh.php?ajax=list', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) throw new Error('bad');
        var list = d.articles || [];
        if (!list.length) {
          host.innerHTML = headHtml + '<div class="gzh-empty"><span class="big">📰</span>还没有搬过来文章。<br>管理员打开「班级公众号」独立页（gzh.php）可以同步老师的文章。</div>';
          return;
        }
        host.innerHTML = headHtml +
          '<div class="gzh-grid">' + list.map(function (a) {
            return '<div class="card hover gzh-card" data-aid="' + esc(a.aid) + '">' +
              (a.cover ? '<img class="thumb" src="' + esc(a.cover) + '" alt="" loading="lazy">' : '<div class="thumb empty">📄</div>') +
              '<div class="cbody"><h3>' + esc(a.title) + '</h3>' +
              (a.digest ? '<div class="dg">' + esc(a.digest) + '</div>' : '') +
              '<div class="cm"><span class="tag">' + esc(a.author || d.nick || '') + '</span>' +
              '<span>' + esc(a.publish_text || '') + '</span>' +
              ((+a.images > 0) ? '<span>· ' + (+a.images) + ' 图</span>' : '') +
              '</div></div></div>';
          }).join('') + '</div>';
        host.querySelectorAll('.gzh-card').forEach(function (c) {
          c.addEventListener('click', function () { MY.openGzh(c.getAttribute('data-aid')); });
        });
      })
      .catch(function () {
        host.innerHTML = headHtml + '<div class="gzh-empty">文章加载失败，<a href="gzh.php" style="color:var(--brand-2)">点这里打开公众号页</a></div>';
      });
  };

  MY.openGzh = function (aid) {
    var rd = $('#gzhReader');
    if (!rd) {
      rd = document.createElement('div');
      rd.className = 'reader';
      rd.id = 'gzhReader';
      rd.innerHTML = '<div class="reader-bar">' +
        '<button class="btn sm ghost" id="gzhReaderBack">‹ 返回</button>' +
        '<div class="rt" id="gzhReaderTitle"></div></div>' +
        '<div class="reader-scroll" id="gzhReaderScroll"></div>';
      document.body.appendChild(rd);
      $('#gzhReaderBack').addEventListener('click', MY.closeGzh);
    }
    var sc = $('#gzhReaderScroll');
    $('#gzhReaderTitle').textContent = '加载中…';
    sc.innerHTML = '<div class="gzh-empty" style="color:#c8ccda">正在打开文章…</div>';
    rd.classList.add('on');
    document.body.style.overflow = 'hidden';
    fetch('gzh.php?ajax=detail&aid=' + encodeURIComponent(aid), { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) { MY.toast && MY.toast(d && d.error || '打不开', 'bad'); MY.closeGzh(); return; }
        var a = d.article;
        $('#gzhReaderTitle').textContent = a.title || '';
        sc.innerHTML = '<div class="paper">' +
          '<h1>' + esc(a.title) + '</h1>' +
          '<div class="meta"><span>' + esc(a.author || '') + '</span><span>' + esc(a.publish_text || '') + '</span></div>' +
          '<div class="gzh-content">' + (a.content || '<p style="color:#8a90a2">正文没抓到</p>') + '</div>' +
          '<div class="src"><span>来源：' + esc(a.author || '') + ' 公众号</span>' +
          '<a href="' + esc(a.url) + '" target="_blank" rel="noopener">看原文 ↗</a></div></div>';
        sc.scrollTop = 0;
      })
      .catch(function () { $('#gzhReaderTitle').textContent = '加载失败'; });
  };
  MY.closeGzh = function () {
    var rd = $('#gzhReader');
    if (rd) rd.classList.remove('on');
    document.body.style.overflow = '';
  };

  /* ---------------- 寄语 ---------------- */
  MY.renderQuotes = function () {
    var host = $('#v-quotes');
    if (!host) return;
    var list = d().messages || [];
    host.innerHTML =
      '<div class="head reveal"><div class="eyebrow">Chapter 04</div><h2>毕业寄语</h2>' +
      '<p>有些话现在看着笑，以后看着哭。</p></div>' +
      '<div class="quotes">' + (list.length ? list.map(function (m, i) {
        return '<div class="card quote-card reveal" style="transition-delay:' + (i * 40) + 'ms">' +
          '<p>' + MY.parseRich(m.content) + '</p>' +
          '<div class="who"><div class="avatar sm">' + MY.initial(m.author, m.avatar) + '</div>' +
          '<div><b>' + esc(m.author || '匿名') + '</b><span>' + esc(m.role || '') + '</span></div></div>' +
          '</div>';
      }).join('') : '<div class="empty"><i data-lucide="quote"></i><div>寄语还空着</div></div>') + '</div>';
    MY.icons(host);
  };

  /* ---------------- 回忆录（= 班主任公众号文章时间线） ---------------- */
  MY.renderMemories = function () {
    var host = $('#v-memories');
    if (!host) return;
    var head = '<div class="head reveal"><div class="eyebrow">Chapter 05</div><h2>回忆录</h2>' +
      '<p>班主任在公众号里写下的班级故事，按时间排在这里。</p></div>';
    host.innerHTML = head + '<div class="empty"><i data-lucide="clock"></i><div>正在翻回忆…</div></div>';
    MY.icons(host);
    fetch('gzh.php?ajax=list', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) throw new Error('bad');
        var list = d.articles || [];
        if (!list.length) { MY.renderMemoriesFallback(host, head); return; }
        var then = MY.pickMemory();
        host.innerHTML = head +
          (then ? '<div class="thennow reveal"><div class="mark">那年今日</div>' +
            '<div class="txt">' + esc(then.title) + ' — ' + esc(then.description || '') +
            '<small>' + esc(then.date || '') + ' · ' + esc(then.type || '日常') + '</small></div></div>' : '') +
          '<div class="mini" style="color:var(--dim-2);margin-bottom:16px">' +
            '共 ' + list.length + ' 篇 · 均来自班主任的公众号「' + esc(d.nick || '') + '」，点开看全文</div>' +
          '<div class="timeline">' + list.map(function (a, i) {
            var who = a.author || d.nick || '';
            return '<div class="tl-item reveal" style="transition-delay:' + Math.min(i, 10) * 30 + 'ms">' +
              '<div class="card gzh-tl" data-aid="' + esc(a.aid) + '" role="button" tabindex="0">' +
              '<div class="tl-date">' + esc(a.publish_text || '') + '</div>' +
              '<h3>' + esc(a.title || '') + '</h3>' +
              (a.digest ? '<p>' + esc(a.digest) + '</p>' : '') +
              '<div class="gzh-tl-meta">' +
                '<span class="tag">' + esc(who) + ' 写</span>' +
                '<span>来源：班主任公众号「' + esc(d.nick || '') + '」</span>' +
                ((+a.images > 0) ? '<span>· ' + (+a.images) + ' 图</span>' : '') +
              '</div></div></div>';
          }).join('') + '</div>';
        host.querySelectorAll('.gzh-tl').forEach(function (el) {
          el.addEventListener('click', function () { MY.openGzh(el.getAttribute('data-aid')); });
        });
        MY.icons(host);
        MY.initReveal();
      })
      .catch(function () { MY.renderMemoriesFallback(host, head); });
  };

  // 公众号还没搬文章时，退回原来的手动回忆录
  MY.renderMemoriesFallback = function (host, head) {
    var list = (d().memories || []).slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
    host.innerHTML = (head || '') +
      '<div class="timeline">' + (list.length ? list.map(function (m, i) {
        return '<div class="tl-item reveal" style="transition-delay:' + (i * 30) + 'ms">' +
          '<div class="card"><div class="tl-date">' + esc(m.date || '') + '</div>' +
          '<h3>' + esc(m.title || '') + '</h3><p>' + MY.parseRich(m.description || '') + '</p>' +
          (m.type ? '<span class="tag" style="margin-top:10px;display:inline-block">' + esc(m.type) + '</span>' : '') +
          '</div></div>';
      }).join('') : '<div class="empty"><i data-lucide="clock"></i><div>时间线上还没记事儿，等管理员同步班主任公众号文章</div></div>') + '</div>';
    MY.icons(host);
    MY.initReveal();
  };

  MY.pickMemory = function () {
    var list = d().memories || [];
    if (!list.length) return null;
    var seed = new Date().getDate() + new Date().getMonth() * 31;
    return list[seed % list.length];
  };

  MY.randomMemory = function () {
    var list = d().memories || [];
    if (!list.length) { MY.toast('回忆录还空着'); return; }
    var m = list[Math.floor(Math.random() * list.length)];
    MY.modal('<div class="tiny" style="color:var(--brand-2);margin-bottom:12px">随机一段旧时光</div>' +
      '<h3 style="text-align:left">' + esc(m.title) + '</h3>' +
      '<div class="sub" style="text-align:left;margin-bottom:16px">' + esc(m.date || '') + '</div>' +
      '<p style="font-size:14px;line-height:1.9;color:var(--dim)">' + MY.parseRich(m.description || '') + '</p>' +
      '<button class="btn primary wide" style="margin-top:22px" onclick="MY.randomMemory()">再抽一段</button>');
  };

  /* ---------------- 账单 ---------------- */
  MY.renderStats = function () {
    var host = $('#v-stats');
    if (!host) return;
    var x = d();
    var base = x.stats || [];
    var metrics = [
      ['同班同学', (x.classmates || []).length],
      ['相册照片', (x.photos || []).length],
      ['留言条数', (x.guestbook || []).length],
      ['签到人次', (x.checkins || []).length],
      ['时光胶囊', (x.capsules || []).length],
      ['回忆片段', (x.memories || []).length]
    ];
    var max = Math.max.apply(null, metrics.map(function (m) { return m[1]; }).concat([1]));

    // 班级之最：从现有数据里现算，不依赖后端额外接口
    var gb = x.guestbook || [], ck = x.checkins || [], mem = x.memories || [];
    var byNick = {}, byDay = {};
    gb.forEach(function (g) { var n = g.name || g.nick; if (n) byNick[n] = (byNick[n] || 0) + 1; });
    ck.forEach(function (c) {
      var day = String(c.created_at || c.date || '').slice(0, 10);
      if (day) byDay[day] = (byDay[day] || 0) + 1;
    });
    function topKey(o) {
      var best = null;
      Object.keys(o).forEach(function (k) { if (!best || o[k] > o[best]) best = k; });
      return best ? [best, o[best]] : null;
    }
    var talker = topKey(byNick);
    var hot = gb.slice().sort(function (a, b) { return (+b.likes || 0) - (+a.likes || 0); })[0];
    var busiest = topKey(byDay);
    var longest = mem.slice().sort(function (a, b) {
      return String(b.description || b.content || '').length - String(a.description || a.content || '').length;
    })[0];
    var picks = [
      { k: '话最多的人', v: talker ? talker[0] : '还空着', s: talker ? talker[1] + ' 条留言' : '等你来写', i: 'message-circle' },
      { k: '最受欢迎的一句', v: hot ? '“' + String(hot.content || '').slice(0, 14) + (String(hot.content || '').length > 14 ? '…' : '') + '”' : '还没有', s: hot ? (+hot.likes || 0) + ' 个赞' : '', i: 'heart' },
      { k: '最热闹的一天', v: busiest ? busiest[0] : '还没有', s: busiest ? busiest[1] + ' 人来签到' : '', i: 'flame' },
      { k: '最长的一段回忆', v: longest ? String(longest.title || '那段日子') : '还没有', s: longest ? String(longest.description || longest.content || '').length + ' 字' : '', i: 'book-open' }
    ];

    host.innerHTML =
      '<div class="head reveal"><div class="eyebrow">Chapter 06</div><h2>四年账单</h2>' +
      '<p>四年的账，算算值不值。</p></div>' +
      '<div class="stats">' + base.map(function (s) {
        return '<div class="card stat reveal"><i data-lucide="' + esc(s.icon || 'star') + '"></i>' +
          '<b data-num="' + (+s.num || 0) + '">' + (+s.num || 0) + '</b><span>' + esc(s.label || '') + '</span></div>';
      }).join('') + '</div>' +
      '<div class="stats-body">' +
        '<div class="card bars reveal"><div class="tiny" style="margin-bottom:18px">班级数据</div>' +
        metrics.map(function (m) {
          var pct = Math.round(m[1] / max * 100);
          return '<div class="bar-row"><span class="lab">' + m[0] + '</span>' +
            '<span class="bar-track"><span class="bar-fill" data-w="' + pct + '" style="width:' + pct + '%"></span></span>' +
            '<span class="val">' + m[1] + '</span></div>';
        }).join('') + '</div>' +
        '<div class="card picks reveal"><div class="tiny" style="margin-bottom:14px">班级之最</div>' +
        picks.map(function (p) {
          return '<div class="pick"><i data-lucide="' + p.i + '"></i><div><span>' + p.k + '</span>' +
            '<b>' + esc(p.v) + '</b>' + (p.s ? '<em>' + esc(p.s) + '</em>' : '') + '</div></div>';
        }).join('') + '</div>' +
      '</div>' +
      '<div class="stats-cta reveal"><p>账面上只有数字，故事还得靠你补。</p>' +
      '<button class="btn" data-go="interact"><i data-lucide="pen-line"></i>去互动区写两句</button></div>';
    MY.icons(host);
  };

  MY.animateStats = function () {
    if (document.documentElement.classList.contains('still')) return;
    MY.$$('#v-stats .bar-fill').forEach(function (b) { b.style.width = '0'; });
    MY.$$('#v-stats [data-num]').forEach(function (el) {
      var target = parseInt(el.getAttribute('data-num'), 10) || 0;
      var t0 = performance.now();
      (function step(now) {
        var p = Math.min(1, (now - t0) / 1100), e = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(e * target).toLocaleString();
        if (p < 1) requestAnimationFrame(step);
      })(performance.now());
    });
    setTimeout(function () {
      MY.$$('#v-stats .bar-fill').forEach(function (b) {
        b.style.width = b.getAttribute('data-w') + '%';
      });
    }, 120);
  };

  /* ---------------- 互动骨架 ---------------- */
  MY.renderInteract = function () {
    var host = $('#v-interact');
    if (!host) return;
    var tabs = [
      ['guestbook', 'message-square', '留言板'],
      ['capsule', 'lock', '时光胶囊'],
      ['checkin', 'calendar-check', '签到墙'],
      ['mood', 'flame', '心情日历'],
      ['poll', 'vote', '班级投票'],
      ['rank', 'trophy', '活跃榜'],
      ['guess', 'gamepad-2', '猜同学'],
      ['format', 'rotate-ccw', '回忆格式化']
    ];
    host.innerHTML =
      '<div class="head reveal"><div class="eyebrow">Chapter 07</div><h2>互动</h2>' +
      '<p>留言、封存、签到、投票——把这里用得热一点。</p></div>' +
      '<div class="tabs" id="interactTabs">' + tabs.map(function (t) {
        return '<span class="tab" data-tab="' + t[0] + '"><i data-lucide="' + t[1] + '"></i>' + t[2] + '</span>';
      }).join('') + '</div>' +
      tabs.map(function (t) {
        return '<div class="tabpane" id="pane-' + t[0] + '"></div>';
      }).join('');
    MY.icons(host);
    MY.$$('#interactTabs .tab').forEach(function (t) {
      t.addEventListener('click', function () { MY.interactTab(t.getAttribute('data-tab')); });
    });
    MY.interactTab(MY._itab || 'guestbook', true);
  };

  MY.interactTab = function (name, noNav) {
    MY._itab = name;
    if (!noNav) MY.go('interact');
    MY.$$('#interactTabs .tab').forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.classList.toggle('on', on);
      // 手机端 tab 横向可滚，选中项滚到中间，不然最后一个 tab 根本看不到
      if (on && t.scrollIntoView) {
        try { t.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
      }
    });
    MY.$$('#v-interact .tabpane').forEach(function (p) {
      p.classList.toggle('on', p.id === 'pane-' + name);
    });
    var fn = {
      guestbook: MY.renderGuestbook,
      capsule: MY.renderCapsule,
      checkin: MY.renderCheckin,
      mood: MY.renderMood,
      poll: MY.renderPoll,
      rank: MY.renderRank,
      guess: MY.renderGuess,
      format: MY.renderFormat
    }[name];
    if (fn) fn();
    MY.icons();
  };

  /* ---------------- 灯箱 / 弹窗 ---------------- */
  var lb = { list: [], i: 0 };

  function pStat(id) {
    var arr = d().photoStats || [];
    for (var i = 0; i < arr.length; i++) if (+arr[i].id === +id) return arr[i];
    return { id: id, likes: 0, comments: 0 };
  }
  function pLiked(id) { return (d().photoLiked || []).indexOf(+id) >= 0; }

  function lbDraw() {
    var p = lb.list[lb.i];
    if (!p) return;
    $('#lbImg').src = p.url;
    $('#lbCap').innerHTML = '<b>' + esc(p.title || '无题') + '</b><span>' + esc(p.date || '') +
      ' · ' + (lb.i + 1) + ' / ' + lb.list.length + '</span>';
    var st = pStat(p.id);
    $('#lbLikeN').textContent = st.likes || 0;
    $('#lbCmtN').textContent = st.comments || 0;
    $('#lbLike').classList.toggle('on', pLiked(p.id));
    MY.lbComments(p);
  }

  MY.lbComments = function (p) {
    var box = $('#lbCmtList');
    if (!box) return;
    box.innerHTML = '<div class="lb-hint">正在翻这一页…</div>';
    MY.api.post('photo_comments', { photo_id: p.id }).then(function (rows) {
      rows = rows || [];
      if (!rows.length) {
        box.innerHTML = '<div class="lb-hint">这张还没人说话，你来当第一个。</div>';
        return;
      }
      box.innerHTML = rows.slice(0, 30).map(function (c) {
        return '<div class="lb-cmt"><b>' + esc(c.name || '匿名') + '</b>' +
          '<span class="w">' + MY.fmtWhen(c.created_at) + '</span>' +
          '<div>' + esc(c.content) + '</div></div>';
      }).join('');
    }).catch(function () { box.innerHTML = ''; });
  };

  function lbBind() {
    if (lb._bound) return;
    lb._bound = true;
    $('#lbClose').addEventListener('click', function () { $('#lightbox').classList.remove('on'); });
    $('#lbPrev').addEventListener('click', function () { MY._lbStep(-1); });
    $('#lbNext').addEventListener('click', function () { MY._lbStep(1); });
    $('#lightbox').addEventListener('click', function (e) {
      if (e.target.id === 'lightbox' || e.target.id === 'lbImg') $('#lightbox').classList.remove('on');
    });
    $('#lbLike').addEventListener('click', function () {
      var p = lb.list[lb.i];
      if (!p) return;
      MY.api.post('photo_like', { photo_id: p.id, who: (MY.state.me || '同学') + '#' + MY.who() }).then(function (r) {
        if (!r || !r.ok) { MY.toast('点赞没成功', 'bad'); return; }
        var stats = d().photoStats || (d().photoStats = []);
        var hit = null;
        stats.forEach(function (s) { if (+s.id === +p.id) hit = s; });
        if (!hit) { hit = { id: +p.id, likes: 0, comments: 0 }; stats.push(hit); }
        hit.likes = r.likes;
        var liked = d().photoLiked || (d().photoLiked = []);
        var k = liked.indexOf(+p.id);
        if (r.liked && k < 0) liked.push(+p.id);
        if (!r.liked && k >= 0) liked.splice(k, 1);
        $('#lbLikeN').textContent = r.likes;
        $('#lbLike').classList.toggle('on', !!r.liked);
        MY.renderGallery();
      });
    });
    $('#lbCmtBtn').addEventListener('click', function () {
      $('#lbCmtInput').focus();
      $('#lbCmtList').classList.toggle('fold');
    });
    $('#lbCmtSend').addEventListener('click', function () { sendCmt(); });
    $('#lbCmtInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); sendCmt(); }
    });
    function sendCmt() {
      var p = lb.list[lb.i];
      var el = $('#lbCmtInput');
      var txt = (el.value || '').trim();
      if (!p || !txt) return;
      MY.api.post('photo_comment', { photo_id: p.id, name: MY.state.me || '匿名', content: txt }).then(function (r) {
        if (r && r.ok) {
          el.value = '';
          var stats = d().photoStats || (d().photoStats = []);
          var hit = null;
          stats.forEach(function (s) { if (+s.id === +p.id) hit = s; });
          if (!hit) { hit = { id: +p.id, likes: 0, comments: 0 }; stats.push(hit); }
          hit.comments = (hit.comments || 0) + 1;
          $('#lbCmtN').textContent = hit.comments;
          $('#lbCmtList').classList.remove('fold');
          MY.lbComments(p);
          MY.toast('留在这张上了', 'ok');
        } else {
          MY.toast('没发出去，再试一次', 'bad');
        }
      });
    }
    $('#lbCard').addEventListener('click', function () {
      var p = lb.list[lb.i];
      MY.makeCard(p);
    });
  }

  MY.lightbox = function (list, i) {
    lb.list = list; lb.i = i;
    lbBind();
    lbDraw();
    $('#lightbox').classList.add('on');
    MY.icons($('#lbPanel'));
    MY._lbDraw = lbDraw;
    MY._lbStep = function (dir) {
      if (!lb.list.length) return;
      lb.i = (lb.i + dir + lb.list.length) % lb.list.length;
      lbDraw();
    };
  };

  MY.modal = function (html) {
    var m = $('#modal');
    $('#modalBody').innerHTML = html +
      '<button class="icon-btn x" id="modalX"><i data-lucide="x"></i></button>';
    m.classList.add('on');
    $('#modalX').addEventListener('click', MY.closeModal);
    MY.icons(m);
  };
  MY.closeModal = function () {
    $('#modal').classList.remove('on');
    var bx = $('#modal .box');
    if (bx) { bx.style.width = ''; bx.style.maxWidth = ''; }
  };

  /* ---------------- 打印 ---------------- */
  MY.printBook = function () {
    MY.go('home');
    setTimeout(function () { window.print(); }, 300);
  };
})();
