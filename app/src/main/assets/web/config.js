/*
 * Streaming-Hub – Einstellungen
 * Dienste, App-Kacheln und Kategorien. Nach Änderungen neu bauen (GitHub macht das automatisch).
 */
window.HUB_CONFIG = {
  region: 'DE',
  language: 'de-DE',
  cacheHours: 6,      // so oft werden die Listen neu geladen
  perRow: 30,         // Titel pro Reihe
  netflixTop10Country: 'germany',

  // Eigene Videos auf der FRITZ!Box (Wiedergabe mit VLC).
  // Die App probiert die Orte der Reihe nach und merkt sich den, der funktioniert.
  localVideos: {
    host: 'fritz.box',
    locations: [
      { share: 'FRITZ.NAS',   path: 'Extreme_SSD/Videos' },
      { share: 'Extreme_SSD', path: 'Videos' },
      { share: 'FRITZ.NAS',   path: 'Videos' }
    ],
    depth: 3,                    // so tief werden Unterordner durchsucht
    player: 'org.videolan.vlc'   // VLC für Fire TV
  },

  /*
   * Deine Dienste. tmdb = Anbieter-IDs bei TMDB (nur Abo-/Gratis-Inhalte, keine Amazon Channels,
   * kein ARD Plus, kein Joyn Plus, kein Magenta TV+).
   * app = so wird die App auf dem Fire TV erkannt (Name), pkg = Ersatz-Paketname.
   */
  providers: [
    { id: 'netflix', name: 'Netflix',     tmdb: [8, 1796, 175],   app: [/^netflix$/i, /netflix/i],                pkg: 'com.netflix.ninja',     color: '#e50914' },
    { id: 'prime',   name: 'Prime Video', tmdb: [9, 2100, 613],   app: [/^prime video/i, /amazon prime/i],        pkg: 'com.amazon.firebat',    color: '#1a98ff' },
    { id: 'disney',  name: 'Disney+',     tmdb: [337],            app: [/^disney/i],                              pkg: 'com.disney.disneyplus', color: '#1f4fd8' },
    { id: 'magenta', name: 'MagentaTV',   tmdb: [178],            app: [/^magenta ?tv/i, /magenta/i],             pkg: '',                      color: '#e20074' },
    { id: 'rtl',     name: 'RTL+',        tmdb: [2750],           app: [/^rtl ?\+/i, /^rtl ?plus/i, /^rtl/i],     pkg: '',                      color: '#e8173f' },
    { id: 'joyn',    name: 'Joyn',        tmdb: [304],            app: [/^joyn/i],                                pkg: '',                      color: '#7c3aed' },
    { id: 'ard',     name: 'ARD',         tmdb: [219, 2081, 2103], app: [/^ard ?mediathek/i, /^ard$/i],           pkg: '',                      color: '#0b3e8c' },
    { id: 'zdf',     name: 'ZDF',         tmdb: [537, 2211],      app: [/^zdf ?mediathek/i, /^zdf$/i, /^zdf(?!tivi)/i], pkg: '',                color: '#fa7d19' },
    { id: 'arte',    name: 'Arte',        tmdb: [234],            app: [/^arte/i],                                pkg: '',                      color: '#e0592a' }
  ],

  // Zusätzliche App-Kacheln ohne Filmdaten
  extraApps: [
    { id: 'livetv',    name: 'Live-TV',    sub: 'MagentaTV', app: [/^magenta ?tv/i, /magenta/i], pkg: '',                          color: '#e20074' },
    { id: 'youtube',   name: 'YouTube',    app: [/^youtube$/i],                                  pkg: 'com.amazon.firetv.youtube', color: '#ff0033' },
    { id: 'spotify',   name: 'Spotify',    app: [/^spotify/i],                                   pkg: 'com.spotify.tv.android',    color: '#1db954' },
    { id: 'ardsounds', name: 'ARD Sounds', app: [/^ard ?sounds/i, /^ard ?audiothek/i],           pkg: '',                          color: '#00a0d2' }
  ],

  // Reihe ganz oben: diese Apps in dieser Reihenfolge
  appsRow: ['livetv', 'netflix', 'prime', 'disney', 'magenta', 'rtl', 'joyn', 'ard', 'zdf', 'arte', 'youtube', 'spotify', 'ardsounds'],

  /*
   * YouTube: Kanäle als @Handle (z. B. '@MrBeast') oder Kanal-ID (UC…).
   * Die Reihe zeigt die neuesten Videos dieser Kanäle.
   */
  youtubeChannels: [
    'UCnXFGVa7VEoiM2Adftm_Hug', // Manhunt
    'UCgtSvNC_EEUzM1Z3QPtMeCA', // Nico
    'UCnDquwyoD2AJwGXym_vezHg', // Fabio Schäfer
    'UCHzJ7s9HeHWrkTh8zeCnw0g', // DLTLLY battlerap culture
    'UCK4v1FAAf8hDAjFnXnvxN7w', // Future of Battlerap
    'UCIt0MRgpw0o1C3SAu_qg8ug', // Roofless Cat
    'UCM1jNA8DM90LE4ywxBe8RmA', // Spiel und Zeug
    'UCxkM67T_Iele-mRVUiBkRqg', // Jet Lag: The Game
    'UCiU--5PKQOMdfMTG7dTKc7g', // simon42
    'UCgznFN-MxZn3csINqhf5tlw', // HOBSCOTCH
    'UCt3pGaMM9F40McD-SnAym0g', // Liebscher & Bracht
    'UC4Aa1W8WyT5tfu8W53P8tjg', // Anke is Awesome
    'UCFf0U_H-veo_qE_4UJ09SLw', // einfachphil
    'UC5PjH8IOMexcB7d8S3IiJPw', // Timbertime DIY
    'UCQtsd17U8NOM1VRI8oxdwiQ', // CHECKER WELT
    'UCQFcejQsRP4U5iCkotJozsA', // Verband Wohneigentum NRW
    'UCrVLgIniVg6jW38uVqDRIiQ', // Everything Smart Home
    'UC5GRnOZTvP7cvmCVQQnjiBQ', // Marvins Zweitkanal
    'UC2nduv9CPRtix1Vr059w_Fg', // HORNBACH
    'UCSGqLvjSwZmb84DCsiZ4rrw', // Yoga Studio Fox
    'UCjtvPAkH4VGuiYjqJ0hAyhA', // NFL Game Pass
    'UCNOa1BrVMqRnHZrw-5HRHJg', // Hausbau Helden
    'UCUZjMbVjSEh2s04uFKXZCtQ', // Fertighausexperte
    'UCekWoCJRRqyJUsziFP5571w', // Sweet Paper (Origami)
    'UC_NBsrjhF2Ix7_Uc7LOcoBA'  // Neue Wege
  ],

  /*
   * Kategorien in dieser Reihenfolge.
   * kind: tmdb (Standard), trending (Trends der Woche), watchlist (Meine Liste), youtube, apps (Kacheln), local (Eigene Videos)
   * Genre-Reihen zeigen zuerst, was in diesem Genre gerade im Trend ist (abschalten: boostTrends: false)
   * type: movie | tv | mixed     sort: popularity.desc | vote_average.desc
   * params: TMDB-Filter; tvParams: abweichend für Serien; queries: mehrere Abfragen zusammenführen
   */
  categories: [
    // Gerade beliebt: zuerst die offiziellen Netflix-Top-10 für Deutschland (Platz 1–10),
    // danach die weltweiten Trends der Woche bei deinen anderen Diensten
    { id: 'trend-m',  title: 'Gerade beliebt – Filme',      kind: 'trending', type: 'movie' },
    { id: 'trend-s',  title: 'Gerade beliebt – Serien',     kind: 'trending', type: 'tv' },
    // Deutsche Produktionen der letzten Jahre, nach Beliebtheit
    { id: 'de',       title: 'Aus Deutschland',             type: 'mixed', boostTrends: false,
      params: { with_origin_country: 'DE', 'primary_release_date.gte': '-1095days' } },
    { id: 'krimi-m',  title: 'Krimis & Thriller – Filme',   type: 'movie', params: { with_genres: '80|53' } },
    { id: 'krimi-s',  title: 'Krimis & Thriller – Serien',  type: 'tv',    params: { with_genres: '80|9648' } },
    { id: 'kids-m',   title: 'Kinder & Familie – Filme',    type: 'movie', params: { with_genres: '10751', certification_country: 'DE', 'certification.lte': '12' } },
    { id: 'kids-s',   title: 'Kinder & Familie – Serien',   type: 'tv',    params: { with_genres: '10762|10751' } },
    { id: 'doku',     title: 'Dokumentationen',             type: 'mixed', params: { with_genres: '99' } },
    { id: 'sport',    title: 'Live-TV & Sport',             kind: 'apps',
      apps: [
        { ref: 'livetv', label: 'Live-TV',     sub: 'MagentaTV' },
        { ref: 'ard',    label: 'Sportschau',  sub: 'ARD Mediathek' },
        { ref: 'zdf',    label: 'Sport',       sub: 'ZDFmediathek' },
        { ref: 'rtl',    label: 'Sport',       sub: 'RTL+' },
        { ref: 'joyn',   label: 'Live',        sub: 'Joyn' },
        { ref: 'prime',  label: 'Sport',       sub: 'Prime Video' }
      ] },
    { id: 'youtube',  title: 'YouTube – Meine Abos',        kind: 'youtube' },
    // Kanäle, die YouTube auf der Startseite empfohlen hat (Stand 16.12.2026)
    { id: 'yt-neu',   title: 'YouTube – Entdecken',         kind: 'youtube', perChannel: 2, channels: [
        'UCR6rlhEgsQPa9laWNaBWubw', // HuntYourLimit
        'UCX6OQ3DkcsbYNE6H8uQQuVA', // MrBeast
        'UC_ECGcj05Pd3W5j6IMw5A9Q', // Richie & Tobi
        'UCPicjtG0UwZ7n5HrpqRw-Vw', // Jonas Keil
        'UCzVWz3erIZbLmqjfeQPiWOA', // Etienne Paff
        'UCT3-jVASfcjZvzCbUglMObA', // 7 vs. Wild
        'UCeqKIgPQfNInOswGRWt48kQ', // ZDFheute
        'UCq8jp0E99ELBvmBxjJ-JLgA', // WhatCulture Wrestling
        'UCvgSyOl0NdnpBEYF7fX7Y_A', // Alex Kly (Smart Home)
        'UCe1I8Re9gRmjr44gd9ttZYA', // Basti Trimborn
        'UC15NTC3O1-vYUwrIiVlqR5w', // Joey Kelly
        'UCGRb1WmL-v6AxZRLbcdXD_Q', // Fritz Meinecke Live
        'UC-4QhsHA-Mut2aTiPF0rW9A', // Helvetic Race
        'UCmoa-beOd9dBmZIiLVXB8Bw', // Joko & Klaas
        'UC-muQylmRx61Mt6U1oDSEVA', // Finanztip
        'UCbw_vZpJ2MerdKWzP5sO08w', // DMAX Adrenalin
        'UCuTaETsuCOkJ0H_GAztWt0Q', // Global Cycling Network
        'UC6Nh0xrtXJfNGucGtVrqjHw'  // Das schaffst du nie!
      ] },
    // Eigene Videos von der FRITZ!Box: eine Reihe pro Unterordner, neueste zuerst
    { id: 'local',    title: 'Eigene Videos',               kind: 'local' },
    { id: 'reality',  title: 'Reality-Formate',             type: 'tv',    params: { with_genres: '10764' } },
    { id: 'action',   title: 'Action – Filme',              type: 'movie', params: { with_genres: '28' } },
    { id: 'comedy-m', title: 'Comedy – Filme',              type: 'movie', params: { with_genres: '35' } },
    { id: 'comedy-s', title: 'Comedy – Serien',             type: 'tv',    params: { with_genres: '35' } },
    { id: 'konzerte', title: 'Konzerte',                    type: 'movie',
      queries: [ { with_keywords: '156205|318730|304615' }, { with_genres: '10402,99' } ] },
    { id: 'liste',    title: 'Meine Liste',                 kind: 'watchlist' },
    // Dauerbrenner: hohe Beliebtheit über lange Zeit (Klassiker, Langläufer-Serien)
    { id: 'pop-m',    title: 'Dauerbrenner – Filme',        type: 'movie' },
    { id: 'pop-s',    title: 'Dauerbrenner – Serien',       type: 'tv' },
    { id: 'best-m',   title: 'Beste Filme aller Zeiten',    type: 'movie', sort: 'vote_average.desc', params: { 'vote_count.gte': '3000' } },
    { id: 'best-s',   title: 'Beste Serien aller Zeiten',   type: 'tv',    sort: 'vote_average.desc', params: { 'vote_count.gte': '1500' } }
  ]
};
