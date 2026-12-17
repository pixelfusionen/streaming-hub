/* Streaming-Hub – Oberfläche (Fernbedienung, Maus, Tastatur) */
(function () {
  'use strict';

  var C = window.HUB_CONFIG, D = window.HubData;
  var $ = function (id) { return document.getElementById(id); };
  var state = {
    data: null,       // {cats, yt, generated}
    filter: 'all',
    rows: [],         // {kind, title, el, track, nodes, items, idx}
    r: 0,
    detail: null,
    heroLayer: 0,
    heroTimer: null,
    loading: false,
    pkgCache: {},
    local: { status: 'idle', data: null, msg: '' },
    login: null
  };
  var FIRST_CONTENT = 2; // 0 = Filter, 1 = Apps

  // ================================================================== Daten
  function start() {
    loadLocal();
    var c = D.cached();
    if (c) {
      state.data = c;
      render(false);
      if (!D.isFresh(c)) refresh(false);
    } else {
      showLoader('Lade Inhalte …');
      refresh(true);
    }
  }

  function loadLocal() {
    if (!D.local.available()) { state.local = { status: 'unavailable' }; return; }
    var cached = D.local.cached();
    if (!D.local.hasLogin()) { state.local = { status: 'login', data: null }; if (state.data) render(true); return; }
    state.local = { status: cached ? 'ok' : 'loading', data: cached, msg: '' };
    D.local.load().then(function (res) {
      state.local = { status: 'ok', data: res };
    }, function (err) {
      if (err.status === 401) state.local = { status: 'login', data: null, msg: 'Anmeldung fehlgeschlagen – bitte Benutzer und Kennwort prüfen.' };
      else if (cached) state.local = { status: 'ok', data: cached, msg: 'FRITZ!Box gerade nicht erreichbar – zeige letzten Stand.' };
      else state.local = { status: 'error', data: null, msg: err.status === 404
        ? 'Ordner „Extreme_SSD/Videos“ auf der FRITZ!Box nicht gefunden.'
        : 'FRITZ!Box nicht erreichbar.' };
    }).then(function () { if (state.data && !state.detail && !state.login) render(true); });
  }

  function localRows(cat) {
    var L = state.local, rows = [];
    if (L.status === 'unavailable') {
      rows.push({ title: cat.title, items: [{ kind: 'hint', title: 'Nur auf dem Fire TV', text: 'Deine Videos von der FRITZ!Box erscheinen hier in der App auf dem Fernseher.' }] });
      return rows;
    }
    if (L.status === 'login') {
      rows.push({ title: cat.title, items: [{ kind: 'action', action: 'login', title: 'Mit FRITZ!Box anmelden',
        text: L.msg || 'Einmal Benutzer und Kennwort der FRITZ!Box eingeben, dann erscheinen hier deine Videos.' }] });
      return rows;
    }
    if (L.status === 'loading') {
      rows.push({ title: cat.title, items: [{ kind: 'hint', title: 'Lade Videos …', text: 'Die App liest gerade den Ordner auf der FRITZ!Box.' }] });
      return rows;
    }
    if (L.status === 'error') {
      rows.push({ title: cat.title, items: [
        { kind: 'hint', title: 'Keine Videos', text: L.msg },
        { kind: 'action', action: 'login', title: 'Anmeldung ändern', text: 'Andere Zugangsdaten eingeben.' }] });
      return rows;
    }
    var res = L.data || { items: [] };
    var groups = {}, order = [];
    (res.items || []).forEach(function (f) {
      var parts = f.rel.split('/');
      var g = parts.length > 1 ? parts[0] : '';
      if (!groups[g]) { groups[g] = []; order.push(g); }
      groups[g].push({ kind: 'video', key: 'local:' + f.rel, rel: f.rel, mtime: f.mtime, size: f.size,
        title: prettyName(parts[parts.length - 1]), folder: parts.slice(0, -1).join(' / '), res: res });
    });
    order.forEach(function (g) {
      groups[g].sort(function (a, b) { return b.mtime - a.mtime; });
      groups[g].newest = groups[g][0].mtime;
    });
    order.sort(function (a, b) { return a === '' ? -1 : b === '' ? 1 : groups[b].newest - groups[a].newest; });
    if (!order.length) {
      rows.push({ title: cat.title, items: [{ kind: 'hint', title: 'Ordner ist leer', text: 'Im Ordner auf der FRITZ!Box liegen noch keine Videos.' }] });
      return rows;
    }
    order.slice(0, 10).forEach(function (g, n) {
      var items = groups[g].slice(0, 40);
      if (n === 0) items = items.concat([{ kind: 'action', action: 'login', title: 'Anmeldung ändern', text: 'FRITZ!Box-Zugang bearbeiten.' }]);
      rows.push({ title: g ? cat.title + ' – ' + g : cat.title, items: items, sub: groups[g].length + (groups[g].length === 1 ? ' Video' : ' Videos') + (L.msg ? ' · offline' : '') });
    });
    return rows;
  }

  function prettyName(file) {
    return file.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function refresh(blocking) {
    if (state.loading) return;
    state.loading = true;
    D.load(function (done, total) {
      if (blocking) showLoader('Lade Inhalte … ' + Math.round(done / total * 100) + ' %');
    }).then(function (data) {
      state.data = data;
      $('banner').hidden = true;
      hideLoader();
      render(true);
    }).catch(function (err) {
      hideLoader();
      if (String(err && err.message) === 'no_key') {
        banner('TMDB-Schlüssel fehlt – Beispieldaten');
        state.data = window.DEMO_DATA || { cats: {}, yt: [] };
      } else {
        banner('Keine Verbindung zu TMDB' + (state.data ? ' – zeige gespeicherte Daten' : ''));
        if (!state.data) state.data = window.DEMO_DATA || { cats: {}, yt: [] };
      }
      render(true);
    }).then(function () { state.loading = false; });
  }

  function showLoader(t) { $('loader').textContent = t; $('loader').hidden = false; }
  function hideLoader() { $('loader').hidden = true; }
  function banner(t) { $('banner').textContent = t; $('banner').hidden = false; }

  // ================================================================== Aufbau
  function render(keep) {
    var prevR = state.r, prevKind = state.rows[prevR] && state.rows[prevR].kind;
    var prevIdx = state.rows[prevR] ? state.rows[prevR].idx : 0;
    var inner = $('rows-inner');
    inner.innerHTML = '';
    state.rows = [];

    // Reihe 0: Filter
    var chipsEl = $('filters');
    chipsEl.innerHTML = '';
    var chipItems = [{ id: 'all', name: 'Alle' }].concat(C.providers);
    var chipNodes = chipItems.map(function (p, i) {
      var b = el('div', 'chip' + (state.filter === p.id ? ' active' : ''), p.name);
      b.addEventListener('click', function () { setFocus(0, i); setFilter(p.id); });
      chipsEl.appendChild(b);
      return b;
    });
    state.rows.push({ kind: 'chips', el: chipsEl, nodes: chipNodes, items: chipItems,
      idx: Math.max(0, indexOfId(chipItems, state.filter)) });

    // Reihe 1: Apps
    var appItems = C.appsRow.map(function (id) {
      var d = D.appDef(id);
      return d ? { kind: 'app', ref: id, label: d.name, sub: d.sub || '', color: d.color } : null;
    }).filter(Boolean);
    addRow('apps', 'Apps', null, appItems);

    // Kategorien
    C.categories.forEach(function (cat) {
      var kind = cat.kind || 'tmdb';
      var items;
      if (kind === 'tmdb' || kind === 'trending') {
        items = filterItems((state.data.cats || {})[cat.id] || []);
        if (!items.length) return;
        addRow('cat', cat.title, items.length + ' Titel', items);
      } else if (kind === 'watchlist') {
        items = filterItems(D.watchlist.all());
        if (!items.length) {
          if (state.filter !== 'all') return;
          items = [{ kind: 'hint', title: 'Noch leer', text: 'Öffne einen Titel und wähle „Merken“. Er landet dann hier, egal bei welchem Dienst.' }];
        }
        addRow('cat', cat.title, items[0].kind === 'hint' ? '' : items.length + ' Titel', items);
      } else if (kind === 'youtube') {
        if (state.filter !== 'all') return;
        var ytAll = state.data.yt || {};
        items = (Array.isArray(ytAll) ? ytAll : ytAll[cat.id]) || [];
        if (!items.length) {
          items = [{ kind: 'hint', title: 'Noch keine Videos', text: (cat.channels || C.youtubeChannels || []).length
            ? 'Die YouTube-Kanäle konnten gerade nicht geladen werden.'
            : 'Trag in config.js unter youtubeChannels deine Lieblingskanäle ein (z. B. @kanalname).' }];
        }
        addRow('cat', cat.title, items[0].kind === 'hint' ? '' : 'neueste Videos', items);
      } else if (kind === 'local') {
        if (state.filter !== 'all') return;
        localRows(cat).forEach(function (r) { addRow('cat', r.title, r.sub || '', r.items); });
      } else if (kind === 'apps') {
        if (state.filter !== 'all') return;
        items = cat.apps.map(function (a) {
          var d = D.appDef(a.ref) || {};
          return { kind: 'app', ref: a.ref, label: a.label || d.name, sub: a.sub || '', color: d.color || '#333' };
        });
        addRow('apps', cat.title, null, items);
      }
    });

    if (state.rows.length <= FIRST_CONTENT) {
      inner.appendChild(el('div', 'empty', 'Für diesen Dienst gibt es gerade keine Titel in deinen Kategorien.'));
    }

    var target = FIRST_CONTENT, idx = 0;
    if (keep && prevKind === 'chips') { target = 0; idx = state.rows[0].idx; }
    else if (keep && prevR > 0 && prevR < state.rows.length) { target = prevR; idx = prevIdx; }
    if (target >= state.rows.length) target = state.rows.length > FIRST_CONTENT ? FIRST_CONTENT : 0;
    setFocus(target, target === 0 ? state.rows[0].idx : idx);
    if (state.rows[target].kind === 'chips' || state.rows[target].kind === 'apps') heroFromFirstContent();
    $('updated').textContent = state.data.generated ? 'Stand ' + hhmm(new Date(state.data.generated)) : '';
  }

  function filterItems(list) {
    if (state.filter === 'all') return list;
    return list.filter(function (it) { return it.providers && it.providers.indexOf(state.filter) !== -1; });
  }

  function addRow(kind, title, sub, items) {
    var r = el('section', 'row');
    var h = el('h3', null, title);
    if (sub) h.appendChild(el('small', null, sub));
    var t = el('div', 'track');
    r.appendChild(h); r.appendChild(t);
    var rIndex = state.rows.length;
    var nodes = items.map(function (it, i) {
      var n = node(it);
      n.addEventListener('click', function () {
        if (state.r === rIndex && state.rows[rIndex].idx === i) activate();
        else setFocus(rIndex, i);
      });
      t.appendChild(n);
      return n;
    });
    $('rows-inner').appendChild(r);
    state.rows.push({ kind: kind, title: title, el: r, track: t, nodes: nodes, items: items, idx: 0 });
  }

  function node(it) {
    if (it.kind === 'app') {
      var a = el('div', 'app');
      a.style.background = 'linear-gradient(135deg,' + it.color + ',' + shade(it.color) + ')';
      a.appendChild(el('b', null, it.label));
      if (it.sub) a.appendChild(el('span', null, it.sub));
      if (D.hasNative() && !pkgFor(it.ref)) a.classList.add('missing');
      return a;
    }
    if (it.kind === 'video') {
      var v = el('div', 'card wide video');
      v.style.background = placeholder(it.folder + it.title, true);
      v.appendChild(el('span', 'play-ico', '▶'));
      var vc = el('div', 'cap');
      vc.appendChild(el('b', null, it.title));
      vc.appendChild(el('span', null, dateDE(it.mtime) + (it.folder ? ' · ' + it.folder : '')));
      v.appendChild(vc);
      return v;
    }
    if (it.kind === 'action') {
      var ac = el('div', 'card hint action');
      ac.appendChild(el('b', null, it.title));
      ac.appendChild(el('span', null, it.text));
      return ac;
    }
    if (it.kind === 'hint') {
      var h = el('div', 'card hint');
      h.appendChild(el('b', null, it.title));
      h.appendChild(el('span', null, it.text));
      return h;
    }
    if (it.type === 'yt') {
      var w = el('div', 'card wide');
      w.appendChild(img(it.thumb, it.title));
      var cap = el('div', 'cap');
      cap.appendChild(el('b', null, it.title));
      cap.appendChild(el('span', null, it.channel));
      w.appendChild(cap);
      return w;
    }
    var c = el('div', 'card');
    if (it.poster) c.appendChild(img(it.poster, it.title)); else c.appendChild(ph(it.title));
    if (it.type === 'tv') c.appendChild(el('span', 'type', 'SERIE'));
    if (it.rank) c.appendChild(el('span', 'rank', String(it.rank)));
    else if (it.trend) c.appendChild(el('span', 'trend', 'TREND'));
    var badges = el('div', 'badges');
    (it.providers || []).forEach(function (pid) {
      var p = D.providerById(pid);
      if (!p) return;
      var b = el('span', 'badge'); b.style.background = p.color;
      badges.appendChild(b);
    });
    c.appendChild(badges);
    if (D.watchlist.has(it.key)) c.appendChild(el('span', 'saved', '★'));
    return c;
  }

  function img(src, alt) {
    var i = new Image();
    i.loading = 'lazy'; i.decoding = 'async'; i.alt = alt || ''; i.src = src;
    i.onerror = function () { if (i.parentNode) i.parentNode.replaceChild(ph(alt || ''), i); };
    return i;
  }
  function ph(title) {
    var p = el('div', 'ph-poster', title);
    p.style.background = placeholder(title);
    return p;
  }

  // ================================================================== Fokus
  function setFocus(r, i) {
    var old = state.rows[state.r];
    if (old && old.nodes[old.idx]) old.nodes[old.idx].classList.remove('focus');
    state.r = r;
    var row = state.rows[r];
    row.idx = Math.max(0, Math.min(i, row.nodes.length - 1));
    var n = row.nodes[row.idx];
    if (n) n.classList.add('focus');
    scrollRows();
    scrollTrack(row);
    if (row.kind !== 'chips') hero(row.items[row.idx], row.title);
  }

  function scrollRows() {
    var vis = Math.max(1, state.r);
    var target = state.rows[vis];
    $('rows-inner').style.transform = 'translateY(' + (-(target ? target.el.offsetTop : 0)) + 'px)';
    for (var k = 1; k < state.rows.length; k++) state.rows[k].el.classList.toggle('above', k < vis);
  }

  function scrollTrack(row) {
    if (!row || !row.track || !row.nodes.length) return;
    var first = row.nodes[0], anchor = row.nodes[Math.max(0, row.idx - 1)];
    var offset = row.idx <= 1 ? 0 : anchor.offsetLeft - first.offsetLeft;
    var max = Math.max(0, row.track.scrollWidth - row.track.clientWidth);
    row.track.style.transform = 'translateX(' + (-Math.min(offset, max + 40)) + 'px)';
  }

  function move(dr, di) {
    if (state.detail) {
      if (di) {
        var d = state.detail;
        d.nodes[d.idx].classList.remove('focus');
        d.idx = Math.max(0, Math.min(d.nodes.length - 1, d.idx + di));
        d.nodes[d.idx].classList.add('focus');
      }
      return;
    }
    if (dr) {
      var nr = Math.max(0, Math.min(state.rows.length - 1, state.r + dr));
      if (nr !== state.r) setFocus(nr, state.rows[nr].idx);
    } else if (di) {
      setFocus(state.r, state.rows[state.r].idx + di);
    }
  }

  function activate() {
    if (state.detail) { state.detail.nodes[state.detail.idx].click(); return; }
    var row = state.rows[state.r];
    var it = row.items[row.idx];
    if (!it) return;
    if (row.kind === 'chips') return setFilter(it.id);
    if (it.kind === 'app') return launchRef(it.ref, it.label);
    if (it.kind === 'hint') return;
    if (it.kind === 'action') return openLogin();
    if (it.kind === 'video') return playLocal(it);
    if (it.type === 'yt') return playYouTube(it);
    openDetail(it, row.title);
  }

  function setFilter(id) {
    if (state.filter === id) return;
    state.filter = id;
    state.r = 0;
    render(true);
  }

  // ================================================================== Hero
  function heroFromFirstContent() {
    for (var k = FIRST_CONTENT; k < state.rows.length; k++) {
      var it = state.rows[k].items[0];
      if (it && !it.kind) return hero(it, state.rows[k].title);
    }
  }

  function hero(it, rowTitle) {
    clearTimeout(state.heroTimer);
    $('hero-kicker').textContent = rowTitle || '';
    var pills = $('hero-providers'); pills.innerHTML = '';
    if (!it) return;
    if (it.kind === 'app') {
      $('hero-title').textContent = it.label;
      $('hero-meta').textContent = it.sub || 'App';
      $('hero-overview').textContent = 'OK drücken, um ' + (D.appDef(it.ref) || {}).name + ' zu öffnen.';
      state.heroTimer = setTimeout(function () { backdrop(null, it.label, it.color); }, 200);
      return;
    }
    if (it.kind === 'video') {
      $('hero-title').textContent = it.title;
      $('hero-meta').innerHTML = '<span>' + esc(dateDE(it.mtime)) + '</span><span>' + esc(sizeDE(it.size)) + '</span><span>Eigenes Video</span>';
      $('hero-overview').textContent = (it.folder ? 'Ordner: ' + it.folder + '. ' : '') + 'OK drücken, um das Video in VLC abzuspielen.';
      state.heroTimer = setTimeout(function () { backdrop(null, it.folder + it.title); }, 200);
      return;
    }
    if (it.kind === 'hint' || it.kind === 'action') {
      $('hero-title').textContent = it.title;
      $('hero-meta').textContent = '';
      $('hero-overview').textContent = it.text;
      return;
    }
    $('hero-title').textContent = it.title;
    if (it.type === 'yt') {
      $('hero-meta').innerHTML = '<span>' + esc(it.channel) + '</span><span>' + esc(ago(it.published)) + '</span><span>YouTube</span>';
      $('hero-overview').textContent = 'OK drücken, um das Video in der YouTube-App zu starten.';
      state.heroTimer = setTimeout(function () { backdrop(it.thumb.replace('hqdefault', 'maxresdefault'), it.title, null, it.thumb); }, 220);
      return;
    }
    $('hero-meta').innerHTML = metaHtml(it);
    $('hero-overview').textContent = it.overview || '';
    (it.providers || []).forEach(function (pid) {
      var p = D.providerById(pid); if (!p) return;
      var s = el('span', 'pill', p.name); s.style.background = p.color; pills.appendChild(s);
    });
    state.heroTimer = setTimeout(function () { backdrop(it.backdrop, it.title); }, 220);
  }

  function backdrop(url, title, color, fallback) {
    var layers = document.querySelectorAll('.hero-img');
    var next = layers[state.heroLayer ^ 1], cur = layers[state.heroLayer];
    var show = function () { next.classList.add('show'); cur.classList.remove('show'); state.heroLayer ^= 1; };
    if (url) {
      var i = new Image();
      i.onload = function () {
        if (i.naturalWidth < 200 && fallback) return backdrop(fallback, title);
        next.style.backgroundImage = 'url("' + url + '")'; show();
      };
      i.onerror = function () { if (fallback) backdrop(fallback, title); };
      i.src = url;
    } else {
      next.style.backgroundImage = color
        ? 'radial-gradient(circle at 70% 40%, ' + color + ', transparent 70%)'
        : placeholder(title, true);
      show();
    }
  }

  function metaHtml(it) {
    var p = [];
    if (it.rank) p.push('<span class="hot">Platz ' + it.rank + ' in Deutschland (Netflix)</span>');
    else if (it.trend) p.push('<span class="hot">Trend der Woche</span>');
    if (it.year) p.push('<span>' + it.year + '</span>');
    p.push('<span>' + (it.type === 'tv' ? 'Serie' : 'Film') + '</span>');
    if (it.rating) p.push('<span><span class="star">★</span> ' + it.rating.toFixed(1).replace('.', ',') + '</span>');
    return p.join('');
  }

  // ================================================================== Detail
  function openDetail(it, rowTitle) {
    var d = $('detail');
    d.querySelector('.detail-bg').style.backgroundImage = it.backdrop ? 'url("' + it.backdrop + '")' : placeholder(it.title, true);
    $('d-kicker').textContent = rowTitle || '';
    $('d-title').textContent = it.title;
    $('d-meta').innerHTML = metaHtml(it);
    $('d-overview').textContent = it.overview || 'Keine Beschreibung vorhanden.';
    var box = $('d-actions'); box.innerHTML = '';
    var nodes = [];
    C.providers.forEach(function (p) {
      if ((it.providers || []).indexOf(p.id) === -1) return;
      var b = el('div', 'btn');
      b.innerHTML = '<span class="play">▶</span> ' + esc(p.name);
      b.style.background = p.color;
      b.addEventListener('click', function () {
        if (p.id === 'netflix' && it.nfId) openInApp('netflix', 'Netflix', 'https://www.netflix.com/title/' + it.nfId, it);
        else launchRef(p.id, p.name, it);
      });
      box.appendChild(b); nodes.push(b);
    });
    var save = el('div', 'btn ghost');
    var setSave = function () { save.textContent = D.watchlist.has(it.key) ? '★ Gemerkt' : '☆ Merken'; };
    setSave();
    save.addEventListener('click', function () {
      var added = D.watchlist.toggle(it);
      setSave();
      toast(added ? '„' + it.title + '“ steht jetzt in Meine Liste' : 'Aus Meine Liste entfernt');
      state.dirty = true;
    });
    box.appendChild(save); nodes.push(save);
    var back = el('div', 'btn ghost', 'Zurück');
    back.addEventListener('click', function () { closeDetail(); });
    box.appendChild(back); nodes.push(back);
    nodes[0].classList.add('focus');
    state.detail = { item: it, nodes: nodes, idx: 0 };
    d.hidden = false;
  }

  function closeDetail() {
    if (!state.detail) return false;
    state.detail = null;
    $('detail').hidden = true;
    if (state.dirty) { state.dirty = false; render(true); }
    return true;
  }

  // ================================================================== Apps starten
  function pkgFor(ref) {
    if (ref in state.pkgCache) return state.pkgCache[ref];
    var def = D.appDef(ref);
    return (state.pkgCache[ref] = def ? D.resolvePackage(def) : null);
  }

  function launchRef(ref, label, item) {
    var name = (D.appDef(ref) || {}).name || label;
    if (!D.hasNative()) {
      toast('Hier würde jetzt ' + name + ' starten' + (item ? ' („' + item.title + '“)' : '') + '. Das klappt in der App auf dem Fire TV.');
      return;
    }
    var pkg = pkgFor(ref);
    if (!pkg) { toast(name + ' ist auf diesem Fire TV nicht installiert.'); return; }
    if (item) toast(name + ' öffnet – dort nach „' + item.title + '“ suchen');
    if (!HubNative.launch(pkg)) toast(name + ' konnte nicht gestartet werden.');
  }

  function openInApp(ref, name, url, item) {
    if (!D.hasNative()) { toast('Hier würde jetzt „' + item.title + '“ direkt in ' + name + ' starten.'); return; }
    var pkg = pkgFor(ref);
    if (!pkg) { toast(name + ' ist auf diesem Fire TV nicht installiert.'); return; }
    if (!HubNative.openUrl(pkg, url)) launchRef(ref, name, item);
  }

  function playYouTube(it) {
    if (!D.hasNative()) { toast('Hier würde jetzt „' + it.title + '“ in YouTube starten.'); return; }
    var pkg = pkgFor('youtube');
    if (!pkg) { toast('Die YouTube-App ist nicht installiert.'); return; }
    if (!HubNative.openUrl(pkg, 'https://www.youtube.com/watch?v=' + it.vid)) HubNative.launch(pkg);
  }

  // ================================================================== Eigene Videos abspielen
  function playLocal(it) {
    var url = D.local.streamUrl(it.res, it);
    if (!url) { toast('Video konnte nicht vorbereitet werden.'); return; }
    var vlc = (C.localVideos || {}).player || 'org.videolan.vlc';
    if (HubNative.openVideo(vlc, url, it.title)) return;
    toast('VLC ist nicht installiert – bitte „VLC for Fire“ aus dem Appstore laden. Ich versuche einen anderen Player.');
    if (!HubNative.openVideo('', url, it.title)) toast('Kein Player gefunden. Bitte VLC aus dem Appstore installieren.');
  }

  // ================================================================== FRITZ!Box-Anmeldung
  function openLogin() {
    var box = $('login');
    $('l-user').value = D.local.user() || '';
    $('l-pass').value = '';
    $('l-msg').textContent = state.local.msg || '';
    var nodes = [$('l-user'), $('l-pass'), $('l-save'), $('l-cancel')];
    nodes.forEach(function (n) { n.classList.remove('focus'); });
    state.login = { nodes: nodes, idx: 0 };
    nodes[0].classList.add('focus');
    box.hidden = false;
  }
  function closeLogin() {
    if (!state.login) return false;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.login = null;
    $('login').hidden = true;
    return true;
  }
  function loginMove(d) {
    var L = state.login;
    if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
    L.nodes[L.idx].classList.remove('focus');
    L.idx = Math.max(0, Math.min(L.nodes.length - 1, L.idx + d));
    L.nodes[L.idx].classList.add('focus');
  }
  function loginEnter() {
    var n = state.login.nodes[state.login.idx];
    if (n.tagName === 'INPUT') {
      if (document.activeElement === n) { loginMove(1); return; }
      n.focus();               // öffnet die Bildschirmtastatur
      return;
    }
    n.click();
  }
  function saveLogin() {
    var u = $('l-user').value.trim(), pw = $('l-pass').value;
    if (!u) { $('l-msg').textContent = 'Bitte einen Benutzernamen eingeben.'; return; }
    D.local.setLogin(u, pw);
    closeLogin();
    state.local = { status: 'loading', data: null };
    render(true);
    loadLocal();
  }
  function loginKey(e) {
    var k = e.key, c = e.keyCode;
    var inInput = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (k === 'ArrowUp' || c === 38) { loginMove(-1); e.preventDefault(); }
    else if (k === 'ArrowDown' || c === 40) { loginMove(1); e.preventDefault(); }
    else if (!inInput && (k === 'ArrowLeft' || c === 37)) { loginMove(-1); e.preventDefault(); }
    else if (!inInput && (k === 'ArrowRight' || c === 39)) { loginMove(1); e.preventDefault(); }
    else if (k === 'Enter' || c === 13 || c === 23) { loginEnter(); e.preventDefault(); }
    else if (!inInput && (k === 'Escape' || k === 'Backspace' || c === 27 || c === 8)) { closeLogin(); e.preventDefault(); }
  }

  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  // ================================================================== Eingabe
  // Zurück-Taste (aus der App aufgerufen): true = erledigt, false = App verlassen
  window.hubBack = function () {
    if (closeLogin()) return true;
    if (closeDetail()) return true;
    if (state.r !== FIRST_CONTENT && state.rows.length > FIRST_CONTENT) { setFocus(FIRST_CONTENT, 0); return true; }
    return false;
  };
  // App kommt wieder in den Vordergrund
  window.hubResume = function () {
    if (state.local.status === 'ok' || state.local.status === 'error') loadLocal();
    if (state.data && state.data.generated && !D.isFresh(state.data)) refresh(false);
  };

  document.addEventListener('keydown', function (e) {
    if (state.login) return loginKey(e);
    var k = e.key, c = e.keyCode, handled = true;
    if (k === 'ArrowUp' || c === 38) move(-1, 0);
    else if (k === 'ArrowDown' || c === 40) move(1, 0);
    else if (k === 'ArrowLeft' || c === 37) move(0, -1);
    else if (k === 'ArrowRight' || c === 39) move(0, 1);
    else if (k === 'Enter' || c === 13 || c === 23) activate();
    else if (k === 'Escape' || k === 'Backspace' || c === 27 || c === 8) handled = window.hubBack();
    else handled = false;
    if (handled) e.preventDefault();
  });

  var wheelLock = 0;
  document.addEventListener('wheel', function (e) {
    if (state.detail || Date.now() - wheelLock < 250) return;
    wheelLock = Date.now();
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) move(e.deltaY > 0 ? 1 : -1, 0);
    else move(0, e.deltaX > 0 ? 1 : -1);
  }, { passive: true });

  // ================================================================== Hilfen
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function indexOfId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function placeholder(title, wide) {
    var h = hash(title || '') % 360;
    return 'linear-gradient(' + (wide ? '120deg' : '160deg') + ', hsl(' + h + ',55%,' + (wide ? 30 : 40) + '%), hsl(' + ((h + 50) % 360) + ',60%,' + (wide ? 12 : 18) + '%))';
  }
  function shade(hex) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgb(' + Math.round(((n >> 16) & 255) * .55) + ',' + Math.round(((n >> 8) & 255) * .55) + ',' + Math.round((n & 255) * .55) + ')';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function dateDE(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear();
  }
  function sizeDE(b) {
    if (!b) return '';
    return b > 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.round(b / 1e6) + ' MB';
  }
  function hhmm(d) { return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function ago(iso) {
    var t = Date.parse(iso); if (!t) return '';
    var h = Math.round((Date.now() - t) / 3600000);
    if (h < 1) return 'gerade eben';
    if (h < 24) return 'vor ' + h + ' Std.';
    var d = Math.round(h / 24);
    return d === 1 ? 'gestern' : 'vor ' + d + ' Tagen';
  }

  $('l-save').addEventListener('click', saveLogin);
  $('l-cancel').addEventListener('click', closeLogin);

  function tick() { $('clock').textContent = hhmm(new Date()); }
  tick(); setInterval(tick, 15000);
  setInterval(function () { if (!state.detail) window.hubResume(); }, 30 * 60 * 1000);
  window.addEventListener('resize', function () { scrollRows(); scrollTrack(state.rows[state.r]); });

  start();
})();
