# Grober Plan:
Urlaubsbegleit-APP für private Gruppe an Leuten mit Notifcations. Hauptsächlich mobil genutzt, vor, während und nach Urlaub.

## Basis-Module
- Profile: Mitglieder mit Kontakt, Allergien und Ernährung, Wohnort, Achievements
- Urlaub: Ziel, Zeitraum, Unterkunft, Zu- und Absagen, Countdown
- Anreise: wer fährt wann, freie Plätze, Mitfahrende zuordnen
- Küche: Essensplan pro Tag und ein fair verteilter Küchendienst für Frühstück und Abendessen
- Großeinkauf: gemeinsame Einkaufsliste zum Abhaken
- Unterkunftsinfos: Adresse, Türpin, WLAN, Check-in und Check-out Zeiten, Notfallnummern, Bettwäsche
- Archiv: vergangene Urlaube mit Ort, Unterkunft und Teilnehmenden
- Finanzen: Link zur Splid-Gruppe

## Details:
### Startseite:
- dynamisch, ändert sich je nach Phase
- vor Urlaub:
  - Timer bis es losgeht
  - Planung Autos
  - Urlaub Eckdaten
  - Bettwäsche & Handtücher
  - Mitbringliste
  - Splidlink

-  Anreisetag:
  - Autobesetzung
  - Einkaufsliste
  - Zimmerbelegung
  - Adresse mit Maps Link
  - Splidlink

- Während Urlaub:
  - Was gibts zum Abendbrot 
  - Dein nächster Küchendienst
  - Abstimmung Gericht des Tages
  - Splidlink ganz klein
  - Events + Reminder

### Profil
- Registrierung via Mail
- Einladung zum Urlaub via Mail
- Abfrage am Anfang zu Ernährung, Unverträglichkeiten, Anreise von wo, Schnarchst du, Avatar
- Achievements

### Küchendienst
- Rezepte mit Mengen pro Person hinterlegen
- Abstimmung jeden Tag wegen Essenswunsch und ob man mit isst
- Auswählen welchen Dienst man macht
- Einkaufsliste generieren anhand zusagen
- täglich Abfrage nach Hunger → Gesamthungermenge anzeigen
- Teilweise Anwesenheit passt Portionen und Dienste an
- Rezept für aktuelles Küchenteam anzeigen und welche Lebensmittel für das Gericht vorgesehen waren

### Organisation
- Mitbringliste (Beamer, Raclette, Spiele …)
- Zimmer- und Bettenplan
- Ankündigungen bzw. Pinnwand

### Archiv
- Statistik, wer wie oft dabei war
- Bewertung der Unterkunft und Notiz „Nächstes Mal beachten“
- Fotoalbum-Links

### Admin:
- Urlaub anlegen inkl Datum, Unterkunft, Zimmer
- Menschen zu Urlaub einladen
- Rezepte bearbeiten
- Splidendabrechnung hochladen

## Weitere Ideen:
- Stürzer Nominierung inkl Materialeinreichung
- Achievements/Level für Anzahl Urlaube, Anzahl vorgestrecktes Geld, Anzahl Stürzertrikots
- Umfrage nach urlaub zur Unterkunft, Gruppendynamik, Lautstärke, Ort, Highlights
- Personen gruscheln
- Küchendienst Tausch Antrag
- 11er Tee Hütte
- Beerpong Scoring Board
- Bewertung deines Fahrers (Uber)
- Punktesystem für alle möglichen Aktivitäten
- Minigames für die Fahrt inkl Scoreboard
- Social Media Sharepic Generator inkl. Gif/Video
- Interaktive Spiele wie ICQ/iMessage
  - Unhinged Beerpong/Minigolf ähnlich what the Golf
  - bekannte Spiele mit falschen Regeln (Schach, Tiktaktoe)
  - Dart
  - Ski fahren mit Bewegungssensor
  - Schiffe versenken
  - nicht über Hunde stolpern
  - Kindergeräusche so gut es geht nachmachen
  - beide machen Fotos und erraten aus vorgegeben Antworten was der andere für eine Aufgabe hatte

## Development

Stack: Vite + React PWA · Convex (database, auth, crons) · Cloudflare R2 (photos) · Cloudflare Workers (hosting, auto-deploy from GitHub)

```bash
npm install
npx convex dev   # first run: log in and create/link the Convex project; keep running
npm run dev      # second terminal
```

### Deployment (Cloudflare Workers Builds)
- Build command: `npm run build:ci` (deploys Convex functions, then builds the frontend against production)
- Deploy command: `npx wrangler deploy`
- Build variable: `CONVEX_DEPLOY_KEY` (Convex dashboard → Settings → Deploy keys → Production)
