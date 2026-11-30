# Werkzeugleiste: Dateien, Startkurs und Geräte immer sichtbar

Stand: 2026-11-30 · Branches `main` und `mcp` · Status: freigegeben am 2026-11-30

Entwürfe: https://claude.ai/artifact/VcN4jmJ926moaPQRb4ENei (Zeile B, für mcp Reihe D, Abweichungen stehen unter „Aussehen“)

Markierung: **(Vorschlag)** kennzeichnet Punkte, die nicht vom Nutzer kamen. Er hat sie mit dem Konzept freigegeben.

## Anlass

- **Display-Knopf:** Der Knopf der Geräte-Vorschau liegt fest unten links (`deviceButtonScript` in `src/lib.ts`) und
  manchmal über dem Links-Pfeil von LiaScript. Auf main gemessen (Editor 2.7.0, headless Chromium, 600 und 390 px
  Breite, Textbook): Ein Klick auf die Mitte des Pfeils trifft den Knopf. Dasselbe passiert mit der Klasse
  `lia-navigation--hidden` (für den Test von Hand gesetzt) bei 390 und 767 px, bei 1280 px nur mit geschlossenem
  Inhaltsverzeichnis.
- **mcp:** „Files in this folder“, „Back to the start of the course“, „Open a web page“ und „Open on a phone“ stehen im
  Chat-Panel und sind bei geschlossenem Chat weg. Die ersten beiden sind außerdem je nach Seite ausgeblendet. Die
  Geräte-Vorschau fehlt in der Chat-Shell, weil ihr Knopf nur ohne umgebenden Frame erscheint.
- **main:** Vom Kurs führt kein Link zur Dateiliste und von dort keiner zurück zum Startkurs (`/` leitet zu `/home`).

## Ziele

- Dateien, Projektordner, Startkurs und Geräte-Vorschau sind auf main und mcp zu sehen, ohne etwas aufzuklappen.
- Kein Bedienelement des DevServers liegt über einem Bedienelement von LiaScript. Ausnahmen sind der geöffnete,
  schwebende Chat, offene Ausklappfelder und auf dem Handy die Nachrichtenkarte `#peek`.
- Auf mcp enthält das Chat-Panel nur noch, was zum Chat gehört.

## Nicht-Ziele

- Keine Änderung am LiaScript-Editor.
- Keine Schreibfunktionen in der Dateiliste und kein neues Aussehen für sie.
- Nichts für `--test`: Dort läuft der Kurs auf LiaScript.github.io, also ohne Leiste.
- Keine neue Kommandozeilen-Option **(Vorschlag)**, denn die alte Adresse zeigt den Kurs weiter ohne Leiste.

## Das darf nicht passieren

- Eingebettete Vorschauen, Skripte oder alte Lesezeichen auf `/liascript/index.html?…` zeigen plötzlich die Leiste.
- Eine Leiste erscheint in der Leiste (Shell in der Shell).
- F5, Zurück-Taste, Live-Reload oder Zeilensprung verlieren den Kurs oder die Folie. Bekannte Einschränkung, vom
  Nutzer akzeptiert: In Firefox kann Zurück nach F5 den Kurs verlassen. Den iframe schon beim Laden der Seite mit
  `src` zu schreiben oder `location.replace()` im Frame zu nutzen, half nicht. Mit `--mcp` ist es nicht geprüft.
- Beim Wechsel des Geräts wird der Kurs neu geladen. Der iframe wird wie heute nur in der Größe geändert, nie
  verschoben.
- Ein früher gewähltes Gerät (z. B. iPhone) ist nach dem Update sofort aktiv.

## Ansätze

| Ansatz | Für | Gegen |
|---|---|---|
| A: Lasche „Tools“ am linken Rand | klein, auf main kein Frame nötig | ein Klick mehr, nur 28 px breit |
| **B: feste Leiste über dem Kurs (gewählt)** | immer sichtbar, eigener Platz, verdeckt nichts | weniger Höhe (zuerst 48 px, jetzt 36 oder 32 px), auf main kommt der Kurs in einen Frame |

Der Nutzer hat B gewählt. Empfohlen war A. Den Knopf nur in eine andere Ecke zu schieben scheidet aus: Auf schmalen
Bildschirmen nutzt LiaScript alle vier Ecken.

## Schritt 1: main

