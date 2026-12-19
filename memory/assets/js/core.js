/* =========================================================
   core.js — 运行时、数据适配、路由、主题、提示
   ========================================================= */
(function () {
  'use strict';

  var MY = window.MY = window.MY || {};
  MY.isDemo = !!window.MEMORY_DEMO;
  MY.boot = window.MEMORY_BOOT || {};
  MY.state = {
    me: '',
    role: localStorage.getItem('memory_role') || sessionStorage.getItem('memory_role') || '',   // admin / student / teacher / guest
    userType: sessionStorage.getItem('memory_role') || '',
    data: null,
    view: 'home',
    theme: (new URLSearchParams(location.search).get('theme')) || localStorage.getItem('memory_theme') || 'dark',
    liked: JSON.parse(localStorage.getItem('memory_liked') || '{}'),
    voted: JSON.parse(localStorage.getItem('memory_voted') || '{}'),
    pollOpen: false
  };

  /* ---------------- 工具 ---------------- */
  MY.$ = function (s, r) { return (r || document).querySelector(s); };
  MY.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  MY.esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  MY.parseRich = function (text) {
    var s = MY.esc(text);
    s = s.replace(/`([^`]+)`/g, '<code style="background:rgba(124,108,255,.14);padding:1px 5px;border-radius:4px;font-family:var(--mono);font-size:12px">$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/\*([^*]+)\*/g, '<i style="color:var(--brand-2)">$1</i>');
    s = s.replace(/@([\u4e00-\u9fa5A-Za-z0-9_]{1,20})/g, '<span class="at">@$1</span>');
    s = s.replace(/\n/g, '<br>');
    return s;
  };
  MY.initial = function (name, avatar) {
    if (avatar) return MY.esc(avatar);
    return MY.esc((name || '?').slice(0, 1));
  };
  MY.pad = function (n) { return n < 10 ? '0' + n : '' + n; };
  MY.parseTime = function (s) {
    if (!s) return null;
    if (s instanceof Date) return s;
    var t = new Date(String(s).replace(/-/g, '/'));
    return isNaN(t) ? null : t;
  };
  MY.fmtWhen = function (s) {
    var t = MY.parseTime(s);
    if (!t) return '';
    var diff = (Date.now() - t.getTime()) / 1000;
    if (diff < 0) return t.getMonth() + 1 + '月' + t.getDate() + '日';
    if (diff < 60) return '刚刚';
    if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
    if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
    if (diff < 86400 * 7) return Math.floor(diff / 86400) + ' 天前';
    return (t.getMonth() + 1) + '月' + t.getDate() + '日';
  };
  MY.dayKey = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + MY.pad(d.getMonth() + 1) + '-' + MY.pad(d.getDate());
  };

  MY.toast = function (msg, kind) {
    var t = MY.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast on ' + (kind || '');
    clearTimeout(MY._tt);
    MY._tt = setTimeout(function () { t.className = 'toast ' + (kind || ''); }, 2400);
  };

  MY.icons = function (root) {
    if (window.lucide && window.lucide.createIcons) {
      try { window.lucide.createIcons({ root: root || document.body }); } catch (e) {}
    }
  };

  /* ---------------- 数据层 ---------------- */
  var DemoAPI = {
    call: function (action, payload) {
      var mock = window.MEMORY_MOCK;
      if (!mock || typeof mock.handle !== 'function') return Promise.resolve(null);
      return new Promise(function (resolve) {
        setTimeout(function () { resolve(mock.handle(action, payload || {})); }, 60);
      });
    }
  };

  MY.api = {
    get: function (action, params) {
      if (MY.isDemo) return DemoAPI.call(action, params || {});
      var q = new URLSearchParams();
      Object.keys(params || {}).forEach(function (k) {
        if (params[k] != null) q.append(k, params[k]);
      });
      var url = 'api.php?action=' + encodeURIComponent(action) + (q.toString() ? '&' + q : '');
      return fetch(url, { credentials: 'same-origin' }).then(function (r) {
        return r.json().catch(function () { return null; });
      });
    },
    post: function (action, data) {
      if (MY.isDemo) return DemoAPI.call(action, data || {});
      var fd = new FormData();
      Object.keys(data || {}).forEach(function (k) {
        if (data[k] != null) fd.append(k, data[k]);
      });
      return fetch('api.php?action=' + encodeURIComponent(action), {
        method: 'POST', body: fd, credentials: 'same-origin'
      }).then(function (r) {
        return r.json().catch(function () { return null; });
      });
    }
  };

  /* ---------------- 主题 ---------------- */
  MY.applyTheme = function (t) {
    MY.state.theme = t;
    if (t === 'light') document.body.setAttribute('data-theme', 'light');
    else document.body.removeAttribute('data-theme');
    localStorage.setItem('memory_theme', t);
    var b = MY.$('#themeBtn');
    if (b) { b.innerHTML = '<i data-lucide="' + (t === 'light' ? 'moon' : 'sun') + '"></i>'; MY.icons(b); }
  };
  MY.toggleTheme = function () {
    MY.applyTheme(MY.state.theme === 'light' ? 'dark' : 'light');
  };

  /* ---------------- 路由 ---------------- */
  var VIEWS = ['home', 'gallery', 'roster', 'quotes', 'memories', 'stats', 'interact', 'chat'];
  MY.go = function (v, silent) {
    if (VIEWS.indexOf(v) < 0) v = 'home';
    MY.state.view = v;
    MY.$$('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'v-' + v); });
    MY.$$('.rail-item[data-view]').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-view') === v); });
    MY.$$('.tabbar .tb').forEach(function (a) { a.classList.toggle('on', a.getAttribute('data-view') === v); });
    if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
    window.scrollTo({ top: 0, behavior: silent ? 'auto' : 'smooth' });
    if (v === 'chat') MY.chat && MY.chat.start();
    else MY.chat && MY.chat.stop();
    if (v === 'stats') MY.animateStats();
    if (v === 'memories') MY.renderMemories && MY.renderMemories();
    var main = MY.$('.main');
    if (main) main.scrollTop = 0;
  };

  /* ---------------- 大厅骨架 ---------------- */
  MY.buildShell = function () {
    var b = MY.boot;
    var nav = [
      ['home', 'sparkles', '序章', '01'],
      ['gallery', 'images', '相册', '02'],
      ['roster', 'users', '名册', '03'],
      ['quotes', 'quote', '寄语', '04'],
      ['memories', 'clock', '回忆录', '05'],
      ['stats', 'bar-chart-3', '账单', '06'],
      ['interact', 'messages-square', '互动', '07'],
      ['chat', 'message-circle', '聊天室', '08']
    ];
    var rail = MY.$('#rail');
    if (rail) {
      rail.innerHTML =
        '<div class="rail-label">Chapters</div>' +
        nav.map(function (n) {
          return '<a class="rail-item" data-view="' + n[0] + '"><span class="no">' + n[3] + '</span>' +
            '<i data-lucide="' + n[1] + '"></i><span>' + n[2] + '</span></a>';
        }).join('') +
        '<div class="rail-foot">' +
        '<a class="rail-item" href="gzh.php"><span class="no">·</span><i data-lucide="newspaper"></i><span>班级公众号</span></a>' +
        '<a class="rail-item" id="railProfile"><span class="no">·</span><i data-lucide="user"></i><span>我的资料</span></a>' +
        '<a class="rail-item" id="railPrint"><span class="no">·</span><i data-lucide="printer"></i><span>打印纪念册</span></a>' +
        '</div>';
    }
    var tb = MY.$('#tabbar');
    if (tb) {
      tb.innerHTML = nav.slice(0, 6).map(function (n) {
        return '<a class="tb" data-view="' + n[0] + '"><i data-lucide="' + n[1] + '"></i><span>' + n[2] + '</span></a>';
      }).join('');
    }
    MY.$$('[data-view]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        MY.go(a.getAttribute('data-view'));
      });
    });
    var gn = MY.$('#brandName');
    if (gn) gn.textContent = b.site_title || '班级纪念册';
    document.title = (b.site_title || '我们的四年') + ' · 纪念册';
  };

  /* ---------------- 门禁 ---------------- */
  MY.gate = function () {
    var gate = MY.$('#gate');
    var nameEl = MY.$('#gateName');
    var pwdEl = MY.$('#gatePwd');
    var btn = MY.$('#gateBtn');
    if (!gate) { MY.start(); return; }

    var saved = localStorage.getItem('memory_me');
    if (saved) { nameEl.value = saved; }
    if (sessionStorage.getItem('memory_gate') === '1' || (MY.isDemo && window.MEMORY_AS)) {
      MY.state.me = window.MEMORY_AS || saved || '同学';
      if (MY.state.role && MY.state.role !== 'admin') MY.state.userType = MY.state.role;
      gate.classList.add('hide');
      MY.start();
      return;
    }

    function fail() {
      pwdEl.classList.add('err');
      setTimeout(function () { pwdEl.classList.remove('err'); }, 500);
    }
    function ok(name, type) {
      MY.state.me = name || '同学';
      MY.state.role = type || 'student';
      MY.state.userType = type || 'student';
      localStorage.setItem('memory_me', MY.state.me);
      try { localStorage.setItem('memory_role', MY.state.role); sessionStorage.setItem('memory_role', MY.state.role); } catch (e) {}
      sessionStorage.setItem('memory_gate', '1');
      gate.classList.add('hide');
      MY.start();
    }
    function submit() {
      var name = (nameEl.value || '').trim();
      var pwd = pwdEl.value || '';
      if (!pwd) { fail(); return; }
      if (name === 'admin') {
        MY.api.post('login_admin', { pwd: pwd }).then(function (res) {
          if (res && res.ok) location.href = 'admin.php';
          else { fail(); MY.toast('管理员密码不对', 'bad'); }
        });
        return;
      }
      btn.disabled = true;
      var req = name && name !== 'guest'
        ? MY.api.post('classmate_login', { name: name, pwd: pwd }).then(function (res) {
            if (res && res.ok) return res;
            // 不在同学表里 → 再试老师表（老师跟学生完全分开）
            return MY.api.post('teacher_login', { name: name, pwd: pwd }).then(function (tr) {
              if (tr && tr.ok) return tr;
              // 都不是 → 退回班级访客密码，昵称照样记住
              return MY.api.post('login_guest', { pwd: pwd }).then(function (r2) {
                if (r2 && r2.ok) { r2.guestName = name; return r2; }
                return res;
              });
            });
          })
        : MY.api.post('login_guest', { pwd: pwd });
      req.then(function (res) {
        btn.disabled = false;
        if (res && res.ok) {
          ok(res.guestName || name, res.guestName ? 'guest' : (res.type || 'student'));
        } else {
          fail();
          MY.toast((res && (res.error || res.msg)) || '密码不对', 'bad');
        }
      }).catch(function () {
        btn.disabled = false;
        fail();
      });
    }
    btn.addEventListener('click', submit);
    pwdEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    nameEl.addEventListener('keydown', function (e) { if (e.key === 'Enter') pwdEl.focus(); });
    setTimeout(function () { pwdEl.focus(); }, 300);
  };

  MY.enter = function (name) {
    var w = MY.$('#welcome');
    if (!w || window.MEMORY_NOWELCOME) return;
    MY.$('#welcomeText').textContent = name ? '欢迎回班，' + name : '欢迎回班';
    w.classList.remove('hide');
    setTimeout(function () { w.classList.add('hide'); }, 1700);
  };

  /* ---------------- 设备标识（点赞记名用） ---------------- */
  MY.who = function () {
    var k = 'memory_who', v = localStorage.getItem(k);
    if (!v) {
      v = 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      localStorage.setItem(k, v);
    }
    return v;
  };

  /* ---------------- 全局搜索 ---------------- */
  MY.searchOpen = function () {
    if (!MY.state.data) { MY.toast('还没加载完，稍等一下'); return; }
    var lbNow = MY.$('#lightbox');
    if (lbNow) lbNow.classList.remove('on');
    MY.modal(
      '<div class="search-box">' +
        '<div class="search-in"><i data-lucide="search"></i>' +
        '<input id="searchInput" class="input" placeholder="搜同学、照片、留言、回忆…" autocomplete="off">' +
        '<kbd>Esc</kbd></div>' +
        '<div class="search-res" id="searchRes"></div>' +
      '</div>');
    var inp = MY.$('#searchInput');
    var bx = MY.$('#modal .box');
    if (bx) { bx.style.width = '100%'; bx.style.maxWidth = '660px'; }
    inp.focus();
    inp.addEventListener('input', function () { MY.searchRun(inp.value); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var f = MY.$('#searchRes .sr');
        if (f) f.click();
      }
    });
    MY.searchRun('');
  };

  MY.searchRun = function (q) {
    var box = MY.$('#searchRes');
    if (!box) return;
    var x = MY.state.data || {};
    q = (q || '').trim().toLowerCase();
    function hit(s) { return String(s || '').toLowerCase().indexOf(q) >= 0; }
    var groups = [];

    if (q) {
      var people = (x.classmates || []).filter(function (c) {
        return [c.name, c.role, c.zodiac, c.motto, c.location, c.hometown].some(hit);
      }).slice(0, 6);
      if (people.length) groups.push(['同学', people.map(function (c) {
        return {
          t: c.name, s: (c.role || '同学') + (c.zodiac ? ' · ' + c.zodiac : ''),
          go: function () { MY.go('roster'); MY.personModal(c); }
        };
      })]);

      var photos = (x.photos || []).filter(function (p) { return hit(p.title) || hit(p.date); });
      if (photos.length) groups.push(['照片', photos.slice(0, 4).map(function (p, i) {
        return {
          t: p.title || '无题', s: p.date || '',
          go: function () { MY.go('gallery'); setTimeout(function () { MY.lightbox(photos, i); }, 220); }
        };
      })]);

      var gb = (x.guestbook || []).filter(function (g) { return hit(g.content) || hit(g.name); });
      if (gb.length) groups.push(['留言', gb.slice(0, 4).map(function (g) {
        var plain = String(g.content || '').replace(/\*\*|`/g, '').replace(/@\S+/g, '');
        return {
          t: plain.slice(0, 26), s: (g.name || '') + ' · ' + MY.fmtWhen(g.created_at),
          go: function () { MY.go('interact'); MY.interactTab('guestbook'); }
        };
      })]);

      var mem = (x.memories || []).filter(function (m) { return hit(m.title) || hit(m.description) || hit(m.type); });
      if (mem.length) groups.push(['回忆', mem.slice(0, 4).map(function (m) {
        return {
          t: m.title || '那段日子', s: (m.date || '') + ' · ' + (m.type || ''),
          go: function () { MY.go('memories'); }
        };
      })]);
    }

    if (!q) {
      box.innerHTML = '<div class="search-tip">打两个字试试 · 也可以直接搜「班主任」「毕业」「篮球」</div>';
      MY.icons(box);
      return;
    }
    if (!groups.length) {
      box.innerHTML = '<div class="search-tip">没找到「' + MY.esc(q) + '」，换个词试试</div>';
      return;
    }
    box.innerHTML = groups.map(function (g) {
      return '<div class="search-group"><div class="sg-t">' + g[0] + '</div>' +
        g[1].map(function (it, i) {
          return '<div class="sr" data-g="' + g[0] + '" data-i="' + i + '"><b>' + MY.esc(it.t) + '</b><span>' + MY.esc(it.s) + '</span></div>';
        }).join('') + '</div>';
    }).join('');
    MY._searchHit = {};
    groups.forEach(function (g) { MY._searchHit[g[0]] = g[1]; });
    box.querySelectorAll('.sr').forEach(function (n) {
      n.addEventListener('click', function () {
        var g = MY._searchHit[n.getAttribute('data-g')][parseInt(n.getAttribute('data-i'), 10)];
        MY.closeModal();
        if (g && g.go) g.go();
      });
    });
    MY.icons(box);
  };

  /* ---------------- 纪念卡（canvas 导出） ---------------- */
  MY.makeCard = function (photo) {
    var b = MY.boot || {};
    var W = 1080, H = 1440;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    var PX = 90, PY = 360, PW = W - 180, PH = 760;

    function roundRect(x, y, w, h, r) {
      g.beginPath();
      g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
      g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
      g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
      g.closePath();
    }

    function drawText(txt, x, y, font, color, align, maxW) {
      g.font = font; g.fillStyle = color; g.textAlign = align || 'left'; g.textBaseline = 'alphabetic';
      if (maxW) {
        var line = '', lines = [];
        for (var i = 0; i < txt.length; i++) {
          if (g.measureText(line + txt[i]).width > maxW && line) { lines.push(line); line = txt[i]; }
          else line += txt[i];
        }
        lines.push(line);
        lines.forEach(function (l, i2) { g.fillText(l, x, y + i2 * 58); });
        return;
      }
      g.fillText(txt, x, y);
    }

    function base() {
      var bg = g.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0b0a16');
      bg.addColorStop(.55, '#151129');
      bg.addColorStop(1, '#1d1330');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);

      var rg = g.createRadialGradient(W * .82, H * .12, 0, W * .82, H * .12, W * .8);
      rg.addColorStop(0, 'rgba(240,180,106,.22)');
      rg.addColorStop(1, 'rgba(240,180,106,0)');
      g.fillStyle = rg; g.fillRect(0, 0, W, H);

      g.strokeStyle = 'rgba(255,255,255,.08)';
      g.strokeRect(48, 48, W - 96, H - 96);
    }

    function textPart() {
      drawText((b.site_year || '2023 — 2027'), PX, 120, '500 26px "SF Mono",Consolas,monospace', 'rgba(160,158,200,.85)');
      if (photo && photo.title) {
        drawText(photo.title, PX, 214, '700 68px "Songti SC","Noto Serif SC",serif', '#f3f0ff', 'left', W - 200);
        drawText(photo.date || '', PX, 268, '400 26px "SF Mono",Consolas,monospace', 'rgba(150,148,190,.95)');
      } else {
        drawText('我 们 的 四 年', PX, 220, '700 68px "Songti SC","Noto Serif SC",serif', '#f3f0ff');
      }

      var qy = 1240;
      drawText(b.site_quote || '四年不长，够记住每个人的脸。', PX, qy, '400 34px "Songti SC","Noto Serif SC",serif', 'rgba(214,208,240,.92)', 'left', W - 200);
      drawText((MY.state.me || '同学') + ' 收藏于 ' + MY.dayKey(), W - PX, qy + 62, '400 24px "Songti SC",serif', 'rgba(150,148,190,.75)', 'right');

      g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath();
      g.moveTo(PX, H - 110); g.lineTo(W - PX, H - 110); g.stroke();
      drawText('CLASS YEARBOOK · ' + (b.site_title || '我们的四年'), PX, H - 58, '400 22px "SF Mono",Consolas,monospace', 'rgba(150,148,190,.65)');
    }

    function placeholder() {
      g.save();
      g.fillStyle = 'rgba(124,108,255,.1)';
      roundRect(PX, PY, PW, PH, 28); g.fill();
      g.strokeStyle = 'rgba(124,108,255,.28)'; g.lineWidth = 2; g.stroke();
      g.restore();
      drawText('照 片', W / 2, PY + PH / 2 - 10, '700 64px "Songti SC","Noto Serif SC",serif', 'rgba(200,192,255,.5)', 'center');
      drawText('本地预览不渲染照片，部署后自动带上原图', W / 2, PY + PH / 2 + 56, '400 24px "Songti SC",serif', 'rgba(150,148,190,.5)', 'center');
    }

    function drawPhoto(im) {
      var s = Math.max(PW / im.width, PH / im.height);
      var dw = im.width * s, dh = im.height * s;
      g.save();
      roundRect(PX, PY, PW, PH, 28); g.clip();
      g.drawImage(im, PX + (PW - dw) / 2, PY + (PH - dh) / 2, dw, dh);
      var lg = g.createLinearGradient(0, PY + PH - 240, 0, PY + PH);
      lg.addColorStop(0, 'rgba(8,6,16,0)'); lg.addColorStop(1, 'rgba(8,6,16,.6)');
      g.fillStyle = lg; g.fillRect(PX, PY + PH - 240, PW, 240);
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2;
      roundRect(PX, PY, PW, PH, 28); g.stroke();
    }

    function save() {
      try {
        var url = cv.toDataURL('image/png');
        var a = document.createElement('a');
        a.href = url;
        a.download = '纪念卡_' + ((photo && photo.title) ? photo.title : '我们那年') + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        MY.toast('卡片已存到下载文件夹', 'ok');
      } catch (e) {
        MY.toast('导出失败，换个浏览器再试', 'bad');
      }
    }

    base();
    if (photo && photo.url && /^https?:$/.test(location.protocol)) {
      var im = new Image();
      im.onload = function () { drawPhoto(im); textPart(); save(); };
      im.onerror = function () { placeholder(); textPart(); save(); };
      im.src = photo.url;
    } else {
      if (photo) placeholder();
      textPart();
      save();
    }
  };

  /* ---------------- 启动 ---------------- */
  MY.start = function () {
    MY.buildShell();
    MY.applyTheme(MY.state.theme);
    MY.icons();
    MY.loadAll();
    MY.enter(MY.state.me);
    var tx = MY.$('#themeBtn');
    if (tx) tx.addEventListener('click', MY.toggleTheme);
    var pr = MY.$('#printBtn');
    if (pr) pr.addEventListener('click', function () { window.print(); });
    var rp = MY.$('#railPrint');
    if (rp) rp.addEventListener('click', function () { window.print(); });
    var rf = MY.$('#railProfile');
    if (rf) rf.addEventListener('click', function () { MY.profile && MY.profile.open(); });
    var sb = MY.$('#searchBtn');
    if (sb) sb.addEventListener('click', MY.searchOpen);
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'k') {
        e.preventDefault();
        MY.searchOpen();
      }
    });
    window.addEventListener('hashchange', function () {
      MY.go((location.hash || '#home').slice(1), true);
    });
    MY.initReveal();
    setInterval(MY.heartbeat, 25000);
    MY.heartbeat();
    MY.player && MY.player.init();
  };

  MY.heartbeat = function () {
    if (!MY.state.me || MY.isDemo) return;
    MY.api.post('heartbeat', { name: MY.state.me, page: MY.state.view }).catch(function () {});
  };

  MY.initReveal = function () {
    if (!('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.08 });
    MY.$$('.reveal').forEach(function (n) { io.observe(n); });
  };

  MY.loadAll = function () {
    MY.api.post('data', { who: (MY.state.me || '') + '#' + MY.who() }).then(function (res) {
      if (!res || res.error) {
        if (!MY.isDemo) { MY.toast('数据加载失败，请刷新', 'bad'); }
        return;
      }
      MY.state.data = res;
      MY.renderAll();
      var hv = (location.hash || '').slice(1);
      var sub = hv.split('/')[1] || '';
      hv = hv.split('/')[0];
      if (hv && VIEWS.indexOf(hv) >= 0) MY.go(hv, true);
      if (hv === 'interact' && sub) MY.interactTab(sub, true);
      MY.afterLoad && MY.afterLoad();
    }).catch(function () { MY.toast('网络异常', 'bad'); });
  };

  MY.renderAll = function () {
    MY.renderHome();
    MY.renderGallery();
    MY.renderRoster();
    MY.renderQuotes();
    MY.renderMemories();
    MY.renderStats();
    MY.renderInteract();
    MY.icons();
    MY.initReveal();
  };

  MY.reload = function () {
    return MY.api.post('data', {}).then(function (res) {
      if (res && !res.error) {
        MY.state.data = res;
        MY.renderAll();
      }
    });
  };
})();
