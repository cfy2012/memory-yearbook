/* =========================================================
   social.js — 留言 / 胶囊 / 签到 / 心情 / 投票 / 榜单 / 聊天 / 资料 / 上传
   ========================================================= */
(function () {
  'use strict';
  var MY = window.MY, $ = MY.$, esc = MY.esc;

  function d() { return MY.state.data || {}; }
  function me() { return MY.state.me || '同学'; }

  /* ================= 留言板 ================= */
  MY.renderGuestbook = function () {
    var pane = $('#pane-guestbook');
    if (!pane) return;
    var rows = (d().guestbook || []).slice();
    var roots = rows.filter(function (r) { return !+r.parent_id; });
    var replies = {};
    rows.forEach(function (r) {
      if (+r.parent_id) (replies[r.parent_id] = replies[r.parent_id] || []).push(r);
    });

    pane.innerHTML =
      '<div class="split">' +
        '<div class="card form-card">' +
          '<h3>写一句</h3>' +
          '<label class="field"><span>昵称</span><input class="input" id="gbName" value="' + esc(me()) + '"></label>' +
          '<label class="field"><span>内容</span><textarea class="textarea" id="gbContent" placeholder="支持 **粗体**、`代码`、@同学"></textarea></label>' +
          '<div class="tiny" style="margin:-6px 0 14px;text-transform:none;letter-spacing:0">回车换行 · @ 会高亮 · 文明留言</div>' +
          '<button class="btn primary wide" id="gbSend"><i data-lucide="send"></i> 贴上去</button>' +
        '</div>' +
        '<div class="list" id="gbList"></div>' +
      '</div>';

    var list = $('#gbList');
    if (!roots.length) {
      list.innerHTML = '<div class="empty"><i data-lucide="message-square"></i><div>还没人留言，第一条给你</div></div>';
    } else {
      roots.forEach(function (g) {
        var liked = !!MY.state.liked[g.id];
        var reps = replies[g.id] || [];
        list.insertAdjacentHTML('beforeend',
          '<div class="card item">' +
            '<div class="top"><div class="avatar sm">' + MY.initial(g.name) + '</div>' +
            '<b>' + esc(g.name) + '</b><span class="when">' + MY.fmtWhen(g.created_at) + '</span></div>' +
            '<div class="text">' + MY.parseRich(g.content) + '</div>' +
            (reps.length ? '<div class="replies">' + reps.map(function (r) {
              return '<div class="r"><b>' + esc(r.name) + '</b>' + (r.reply_to ? ' 回复 <b>' + esc(r.reply_to) + '</b>' : '') + '：' + MY.parseRich(r.content) + '</div>';
            }).join('') + '</div>' : '') +
            '<div class="acts">' +
              '<button class="like' + (liked ? ' on' : '') + '" data-like="' + g.id + '"><i data-lucide="heart"></i>' +
                ((+g.likes || 0) + (liked ? 1 : 0)) + '</button>' +
              '<span class="reply-hint" data-reply="' + g.id + '" data-name="' + esc(g.name) + '">回复</span>' +
            '</div>' +
          '</div>');
      });
    }

    $('#gbSend').addEventListener('click', function () {
      var name = $('#gbName').value.trim(), text = $('#gbContent').value.trim();
      if (!name || !text) { MY.toast('昵称和内容都要填'); return; }
      MY.api.post('add_guestbook', { name: name, content: text }).then(function (res) {
        if (res && res.ok) {
          $('#gbContent').value = '';
          MY.toast(res.pending ? '已提交，等待管理员审核' : '留言成功', 'ok');
          MY.reload().then(function () { MY.renderGuestbook(); });
        } else MY.toast('发送失败');
      });
    });

    list.querySelectorAll('[data-like]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-like');
        if (MY.state.liked[id]) { MY.toast('已经点过赞了'); return; }
        MY.state.liked[id] = 1;
        localStorage.setItem('memory_liked', JSON.stringify(MY.state.liked));
        b.classList.add('on');
        b.lastChild.textContent = (+b.lastChild.textContent || 0) + 1;
        MY.api.post('like_guestbook', { id: id });
      });
    });
    list.querySelectorAll('[data-reply]').forEach(function (b) {
      b.addEventListener('click', function () {
        var name = b.getAttribute('data-name');
        $('#gbContent').value = '@' + name + ' ' + $('#gbContent').value.replace(/^@\S+\s/, '');
        $('#gbContent').focus();
        MY.toast('已 @ ' + name + '，直接回复即可');
      });
    });
    MY.icons(pane);
  };

  /* ================= 时光胶囊 ================= */
  MY.renderCapsule = function () {
    var pane = $('#pane-capsule');
    if (!pane) return;
    var rows = d().capsules || [];
    pane.innerHTML =
      '<div class="split">' +
        '<div class="card form-card">' +
          '<h3>封一封信</h3>' +
          '<label class="field"><span>署名</span><input class="input" id="cpFrom" value="' + esc(me()) + '"></label>' +
          '<label class="field"><span>写给谁</span><input class="input" id="cpTo" placeholder="十年后的自己"></label>' +
          '<label class="field"><span>想说的话</span><textarea class="textarea" id="cpText" placeholder="写完就封存"></textarea></label>' +
          '<label class="field"><span>解封时间（可选）</span><input class="input" type="date" id="cpDate"></label>' +
          '<button class="btn primary wide" id="cpSend"><i data-lucide="lock"></i> 封存起来</button>' +
        '</div>' +
        '<div class="list" id="cpList"></div>' +
      '</div>';

    var list = $('#cpList');
    if (!rows.length) list.innerHTML = '<div class="empty"><i data-lucide="mail"></i><div>还没人写信</div></div>';
    rows.forEach(function (c) {
      var unlock = MY.parseTime(c.unlock_at);
      var locked = unlock && unlock.getTime() > Date.now();
      list.insertAdjacentHTML('beforeend',
        '<div class="capsule item' + (locked ? ' sealed' : '') + '">' +
          '<div class="to">' + esc(c.from_who) + ' 致 ' + esc(c.target) + '</div>' +
          '<div class="txt">' + MY.parseRich(c.content) + '</div>' +
          '<div class="foot"><span class="lock"><i data-lucide="lock" style="width:11px;height:11px"></i> 已封存</span>' +
          '<span>' + MY.fmtWhen(c.created_at) + '</span>' +
          (locked ? '<span class="unseal" data-unseal="' + c.id + '">解封倒计时 · ' + MY.left(unlock) + '</span>' : '<span>已可阅读</span>') +
          '</div>' +
        '</div>');
    });
    list.querySelectorAll('[data-unseal]').forEach(function (u) {
      u.addEventListener('click', function () {
        if (!confirm('还没到解封时间，确定要偷看吗？')) return;
        var card = u.closest('.capsule');
        card.classList.remove('sealed');
        u.textContent = '已偷看';
      });
    });

    $('#cpSend').addEventListener('click', function () {
      var from = $('#cpFrom').value.trim(), to = $('#cpTo').value.trim(), text = $('#cpText').value.trim();
      if (!from || !to || !text) { MY.toast('三个空都要填'); return; }
      MY.api.post('add_capsule', {
        from_who: from, target: to, content: text, unlock_at: $('#cpDate').value
      }).then(function (res) {
        if (res && res.ok) {
          $('#cpTo').value = ''; $('#cpText').value = '';
          MY.toast('已封存，到期才能打开', 'ok');
          MY.reload().then(function () { MY.renderCapsule(); });
        } else MY.toast('封存失败');
      });
    });
    MY.icons(pane);
  };

  MY.left = function (t) {
    var diff = t.getTime() - Date.now();
    if (diff <= 0) return '已到期';
    var dd = Math.floor(diff / 86400000);
    if (dd > 0) return dd + ' 天';
    return Math.floor(diff / 3600000) + ' 小时';
  };

  /* ================= 签到墙 ================= */
  MY.renderCheckin = function () {
    var pane = $('#pane-checkin');
    if (!pane) return;
    var rows = (d().checkins || []).slice();
    var today = MY.dayKey();
    var todayRows = rows.filter(function (r) { return String(r.date).slice(0, 10) === today; });

    pane.innerHTML =
      '<div class="card form-card" style="margin-bottom:18px">' +
        '<h3>今天来签到</h3>' +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">' +
          '<input class="input" id="ckName" value="' + esc(me()) + '" style="flex:0 0 150px">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap" id="ckMoods">' +
            ['😄 开心', '😌 平静', '🤔 想你们', '💪 加油', '😴 困了'].map(function (m, i) {
              return '<span class="chip clickable' + (i === 0 ? ' on' : '') + '" data-m="' + m.split(' ')[0] + '">' + m + '</span>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<textarea class="textarea" id="ckMsg" placeholder="想说点什么（可选）" style="min-height:70px;margin-bottom:12px"></textarea>' +
        '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
          '<button class="btn primary" id="ckSend"><i data-lucide="map-pin"></i> 签到</button>' +
          '<span class="dim" style="font-size:12px">今天 ' + todayRows.length + ' 人 · 累计 ' + rows.length + ' 次</span>' +
        '</div>' +
      '</div>' +
      '<div class="checkin-grid" id="ckList"></div>';

    var mood = '😄';
    pane.querySelectorAll('#ckMoods .chip').forEach(function (c) {
      c.addEventListener('click', function () {
        pane.querySelectorAll('#ckMoods .chip').forEach(function (x) { x.classList.remove('on'); });
        c.classList.add('on');
        mood = c.getAttribute('data-m');
      });
    });

    var list = $('#ckList');
    if (!rows.length) list.innerHTML = '<div class="empty" style="grid-column:1/-1"><i data-lucide="calendar"></i><div>还没有人签到</div></div>';
    rows.slice(0, 40).forEach(function (r) {
      list.insertAdjacentHTML('beforeend',
        '<div class="card ck"><div class="n">' + esc(r.name) + '<span class="emo">' + esc(r.mood || '') + '</span></div>' +
        '<div class="d">' + esc(String(r.date).slice(0, 10)) + '</div>' +
        (r.message ? '<div class="m">' + esc(r.message) + '</div>' : '') + '</div>');
    });

    $('#ckSend').addEventListener('click', function () {
      var name = $('#ckName').value.trim();
      if (!name) { MY.toast('先填名字'); return; }
      MY.api.post('checkin_add', { name: name, mood: mood, message: $('#ckMsg').value.trim() }).then(function (res) {
        if (res && res.ok) {
          $('#ckMsg').value = '';
          MY.toast('签到成功', 'ok');
          MY.reload().then(function () { MY.renderCheckin(); });
        } else MY.toast((res && res.error) || '今天已经签过了');
      });
    });
    MY.icons(pane);
  };

  /* ================= 心情日历 / 情绪回收站 ================= */
  MY.renderMood = function () {
    var pane = $('#pane-mood');
    if (!pane) return;
    pane.innerHTML =
      '<div class="card form-card" style="margin-bottom:18px">' +
        '<h3>情绪回收站</h3>' +
        '<div class="dim" style="font-size:12.5px;margin-bottom:14px">倒完就走，别回头。没人知道是谁写的。</div>' +
        '<div style="display:flex;gap:10px;margin-bottom:10px">' +
          '<select class="select" id="mdTag" style="width:130px">' +
            ['emo', '累', '烦', '想回家', '开心', '其他'].map(function (t) { return '<option>' + t + '</option>'; }).join('') +
          '</select>' +
          '<input class="input" id="mdText" placeholder="匿名说一句…">' +
          '<button class="btn primary" id="mdSend"><i data-lucide="send"></i></button>' +
        '</div>' +
      '</div>' +
      '<div class="card" style="padding:24px">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">' +
          '<h3 class="serif" style="font-size:16px">这一年，大家的心情</h3>' +
          '<span class="dim tiny" id="mdStat"></span>' +
        '</div>' +
        '<div class="heat-wrap"><div class="heat" id="heat"></div></div>' +
        '<div class="legend"><span>少</span><i style="background:var(--surface-3)"></i><i style="background:rgba(124,108,255,.28)"></i>' +
          '<i style="background:rgba(124,108,255,.5)"></i><i style="background:rgba(124,108,255,.74)"></i>' +
          '<i style="background:var(--brand)"></i><span>多</span></div>' +
      '</div>' +
      '<div class="list" id="mdList" style="margin-top:18px"></div>';

    MY.api.get('mood_list').then(function (rows) {
      rows = rows || [];
      var byDay = {};
      rows.forEach(function (r) {
        var k = String(r.created_at || '').slice(0, 10);
        if (k) byDay[k] = (byDay[k] || 0) + 1;
      });
      var heat = $('#heat'), html = '';
      var end = new Date();
      var start = new Date(end.getTime() - 364 * 86400000);
      // 从周一起排，前面补空格，让每一列正好是一周（7 天）
      var pad = (start.getDay() + 6) % 7;
      for (var p = 0; p < pad; p++) html += '<i class="pad"></i>';
      for (var i = 0; i < 365; i++) {
        var day = new Date(start.getTime() + i * 86400000);
        var k = MY.dayKey(day);
        var n = byDay[k] || 0;
        var lv = n === 0 ? '' : n < 2 ? 'l1' : n < 4 ? 'l2' : n < 7 ? 'l3' : 'l4';
        html += '<i class="' + lv + '" title="' + k + ' · ' + n + ' 条"></i>';
      }
      heat.innerHTML = html;
      $('#mdStat').textContent = '共 ' + rows.length + ' 条情绪';
      var list = $('#mdList');
      if (!rows.length) list.innerHTML = '<div class="empty"><i data-lucide="heart-crack"></i><div>还没有人倒情绪</div></div>';
      rows.slice(0, 30).forEach(function (r) {
        list.insertAdjacentHTML('beforeend',
          '<div class="card item"><div class="top"><span class="tag rose">' + esc(r.tag || 'emo') + '</span>' +
          '<span class="when">' + MY.fmtWhen(r.created_at) + '</span></div>' +
          '<div class="text">' + esc(r.text) + '</div></div>');
      });
      MY.icons(pane);
    });

    $('#mdSend').addEventListener('click', function () {
      var text = $('#mdText').value.trim();
      if (!text) return;
      MY.api.post('mood_send', { text: text, tag: $('#mdTag').value }).then(function (res) {
        if (res && res.ok) { $('#mdText').value = ''; MY.toast('倒掉了', 'ok'); MY.renderMood(); }
      });
    });
  };

  /* ================= 班级投票 ================= */
  MY.renderPoll = function () {
    var pane = $('#pane-poll');
    if (!pane) return;
    var polls = (d().polls || []).slice().sort(function (a, b) { return b.id - a.id; });
    pane.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">' +
        '<div class="dim" style="font-size:12.5px">一人一票，投完不能改。</div>' +
        '<button class="btn sm" id="pollNew"><i data-lucide="plus"></i> 发起投票</button>' +
      '</div>' +
      '<div class="list" id="pollList"></div>';

    var list = $('#pollList');
    if (!polls.length) list.innerHTML = '<div class="empty"><i data-lucide="vote"></i><div>还没有投票，发起第一个</div></div>';
    polls.forEach(function (p) {
      var opts = p.options || [];
      var total = opts.reduce(function (s, o) { return s + (+o.votes || 0); }, 0);
      var mine = MY.state.voted[p.id];
      list.insertAdjacentHTML('beforeend',
        '<div class="card poll"><h4>' + esc(p.question) + '</h4>' +
        '<div class="meta">' + esc(p.author || '匿名') + ' 发起 · ' + total + ' 人已投</div>' +
        opts.map(function (o) {
          var pct = total ? Math.round((+o.votes || 0) / total * 100) : 0;
          return '<div class="opt' + (mine == o.id ? ' picked' : '') + '" data-opt="' + o.id + '">' +
            '<span class="fill" style="width:' + pct + '%"></span>' +
            '<span class="dot"></span><span class="txt">' + esc(o.text) + '</span>' +
            '<span class="pct">' + pct + '% · ' + (+o.votes || 0) + '</span></div>';
        }).join('') + '</div>');
    });

    list.querySelectorAll('.opt').forEach(function (o) {
      o.addEventListener('click', function () {
        var poll = o.closest('.poll');
        var pollId = null;
        list.querySelectorAll('.poll').forEach(function (p, i) {
          if (p === poll) pollId = polls[i].id;
        });
        if (MY.state.voted[pollId]) { MY.toast('你已经投过了'); return; }
        var oid = o.getAttribute('data-opt');
        MY.api.post('poll_vote', { poll_id: pollId, option_id: oid, voter: me() }).then(function (res) {
          if (res && res.ok) {
            MY.state.voted[pollId] = oid;
            localStorage.setItem('memory_voted', JSON.stringify(MY.state.voted));
            MY.toast('投好了', 'ok');
            MY.reload().then(function () { MY.renderPoll(); });
          } else MY.toast((res && res.error) || '投票失败');
        });
      });
    });

    $('#pollNew').addEventListener('click', function () {
      MY.modal('<h3>发起投票</h3><div class="sub">问一个全班都想答的问题</div>' +
        '<label class="field"><span>问题</span><input class="input" id="plQ" placeholder="比如：毕业旅行去哪儿？"></label>' +
        '<label class="field"><span>选项（一行一个，2–6 个）</span><textarea class="textarea" id="plO" placeholder="青岛&#10;大理&#10;就在哈尔滨"></textarea></label>' +
        '<button class="btn primary wide" id="plGo">发布</button>');
      $('#plGo').addEventListener('click', function () {
        var q = $('#plQ').value.trim();
        var os = $('#plO').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        if (!q || os.length < 2) { MY.toast('问题和至少两个选项都要有'); return; }
        MY.api.post('poll_create', { question: q, options: JSON.stringify(os), author: me() }).then(function (res) {
          if (res && res.ok) {
            MY.closeModal();
            MY.toast('投票已发布', 'ok');
            MY.reload().then(function () { MY.renderPoll(); });
          } else MY.toast('发布失败');
        });
      });
    });
    MY.icons(pane);
  };

  /* ================= 活跃榜 ================= */
  MY.renderRank = function () {
    var pane = $('#pane-rank');
    if (!pane) return;
    pane.innerHTML = '<div class="empty"><i data-lucide="loader"></i><div>统计中…</div></div>';
    MY.api.get('leaderboard').then(function (rows) {
      rows = rows || [];
      var max = Math.max.apply(null, rows.map(function (r) { return +r.score || 0; }).concat([1]));
      pane.innerHTML = '<div class="card" style="padding:24px"><div class="tiny" style="margin-bottom:16px">班级活跃榜 · 签到 / 留言 / 聊天</div>' +
        '<div class="rank">' + (rows.length ? rows.map(function (r, i) {
          return '<div class="r"><span class="i">' + (i + 1) + '</span>' +
            '<div class="avatar sm">' + MY.initial(r.name) + '</div>' +
            '<span style="width:74px;font-size:13px">' + esc(r.name) + '</span>' +
            '<span class="bar"><i style="width:' + Math.max(6, (+r.score || 0) / max * 100) + '%"></i></span>' +
            '<span class="v">' + (+r.score || 0) + '</span></div>';
        }).join('') : '<div class="empty" style="border:none">还没有数据</div>') + '</div></div>';
      MY.icons(pane);
    });
  };

  /* ================= 聊天室 ================= */
  MY.chat = (function () {
    var timer = null, unreadTimer = null, lastId = 0, mode = 'public', target = '', at = { idx: -1, cur: 0 };

    function box() { return $('#chatMsgs'); }

    function render(m) {
      var b = box();
      if (!b) return;
      var isMe = m.name === ($('#chatName') ? $('#chatName').value.trim() : me());
      var content = MY.esc(m.message || '').replace(/@([\u4e00-\u9fa5A-Za-z0-9_]{1,20})/g, '<span class="at">@$1</span>');
      var div = document.createElement('div');
      div.className = 'msg' + (isMe ? ' me' : '') + (m.is_dm == 1 ? ' dm' : '') + (m.mentioned == 1 ? ' mention' : '');
      div.innerHTML = '<div class="mh">' + esc(m.name) + (m.is_dm == 1 && m.to_name ? ' → ' + esc(m.to_name) : '') +
        ' · ' + MY.fmtWhen(m.created_at) + '</div><div>' + content + '</div>' +
        (isMe ? '<span class="recall" data-rid="' + m.id + '">↶</span>' : '');
      b.appendChild(div);
      b.scrollTop = b.scrollHeight;
    }

    function poll() {
      var name = $('#chatName') ? $('#chatName').value.trim() : me();
      MY.api.get('chat_poll', { after: lastId, name: name, dm: mode }).then(function (rows) {
        if (!rows || !rows.length) return;
        rows.slice().reverse().forEach(function (m) {
          lastId = Math.max(lastId, +m.id || 0);
          render(m);
        });
      });
    }

    function unread() {
      var name = $('#chatName') ? $('#chatName').value.trim() : me();
      if (!name) return;
      MY.api.get('chat_unread', { name: name }).then(function (r) {
        var dot = $('#chatUnread');
        if (!dot) return;
        var n = (r && r.total) || 0;
        dot.textContent = n > 99 ? '99+' : n;
        dot.style.display = n > 0 ? 'flex' : 'none';
      });
    }

    function build() {
      var host = $('#v-chat');
      host.innerHTML =
        '<div class="head reveal"><div class="eyebrow">Chapter 08</div><h2>聊天室</h2>' +
        '<p>现在在线聊两句。@ 一下同学，或者从名册里点开私聊。</p></div>' +
        '<div class="chat-wrap"><div class="card chat-card">' +
          '<div class="chat-head">' +
            '<div class="segs"><span class="seg on" data-mode="public">公屏</span><span class="seg" data-mode="dm">私聊</span></div>' +
            '<span class="dim" style="font-size:11.5px" id="chatTargetLabel"></span>' +
            '<span style="flex:1"></span>' +
            '<button class="icon-btn" id="chatUnread" style="display:none;position:relative;font-size:10px;font-weight:700"></button>' +
          '</div>' +
          '<div class="dm-bar" id="dmBar"><i data-lucide="lock" style="width:11px;height:11px"></i> 正在私聊 <b id="dmName"></b>' +
            '<span style="margin-left:auto;cursor:pointer" id="dmClear">结束</span></div>' +
          '<div class="msgs" id="chatMsgs"></div>' +
          '<form class="chat-in" id="chatForm">' +
            '<input class="input name" id="chatName" value="' + esc(me()) + '" placeholder="昵称">' +
            '<div style="flex:1;position:relative">' +
              '<div class="at-list" id="atList"></div>' +
              '<input class="input" id="chatInput" placeholder="说点什么… 输入 @ 可以点名" autocomplete="off">' +
            '</div>' +
            '<button class="btn primary" type="submit"><i data-lucide="send"></i></button>' +
          '</form>' +
        '</div></div>';
      MY.icons(host);

      host.querySelectorAll('.seg').forEach(function (s) {
        s.addEventListener('click', function () {
          mode = s.getAttribute('data-mode');
          host.querySelectorAll('.seg').forEach(function (x) { x.classList.toggle('on', x === s); });
          $('#dmBar').classList.toggle('on', mode === 'dm');
          $('#chatTargetLabel').textContent = mode === 'dm' ? (target ? '和 ' + target : '从名册里选一个人') : '';
          lastId = 0;
          box().innerHTML = '';
          poll();
        });
      });
      $('#dmClear').addEventListener('click', function () {
        target = '';
        $('#dmBar').classList.remove('on');
      });
      $('#chatForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var name = $('#chatName').value.trim(), msg = $('#chatInput').value.trim();
        if (!name || !msg) return;
        var data = { name: name, msg: msg };
        if (mode === 'dm' && target) data.to_name = target;
        MY.api.post('chat_send', data).then(function (res) {
          if (res && res.ok) {
            $('#chatInput').value = '';
            $('#atList').classList.remove('on');
            poll();
          } else MY.toast((res && res.error) || '发送失败');
        });
      });
      box().addEventListener('click', function (e) {
        var r = e.target.closest('[data-rid]');
        if (!r) return;
        if (!confirm('撤回这条消息？（5 分钟内有效）')) return;
        MY.api.post('chat_recall', { id: r.getAttribute('data-rid'), name: $('#chatName').value.trim() }).then(function (res) {
          if (res && res.ok) MY.toast('已撤回', 'ok');
          else MY.toast((res && res.error) || '撤回失败');
        });
      });
      var input = $('#chatInput');
      input.addEventListener('input', function () {
        var v = this.value, pos = this.selectionStart, before = v.slice(0, pos);
        var idx = before.lastIndexOf('@');
        var list = $('#atList');
        if (idx < 0) { list.classList.remove('on'); return; }
        var q = before.slice(idx + 1);
        if (q.indexOf(' ') >= 0) { list.classList.remove('on'); return; }
        var cs = (d().classmates || []).filter(function (c) { return c.name && c.name.indexOf(q) >= 0; }).slice(0, 7);
        if (!cs.length) { list.classList.remove('on'); return; }
        at.idx = idx;
        at.cur = 0;
        list.innerHTML = cs.map(function (c, i) {
          return '<div data-n="' + esc(c.name) + '" class="' + (i === 0 ? 'on' : '') + '">' +
            '<span class="avatar sm" style="width:22px;height:22px;font-size:10px">' + MY.initial(c.name) + '</span>' + esc(c.name) + '</div>';
        }).join('');
        list.classList.add('on');
        list.querySelectorAll('[data-n]').forEach(function (n) {
          n.addEventListener('click', function () { pick(n.getAttribute('data-n')); });
        });
      });
      input.addEventListener('keydown', function (e) {
        var list = $('#atList');
        if (!list.classList.contains('on')) return;
        var items = MY.$$('#atList [data-n]');
        if (!items.length) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          items[at.cur].classList.remove('on');
          at.cur = (at.cur + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
          items[at.cur].classList.add('on');
        } else if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          pick(items[at.cur].getAttribute('data-n'));
        } else if (e.key === 'Escape') list.classList.remove('on');
      });
      function pick(name) {
        var v = input.value, pos = input.selectionStart;
        var before = v.slice(0, at.idx), after = v.slice(pos);
        input.value = before + '@' + name + ' ' + after;
        input.focus();
        var np = before.length + name.length + 2;
        input.setSelectionRange(np, np);
        $('#atList').classList.remove('on');
      }
    }

    return {
      build: build,
      start: function () {
        if (!$('#chatMsgs')) build();
        poll();
        clearInterval(timer); timer = setInterval(poll, 2500);
        unread();
        clearInterval(unreadTimer); unreadTimer = setInterval(unread, 12000);
      },
      stop: function () {
        clearInterval(timer); clearInterval(unreadTimer);
        timer = null; unreadTimer = null;
      },
      setTarget: function (name) {
        target = name;
        mode = 'dm';
        var host = $('#v-chat');
        if (!host) return;
        host.querySelectorAll('.seg').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-mode') === 'dm'); });
        $('#dmBar').classList.add('on');
        $('#dmName').textContent = name;
        lastId = 0;
        if (box()) box().innerHTML = '';
        poll();
      }
    };
  })();

  /* ================= 我的资料 ================= */
  MY.profile = {
    open: function () {
      MY.api.get('my_profile').then(function (res) {
        var u = (res && res.user) || {};
        // 老师：独立的教师资料（任教学科 / 职称 / 寄语），和学生同学录完全分开
        if (res && res.type === 'teacher') {
          var tf = [
            ['subject', '任教学科', 'text'], ['title', '职称 / 身份', 'text'],
            ['avatar', '头像缩写（如 W）', 'text'], ['motto', '给学生的一句话', 'text']
          ];
          MY.modal('<h3>我的教师资料</h3><div class="sub">' + esc(u.name || me()) + ' · 老师</div>' +
            tf.map(function (x) {
              return '<label class="field"><span>' + x[1] + '</span><input class="input" id="pf_' + x[0] + '" type="' + x[2] + '" value="' + esc(u[x[0]] || '') + '"></label>';
            }).join('') +
            '<label class="field"><span>老师寄语</span><textarea class="textarea" id="pf_quote" style="min-height:80px">' + esc(u.quote || '') + '</textarea></label>' +
            '<button class="btn primary wide" id="pfSave">保存</button>');
          $('#pfSave').addEventListener('click', function () {
            var data = {};
            tf.forEach(function (x) { data[x[0]] = $('#pf_' + x[0]).value; });
            data.quote = $('#pf_quote').value;
            MY.api.post('update_my_profile', data).then(function (r) {
              if (r && r.ok) {
                if (r.pending) MY.toast(r.message || '内容较多，已提交管理员审批', 'ok');
                else MY.toast('已保存', 'ok');
                MY.closeModal(); MY.reload();
              } else MY.toast((r && r.error) || '请先登录老师账号');
            });
          });
          return;
        }
        var f = [
          ['name', '姓名', 'text'], ['avatar', '头像缩写（如 CS）', 'text'],
          ['birthday', '生日', 'date'], ['role', '职务', 'text'],
          ['zodiac', '星座', 'text'], ['hometown', '家乡', 'text'],
          ['location', '现在在哪', 'text'], ['qq', 'QQ', 'text'],
          ['wechat', '微信', 'text'], ['dream', '梦想', 'text'],
          ['food', '喜欢的食物', 'text'], ['song', '喜欢听的歌', 'text'],
          ['motto', '座右铭', 'text']
        ];
        MY.modal('<h3>我的资料</h3><div class="sub">' + (u.name || me()) + ' · 同学录</div>' +
          f.map(function (x) {
            return '<label class="field"><span>' + x[1] + '</span><input class="input" id="pf_' + x[0] + '" type="' + x[2] + '" value="' + esc(u[x[0]] || '') + '"' + (x[0] === 'name' ? ' disabled' : '') + '></label>';
          }).join('') +
          '<label class="field"><span>一句话</span><textarea class="textarea" id="pf_quote" style="min-height:70px">' + esc(u.quote || '') + '</textarea></label>' +
          '<button class="btn primary wide" id="pfSave">保存</button>');
        $('#pfSave').addEventListener('click', function () {
          var data = {};
          f.forEach(function (x) { if (x[0] !== 'name') data[x[0]] = $('#pf_' + x[0]).value; });
          data.quote = $('#pf_quote').value;
          MY.api.post('update_my_profile', data).then(function (r) {
            if (r && r.ok) {
              if (r.pending) MY.toast(r.message || '内容较多，已提交管理员审批', 'ok');
              else MY.toast('已保存', 'ok');
              MY.closeModal(); MY.reload();
            } else MY.toast((r && r.error) || '请先登录同学账号');
          });
        });
      });
    }
  };

  /* ================= 上传照片 ================= */
  MY.uploadPhoto = function () {
    if (MY.isDemo) { MY.toast('演示版不支持真正上传，部署后可用'); return; }
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = function () {
      var file = inp.files && inp.files[0];
      if (!file) return;
      if (file.size > 12 * 1024 * 1024) { MY.toast('图片别超过 12MB'); return; }
      MY.toast('正在压缩上传…');
      compress(file, function (blob) {
        var fd = new FormData();
        fd.append('file', blob, 'photo.jpg');
        fd.append('title', '班级照片');
        fd.append('date', MY.dayKey());
        fetch('api.php?action=photo_upload', { method: 'POST', body: fd, credentials: 'same-origin' })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.ok) {
          var okMsg = '上传成功';
          if (res.storage === 'github') okMsg += '（已加密存入 GitHub）';
          else if (res.gh_error) okMsg += '（GitHub 失败，暂存本机：' + res.gh_error + '）';
          MY.toast(okMsg, 'ok');
          MY.reload();
        }
            else MY.toast((res && res.error) || '上传失败');
          }).catch(function () { MY.toast('上传失败'); });
      });
    };
    inp.click();

    function compress(file, cb) {
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.width, h = img.height;
        if (w > max || h > max) {
          if (w > h) { h = Math.round(h * max / w); w = max; }
          else { w = Math.round(w * max / h); h = max; }
        }
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        c.toBlob(function (b) { cb(b || file); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { cb(file); };
      img.src = URL.createObjectURL(file);
    }
  };

  /* ================= 独立浮层：情绪 / 格式化 ================= */
  MY.overlay = function (kind) {
    if (kind === 'mood') { MY.interactTab('mood'); return; }
    if (kind === 'format') { MY.interactTab('format'); return; }
  };

  /* 猜同学：拿同学录里的线索出题 */
  MY.renderGuess = function () {
    var host = $('#pane-guess');
    if (!host) return;
    var people = (d().classmates || []).filter(function (c) { return c.name; });
    // 只用「同学录里填了资料」的人出题，没填资料的只有名字，出题会变成“这个人就在这个班里”这种废话
    function clueList(c) {
      var arr = [];
      if (c.role) arr.push('在班里是' + c.role);
      if (c.zodiac) arr.push('星座是' + c.zodiac);
      if (c.motto) arr.push('常说「' + c.motto + '」');
      if (c.location) arr.push('现在在' + c.location);
      if (c.hometown) arr.push('老家在' + c.hometown);
      if (c.dream) arr.push('梦想是' + c.dream);
      if (c.food) arr.push('最爱吃' + c.food);
      if (c.song) arr.push('喜欢听「' + c.song + '」');
      return arr.map(function (s) { return s.length > 34 ? s.slice(0, 34) + '…' : s; });
    }
    var pool = people.map(function (c) { return { c: c, clues: clueList(c) }; })
      .filter(function (x) { return x.clues.length > 0; });
    if (pool.length < 4) {
      host.innerHTML = '<div class="empty"><i data-lucide="users"></i>' +
        '<div>同学录里填了资料的人还不够（至少要 4 位同学补充星座 / 座右铭 / 职务等）<br>' +
        '点左下角「我的资料」去补一补，就能开始猜同学了</div></div>';
      MY.icons(host);
      return;
    }
    if (!MY._guess || MY._guess.n !== people.length) {
      var qs = pool.slice().sort(function () { return Math.random() - .5; }).slice(0, 8).map(function (x) {
        var c = x.c;
        var others = people.filter(function (y) { return y.name !== c.name; })
          .sort(function () { return Math.random() - .5; }).slice(0, 3).map(function (y) { return y.name; });
        var opts = others.concat([c.name]).sort(function () { return Math.random() - .5; });
        // 随机抽 1-2 条线索，不按固定顺序，增加区分度
        var clues = x.clues.slice().sort(function () { return Math.random() - .5; }).slice(0, x.clues.length > 1 ? 2 : 1);
        return { name: c.name, clue: clues.join('，'), opts: opts, picked: '' };
      });
      MY._guess = { qs: qs, i: 0, score: 0, n: people.length };
    }
    var g = MY._guess;

    if (g.i >= g.qs.length) {
      var rate = Math.round(g.score / g.qs.length * 100);
      var word = rate >= 90 ? '这四年没白待' : rate >= 60 ? '还行，还记得大半' : '该翻翻同学录了';
      host.innerHTML = '<div class="card guess-done"><div class="tiny">猜完了</div>' +
        '<div class="big">' + g.score + ' / ' + g.qs.length + '</div>' +
        '<p>' + word + '</p>' +
        '<button class="btn primary" id="guessAgain"><i data-lucide="rotate-ccw"></i>再来一轮</button></div>';
      $('#guessAgain').addEventListener('click', function () { MY._guess = null; MY.renderGuess(); });
      MY.icons(host);
      return;
    }

    var q = g.qs[g.i];
    host.innerHTML =
      '<div class="card guess-card">' +
        '<div class="guess-head"><span class="tiny">第 ' + (g.i + 1) + ' / ' + g.qs.length + ' 题</span>' +
          '<span class="tiny">已答对 ' + g.score + '</span></div>' +
        '<p class="guess-clue">这个人' + MY.esc(q.clue) + '。</p>' +
        '<div class="guess-opts">' + q.opts.map(function (o) {
          return '<button class="guess-opt" data-n="' + MY.esc(o) + '">' + MY.esc(o) + '</button>';
        }).join('') + '</div>' +
        '<div class="guess-foot" id="guessFoot"></div>' +
      '</div>';

    host.querySelectorAll('.guess-opt').forEach(function (b) {
      b.addEventListener('click', function () {
        if (q.picked) return;
        var pick = b.getAttribute('data-n');
        q.picked = pick;
        var right = pick === q.name;
        if (right) g.score++;
        host.querySelectorAll('.guess-opt').forEach(function (x) {
          var n = x.getAttribute('data-n');
          if (n === q.name) x.classList.add('right');
          else if (n === pick) x.classList.add('wrong');
          x.disabled = true;
        });
        var foot = $('#guessFoot');
        foot.innerHTML = '<span class="' + (right ? 'good' : 'bad') + '">' +
          (right ? '对了' : '不对，是 ' + MY.esc(q.name)) + '</span>' +
          '<button class="btn sm" id="guessNext">' + (g.i === g.qs.length - 1 ? '看成绩' : '下一题') + '</button>';
        $('#guessNext').addEventListener('click', function () { g.i++; MY.renderGuess(); });
      });
    });
    MY.icons(host);
  };

  /* 回忆格式化 面板（第 8 个互动页，放在浮层里） */
  MY.renderFormat = function () {
    var host = $('#pane-format');
    if (!host) return;
    host.innerHTML = '<div class="split"><div class="card form-card">' +
      '<h3>如果一切重来</h3>' +
      '<label class="field"><span>署名（可匿名）</span><input class="input" id="fmName" value="' + esc(me()) + '"></label>' +
      '<label class="field"><span>你想对当年的自己说什么</span><textarea class="textarea" id="fmText" placeholder="如果当初…"></textarea></label>' +
      '<button class="btn primary wide" id="fmSend"><i data-lucide="rotate-ccw"></i> 写下重来</button>' +
      '</div><div><div class="list" id="fmList"></div>' +
      '<div class="card" style="margin-top:14px;padding:18px 20px;border-style:dashed">' +
      '<div class="tiny">写成什么样都行</div>' +
      '<div class="dim" style="font-size:12.5px;line-height:1.8;margin-top:6px">写得出来，说明已经过去了。写不出来也没关系，搁着吧。</div></div></div></div>';
    MY.api.get('format_list').then(function (rows) {
      var list = $('#fmList');
      if (!rows || !rows.length) { list.innerHTML = '<div class="empty">还没人写下重来</div>'; return; }
      list.innerHTML = rows.map(function (r) {
        return '<div class="card item"><div class="top"><b>— ' + esc(r.name || '匿名') + '</b></div><div class="text">' + MY.parseRich(r.text) + '</div></div>';
      }).join('');
    });
    $('#fmSend').addEventListener('click', function () {
      var t = $('#fmText').value.trim();
      if (!t) return;
      MY.api.post('format_send', { name: $('#fmName').value, text: t }).then(function (r) {
        if (r && r.ok) { $('#fmText').value = ''; MY.toast('写下了', 'ok'); MY.renderFormat(); }
      });
    });
    MY.icons(host);
  };
})();