**Shell statt Geräteseite (Vorschlag).** `views/device.html` hat schon eine Leiste und den Kurs in einem iframe. Daraus
wird `views/view.html` unter der Adresse `/view?<Kurs-URL>#<Folie>`. `/device` leitet mit derselben Abfrage dorthin um.
Den Teil nach `#` behält der Browser bei der Umleitung.

**Einstiege.** Zur Shell führen:
- die Startadresse in der Konsole und `--open`, wenn `--input` eine Datei ist
- die Umleitung von `/home/….md`

`/liascript/index.html?…` bleibt der Kurs ohne Leiste und lädt auch den Kurs im Frame. `deviceButtonScript` entfällt.
Die Beispieladressen im README werden angepasst. Signaturen und Rückgaben von `start`, `gotoLine` und `stop` bleiben
gleich.

**Netzwerkadresse (vom Nutzer ausdrücklich bestätigt).** Über die Netzwerkadresse würde sonst nur das Haus
funktionieren: Die Links der Dateiliste und die Umleitung von `.md`-Dateien enthalten den eingestellten Host, meist
`localhost`. Die ausgegebene Netzwerkadresse hat denselben Fehler, weil `localURL.replace(hostname, …)` nur den ersten
Host ersetzt und die Kurs-URL auf `localhost` bleibt. Auf main nehmen deshalb Dateiliste und `.md`-Umleitung den Host
wie `/start` aus der Anfrage, und in der ausgegebenen Adresse werden beide Hosts ersetzt. Mit `--test` bleiben
Umleitung und Ausgabe wie heute. Auf mcp bleibt `originOf()` zuständig, auch für `/start`, weil `--share` davon
abhängt. Ohne `--mcp` nimmt es dort nach `--share` den Host der Anfrage, sonst würden Netzwerkadressen nicht
funktionieren. Mit `--test` bekommt LiaScript.github.io weiter den eingestellten Host.

**Inhalt der Leiste, von links nach rechts:**

1. Haus, „Back to the start of the course“: öffnet die neue Route `/start`. Sie leitet zur Shell mit dem Startkurs um.
   Ist `--input` ein Ordner, leitet sie zu `/home` um. Den Host für die Kurs-URL nimmt sie aus der Anfrage, damit der
   Knopf auch über die Netzwerkadresse funktioniert. Der Knopf steht immer an derselben Stelle.
2. Pfad: `Project folder / unit-2 / respiration.md`. Die Ordner sind Links auf `/home/…`, der Dateiname ist nur Text.
   Gehört der Kurs zu einem anderen Server, bleibt „Project folder“ als Link, daneben steht nur dessen Host.
3. „Devices“: klappt eine zweite Zeile mit den heutigen Bedienelementen auf (Gerät, Drehen, Fit, 100 %, Skalierung,
   Größe). Zugeklappt füllt der Kurs den Platz unter der Leiste. Das ✕ entfällt.

Unter 768 px zeigt die Leiste nur Haus, Dateiname und Geräte-Symbol. Der Dateiname ist dann der Link zum Ordner, bei
einem fremden Kurs steht dort „Project folder“ als Link.

**Dateiliste und Dateien (Wunsch des Nutzers vom 2026-11-30, ersetzt die frühere eigene Seite).** Listen, Bilder, PDFs
und andere Dateien öffnen im Frame unter der Leiste, unter `/view?/home/…` wie auf mcp. Haus und Pfad laden ebenfalls
in den Frame. Öffnet ein Tab `/home/…` direkt (`Sec-Fetch-Dest: document`), leitet der Server zur Shell um. Ein Frame
und andere Clients bekommen Liste oder Datei ohne Leiste. Über HTTP im Netzwerk fehlt der Header, dort leitet ein
Skript in der Liste um, eine direkt geöffnete Datei bleibt ohne Leiste. Shell in der Shell verhindert die Prüfung auf
einen Frame am Anfang von `view.html`. Der Link zum Startkurs in der Liste entfällt, das Haus ist immer da. Bei Listen
und Dateien ist „Devices“ deaktiviert, ohne die Auswahl zu ändern (`setEnabled` in `device.js`). Firefox lässt die
Adresse seines PDF-Betrachters nicht lesen, deshalb merkt sich die Shell den Klick, aber nicht bei neuen Tabs und
Downloads. `?…` und `#…` einer Datei bleiben in der Adresse. Nach Vorwärts zu
einem PDF zeigt die Leiste dort noch den Ordner (bekannte Einschränkung). Mit `--test` bleibt `/home` ohne Leiste.

