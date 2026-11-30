# Werkzeugleiste (mcp) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dateien, Startkurs, Geräte, Webseite, Handy und der Agent sind in der Chat-Shell immer zu sehen, in jeder Ansicht und unabhängig davon, ob der Chat offen ist.

**Architecture:** `chat.html` bekommt einen `<header id="top">` über Kurs und Chat. Dessen gemessene Höhe steht als `--top` am `body`, alle Höhen ziehen sie ab. Was `view.html` und `chat.html` beide brauchen (Pfad, Erkennung von Projektdateien), kommt in `views/bar.js`, die Geräte bleiben in `views/device.js`. Ohne `--mcp` bleibt `view.html` die Shell.

**Tech Stack:** TypeScript, Express 4, einfaches JavaScript in `views/` (ohne Bundler, keine Inline-Skripte in `chat.html`), Playwright headless, `src/check.js`.

**Spec:** `docs/superpowers/specs/2026-11-30-tool-bar-design.md`, „Schritt 2: mcp“ und „Aussehen“

## Global Constraints

- **Branches:** Aufgabe 2 auf `feat/tool-bar`, alles andere auf `feat/tool-bar-mcp`. Kein Push, kein Merge in `main` oder `mcp`. Bei Commits nur die eigenen Dateien stagen, die unversionierten Dateien des Nutzers nie.
- **Größen:** ab 768 px (`WIDE`) 36 px mit Beschriftung, Gerätezeile weitere 36 px. Darunter 32 px, nur Icons.
- **Mit `--mcp` unter 768 px:** Haus, Dateiname, „Web page“, „Phone“ (wenn angeboten). Kein „Devices“, kein Chat-Knopf, kein gespeichertes Gerät.
- **Die Leiste schließt nie den Chat.** Das können nur `#chat-button` und wie bisher `#who`.
- **Frame:** `#course` wird nur in der Größe geändert, nie im DOM verschoben, und bleibt der direkte Frame der Shell (`nested.js`, `agent.js` und die Extension brauchen das).
- **Adressen:** Alle Pfade beginnen mit `BASE` (Browser) oder `originOf(req)` (Server).
- **IDs:** `#bar` und `#stage` gehören dem Chat. Die verschobenen Elemente behalten `#home`, `#browse`, `#phone`, `#address` und `#share`. `#files` entfällt.
- **Texte:** über `data-t`/`tr()` mit Eintrag in `TEXTS.de`. Auf main bleibt alles englisch.
- **Aussehen:** Die Leiste und ihre Ausklappfelder haben die Farben des Design Systems (hell und dunkel, wie `view.html`) und die Schrift der Chat-Shell, keine fremden Quellen. Der Chat behält seine Farben. Vorlage: Reihe D der Entwürfe, vom Nutzer freigegeben. Bei angedocktem Chat dürfen offene Ausklappfelder seinen oberen Teil verdecken.
- **Vom Nutzer freigegeben, ersetzt den offenen Punkt der Spec:** Auf dem Handy wechseln Haus, Pfad und eine abgeschickte Webadresse zur Kursansicht. Links aus dem Kurs auf Projektdateien öffnen auch auf main im Frame.
- **Externe Links:** auf main wie bisher in einem neuen Tab. Mit `--mcp` zeigt die Shell sie heute schon im Frame (`agent.js`, außer mit `--proxy off`), das bleibt so.
- **Abweichung von der Spec:** Ohne `--mcp` nimmt `originOf()` den Host der Anfrage, außer bei `--share`. Nur so funktionieren Netzwerkadressen dort wie auf main.

## Review Focus

