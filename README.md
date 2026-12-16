# Streaming-Hub für Fire TV

Eigene Startseite für den Fire TV Stick 4K Max: Filme und Serien von Netflix, Prime Video, Disney+, MagentaTV, RTL+, Joyn, ARD, ZDF und Arte in Kategorien, dazu YouTube, eine eigene Merkliste und App-Kacheln (Live-TV, Spotify, ARD Sounds …).

## So kommt die App auf den Fire TV

1. Bei jeder Änderung baut GitHub die App automatisch (Reiter **Actions**). Danach liegt sie unter **Releases**.
2. Auf dem Fire TV die App **Downloader** öffnen und diese Adresse eingeben:
   `https://github.com/<DEIN-NAME>/streaming-hub/releases/latest/download/streaming-hub.apk`
   Tipp: Unter https://go.aftvnews.com kannst du daraus einen kurzen Zahlencode machen.
3. Installieren. Updates gehen genauso: Die neue Version wird einfach über die alte installiert, die Merkliste bleibt erhalten.

Einmalig vorher: Einstellungen → Mein Fire TV → Entwickleroptionen → *Apps unbekannter Herkunft* für Downloader erlauben.

## Einstellungen

Alles steht in `app/src/main/assets/web/config.js`:
- `categories`: Reihen, Reihenfolge, Genres
- `youtubeChannels`: deine YouTube-Kanäle, z. B. `'@kanalname'`
- `providers`: Dienste und welche TMDB-Anbieter dazugehören

Der TMDB-Schlüssel steht **nicht** im Code. Er liegt als Secret `TMDB_KEY` im Repository (Settings → Secrets and variables → Actions).

## Bedienung

Pfeiltasten navigieren · OK öffnet die Details oder startet die App · Zurück schließt die Details bzw. springt nach oben.
In den Details: Dienst wählen (öffnet die App) oder **Merken** (landet in „Meine Liste“).