**Links aus dem Kurs (vom Nutzer am 2026-11-30 freigegeben).** Links auf andere Dateien des Projekts öffnen im Frame,
Zurück führt zum Kurs. Das gilt nur für einen einfachen Klick auf eine Datei mit Endung. Wie bisher bleiben: Klicks mit
Strg, Umschalt, Alt oder Meta, `download`, Links mit eigenem Ziel-Frame oder mit `?`, Kurse (`.md`), HTML-Seiten (ihre
eigenen Dateien kämen sonst auch aus `/home`, das Texte und Kurse anders ausliefert), andere Webseiten
und Klicks, die der Kurs selbst behandelt. Andere Webseiten öffnen auf main weiter einen neuen Tab. Mit `--mcp` zeigt
`agent.js` sie schon heute im Frame, außer mit `--proxy off`, und das bleibt so.

**Adresse und Titel.** Die Shell übernimmt Kurs-URL (`?…`), Folie (`#…`) und Titel aus dem Frame in ihre eigene Adresse
und ihren Titel. LiaScript wechselt die Folien mit `history.pushState`, was kein Ereignis auslöst. Die Shell hängt sich
deshalb bei jedem `load` des Frames in dessen `pushState` und hört zusätzlich auf `hashchange` und `popstate`. Sie
selbst nutzt nur `replaceState`, damit die Zurück-Taste keine zusätzlichen Schritte bekommt. Nach jeder Änderung passt
sie auch den Pfad an. Auf mcp macht `report()` in `views/agent.js` das schon so ähnlich. Zeigt der Frame eine fremde
Seite, bleibt alles beim letzten Stand.

**Live-Reload und Zeilensprung** laufen wie heute in der Geräte-Vorschau im Frame. An `gotoScript` ändert sich nichts.
Der Frame behält die heutigen Berechtigungen (`autoplay`, `fullscreen`, `microphone`, `camera`, `clipboard-write`). Geht
der Kurs in den Vollbildmodus, ist die Leiste nicht zu sehen.

**Gespeichert** wird, ob die Gerätezeile offen ist, dazu wie bisher die Auswahl des Geräts. Der Schlüssel bleibt
`liascript-devserver:previewDevice`, neu ist das Feld `open` mit `false` als Standard. Nur wenn die Zeile offen ist,
wird das Gerät angewendet. `/device` öffnet die Zeile, deshalb hängt die Umleitung eine Markierung an. Sie darf die
Kurs-URL nicht verändern und verschwindet nach dem Laden aus der Adresse. Wie sie aussieht, entscheidet der Umsetzer.

**Gemeinsamer Code (Vorschlag).** Geräteliste, Größenberechnung und Speichern kommen in eine eigene Datei, z. B.
`views/device.js`, die mcp nach dem Merge mitbenutzt. Sie bekommt ihre Elemente übergeben und legt sich nicht auf feste
IDs fest, denn `#bar` und `#stage` gibt es in `views/chat.html` schon mit anderer Bedeutung. Dort verbietet die
Content-Security-Policy außerdem Inline-Skripte. main bekommt für die Datei eine feste Route, weil sonst
`/liascript/*` und der Projektordner antworten.

## Schritt 2: mcp

Erst nach dem Merge von main in mcp. Das Verhalten der vorhandenen Funktionen bleibt, nur ihr Ort ändert sich.

- **Shell mit `--mcp`:** `chat.html` ist hier die einzige Shell, `player` zeigt weiter darauf. `/view` und `/device`
  leiten mit derselben Abfrage zu `chat.html` um, `/device` öffnet auch dort die Gerätezeile. `/start` gibt es auch
  hier, im Frame führt es zum Kurs ohne Shell.
- **Shell ohne `--mcp`:** `chat.html` wird dann nicht ausgeliefert. Dieser Modus nutzt deshalb `view.html` und verhält
  sich wie main, mit denselben Einstiegen. Nur die Hosts kommen aus `originOf()`.
- **`--share`:** Alle Pfade beider Shells funktionieren auch mit `BASE`, denn `--share` gibt es mit und ohne `--mcp`.
  Die Share-Seite zeigt den Server in einem Frame. Ohne `--mcp` erscheint die Leiste dort trotzdem, wenn die Adresse
  einen Ordner hat (`BASE`) und der Frame darum lesbar ist und nicht der von `view.html` selbst. Ein Ordner als Start
  führt direkt in die Shell, denn die Share-Seite lädt `/` in einem Frame, nicht in einem Tab. Beides funktioniert mit
  und ohne `Sec-Fetch-Dest`.