1. **Link mit Strg-, Umschalt-, Alt- oder Meta-Klick oder `download`:** Der Browser verhält sich wie bisher (Aufgabe 2).
2. **PDF in Firefox:** Der Frame ist nicht lesbar. Die Leiste zeigt trotzdem die Datei, F5 führt zu ihr zurück (Aufgabe 5).
3. **Handy mit gespeichertem Gerät, danach breites Fenster:** schmal ohne Gerät, breit wieder mit, ohne den Kurs neu zu laden (Aufgabe 4).
4. **Gespeicherte Chat-Position aus einer älteren Version:** Der schwebende Chat liegt nach dem Laden nicht über der Leiste (Aufgabe 6).
5. **Leiste über `--share`:** genau eine Leiste, alle Links beginnen mit `BASE` (Aufgaben 3 und 5).

## Dateien

| Datei | Aufgabe |
|---|---|
| `views/bar.js` (neu) | Pfad und Projektlinks für beide Shells |
| `views/view.html` | nutzt `bar.js`, zeigt die Leiste auch über `--share` |
| `views/chat.html` | `<header id="top">`, `#view`, `#holder`, Layout mit `--top` |
| `views/chat.js`, `views/phone.js` | Verhalten der Leiste, Handy-Ansicht |
| `views/device.js` | optionale Übersetzung der Menüs |
| `views/layouts/index.hbs`, `src/lib.ts` | Routen und Umleitungen |
| `src/check-view.js`, `src/check-shell.js` (neu), `src/check.js` | Prüfungen, die Skripte kommen nicht ins npm-Paket (`src`) |
| `src/screenshots.js`, `README.md`, `CLAUDE.md`, `pics/chat/*.png` | Dokumentation |

Prüfbefehle, immer nach `npm run build`. `check-view.js` und `check-shell.js` brauchen dieselben Variablen:

```bash
export PLAYWRIGHT_MODULE_PATH=/home/andre/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core
export PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium
node src/check.js
node src/check-view.js [Abschnitte]
node src/check-shell.js [Abschnitte]
```

---

### Task 1: Merge abschließen

Die Konflikte sind gelöst, aber noch nicht gebaut oder getestet. Die Pakete von mcp fehlen. Die Installation hat ein Hook abgelehnt. Der Nutzer führt `npm ci` selbst aus oder klärt den Hook.

**Files:** `.npmignore`, `package.json`, `package-lock.json`, `README.md`, `CLAUDE.md`, `src/lib.ts`, `views/device.html` (gelöscht)

**Interfaces:**
- Produces: `player` (`'/view'` oder `'/liascript/chat.html'`), `courseURL(origin: string, file: string): string`, `originOf(req)`, Route `/start`, `sendView(res, file)`

- [ ] **Step 1:** Prüfen, dass `node_modules/@liascript/chat` und `node_modules/@dicebear/core` da sind. Wenn nicht: anhalten und den Nutzer fragen.
- [ ] **Step 2:** Zweimal `npm run build`, dann `grep -c '^#!/usr/bin/env node' dist/index.js`. Erwartet: `1`.
- [ ] **Step 3:** `node src/check.js`. Erwartet: Exitcode 0.
- [ ] **Step 4:** `node src/check-view.js`. Erwartet: alle 8 Abschnitte laufen durch. Ausnahme: Erwartet ein Test das Verhalten von main bei `/` (dort `/home`, hier der Startkurs), wird die Erwartung angepasst. Das Verhalten von mcp bleibt.
- [ ] **Step 5:** In `src/check.js` beim Test von `/` (Zeile 378) ergänzen und laufen lassen:

```js
assert.strictEqual((await request('GET', '/start', {})).headers.location, start.headers.location, '/start is the course')
const q = '?http://localhost:3999/README.md'
assert.strictEqual((await request('GET', '/view' + q, {})).headers.location, 'http://localhost:3999/liascript/chat.html' + q)
assert.strictEqual((await request('GET', '/home', { 'Sec-Fetch-Dest': 'document' })).headers.location, 'http://localhost:3999/liascript/chat.html?/home')
```

- [ ] **Step 6:** Die gelösten Dateien, `CLAUDE.md` und `src/check.js` einzeln stagen. `git diff --cached --check` muss leer sein. Dann der Merge-Commit `Merge branch 'feat/tool-bar' into feat/tool-bar-mcp`.

