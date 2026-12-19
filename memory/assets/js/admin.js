/* ============================================================
   Memory 管理控制台 —— 前端逻辑
   依赖：assets/lib/lucide.min.js（图标）、assets/lib/xlsx.full.min.js（Excel）
   ============================================================ */
(function () {
  'use strict';

  // ============================================================
  // 基础工具
  // ============================================================
  var $ = function (id) { return document.getElementById(id); };
  var ME = { name: '管理员', role: 'super', username: 'admin' };
  var COUNTS = {};

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function hasXLSX() { return typeof window.XLSX !== 'undefined'; }
  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
  }
  function safeIcons() {
    var L = window.lucide;
    if (L && typeof L.createIcons === 'function') { try { L.createIcons(); } catch (e) {} }
  }
  function toast(msg, isErr) {
    var t = $('toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' err' : '');
    clearTimeout(t._t);
    t._t = setTimeout(function () { t.className = 'toast'; }, 2600);
  }

  /** 统一请求：自动处理 403（未登录/无权限） */
  function api(action, data, cb) {
    var fd = new FormData();
    if (data) for (var k in data) {
      var v = data[k];
      fd.append(k, (v !== null && typeof v === 'object') ? JSON.stringify(v) : v);
    }
    fetch('api.php?action=' + encodeURIComponent(action), {
      method: 'POST', body: fd, credentials: 'same-origin'
    })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (res && res.error === 'unauthorized') { showLogin(); return; }
        if (cb) cb(res);
      })
      .catch(function (e) {
        console.error('[api]', action, e);
        toast('请求失败：' + action, true);
        if (cb) cb({ ok: false, error: '网络错误' });
      });
  }

  // ============================================================
  // 表定义：一个面板 = 一份配置
  // ============================================================
  var TABLES = {
    photos: {
      label: '相册', order: true, thumb: true,
      title: function (r) { return r.title || '未命名'; },
      meta: function (r) { return r.date || ''; },
      fields: [{ k: 'url', l: '图片 URL', file: true }, { k: 'title', l: '标题' },
               { k: 'date', l: '日期', tip: '例如 2023-10-12' }],
      cols: [['url', '图片URL'], ['title', '标题'], ['date', '日期'], ['sort_order', '排序']],
      required: ['url']
    },
    classmates: {
      label: '同学', order: true,
      title: function (r) { return r.name || ''; },
      meta: function (r) {
        var t = [r.role, r.location].filter(Boolean).join(' · ');
        if (r.status === '0' || r.status === 0) t = (t ? t + ' · ' : '') + '已停用';
        return t;
      },
      fields: [{ k: 'name', l: '姓名' }, { k: 'avatar', l: '头像缩写', tip: '1-2 个字' },
               { k: 'role', l: '职务' }, { k: 'zodiac', l: '星座' },
               { k: 'location', l: '现在在哪' }, { k: 'motto', l: '座右铭' },
               { k: 'quote', l: '一句话', area: true },
               { k: 'birthday', l: '生日' }, { k: 'gender', l: '性别' },
               { k: 'hometown', l: '家乡' }, { k: 'qq', l: 'QQ' }, { k: 'wechat', l: '微信' },
               { k: 'dream', l: '梦想' }, { k: 'food', l: '爱吃' }, { k: 'song', l: '歌曲' }],
      cols: [['name', '姓名'], ['avatar', '头像缩写'], ['role', '职务'], ['zodiac', '星座'],
             ['location', '现在在哪'], ['motto', '座右铭'], ['quote', '一句话'], ['birthday', '生日'],
             ['gender', '性别'], ['hometown', '家乡'], ['qq', 'QQ'], ['wechat', '微信'],
             ['dream', '梦想'], ['food', '爱吃'], ['song', '歌曲']],
      required: ['name']
    },
    teachers: {
      label: '老师', order: true,
      title: function (r) { return r.name || ''; },
      meta: function (r) {
        var t = [r.subject, r.title].filter(Boolean).join(' · ');
        if (r.status === '0' || r.status === 0) t = (t ? t + ' · ' : '') + '已停用';
        return t;
      },
      fields: [{ k: 'name', l: '姓名' }, { k: 'subject', l: '任教学科' },
               { k: 'title', l: '职称 / 身份' }, { k: 'avatar', l: '头像缩写', tip: '1-2 个字' },
               { k: 'motto', l: '给学生的一句话' }, { k: 'quote', l: '老师寄语', area: true },
               { k: 'username', l: '教师账号', tip: '可选，老师可用姓名或这个账号登录' },
               { k: 'status', l: '状态（1启用 / 0停用）' }],
      cols: [['name', '姓名'], ['subject', '任教学科'], ['title', '职称'],
             ['avatar', '头像缩写'], ['motto', '一句话'], ['quote', '寄语'], ['username', '教师账号'], ['status', '状态']],
      required: ['name']
    },
    messages: {
      label: '寄语',
      title: function (r) { return r.author || ''; },
      meta: function (r) { return (r.role || '') + (r.content ? ' · ' + r.content : ''); },
      fields: [{ k: 'author', l: '作者' }, { k: 'role', l: '身份' }, { k: 'avatar', l: '头像缩写' },
               { k: 'content', l: '内容', area: true }],
      cols: [['author', '作者'], ['role', '身份'], ['avatar', '头像缩写'], ['content', '内容']],
      required: ['content']
    },
    memories: {
      label: '回忆录', order: true,
      title: function (r) { return r.title || ''; },
      meta: function (r) { return [(r.date || ''), (r.type || '')].filter(Boolean).join(' · '); },
      fields: [{ k: 'date', l: '日期' }, { k: 'title', l: '标题' }, { k: 'type', l: '类型' },
               { k: 'description', l: '描述', area: true }],
      cols: [['date', '日期'], ['title', '标题'], ['type', '类型'], ['description', '描述'], ['sort_order', '排序']],
      required: ['title']
    },
    stats: {
      label: '账单数字', order: true,
      title: function (r) { return r.label || ''; },
      meta: function (r) { return (r.num || 0) + (r.icon ? ' · ' + r.icon : ''); },
      fields: [{ k: 'label', l: '标签' }, { k: 'num', l: '数字' },
               { k: 'icon', l: '图标名', tip: 'lucide 图标名，如 users' }],
      cols: [['label', '标签'], ['num', '数字'], ['icon', '图标名'], ['sort_order', '排序']],
      required: ['label']
    },
    fortunes: {
      label: '今日运势',
      title: function (r) { return r.text || ''; },
      meta: function (r) { return r.tag || ''; },
      fields: [{ k: 'text', l: '句子', area: true }, { k: 'tag', l: '标签' }],
      cols: [['text', '句子'], ['tag', '标签']],
      required: ['text']
    },
    guestbook: {
      label: '留言',
      title: function (r) { return r.name || ''; },
      meta: function (r) {
        var s = (r.created_at || '') + (r.content ? ' · ' + r.content : '');
        if (r.approved === '0' || r.approved === 0) s = '【待审】' + s;
        return s;
      },
      fields: [{ k: 'name', l: '昵称' }, { k: 'content', l: '内容', area: true }],
      cols: [['name', '昵称'], ['content', '内容']],
      required: ['name', 'content']
    },
    capsules: {
      label: '时光胶囊',
      title: function (r) { return (r.from_who || '') + ' 致 ' + (r.target || ''); },
      meta: function (r) {
        return [(r.created_at || ''), (r.unlock_at ? '解封 ' + r.unlock_at : ''), (r.content || '')]
          .filter(Boolean).join(' · ');
      },
      fields: [{ k: 'from_who', l: '署名' }, { k: 'target', l: '写给谁' },
               { k: 'content', l: '内容', area: true },
               { k: 'unlock_at', l: '解封时间', tip: '留空 = 立即公开，格式 2027-04-01 09:00' }],
      cols: [['from_who', '署名'], ['target', '写给谁'], ['content', '内容'], ['unlock_at', '解封时间']],
      required: ['content']
    },
    chat_messages: {
      label: '聊天记录', canAdd: false, canEdit: false,
      title: function (r) { return r.name || '匿名'; },
      meta: function (r) { return (r.created_at || '') + ' · ' + (r.message || ''); },
      fields: [], cols: [['name', '发送人'], ['message', '内容'], ['created_at', '时间']],
      required: []
    }
  };

  // ============================================================
  // 侧栏导航
  // ============================================================
  var NAV = [
    { group: '总览' },
    { id: 'dashboard', label: '控制台', icon: '📊' },
    { id: 'trend', label: '数据趋势', icon: '📈' },
    { id: 'visits', label: '访问统计', icon: '👣' },

    { group: '内容管理' },
    { id: 'photos', label: '相册', icon: '🖼' },
    { id: 'classmates', label: '同学', icon: '👥' },
    { id: 'teachers', label: '老师', icon: '👨‍🏫' },
    { id: 'approvals', label: '资料审批', icon: '✅', count: 'pending_profiles' },
    { id: 'messages', label: '寄语', icon: '💬' },
    { id: 'memories', label: '回忆录', icon: '🕰' },
    { id: 'stats', label: '账单数字', icon: '🔢' },
    { id: 'fortunes', label: '今日运势', icon: '✨' },
    { id: 'guestbook', label: '留言审核', icon: '✉️' },
    { id: 'capsules', label: '时光胶囊', icon: '📦' },

    { group: '互动管理' },
    { id: 'chat', label: '聊天管理', icon: '🗨' },
    { id: 'bgm', label: '背景音乐', icon: '🎵' },
    { id: 'mutes', label: '禁言管理', icon: '🔇' },
    { id: 'badwords', label: '敏感词', icon: '🚫' },

    { group: '系统' },
    { id: 'notices', label: '站内通知', icon: '🔔', count: 'unread_notice' },
    { id: 'recycle', label: '回收站', icon: '♻️', count: 'recycle' },
    { id: 'accounts', label: '管理员', icon: '🛡', need: 'super' },
    { id: 'logs', label: '操作日志', icon: '📜' },
    { id: 'backup', label: '备份恢复', icon: '💾', need: 'super' },
    { id: 'diag', label: '系统诊断', icon: '🩺' },
    { id: 'pdf', label: '导出纪念册', icon: '🖨' },
    { id: 'settings', label: '设置', icon: '⚙️', need: 'super' }
  ];

  var currentPanel = '';

  function buildSidebar() {
    var box = $('sidebarNav');
    var html = '';
    NAV.forEach(function (n) {
      if (n.group) { html += '<div class="nav-group">' + esc(n.group) + '</div>'; return; }
      if (n.need === 'super' && ME.role !== 'super') return;
      html += '<div class="admin-nav-item" data-panel="' + n.id + '">' +
        '<span class="ic">' + n.icon + '</span><span>' + esc(n.label) + '</span>' +
        (n.count ? '<span class="cnt" id="cnt-' + n.id + '"></span>' : '') +
        '</div>';
    });
    box.innerHTML = html;

    box.querySelectorAll('.admin-nav-item').forEach(function (el) {
      el.addEventListener('click', function () {
        go(el.getAttribute('data-panel'));
        if (window.innerWidth <= 860) closeDrawer();
      });
    });
  }

  function go(panel) {
    currentPanel = panel;
    document.querySelectorAll('.admin-nav-item').forEach(function (n) {
      n.classList.toggle('active', n.getAttribute('data-panel') === panel);
    });
    document.querySelectorAll('.admin-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'panel-' + panel);
    });
    var fn = PANELS[panel];
    if (fn) fn();
    else if (TABLES[panel]) renderListPanel(panel);
    refreshCounts();
  }

  function refreshCounts() {
    api('counts', {}, function (res) {
      if (!res || !res.ok) return;
      COUNTS = res.counts || {};
      setCnt('notices', COUNTS.unread_notice);
      setCnt('recycle', COUNTS.recycle);
      setCnt('guestbook', COUNTS.pending_guestbook);
      setCnt('approvals', COUNTS.pending_profiles);
      setCnt('capsules', COUNTS.soon_capsule);
      var nb = $('noticeDot');
      if (nb) nb.style.display = COUNTS.unread_notice > 0 ? 'inline-block' : 'none';
    });
  }
  function setCnt(panel, v) {
    var el = $('cnt-' + panel);
    if (!el) return;
    if (!v) { el.textContent = ''; el.style.display = 'none'; return; }
    el.textContent = v;
    el.style.display = '';
    el.classList.toggle('hot', panel === 'guestbook' || panel === 'notices' || panel === 'approvals');
  }

  // ============================================================
  // 抽屉 / 主题
  // ============================================================
  function openDrawer() {
    $('sidebar').classList.add('open');
    $('mobileOverlay').classList.add('show');
  }
  function closeDrawer() {
    $('sidebar').classList.remove('open');
    $('mobileOverlay').classList.remove('show');
  }

  function applyTheme(t) {
    document.body.setAttribute('data-theme', t === 'light' ? 'light' : 'dark');
    try { localStorage.setItem('mem-theme', t); } catch (e) {}
    var b = $('themeBtn');
    if (b) b.textContent = t === 'light' ? '🌙' : '☀️';
  }
  function toggleTheme() {
    var cur = document.body.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(cur);
    toast(cur === 'light' ? '已切到亮色主题' : '已切到暗色主题');
  }

  // ============================================================
  // 弹窗
  // ============================================================
  function modal(title, bodyHtml, actions, wide) {
    closeModal();
    var ov = document.createElement('div');
    ov.className = 'modal-overlay';
    ov.id = 'modalOverlay';
    ov.innerHTML = '<div class="modal-card glass-card' + (wide ? ' wide' : '') + '">' +
      '<div class="modal-title">' + title + '</div>' + bodyHtml +
      '<div class="modal-actions">' + (actions || '') + '</div></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeModal(); });
    document.body.appendChild(ov);
    safeIcons();
    return ov;
  }
  function closeModal() {
    var ov = $('modalOverlay');
    if (ov) ov.remove();
  }
  function confirmBox(msg, onOk, danger) {
    modal('确认操作',
      '<div class="modal-tip">' + msg + '</div>',
      '<button class="btn btn-ghost" onclick="MEM.closeModal()">取消</button>' +
      '<button class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + '" id="cfmOk">确定</button>');
    $('cfmOk').addEventListener('click', function () { closeModal(); onOk(); });
  }

  function canEdit() { return ME.role === 'super' || ME.role === 'mod'; }
  function canManage() { return ME.role === 'super'; }

  // ============================================================
  // 通用列表面板（分页 / 排序 / 搜索 / 批量 / 拖拽 / Excel）
  // ============================================================
  var LS = {}; // 每个面板的列表状态

  function st(panel) {
    if (!LS[panel]) LS[panel] = { page: 1, size: 20, sort: 'id', dir: 'desc', q: '', total: 0, rows: [], sel: {} };
    return LS[panel];
  }

  function renderListPanel(panel, hostId) {
    var T = TABLES[panel];
    var s = st(panel);
    var host = $(hostId || ('panel-' + panel));
    if (!host || !T) return;

    // 首次进入时渲染骨架，之后只刷新列表区
    if (!host.dataset.ready) {
      host.innerHTML =
        '<div class="admin-header">' +
          '<div><h1>' + esc(T.label) + '</h1><div class="sub" id="sub-' + panel + '"></div></div>' +
          '<div class="actions" id="act-' + panel + '"></div>' +
        '</div>' +
        '<div class="toolbar">' +
          '<div class="search-box"><input id="q-' + panel + '" placeholder="搜索' + esc(T.label) + '..."></div>' +
          '<select class="form-select" id="size-' + panel + '" style="width:96px">' +
            '<option value="20">20 条/页</option><option value="50">50 条/页</option>' +
            '<option value="100">100 条/页</option></select>' +
          '<div class="grow"></div>' +
        '</div>' +
        '<div class="bulkbar" id="bulk-' + panel + '"></div>' +
        '<div class="list-table" id="list-' + panel + '"></div>' +
        '<div class="pager" id="pager-' + panel + '"></div>';
      host.dataset.ready = '1';

      // 操作按钮（按每张表的开关决定显示哪些）
      var acts = $('act-' + panel);
      var html = '';
      if (canEdit()) {
        html += '<button class="btn btn-ghost" data-a="export">⬇ 导出</button>';
        if (T.canAdd !== false) html += '<button class="btn btn-ghost" data-a="import">⬆ 导入</button>';
        if (T.order) html += '<button class="btn btn-ghost" data-a="order">↕ 手动排序</button>';
        if (T.canAdd !== false) html += '<button class="btn btn-primary" data-a="new">＋ 添加</button>';
      }
      acts.innerHTML = html;
      acts.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]');
        if (!b) return;
        var a = b.getAttribute('data-a');
        if (a === 'export') exportTable(panel);
        else if (a === 'import') importTable(panel);
        else if (a === 'new') openEditor(panel, null);
        else if (a === 'order') toggleOrderMode(panel);
      });

      // 搜索（防抖）
      var qi = $('q-' + panel);
      var tm = null;
      qi.addEventListener('input', function () {
        clearTimeout(tm);
        tm = setTimeout(function () {
          st(panel).q = qi.value.trim();
          st(panel).page = 1;
          if (panel === 'chat_messages') loadChatInto(panel); else loadList(panel);
        }, 320);
      });
      $('size-' + panel).addEventListener('change', function () {
        st(panel).size = parseInt(this.value, 10) || 20;
        st(panel).page = 1;
        if (panel === 'chat_messages') loadChatInto(panel); else loadList(panel);
      });
    }

    if (panel === 'chat_messages') loadChatInto(panel);
    else loadList(panel);
  }

  function loadChatInto(panel) {
    var s = st(panel);
    api('chat_list', { page: s.page, size: s.size, q: s.q }, function (res) {
      if (!res || !res.ok) return renderRows(panel, []);
      s.rows = res.rows; s.total = res.total;
      renderRows(panel, res.rows, res);
    });
  }

  function loadList(panel) {
    var s = st(panel);
    api('list', { table: panel, page: s.page, size: s.size, sort: s.sort, dir: s.dir, q: s.q },
      function (res) {
        if (!res || !res.ok) { renderRows(panel, []); return; }
        s.rows = res.rows; s.total = res.total; s.pages = res.pages;
        s.sel = {};
        renderRows(panel, res.rows, res);
      });
  }

  function renderRows(panel, rows, meta) {
    var T = TABLES[panel];
    var box = $('list-' + panel);
    var sub = $('sub-' + panel);
    if (!box) return;
    var s = st(panel);

    if (sub) sub.textContent = '共 ' + (s.total || rows.length) + ' 条' +
      (s.q ? '（搜索：' + s.q + '）' : '');
    if (!rows.length) {
      box.innerHTML = '<div class="empty glass-card"><div class="big">📭</div>' +
        (s.q ? '没有匹配「' + esc(s.q) + '」的记录' : '还没有数据') + '</div>';
      renderPager(panel, meta);
      return;
    }

    box.innerHTML = rows.map(function (r, i) {
      var thumb = T.thumb && r.url ? '<img class="thumb" src="' + esc(r.url) + '" loading="lazy">' : '';
      var ops = '';
      if (canEdit()) {
        if (T.canEdit !== false) {
          ops += '<button class="btn btn-ghost btn-sm" data-act="edit" data-id="' + r.id + '">编辑</button>';
        }
        ops += '<button class="btn btn-danger btn-sm" data-act="del" data-id="' + r.id + '">删除</button>';
      }
      return '<div class="list-row" data-id="' + r.id + '" data-idx="' + i + '">' +
        (canEdit() ? '<input type="checkbox" class="chk" data-id="' + r.id + '">' : '') +
        (T.order ? '<span class="grip" title="按住拖拽排序">⠿</span>' : '') +
        thumb +
        '<div class="main"><div class="title">' + esc(T.title(r)) + '</div>' +
        '<div class="meta">' + esc(T.meta(r)) + '</div></div>' +
        (ops ? '<div class="ops">' + ops + '</div>' : '') +
        '</div>';
    }).join('');

    box.querySelectorAll('[data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = parseInt(b.getAttribute('data-id'), 10);
        if (b.getAttribute('data-act') === 'edit') openEditor(panel, id);
        else askDelete(panel, [id]);
      });
    });
    box.querySelectorAll('.chk').forEach(function (c) {
      c.addEventListener('change', function () {
        var id = c.getAttribute('data-id');
        if (c.checked) s.sel[id] = 1; else delete s.sel[id];
        renderBulk(panel);
      });
    });

    if (T.order) initDragSort(panel);
    renderPager(panel, meta);
    safeIcons();
  }

  function renderBulk(panel) {
    var s = st(panel);
    var ids = Object.keys(s.sel);
    var bar = $('bulk-' + panel);
    if (!bar) return;
    if (!ids.length) { bar.className = 'bulkbar'; bar.innerHTML = ''; return; }
    bar.className = 'bulkbar show';

    var extra = '';
    if (panel === 'guestbook') extra = '<button class="btn btn-ok btn-sm" data-b="approve">通过</button>' +
      '<button class="btn btn-ghost btn-sm" data-b="reject">转待审</button>';
    if (panel === 'classmates') {
      extra = '<button class="btn btn-ghost btn-sm" data-b="enable">启用</button>' +
        '<button class="btn btn-ghost btn-sm" data-b="disable">停用</button>' +
        '<button class="btn btn-ghost btn-sm" data-b="resetpwd">重置密码</button>' +
        '<button class="btn btn-ghost btn-sm" data-b="exportsel">导出选中</button>';
    }

    bar.innerHTML = '<span class="n">已选 ' + ids.length + ' 项</span>' +
      '<button class="btn btn-ghost btn-sm" data-b="all">全选本页</button>' +
      '<button class="btn btn-ghost btn-sm" data-b="none">取消</button>' +
      '<span class="grow"></span>' + extra +
      '<button class="btn btn-danger btn-sm" data-b="delete">删除</button>';

    bar.querySelectorAll('[data-b]').forEach(function (b) {
      b.addEventListener('click', function () { bulkAction(panel, b.getAttribute('data-b')); });
    });
  }

  function bulkAction(panel, op) {
    var s = st(panel);
    if (op === 'all') {
      s.rows.forEach(function (r) { s.sel[r.id] = 1; });
      document.querySelectorAll('#list-' + panel + ' .chk').forEach(function (c) { c.checked = true; });
      return renderBulk(panel);
    }
    if (op === 'none') {
      s.sel = {};
      document.querySelectorAll('#list-' + panel + ' .chk').forEach(function (c) { c.checked = false; });
      return renderBulk(panel);
    }
    var ids = Object.keys(s.sel).map(Number);
    if (op === 'exportsel') {
      var picked = s.rows.filter(function (r) { return s.sel[r.id]; });
      exportRows(panel, picked, TABLES[panel].label + '_选中_' + stamp());
      return;
    }
    if (op === 'resetpwd') return resetPasswords(ids);
    if (op === 'delete') {
      return confirmBox('确定删除选中的 ' + ids.length + ' 条记录？<br>删除后会进入回收站，可以还原。',
        function () { doBulk(panel, ids, 'delete'); }, true);
    }
    doBulk(panel, ids, op);
  }

  function doBulk(panel, ids, op) {
    if (panel === 'chat_messages') {
      return api('chat_delete', { ids: ids }, function (res) {
        toast(res && res.ok ? ('已删除 ' + res.deleted + ' 条') : '删除失败', !(res && res.ok));
        loadChatInto(panel); refreshCounts();
      });
    }
    api('bulk', { table: panel, ids: ids, op: op }, function (res) {
      if (res && res.ok) {
        toast('操作完成，影响 ' + (res.affected || 0) + ' 条');
        st(panel).sel = {};
        loadList(panel); refreshCounts();
      } else {
        toast((res && res.error) || '操作失败', true);
      }
    });
  }

  function askDelete(panel, ids) {
    confirmBox('确定删除这条记录？<br>删除后会进入回收站，可以还原。', function () {
      if (panel === 'chat_messages') return doBulk(panel, ids, 'delete');
      api('del', { table: panel, id: ids[0] }, function (res) {
        if (res && res.ok) { toast('已删除，可在回收站还原'); loadList(panel); refreshCounts(); }
        else toast((res && res.error) || '删除失败', true);
      });
    }, true);
  }

  function renderPager(panel, meta) {
    var s = st(panel);
    var box = $('pager-' + panel);
    if (!box) return;
    var pages = (meta && meta.pages) || s.pages || 1;
    var page = (meta && meta.page) || s.page || 1;
    if (pages <= 1) { box.innerHTML = ''; return; }

    var out = '<button class="pg" data-p="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>‹</button>';
    var from = Math.max(1, page - 2), to = Math.min(pages, from + 4);
    from = Math.max(1, to - 4);
    if (from > 1) out += '<button class="pg" data-p="1">1</button>' + (from > 2 ? '<span class="info">…</span>' : '');
    for (var i = from; i <= to; i++) {
      out += '<button class="pg' + (i === page ? ' on' : '') + '" data-p="' + i + '">' + i + '</button>';
    }
    if (to < pages) out += (to < pages - 1 ? '<span class="info">…</span>' : '') +
      '<button class="pg" data-p="' + pages + '">' + pages + '</button>';
    out += '<button class="pg" data-p="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>›</button>';
    out += '<span class="info">第 ' + page + ' / ' + pages + ' 页</span>';

    box.innerHTML = out;
    box.querySelectorAll('[data-p]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = parseInt(b.getAttribute('data-p'), 10);
        if (p < 1 || p > pages || p === page) return;
        st(panel).page = p;
        if (panel === 'chat_messages') loadChatInto(panel); else loadList(panel);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  // ---------- 拖拽排序 ----------
  function toggleOrderMode(panel) {
    var s = st(panel);
    if (s.size < 100) {
      s.size = 100; s.page = 1;
      var sel = $('size-' + panel);
      if (sel) sel.value = '100';
      loadList(panel);
      toast('已切到每页 100 条，直接拖拽行即可排序');
    } else {
      toast('已经是每页 100 条，拖拽行即可排序');
    }
  }

  function initDragSort(panel) {
    var box = $('list-' + panel);
    if (!box || !canEdit()) return;
    var dragEl = null;

    box.querySelectorAll('.list-row').forEach(function (row) {
      row.draggable = true;
      row.addEventListener('dragstart', function (e) {
        dragEl = row; row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      row.addEventListener('dragend', function () {
        row.classList.remove('dragging');
        box.querySelectorAll('.list-row').forEach(function (r) { r.classList.remove('drop-target'); });
        dragEl = null;
      });
      row.addEventListener('dragover', function (e) {
        e.preventDefault();
        if (!dragEl || row === dragEl) return;
        row.classList.add('drop-target');
      });
      row.addEventListener('dragleave', function () { row.classList.remove('drop-target'); });
      row.addEventListener('drop', function (e) {
        e.preventDefault();
        row.classList.remove('drop-target');
        if (!dragEl || row === dragEl) return;
        var rows = Array.prototype.slice.call(box.querySelectorAll('.list-row'));
        var from = rows.indexOf(dragEl), to = rows.indexOf(row);
        if (from < 0 || to < 0) return;
        if (from < to) row.parentNode.insertBefore(dragEl, row.nextSibling);
        else row.parentNode.insertBefore(dragEl, row);
        saveOrder(panel);
      });
    });
  }

  function saveOrder(panel) {
    var box = $('list-' + panel);
    var ids = Array.prototype.slice.call(box.querySelectorAll('.list-row'))
      .map(function (r) { return parseInt(r.getAttribute('data-id'), 10); });
    api('reorder', { table: panel, ids: ids }, function (res) {
      if (res && res.ok) toast('排序已保存');
      else toast((res && res.error) || '排序保存失败', true);
    });
  }

  // ============================================================
  // 编辑表单
  // ============================================================
  var EDIT = { panel: null, id: null };

  function openEditor(panel, id) {
    var T = TABLES[panel];
    if (!T) return;
    if (T.canEdit === false) return toast('这类记录不支持编辑', true);
    EDIT.panel = panel; EDIT.id = id;

    var row = null;
    if (id !== null) row = (st(panel).rows || []).filter(function (r) { return r.id === id; })[0];
    var data = row || {};

    var body = '<div class="form-row">';
    T.fields.forEach(function (f, i) {
      var v = data[f.k] === null || data[f.k] === undefined ? '' : data[f.k];
      body += '<div class="form-group">' +
        '<label class="form-label">' + esc(f.l) +
        (f.tip ? '<span class="dict" data-tip="' + esc(f.tip) + '">?</span>' : '') +
        (T.required.indexOf(f.k) >= 0 ? ' <span style="color:#f87171">*</span>' : '') + '</label>';

      if (f.file) {
        body += '<input type="file" class="form-input" id="ef-file-' + f.k + '" accept="image/*" capture="environment">' +
          '<input type="hidden" id="ef-' + f.k + '" value="' + esc(v) + '">' +
          (v ? '<img src="' + esc(v) + '" style="max-width:100%;margin-top:8px;border-radius:8px">' : '');
      } else if (f.area) {
        body += '<textarea class="form-input" id="ef-' + f.k + '">' + esc(v) + '</textarea>';
      } else {
        body += '<input class="form-input" id="ef-' + f.k + '" value="' + esc(v) + '">';
      }
      body += '</div>';
    });
    body += '</div>';

    if (panel === 'classmates' && id !== null) {
      body += '<div class="form-hint">登录账号：' + esc(data.username || '（未生成）') +
        '　状态：' + (data.status === '0' || data.status === 0 ? '已停用' : '启用中') + '</div>';
    }

    modal((id === null ? '添加' : '编辑') + ' · ' + esc(T.label), body,
      '<button class="btn btn-ghost" onclick="MEM.closeModal()">取消</button>' +
      '<button class="btn btn-primary" id="efSave">保存</button>');

    T.fields.forEach(function (f) {
      if (!f.file) return;
      var fi = $('ef-file-' + f.k);
      if (!fi) return;
      fi.addEventListener('change', function () {
        if (!fi.files[0]) return;
        var fd = new FormData();
        fd.append('file', fi.files[0]);
        toast('正在上传...');
        fetch('api.php?action=upload', { method: 'POST', body: fd, credentials: 'same-origin' })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.ok) {
              $('ef-' + f.k).value = res.url;
              toast('图片已上传');
            } else toast((res && res.msg) || '上传失败', true);
          })
          .catch(function () { toast('上传失败', true); });
      });
    });

    $('efSave').addEventListener('click', function () { saveEditor(); });
  }

  function saveEditor() {
    var panel = EDIT.panel, T = TABLES[panel];
    var data = {}, missing = [];
    T.fields.forEach(function (f) {
      var el = $('ef-' + f.k);
      if (!el) return;
      var v = el.value.trim();
      if (T.required.indexOf(f.k) >= 0 && v === '') {
        missing.push(f.l);
        el.classList.add('form-err');
      } else {
        el.classList.remove('form-err');
      }
      data[f.k] = v;
    });

    if (missing.length) { toast('请填写：' + missing.join('、'), true); return; }

    var payload = { table: panel, data: data };
    if (EDIT.id !== null) payload.id = EDIT.id;

    api('save', payload, function (res) {
      if (res && res.ok) {
        closeModal();
        toast('已保存');
        loadList(panel); refreshCounts();
      } else {
        toast((res && res.error) || '保存失败', true);
      }
    });
  }

  // ============================================================
  // Excel 导入 / 导出
  // ============================================================
  function exportRows(panel, rows, filename) {
    var T = TABLES[panel];
    if (!T || !rows.length) { toast('没有可导出的数据'); return; }
    var aoa = [T.cols.map(function (c) { return c[1]; })];
    rows.forEach(function (r) {
      aoa.push(T.cols.map(function (c) {
        var v = r[c[0]];
        return v === null || v === undefined ? '' : v;
      }));
    });
    writeSheet(aoa, T.label, filename);
  }

  function exportTable(panel) {
    var T = TABLES[panel], s = st(panel);
    if (panel === 'chat_messages') {
      // 聊天记录走专用接口
      return api('chat_list', { page: 1, size: 200, q: s.q }, function (res) {
        if (!res || !res.ok) return toast('导出失败', true);
        exportRows(panel, res.rows, T.label + '_' + stamp());
      });
    }
    api('list', { table: panel, page: 1, size: 200, q: s.q, sort: s.sort, dir: s.dir }, function (res) {
      if (!res || !res.ok) return toast('导出失败', true);
      exportRows(panel, res.rows, T.label + '_' + stamp());
      if (res.total > 200) toast('已导出前 200 条，共 ' + res.total + ' 条');
    });
  }

  function writeSheet(aoa, sheetName, filename) {
    if (hasXLSX()) {
      var ws = window.XLSX.utils.aoa_to_sheet(aoa);
      var wb = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(wb, ws, String(sheetName).substring(0, 30));
      window.XLSX.writeFile(wb, filename + '.xlsx');
    } else {
      var csv = aoa.map(function (row) {
        return row.map(function (c) {
          var s = String(c === null || c === undefined ? '' : c);
          return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        }).join(',');
      }).join('\n');
      var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename + '.csv';
      a.click();
      URL.revokeObjectURL(a.href);
      toast('SheetJS 未加载，已导出为 CSV');
      return;
    }
    toast('导出成功');
  }

  function importTable(panel) {
    var T = TABLES[panel];
    if (!T) return;
    var hint = T.cols.map(function (c) { return c[1]; }).join(' / ');
    var imp = { rows: null };

    modal('导入 · ' + esc(T.label),
      '<div class="modal-tip">支持 <b>.xlsx / .xls / .csv</b>，第一行是表头，列顺序不限。<br>' +
      '可用列名：<br><b>' + esc(hint) + '</b><br>' +
      '必填：<b>' + esc(T.required.map(function (k) {
        var f = T.fields.filter(function (x) { return x.k === k; })[0];
        return f ? f.l : k;
      }).join('、') || '无') + '</b></div>' +
      '<button class="btn btn-ghost btn-sm" id="impTpl">先下载模板</button>' +
      '<div class="form-group" style="margin-top:12px">' +
        '<label class="form-label">选择文件</label>' +
        '<input type="file" class="form-input" id="impFile" accept=".xlsx,.xls,.csv"></div>' +
      '<div id="impPrev" style="display:none"><label class="form-label">预览</label>' +
        '<div class="preview-box" id="impPrevBox"></div></div>' +
      '<div id="impRes"></div>',
      '<button class="btn btn-ghost" onclick="MEM.closeModal()">取消</button>' +
      '<button class="btn btn-primary" id="impGo" disabled>确认导入</button>');

    $('impTpl').addEventListener('click', function () {
      writeSheet([T.cols.map(function (c) { return c[1]; })], T.label, T.label + '_导入模板');
    });

    $('impFile').addEventListener('change', function (e) {
      var f = e.target.files[0];
      if (!f) return;
      var isExcel = /\.(xlsx|xls)$/i.test(f.name);
      if (isExcel && !hasXLSX()) return toast('SheetJS 未加载，请改用 CSV', true);

      var rd = new FileReader();
      rd.onerror = function () { toast('文件读取失败', true); };
      rd.onload = function (ev) {
        try {
          var aoa;
          if (isExcel) {
            var wb = window.XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
            aoa = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
          } else {
            var text = String(ev.target.result).replace(/\r/g, '');
            aoa = text.split('\n').filter(function (l) { return l.trim() !== ''; })
              .map(function (l) { return l.split(','); });
          }
          if (!aoa.length) return toast('文件是空的', true);

          var rows = mapRows(panel, aoa);
          imp.rows = rows;

          $('impPrev').style.display = 'block';
          $('impPrevBox').textContent =
            '表头 ' + (aoa[0] || []).join(' | ') + '\n' +
            '有效数据 ' + rows.length + ' 行\n' +
            '────────────────\n' +
            rows.slice(0, 6).map(function (r) {
              return T.cols.map(function (c) { return r[c[0]] || '—'; }).join(' | ');
            }).join('\n');
          var g = $('impGo');
          g.disabled = !rows.length;
          g.textContent = rows.length ? ('确认导入 ' + rows.length + ' 条') : '没有有效数据';
        } catch (err) { toast('解析失败：' + err.message, true); }
      };
      if (isExcel) rd.readAsArrayBuffer(f); else rd.readAsText(f, 'UTF-8');
    });

    $('impGo').addEventListener('click', function () {
      if (!imp.rows || !imp.rows.length) return;
      var g = $('impGo');
      g.disabled = true; g.textContent = '导入中...';
      api('admin_bulk_save', { table: panel, rows: imp.rows }, function (res) {
        if (res && res.ok) {
          var html = '<div class="result-box"><span class="good">✅ 成功导入 ' + res.imported + ' 条</span>';
          if (res.failed_total) {
            html += '<div class="bad" style="margin-top:6px">⚠️ ' + res.failed_total + ' 条跳过：<br>' +
              (res.failed || []).map(function (x) { return '· ' + esc(x); }).join('<br>') + '</div>';
          }
          html += '</div>';
          $('impRes').innerHTML = html;
          g.textContent = '完成';
          setTimeout(function () { closeModal(); loadList(panel); refreshCounts(); },
            res.failed_total ? 3500 : 800);
        } else {
          toast((res && res.error) || '导入失败', true);
          g.disabled = false; g.textContent = '确认导入';
        }
      });
    });
  }

  /** 表头 → 字段映射：中文名 / 英文字段名 / 位置兜底 */
  function mapRows(panel, aoa) {
    var T = TABLES[panel];
    var alias = {};
    T.cols.forEach(function (c) {
      alias[String(c[1]).toLowerCase().trim()] = c[0];
      alias[String(c[0]).toLowerCase().trim()] = c[0];
    });

    var idx = {};
    (aoa[0] || []).forEach(function (h, i) {
      var k = String(h === null || h === undefined ? '' : h).toLowerCase().trim();
      if (k && alias[k]) idx[i] = alias[k];
    });
    if (!Object.keys(idx).length) {
      T.cols.forEach(function (c, i) { idx[i] = c[0]; });
    }

    var out = [];
    aoa.slice(1).forEach(function (r) {
      if (!r) return;
      var empty = r.every(function (c) {
        return String(c === null || c === undefined ? '' : c).trim() === '';
      });
      if (empty) return;
      var o = {};
      Object.keys(idx).forEach(function (i) {
        var v = r[i];
        o[idx[i]] = String(v === null || v === undefined ? '' : v).trim();
      });
      out.push(o);
    });
    return out;
  }

  // ============================================================
  // 表盘组件
  // ============================================================
  function gaugeHtml(label, val, max, i) {
    var pct = max > 0 ? Math.min(100, Math.round(val / max * 100)) : 0;
    var r = 31, c = 2 * Math.PI * r;
    var off = c - pct / 100 * c;
    var v = Number(val) || 0;
    return '<div class="glass-card gauge-card">' +
      '<div class="gauge-ring g' + ((i % 6) + 1) + '">' +
        '<svg viewBox="0 0 72 72">' +
          '<circle class="track" cx="36" cy="36" r="' + r + '"></circle>' +
          '<circle class="bar" cx="36" cy="36" r="' + r + '"' +
            ' stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + c.toFixed(2) + '"' +
            ' data-off="' + off.toFixed(2) + '"></circle>' +
        '</svg>' +
        '<div class="pct">' + pct + '%</div>' +
      '</div>' +
      '<div class="gauge-body">' +
        '<div class="gauge-num"><span data-to="' + v + '">0</span></div>' +
        '<div class="gauge-label">' + esc(label) + '</div>' +
      '</div>' +
    '</div>';
  }

  function animateGauges(box) {
    if (!box) return;
    box.querySelectorAll('.gauge-ring .bar').forEach(function (el) {
      var off = parseFloat(el.getAttribute('data-off'));
      setTimeout(function () { el.setAttribute('stroke-dashoffset', off); }, 80);
    });
    box.querySelectorAll('.gauge-num [data-to]').forEach(function (el) {
      countUp(el, parseInt(el.getAttribute('data-to'), 10) || 0, 1000);
    });
  }

  function countUp(el, target, dur) {
    dur = dur || 900;
    var t0 = performance.now();
    function tick(now) {
      var p = Math.min(1, (now - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * e);
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = target;
    }
    requestAnimationFrame(tick);
  }

  // ============================================================
  // 面板实现
  // ============================================================
  var PANELS = {};

  // ---------- 资料审批（学生 / 老师超过字数阈值的资料补充） ----------
  (function () {
    var LABELS = {
      avatar: '头像缩写', role: '职务', zodiac: '星座', location: '现居地', motto: '座右铭 / 一句话',
      quote: '一句话 / 寄语', birthday: '生日', gender: '性别', hometown: '家乡', qq: 'QQ',
      wechat: '微信', dream: '梦想', food: '喜欢的食物', song: '喜欢听的歌',
      subject: '任教学科', title: '职称 / 身份'
    };
    var sel = {};
    function label(k) { return LABELS[k] || k; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

    function review(ids, act, cb) {
      api('profile_pending_review', { act: act, ids: JSON.stringify(ids) }, function (res) {
        if (res && res.ok) { toast(act === 'approve' ? '已通过 ' + res.done + ' 条' : '已驳回 ' + res.done + ' 条'); cb && cb(); }
        else toast((res && res.error) || '操作失败', true);
      });
    }

    PANELS.approvals = function () {
      var host = $('panel-approvals');
      if (!host) return;
      sel = {};
      host.innerHTML = '<div class="admin-header"><div><h1>资料审批</h1>' +
        '<div class="sub">学生 / 老师自己补充资料：总字数超过 300 字会进这里，通过后才对外生效</div></div>' +
        '<div class="actions" id="apprHeads"></div></div>' +
        '<div class="bulkbar" id="apprBulk"></div>' +
        '<div id="apprList"><div class="empty glass-card">加载中…</div></div>';

      api('profile_pending_list', {}, function (res) {
        var rows = (res && res.ok && res.rows) || [];
        var box = $('apprList');
        if (!box) return;
        if (!rows.length) {
          box.innerHTML = '<div class="empty glass-card"><div class="big">✅</div>没有待审批的资料，都处理完了</div>';
          $('apprHeads').innerHTML = '';
          return;
        }
        $('apprHeads').innerHTML = '<button class="btn btn-print" style="background:#16a34a;color:#fff" id="apprAllOk">全部通过（' + rows.length + '）</button>';
        $('apprAllOk').addEventListener('click', function () {
          confirmBox('确定把 ' + rows.length + ' 条待审批资料全部通过？', function () {
            review(rows.map(function (r) { return r.id; }), 'approve', function () { refreshCounts(); PANELS.approvals(); });
          });
        });

        box.innerHTML = rows.map(function (r) {
          var isT = r.user_type === 'teacher';
          var old = r.old || {};
          var lines = Object.keys(r.data || {}).filter(function (k) {
            return String(r.data[k] == null ? '' : r.data[k]) !== String(old[k] == null ? '' : old[k]);
          }).map(function (k) {
            var ov = old[k] ? String(old[k]) : '（空）';
            return '<div class="meta" style="margin-top:4px"><b>' + esc(label(k)) + '</b>：' +
              '<span style="color:#8a8f9e;text-decoration:line-through">' + esc(ov.slice(0, 80)) + '</span> → ' +
              '<span style="color:#e8ebf5">' + esc(String(r.data[k] || '').slice(0, 160)) + '</span></div>';
          }).join('') || '<div class="meta">内容和现在一样，没有改动</div>';
          return '<div class="list-row" data-id="' + r.id + '">' +
            '<input type="checkbox" class="chk appr-chk" data-id="' + r.id + '">' +
            '<div class="main"><div class="title">' +
              '<span class="tag" style="margin-right:6px;color:' + (isT ? '#7c6cff' : '#16a34a') + '">' + (isT ? '老师' : '学生') + '</span>' +
              esc(r.user_name || ('#' + r.user_id)) +
              '<span style="color:#8a8f9e;font-weight:400;font-size:12px;margin-left:8px">' + esc(r.chars || 0) + ' 字 · ' + esc(r.created_at || '') + '</span>' +
              '</div>' + lines + '</div>' +
            '<div class="ops">' +
              '<button class="btn btn-sm" style="background:#16a34a;color:#fff" data-act="ok" data-id="' + r.id + '">通过</button>' +
              '<button class="btn btn-danger btn-sm" data-act="no" data-id="' + r.id + '">驳回</button>' +
            '</div></div>';
        }).join('');

        function refreshBulk() {
          var ids = Object.keys(sel);
          var bar = $('apprBulk');
          if (!ids.length) { bar.className = 'bulkbar'; bar.innerHTML = ''; return; }
          bar.className = 'bulkbar show';
          bar.innerHTML = '<span class="n">已选 ' + ids.length + ' 条</span>' +
            '<span class="grow"></span>' +
            '<button class="btn btn-sm" style="background:#16a34a;color:#fff" data-b="ok">批量通过</button>' +
            '<button class="btn btn-danger btn-sm" data-b="no">批量驳回</button>';
          bar.querySelectorAll('[data-b]').forEach(function (b) {
            b.addEventListener('click', function () {
              review(Object.keys(sel).map(Number), b.getAttribute('data-b'), function () { refreshCounts(); PANELS.approvals(); });
            });
          });
        }
        box.querySelectorAll('.appr-chk').forEach(function (c) {
          c.addEventListener('change', function () {
            var id = c.getAttribute('data-id');
            if (c.checked) sel[id] = 1; else delete sel[id];
            refreshBulk();
          });
        });
        box.querySelectorAll('[data-act]').forEach(function (b) {
          b.addEventListener('click', function () {
            review([parseInt(b.getAttribute('data-id'), 10)], b.getAttribute('data-act'), function () { refreshCounts(); PANELS.approvals(); });
          });
        });
      });
    };
  })();

  // ---------- 控制台 ----------
  PANELS.dashboard = function () {
    var host = $('panel-dashboard');
    if (!host.dataset.ready) {
      host.innerHTML =
        '<div class="admin-header"><div><h1>控制台</h1>' +
          '<div class="sub" id="dashTime"></div></div>' +
          '<div class="actions"><button class="btn btn-ghost" onclick="MEM.go(\'diag\')">🩺 健康检查</button>' +
          '<button class="btn btn-ghost" onclick="MEM.refresh()">↻ 刷新</button></div></div>' +
        '<div class="gauge-grid" id="gaugeBox"></div>' +
        '<div class="form-row" style="gap:14px">' +
          '<div class="glass-card chart-card"><h3>最近聊天</h3><div id="dashChats"></div></div>' +
          '<div class="glass-card chart-card"><h3>系统状态</h3><div id="dashSys"></div></div>' +
        '</div>';
      host.dataset.ready = '1';
    }

    api('dashboard', {}, function (res) {
      if (!res || !res.ok) return;
      $('dashTime').textContent = res.time + ' · 你好，' + ME.name + '（' +
        ({ super: '超级管理员', mod: '管理员', readonly: '只读' }[ME.role] || ME.role) + '）';

      var c = res.counts;
      var cards = [
        { label: '同学', num: c.classmates, max: 80 },
        { label: '相册', num: c.photos, max: 200 },
        { label: '寄语', num: c.messages, max: 80 },
        { label: '聊天', num: c.chat_messages, max: 500 },
        { label: '留言', num: c.guestbook, max: 100 },
        { label: '情绪', num: c.moods, max: 100 }
      ];
      $('gaugeBox').innerHTML = cards.map(function (x, i) {
        var v = Number(x.num) || 0;
        return gaugeHtml(x.label, v, Math.max(x.max, v, 1), i);
      }).join('');
      animateGauges($('gaugeBox'));

      $('dashChats').innerHTML = (res.chats || []).length
        ? res.chats.map(function (ch) {
            return '<div style="padding:8px 11px;background:var(--muted);border-radius:8px;margin-bottom:8px">' +
              '<b>' + esc(ch.name || '匿名') + '</b> <span style="font-size:11px;color:var(--muted-foreground)">' +
              esc(ch.created_at || '') + '</span><div style="font-size:13px;margin-top:2px">' + esc(ch.message || '') + '</div></div>';
          }).join('')
        : '<div style="color:var(--muted-foreground);font-size:13px">暂无聊天</div>';

      $('dashSys').innerHTML =
        row('CPU 负载', (res.cpu || 0) + ' %') +
        row('PHP 内存', (res.mem || 0) + ' MB') +
        row('PHP 版本', res.php) +
        row('登录身份', ME.name + ' / ' + ME.role);
      safeIcons();
    });
  };
  function row(k, v) {
    return '<div class="diag-row"><span class="k">' + esc(k) + '</span><span class="v">' + esc(v) + '</span></div>';
  }

  // ---------- 趋势 ----------
  PANELS.trend = function () {
    var host = $('panel-trend');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>数据趋势</h1>' +
        '<div class="sub">各表每日新增量</div></div>' +
        '<div class="actions">' +
        '<select class="form-select" id="trendDays" style="width:130px">' +
        '<option value="14">近 14 天</option><option value="30">近 30 天</option>' +
        '<option value="60">近 60 天</option></select>' +
        '<button class="btn btn-ghost" onclick="MEM.exportTrend()">⬇ 导出</button></div></div>' +
        '<div id="trendBox"></div>';
      host.dataset.ready = '1';
      $('trendDays').addEventListener('change', loadTrend);
    }
    loadTrend();
  };

  var TREND_DATA = null;
  function loadTrend() {
    var days = parseInt(($('trendDays') || {}).value || '14', 10);
    api('trend', { days: days }, function (res) {
      if (!res || !res.ok) return;
      TREND_DATA = res;
      $('trendBox').innerHTML = res.series.map(function (g) {
        var max = Math.max.apply(null, g.series.map(function (x) { return x.n; }).concat([1]));
        var total = g.series.reduce(function (a, b) { return a + b.n; }, 0);
        return '<div class="glass-card chart-card" style="margin-bottom:14px">' +
          '<h3>' + esc(g.label) + ' · 近 ' + res.days + ' 天新增 ' + total + ' 条</h3>' +
          '<div class="spark">' + g.series.map(function (p) {
            var h = Math.round(p.n / max * 100);
            return '<div class="col"><i data-h="' + h + '%"></i>' +
              '<span class="tip">' + esc(p.day) + '：' + p.n + '</span></div>';
          }).join('') + '</div>' +
          '<div class="chart-axis"><span>' + esc(g.series[0].day) + '</span>' +
          '<span>' + esc(g.series[g.series.length - 1].day) + '</span></div>' +
          '</div>';
      }).join('') || '<div class="empty glass-card">暂无数据</div>';

      setTimeout(function () {
        $('trendBox').querySelectorAll('.spark i').forEach(function (el) { el.style.height = el.getAttribute('data-h'); });
      }, 60);
    });
  }

  // ---------- 访问统计 ----------
  PANELS.visits = function () {
    var host = $('panel-visits');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>访问统计</h1>' +
        '<div class="sub">前台访客量（按 IP 去重估算 UV）</div></div>' +
        '<div class="actions"><select class="form-select" id="visitDays" style="width:130px">' +
        '<option value="14">近 14 天</option><option value="30">近 30 天</option>' +
        '<option value="60">近 60 天</option></select></div></div>' +
        '<div class="gauge-grid" id="visitTop"></div>' +
        '<div class="glass-card chart-card" id="visitChart"></div>' +
        '<div class="glass-card chart-card" style="margin-top:14px"><h3>热门页面</h3><div id="visitPages"></div></div>';
      host.dataset.ready = '1';
      $('visitDays').addEventListener('change', loadVisits);
    }
    loadVisits();
  };

  function loadVisits() {
    var days = parseInt(($('visitDays') || {}).value || '14', 10);
    api('visits_stats', { days: days }, function (res) {
      if (!res || !res.ok) return;
      var today = res.today || { pv: 0, uv: 0 };
      var totalPv = (res.daily || []).reduce(function (a, b) { return a + Number(b.pv); }, 0);

      $('visitTop').innerHTML =
        gaugeHtml('今日 PV', today.pv, Math.max(today.pv, 10), 0) +
        gaugeHtml('今日 UV', today.uv, Math.max(today.uv, 10), 1) +
        gaugeHtml(days + ' 天 PV', totalPv, Math.max(totalPv, 10), 2);

      var daily = res.daily || [];
      if (!daily.length) {
        $('visitChart').innerHTML = '<h3>每日访问</h3><div class="empty">暂无访问数据</div>';
      } else {
        var max = Math.max.apply(null, daily.map(function (d) { return Number(d.pv); }).concat([1]));
        $('visitChart').innerHTML = '<h3>每日访问量</h3><div class="spark">' +
          daily.map(function (d) {
            var h = Math.round(Number(d.pv) / max * 100);
            return '<div class="col"><i data-h="' + h + '%"></i>' +
              '<span class="tip">' + esc(d.day) + '：PV ' + d.pv + ' / UV ' + d.uv + '</span></div>';
          }).join('') + '</div>' +
          '<div class="chart-axis"><span>' + esc(daily[0].day) + '</span>' +
          '<span>' + esc(daily[daily.length - 1].day) + '</span></div>';
      }

      var pages = res.pages || [];
      var pmax = Math.max.apply(null, pages.map(function (p) { return Number(p.n); }).concat([1]));
      $('visitPages').innerHTML = pages.length
        ? '<div class="rank">' + pages.map(function (p, i) {
            return '<div class="rank-row"><span class="idx' + (i === 0 ? ' top' : '') + '">' + (i + 1) + '</span>' +
              '<span style="min-width:90px">' + esc(p.page || '(未标记)') + '</span>' +
              '<span class="bar"><i style="width:' + Math.round(p.n / pmax * 100) + '%"></i></span>' +
              '<span class="n">' + p.n + '</span></div>';
          }).join('') + '</div>'
        : '<div class="empty">暂无数据</div>';

      setTimeout(function () {
        document.querySelectorAll('#panel-visits .spark i').forEach(function (el) {
          el.style.height = el.getAttribute('data-h');
        });
      }, 60);
      animateGauges($('visitTop'));
    });
  }

  // ---------- 聊天管理 ----------
  PANELS.chat = function () {
    var host = $('panel-chat');
    if (!host.dataset.ready) {
      host.innerHTML =
        '<div class="admin-header"><div><h1>聊天管理</h1>' +
          '<div class="sub">查找并清理不当言论</div></div>' +
          '<div class="actions">' +
          '<button class="btn btn-ghost" onclick="MEM.openMute()">🔇 禁言某人</button>' +
          '<button class="btn btn-ghost" data-a="export">⬇ 导出</button></div></div>' +
        '<div class="glass-card chart-card" style="margin-bottom:14px"><h3>活跃度</h3>' +
          '<div class="form-row" style="gap:18px">' +
          '<div><div class="form-label">每日消息量</div><div id="chatDaily"></div></div>' +
          '<div><div class="form-label">发言排行</div><div id="chatTop" class="rank"></div></div>' +
          '</div></div>' +
        '<div class="toolbar"><div class="search-box">' +
          '<input id="q-chat_messages" placeholder="搜索聊天记录..."></div>' +
          '<select class="form-select" id="size-chat_messages" style="width:96px">' +
          '<option value="20">20 条/页</option><option value="50">50 条/页</option>' +
          '<option value="100">100 条/页</option></select></div>' +
        '<div class="bulkbar" id="bulk-chat_messages"></div>' +
        '<div class="list-table" id="list-chat_messages"></div>' +
        '<div class="pager" id="pager-chat_messages"></div>';
      host.dataset.ready = '1';

      host.querySelector('[data-a="export"]').addEventListener('click', function () {
        exportTable('chat_messages');
      });
      var qi = $('q-chat_messages'), tm = null;
      qi.addEventListener('input', function () {
        clearTimeout(tm);
        tm = setTimeout(function () {
          st('chat_messages').q = qi.value.trim();
          st('chat_messages').page = 1;
          loadChatInto('chat_messages');
        }, 320);
      });
      $('size-chat_messages').addEventListener('change', function () {
        st('chat_messages').size = parseInt(this.value, 10) || 20;
        st('chat_messages').page = 1;
        loadChatInto('chat_messages');
      });
    }

    loadChatInto('chat_messages');

    api('chat_stats', { days: 14 }, function (res) {
      if (!res || !res.ok) return;
      var daily = res.daily || [];
      var max = Math.max.apply(null, daily.map(function (d) { return Number(d.n); }).concat([1]));
      $('chatDaily').innerHTML = daily.length
        ? '<div class="spark" style="height:80px">' + daily.map(function (d) {
            return '<div class="col"><i data-h="' + Math.round(d.n / max * 100) + '%"></i>' +
              '<span class="tip">' + esc(d.d) + '：' + d.n + ' 条</span></div>';
          }).join('') + '</div>'
        : '<div style="color:var(--muted-foreground);font-size:12.5px">近 14 天没有消息</div>';

      var top = res.top || [];
      var tmax = Math.max.apply(null, top.map(function (t) { return Number(t.n); }).concat([1]));
      $('chatTop').innerHTML = top.length
        ? top.map(function (t, i) {
            return '<div class="rank-row"><span class="idx' + (i === 0 ? ' top' : '') + '">' + (i + 1) + '</span>' +
              '<span style="min-width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
              esc(t.name || '匿名') + '</span>' +
              '<span class="bar"><i style="width:' + Math.round(t.n / tmax * 100) + '%"></i></span>' +
              '<span class="n">' + t.n + '</span></div>';
          }).join('')
        : '<div style="color:var(--muted-foreground);font-size:12.5px">暂无数据</div>';

      setTimeout(function () {
        document.querySelectorAll('#chatDaily .spark i').forEach(function (el) {
          el.style.height = el.getAttribute('data-h');
        });
      }, 60);
    });
  };

  // ---------- 禁言 ----------
  PANELS.mutes = function () {
    var host = $('panel-mutes');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>禁言管理</h1>' +
        '<div class="sub">被禁言的人无法在前台聊天</div></div>' +
        '<div class="actions"><button class="btn btn-primary" onclick="MEM.openMute()">＋ 新增禁言</button></div></div>' +
        '<div id="muteList"></div>';
      host.dataset.ready = '1';
    }
    loadMutes();
  };

  function loadMutes() {
    api('mutes_list', {}, function (res) {
      if (!res || !res.ok) return;
      var rows = res.rows || [], now = res.now || 0;
      $('muteList').innerHTML = rows.length
        ? '<div class="list-table">' + rows.map(function (m) {
            var until = Number(m.until_ts) || 0;
            var active = (until === 0 || until > now);
            var label = until === 0 ? '永久' : new Date(until * 1000).toLocaleString('zh-CN');
            return '<div class="list-row">' +
              '<div class="main"><div class="title">' + esc(m.name) +
              ' <span class="badge ' + (active ? 'badge-err' : 'badge-gray') + '">' +
              (active ? '禁言中' : '已过期') + '</span></div>' +
              '<div class="meta">解除时间：' + esc(label) +
              (m.reason ? ' · 原因：' + esc(m.reason) : '') + '</div></div>' +
              '<div class="ops"><button class="btn btn-ok btn-sm" data-un="' + m.id + '">解除</button></div></div>';
          }).join('') + '</div>'
        : '<div class="empty glass-card"><div class="big">🔇</div>还没有禁言记录</div>';

      $('muteList').querySelectorAll('[data-un]').forEach(function (b) {
        b.addEventListener('click', function () {
          api('mute_delete', { id: b.getAttribute('data-un') }, function (r) {
            toast(r && r.ok ? '已解除禁言' : '操作失败', !(r && r.ok));
            loadMutes();
          });
        });
      });
    });
  }

  PANELS.openMute = function () {
    modal('禁言某人',
      '<div class="form-group"><label class="form-label">昵称（要和聊天里用的一致）</label>' +
        '<input class="form-input" id="muteName"></div>' +
      '<div class="form-group"><label class="form-label">时长</label>' +
        '<select class="form-select" id="muteHours">' +
        '<option value="1">1 小时</option><option value="24" selected>1 天</option>' +
        '<option value="168">7 天</option><option value="720">30 天</option>' +
        '<option value="0">永久</option></select></div>' +
      '<div class="form-group"><label class="form-label">原因（可选）</label>' +
        '<input class="form-input" id="muteReason"></div>',
      '<button class="btn btn-ghost" onclick="MEM.closeModal()">取消</button>' +
      '<button class="btn btn-primary" id="muteGo">确定禁言</button>');
    $('muteGo').addEventListener('click', function () {
      var name = $('muteName').value.trim();
      if (!name) return toast('请填写昵称', true);
      api('mute_save', {
        name: name, hours: $('muteHours').value, reason: $('muteReason').value
      }, function (res) {
        if (res && res.ok) { closeModal(); toast('已禁言'); go('mutes'); }
        else toast((res && res.error) || '失败', true);
      });
    });
  };

  // ---------- 敏感词 ----------
  PANELS.badwords = function () {
    var host = $('panel-badwords');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>敏感词</h1>' +
        '<div class="sub">命中的留言会转待审，聊天/心情会自动打码</div></div></div>' +
        '<div class="glass-card" style="padding:16px;margin-bottom:14px">' +
          '<label class="form-label">批量添加（换行或逗号分隔）</label>' +
          '<textarea class="form-input" id="bwInput" placeholder="广告&#10;加微信&#10;代刷"></textarea>' +
          '<button class="btn btn-primary btn-sm" style="margin-top:10px" id="bwAdd">添加</button>' +
        '</div><div id="bwList"></div>';
      host.dataset.ready = '1';
      $('bwAdd').addEventListener('click', function () {
        var w = $('bwInput').value.trim();
        if (!w) return toast('请输入内容', true);
        api('badwords_save', { words: w }, function (res) {
          if (res && res.ok) { $('bwInput').value = ''; toast('已添加 ' + (res.added || 0) + ' 个'); loadBadwords(); }
          else toast('添加失败', true);
        });
      });
    }
    loadBadwords();
  };

  function loadBadwords() {
    api('badwords_list', {}, function (res) {
      if (!res || !res.ok) return;
      var rows = res.rows || [];
      $('bwList').innerHTML = rows.length
        ? '<div class="list-table">' + rows.map(function (w) {
            return '<div class="list-row"><div class="main"><div class="title">' + esc(w.word) + '</div></div>' +
              '<div class="ops"><button class="btn btn-danger btn-sm" data-del="' + w.id + '">删除</button></div></div>';
          }).join('') + '</div>'
        : '<div class="empty glass-card"><div class="big">🚫</div>还没有敏感词</div>';
      $('bwList').querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          api('badwords_delete', { id: b.getAttribute('data-del') }, function (r) {
            toast(r && r.ok ? '已删除' : '失败', !(r && r.ok));
            loadBadwords();
          });
        });
      });
    });
  }

  // ---------- 背景音乐 ----------
  PANELS.bgm = function () {
    var host = $('panel-bgm');
    if (!host.dataset.ready) {
      host.innerHTML =
        '<div class="admin-header"><div><h1>背景音乐</h1>' +
        '<div class="sub">按时段自动切换 —— 比如白天播晴天的歌，日落播伤感的，晚上播安静的</div></div></div>' +

        // 上传区
        '<div class="glass-card" style="padding:20px;margin-bottom:16px">' +
          '<h3 style="margin-bottom:14px">🎵 上传新音乐</h3>' +
          '<form id="bgmUploadForm" enctype="multipart/form-data" style="display:grid;gap:12px;grid-template-columns:1fr 1fr;grid-template-rows:auto auto;">' +
            '<div style="grid-column:1/-1">' +
              '<label class="form-label">音乐文件（mp3/ogg/wav/m4a，最大 20MB）</label>' +
              '<input type="file" name="file" accept="audio/*" id="bgmFile" class="form-input">' +
            '</div>' +
            '<div>' +
              '<label class="form-label">显示名称</label>' +
              '<input type="text" name="title" id="bgmTitle" class="form-input" placeholder="比如：晴天のサイダー">' +
            '</div>' +
            '<div>' +
              '<label class="form-label">时段标签</label>' +
              '<select name="time_label" id="bgmLabel" class="form-select">' +
                '<option value="白天☀">白天 ☀ (6:00-18:00)</option>' +
                '<option value="日落🌅">日落 🌅 (17:00-20:00)</option>' +
                '<option value="晚上🌙">晚上 🌙 (18:00-6:00)</option>' +
                '<option value="自定义">自定义时段</option>' +
              '</select>' +
            '</div>' +
            '<div>' +
              '<label class="form-label">开始小时（0-23）</label>' +
              '<input type="number" name="start_hour" id="bgmStart" class="form-input" min="0" max="23" value="6">' +
            '</div>' +
            '<div>' +
              '<label class="form-label">结束小时（0-23）</label>' +
              '<input type="number" name="end_hour" id="bgmEnd" class="form-input" min="0" max="23" value="18">' +
            '</div>' +
            '<div>' +
              '<label class="form-label">排序（小的先匹配）</label>' +
              '<input type="number" name="sort_order" id="bgmSort" class="form-input" value="0">' +
            '</div>' +
            '<div>' +
              '<label class="form-label">作为默认</label>' +
              '<label style="display:flex;align-items:center;gap:8px;margin-top:6px">' +
                '<input type="checkbox" name="is_default" id="bgmDef" value="1"> 无时段匹配时用这个' +
              '</label>' +
            '</div>' +
            '<div style="grid-column:1/-1">' +
              '<button type="submit" class="btn btn-primary">📤 上传并添加</button>' +
            '</div>' +
          '</form>' +
        '</div>' +

        // 列表区
        '<div class="glass-card" style="padding:0;overflow:hidden">' +
          '<div style="padding:14px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px">' +
            '<h3 style="margin:0">🎶 已有音乐</h3>' +
            '<span id="bgmCount" style="color:var(--muted-foreground);font-size:13px"></span>' +
          '</div>' +
          '<div id="bgmList"></div>' +
        '</div>';

      host.dataset.ready = '1';

      // 上传表单处理
      $('bgmUploadForm').addEventListener('submit', function (e) {
        e.preventDefault();
        var file = $('bgmFile').files[0];
        if (!file) return toast('请选一个文件', true);
        if (file.size > 20 * 1024 * 1024) return toast('超过 20MB 了', true);
        var formData = new FormData();
        formData.append('file', file);
        formData.append('title', $('bgmTitle').value.trim() || file.name.replace(/\.[^.]+$/, ''));
        // 根据 label 自动填时段
        var label = $('bgmLabel').value;
        var start, end;
        if (label === '白天☀') { start = 6; end = 18; }
        else if (label === '日落🌅') { start = 17; end = 20; }
        else if (label === '晚上🌙') { start = 18; end = 6; } // 跨零点
        else { start = parseInt($('bgmStart').value, 10); end = parseInt($('bgmEnd').value, 10); }
        formData.append('start_hour', start);
        formData.append('end_hour', end);
        formData.append('time_label', label);
        formData.append('is_default', $('bgmDef').checked ? 1 : 0);
        formData.append('sort_order', parseInt($('bgmSort').value, 10) || 0);

        fetch('api.php?action=bgm_upload', { method: 'POST', body: formData, credentials: 'same-origin' })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.ok) {
              toast('✅ 上传成功');
              $('bgmUploadForm').reset();
              PANELS.bgm();
            } else {
              toast('❌ ' + (res.error || '上传失败'), true);
            }
          })
          .catch(function () { toast('❌ 网络错误', true); });
      });

      // label 切换自动填时段
      $('bgmLabel').addEventListener('change', function () {
        var v = this.value;
        if (v === '白天☀') { $('bgmStart').value = 6; $('bgmEnd').value = 18; }
        else if (v === '日落🌅') { $('bgmStart').value = 17; $('bgmEnd').value = 20; }
        else if (v === '晚上🌙') { $('bgmStart').value = 18; $('bgmEnd').value = 6; }
      });
    }

    // 加载列表
    loadBgmList();
  };

  function loadBgmList() {
    api('bgm_list', {}, function (rows) {
      var box = $('bgmList');
      if (!rows || !rows.length) {
        box.innerHTML = '<div style="padding:40px;text-align:center;color:var(--muted-foreground)">' +
          '<div style="font-size:40px;margin-bottom:10px">🎵</div>' +
          '还没有音乐，上传第一首吧</div>';
        $('bgmCount').textContent = '(0)';
        return;
      }
      $('bgmCount').textContent = '(' + rows.length + ' 首)';

      var now = new Date().getHours();
      // 检查时段匹配
      var pickOne = null;
      rows.forEach(function (r) {
        var start = r.start_hour, end = r.end_hour;
        var matched = false;
        if (start <= end) matched = now >= start && now < end;
        else matched = now >= start || now < end; // 跨零点
        if (matched && !pickOne) pickOne = r;
      });

      box.innerHTML = rows.map(function (r) {
        var start = r.start_hour, end = r.end_hour;
        var matched = false;
        if (start <= end) matched = now >= start && now < end;
        else matched = now >= start || now < end;
        var badge = matched ? '<span style="background:#22c55e20;color:#22c55e;padding:2px 8px;border-radius:999px;font-size:11px">🟢 当前播放</span>' : '';
        var defBadge = r.is_default ? '<span style="background:#6366f120;color:#a5b4fc;padding:2px 8px;border-radius:999px;font-size:11px">默认</span>' : '';

        return '<div style="padding:14px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:14px">' +
          '<div style="font-size:28px">' + (r.is_default ? '🎼' : '🎵') + '</div>' +
          '<div style="flex:1;min-width:0">' +
            '<div style="font-weight:600;margin-bottom:4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              esc(r.title) + ' ' + badge + ' ' + defBadge +
            '</div>' +
            '<div style="font-size:12px;color:var(--muted-foreground);display:flex;gap:12px;flex-wrap:wrap">' +
              '<span>🕐 ' + esc(r.time_label || '') + ' (' + start + ':00 - ' + end + ':00)</span>' +
              '<span>🔢 排序 ' + r.sort_order + '</span>' +
            '</div>' +
          '</div>' +
          '<audio src="music/' + esc(r.filename) + '" controls preload="none" style="height:32px"></audio>' +
          '<div style="display:flex;gap:6px">' +
            '<button class="btn btn-sm" style="padding:6px 10px" data-edit="' + r.id + '">编辑</button>' +
            '<button class="btn btn-danger btn-sm" data-del="' + r.id + '">🗑</button>' +
          '</div>' +
        '</div>';
      }).join('');

      box.querySelectorAll('[data-del]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-del');
          confirmBox('确定删除这首音乐？', function () {
            api('bgm_delete', { id: id }, function (r) {
              toast(r && r.ok ? '已删除' : '失败', !(r && r.ok));
              PANELS.bgm();
            });
          });
        });
      });

      box.querySelectorAll('[data-edit]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = parseInt(btn.getAttribute('data-edit'), 10);
          var r = rows.find(function (x) { return x.id === id; });
          if (!r) return;
          editBgmRow(r);
        });
      });
    });
  }

  function editBgmRow(r) {
    var html =
      '<div class="modal-mask open" style="display:flex">' +
        '<div class="modal-card glass-card" style="width:480px;padding:28px">' +
          '<h3 style="margin-bottom:14px">编辑：' + esc(r.title) + '</h3>' +
          '<form id="bgmEditForm" style="display:grid;gap:12px">' +
            '<div><label class="form-label">名称</label><input type="text" name="title" class="form-input" value="' + esc(r.title) + '"></div>' +
            '<div><label class="form-label">时段标签</label>' +
              '<select name="time_label" class="form-select">' +
                '<option value="白天☀"' + (r.time_label === '白天☀' ? ' selected' : '') + '>白天 ☀</option>' +
                '<option value="日落🌅"' + (r.time_label === '日落🌅' ? ' selected' : '') + '>日落 🌅</option>' +
                '<option value="晚上🌙"' + (r.time_label === '晚上🌙' ? ' selected' : '') + '>晚上 🌙</option>' +
                '<option value="自定义"' + (r.time_label === '自定义' ? ' selected' : '') + '>自定义</option>' +
              '</select></div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
              '<div><label class="form-label">开始</label><input type="number" name="start_hour" class="form-input" min="0" max="23" value="' + r.start_hour + '"></div>' +
              '<div><label class="form-label">结束</label><input type="number" name="end_hour" class="form-input" min="0" max="23" value="' + r.end_hour + '"></div>' +
            '</div>' +
            '<div><label class="form-label">排序</label><input type="number" name="sort_order" class="form-input" value="' + r.sort_order + '"></div>' +
            '<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" name="is_default" value="1"' + (r.is_default ? ' checked' : '') + '> 设为默认</label>' +
            '<div style="display:flex;gap:10px;margin-top:10px">' +
              '<button type="submit" class="btn btn-primary">保存</button>' +
              '<button type="button" class="btn" id="bgmEditCancel">取消</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';
    var div = document.createElement('div');
    div.innerHTML = html;
    document.body.appendChild(div);
    div.querySelector('#bgmEditCancel').addEventListener('click', function () { div.remove(); });
    div.querySelector('.modal-mask').addEventListener('click', function (e) { if (e.target === this) div.remove(); });
    div.querySelector('#bgmEditForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = new FormData(this);
      fd.append('id', r.id);
      api('bgm_update', Object.fromEntries(fd), function (res) {
        if (res && res.ok) { toast('已保存'); div.remove(); PANELS.bgm(); }
        else toast('保存失败', true);
      });
    });
  }

  // ---------- 回收站 ----------
  PANELS.recycle = function () {
    var host = $('panel-recycle');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>回收站</h1>' +
        '<div class="sub">删除的内容会先放这里，可以还原</div></div>' +
        '<div class="actions">' +
        '<button class="btn btn-danger" id="rcPurgeAll">🗑 清空回收站</button></div></div>' +
        '<div class="bulkbar" id="rcBulk"></div><div id="rcList"></div>';
      host.dataset.ready = '1';
      $('rcPurgeAll').addEventListener('click', function () {
        confirmBox('确定清空回收站？<br><b style="color:#f87171">清空后无法恢复！</b>', function () {
          api('recycle_purge', {}, function (res) {
            toast(res && res.ok ? '已清空' : '失败', !(res && res.ok));
            PANELS.recycle(); refreshCounts();
          });
        }, true);
      });
    }
    loadRecycle();
  };

  function loadRecycle() {
    api('recycle_list', { page: 1, size: 50 }, function (res) {
      if (!res || !res.ok) return;
      var rows = res.rows || [];
      $('rcList').innerHTML = rows.length
        ? '<div class="list-table">' + rows.map(function (r) {
            var T = TABLES[r.src_table];
            return '<div class="list-row" data-rid="' + r.id + '">' +
              '<input type="checkbox" class="chk rcchk" data-rid="' + r.id + '">' +
              '<div class="main"><div class="title">' + esc(r.summary || ('#' + r.src_id)) +
              ' <span class="badge badge-gray">' + esc((T ? T.label : r.src_table)) + '</span></div>' +
              '<div class="meta">删除于 ' + esc(r.deleted_at || '') +
              (r.deleted_by ? ' · 操作人 ' + esc(r.deleted_by) : '') + '</div></div>' +
              '<div class="ops">' +
              '<button class="btn btn-ok btn-sm" data-res="' + r.id + '">还原</button>' +
              '<button class="btn btn-danger btn-sm" data-purge="' + r.id + '">彻底删除</button>' +
              '</div></div>';
          }).join('') + '</div>'
        : '<div class="empty glass-card"><div class="big">♻️</div>回收站是空的</div>';

      var sel = {};
      function renderRcBulk() {
        var ids = Object.keys(sel);
        var bar = $('rcBulk');
        if (!ids.length) { bar.className = 'bulkbar'; bar.innerHTML = ''; return; }
        bar.className = 'bulkbar show';
        bar.innerHTML = '<span class="n">已选 ' + ids.length + ' 项</span>' +
          '<span class="grow"></span>' +
          '<button class="btn btn-ok btn-sm" id="rcRestoreSel">批量还原</button>' +
          '<button class="btn btn-danger btn-sm" id="rcPurgeSel">彻底删除</button>';
        $('rcRestoreSel').addEventListener('click', function () { restore(ids.map(Number)); });
        $('rcPurgeSel').addEventListener('click', function () {
          confirmBox('彻底删除选中的 ' + ids.length + ' 项？<br><b style="color:#f87171">无法恢复！</b>', function () {
            api('recycle_purge', { ids: ids.map(Number) }, function (r) {
              toast(r && r.ok ? '已删除' : '失败', !(r && r.ok));
              PANELS.recycle(); refreshCounts();
            });
          }, true);
        });
      }

      $('rcList').querySelectorAll('.rcchk').forEach(function (c) {
        c.addEventListener('change', function () {
          var id = c.getAttribute('data-rid');
          if (c.checked) sel[id] = 1; else delete sel[id];
          renderRcBulk();
        });
      });
      $('rcList').querySelectorAll('[data-res]').forEach(function (b) {
        b.addEventListener('click', function () { restore([Number(b.getAttribute('data-res'))]); });
      });
      $('rcList').querySelectorAll('[data-purge]').forEach(function (b) {
        b.addEventListener('click', function () {
          confirmBox('彻底删除这条？<b style="color:#f87171">无法恢复！</b>', function () {
            api('recycle_purge', { ids: [Number(b.getAttribute('data-purge'))] }, function (r) {
              toast(r && r.ok ? '已删除' : '失败', !(r && r.ok));
              PANELS.recycle(); refreshCounts();
            });
          }, true);
        });
      });
    });
  }

  function restore(ids) {
    api('recycle_restore', { ids: ids }, function (res) {
      if (res && res.ok) {
        toast('已还原 ' + res.restored + ' 项' + (res.failed && res.failed.length ? '，' + res.failed.length + ' 项失败' : ''));
        PANELS.recycle(); refreshCounts();
      } else toast((res && res.error) || '还原失败', true);
    });
  }

  // ---------- 管理员 ----------
  PANELS.accounts = function () {
    var host = $('panel-accounts');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>管理员</h1>' +
        '<div class="sub">超级管理员＝全部权限；管理员＝改内容；只读＝只能看</div></div>' +
        '<div class="actions"><button class="btn btn-primary" onclick="MEM.openAccount(null)">＋ 新增账号</button></div></div>' +
        '<div id="accList"></div>';
      host.dataset.ready = '1';
    }
    loadAccounts();
  };

  function loadAccounts() {
    api('accounts_list', {}, function (res) {
      if (!res || !res.ok) {
        $('accList').innerHTML = '<div class="empty glass-card">' +
          esc((res && res.error) || '无权限查看') + '</div>';
        return;
      }
      var roleName = { super: '超级管理员', mod: '管理员', readonly: '只读' };
      var badge = { super: 'badge-err', mod: 'badge-info', readonly: 'badge-gray' };
      $('accList').innerHTML = '<div class="list-table">' + res.rows.map(function (a) {
        return '<div class="list-row">' +
          '<div class="main"><div class="title">' + esc(a.name || a.username) +
          ' <span class="badge ' + (badge[a.role] || 'badge-gray') + '">' + esc(roleName[a.role] || a.role) + '</span>' +
          (a.is_default === '1' || a.is_default === 1 ? ' <span class="badge badge-warn">默认</span>' : '') +
          '</div><div class="meta">账号 ' + esc(a.username) +
          ' · 上次登录 ' + esc(a.last_login || '从未') + '</div></div>' +
          '<div class="ops">' +
          '<button class="btn btn-ghost btn-sm" data-e="' + a.id + '">编辑</button>' +
          ((a.is_default === '1' || a.is_default === 1) ? '' :
            '<button class="btn btn-danger btn-sm" data-d="' + a.id + '">删除</button>') +
          '</div></div>';
      }).join('') + '</div>';

      $('accList').querySelectorAll('[data-e]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = parseInt(b.getAttribute('data-e'), 10);
          var row = res.rows.filter(function (x) { return x.id === id; })[0];
          PANELS.openAccount(row);
        });
      });
      $('accList').querySelectorAll('[data-d]').forEach(function (b) {
        b.addEventListener('click', function () {
          confirmBox('确定删除这个管理员账号？', function () {
            api('accounts_delete', { id: b.getAttribute('data-d') }, function (r) {
              toast(r && r.ok ? '已删除' : ((r && r.error) || '失败'), !(r && r.ok));
              loadAccounts();
            });
          }, true);
        });
      });
    });
  }

  PANELS.openAccount = function (a) {
    var isNew = !a;
    a = a || {};
    modal((isNew ? '新增' : '编辑') + '管理员',
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label">登录账号</label>' +
        '<input class="form-input" id="acUser" value="' + esc(a.username || '') + '"></div>' +
      '<div class="form-group"><label class="form-label">显示名称</label>' +
        '<input class="form-input" id="acName" value="' + esc(a.name || '') + '"></div></div>' +
      '<div class="form-row">' +
      '<div class="form-group"><label class="form-label">角色</label>' +
        '<select class="form-select" id="acRole"' + (a.is_default === 1 || a.is_default === '1' ? ' disabled' : '') + '>' +
        '<option value="super"' + (a.role === 'super' ? ' selected' : '') + '>超级管理员</option>' +
        '<option value="mod"' + (a.role === 'mod' ? ' selected' : '') + '>管理员</option>' +
        '<option value="readonly"' + (a.role === 'readonly' ? ' selected' : '') + '>只读</option>' +
        '</select></div>' +
      '<div class="form-group"><label class="form-label">密码' + (isNew ? '（至少 4 位）' : '（留空＝不改）') + '</label>' +
        '<input class="form-input" id="acPwd" type="password" autocomplete="new-password"></div></div>',
      '<button class="btn btn-ghost" onclick="MEM.closeModal()">取消</button>' +
      '<button class="btn btn-primary" id="acGo">保存</button>');
    $('acGo').addEventListener('click', function () {
      var d = {
        username: $('acUser').value.trim(),
        name: $('acName').value.trim(),
        role: $('acRole').value,
        password: $('acPwd').value
      };
      if (!d.username) return toast('账号不能为空', true);
      if (a.id) d.id = a.id;
      api('accounts_save', d, function (res) {
        if (res && res.ok) { closeModal(); toast('已保存'); loadAccounts(); }
        else toast((res && res.error) || '保存失败', true);
      });
    });
  };

  // ---------- 日志 ----------
  PANELS.logs = function () {
    var host = $('panel-logs');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>操作日志</h1>' +
        '<div class="sub">谁在什么时候改了什么</div></div>' +
        '<div class="actions">' +
        '<button class="btn btn-ghost" id="logClear7">清理 7 天前</button>' +
        '<button class="btn btn-danger" id="logClearAll">全部清空</button></div></div>' +
        '<div class="toolbar"><div class="search-box"><input id="logQ" placeholder="搜索操作/对象/人..."></div></div>' +
        '<div id="logList"></div><div class="pager" id="logPager"></div>';
      host.dataset.ready = '1';

      var tm = null;
      $('logQ').addEventListener('input', function () {
        clearTimeout(tm);
        tm = setTimeout(function () { LOGPAGE = 1; loadLogs($('logQ').value.trim()); }, 320);
      });
      $('logClear7').addEventListener('click', function () {
        confirmBox('清理 7 天前的日志？', function () {
          api('logs_clear', { days: 7 }, function (r) {
            toast(r && r.ok ? '已清理' : '失败', !(r && r.ok)); LOGPAGE = 1; loadLogs('');
          });
        }, true);
      });
      $('logClearAll').addEventListener('click', function () {
        confirmBox('清空全部操作日志？<b style="color:#f87171">无法恢复！</b>', function () {
          api('logs_clear', {}, function (r) {
            toast(r && r.ok ? '已清空' : '失败', !(r && r.ok)); LOGPAGE = 1; loadLogs('');
          });
        }, true);
      });
    }
    loadLogs('');
  };

  var LOGPAGE = 1;
  function loadLogs(q) {
    api('logs_list', { page: LOGPAGE, size: 30, q: q || '' }, function (res) {
      if (!res || !res.ok) return;
      var rows = res.rows || [];
      $('logList').innerHTML = rows.length
        ? '<div class="list-table">' + rows.map(function (l) {
            return '<div class="list-row"><div class="main">' +
              '<div class="title">' + esc(l.action) +
              (l.target ? ' <span class="badge badge-gray">' + esc(l.target) + '</span>' : '') + '</div>' +
              '<div class="meta">' + esc(l.created_at) + ' · ' + esc(l.admin_name) +
              (l.detail ? ' · ' + esc(l.detail) : '') + ' · IP ' + esc(l.ip) + '</div>' +
              '</div></div>';
          }).join('') + '</div>'
        : '<div class="empty glass-card"><div class="big">📜</div>暂无日志</div>';

      var pages = res.pages || 1;
      $('logPager').innerHTML = pages <= 1 ? '' :
        '<button class="pg"' + (LOGPAGE <= 1 ? ' disabled' : '') + ' id="lpPrev">‹</button>' +
        '<span class="info">第 ' + LOGPAGE + ' / ' + pages + ' 页</span>' +
        '<button class="pg"' + (LOGPAGE >= pages ? ' disabled' : '') + ' id="lpNext">›</button>';
      var pv = $('lpPrev'), nx = $('lpNext');
      if (pv) pv.addEventListener('click', function () { LOGPAGE--; loadLogs($('logQ').value.trim()); });
      if (nx) nx.addEventListener('click', function () { LOGPAGE++; loadLogs($('logQ').value.trim()); });
    });
  }

  // ---------- 通知 ----------
  PANELS.notices = function () {
    var host = $('panel-notices');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>站内通知</h1>' +
        '<div class="sub">新留言、新胶囊、敏感词命中提醒</div></div>' +
        '<div class="actions"><button class="btn btn-ghost" id="noticeAll">全部标记已读</button></div></div>' +
        '<div id="noticeList"></div>';
      host.dataset.ready = '1';
      $('noticeAll').addEventListener('click', function () {
        api('notice_read', {}, function (r) {
          toast(r && r.ok ? '已全部标为已读' : '失败', !(r && r.ok));
          PANELS.notices(); refreshCounts();
        });
      });
    }
    api('notice_list', {}, function (res) {
      if (!res || !res.ok) return;
      var rows = res.rows || [];
      $('noticeList').innerHTML = rows.length
        ? '<div class="glass-card" style="padding:14px">' + rows.map(function (n) {
            return '<div class="notice-item' + (n.is_read === '0' || n.is_read === 0 ? ' unread' : '') + '">' +
              esc(n.title) + '<div class="t">' + esc(n.created_at) + ' · ' + esc(n.kind) + '</div></div>';
          }).join('') + '</div>'
        : '<div class="empty glass-card"><div class="big">🔔</div>还没有通知</div>';
      if (rows.length) api('notice_read', { ids: rows.map(function (n) { return n.id; }) }, function () { refreshCounts(); });
    });
  };

  // ---------- 备份 ----------
  PANELS.backup = function () {
    var host = $('panel-backup');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>备份与恢复</h1>' +
        '<div class="sub">换服务器时导出 → 新站点导入即可完整搬迁</div></div></div>' +
        '<div class="form-row" style="gap:14px">' +
        '<div class="glass-card chart-card"><h3>📤 导出全库</h3>' +
          '<div class="modal-tip">导出全部 12 张表（含设置、同学、留言、聊天记录、心情等）。</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button class="btn btn-primary" id="bkXlsx">导出 Excel（多 Sheet）</button>' +
          '<button class="btn btn-ghost" id="bkJson">导出 JSON</button></div></div>' +
        '<div class="glass-card chart-card"><h3>📥 导入备份</h3>' +
          '<div class="modal-tip">上传之前导出的 <b>.json</b> 或 <b>.xlsx</b>。<br>' +
          '<span style="color:#fbbf24">⚠️ 已存在的记录会自动跳过或重新分配 ID</span></div>' +
          '<input type="file" class="form-input" id="bkFile" accept=".json,.xlsx" style="margin-bottom:10px">' +
          '<button class="btn btn-primary" id="bkImport" disabled>开始导入</button></div>' +
        '</div>';
      host.dataset.ready = '1';

      $('bkXlsx').addEventListener('click', function () { doBackup('xlsx'); });
      $('bkJson').addEventListener('click', function () { doBackup('json'); });

      var f = $('bkFile');
      f.addEventListener('change', function () { $('bkImport').disabled = !f.files[0]; });
      $('bkImport').addEventListener('click', function () {
        var file = f.files[0];
        if (!file) return;
        doImportBackup(file);
      });
    }
  };

  function doBackup(kind) {
    toast('正在收集数据...');
    api('backup_export', {}, function (res) {
      if (!res || !res.ok) return toast('导出失败', true);
      var data = res.data || {};
      if (kind === 'json') {
        var payload = { export_time: res.export_time, version: res.version, data: data };
        var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'memory_backup_' + stamp() + '.json';
        a.click(); URL.revokeObjectURL(a.href);
        return toast('JSON 导出成功');
      }
      if (!hasXLSX()) {
        toast('SheetJS 未加载，将改用 JSON', true);
        return doBackup('json');
      }
      var wb = window.XLSX.utils.book_new();
      Object.keys(data).forEach(function (t) {
        var rows = data[t] || [];
        var aoa;
        if (!rows.length) aoa = [['(空)']];
        else {
          var keys = Object.keys(rows[0]);
          aoa = [keys].concat(rows.map(function (r) {
            return keys.map(function (k) { return r[k] === null || r[k] === undefined ? '' : r[k]; });
          }));
        }
        window.XLSX.utils.book_append_sheet(wb,
          window.XLSX.utils.aoa_to_sheet(aoa), String(t).substring(0, 30));
      });
      window.XLSX.writeFile(wb, 'memory_backup_' + stamp() + '.xlsx');
      toast('Excel 导出成功（每个表一个工作表）');
    });
  }

  function doImportBackup(file) {
    var isExcel = /\.xlsx$/i.test(file.name);
    if (isExcel && !hasXLSX()) return toast('SheetJS 未加载，无法解析 xlsx', true);

    var rd = new FileReader();
    rd.onload = function (ev) {
      var payload;
      try {
        if (isExcel) {
          var wb = window.XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
          var data = {};
          wb.SheetNames.forEach(function (n) {
            data[n] = window.XLSX.utils.sheet_to_json(wb.Sheets[n], { defval: '' });
          });
          payload = JSON.stringify({ data: data });
        } else {
          payload = String(ev.target.result);
        }
      } catch (e) { return toast('文件解析失败：' + e.message, true); }

      var fd = new FormData();
      fd.append('payload', payload);
      toast('正在导入...');
      fetch('api.php?action=backup_import', { method: 'POST', body: fd, credentials: 'same-origin' })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.ok) {
            var msg = '导入完成：成功 ' + res.imported + ' 条';
            if (res.failed && res.failed.length) msg += '，' + res.failed.length + ' 条失败';
            toast(msg);
          } else toast((res && res.error) || '导入失败', true);
        })
        .catch(function () { toast('导入请求失败', true); });
    };
    if (isExcel) rd.readAsArrayBuffer(file); else rd.readAsText(file, 'UTF-8');
  }

  // ---------- 诊断 ----------
  PANELS.diag = function () {
    var host = $('panel-diag');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>系统诊断</h1>' +
        '<div class="sub">环境、扩展、目录权限、表结构自检</div></div>' +
        '<div class="actions"><button class="btn btn-ghost" onclick="MEM.go(\'diag\')">↻ 重新检测</button>' +
        '<a class="btn btn-ghost" href="api.php?action=ping" target="_blank">原始 ping</a></div></div>' +
        '<div class="glass-card chart-card"><div id="diagBox"></div></div>';
      host.dataset.ready = '1';
    }
    api('diag', {}, function (res) {
      if (!res || !res.ok) return;
      var icon = { ok: '<span class="badge badge-ok">正常</span>',
                   warn: '<span class="badge badge-warn">注意</span>',
                   bad: '<span class="badge badge-err">异常</span>' };
      $('diagBox').innerHTML = (res.checks || []).map(function (c) {
        return '<div class="diag-row"><span class="k">' + esc(c[0]) + '</span>' +
          '<span class="v">' + esc(c[1]) + '</span>' + (icon[c[2]] || '') + '</div>';
      }).join('') + '<div class="form-hint" style="margin-top:10px">检测时间 ' + esc(res.time) + '</div>';
    });
  };

  // ---------- 导出纪念册 ----------
  PANELS.pdf = function () {
    var host = $('panel-pdf');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>导出纪念册</h1>' +
        '<div class="sub">排版后可直接打印或另存为 PDF</div></div>' +
        '<div class="actions"><button class="btn btn-primary" id="pdfGo">🖨 生成并打印</button></div></div>' +
        '<div class="modal-tip">会按下面勾选的内容生成一份可打印页面，' +
        '在打印对话框里选「另存为 PDF」即可得到文件。</div>' +
        '<div class="glass-card" style="padding:16px" id="pdfOpts"></div>' +
        '<div id="pdfPreview"></div>';
      host.dataset.ready = '1';

      $('pdfOpts').innerHTML = ['classmates', 'memories', 'messages', 'photos', 'guestbook', 'capsules']
        .map(function (t) {
          return '<label style="display:flex;align-items:center;gap:9px;padding:7px 0;font-size:13px">' +
            '<input type="checkbox" class="pdfc" value="' + t + '" checked>' +
            esc(TABLES[t].label) + '</label>';
        }).join('');

      $('pdfGo').addEventListener('click', function () {
        var picked = Array.prototype.slice.call(document.querySelectorAll('.pdfc:checked'))
          .map(function (c) { return c.value; });
        if (!picked.length) return toast('至少选一项', true);
        buildPrint(picked);
      });
    }
  };

  function buildPrint(tables) {
    toast('正在生成...');
    var got = {}, pending = tables.length;
    tables.forEach(function (t) {
      api('list', { table: t, page: 1, size: 200, sort: 'id', dir: 'asc' }, function (res) {
        got[t] = (res && res.rows) || [];
        if (--pending === 0) renderPrint(got, tables);
      });
    });
  }

  function renderPrint(got, tables) {
    var h = '<div class="print-only"><h1 style="font-size:22px;margin:0 0 6px">同学纪念册</h1>' +
      '<div style="font-size:12px;color:#666;margin-bottom:18px">生成于 ' +
      new Date().toLocaleString('zh-CN') + '</div>';
    tables.forEach(function (t) {
      var rows = got[t] || [];
      if (!rows.length) return;
      h += '<h2 style="font-size:17px;margin:18px 0 8px;border-bottom:2px solid #333;padding-bottom:4px">' +
        esc(TABLES[t].label) + '（' + rows.length + '）</h2>';
      h += rows.map(function (r) {
        return '<div style="padding:7px 0;border-bottom:1px solid #ddd;font-size:13px">' +
          '<b>' + esc(TABLES[t].title(r)) + '</b> ' + esc(TABLES[t].meta(r)) + '</div>';
      }).join('');
    });
    h += '</div>';

    var box = $('pdfPreview');
    box.innerHTML = h;
    toast('已生成，正在打开打印对话框');
    setTimeout(function () { window.print(); }, 400);
  }

  // ---------- 设置 ----------
  PANELS.settings = function () {
    var host = $('panel-settings');
    if (!host.dataset.ready) {
      host.innerHTML = '<div class="admin-header"><div><h1>设置</h1>' +
        '<div class="sub">站点文案、密码</div></div></div>' +
        '<div class="glass-card" style="padding:18px">' +
        '<div class="form-row"><div class="form-group"><label class="form-label">年份文字</label>' +
          '<input class="form-input" id="stYear"></div>' +
        '<div class="form-group"><label class="form-label">大标题</label>' +
          '<input class="form-input" id="stTitle"></div></div>' +
        '<div class="form-group"><label class="form-label">序章引言</label>' +
          '<textarea class="form-input" id="stQuote"></textarea></div>' +
        '<div class="form-row"><div class="form-group"><label class="form-label">毕业时间</label>' +
          '<input class="form-input" id="stGrad" type="datetime-local"></div>' +
        '<div class="form-group"><label class="form-label">访客密码</label>' +
          '<input class="form-input" id="stGate"></div></div>' +
        '<div class="form-row"><div class="form-group"><label class="form-label">管理员密码</label>' +
          '<input class="form-input" id="stAdmin" type="text"></div>' +
        '<div class="form-group"><label class="form-label">外观主题</label>' +
          '<button class="btn btn-ghost" style="width:100%" onclick="MEM.toggleTheme()">在亮色 / 暗色之间切换</button></div></div>' +
        '<button class="btn btn-primary" id="stSave">保存设置</button>' +
        '<button class="btn btn-ghost" id="stClear" style="margin-left:8px">清除本地缓存</button>' +
        '</div>';
      host.dataset.ready = '1';
      $('stSave').addEventListener('click', function () {
        api('settings_save', {
          site_title: $('stTitle').value, site_year: $('stYear').value,
          site_quote: $('stQuote').value, graduation_date: $('stGrad').value.replace('T', ' ') + (($('stGrad').value || '').length === 16 ? ':00' : ''),
          gate_pwd: $('stGate').value, admin_pwd: $('stAdmin').value
        }, function (res) {
          toast(res && res.ok ? '设置已保存' : ((res && res.error) || '保存失败'), !(res && res.ok));
        });
      });
      $('stClear').addEventListener('click', function () {
        try { localStorage.clear(); } catch (e) {}
        toast('本地缓存已清除');
      });
    }
    api('settings_get', {}, function (res) {
      if (!res || !res.ok) return;
      var s = res.settings || {};
      $('stYear').value = s.site_year || '';
      $('stTitle').value = s.site_title || '';
      $('stQuote').value = s.site_quote || '';
      $('stGrad').value = String(s.graduation_date || '').replace(' ', 'T').substring(0, 16);
      $('stGate').value = s.gate_pwd || '';
      $('stAdmin').value = s.admin_pwd || '';
    });
  };

  // ============================================================
  // 同学账号批量生成
  // ============================================================
  function resetPasswords(ids) {
    api('classmates_reset', { ids: ids }, function (res) {
      if (res && res.ok) showAccountSheet(res.rows, '重置密码结果');
      else toast((res && res.error) || '失败', true);
    });
  }

  function showAccountSheet(rows, title) {
    if (!rows || !rows.length) return toast('没有数据', true);
    var body = '<div class="modal-tip">共 ' + rows.length + ' 个账号，请复制保存后发给同学。' +
      '密码为明文，<b>关闭后无法再次查看</b>。</div>' +
      '<div class="preview-box" style="max-height:320px" id="accSheet"></div>';
    modal(title, body,
      '<button class="btn btn-ghost" onclick="MEM.closeModal()">关闭</button>' +
      '<button class="btn btn-ghost" id="accCsv">⬇ 导出 Excel</button>' +
      '<button class="btn btn-primary" id="accCopy">复制表格</button>', true);

    var text = rows.map(function (r) {
      return [r.name, r.username, r.pwd].join('\t');
    }).join('\n');
    $('accSheet').textContent = '姓名\t账号\t密码\n' + text;

    $('accCopy').addEventListener('click', function () {
      var tsv = '姓名\t账号\t密码\n' + text;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(tsv).then(function () { toast('已复制到剪贴板'); },
          function () { toast('复制失败，请手动选中', true); });
      } else {
        toast('浏览器不支持自动复制，请手动选中', true);
      }
    });
    $('accCsv').addEventListener('click', function () {
      var aoa = [['姓名', '账号', '密码']].concat(rows.map(function (r) { return [r.name, r.username, r.pwd]; }));
      writeSheet(aoa, '同学账号', '同学账号_' + stamp());
    });
  }

  // ============================================================
  // 全局搜索
  // ============================================================
  function initGlobalSearch() {
    var input = $('globalSearch');
    if (!input) return;
    var drop = document.createElement('div');
    drop.className = 'search-drop';
    drop.style.display = 'none';
    input.parentNode.appendChild(drop);

    var tm = null;
    input.addEventListener('input', function () {
      var q = input.value.trim();
      clearTimeout(tm);
      if (!q) { drop.style.display = 'none'; return; }
      tm = setTimeout(function () {
        api('search', { q: q }, function (res) {
          if (!res || !res.ok) return;
          var groups = res.groups || [];
          if (!groups.length) {
            drop.innerHTML = '<div class="none">没有找到「' + esc(q) + '」</div>';
          } else {
            drop.innerHTML = groups.map(function (g) {
              return '<div class="grp">' + esc(g.label) + '（' + g.total + '）</div>' +
                g.rows.map(function (r) {
                  return '<div class="hit" data-t="' + g.table + '">' +
                    esc(TABLES[g.table].title(r)) + ' — ' + esc(TABLES[g.table].meta(r)) + '</div>';
                }).join('');
            }).join('');
            drop.querySelectorAll('.hit').forEach(function (h) {
              h.addEventListener('click', function () {
                var t = h.getAttribute('data-t');
                drop.style.display = 'none';
                input.value = '';
                go(t);
                var qi = $('q-' + t);
                if (qi) { qi.value = q; st(t).q = q; st(t).page = 1; if (t === 'chat_messages') loadChatInto(t); else loadList(t); }
              });
            });
          }
          drop.style.display = 'block';
        });
      }, 300);
    });

    document.addEventListener('click', function (e) {
      if (!input.parentNode.contains(e.target)) drop.style.display = 'none';
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { input.value = ''; drop.style.display = 'none'; input.blur(); }
    });
  }

  // ============================================================
  // 登录
  // ============================================================
  function showLogin() {
    $('adminLayout').classList.remove('show');
    $('loginScreen').classList.remove('hide');
  }

  function initLogin() {
    var needCaptcha = false;

    function loadCaptcha() {
      api('captcha', {}, function (res) {
        if (!res || !res.ok) return;
        needCaptcha = true;
        $('captchaRow').classList.remove('hide');
        $('captchaQ').textContent = res.q;
        $('loginCaptcha').value = '';
      });
    }

    $('loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('loginBtn');
      btn.disabled = true; btn.textContent = '登录中...';
      $('loginErr').textContent = '';

      api('login_admin', {
        username: $('loginUser').value.trim() || 'admin',
        pwd: $('loginPwd').value,
        captcha: $('loginCaptcha').value
      }, function (res) {
        btn.disabled = false; btn.textContent = '登录';
        if (res && res.ok) {
          ME = res.admin || ME;
          enterApp();
          return;
        }
        $('loginErr').textContent = (res && res.error) || '登录失败';
        if (res && res.need_captcha) loadCaptcha();
      });
    });
  }

  function enterApp() {
    $('loginScreen').classList.add('hide');
    $('adminLayout').classList.add('show');
    $('whoami').textContent = ME.name + ' · ' +
      ({ super: '超级管理员', mod: '管理员', readonly: '只读' }[ME.role] || ME.role);

    buildSidebar();
    go('dashboard');

    var b = $('noticeBtn');
    if (b) b.addEventListener('click', function () { go('notices'); });
  }

  // ============================================================
  // 启动
  // ============================================================
  function boot() {
    // 主题（先应用，避免闪白）
    var t = 'dark';
    try { t = localStorage.getItem('mem-theme') || 'dark'; } catch (e) {}
    applyTheme(t);

    $('themeBtn').addEventListener('click', toggleTheme);
    $('menuBtn').addEventListener('click', function () {
      $('sidebar').classList.contains('open') ? closeDrawer() : openDrawer();
    });
    $('mobileOverlay').addEventListener('click', closeDrawer);
    $('logoutBtn').addEventListener('click', function () {
      confirmBox('确定退出登录？', function () {
        api('logout', {}, function () { location.reload(); });
      });
    });

    initLogin();
    initGlobalSearch();

    // 快捷搜索：桌面端按 / 聚焦搜索框
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/input|textarea|select/i.test((e.target.tagName || ''))) {
        if ($('adminLayout').classList.contains('show')) {
          e.preventDefault();
          $('globalSearch').focus();
        }
      }
    });

    // 已登录则直接进
    api('admin_me', {}, function (res) {
      if (res && res.ok) { ME = res.admin || ME; enterApp(); }
    });

    safeIcons();
  }

  // 暴露给内联 onclick 使用
  window.MEM = {
    go: go, closeModal: closeModal, toggleTheme: toggleTheme,
    refresh: function () { go(currentPanel || 'dashboard'); },
    openMute: function () { PANELS.openMute(); },
    openAccount: function (a) { PANELS.openAccount(a); },
    exportTrend: function () {
      if (!TREND_DATA) return toast('先加载趋势数据', true);
      var aoa = [['表', '日期', '新增']];
      TREND_DATA.series.forEach(function (g) {
        g.series.forEach(function (p) { aoa.push([g.label, p.day, p.n]); });
      });
      writeSheet(aoa, '数据趋势', '数据趋势_' + stamp());
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