- **Immer sichtbar (Wunsch des Nutzers vom 2026-11-30):** Die Leiste bleibt in jeder Ansicht stehen, auch bei offenem
  Chat und auf schmalen Bildschirmen in der Chatansicht. Wer die Leiste benutzt, schließt damit nicht den Chat. Nur
  der Chat-Knopf öffnet und schließt ihn. Mit `--mcp` ist so auch der Agent bei Dateilisten, Bildern und PDFs immer zu
  sehen, geschlossen als Chat-Knopf (unter 768 px über „Course | Chat“ unten). Öffnet ein Tab eine Datei aus `/home/…` direkt, leitet der Server dafür wie schon
  bei Ordnern zu `chat.html?/home/…` um, außer bei Kursen (`.md`).
- **Leiste:** Über die ganze Breite, vor `#course`. Nach „Devices“ folgen „Web page“, „Phone“ und der Chat-Knopf. Die
  Gerätezeile ändert wie auf main die Größe von `#course`, statt die Geräteseite in den Frame zu laden. `isPlayer()`,
  `accent()`, `localize()` und `agent.js` finden deshalb weiter den Kurs direkt im Frame. Bei Dateiliste oder Webseite
  ist „Devices“ deaktiviert und der Frame füllt den ganzen Platz.
- **Dateien:** Haus und Pfad laden in den Frame, damit der Chat offen bleibt. Auf der Liste zeigt der Pfad den Ordner,
  bei einer Webseite „Project folder“ und den Host. Mit `--mcp` nutzt das Haus `homeCourse`. Ohne Startkurs oder wenn er schon
  offen ist, wird es nicht ausgeblendet, sondern deaktiviert. Auch die Deaktivierung im zweiten Fall ist ein
  **(Vorschlag)**.
- **Webseite und Handy:** `#address` und `#share` ziehen aus dem Panel in Ausklappfelder unter der Leiste. Es ist immer
  nur eines offen, und Escape schließt es. Sie liegen rechts unter der Leiste und dürfen dort den oberen Teil eines
  angedockten Chats verdecken (vom Nutzer freigegeben). „Phone“ erscheint wie heute erst, wenn der Server es anbietet, also nicht
  auf dem Gerät, das über `--share` verbunden ist. `#share` ist kein Teil der Leiste im DOM und kann sich auch ohne
  sie öffnen, z. B. durch das Tool `share` oder bei einem Fehler.
- **Chat-Knopf:** Bei geschlossenem Chat ersetzt der Knopf in der Leiste die schwebende Pille. Er zeigt wie sie
  Gesicht, Name und grünen Punkt und öffnet und schließt den Chat. Der offene Chat behält seine Kopfzeile `#who` zum
  Ziehen und Schließen. Geschlossen ist `#chat` nicht zu sehen. Der angedockte Chat beginnt unter der Leiste, und der
  schwebende lässt sich nicht über sie schieben (`clamp()`, Größenänderung, Höhenberechnung von `#panel`).
- **Chat-Panel:** `#browse`, `#files`, `#home` und `#phone` entfallen dort. Sitzungen, Agenten, neuer Chat, Vorlesen und
  Andocken bleiben.
- **Unter 768 px mit `--mcp`:** In der Kurs- und in der Chatansicht steht oben die kurze Leiste mit Haus, Dateiname,
  „Web page“ und „Phone“ (wenn angeboten), ohne „Devices“ und Chat-Knopf. Ein gespeichertes Gerät wird hier nicht
  angewendet. Auch ein schmales Fenster auf dem eigenen Rechner kann so in beiden Ansichten das Teilen starten und
  beenden. Kurs und Chat wechseln sich hier auf dem ganzen Bildschirm ab. **Vom Nutzer
  freigegeben:** Haus, Pfad und eine abgeschickte Webadresse wechseln zur Kursansicht, der Chat bleibt über die untere
  Leiste erreichbar. Wer nur ein Ausklappfeld öffnet, wechselt die Ansicht nicht. Die untere Leiste „Course | Chat“ bleibt. Die Höhen von `#course`
  und `#chat` ziehen beide Leisten ab (Entwürfe D5 und D6).
- **Sprache:** Neue Texte laufen über `tr()` und bekommen eine deutsche Übersetzung. Auf main bleibt die Oberfläche
  englisch.