---

### Task 2: Projektlinks im Frame (auf `feat/tool-bar`)

**Files:**
- Create: `views/bar.js`
- Modify: `views/view.html`, `src/lib.ts` (Route `/liascript/:file(device.js|bar.js)` mit `sendView`), `README.md`, Spec
- Test: `src/check-view.js` (Abschnitt `links`)

**Interfaces:**
- Produces, als `window.Bar` (reine Funktionen außer `render`):
  - `isHome(search: string): boolean`
  - `searchOf(at: Location | HTMLAnchorElement, base: string): string`: wie heute in `view.html`, der Player ist `base + '/liascript/index.html'`
  - `parse(search: string, base: string): { folders: {name, href}[], file: string, folder: string }`: wie heute in `showPath`
  - `render(nav: HTMLElement, search: string, base: string, text?: (s: string) => string)`: baut den Pfad nur mit `textContent`, Links haben das Ziel des Attributs `data-target` von `nav`
  - `projectLink(event: MouseEvent, base: string): string`: die Adresse `base + '/home/…' + hash`, sonst `''`

`projectLink` liefert nur dann eine Adresse, wenn alles davon gilt:
- Es ist ein Klick mit der linken Taste ohne Strg, Umschalt, Alt oder Meta, und `defaultPrevented` ist falsch.
- Das nächste `a[href]` hat denselben Ursprung und kein `download`. Sein Pfad beginnt mit `base + '/'`.
- Es zeigt auf eine Datei mit Endung, aber nicht auf `.md`. Der erste Pfadteil nach `base` ist nicht `liascript`, `home`, `view`, `view-devices`, `start`, `device`, `web`, `reload`, `git`, `agent` oder `gotoLine`.
- Der Link hat keine Abfrage. Links mit `?` sind oft Kurse oder dynamische Seiten.

- [ ] **Step 1: Test `links` schreiben.** Er öffnet den Kurs `unit-2/links.md` mit `[pdf](a.pdf)`, `![bild](b.png)`, `[kurs](respiration.md)` und `[extern](https://example.org/x.pdf)` unter `/view`:

```js
await course(p).click('a[href$="a.pdf"]')
await p.waitForFunction(() => location.search === '?/home/unit-2/a.pdf')
assert.strictEqual(p.context().pages().length, 1)
assert.strictEqual(await p.textContent('#path .file'), 'a.pdf')
await p.goBack()
await p.waitForFunction(() => location.search.endsWith('/unit-2/links.md'))
// with a modifier it stays a new tab
const [tab] = await Promise.all([p.context().waitForEvent('page'), course(p).click('a[href$="a.pdf"]', { modifiers: ['Control'] })])
assert.ok(tab)
```

  Dazu kommen Prüfungen von `Bar.projectLink` im Browser mit einem Klick-Objekt. `''` liefern: Umschalt-, Alt- und Meta-Klick, mittlere Taste, `download`, `.md`, fremder Ursprung, `?x=1` und `/liascript/index.html`. Mit `base = '/share/tab-x'` wird `/share/tab-x/unit-2/a.pdf` zu `/share/tab-x/home/unit-2/a.pdf`.
- [ ] **Step 2:** `node src/check-view.js links` schlägt fehl, weil sich ein neuer Tab öffnet.
- [ ] **Step 3:** `bar.js` anlegen und `view.html` darauf umstellen. Der Klick-Handler im Frame ruft zuerst `rememberClick` auf, dann `projectLink`. Bei einer Adresse folgen `preventDefault()`, `stopPropagation()` und `frame.contentWindow.location.assign(adresse)`. Vorher merkt sich `clicked` diese Adresse, damit auch der PDF-Betrachter von Firefox die richtige Datei zeigt.
- [ ] **Step 4:** `node src/check-view.js` läuft komplett durch.
- [ ] **Step 5:** README: Im Abschnitt zur Leiste steht, dass Links auf Projektdateien darunter öffnen und Strg+Klick einen Tab öffnet. Die Spec bekommt die freigegebenen Punkte aus den Global Constraints.
- [ ] **Step 6:** Commit `feat: links of a course to files of the project open below the bar` auf `feat/tool-bar`, danach `feat/tool-bar` in `feat/tool-bar-mcp` mergen.

