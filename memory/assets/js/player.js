/* =========================================================
   player.js — 背景音乐：时段选曲 / 播放列表 / 音量 / 记忆
   ========================================================= */
(function () {
  'use strict';
  var MY = window.MY, $ = MY.$;

  var BASE = MY.isDemo ? '../music/' : 'music/';
  var FALLBACK = [
    { title: '白天的走廊', url: BASE + 'day1.mp3' },
    { title: '放学以后', url: BASE + 'day2.mp3' },
    { title: '黄昏的风', url: BASE + 'mood.mp3' },
    { title: '写不完的卷子', url: BASE + 'format.mp3' },
    { title: '晚自习', url: BASE + 'night2.ogg' }
  ];

  var list = [], idx = 0, audio = null, playing = false;

  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function load(k, dft) { try { return localStorage.getItem(k) || dft; } catch (e) { return dft; } }

  function paint() {
    var t = list[idx];
    var np = $('#npTitle'), ns = $('#npSub');
    if (np) np.textContent = t ? t.title : '未选择曲目';
    if (ns) ns.textContent = playing ? '正在播放' : '已暂停';
    var fab = $('#playerFab');
    if (fab) {
      fab.innerHTML = '<i data-lucide="' + (playing ? 'volume-2' : 'music') + '"></i>';
      fab.classList.toggle('active', playing);
      MY.icons(fab);
    }
    MY.$$('#plist [data-i]').forEach(function (n) {
      n.classList.toggle('on', +n.getAttribute('data-i') === idx);
    });
  }

  function play(i) {
    if (!audio || !list.length) return;
    if (i != null) idx = (i + list.length) % list.length;
    audio.src = list[idx].url;
    audio.play().then(function () {
      playing = true;
      save('memory_bgm_playing', '1');
      paint();
    }).catch(function () {
      playing = false;
      paint();
    });
  }

  function pause() {
    if (!audio) return;
    audio.pause();
    playing = false;
    save('memory_bgm_playing', '0');
    paint();
  }

  MY.player = {
    init: function () {
      audio = $('#bgm');
      if (!audio) return;
      audio.volume = parseFloat(load('memory_bgm_volume', '0.42'));
      audio.loop = false;
      audio.addEventListener('ended', function () { play(idx + 1); });
      audio.addEventListener('timeupdate', function () {
        if (playing) save('memory_bgm_time', audio.currentTime);
      });
      audio.addEventListener('volumechange', function () {
        save('memory_bgm_volume', audio.volume);
        var v = $('#vol');
        if (v) v.value = audio.volume;
      });

      buildPanel();
      pick();

      $('#playerFab').addEventListener('click', function () {
        var p = $('#playerPanel');
        var on = p.classList.toggle('on');
        if (on && !playing && load('memory_bgm_playing', '1') !== '0') play();
      });
      $('#pPlay').addEventListener('click', function () {
        if (playing) pause(); else play();
      });
      $('#pPrev').addEventListener('click', function () { play(idx - 1); });
      $('#pNext').addEventListener('click', function () { play(idx + 1); });
      $('#vol').addEventListener('input', function () {
        if (audio) audio.volume = parseFloat(this.value);
      });
      document.addEventListener('click', function (e) {
        var p = $('#playerPanel');
        if (!p.classList.contains('on')) return;
        if (p.contains(e.target) || $('#playerFab').contains(e.target)) return;
        p.classList.remove('on');
      });
    }
  };

  function buildPanel() {
    var p = $('#playerPanel');
    if (!p) return;
    p.innerHTML =
      '<div class="np"><div class="cover"><i data-lucide="disc-3"></i></div>' +
      '<div class="meta"><b id="npTitle">…</b><span id="npSub">…</span></div></div>' +
      '<div class="plist" id="plist"></div>' +
      '<div class="pctrl">' +
        '<button class="icon-btn" id="pPrev"><i data-lucide="skip-back"></i></button>' +
        '<button class="icon-btn active" id="pPlay"><i data-lucide="play"></i></button>' +
        '<button class="icon-btn" id="pNext"><i data-lucide="skip-forward"></i></button>' +
        '<input class="vol" id="vol" type="range" min="0" max="1" step="0.01">' +
      '</div>';
    MY.icons(p);
  }

  function fillList() {
    var box = $('#plist');
    if (!box) return;
    box.innerHTML = list.map(function (t, i) {
      return '<div data-i="' + i + '"><i data-lucide="music-2" style="width:12px;height:12px"></i>' + MY.esc(t.title) + '</div>';
    }).join('');
    MY.icons(box);
    box.querySelectorAll('[data-i]').forEach(function (n) {
      n.addEventListener('click', function () { play(+n.getAttribute('data-i')); });
    });
    paint();
  }

  function pick() {
    var hour = new Date().getHours();
    MY.api.get('bgm_pick', { hour: hour }).then(function (row) {
      if (row && row.url) {
        list = [{ title: row.title || '班级背景音乐', url: row.url }];
      } else {
        list = FALLBACK.slice();
        if (hour >= 18 || hour < 6) list = [FALLBACK[4], FALLBACK[2], FALLBACK[1]];
        else if (hour >= 17) list = [FALLBACK[2], FALLBACK[0]];
      }
      idx = 0;
      fillList();
      if (load('memory_bgm_playing', '1') !== '0') {
        // 浏览器可能拦截自动播放，静默失败即可
        setTimeout(function () { play(0); }, 600);
      }
      setInterval(function () {
        var h = new Date().getHours();
        if (h !== hour) { hour = h; pick(); }
      }, 5 * 60 * 1000);
    }).catch(function () {
      list = FALLBACK.slice();
      fillList();
    });
  }
})();
