# Pferde-Parkour online stellen

## 1. Supabase (Konten, Freunde, Echtzeit)
1. Auf supabase.com ein kostenloses Projekt anlegen.
2. SQL Editor öffnen, den Inhalt von `supabase.sql` einfügen und "Run" drücken.
3. Authentication -> Sign In / Providers -> Email: **"Confirm email" ausschalten** (Spieler haben nur Name + Passwort).
4. Project Settings -> API: "Project URL" und den "anon"/"publishable" Key kopieren
   und in `dist/config.js` eintragen. Niemals den "service_role"/"secret" Key verwenden.

## 2. Hochladen
Den Ordner `dist` auf app.netlify.com/drop ziehen (oder Vercel, GitHub Pages ...).
Du bekommst einen Link, den alle öffnen können.
Am Handy/iPad: Teilen -> "Zum Home-Bildschirm" für Vollbild.

## Gut zu wissen
- Passwort vergessen geht nicht (es gibt keine echte E-Mail).
- Gratis-Tarif: 100 Echtzeit-Nachrichten/s. Das reicht etwa für ein volles 4er-Rennen gleichzeitig
  (oder einige 2er-Rennen).
- XP kommen aus dem Browser; geübte Schummler könnten sich welche holen.
- Code ändern: Dateien in `src/`, dann `python3 build.py`.