---

### Task 3: Server und `--share` ohne `--mcp`

**Files:**
- Modify: `src/lib.ts`, `views/view.html` (Prüfung auf einen Frame), `views/layouts/index.hbs`
- Test: `src/check.js`, `src/check-view.js` (Abschnitt `share`)

**Interfaces:**
- Consumes: `player`, `courseURL`, `originOf`, `sendView`
- Produces: Route `/liascript/chat-devices.html` (liefert `chat.html`), `bar.js` und `device.js` auch im Agent-Modus

Verhalten:
- **Datei im Tab:** Im Agent-Modus leitet ein Tab (`Sec-Fetch-Dest: document`) auf `/home/<Datei>` zu `chat.html?/home/<Datei>` um, außer bei `.md`.
- **`/start` im Frame:** Im Agent-Modus leitet es mit `Sec-Fetch-Dest: iframe` zu `/liascript/index.html?…` um, ohne Startkurs zu `/home`. Es setzt dafür `Vary: Sec-Fetch-Dest`.
- **`/view-devices?…` mit `--mcp`:** führt mit unveränderter Abfrage zu `/liascript/chat-devices.html?…`.
- **`/` und `/start` mit einem Ordner:** führen immer zu `player + '?/home'`, nur mit `--test` ohne `--mcp` zu `/home`. Über `--share` fehlt der Header, deshalb reicht die Umleitung von `/home` nicht.
- **Frame-Prüfung in `view.html`:** Die Leiste erscheint im obersten Fenster. In einem Frame erscheint sie nur, wenn `BASE` nicht leer ist (nur bei `--share`) und `window.frameElement` lesbar ist und nicht die ID `frame` hat. Der Frame von `view.html` selbst lädt weiter nur den Inhalt.
- **Skript in `index.hbs`:** Es leitet zu `BASE + '/view?' + <Pfad ab /home>` um. Der Server übergibt den Pfad als `at`, weil ein Ordner auch `home` heißen kann. `root` gibt es dort schon.

- [ ] **Step 1: Tests in `src/check.js`** (Agent-Modus auf Port 3999, vorher `notes.txt` im Testordner anlegen):

```js
const DOC = { 'Sec-Fetch-Dest': 'document' }
assert.strictEqual((await request('GET', '/home/notes.txt', DOC)).headers.location, 'http://localhost:3999/liascript/chat.html?/home/notes.txt')
assert.strictEqual((await request('GET', '/home/notes.txt', { 'Sec-Fetch-Dest': 'iframe' })).status, 200)
assert.strictEqual((await request('GET', '/start', { 'Sec-Fetch-Dest': 'iframe' })).headers.location, 'http://localhost:3999/liascript/index.html' + q)
assert.strictEqual((await request('GET', '/view-devices' + q, {})).headers.location, 'http://localhost:3999/liascript/chat-devices.html' + q)
for (const f of ['chat-devices.html', 'bar.js', 'device.js']) assert.strictEqual((await request('GET', '/liascript/' + f, {})).status, 200, f)
```

- [ ] **Step 2: Abschnitt `share` in `check-view.js`.** Er braucht kein WebRTC. Ein kleiner HTTP-Proxy im Test entfernt `/share/tab-x`, setzt `X-Lia-Origin: http://127.0.0.1:<Port>/share/tab-x` und entfernt `Sec-Fetch-Dest`. Er liefert unter `/share/` eine Seite, die `/share/tab-x/` in einem iframe lädt. Für eine Datei und einen Ordner gilt:
  - Über alle Frames der Seite gibt es genau ein `header` mit `#path`.
  - Alle Links in `#path` und `#start` beginnen nach dem Auflösen mit `/share/tab-x/`.
  - Nach einem Klick auf `#start` gibt es weiter genau eine Leiste.
