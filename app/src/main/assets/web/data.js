/* Streaming-Hub – Daten: TMDB, YouTube, Merkliste, App-Erkennung */
window.HubData = (function () {
  'use strict';
  var C = window.HUB_CONFIG;
  var KEY = (window.HUB_KEY || '').trim();
  var IMG = 'https://image.tmdb.org/t/p/';
  var CACHE_KEY = 'hub-data-v1';
  var WATCH_KEY = 'hub-watchlist-v1';
  var YTID_KEY = 'hub-yt-ids-v1';

  // ------------------------------------------------------------ Speicher
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // ------------------------------------------------------------ HTTP (nativ in der App, sonst fetch)
  var pending = {}, seq = 0;
  window.__hubResp = function (id, status, body) {
    var cb = pending[id];
    if (!cb) return;
    delete pending[id];
    cb(status, body);
  };
  function http(url, headers) {
    if (window.HubNative && typeof HubNative.fetch === 'function') {
      return new Promise(function (resolve, reject) {
        var id = 'r' + (++seq);
        pending[id] = function (status, body) {
          if (status >= 200 && status < 300) resolve(body); else reject(new Error('HTTP ' + status));
        };
        HubNative.fetch(id, url, JSON.stringify(headers || {}));
      });
    }
    return fetch(url, { headers: headers || {} }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
  }
  function qs(o) {
    return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&');
  }
  function tmdb(path, params) {
    var p = Object.assign({ language: C.language }, params);
    var h = { Accept: 'application/json' };
    if (KEY.length > 40) h.Authorization = 'Bearer ' + KEY; else p.api_key = KEY;
    return http('https://api.themoviedb.org/3' + path + '?' + qs(p), h).then(JSON.parse);
  }

  // Aufgaben mit begrenzter Parallelität ausführen; Fehler => null
  function pool(tasks, limit, onStep) {
    return new Promise(function (resolve) {
      var results = new Array(tasks.length), next = 0, done = 0;
      if (!tasks.length) return resolve(results);
      function run() {
        if (next >= tasks.length) return;
        var i = next++;
        tasks[i]().then(function (r) { results[i] = r; }, function () { results[i] = null; }).then(function () {
          done++;
          if (onStep) onStep(done, tasks.length);
          if (done === tasks.length) resolve(results); else run();
        });
      }
      for (var k = 0; k < Math.min(limit, tasks.length); k++) run();
    });
  }

  function providerById(id) {
    for (var i = 0; i < C.providers.length; i++) if (C.providers[i].id === id) return C.providers[i];
    return null;
  }

  function adapt(params, type) {
    var out = {};
    Object.keys(params || {}).forEach(function (k) {
      var v = params[k];
      if (typeof v === 'string' && /^[+-]\d+days?$/.test(v)) {
        var d = new Date(Date.now() + parseInt(v, 10) * 86400000);
        v = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
      }
      if (type === 'tv') {
        if (k === 'primary_release_date.gte') k = 'first_air_date.gte';
        if (k === 'primary_release_date.lte') k = 'first_air_date.lte';
        if (k.indexOf('certification') === 0) return; // gibt es für Serien nicht
      }
      out[k] = v;
    });
    return out;
  }

  function normalize(r, type) {
    var date = type === 'movie' ? r.release_date : r.first_air_date;
    return {
      key: type + ':' + r.id,
      id: r.id,
      type: type,
      title: type === 'movie' ? r.title : r.name,
      year: date ? parseInt(date.slice(0, 4), 10) : null,
      overview: r.overview || '',
      rating: Math.round((r.vote_average || 0) * 10) / 10,
      popularity: r.popularity || 0,
      poster: r.poster_path ? IMG + 'w342' + r.poster_path : null,
      backdrop: r.backdrop_path ? IMG + 'w1280' + r.backdrop_path : null,
      genres: r.genre_ids || [],
      providers: []
    };
  }

  // ------------------------------------------------------------ Trends der Woche (nur auf deinen Diensten)
  var TREND_PAGES = 4;
  function ownProviderMap() {
    var m = {};
    C.providers.forEach(function (p) { (p.tmdb || []).forEach(function (id) { m[id] = p.id; }); });
    return m;
  }
  function buildTrending(type) {
    var own = ownProviderMap(), pages = [];
    for (var i = 1; i <= TREND_PAGES; i++) pages.push(i);
    return Promise.all(pages.map(function (pg) {
      return tmdb('/trending/' + type + '/week', { page: pg }).catch(function () { return { results: [] }; });
    })).then(function (res) {
      var raw = [];
      res.forEach(function (r) { raw = raw.concat(r.results || []); });
      raw = raw.filter(function (r) { return r.poster_path; });
      return pool(raw.map(function (r) {
        return function () { return tmdb('/' + type + '/' + r.id + '/watch/providers', {}); };
      }), 8).then(function (wps) {
        var out = [];
        raw.forEach(function (r, idx) {
          var de = wps[idx] && wps[idx].results && wps[idx].results[C.region];
          if (!de) return;
          var provs = [];
          ['flatrate', 'free', 'ads'].forEach(function (kind) {
            (de[kind] || []).forEach(function (p) {
              var mine = own[p.provider_id];
              if (mine && provs.indexOf(mine) === -1) provs.push(mine);
            });
          });
          if (!provs.length) return;
          var it = normalize(r, type);
          it.providers = provs.sort(function (a, b) { return provIndex(a) - provIndex(b); });
          it.trend = true;
          out.push(it);
        });
        return out;
      });
    });
  }
  // passt ein Titel zum Genre-Filter einer Kategorie? "80|53" = eins davon, "10402,99" = alle
  function genreMatch(spec, genres) {
    if (!spec) return false;
    if (String(spec).indexOf(',') !== -1) {
      return String(spec).split(',').every(function (g) { return genres.indexOf(parseInt(g, 10)) !== -1; });
    }
    return String(spec).split('|').some(function (g) { return genres.indexOf(parseInt(g, 10)) !== -1; });
  }

  // ------------------------------------------------------------ Netflix Top 10 Deutschland (offizielle Wochencharts)
  function parseNetflixTop10(html, type) {
    var re = /"category":"([A-Z_]+)","weeklyRank":(\d+),[^}]*?"videoId":(\d+)\}/g, m, out = [], seen = {};
    while ((m = re.exec(html))) {
      var rank = parseInt(m[2], 10), vid = m[3];
      var tail = html.slice(m.index, m.index + 5000);
      var titles = [], tm, tre = /"title":"((?:[^"\\]|\\.){1,120})"/g;
      while ((tm = tre.exec(tail)) && titles.length < 3) titles.push(tm[1].replace(/\\(.)/g, '$1'));
      if (!titles.length) continue;
      var title = titles[0];
      if (type === 'tv') title = title.replace(/: (Season|Staffel|Limited Series|Teil|Part|Volume|Vol\.).*$/i, '');
      var key = title.toLowerCase();
      if (seen[key]) continue;           // Staffeln derselben Serie nur einmal
      seen[key] = 1;
      out.push({ rank: rank, title: title, nfId: vid });
    }
    out.sort(function (a, b) { return a.rank - b.rank; });
    return out.slice(0, 10);
  }
  function buildNetflixTop10(type) {
    var url = 'https://www.netflix.com/tudum/top10/' + (C.netflixTop10Country || 'germany') + (type === 'tv' ? '/tv' : '');
    return http(url, { 'Accept-Language': 'de-DE,de;q=0.9' }).then(function (html) {
      var list = parseNetflixTop10(html, type);
      var nfIds = (providerById('netflix') || {}).tmdb || [8];
      var norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, ''); };
      return Promise.all(list.map(function (e) {
        // Kandidaten suchen, dann den nehmen, der wirklich bei Netflix in Deutschland läuft
        return tmdb('/search/' + type, { query: e.title, language: 'en-US' }).then(function (r) {
          var cands = (r.results || []).filter(function (x) { return x.poster_path; }).slice(0, 6);
          return Promise.all(cands.map(function (c) {
            return tmdb('/' + type + '/' + c.id + '/watch/providers', {}).then(function (w) {
              var de = (w.results || {})[C.region] || {};
              var list2 = [].concat(de.flatrate || [], de.free || [], de.ads || []);
              return list2.some(function (p) { return nfIds.indexOf(p.provider_id) !== -1; });
            }).catch(function () { return false; });
          })).then(function (onNetflix) {
            var scored = cands.map(function (c, i) {
              var date = c.release_date || c.first_air_date || '0000';
              var exact = [c.title, c.original_title, c.name, c.original_name].some(function (t) { return norm(t) === norm(e.title); });
              return { c: c, score: (onNetflix[i] ? 1000 : 0) + (exact ? 100 : 0) + parseInt(date.slice(0, 4), 10) / 100 - i };
            }).sort(function (a, b) { return b.score - a.score; });
            if (!scored.length || scored[0].score < 1000) return null;   // nicht sicher zugeordnet: weglassen
            return tmdb('/' + type + '/' + scored[0].c.id, {}).then(function (det) {
              det.genre_ids = (det.genres || []).map(function (g) { return g.id; });
              var it = normalize(det, type);
              it.providers = ['netflix'];
              it.rank = e.rank;
              it.nfId = e.nfId;
              it.chart = 'Netflix Top 10 Deutschland';
              return it;
            });
          });
        }).catch(function () { return null; });
      }));
    }).then(function (items) { return items.filter(Boolean); })
      .catch(function () { return []; });
  }

  // ------------------------------------------------------------ TMDB-Kategorien
  function buildTmdb(onProgress, trends) {
    var reqs = [];
    C.categories.forEach(function (cat) {
      if (cat.kind && cat.kind !== 'tmdb') return;
      var types = cat.type === 'mixed' ? ['movie', 'tv'] : [cat.type];
      var queries = cat.queries || [{}];
      var provs = cat.providers || C.providers.map(function (p) { return p.id; });
      types.forEach(function (t) {
        queries.forEach(function (q) {
          provs.forEach(function (pid) {
            var prov = providerById(pid);
            if (!prov || !prov.tmdb || !prov.tmdb.length) return;
            var params = Object.assign({
              watch_region: C.region,
              with_watch_providers: prov.tmdb.join('|'),
              with_watch_monetization_types: 'flatrate|free|ads',
              sort_by: cat.sort || 'popularity.desc',
              include_adult: 'false',
              page: 1
            }, adapt(cat.params, t), t === 'tv' ? adapt(cat.tvParams, t) : {}, adapt(q, t));
            reqs.push({ cat: cat, type: t, pid: pid, path: '/discover/' + t, params: params });
          });
        });
      });
    });

    return pool(reqs.map(function (r) { return function () { return tmdb(r.path, r.params); }; }), 8, onProgress)
      .then(function (results) {
        var failed = results.filter(function (r) { return !r; }).length;
        if (failed === results.length && results.length) throw new Error('TMDB nicht erreichbar');
        var cats = {};
        reqs.forEach(function (r, i) {
          var res = results[i];
          if (!res) return;
          var bucket = cats[r.cat.id] || (cats[r.cat.id] = {});
          (res.results || []).forEach(function (raw) {
            var it = normalize(raw, r.type);
            if (!it.poster) return;
            var have = bucket[it.key];
            if (!have) { have = bucket[it.key] = it; }
            if (have.providers.indexOf(r.pid) === -1) have.providers.push(r.pid);
          });
        });
        C.categories.forEach(function (cat) {
          var kind = cat.kind || 'tmdb';
          var types = cat.type === 'mixed' ? ['movie', 'tv'] : [cat.type];
          var provFilter = cat.providers || null;
          var okProv = function (it) {
            return !provFilter || it.providers.some(function (p) { return provFilter.indexOf(p) !== -1; });
          };
          if (kind === 'trending') {
            var tl = [], seenT = {};
            types.forEach(function (t) {
              (trends['nf_' + t] || []).filter(okProv).forEach(function (it) { if (!seenT[it.key]) { seenT[it.key] = 1; tl.push(it); } });
            });
            types.forEach(function (t) {
              (trends[t] || []).filter(okProv).forEach(function (it) {
                var have = null;
                for (var q = 0; q < tl.length; q++) if (tl[q].key === it.key) have = tl[q];
                if (have) {            // steht schon in den Deutschland-Charts: Anbieter ergänzen
                  it.providers.forEach(function (p) { if (have.providers.indexOf(p) === -1) have.providers.push(p); });
                  have.providers.sort(function (a, b) { return provIndex(a) - provIndex(b); });
                  return;
                }
                if (!seenT[it.key]) { seenT[it.key] = 1; tl.push(it); }
              });
            });
            cats[cat.id] = tl.slice(0, C.perRow);
            return;
          }
          if (kind !== 'tmdb' || !cats[cat.id]) return;
          var byRating = (cat.sort || '').indexOf('vote_average') === 0;
          var list = Object.keys(cats[cat.id]).map(function (k) { return cats[cat.id][k]; });
          list.sort(function (a, b) { return byRating ? b.rating - a.rating : b.popularity - a.popularity; });
          list.forEach(function (it) {
            it.providers.sort(function (a, b) { return provIndex(a) - provIndex(b); });
          });
          // Genre-Reihen: was diese Woche im Trend ist, kommt nach vorne
          if (!byRating && !cat.queries && cat.boostTrends !== false) {
            var front = [], seen = {};
            types.forEach(function (t) {
              var spec = (t === 'tv' && cat.tvParams && cat.tvParams.with_genres) || (cat.params && cat.params.with_genres);
              if (!spec) return;
              (trends[t] || []).forEach(function (it) {
                if (genreMatch(spec, it.genres) && okProv(it) && !seen[it.key]) { seen[it.key] = 1; front.push(it); }
              });
            });
            front.sort(function (a, b) { return b.popularity - a.popularity; });
            list = front.concat(list.filter(function (it) { return !seen[it.key]; }));
          }
          cats[cat.id] = list.slice(0, C.perRow);
        });
        return cats;
      });
  }
  function provIndex(id) {
    for (var i = 0; i < C.providers.length; i++) if (C.providers[i].id === id) return i;
    return 99;
  }

  // ------------------------------------------------------------ YouTube
  function resolveChannel(ch) {
    ch = String(ch).trim();
    if (/^UC[\w-]{22}$/.test(ch)) return Promise.resolve(ch);
    var map = lsGet(YTID_KEY) || {};
    if (map[ch]) return Promise.resolve(map[ch]);
    var handle = ch.charAt(0) === '@' ? ch : '@' + ch;
    return http('https://www.youtube.com/' + encodeURIComponent(handle).replace('%40', '@'),
      { Cookie: 'SOCS=CAI; CONSENT=YES+1', 'Accept-Language': 'de-DE,de;q=0.9' })
      .then(function (html) {
        var m = html.match(/"externalId":"(UC[\w-]{22})"/) ||
                html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) ||
                html.match(/"channelId":"(UC[\w-]{22})"/);
        if (!m) throw new Error('Kanal nicht gefunden: ' + ch);
        map = lsGet(YTID_KEY) || {};
        map[ch] = m[1];
        lsSet(YTID_KEY, map);
        return m[1];
      });
  }
  function parseFeed(xml, perChannel) {
    var doc = new DOMParser().parseFromString(xml, 'text/xml');
    var NS = 'http://www.youtube.com/xml/schemas/2015';
    var channel = (doc.getElementsByTagName('title')[0] || {}).textContent || '';
    var out = [];
    var entries = doc.getElementsByTagName('entry');
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      var vidEl = e.getElementsByTagNameNS(NS, 'videoId')[0];
      if (!vidEl) continue;
      var link = e.getElementsByTagName('link')[0];
      var href = link ? link.getAttribute('href') || '' : '';
      if (href.indexOf('/shorts/') !== -1) continue; // keine Shorts
      var vid = vidEl.textContent;
      out.push({
        key: 'yt:' + vid,
        type: 'yt',
        vid: vid,
        title: (e.getElementsByTagName('title')[0] || {}).textContent || '',
        channel: channel,
        published: (e.getElementsByTagName('published')[0] || {}).textContent || '',
        thumb: 'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg',
        overview: '',
        providers: ['youtube']
      });
    }
    return out.slice(0, perChannel || 4); // neueste pro Kanal
  }
  function buildYouTubeRow(chans, perChannel) {
    if (!chans || !chans.length) return Promise.resolve([]);
    return pool(chans.map(function (ch) {
      return function () {
        return resolveChannel(ch).then(function (id) {
          return http('https://www.youtube.com/feeds/videos.xml?channel_id=' + id);
        }).then(function (xml) { return parseFeed(xml, perChannel); });
      };
    }), 4).then(function (lists) {
      var all = [], ok = 0;
      lists.forEach(function (l) { if (l) { ok++; all = all.concat(l); } });
      if (!ok) throw new Error('YouTube nicht erreichbar');
      all.sort(function (a, b) { return a.published < b.published ? 1 : -1; });
      return all.slice(0, C.perRow);
    });
  }
  // Alle YouTube-Reihen: {kategorieId: [videos]}; Fehler => alte Daten behalten
  function buildYouTube(old) {
    var cats = C.categories.filter(function (c) { return c.kind === 'youtube'; });
    return Promise.all(cats.map(function (c) {
      return buildYouTubeRow(c.channels || C.youtubeChannels, c.perChannel)
        .catch(function () { return (old && old[c.id]) || []; });
    })).then(function (rows) {
      var out = {};
      cats.forEach(function (c, i) { out[c.id] = rows[i]; });
      return out;
    });
  }

  // ------------------------------------------------------------ Eigene Videos (FRITZ!Box)
  var LOCAL_KEY = 'hub-local-v1';
  function prefGet(k) {
    if (window.HubNative && HubNative.prefGet) return HubNative.prefGet(k) || '';
    try { return localStorage.getItem('pref-' + k) || ''; } catch (e) { return ''; }
  }
  function prefSet(k, v) {
    if (window.HubNative && HubNative.prefSet) return HubNative.prefSet(k, v);
    try { localStorage.setItem('pref-' + k, v); } catch (e) {}
  }
  function smbList(host, user, pass, share, base, depth) {
    return new Promise(function (resolve, reject) {
      var id = 's' + (++seq);
      pending[id] = function (status, body) {
        if (status === 200) { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } }
        else { var err = new Error(body); err.status = status; reject(err); }
      };
      HubNative.smbList(id, host, user, pass, share, base, depth);
    });
  }
  var local = {
    available: function () { return !!(window.HubNative && HubNative.smbList); },
    hasLogin: function () { return !!prefGet('smb-user'); },
    user: function () { return prefGet('smb-user'); },
    setLogin: function (user, pass) { prefSet('smb-user', user); prefSet('smb-pass', pass); prefSet('smb-loc', ''); },
    cached: function () { return lsGet(LOCAL_KEY); },
    // {share, base, items:[{rel,name,size,mtime}]} ; Fehler: status 401 (Anmeldung), 404 (Ordner nicht gefunden), 0 (nicht erreichbar)
    load: function () {
      var cfg = C.localVideos || {};
      var user = prefGet('smb-user'), pass = prefGet('smb-pass');
      var locs = (cfg.locations || []).slice();
      var remembered = prefGet('smb-loc');
      if (remembered) { try { locs.unshift(JSON.parse(remembered)); } catch (e) {} }
      var i = 0, lastErr = null;
      function next() {
        if (i >= locs.length) return Promise.reject(lastErr || new Error('Kein Ordner gefunden'));
        var l = locs[i++];
        return smbList(cfg.host, user, pass, l.share, l.path, cfg.depth || 3).then(function (res) {
          prefSet('smb-loc', JSON.stringify(l));
          lsSet(LOCAL_KEY, res);
          return res;
        }, function (err) {
          lastErr = err;
          if (err.status === 401) throw err;   // falsche Anmeldung: nicht weiter probieren
          return next();
        });
      }
      return next();
    },
    streamUrl: function (res, item) {
      return HubNative.smbStream(res.share, res.base.replace(/\/$/, '') + '/' + item.rel);
    }
  };

  // ------------------------------------------------------------ Laden mit Cache
  function configStamp() {
    var s = JSON.stringify({ c: C.categories, p: C.providers.map(function (p) { return p.tmdb; }), y: C.youtubeChannels, r: C.region, l: C.language, n: C.perRow });
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h;
  }

  function cached() {
    var c = lsGet(CACHE_KEY);
    if (!c || c.stamp !== configStamp()) return null;
    return c;
  }
  function isFresh(c) { return c && (Date.now() - c.generated) < C.cacheHours * 3600 * 1000; }

  function load(onProgress) {
    if (!KEY) return Promise.reject(new Error('no_key'));
    var old = lsGet(CACHE_KEY);
    var oldYt = old && old.yt && !Array.isArray(old.yt) ? old.yt : null;
    var trendsP = Promise.all([buildTrending('movie'), buildTrending('tv'), buildNetflixTop10('movie'), buildNetflixTop10('tv')])
      .then(function (r) { return { movie: r[0], tv: r[1], nf_movie: r[2], nf_tv: r[3] }; })
      .catch(function () { return { movie: [], tv: [], nf_movie: [], nf_tv: [] }; });
    return Promise.all([
      trendsP.then(function (tr) { return buildTmdb(onProgress, tr); }),
      buildYouTube(oldYt)
    ]).then(function (r) {
      var data = { stamp: configStamp(), generated: Date.now(), cats: r[0], yt: r[1] };
      lsSet(CACHE_KEY, data);
      return data;
    });
  }

  // ------------------------------------------------------------ Merkliste
  var watchlist = {
    all: function () { return lsGet(WATCH_KEY) || []; },
    has: function (key) { return watchlist.all().some(function (i) { return i.key === key; }); },
    toggle: function (item) {
      var list = watchlist.all();
      var idx = -1;
      list.forEach(function (i, n) { if (i.key === item.key) idx = n; });
      if (idx >= 0) list.splice(idx, 1);
      else list.unshift(item);
      lsSet(WATCH_KEY, list);
      return idx < 0;
    }
  };

  // ------------------------------------------------------------ Apps auf dem Fire TV finden
  var installed = null;
  function installedApps() {
    if (installed) return installed;
    installed = [];
    if (window.HubNative && typeof HubNative.apps === 'function') {
      try { installed = JSON.parse(HubNative.apps()); } catch (e) { installed = []; }
    }
    return installed;
  }
  function resolvePackage(def) {
    var apps = installedApps();
    var patterns = def.app || [];
    for (var i = 0; i < patterns.length; i++) {
      for (var j = 0; j < apps.length; j++) {
        if (patterns[i].test(apps[j].label)) return apps[j].pkg;
      }
    }
    if (def.pkg) {
      for (var k = 0; k < apps.length; k++) if (apps[k].pkg === def.pkg) return def.pkg;
      if (!apps.length) return def.pkg; // ohne Liste: Ersatzname versuchen
    }
    return null;
  }
  function appDef(id) {
    var all = C.providers.concat(C.extraApps || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  return {
    load: load,
    cached: cached,
    isFresh: isFresh,
    watchlist: watchlist,
    local: local,
    appDef: appDef,
    resolvePackage: resolvePackage,
    providerById: providerById,
    hasNative: function () { return !!window.HubNative; }
  };
})();
