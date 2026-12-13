/* ============================================================
   纪念册 · App 化外壳交互
   - 首次进入引导（三步）
   - 危险操作确认框
   - 装到桌面（PWA 安装）引导
   - 分享面板 + 邀请卡导出
   依赖 core.js 提供的 MY.$ / MY.$$ / MY.esc / MY.toast / MY.icons
   ============================================================ */
(function () {
  'use strict';
  var MY = window.MY || (window.MY = {});

  function ls(k, v) {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch (e) { return null; }
  }
  MY.ls = MY.ls || ls;

  /* ---------------- 通用确认框 ---------------- */
  // MY.confirm({title, desc, okText, cancelText, danger}, cb)
  MY.confirm = function (opt, cb) {
    opt = opt || {};
    var old = document.getElementById('cfMask');
    if (old) old.parentNode.removeChild(old);

    var mask = document.createElement('div');
    mask.className = 'cf-mask';
    mask.id = 'cfMask';
    mask.innerHTML =
      '<div class="cf-box' + (opt.danger ? ' danger' : '') + '" role="dialog" aria-modal="true">' +
        '<div class="cf-icon"><i data-lucide="' + (opt.danger ? 'triangle-alert' : 'circle-help') + '"></i></div>' +
        '<h3>' + MY.esc(opt.title || '确定吗？') + '</h3>' +
        (opt.desc ? '<p>' + MY.esc(opt.desc) + '</p>' : '') +
        '<div class="cf-acts">' +
          '<button class="btn" id="cfNo">' + MY.esc(opt.cancelText || '算了') + '</button>' +
          '<button class="btn ' + (opt.danger ? 'btn-danger' : 'primary') + '" id="cfYes">' +
            MY.esc(opt.okText || '确定') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(mask);
    MY.icons && MY.icons(mask);

    function close(v) {
      mask.classList.add('out');
      setTimeout(function () { if (mask.parentNode) mask.parentNode.removeChild(mask); }, 180);
      if (cb) cb(v);
    }
    mask.querySelector('#cfNo').addEventListener('click', function () { close(false); });
    mask.querySelector('#cfYes').addEventListener('click', function () { close(true); });
    mask.addEventListener('click', function (e) { if (e.target === mask) close(false); });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { document.removeEventListener('keydown', esc); close(false); }
    });
    requestAnimationFrame(function () { mask.classList.add('in'); });
    return mask;
  };

  /* ---------------- 首次进入引导 ---------------- */
  var STEPS = [
    {
      icon: 'compass',
      k: '01 / 认路',
      t: '左边是八章，手机在底下',
      d: '序章、相册、名册、寄语、回忆录、账单、互动、聊天室。电脑看左栏，手机看底部那排图标，点哪去哪，也能左右滑。',
      tip: '顶栏右上角的放大镜，能一次搜遍全站。'
    },
    {
      icon: 'image',
      k: '02 / 看照片',
      t: '每张照片都点得开',
      d: '点开是大图灯箱，键盘 ← → 翻页，Esc 退出。右边能点赞、能留一句评论，还能把这张做成纪念卡存下来。',
      tip: '手机上是底部抽屉，三个按钮都在。'
    },
    {
      icon: 'pen-line',
      k: '03 / 留点东西',
      t: '别只看，写两句',
      d: '互动里有留言板、时光胶囊、签到、心情日历、投票、活跃榜、猜同学。写完刷新还在，全班都看得见。',
      tip: '第一次进来只看这一遍，之后不再打扰。'
    }
  ];

  MY.onboard = function (force) {
    if (document.getElementById('obMask')) return;
    if (!force && ls('memory_onboard_v1')) return;
    var i = 0;
    var mask = document.createElement('div');
    mask.className = 'ob-mask';
    mask.id = 'obMask';
    mask.innerHTML = '<div class="ob-box" id="obBox"></div>';
    document.body.appendChild(mask);
    document.documentElement.classList.add('ob-lock');

    function done() {
      ls('memory_onboard_v1', '1');
      mask.classList.add('out');
      document.documentElement.classList.remove('ob-lock');
      setTimeout(function () { if (mask.parentNode) mask.parentNode.removeChild(mask); }, 220);
    }

    function draw() {
      var s = STEPS[i];
      var last = i === STEPS.length - 1;
      mask.querySelector('#obBox').innerHTML =
        '<button class="ob-skip" id="obSkip">跳过</button>' +
        '<div class="ob-icon"><i data-lucide="' + s.icon + '"></i></div>' +
        '<div class="ob-k">' + s.k + '</div>' +
        '<h3>' + s.t + '</h3>' +
        '<p>' + s.d + '</p>' +
        '<div class="ob-tip"><i data-lucide="sparkles"></i><span>' + s.tip + '</span></div>' +
        '<div class="ob-foot">' +
          '<div class="ob-dots">' + STEPS.map(function (_, n) {
            return '<i class="' + (n === i ? 'on' : '') + '"></i>';
          }).join('') + '</div>' +
          (i > 0 ? '<button class="btn" id="obPrev">上一页</button>' : '') +
          '<button class="btn primary" id="obNext">' + (last ? '开始逛' : '下一步') + '</button>' +
        '</div>';
      MY.icons && MY.icons(mask);
      mask.querySelector('#obSkip').addEventListener('click', done);
      mask.querySelector('#obNext').addEventListener('click', function () {
        if (last) { done(); return; }
        i++; draw(); mask.querySelector('#obBox').classList.remove('swap'); void mask.offsetWidth; mask.querySelector('#obBox').classList.add('swap');
      });
      var pv = mask.querySelector('#obPrev');
      if (pv) pv.addEventListener('click', function () { i--; draw(); });
    }
    draw();
    requestAnimationFrame(function () { mask.classList.add('in'); });
  };

  /* ---------------- 装到桌面（PWA） ---------------- */
  MY._instEvent = null;
  MY.isStandalone = function () {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  };
  MY.isIOS = function () {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  };

  // 顶栏的安装按钮：只有浏览器真的给了安装事件才显示
  function showInstallBtn() {
    var b = document.getElementById('installBtn');
    if (b) b.classList.add('on');
  }

  MY.install = function () {
    if (MY.isStandalone()) { MY.toast('已经在桌面上了'); return; }
    if (MY._instEvent) {
      MY._instEvent.prompt();
      MY._instEvent.userChoice.then(function () { MY._instEvent = null; }).catch(function () {});
      return;
    }
    if (MY.isIOS()) {
      MY.confirm({
        title: '用 Safari 装到桌面',
        desc: '点底部中间的「分享」按钮，往下找到「添加到主屏幕」，确认就行。装完是独立图标，打开没有地址栏。',
        okText: '知道了',
        cancelText: '关闭'
      });
      return;
    }
    MY.confirm({
      title: '装到桌面',
      desc: '安卓用 Chrome 打开本页，右上角三个点 →「安装应用」或「添加到主屏幕」。装完像 App 一样全屏打开。',
      okText: '知道了',
      cancelText: '关闭'
    });
  };

  function bindInstall() {
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      MY._instEvent = e;
      showInstallBtn();
      if (!ls('memory_inst_tip')) {
        ls('memory_inst_tip', '1');
        setTimeout(function () { showInstallTip(); }, 4000);
      }
    });
    window.addEventListener('appinstalled', function () {
      MY._instEvent = null;
      var b = document.getElementById('installBtn');
      if (b) b.classList.remove('on');
      MY.toast('装好了，去桌面找「纪念册」');
      ls('memory_inst_tip', '1');
    });
  }

  // 底部一次性提示条（比弹窗轻）
  function showInstallTip() {
    if (document.getElementById('instBar') || MY.isStandalone()) return;
    var bar = document.createElement('div');
    bar.className = 'inst-bar';
    bar.id = 'instBar';
    bar.innerHTML =
      '<i data-lucide="download"></i>' +
      '<div class="txt"><b>装到桌面，像 App 一样打开</b><span>不用每次输网址</span></div>' +
      '<button class="btn sm primary" id="instGo">安装</button>' +
      '<button class="inst-x" id="instX" aria-label="关闭"><i data-lucide="x"></i></button>';
    document.body.appendChild(bar);
    MY.icons && MY.icons(bar);
    requestAnimationFrame(function () { bar.classList.add('in'); });
    function kill() {
      bar.classList.remove('in');
      setTimeout(function () { if (bar.parentNode) bar.parentNode.removeChild(bar); }, 260);
    }
    bar.querySelector('#instGo').addEventListener('click', function () { kill(); MY.install(); });
    bar.querySelector('#instX').addEventListener('click', kill);
  }

  /* ---------------- 分享面板 ---------------- */
  function shareUrl() {
    return location.href.split('#')[0].replace(/[?&]open=[^&]*/g, '').replace(/[?&]quiet=1/g, '').replace(/[?&]still=1/g, '');
  }

  MY.share = function () {
    var old = document.getElementById('shMask');
    if (old) old.parentNode.removeChild(old);
    var link = shareUrl();
    var mask = document.createElement('div');
    mask.className = 'sh-mask';
    mask.id = 'shMask';
    mask.innerHTML =
      '<div class="sh-sheet" role="dialog" aria-modal="true">' +
        '<div class="sh-head"><b>把这本册子发出去</b><span>同学扫一眼就能进</span></div>' +
        '<div class="sh-acts">' +
          '<button class="sh-act" id="shCopy"><i data-lucide="link"></i><span>复制链接</span></button>' +
          '<button class="sh-act" id="shSys"><i data-lucide="share-2"></i><span>系统分享</span></button>' +
          '<button class="sh-act" id="shCard"><i data-lucide="image-down"></i><span>邀请卡</span></button>' +
        '</div>' +
        '<div class="sh-link">' + MY.esc(link) + '</div>' +
        '<button class="btn wide" id="shCancel">取消</button>' +
      '</div>';
    document.body.appendChild(mask);
    MY.icons && MY.icons(mask);

    function close() {
      mask.classList.add('out');
      setTimeout(function () { if (mask.parentNode) mask.parentNode.removeChild(mask); }, 200);
    }
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    mask.querySelector('#shCancel').addEventListener('click', close);

    mask.querySelector('#shCopy').addEventListener('click', function () {
      var ok = false;
      try {
        var ta = document.createElement('textarea');
        ta.value = link; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) {}
      if (!ok && navigator.clipboard) {
        navigator.clipboard.writeText(link).then(function () { MY.toast('链接已复制'); }).catch(function () { MY.toast('复制失败，手动选中吧'); });
      } else {
        MY.toast(ok ? '链接已复制' : '复制失败，手动选中吧');
      }
    });

    mask.querySelector('#shSys').addEventListener('click', function () {
      if (navigator.share) {
        navigator.share({
          title: (MY.boot && MY.boot.site_title) || '我们的四年',
          text: (MY.boot && MY.boot.site_quote) || '四年不长，够记住每个人的脸。',
          url: link
        }).catch(function () {});
      } else {
        MY.toast('这个浏览器不支持系统分享，用「复制链接」吧');
      }
    });

    mask.querySelector('#shCard').addEventListener('click', function () {
      close();
      MY.makeInvite();
    });

    requestAnimationFrame(function () { mask.classList.add('in'); });
  };

  /* ---------------- 邀请卡（不依赖照片，本地也能导） ---------------- */
  MY.makeInvite = function () {
    var W = 1080, H = 1440;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    var b = MY.boot || {};
    var title = b.site_title || '我们的四年';
    var year = b.site_year || '2023 — 2027';
    var quote = b.site_quote || '四年不长，够记住每个人的脸。';
    var host = location.protocol === 'file:' ? '本地预览 · 部署后换成你的网址' : location.host;

    // 底
    var bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0b0a1a');
    bg.addColorStop(0.55, '#141028');
    bg.addColorStop(1, '#241735');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 光晕
    var glow = g.createRadialGradient(W * 0.78, H * 0.16, 20, W * 0.78, H * 0.16, W * 0.75);
    glow.addColorStop(0, 'rgba(124,108,255,.42)');
    glow.addColorStop(1, 'rgba(124,108,255,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
    var glow2 = g.createRadialGradient(W * 0.12, H * 0.86, 20, W * 0.12, H * 0.86, W * 0.6);
    glow2.addColorStop(0, 'rgba(226,138,92,.26)');
    glow2.addColorStop(1, 'rgba(226,138,92,0)');
    g.fillStyle = glow2;
    g.fillRect(0, 0, W, H);

    // 外框
    g.strokeStyle = 'rgba(255,255,255,.14)';
    g.lineWidth = 2;
    g.strokeRect(48, 48, W - 96, H - 96);

    // 年份
    g.fillStyle = 'rgba(255,255,255,.42)';
    g.font = '500 30px "Courier New", monospace';
    g.fillText(year, 96, 190);

    // 主标题（自动缩到放得下）
    g.fillStyle = '#fff';
    var size = 118;
    do {
      g.font = '600 ' + size + 'px "Songti SC", "Noto Serif SC", serif';
      size -= 4;
    } while (g.measureText(title).width > W - 200 && size > 40);
    g.fillText(title, 96, 340);

    // 装饰线
    var lg = g.createLinearGradient(96, 0, 520, 0);
    lg.addColorStop(0, 'rgba(124,108,255,.95)');
    lg.addColorStop(1, 'rgba(226,138,92,0)');
    g.fillStyle = lg;
    g.fillRect(96, 392, 380, 3);

    // 寄语（按宽度折行）
    g.fillStyle = 'rgba(255,255,255,.78)';
    g.font = '400 40px "Songti SC", "Noto Serif SC", serif';
    var y = 500;
    var line = '';
    for (var i = 0; i < quote.length; i++) {
      var t = line + quote[i];
      if (g.measureText(t).width > W - 200) {
        g.fillText(line, 96, y); y += 68; line = quote[i];
      } else { line = t; }
    }
    if (line) { g.fillText(line, 96, y); y += 68; }

    // 中部留白 + 书脊装饰
    g.strokeStyle = 'rgba(255,255,255,.10)';
    g.lineWidth = 1;
    for (var k = 0; k < 3; k++) {
      g.beginPath();
      g.arc(W / 2, H * 0.62, 120 + k * 46, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.font = '600 64px "Songti SC", "Noto Serif SC", serif';
    g.textAlign = 'center';
    g.fillText('四', W / 2, H * 0.62 + 24);
    g.textAlign = 'left';

    // 页脚
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.font = '400 30px "Courier New", monospace';
    g.fillText('班级纪念册 · CLASS YEARBOOK', 96, H - 210);
    g.fillStyle = 'rgba(255,255,255,.86)';
    g.font = '500 34px "Courier New", monospace';
    g.fillText(host, 96, H - 150);

    var a = document.createElement('a');
    a.download = '邀请卡-' + title + '.png';
    a.href = cv.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { document.body.removeChild(a); }, 100);
    MY.toast('邀请卡已存到下载');
  };

  /* ---------------- 初始化 ---------------- */
  MY.shellInit = function () {
    bindInstall();

    var ib = document.getElementById('installBtn');
    if (ib) ib.addEventListener('click', function () { MY.install(); });
    if (MY.isStandalone() && ib) ib.classList.remove('on');

    var sb = document.getElementById('shareBtn');
    if (sb) sb.addEventListener('click', function () { MY.share(); });

    // 首次进入：等门禁过了、数据也出来了再引导，别盖在登录框上
    setTimeout(function () {
      var gate = document.getElementById('gate');
      var locked = gate && !gate.classList.contains('hide');
      if (locked) {
        var tries = 0;
        var timer = setInterval(function () {
          tries++;
          if (gate.classList.contains('hide')) {
            clearInterval(timer);
            MY.onboard();
          } else if (tries > 120) {
            clearInterval(timer);
          }
        }, 500);
        return;
      }
      if (MY.state && MY.state.data) MY.onboard();
    }, 900);
  };
})();