- [ ] **Step 3:** Beide Tests schlagen fehl.
- [ ] **Step 4:** Das Verhalten umsetzen.
- [ ] **Step 5:** `check.js` und `check-view.js share entries files server` laufen durch.
- [ ] **Step 6:** Commit `feat: files open in the chat shell, the bar also comes through --share`.

---

### Task 4: Die Leiste in der Chat-Shell mit Geräten

**Files:**
- Modify: `views/chat.html`, `views/chat.js`, `views/phone.js`, `views/device.js`
- Create: `src/check-shell.js`
- Test: `src/check-shell.js` (Abschnitte `bar devices phone arrows`)

**Interfaces:**
- Consumes: `devicePreview`, `sendView`, `/liascript/chat-devices.html`
- Produces:
  - DOM: `<header id="top">` mit `#home`, `<nav id="path" data-target="course">`, `#devices`, `#browse`, `#phone`, `#chat-button`, danach `<div id="row" hidden>` mit `#device #rotate #fit #actual #scaling #size`
  - DOM: `<div id="view"><div id="holder"><iframe id="course" name="course" …></div></div>`
  - CSS-Variable `--top` am `body`, von einem `ResizeObserver` auf `#top` gesetzt, Startwert 36 px, unter 768 px 32 px
  - `devicePreview(el, text = (s) => s)`. Optgruppen (`Phones`, `Tablets`, `Desktop & beamer`), `Responsive (fill window)` und `Scaling N %` laufen durch `text`. Neu ist `retranslate()`, das `localize()` in `chat.js` aufruft. `view.html` übergibt kein `text`.
  - `preview.setEnabled(on)`: in `chat.js` nur bei `isPlayer()` ohne `body.phone`. Aufruf nach jedem `load` des Frames, und `phone.js` ruft beim Wechsel der Breite `window.updateDevices()` auf.
  - `src/check-shell.js`: startet `dist/index.js --mcp -i <Datei>` in einem temporären Ordner, mit eigenem `HOME` und einem freien Port. Die Verbindung hält offen, wer stdin offen lässt. Hilfsfunktionen wie in `check-view.js`, nur Loopback ist erlaubt. Es ruft nie die Tools `chat` oder `goto` auf, solange keine Shell verbunden ist, denn sonst öffnet sich ein echter Browser.

Layout:
- `#top` ist `position: fixed` über die ganze Breite und liegt über dem Chat (`z-index: 2`). `#peek` und `#switch` behalten ihre Ebenen.
- `#view` bekommt die bisherigen Regeln von `#course`: `fixed`, `top: var(--top)`, Breite abzüglich `--dock`, wenn angedockt, auf dem Handy abzüglich `--switch-h`. Die Regeln für `body.docked`, `body.phone` und `[data-view='chat']` gelten dann für `#view`. `body.dragging #course` bleibt.
- `#course` füllt `#holder`. `.device` und `.scroll` werden wie in `view.html` gestaltet, aber mit den Farben der Shell.
- Unter 768 px sind `#devices`, `#row` und `#chat-button` ausgeblendet, vom Pfad bleibt nur der Link `.folder`.

`#home`, `#browse` und `#phone` ziehen mit ihren Handlern um. Pfad, Haus und Ausklappfelder folgen in Aufgabe 5, der Chat-Knopf in Aufgabe 6. Bis dahin ist er leer und ausgeblendet. `#files` und sein Code bleiben bis Aufgabe 5.

