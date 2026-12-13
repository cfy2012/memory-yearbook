/* =========================================================
   boot.js — 启动、在线人数、生日、纪念日
   ========================================================= */
(function () {
  'use strict';
  var MY = window.MY, $ = MY.$, esc = MY.esc;

  MY.afterLoad = function () {
    var x = MY.state.data || {};
    // 在线人数
    MY.api.get('online_list').then(function (rows) {
      var n = (rows && rows.length) || 0;
      var el = $('#onlineCount');
      if (el) el.textContent = n > 0 ? n : Math.max(1, n);
    });
    var live = $('#onlineLive');
    if (live && x.online) live.textContent = x.online.length || 1;

    // 纪念日
    MY.api.get('anniversary').then(function (a) {
      var b = $('#anniv');
      if (!b || !a) return;
      if (a.is_anniversary) {
        b.textContent = '🎉 今天是毕业 ' + (a.years || 0) + ' 周年';
        b.classList.add('on');
      } else if (a.days_left != null && a.days_left <= 90) {
        b.textContent = '📅 距毕业纪念日还有 ' + a.days_left + ' 天';
        b.classList.add('on');
      }
    }).catch(function () {});

    // 生日
    MY.api.get('birthday_today').then(function (rows) {
      if (!rows || !rows.length) return;
      var key = 'birthday_pop_' + MY.dayKey();
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
      var names = rows.map(function (r) { return r.name; }).join('、');
      setTimeout(function () {
        MY.modal('<div style="text-align:center"><div style="font-size:54px;margin-bottom:6px">🎂</div>' +
          '<h3>生日快乐</h3><div class="sub">今天是 ' + esc(names) + ' 的生日</div>' +
          '<p class="dim" style="font-size:13.5px;line-height:1.9">去留言板说一句生日快乐吧，<br>这可能是今年最容易被记住的一句话。</p>' +
          '<button class="btn primary wide" style="margin-top:20px" id="bdayGo">去留言</button></div>');
        $('#bdayGo').addEventListener('click', function () {
          MY.closeModal();
          MY.interactTab('guestbook');
          setTimeout(function () {
            var t = $('#gbContent');
            if (t) { t.value = '@' + names + ' 生日快乐！'; t.focus(); }
          }, 120);
        });
      }, 900);
    }).catch(function () {});
  };

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(function () {
    // 灯箱与弹窗的全局交互（按钮绑定在 views.js 的 lbBind 里，这里只管键盘和背景）
    var lbEl = $('#lightbox');
    if (lbEl) {
      lbEl.addEventListener('click', function (e) { if (e.target === lbEl) lbEl.classList.remove('on'); });
      document.addEventListener('keydown', function (e) {
        if (lbEl.classList.contains('on')) {
          if (e.key === 'Escape') lbEl.classList.remove('on');
          if (e.key === 'ArrowLeft') MY._lbStep && MY._lbStep(-1);
          if (e.key === 'ArrowRight') MY._lbStep && MY._lbStep(1);
          return;
        }
        if (e.key === 'Escape' && $('#modal') && $('#modal').classList.contains('on')) MY.closeModal();
      });
    }
    var modal = $('#modal');
    if (modal) modal.addEventListener('click', function (e) { if (e.target === modal) MY.closeModal(); });

    if (MY.shellInit) MY.shellInit();
    MY.gate();
  });
})();