- **Auslieferung:** Neue Dateien kommen in die Route für die Dateien der Shell in `src/lib.ts`.

## Aussehen

Grundlage sind Zeile B der Entwürfe, für die Größe C1 und C2, und das LiaScript Design System: Hintergrund `surface`, untere Linie
`border`, Text `ink`, Links `brand`, Linien-Icons mit 2 px Strich, sichtbarer Fokus,
`aria-label` für Knöpfe ohne Text. Diese Punkte weichen vom Entwurf ab oder fehlen darin:

- **Kompakt (Wahl des Nutzers vom 2026-11-30, für main und mcp):** Ab 768 px gilt C1: 36 px hoch mit Beschriftungen,
  „Devices“ öffnet eine zweite Zeile mit 36 px. Darunter gilt C2: immer eine Zeile mit 32 px und nur Icons, „Devices“
  ersetzt den Pfad, und die Geräteauswahl lässt sich seitlich wischen. Die Knöpfe sind damit niedriger als die 44 px
  des Design Systems (24 bis 35 px), das ist eine bewusste Ausnahme. Haus und „Devices“ bleiben mobil 44 px breit.
- **Schriften:** Es werden keine Schriften aus dem Netz geladen, weil der DevServer offline funktionieren muss und die
  Chat-Shell fremde Quellen sperrt. Die Leiste nutzt `system-ui` auf main und die vorhandene Schrift der Shell auf mcp.
- **Dunkel:** mcp folgt wie der Chat dem Hell-/Dunkel-Modus von LiaScript (dunkle Werte aus dem Design System). main
  folgt derselben Einstellung in `localStorage.settings` und reagiert auf Änderungen **(Vorschlag)**.
- **Chat:** Der Chat behält seine Farben, auch Gesicht und grüner Punkt auf dem Chat-Knopf.

## Prüfung

Auf main gibt es keine automatischen Tests, deshalb prüft ein Headless-Skript (wie bei der Messung oben):

1. **Pfeile:** 390, 600, 767, 900 und 1280 px, alle drei Modi, Inhaltsverzeichnis offen und zu, Navigation sichtbar und
   ausgeblendet. Die Mitte von `#lia-btn-prev` und `#lia-btn-next` trifft immer den jeweiligen Knopf, geprüft im Frame
   und mit der Shell darüber. Ausgenommen sind Zustände, in denen LiaScript seine Pfeile selbst verdeckt. Das zeigt
   der Vergleich mit dem Kurs ohne Leiste bei gleicher Frame-Größe. Auf mcp gilt das bei geschlossenem und
   angedocktem Chat.
2. **Navigation:** Folienwechsel, Wechsel zu einem anderen Kurs, F5 und Zurück-Taste behalten Kurs und Folie. Die
   Adresse passt.
3. **Server:** Live-Reload (`--live`) und `gotoLine` wirken im Frame, ebenso der Aufruf von `LIA.lineGoto`.
4. **Adressen:** `/liascript/index.html?…` hat keine Leiste, `/device?…#2` öffnet die Gerätezeile auf Folie 2, und
   `/start` funktioniert mit Datei und mit Ordner. `--test` bleibt gleich. Über die Netzwerkadresse funktionieren
   ausgegebene Adresse, Haus, Pfad und die Links der Dateiliste, und der Kurs gilt nicht als fremd.
5. **Geräte:** Ein Gerätewechsel lädt den Kurs nicht neu. Ein altes gespeichertes iPhone wird nicht sofort angewendet.

Auf mcp kommen dazu: `src/check.js` läuft durch, ergänzt um die neuen Routen, auch für einen Start ohne `--mcp`.
Geprüft wird auch mit `--share` (mit und ohne `--mcp`), im Handy-Layout, mit Dateiliste und Webseite und mit
schwebendem Chat. Unter 768 px wird geprüft, dass `#share` in beiden Ansichten erscheint und das Teilen endet. `src/screenshots.js` und der README-Text werden an
die neuen Orte angepasst und die Bilder neu erstellt.

## Das bleibt dem Umsetzer überlassen

Aufteilung des Codes, IDs, Form der Markierung für `/device`, Abstände innerhalb der Design-System-Skala und wie lange
Pfade gekürzt werden. Der Dateiname bleibt dabei sichtbar. Dieses Dokument soll nicht ins npm-Paket, `docs` kommt
deshalb auf main in `.npmignore`.