- [ ] **Step 1: Tests schreiben:**
  - `bar`: bei 1280 px Breite jeweils mit Chat offen und geschlossen, bei 390 px in Kurs- und Chatansicht. `#top` ist sichtbar, 36 px bzw. 32 px hoch, `#view` beginnt an der Unterkante von `#top`, und es gibt keinen waagerechten Überlauf. `#home` und `#browse` sind sichtbar, weder `#bar` noch `#panel` enthalten `#home`, `#browse` oder `#phone`.
  - `devices`: Mit „Devices“ ist `#top` 72 px hoch. `window.__mark` im Kurs überlebt den Wechsel auf das iPhone, der Kurs lädt also nicht neu. Auf `/home` ist „Devices“ deaktiviert, die gespeicherte Auswahl bleibt gleich. `/device?…#2` öffnet Zeile und Folie 2, danach enthält die Adresse `chat.html`.
  - `phone` (Review Focus 3): mit gespeichertem `{open: true, device: 'iphone'}`. Bei 390 px hat `#course` keine Skalierung und füllt `#view`. Bei 1280 px wird das iPhone angewendet, `window.__mark` ist noch da.
  - `arrows`: Prüfung und Matrix aus `check-view.js`, mit geschlossenem und ab 768 px auch angedocktem Chat.
- [ ] **Step 2:** `node src/check-shell.js` schlägt fehl (`#top` fehlt).
- [ ] **Step 3:** DOM und Layout umsetzen.
- [ ] **Step 4:** `devicePreview` anbinden. Mit `/chat-devices.html` folgen `setOpen(true)` und `replaceState` auf `chat.html` mit gleicher Abfrage und gleichem Hash. Übersetzungen ergänzen: `Devices`/`Geräte`, `Preview on different devices`/`Vorschau auf verschiedenen Geräten`, `Rotate`/`Drehen`, `Fit`/`Anpassen`, `Phones`/`Handys`, `Desktop & beamer`/`Desktop & Beamer`, `Responsive (fill window)`/`Responsiv (ganzes Fenster)`, `Scaling`/`Skalierung`.
- [ ] **Step 5:** `check-shell.js`, `check.js` und `check-view.js devices compact` laufen durch.
- [ ] **Step 6:** Commit `feat: the chat shell has the bar with the device preview`.

---

### Task 5: Dateien, Startkurs, Webseite und Handy

**Files:**
- Modify: `views/chat.html`, `views/chat.js`, `views/phone.js`
- Test: `src/check-shell.js` (Abschnitte `files popovers phone`)

**Interfaces:**
- Consumes: `Bar.render`, `Bar.parse`, `Bar.searchOf`, `Bar.projectLink`, `shell({kind})`, `webPage()`, `showShare()`
- Produces: `showPath()`, `openPopover(el: HTMLElement | null)` (`null` schließt alle), `rememberClick(e)` wie in `view.html`

Verhalten:
- **Pfad:** Beim Kurs und bei Dateien wie auf main, auf einer Liste der Ordner, bei einer Webseite „Project folder“ und deren Host. Er folgt jedem `load` und den Meldungen der Webseite (`m.web`). Seine Links laden in `#course`, der Chat bleibt, wie er ist.
- **Haus:** immer sichtbar. Es ist deaktiviert, wenn es keinen Startkurs gibt oder er schon offen ist. `showHome()` setzt dafür `disabled` statt `hidden`.
- **Nicht lesbarer Frame:** Passt der gemerkte Klick, setzt die Shell Adresse, Titel (Dateiname) und Pfad. Dem Agenten meldet sie wie bei einer Liste `{file: '', title: '/home/…'}`. Eine lesbare Datei ohne Titel zeigt ebenfalls ihren Namen.
- **Projektlinks:** `agent.js` behält seinen Vorrang bei `agent:`- und externen Links. Für alles andere gilt `projectLink` im Frame.
- **Ausklappfelder:** `#address` und `#share` werden Geschwister von `#top`, liegen rechts unter der Leiste (`top: var(--top)`) und sind höchstens so breit wie das Fenster. Immer ist nur eines offen. Escape schließt es, der Fokus geht zurück zu seinem Knopf (`#browse` oder `#phone`). Beide Knöpfe bekommen `aria-expanded`. `#share` kann sich wie bisher auch durch `show` oder einen Fehler öffnen und schließt dann `#address`.
- **Handy:** Haus, Pfad und eine abgeschickte Webadresse rufen `shell({ kind: 'goto' })` auf. Das führt in `phone.js` schon zur Kursansicht. Wer nur ein Ausklappfeld öffnet, wechselt die Ansicht nicht.
- **Entfällt:** `#files`, `filesButton`, `courseFolder()` und die zugehörigen Texte.

