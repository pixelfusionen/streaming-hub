/* Beispieldaten – nur wenn kein TMDB-Schlüssel da ist oder für die Vorschau im Browser.
   Titel sind Beispiele, die Verfügbarkeit ist nicht echt. */
window.DEMO_DATA = (function () {
  var rows = {
    'trend-m':    [['Oppenheimer',2023,'prime',8.1],['Inside Out 2',2024,'disney',7.6],['Dune: Part Two',2024,'magenta|prime',8.2],['Carry-On',2024,'netflix',6.9],['Wicked',2024,'prime',7.2],['Conclave',2024,'magenta',7.2],['Der wilde Roboter',2024,'prime',8.3],['Moana 2',2024,'disney',7.0]],
    'trend-s':    [['Stranger Things',2016,'netflix',8.6],['Reacher',2022,'prime',8.1],['Andor',2022,'disney',8.2],['Babylon Berlin',2017,'ard|magenta',8.1],['Der Bergdoktor',2008,'zdf',7.3],['Wednesday',2022,'netflix',8.5],['Gute Zeiten, schlechte Zeiten',1992,'rtl',5.9]],
    'krimi-m':  [['Knives Out',2019,'netflix|prime',7.8],['Zodiac',2007,'magenta',7.5],['Prisoners',2013,'netflix',8.1],['Der Name der Rose',1986,'ard',7.6]],
    'krimi-s':  [['Tatort',1970,'ard',6.9],['Mindhunter',2017,'netflix',8.4],['Der Alte',1977,'zdf',6.5],['Sherlock',2010,'netflix',8.5],['Die Toten vom Bodensee',2014,'zdf',7.0]],
    'kids-m':   [['Encanto',2021,'disney',7.6],['Paddington 2',2017,'netflix|prime',7.6],['Der Grüffelo',2009,'ard',7.4],['Coco',2017,'disney',8.2],['Sing',2016,'netflix',7.1],['Zoomania',2016,'disney',7.7]],
    'kids-s':   [['Bluey',2018,'disney',8.9],['Peppa Wutz',2004,'prime|magenta',6.4],['Die Sendung mit der Maus',1971,'ard',8.0],['Paw Patrol',2013,'prime|rtl',6.8],['Löwenzahn',1981,'zdf',8.0]],
    'doku':     [['Unser Planet',2019,'netflix',9.0],['Terra X',1982,'zdf',7.9],['Free Solo',2018,'disney',7.9],['Planet Erde III',2023,'magenta',8.8]],
    'reality':  [['Let’s Dance',2006,'rtl',6.2],['Germany’s Next Topmodel',2006,'joyn',5.5],['Bares für Rares',2013,'zdf',7.4],['The Voice of Germany',2011,'joyn',6.3]],
    'action':   [['John Wick: Kapitel 4',2023,'prime',7.7],['Extraction 2',2023,'netflix',7.1],['Top Gun: Maverick',2022,'prime|magenta',8.2]],
    'comedy-m': [['Der Schuh des Manitu',2001,'prime',6.9],['Glass Onion',2022,'netflix',7.1],['Fack ju Göhte',2013,'netflix|joyn',6.8]],
    'comedy-s': [['Stromberg',2004,'joyn',8.0],['Pastewka',2005,'prime',7.8],['The Office',2005,'prime',8.6]],
    'konzerte': [['Taylor Swift: The Eras Tour',2023,'disney',8.2],['Hans Zimmer Live',2017,'arte',8.1]],
    'best-m':   [['Der Pate',1972,'prime',8.7],['Interstellar',2014,'netflix',8.4],['Das Leben der Anderen',2006,'ard',8.1],['Das Boot',1981,'magenta',8.0]],
    'best-s':   [['Breaking Bad',2008,'netflix',8.9],['Dark',2017,'netflix',8.4],['Arcane',2021,'netflix',8.8],['Better Call Saul',2015,'netflix',8.7]]
  };
  var n = 0, cats = {};
  Object.keys(rows).forEach(function (id) {
    var tv = /-s$|reality/.test(id);
    cats[id] = rows[id].map(function (r) {
      n++;
      return { key: (tv ? 'tv:' : 'movie:') + n, id: n, type: tv ? 'tv' : 'movie', title: r[0], year: r[1], rating: r[3],
        overview: 'Beispieltext. In der App stehen hier die echte Beschreibung, das Poster und die aktuelle Verfügbarkeit bei deinen Diensten.',
        poster: null, backdrop: null, providers: r[2].split('|') };
    });
  });
  return { demo: true, generated: Date.now(), cats: cats, yt: {} };
})();
