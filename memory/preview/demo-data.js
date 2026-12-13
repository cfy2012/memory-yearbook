/* =========================================================
   demo-data.js — 离线演示数据 + 本地假接口
   只用于 preview/index.html，部署时不会加载
   ========================================================= */
(function () {
  'use strict';

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function day(offset) {
    var t = new Date(Date.now() + (offset || 0) * 86400000);
    return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate());
  }
  function ts(offsetDays, h, m) {
    return day(offsetDays) + ' ' + pad(h) + ':' + pad(m) + ':00';
  }

  var photos = [
    { id: 1, url: 'img/p1.jpg', title: '最后一节晚自习', date: '2026-11-20', sort_order: 1 },
    { id: 2, url: 'img/p2.jpg', title: '操场上的黄昏', date: '2026-09-15', sort_order: 2 },
    { id: 3, url: 'img/p3.jpg', title: '窗台和校服', date: '2025-04-10', sort_order: 3 },
    { id: 4, url: 'img/p4.jpg', title: '毕业那天', date: '2026-06-20', sort_order: 4 },
    { id: 5, url: 'img/p5.jpg', title: '走廊尽头的夕阳', date: '2025-11-03', sort_order: 5 },
    { id: 6, url: 'img/p6.jpg', title: '永远写不完的卷子', date: '2026-03-12', sort_order: 6 },
    { id: 7, url: 'img/p7.jpg', title: '粉笔灰在光里飘', date: '2024-09-02', sort_order: 7 },
    { id: 8, url: 'img/p8.jpg', title: '球场上没人了', date: '2025-06-18', sort_order: 8 },
    { id: 9, url: 'img/p9.jpg', title: '一起走回去的那条路', date: '2026-06-19', sort_order: 9 },
    { id: 10, url: 'img/p10.jpg', title: '下雨的星期三', date: '2025-09-08', sort_order: 10 }
  ];

  var classmates = [
    { id: 1, name: '陈思远', avatar: 'CS', role: '班长', zodiac: '天蝎座', location: '哈尔滨', hometown: '哈尔滨', motto: '把每一天过成值得回忆的一天', quote: '散是满天星，聚是一团火。', birthday: '2005-11-08', dream: '做一个靠谱的大人', food: '锅包肉', song: '《起风了》' },
    { id: 2, name: '林小满', avatar: 'LX', role: '学习委员', zodiac: '双鱼座', location: '青岛', hometown: '青岛', motto: '慢一点也没关系，别停', quote: '愿我们有前程可奔赴，也有岁月可回头。', birthday: '2005-03-04', dream: '去看海', food: '鲅鱼饺子', song: '《平凡之路》' },
    { id: 3, name: '王浩然', avatar: 'WH', role: '体育委员', zodiac: '白羊座', location: '哈尔滨', hometown: '哈尔滨', motto: '跑起来就有风', quote: '下次打球别叫我，除非赢。', birthday: '2005-04-12', dream: '开一家球馆', food: '烤冷面', song: '《海阔天空》' },
    { id: 4, name: '赵一鸣', avatar: 'ZY', role: '文艺委员', zodiac: '天秤座', location: '齐齐哈尔', hometown: '齐齐哈尔', motto: '生活需要一点不合时宜的浪漫', quote: '谢谢你们听我唱跑调的歌。', birthday: '2005-10-02', dream: '组一支乐队', food: '烤串', song: '《晴天》' },
    { id: 5, name: '孙悦', avatar: 'SY', role: '英语课代表', zodiac: '巨蟹座', location: '大庆', hometown: '大庆', motto: '把喜欢的事做到最好', quote: '以后也要记得背单词啊。', birthday: '2005-07-01', dream: '当翻译', food: '麻辣烫', song: '《Yesterday Once More》' },
    { id: 6, name: '周子涵', avatar: 'ZZ', role: '数学课代表', zodiac: '处女座', location: '牡丹江', hometown: '牡丹江', motto: '过程比答案重要', quote: '这道题我讲过八百遍了。', birthday: '2005-09-15', dream: '研究数学', food: '冷面', song: '《夜空中最亮的星》' },
    { id: 7, name: '李昊然', avatar: 'LH', role: '生活委员', zodiac: '射手座', location: '哈尔滨', hometown: '双城', motto: '开心最重要', quote: '班费还剩 37 块 5。', birthday: '2005-12-06', dream: '环游中国', food: '铁锅炖', song: '《旅行的意义》' },
    { id: 8, name: '吴桐', avatar: 'WT', role: '团支书', zodiac: '金牛座', location: '佳木斯', hometown: '佳木斯', motto: '认真做事，踏实做人', quote: '青年大学习记得做。', birthday: '2005-05-20', dream: '做一名老师', food: '大米饭', song: '《如愿》' },
    { id: 9, name: '郑雨欣', avatar: 'ZY', role: '化学课代表', zodiac: '水瓶座', location: '哈尔滨', hometown: '哈尔滨', motto: '保持好奇', quote: '实验失败了 12 次，第 13 次成功了。', birthday: '2005-02-09', dream: '做科研', food: '酸奶', song: '《光年之外》' },
    { id: 10, name: '何嘉树', avatar: 'HJ', role: '物理课代表', zodiac: '摩羯座', location: '绥化', hometown: '绥化', motto: '万物皆可推导', quote: '受力分析先画图。', birthday: '2005-01-11', dream: '造一台机器人', food: '饺子', song: '《Counting Stars》' },
    { id: 11, name: '马思彤', avatar: 'MS', role: '语文课代表', zodiac: '狮子座', location: '哈尔滨', hometown: '哈尔滨', motto: '腹有诗书气自华', quote: '作文别写我，我怕被写死。', birthday: '2005-08-08', dream: '出一本书', food: '糖葫芦', song: '《声声慢》' },
    { id: 12, name: '高远', avatar: 'GY', role: '信息技术课代表', zodiac: '双子座', location: '齐齐哈尔', hometown: '齐齐哈尔', motto: '代码不会骗人', quote: '重启一下试试。', birthday: '2005-06-03', dream: '做一个独立开发者', food: '汉堡', song: '《Viva La Vida》' },
    { id: 13, name: '苏晴', avatar: 'SQ', role: '心理委员', zodiac: '天秤座', location: '哈尔滨', hometown: '哈尔滨', motto: '先照顾好自己的情绪', quote: '难受的时候记得来找我。', birthday: '2005-10-19', dream: '开一间小小的咨询室', food: '蛋糕', song: '《小情歌》' },
    { id: 14, name: '顾明', avatar: 'GM', role: '生物课代表', zodiac: '白羊座', location: '鹤岗', hometown: '鹤岗', motto: '生命自会找到出路', quote: '标本别乱动。', birthday: '2005-03-28', dream: '当医生', food: '鱼', song: '《生命中的美好》' }
  ];

  var messages = [
    { id: 1, author: '班主任 · 李老师', role: '班主任', avatar: '李', content: '四年时间，看着你们从刚进校门时的手足无措，到现在能自己扛住很多事情。以后不管走多远，别忘了你们曾经是一个班的人。' },
    { id: 2, author: '陈思远', role: '班长', avatar: 'CS', content: '这四年我收过最多的东西是请假条，最舍不得的是讲台上那盒粉笔。\n**谢谢你们**，把班长的位置让给我坐了四年。' },
    { id: 3, author: '林小满', role: '学习委员', avatar: 'LX', content: '记得大一那年冬天，我们几个人在自习室待到熄灯，出来的时候雪下得特别大。\n那一刻我觉得，**未来好像也没那么可怕**。' },
    { id: 4, author: '赵一鸣', role: '文艺委员', avatar: 'ZY', content: '晚会最后那首歌唱跑调了，但你们还是跟着一起唱完了。\n*这大概就是青春吧。*' },
    { id: 5, author: '匿名同学', role: '', avatar: '匿', content: '谢谢那个在我最难的时候，默默把笔记放在我桌上的人。我一直没好意思说。' }
  ];

  var memories = [
    { id: 1, date: '2023-09-01', title: '开学第一天', type: '开学', description: '谁也不认识谁，宿舍四个人客气得像在面试。晚上熄灯后聊到两点。' },
    { id: 2, date: '2023-10-21', title: '第一次运动会', type: '活动', description: '拔河输了三场，但喊得比谁都响。班主任说：输赢不重要，别散就行。' },
    { id: 3, date: '2024-01-01', title: '跨年晚会', type: '活动', description: '教室被拉花和气球塞满，投影仪放了一晚上MV，最后一起倒数。' },
    { id: 4, date: '2024-05-18', title: '春游', type: '出行', description: '大巴车上唱了一路歌，下车就下雨，八个人挤一把伞。' },
    { id: 5, date: '2024-11-07', title: '期中周', type: '学习', description: '图书馆四楼靠窗那排座位，几乎被我们班包了。有人通宵，有人睡着。' },
    { id: 6, date: '2025-06-18', title: '夏夜球场', type: '日常', description: '球打到十点，保安来赶人。回宿舍路上买了两根冰棍。' },
    { id: 7, date: '2026-03-12', title: '最后一学期开学', type: '开学', description: '教室还是那间，人还是那些人，但大家都知道，这样的日子不多了。' },
    { id: 8, date: '2026-06-19', title: '拍毕业照', type: '毕业', description: '太阳很晒，摄影师喊了三遍"看镜头"。散场以后，谁都没先走。' }
  ];

  var stats = [
    { id: 1, icon: 'calendar', num: 1032, label: '一起走过的日子' },
    { id: 2, icon: 'camera', num: 486, label: '拍下的照片' },
    { id: 3, icon: 'message-circle', num: 2341, label: '说过的话' },
    { id: 4, icon: 'moon', num: 87, label: '一起熬过的夜' }
  ];

  var fortunes = [
    { id: 1, text: '今天适合翻一翻旧照片，会看到一张你忘了的。', tag: '怀旧' },
    { id: 2, text: '有人正在想起你，只是还没发消息。', tag: '好运' },
    { id: 3, text: '别忘了吃早饭。', tag: '关心' },
    { id: 4, text: '你会突然听懂一首以前不喜欢的歌。', tag: '惊喜' },
    { id: 5, text: '今晚的月亮，和那年操场上是同一个。', tag: '浪漫' },
    { id: 6, text: '适合给很久没联系的人发一句"在吗"。', tag: '行动' },
    { id: 7, text: '你比自己以为的更能扛。', tag: '加油' },
    { id: 8, text: '记忆会褪色，但照片不会。', tag: '胶片' }
  ];

  function seed() {
    return {
      prologue: { year: '2023 — 2027', title: '我们的四年', quote: '四年不长，够记住每个人的脸。' },
      graduationDate: '2027-06-20 09:00:00',
      photos: photos,
      classmates: classmates,
      messages: messages,
      memories: memories,
      stats: stats,
      fortunes: fortunes,
      guestbook: [
        { id: 8, name: '苏晴', content: '今天路过教学楼，习惯性想往四楼走，才想起已经没课了。', likes: 12, parent_id: 0, created_at: ts(-1, 21, 4) },
        { id: 7, name: '高远', content: '谁还有大一那年的班级群头像原图？想要。', likes: 4, parent_id: 0, created_at: ts(-2, 15, 37) },
        { id: 6, name: '马思彤', content: '把毕业照洗出来了，放在书桌上。**看一次笑一次**。', likes: 23, parent_id: 0, created_at: ts(-3, 10, 12) },
        { id: 5, name: '王浩然', content: '周末有人打球吗，老地方。', likes: 9, parent_id: 0, created_at: ts(-4, 18, 50) },
        { id: 4, name: '林小满', content: '收拾宿舍翻出来一沓车票，全是回家那趟。', likes: 17, parent_id: 0, created_at: ts(-6, 22, 8) },
        { id: 3, name: '陈思远', content: '建了个相册共享，有照片的都往里传。', likes: 31, parent_id: 0, created_at: ts(-8, 12, 30) },
        { id: 2, name: '赵一鸣', content: '突然很想再听一次下课铃。', likes: 26, parent_id: 0, created_at: ts(-10, 20, 15) },
        { id: 1, name: '周子涵', content: '有人还留着当年的错题本吗，想看看自己写得多丑。', likes: 8, parent_id: 0, created_at: ts(-12, 19, 44) }
      ],
      capsules: [
        { id: 1, from_who: '陈思远', target: '十年后的四班', content: '希望那时候的我们，都还愿意为一件小事高兴很久。', unlock_at: '2030-06-20 00:00:00', created_at: ts(-30, 20, 0) },
        { id: 2, from_who: '匿名', target: '十年后的自己', content: '如果那时候你还在犹豫，就想想二十二岁那年敢一个人坐火车去很远的地方。', unlock_at: '2031-01-01 00:00:00', created_at: ts(-20, 23, 12) },
        { id: 3, from_who: '林小满', target: '还在联系的我们', content: '不管以后多久见一次，见面别客气。', unlock_at: '', created_at: ts(-9, 21, 30) },
        { id: 4, from_who: '赵一鸣', target: '会看完这封信的人', content: '谢谢你把这本书翻到这里。', unlock_at: '', created_at: ts(-5, 16, 5) }
      ],
      checkins: buildCheckins(),
      polls: [
        { id: 2, question: '毕业旅行，你更想去哪儿？', author: '吴桐', created_at: ts(-2, 12, 0), options: [
          { id: 7, text: '青岛看海', votes: 6 }, { id: 8, text: '大理晒太阳', votes: 4 }, { id: 9, text: '就在哈尔滨吃三天', votes: 3 }
        ] },
        { id: 1, question: '班级纪念品做什么？', author: '赵一鸣', created_at: ts(-6, 19, 0), options: [
          { id: 4, text: '定制钥匙扣', votes: 7 }, { id: 5, text: '一本实体相册', votes: 9 }, { id: 6, text: '班服', votes: 2 }
        ] }
      ],
      moods: [
        { id: 3, text: '今天突然很想念教室后排靠窗那个位置。', tag: '想回家', created_at: ts(-1, 22, 10) },
        { id: 2, text: '论文写完了，但一点都不开心。', tag: '累', created_at: ts(-3, 1, 20) },
        { id: 1, text: '其实我挺舍不得的。', tag: 'emo', created_at: ts(-5, 23, 40) }
      ],
      formats: [
        { id: 1, name: '高远', text: '如果当初没有熬夜打游戏，可能会多拿两个学分。但也不后悔。' },
        { id: 2, name: '匿名', text: '如果能重来，我想早点跟那个人说话。' }
      ],
      chats: [
        { id: 1, name: '王浩然', message: '周末老地方，来不来', is_dm: 0, created_at: ts(0, 9, 12) },
        { id: 2, name: '林小满', message: '来！我带球', is_dm: 0, created_at: ts(0, 9, 14) },
        { id: 3, name: '陈思远', message: '@王浩然 几点？', is_dm: 0, created_at: ts(0, 9, 18) },
        { id: 4, name: '苏晴', message: '有人要一起去看毕业展吗', is_dm: 0, created_at: ts(0, 10, 2) },
        { id: 5, name: '赵一鸣', message: '我把晚会的视频剪好了，回头发群里', is_dm: 0, created_at: ts(0, 10, 30) }
      ],
      online: ['王浩然', '林小满', '苏晴']
    };
  }

  function buildCheckins() {
    var names = ['陈思远', '林小满', '王浩然', '赵一鸣', '孙悦', '周子涵', '李昊然', '吴桐', '郑雨欣', '何嘉树', '马思彤', '高远', '苏晴', '顾明'];
    var moods = ['😄', '😌', '🤔', '💪', '😴'];
    var msgs = ['今天也来了', '最后一学期，加油', '想你们了', '路过看看', '谁在打球', '论文写完了', ''];
    var rows = [];
    var id = 1;
    for (var d = 0; d < 9; d++) {
      var count = d === 0 ? 5 : 2 + (d % 4);
      for (var i = 0; i < count; i++) {
        var n = names[(d * 3 + i) % names.length];
        rows.push({
          id: id++, name: n, year: 2026, date: day(-d),
          mood: moods[(d + i) % moods.length],
          message: msgs[(d + i) % msgs.length],
          created_at: ts(-d, 8 + ((i * 2) % 12), (i * 7) % 60)
        });
      }
    }
    return rows;
  }

  var KEY = 'memory_demo_db_v3';
  var db;
  try {
    db = JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch (e) { db = null; }
  if (!db || !db.photos) { db = seed(); }
  ['polls', 'checkins', 'guestbook', 'capsules', 'moods', 'formats', 'chats', 'photoLikes', 'photoComments'].forEach(function (k) { if (!db[k]) db[k] = seed()[k] || (k === 'photoLikes' ? {} : []); });

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function now() {
    var t = new Date();
    return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()) + ' ' + pad(t.getHours()) + ':' + pad(t.getMinutes()) + ':00';
  }
  function nextId(arr) { return arr.reduce(function (m, x) { return Math.max(m, +x.id || 0); }, 0) + 1; }

  window.MEMORY_MOCK = {
    reset: function () { try { localStorage.removeItem(KEY); } catch (e) {} location.reload(); },
    handle: function (action, p) {
      var me = p.name || p.voter || '同学';
      switch (action) {
        case 'data':
          var stats = {};
          Object.keys(db.photoLikes || {}).forEach(function (pid) {
            stats[pid] = { id: +pid, likes: (db.photoLikes[pid] || []).length, comments: 0 };
          });
          (db.photoComments || []).forEach(function (c) {
            var k = +c.photo_id;
            if (!stats[k]) stats[k] = { id: k, likes: 0, comments: 0 };
            stats[k].comments++;
          });
          return clone({
            prologue: db.prologue, graduationDate: db.graduationDate,
            photos: db.photos, classmates: db.classmates, messages: db.messages,
            memories: db.memories, stats: db.stats, fortunes: db.fortunes,
            guestbook: db.guestbook, capsules: db.capsules, checkins: db.checkins,
            polls: db.polls, online: db.online,
            photoStats: Object.keys(stats).map(function (k) { return stats[k]; }),
            photoLiked: (function () {
              var out = [];
              Object.keys(db.photoLikes || {}).forEach(function (pid) {
                if ((db.photoLikes[pid] || []).indexOf(p.who) >= 0) out.push(+pid);
              });
              return out;
            })(),
            settings: { site_title: db.prologue.title, site_year: db.prologue.year, site_quote: db.prologue.quote }
          });

        case 'photo_like':
          var pl = db.photoLikes || (db.photoLikes = {});
          var arr = pl[p.photo_id] || (pl[p.photo_id] = []);
          var at = arr.indexOf(p.who);
          if (at >= 0) arr.splice(at, 1); else arr.push(p.who);
          save();
          return { ok: true, liked: at < 0, likes: arr.length };

        case 'photo_comments':
          return clone((db.photoComments || []).filter(function (c) { return +c.photo_id === +p.photo_id; }));

        case 'photo_comment':
          db.photoComments = db.photoComments || [];
          db.photoComments.unshift({
            id: nextId(db.photoComments), photo_id: +p.photo_id,
            name: p.name || '匿名', content: p.content || '', created_at: now()
          });
          save(); return { ok: true };

        case 'login_guest':
          return { ok: true };

        case 'classmate_login':
          var hit = db.classmates.filter(function (c) { return c.name === p.name; })[0];
          return hit ? { ok: true, user: { id: hit.id, name: hit.name } } : { ok: false, error: '没这个人' };

        case 'add_guestbook':
          var g = {
            id: nextId(db.guestbook), name: p.name || '匿名', content: p.content || '',
            likes: 0, parent_id: +(p.parent_id || 0), reply_to: p.reply_to || '', created_at: now()
          };
          db.guestbook.unshift(g); save();
          return { ok: true, id: g.id };

        case 'like_guestbook':
          db.guestbook.forEach(function (x) { if (+x.id === +p.id) x.likes = (+x.likes || 0) + 1; });
          save(); return { ok: true };

        case 'add_capsule':
          db.capsules.unshift({
            id: nextId(db.capsules), from_who: p.from_who, target: p.target,
            content: p.content, unlock_at: p.unlock_at || '', created_at: now()
          });
          save(); return { ok: true };

        case 'checkins_list':
        case 'checkin_list':
          return clone(db.checkins);

        case 'checkin_add':
          var today = day(0);
          var dup = db.checkins.filter(function (c) { return c.name === p.name && String(c.date).slice(0, 10) === today; })[0];
          if (dup) return { ok: false, error: '今天已经签过了' };
          db.checkins.unshift({
            id: nextId(db.checkins), name: p.name, year: 2026, date: today,
            mood: p.mood || '', message: p.message || '', created_at: now()
          });
          save(); return { ok: true };

        case 'mood_list':
          return clone(db.moods);

        case 'mood_send':
          db.moods.unshift({ id: nextId(db.moods), text: p.text, tag: p.tag, created_at: now() });
          save(); return { ok: true };

        case 'format_list':
          return clone(db.formats);

        case 'format_send':
          db.formats.unshift({ id: nextId(db.formats), name: p.name || '匿名', text: p.text });
          save(); return { ok: true };

        case 'poll_create':
          var opts = JSON.parse(p.options || '[]');
          var pid = nextId(db.polls);
          var oid = db.polls.reduce(function (m, x) { return Math.max(m, x.options.reduce(function (mm, o) { return Math.max(mm, +o.id); }, 0)); }, 0) + 1;
          db.polls.unshift({
            id: pid, question: p.question, author: p.author || '匿名', created_at: now(),
            options: opts.map(function (t) { return { id: oid++, text: t, votes: 0 }; })
          });
          save(); return { ok: true, id: pid };

        case 'poll_vote':
          var poll = db.polls.filter(function (x) { return +x.id === +p.poll_id; })[0];
          if (!poll) return { ok: false, error: '投票不存在' };
          poll.options.forEach(function (o) { if (+o.id === +p.option_id) o.votes = (+o.votes || 0) + 1; });
          save(); return { ok: true };

        case 'leaderboard':
          var score = {};
          db.checkins.forEach(function (c) { score[c.name] = (score[c.name] || 0) + 1; });
          db.guestbook.forEach(function (g) { score[g.name] = (score[g.name] || 0) + 2; });
          db.chats.forEach(function (m) { score[m.name] = (score[m.name] || 0) + 1; });
          return Object.keys(score).map(function (k) { return { name: k, score: score[k] }; })
            .sort(function (a, b) { return b.score - a.score; }).slice(0, 20);

        case 'chat_send':
          db.chats.push({
            id: nextId(db.chats), name: p.name, message: p.msg,
            to_name: p.to_name || '', is_dm: p.to_name ? 1 : 0,
            mentioned_names: '', created_at: now()
          });
          save(); return { ok: true };

        case 'chat_poll':
          var after = +(p.after || 0);
          var list = db.chats.filter(function (m) { return +m.id > after; });
          if (p.dm === 'dm') list = list.filter(function (m) { return m.is_dm == 1 && (m.to_name === p.name || m.name === p.name); });
          else list = list.filter(function (m) { return m.is_dm != 1; });
          return clone(list.slice(-100));

        case 'chat_unread':
          var dm = db.chats.filter(function (m) { return m.is_dm == 1 && m.to_name === p.name && m.name !== p.name; }).length;
          return { dm: dm, mention: 0, total: dm };

        case 'chat_recall':
          db.chats.forEach(function (m) { if (+m.id === +p.id) m.message = '（已撤回）'; });
          return { ok: true };

        case 'my_profile':
          var u = db.classmates.filter(function (c) { return c.name === (localStorage.getItem('memory_me') || '陈思远'); })[0] || db.classmates[0];
          return { ok: true, user: clone(u) };

        case 'update_my_profile':
          var cu = db.classmates[0];
          Object.keys(p).forEach(function (k) { if (p[k] !== undefined) cu[k] = p[k]; });
          save(); return { ok: true };

        case 'online_list':
          return db.online.map(function (n) { return { name: n }; });

        case 'heartbeat':
          return { ok: true };

        case 'bgm_pick':
          return null;

        case 'anniversary':
          var nowD = new Date();
          var next = new Date(nowD.getFullYear(), 5, 20);
          if (next < nowD) next = new Date(nowD.getFullYear() + 1, 5, 20);
          return { is_anniversary: false, days_left: Math.round((next - nowD) / 86400000), years: 0 };

        case 'birthday_today':
          return [];

        case 'photo_upload':
          return { ok: false, error: '演示版不支持上传' };

        default:
          return null;
      }
    }
  };
})();