- [ ] **Step 1: Tests schreiben:**
  - `files`: Liste, Bild, Textdatei und PDF über den Pfad und die Liste öffnen. Bei offenem und geschlossenem Chat bleibt `#chat.open` gleich, der Pfad stimmt, und F5 führt zur selben Datei zurück. Ein PDF-Link im Kurs öffnet im Frame ohne neuen Tab. `#home` ist auf dem Startkurs deaktiviert und führt von einer Datei dorthin zurück. Ein Kurs mit `<img src=x onerror=…>` im Dateinamen erzeugt kein Element.
  - Review Focus 2: Ein nicht lesbarer Frame (ein Test ersetzt `contentWindow` durch einen Getter, der `SecurityError` wirft) nach einem Klick auf `a.pdf`: Der Pfad zeigt `a.pdf`, die Adresse endet auf `?/home/a.pdf`.
  - `popovers`: Wird `#browse` geöffnet, während `#share` offen ist, schließt sich `#share`. Escape schließt, danach hat der Knopf den Fokus. Beide Felder liegen bei 320, 390 und 1280 px ganz im Fenster. `#share` wird mit einem simulierten `POST /share` und einer `{share}`-Nachricht getestet, ohne WebRTC.
  - `phone`: Bei 390 px in der Chatansicht führen Haus, Pfad und eine abgeschickte Adresse zu `body.dataset.view === 'course'`, der Klick auf `#browse` nicht. Mit `--proxy off` ist `#browse` ausgeblendet. `#phone` erscheint erst nach `{share}`, und „Stop sharing“ ist in beiden Ansichten erreichbar.
- [ ] **Step 2:** Die neuen Abschnitte schlagen fehl.
- [ ] **Step 3:** Das Verhalten umsetzen. Neue Texte: `Project folder`/`Projektordner`, `Files`/`Dateien`, `Web page`/`Webseite`, `Phone`/`Handy`.
- [ ] **Step 4:** `check-shell.js` und `check.js` laufen durch. Den Proxy aus Aufgabe 3 in `check-shell.js` mit `chat.html` wiederholen: genau ein `#top`, alle Links beginnen mit `BASE`.
- [ ] **Step 5:** Commit `feat: files, start course, web page and phone are in the bar of the chat shell`.

---

### Task 6: Der Agent in der Leiste

**Files:**
- Modify: `views/chat.html`, `views/chat.js`
- Test: `src/check-shell.js` (Abschnitt `chat`)

**Interfaces:**
- Consumes: `--top`, `showAgents()`, `Avatar.bot(agent, 22)`, `applyDock()`, `clamp()`
- Produces: `#chat-button` mit Gesicht, Name und grünem Punkt. `aria-expanded` folgt `#chat.open`, `aria-label` ist der Name des Agenten, ohne Agent `LiaAgent`.

Verhalten:
- Der Knopf schaltet `#chat.open` um. Geschlossen ist `#chat` unsichtbar (`#chat:not([open]) { display: none }`). Offen behält er `#who` zum Ziehen und Schließen. `showAgents()` aktualisiert beide.
- **Fokus:** Schließt man den Chat über `#who`, geht der Fokus auf `#chat-button`.
- **Angedockt:** `#chat` beginnt bei `top: var(--top)`. Alle Höhen von `#panel` ziehen `--top` ab, auch auf dem Handy und bei `height`/`max-height` des schwebenden Chats.
- **Schwebend:** `clamp()` begrenzt `bottom` auf `innerHeight - rect.height - top`. Bei geschlossenem Chat macht `clamp()` nichts, denn seine Höhe ist dann 0. Beim Ändern der Größe ist die größte Höhe `innerHeight - bottom - chrome - top`. Wächst `#top` (Gerätezeile), läuft `applyDock()` erneut.
- Auf dem Handy bleibt alles in `phone.js`. Dort gibt es keinen Chat-Knopf.

- [ ] **Step 1: Abschnitt `chat` schreiben** (1280 × 800):
  - Schließen und Öffnen über Knopf und `#who`. Geschlossen ist nur noch `#chat-button` vom Agenten zu sehen, auch auf Liste, Bild und PDF. Haus, Pfad, Geräte und Webseite ändern `#chat.open` nicht.
  - Nach einer Agenten-Nachricht mit `set_agent` zeigen Knopf und `#who` denselben Namen.
  - Angedockt gilt `#chat.top === #top.bottom`, mit und ohne Gerätezeile, und `#say` liegt ganz im Fenster.
  - Review Focus 4: Mit `right: 0px; bottom: 5000px` im gespeicherten Layout liegt `#chat.top` nach dem Laden nicht über `#top.bottom`. Dasselbe gilt nach dem Ziehen nach ganz oben, nach dem Vergrößern und nach dem Öffnen der Gerätezeile.
- [ ] **Step 2:** `node src/check-shell.js chat` schlägt fehl.
- [ ] **Step 3:** Das Verhalten umsetzen.
- [ ] **Step 4:** `check-shell.js` läuft komplett durch, einschließlich `arrows` mit angedocktem Chat, und `check.js` ebenso.
- [ ] **Step 5:** Commit `feat: the agent is always visible in the bar`.

---

### Task 7: Dokumentation, Bilder und Review

**Files:** `README.md`, `CLAUDE.md`, `src/screenshots.js`, `pics/chat/*.png`, Spec

- [ ] **Step 1:** In `src/screenshots.js` die Markierungen 6 bis 9 an die Leiste anpassen: `#browse`, `#path`, `#home`, `#phone`. `#files` durch einen Klick auf den Ordner im Pfad ersetzen. Die Bilder für Adresse und Teilen zeigen das Ausklappfeld statt `#panel`, das Bild für den geschlossenen Chat die Leiste. Skript ausführen und jedes geänderte Bild ansehen.
- [ ] **Step 2:** README: „The chat“, „Files, other courses and web pages“, „On a phone“, `--share` und die Legende der Nummern beschreiben die neuen Orte. Der Hinweis „Without `--mcp`“ bei der Leiste wird durch eine Beschreibung für beide Modi ersetzt.
- [ ] **Step 3:** `CLAUDE.md`: Leiste, `--top`, `bar.js`, `check-shell.js` und die neuen Routen beschreiben. Alte Stellen zu `⌂ Start`, 📁, 🌐 und 📱 korrigieren.
- [ ] **Step 4:** Spec: den offenen Punkt zum Handy, die Projektlinks, `originOf()` und `--share` ohne `--mcp` als entschieden eintragen.
- [ ] **Step 5:** `npm run build`, dann alle drei Prüfskripte komplett. Firefox headless: Leiste, PDF öffnen und F5 einmal prüfen. Was nicht geprüft wurde (echtes Handy, echtes WebRTC im Browser), kommt in den Bericht.
- [ ] **Step 6:** Commit `docs: the bar of the chat shell`.
- [ ] **Step 7:** Ein unabhängiger Review des ganzen Branches, auch der Commits auf `feat/tool-bar` seit `d333a5e`, die noch kein Review hatten. Bestätigte Funde werden mit Test behoben. Danach entscheidet der Nutzer über Merge und Push.
