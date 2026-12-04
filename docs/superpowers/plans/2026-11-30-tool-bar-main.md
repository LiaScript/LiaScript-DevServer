# Werkzeugleiste (main) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Auf main zeigt eine feste Leiste über dem Kurs Startkurs, Dateipfad und Geräte-Vorschau, ohne Bedienelemente
von LiaScript zu verdecken. Das funktioniert auch über die Netzwerkadresse.

**Architecture:** `views/view.html` (Adresse `/view`) ersetzt `views/device.html`: Leiste, einklappbare Gerätezeile und
der unveränderte Player in einem iframe. Die Gerätelogik liegt in `views/device.js`, damit mcp sie übernehmen kann. Der
Server bildet alle Kursadressen mit einer Funktion. Den Host dafür nimmt er bei Anfragen aus der Anfrage selbst.

**Tech Stack:** TypeScript, Express 4, Handlebars, Vanilla-JS ohne Build für `views/`, Parcel 2. Geprüft wird mit Node
`assert` und Playwright (headless), ohne neue Abhängigkeit in `package.json`.

**Spec:** `docs/superpowers/specs/2026-11-30-tool-bar-design.md`. Dieser Plan setzt „Schritt 1: main“ um. Schritt 2
(mcp) bekommt nach dem Merge von main in mcp einen eigenen Plan.

## Global Constraints

- Arbeit auf dem Branch `feat/tool-bar`, abgezweigt von `main`. Kein Push, kein Versionssprung.
- Nur die Dateien der Aufgabe stagen: Im Arbeitsverzeichnis liegen fremde, nicht versionierte Dateien, auch
  `views/teachers.js`. Commits enden mit `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- `/liascript/index.html?…` bleibt ohne Leiste. `gotoScript` sowie Signaturen und Rückgaben von `start`, `gotoLine`
  und `stop` bleiben unverändert. Keine neue Kommandozeilen-Option.
- Mit `--test` bleiben `.md`-Umleitung und ausgegebene Adressen wie heute.
- Der iframe wird nur in der Größe geändert, nie im DOM verschoben. Er behält
  `allow="autoplay; fullscreen; microphone; camera; clipboard-write"`.
- localStorage-Schlüssel `liascript-devserver:previewDevice`, neues Feld `open`, Standard `false`.
- Texte der Oberfläche auf Englisch, genau so: `Back to the start of the course`, `Project folder`, `Devices`. Schmal
  hat der Geräte-Knopf nur ein Icon, sein `aria-label` ist immer `Preview on different devices`.
- Leiste 48 px hoch, Klickflächen mindestens 44 px, schmales Layout unter 768 px. Schrift `system-ui`, nichts aus dem
  Netz. Linien-Icons mit 2 px Strich wie im Entwurf B, sichtbarer Fokusrahmen (2 px in `brand`).
- Farben hell/dunkel: `bg` #ffffff/#121a1b, `surface` #f4f7f7/#1a2324, `border` #dfe6e6/#2c3839, `ink`
  #121a1b/#e8eeee, `ink-muted` #4a5658/#a3b0b1, `brand` #0b7a80/#4fd0d6, `on-accent` #ffffff/#121a1b.
- Code-Stil wie in der jeweiligen Datei, knappe englische Kommentare. Tests laufen gegen den Build: erst
  `npm run build`, dann `node src/check-view.js <Abschnitt>`. Ohne Abschnitt laufen alle.
- Browser nur headless, kein sichtbares Fenster. Playwright wie auf mcp: `PLAYWRIGHT_MODULE_PATH`, sonst `playwright`,
  dazu `PLAYWRIGHT_CHROMIUM_PATH`. Auf diesem Rechner:
  `export PLAYWRIGHT_MODULE_PATH=~/.npm/_npx/9833c18b2d85bc59/node_modules/playwright-core PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium`

## Review Focus

1. **Pfad mit Leerzeichen und Umlauten** (`Kurs 1/übung.md`): Die Leiste zeigt ihn lesbar, der Ordner-Link öffnet den
   richtigen Ordner. (Aufgabe 3)
2. **Kurs-URL mit eigener Abfrage** (`?http://host/README.md?a=1&b=%20x`): Umleitung und Adressabgleich lassen sie
   Zeichen für Zeichen unverändert. (Aufgaben 2 und 3)
3. **Kaputte oder bösartige Abfrage** (`?<img src=x onerror=…>`, `%E0%A4%A`): Die Leiste bleibt bedienbar, nichts davon
   wird als HTML ausgeführt. (Aufgabe 3)
4. **localStorage gesperrt oder mit kaputtem Inhalt:** Leiste und Kurs laden trotzdem, die Gerätezeile ist zu.
   (Aufgabe 2)
5. **Tiefer Ordner und langer Dateiname:** weder bei 390 noch bei 1280 px seitliches Scrollen, der Dateiname bleibt
   sichtbar. (Aufgabe 3)

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/lib.ts` | Kursadressen, Routen `/start`, `/view`, `/view-devices`, `/device`, `/liascript/device.js` |
| `views/view.html` (neu, ersetzt `device.html`) | Leiste, Pfad, Abgleich von Adresse und Titel, Hell/Dunkel |
| `views/device.js` (neu) | Geräteliste, Größenberechnung, Speichern |
| `views/main.hbs` | Link zum Startkurs |
| `src/check-view.js` (neu, nicht im npm-Paket) | Prüfung in den Abschnitten `server`, `devices`, `path`, `entries`, `arrows` |
| `README.md`, `.npmignore` | Adressen und Beschreibung der Leiste, `docs` ausschließen |

---

### Task 1: Adressen mit dem richtigen Host und `/start`

Behebt den Netzwerkfehler, noch ohne Leiste.

**Files:**
- Create: `src/check-view.js`
- Modify: `src/lib.ts` (Route `/home*`, Ausgabe am Ende von `start()`), `views/main.hbs`, `.npmignore`

**Interfaces:**
- Produces in `src/lib.ts`:
  - `function originOf(req: express.Request): string` auf Modulebene → `${req.protocol}://${req.get('host')}`. Der Name
    ist Absicht: Auf mcp gibt es `originOf` schon, beim Merge bleibt dort die mcp-Fassung.
  - `courseURL(origin: string, file: string): string` innerhalb von `start()` → mit `testOnline`
    `https://LiaScript.github.io/course/?${origin}/${file}`, sonst `${origin}/liascript/index.html?${origin}/${file}`.
    Aufgabe 4 ändert nur diesen zweiten Pfad.
- Produces in `src/check-view.js`:
  - `serve(input: string, ...args: string[]): Promise<{ port, origin, log(): string, stop(): void }>` startet
    `dist/index.js` im Testprojekt auf einem freien Port, mit `origin = http://localhost:<port>`
  - `get(url, headers = {}): Promise<{ status, location, body }>` mit `http.request`, folgt keiner Umleitung
  - `sections`, ein Objekt `{ name: async () => void }`. Am Ende werden alle Server und das temporäre Projekt entfernt,
    auch nach einem Fehler. Ein Fehler ergibt Exit-Code 1.
  - Testprojekt: `README.md` (drei Folien `# Start`, `## Two`, `## Three`), `unit-2/respiration.md` (zwei Folien,
    Titel `# Respiration`), `Kurs 1/übung.md` sowie
    `a-long-folder-name/another-long-folder-name/a-very-long-file-name-for-a-course.md`

- [ ] **Step 1: Branch anlegen, Spec und Plan committen**

```bash
git switch -c feat/tool-bar
echo docs >> .npmignore
git add .npmignore docs/superpowers/specs/2026-11-30-tool-bar-design.md docs/superpowers/plans/2026-11-30-tool-bar-main.md
git commit -m "docs: design and plan of the tool bar" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Vorher mit `tail -c1 .npmignore | xxd` prüfen, ob die Datei mit einem Zeilenumbruch endet, sonst erst einen ergänzen.

- [ ] **Step 2: Testgerüst und Abschnitt `server` schreiben**

```js
sections.server = async () => {
  const PLAYER = '/liascript/index.html?' // Task 4: '/view?'
  const file = await serve('README.md')
  const other = `127.0.0.1:${file.port}` // not the configured hostname
  const at = (p, host = other) => get(file.origin + p, { Host: host })

  assert.strictEqual((await at('/start')).location, `http://${other}${PLAYER}http://${other}/README.md`)
  assert.strictEqual(
    (await at('/home/unit-2/respiration.md')).location,
    `http://${other}${PLAYER}http://${other}/unit-2/respiration.md`, // one slash after the host
  )
  const list = (await at('/home/unit-2')).body
  assert.ok(list.includes(`http://${other}/home/unit-2/respiration.md`))
  assert.ok(!list.includes('localhost'))
  assert.match(list, /<a [^>]*href=["']\/start["'][^>]*>\s*Back to the start of the course\s*<\/a>/)

  const lan = /on your network:\s+(\S+)/.exec(file.log())[1]
  const host = new URL(lan).host
  assert.strictEqual(lan, `http://${host}${PLAYER}http://${host}/README.md`)
  assert.notStrictEqual(new URL(lan).hostname, 'localhost')

  const folder = await serve('.')
  assert.strictEqual((await get(folder.origin + '/start')).location, '/home')
  assert.ok(!(await get(folder.origin + '/home')).body.includes('Back to the start of the course'))
  assert.match(folder.log(), new RegExp(`local:\\s+http://localhost:${folder.port}\\n`))

  const test = await serve('README.md', '--test')
  const online = 'https://LiaScript.github.io/course/?'
  assert.ok(test.log().includes(`${online}http://localhost:${test.port}/README.md`))
  assert.match(test.log(), /on your network:\s+https:\/\/LiaScript\.github\.io\/course\/\?http:\/\/(?!localhost)\S+\/README\.md/)
  // unchanged, with its double slash and the configured host
  assert.strictEqual(
    (await get(test.origin + '/home/README.md', { Host: `127.0.0.1:${test.port}` })).location,
    `${online}http://localhost:${test.port}//README.md`,
  )
  assert.ok(!(await get(test.origin + '/home')).body.includes('Back to the start of the course'))
}
```

- [ ] **Step 3: Test ausführen, er muss fehlschlagen**

Run: `npm run build && node src/check-view.js server`
Expected: FAIL beim ersten `assert`, weil es `/start` noch nicht gibt.

- [ ] **Step 4: `originOf`, `courseURL` und `/start` einbauen**

- `GET /start` leitet mit `project.readme` zu `courseURL(originOf(req), project.readme)` um, sonst zu `/home`.
- Die `.md`-Umleitung nutzt `courseURL(originOf(req), <Pfad ohne führende Schrägstriche>)`. Mit `testOnline` bleibt die
  heutige Zeile stehen. Die Links der Dateiliste nutzen `originOf(req)`.
- Ausgabe und `open()`: Beide Adressen kommen aus `startURL(origin: string): string` (mit `project.readme`
  `courseURL(origin, project.readme)`, sonst `origin`). Der Aufruf erfolgt einmal mit `hostname` und einmal mit
  `ip.address()`. Nichts im fertigen Text ersetzen, denn der Hostname kann auch im Pfad vorkommen.
- `main.hbs` zeigt den Link unter den Ordner-Links, wenn `start` gesetzt ist. `res.render` bekommt
  `start: !!project.readme && !testOnline`.

- [ ] **Step 5: Test ausführen**

Run: `npm run build && node src/check-view.js server`
Expected: PASS, Exit-Code 0.

- [ ] **Step 6: Commit**

```bash
git add src/lib.ts src/check-view.js views/main.hbs
git commit -m "fix: listing, .md redirect and network address use the right host, add /start" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Kursansicht `/view` mit einklappbarer Gerätezeile

**Files:**
- Create: `views/device.js`, `views/view.html`
- Delete: `views/device.html`
- Modify: `src/lib.ts` (Route `/device` und neue Routen vor `/liascript/*`)
- Test: `src/check-view.js`, Abschnitt `devices`

**Interfaces:**
- Consumes: `serve`, `get`, `sections` aus Aufgabe 1.
- Produces:
  - `window.devicePreview(el): { setOpen(open: boolean): void, layout(): void }` in `views/device.js`, ein klassisches
    Skript. `el` enthält die Elemente
    `{ button, row, device, rotate, fit, actual, scaling, size, stage, holder, frame }`. Das Skript sucht selbst keine
    IDs. Es füllt die Auswahllisten, setzt `aria-expanded` an `button` und `hidden` an `row`, speichert jede Änderung
    und beobachtet `stage` mit einem `ResizeObserver`.
  - IDs in `view.html`: `#start`, `#path`, `#devices`, `#row`, `#stage`, `#holder`, `#frame`. Die Elemente in `#row`
    behalten ihre IDs aus `device.html`: `#device`, `#rotate`, `#fit`, `#actual`, `#scaling`, `#size`.
  - Routen: `/view` (`view.html`), `/view-devices` (dieselbe Datei, das ist die Markierung für eine offene
    Gerätezeile), `/device` (Umleitung zu `/view-devices` mit unveränderter Abfrage) und `/liascript/device.js`. Beide
    Dateien werden mit `Cache-Control: no-cache` ausgeliefert. Ohne Abfrage leiten `/view`, `/view-devices` und
    `/device` zu `/start` um.
  - `openPage(url, { width = 1280, height = 800, init } = {}): Promise<Page>` in `src/check-view.js`: eigener Kontext
    je Seite, `init` läuft über `addInitScript`. Wartet bis `#lia-btn-prev` da ist, auf `/view` im Frame, sonst auf der
    Seite selbst. `course(page)` gibt den Playwright-Frame von `#frame` zurück.

- [ ] **Step 1: Abschnitt `devices` schreiben**

```js
sections.devices = async () => {
  const s = await serve('README.md')
  const q = `?${s.origin}/README.md`
  const KEY = 'liascript-devserver:previewDevice'
  const full = (p) => p.evaluate(() => {
    const f = document.querySelector('#frame').getBoundingClientRect()
    return [f.left, f.top, f.width, f.height].map(Math.round)
  })

  // the own query of a course survives the redirect
  const raw = `${q}?a=1&b=%20x`
  assert.strictEqual((await get(s.origin + '/device' + raw)).location, '/view-devices' + raw)
  for (const p of ['/view', '/view-devices', '/device'])
    assert.strictEqual((await get(s.origin + p)).location, '/start')

  // an iPhone of the old preview does not apply by itself
  const old = await openPage(s.origin + '/view' + q, {
    init: `localStorage.setItem('${KEY}', JSON.stringify({ device: 'iphone', zoom: 'fit', scaling: 1 }))`,
  })
  assert.deepStrictEqual(await full(old), [0, 48, 1280, 752])
  assert.strictEqual(await old.isVisible('#row'), false)

  // open: the saved device, without a reload; closed: the whole window again
  await course(old).evaluate(() => (window.kept = true))
  await old.click('#devices')
  assert.strictEqual(await old.getAttribute('#devices', 'aria-expanded'), 'true')
  assert.strictEqual(await old.inputValue('#device'), 'iphone')
  assert.strictEqual(await course(old).evaluate(() => innerWidth), 393)
  await old.selectOption('#device', 'tablet')
  assert.strictEqual(await course(old).evaluate(() => innerWidth), 820)
  assert.strictEqual(await old.evaluate((k) => JSON.parse(localStorage.getItem(k)).open, KEY), true)
  await old.click('#devices')
  assert.deepStrictEqual(await full(old), [0, 48, 1280, 752])
  assert.strictEqual(await course(old).evaluate(() => window.kept), true)

  // the old address: row open, slide kept, marker gone
  const dev = await openPage(s.origin + '/device' + q + '#2')
  assert.strictEqual(await dev.isVisible('#row'), true)
  assert.strictEqual(dev.url(), s.origin + '/view' + q + '#2')
  assert.strictEqual(await course(dev).evaluate(() => location.hash), '#2')

  // broken or blocked storage (the player needs its own, so only our key is blocked)
  for (const init of [
    `localStorage.setItem('${KEY}', '{broken')`,
    `for (const m of ['getItem', 'setItem']) {
       const real = Storage.prototype[m]
       Storage.prototype[m] = function (k) {
         if (k === '${KEY}') throw new Error('blocked')
         return real.apply(this, arguments)
       }
     }`,
  ]) {
    const p = await openPage(s.origin + '/view' + q, { init })
    assert.strictEqual(await p.isVisible('#row'), false)
    await p.click('#devices')
    assert.strictEqual(await p.isVisible('#row'), true)
  }

  // in any frame: the bare course, never a bar in the bar
  const outer = await openPage(s.origin + '/view' + q)
  await outer.evaluate((u) => (document.querySelector('#frame').src = u), '/view' + q + '#2')
  await outer.waitForFunction(() => document.querySelector('#frame').contentWindow.location.pathname === '/liascript/index.html')
  assert.strictEqual(await course(outer).evaluate(() => location.hash), '#2')
  assert.strictEqual(await course(outer).$('#devices'), null)
}
```

`init` läuft in jedem Dokument, also auch nach einem Neuladen und im Frame. Deshalb lädt dieser Test die Seiten mit
gesetztem `init` nicht neu.

- [ ] **Step 2: Test ausführen, er muss fehlschlagen**

Run: `npm run build && node src/check-view.js devices`
Expected: FAIL beim ersten `assert`, weil `/device` noch nicht umleitet.

- [ ] **Step 3: `views/device.js` aus dem Skript von `device.html` bauen**

`DEVICES`, `SCALINGS`, die Prüfung der gespeicherten Werte und die Berechnung in `layout()` unverändert übernehmen,
auch die Kommentare zum iframe. Neu ist nur `open`: Bei `false` gilt der Zweig für „Responsive“ mit dem Frame auf 100 %,
das gewählte Gerät bleibt aber gespeichert. Nur ein gespeichertes `open === true` öffnet die Zeile. `--bar` entfällt,
weil das Layout jetzt eine Flex-Spalte ist.

- [ ] **Step 4: `views/view.html` und die Routen bauen**

- `<head>`: Als Erstes ein Skript: Ist `window !== window.top`, folgt `window.stop()` und `location.replace` auf
  `BASE + '/liascript/index.html' + location.search + location.hash`. `BASE` ist
  `location.pathname.slice(0, location.pathname.lastIndexOf('/'))`. Alle Adressen der Seite beginnen mit `BASE` oder
  sind relativ (`liascript/device.js`), denn mcp liefert sie später auch unter einem Unterordner aus.
- `body` ist eine Flex-Spalte aus `header` (48 px), `#row` und `#stage` (`flex: 1; min-height: 0`). Die Stile von
  `#stage.scroll`, `#holder` und `iframe` bleiben samt `overflow: clip`. `[hidden]` braucht
  `display: none !important`, sonst blendet Flex `#row` nicht aus.
- `header` enthält `<a id="start">` (Haus, `title` und `aria-label` `Back to the start of the course`, Ziel
  `BASE + '/start'`), `<nav id="path" aria-label="Files">` (noch leer) und `<button id="devices">`. `#row` darf
  umbrechen. Das ✕ entfällt.
- Beim Laden: `devicePreview({…})` aufrufen. Endet der Pfad auf `/view-devices`, folgt `setOpen(true)` und
  `history.replaceState` auf `BASE + '/view'` mit unveränderter Abfrage und `#`. Danach bekommt der Frame
  `BASE + '/liascript/index.html' + location.search + location.hash`.
- Die Umleitung von `/device` schneidet `req.originalUrl` ab dem ersten `?` ab. `req.query` nicht verwenden, denn das
  würde die Kurs-URL umschreiben.

- [ ] **Step 5: Tests ausführen**

Run: `npm run build && node src/check-view.js devices && node src/check-view.js server`
Expected: beide PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib.ts src/check-view.js views/device.js views/view.html views/device.html
git commit -m "feat: course view with a bar, devices fold out below it" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Pfad, Adresse, Titel und Hell/Dunkel

**Files:**
- Modify: `views/view.html`
- Test: `src/check-view.js`, Abschnitt `path`

**Interfaces:**
- Consumes: `openPage`, `course` und die IDs aus Aufgabe 2.
- Produces in `view.html`:
  - `showPath(search: string): void` baut `#path` neu auf. Breit stehen dort `a`-Elemente für die Ordner und
    `<span class="file">`. Schmal ist nur `<a class="folder">` sichtbar. Welche Fassung sichtbar ist, entscheidet CSS
    (`@media (max-width: 767px)`).
  - `sync(): void` übernimmt Abfrage, `#` und Titel aus dem Frame und ruft `showPath` auf.
  - Klasse `dark` an `<html>`

- [ ] **Step 1: Abschnitt `path` schreiben**

```js
sections.path = async () => {
  const s = await serve('README.md')
  const view = (file, o) => openPage(`${s.origin}/view?${s.origin}/${file}`, o)
  const links = (p) => p.$$eval('#path a', (all) =>
    all.filter((a) => a.getClientRects().length).map((a) => [a.textContent.trim(), a.pathname]))

  let p = await view('unit-2/respiration.md')
  assert.deepStrictEqual(await links(p), [['Project folder', '/home'], ['unit-2', '/home/unit-2']])
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'respiration.md')
  await p.waitForFunction(() => /Respiration/.test(document.title))

  // spaces and umlauts: readable, and the link opens the folder
  p = await view('Kurs%201/%C3%BCbung.md')
  assert.strictEqual((await links(p))[1][0], 'Kurs 1')
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'übung.md')
  await p.click('#path a:has-text("Kurs 1")')
  await p.waitForSelector('a:has-text("übung.md")')

  // narrow: the file name is the link to its folder
  p = await view('unit-2/respiration.md', { width: 390, height: 844 })
  assert.deepStrictEqual(await links(p), [['respiration.md', '/home/unit-2']])

  const LONG = 'a-long-folder-name/another-long-folder-name/a-very-long-file-name-for-a-course.md'
  for (const [width, name] of [[390, '#path .folder'], [1280, '#path .file']]) {
    p = await view(LONG, { width, height: 844 })
    const at = await p.evaluate((name) => {
      const r = document.querySelector(name).getBoundingClientRect()
      const b = document.querySelector('#devices').getBoundingClientRect()
      return { over: document.documentElement.scrollWidth - innerWidth, w: r.width, right: r.right, devices: b.left, end: b.right }
    }, name)
    assert.ok(at.over <= 0 && at.w >= 60 && at.right <= at.devices && at.end <= width, JSON.stringify(at))
  }

  // another server: only its host (localhost and 127.0.0.1 are two origins)
  const foreign = `${s.origin}/view?http://127.0.0.1:${s.port}/README.md`
  p = await openPage(foreign)
  assert.deepStrictEqual(await links(p), [['Project folder', '/home']])
  assert.strictEqual((await p.textContent('#path .file')).trim(), `127.0.0.1:${s.port}`)
  p = await openPage(foreign, { width: 390, height: 844 })
  assert.deepStrictEqual(await links(p), [['Project folder', '/home']])

  // over the network address the course is our own
  p = await openPage(`http://127.0.0.1:${s.port}/start`)
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'README.md')

  // broken or hostile: text only, the bar works; these are no courses, so no openPage
  for (const bad of ['?<img src=x onerror="window.top.hit=1">', '?%E0%A4%A', `?${s.origin}/%E0%A4%A.md`]) {
    const raw = await newPage()
    await raw.goto(s.origin + '/view' + bad)
    await raw.waitForSelector('#path a')
    await raw.click('#devices')
    assert.strictEqual(await raw.isVisible('#row'), true)
    assert.strictEqual(await raw.$('#path img'), null)
  }

  // address: slide, own query, F5, another course, back
  const own = `${s.origin}/view?${s.origin}/README.md?a=1&b=%20x`
  p = await openPage(own + '#1')
  const entries = await p.evaluate(() => history.length)
  await course(p).click('#lia-btn-next')
  await p.waitForURL(own + '#2')
  assert.strictEqual(await p.evaluate(() => history.length), entries + 1, 'only the step of the course')
  await p.reload()
  await p.waitForFunction(() => document.querySelector('#frame').contentWindow.location.hash === '#2')
  assert.strictEqual(p.url(), own + '#2')

  p = await openPage(`${s.origin}/view?${s.origin}/README.md#1`)
  await course(p).click('#lia-btn-next')
  await p.waitForURL(/#2$/)
  await course(p).evaluate((u) => (location.href = u), `/liascript/index.html?${s.origin}/unit-2/respiration.md`)
  await p.waitForURL(/unit-2\/respiration\.md/)
  await p.waitForFunction(() => document.querySelector('#path .file').textContent.trim() === 'respiration.md')
  await p.goBack()
  await p.waitForURL(/README\.md#2$/)
  await p.waitForFunction(() => document.querySelector('#path .file').textContent.trim() === 'README.md')

  // to the files and back: course and slide are there again
  await p.click('#path a')
  await p.waitForURL(/\/home$/)
  await p.goBack()
  await p.waitForFunction(() => document.querySelector('#frame')?.contentWindow.location.hash === '#2')

  // not the player in the frame: everything stays
  const before = p.url()
  await p.evaluate(() => new Promise((done) => {
    const f = document.querySelector('#frame')
    f.addEventListener('load', done, { once: true })
    f.src = 'data:text/html,elsewhere'
  }))
  assert.strictEqual(p.url(), before)
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'README.md')

  // LiaScript's light and dark mode, also while the page is open
  p = await view('README.md')
  const dark = () => p.evaluate(() => document.documentElement.classList.contains('dark'))
  assert.strictEqual(await dark(), false)
  await course(p).evaluate(() => {
    const now = JSON.parse(localStorage.getItem('settings') || '{}')
    localStorage.setItem('settings', JSON.stringify({ ...now, light: false }))
  })
  await p.waitForFunction(() => document.documentElement.classList.contains('dark'))
  await p.reload()
  assert.strictEqual(await dark(), true)
}
```

Dazu kommt `newPage({ width, height, init } = {}): Promise<Page>` (Kontext und Seite, ohne `goto`), das auch
`openPage` benutzt.

- [ ] **Step 2: Test ausführen, er muss fehlschlagen**

Run: `npm run build && node src/check-view.js path`
Expected: FAIL beim ersten `assert`, weil `#path` leer ist.

- [ ] **Step 3: `showPath` bauen**

- Die Kurs-URL ist `search.slice(1)`, gelesen mit `new URL()`. Nur bei `origin === location.origin` gibt es Ordner und
  Dateinamen. Leere Pfadteile entfallen, weil alte Adressen `//` enthalten.
- Links behalten die kodierten Pfadteile, die Beschriftung ist dekodiert. Lässt sich ein Teil nicht dekodieren, wird er
  kodiert angezeigt. Ist die URL ungültig, gibt es nur den Link `Project folder`.
- Elemente nur mit `createElement` und `textContent` bauen, nie mit `innerHTML`. Lange Namen kürzt CSS mit
  `text-overflow: ellipsis`, die Ordner schrumpfen dabei vor dem Dateinamen.

- [ ] **Step 4: `sync` und Hell/Dunkel bauen**

- `sync` läuft nur, wenn der Pfad im Frame `BASE + '/liascript/index.html'` ist. Auf eine fremde Seite darf das Skript
  nicht zugreifen, deshalb steht der Zugriff in `try/catch`. Die Adresse ändert `sync` nur mit
  `history.replaceState(history.state, …)` und nur, wenn sie sich geändert hat.
- Bei jedem `load` des Frames: `pushState` und `replaceState` seines `history` umhüllen (erst das Original mit allen
  Argumenten, dann `sync()`, Rückgabewert weitergeben), auf `hashchange` und `popstate` hören, mit einem
  `MutationObserver` auf `head` den Titel verfolgen und `sync()` aufrufen. Nach einem Neuladen hat der Frame ein neues
  Fenster, deshalb geschieht das jedes Mal.
- `dark` gilt, wenn `JSON.parse(localStorage.getItem('settings')).light === false` ist. Das wird beim Laden und beim
  Ereignis `storage` geprüft, Fehler bedeuten hell. Die Farben sind CSS-Variablen mit den Werten aus den Global
  Constraints.

- [ ] **Step 5: Tests ausführen**

Run: `npm run build && node src/check-view.js path && node src/check-view.js devices`
Expected: beide PASS.

- [ ] **Step 6: Commit**

```bash
git add src/check-view.js views/view.html
git commit -m "feat: the bar shows the path and keeps address, title and theme in step" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Alle Einstiege zur neuen Ansicht, alten Knopf entfernen

**Files:**
- Modify: `src/lib.ts` (`courseURL`, `deviceButtonScript` samt vier Verwendungen), `README.md`
- Test: `src/check-view.js`, Abschnitt `server` (Konstante), neue Abschnitte `entries` und `arrows`

**Interfaces:**
- Consumes: alles aus den Aufgaben 1 bis 3, dazu `dist/lib.js`. Vor `start()` dort `init()` ohne Argument aufrufen,
  sonst sucht die Bibliothek `views/` unter `dist/`.

- [ ] **Step 1: Tests anpassen und schreiben**

In `server` wird `PLAYER` zu `'/view?'`. Neu:

```js
sections.entries = async () => {
  const s = await serve('README.md', '--live')
  const bare = await openPage(`${s.origin}/liascript/index.html?${s.origin}/README.md`)
  assert.strictEqual(await bare.$('#devices, button[title="Preview on different devices"]'), null)

  // live reload in the frame: slide and bar stay
  const p = await openPage(`${s.origin}/start`)
  await course(p).click('#lia-btn-next')
  await p.waitForURL(`${s.origin}/view?${s.origin}/README.md#2`)
  await p.evaluate(() => (window.shell = true))
  await course(p).evaluate(() => (window.old = true))
  fs.appendFileSync(path.join(PROJECT, 'README.md'), '\nchanged\n')
  await p.waitForFunction(() => {
    const w = document.querySelector('#frame').contentWindow
    return !w.old && w.document.querySelector('#lia-btn-prev')
  })
  assert.strictEqual(await p.evaluate(() => window.shell), true)
  assert.match(p.url(), /README\.md#2$/)

  // from the listing into the view and, with the house, back to the first course
  await p.click('#path a')
  await p.click('a:has-text("unit-2")')
  await p.click('a:has-text("respiration.md")')
  await p.waitForURL(`${s.origin}/view?${s.origin}/unit-2/respiration.md*`)
  await p.click('#start')
  await p.waitForURL(`${s.origin}/view?${s.origin}/README.md*`)

  // the library: gotoLine into the frame, LIA.lineGoto out of it
  const lib = require('../dist/lib.js')
  const port = await freePort()
  const calls = []
  lib.init()
  await lib.start(port, undefined, path.join(PROJECT, 'README.md'), undefined, false, false, false, (...a) => calls.push(a))
  try {
    const g = await openPage(`http://localhost:${port}/start`)
    await course(g).evaluate(() => (window.LIA.gotoLine = (n) => (window.line = n)))
    lib.gotoLine(7, '/README.md')
    await g.waitForFunction(() => document.querySelector('#frame').contentWindow.line === 7)
    await course(g).evaluate(() => window.LIA.lineGoto(3))
    for (let i = 0; i < 50 && !calls.length; i++) await new Promise((r) => setTimeout(r, 100))
    assert.deepStrictEqual(calls, [[3, '/README.md']])
    await g.context().close() // its event stream would keep the server open
  } finally {
    lib.stop()
  }
}

sections.arrows = async () => {
  const s = await serve('README.md')
  const q = `?${s.origin}/README.md#2`
  const ARROWS = ['lia-btn-prev', 'lia-btn-next']
  // what a click on the middle of an arrow hits, and where that is
  const hit = (id) => {
    const r = document.getElementById(id).getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    return { x, y, ok: document.elementFromPoint(x, y)?.closest('button')?.id === id }
  }
  let compared = 0
  for (const width of [390, 600, 767, 900, 1280])
    for (const mode of ['Textbook', 'Presentation', 'Slides'])
      for (const toc of [true, false]) {
        const init = `try {
          const now = JSON.parse(localStorage.getItem('settings') || '{}')
          localStorage.setItem('settings', JSON.stringify({ ...now, mode: '${mode}', table_of_contents: ${toc} }))
        } catch (e) {}`
        const bare = await openPage(`${s.origin}/liascript/index.html${q}`, { width, height: 752, init })
        const view = await openPage(`${s.origin}/view${q}`, { width, height: 800, init })
        for (const hidden of [false, true]) {
          for (const f of [bare, course(view)]) {
            if (hidden)
              await f.evaluate(() =>
                document.querySelector('.lia-canvas').classList.replace('lia-navigation--visible', 'lia-navigation--hidden'))
            await f.waitForTimeout(700) // LiaScript's transitions
          }
          for (const id of ARROWS) {
            const state = JSON.stringify({ width, mode, toc, hidden, id })
            if (!(await bare.evaluate(hit, id)).ok) {
              console.log('  LiaScript covers it itself:', state)
              continue
            }
            const inside = await course(view).evaluate(hit, id)
            assert.ok(inside.ok, 'in the frame: ' + state)
            const top = await view.evaluate(([x, y]) => {
              const r = document.querySelector('#frame').getBoundingClientRect()
              return document.elementFromPoint(r.left + x, r.top + y)?.id
            }, [inside.x, inside.y])
            assert.strictEqual(top, 'frame', 'over the frame: ' + state)
            compared++
          }
        }
        await bare.context().close()
        await view.context().close()
      }
  console.log(`  ${compared} of 120 arrows compared`)
  assert.ok(compared > 60, 'most states must be comparable')
}
```

`freePort(): Promise<number>` ist die Funktion, die auch `serve` für den Port nutzt. Die Einstellungen von LiaScript
müssen schon vor seinem Start gesetzt sein, deshalb stehen sie in `init`.

- [ ] **Step 2: Tests ausführen, sie müssen fehlschlagen**

Run: `npm run build && node src/check-view.js server; node src/check-view.js entries; node src/check-view.js arrows`
Expected: `server` schlägt fehl, weil die Adressen noch auf `/liascript/index.html?` zeigen. `entries` schlägt fehl,
weil der alte Knopf noch da ist. `arrows` schlägt dagegen nicht zwingend fehl, denn der Knopf erscheint nicht im Frame.
Auf der Vergleichsseite liegt er aber noch über Pfeilen, deshalb erscheinen Zeilen mit
`LiaScript covers it itself`. Die Anzahl der Vergleiche notieren.

- [ ] **Step 3: Umstellen**

`courseURL` zeigt ohne `testOnline` auf `${origin}/view?${origin}/${file}`. `deviceButtonScript` und seine vier
Verwendungen entfallen, `gotoScript` bleibt.

- [ ] **Step 4: Alle Tests ausführen**

Run: `npm run build && node src/check-view.js`
Expected: alle fünf Abschnitte PASS. `arrows` vergleicht mehr Pfeile als in Step 2, auch die linken Pfeile bei 390 und
600 px im Textbook-Modus. Für jede verbleibende Zeile `LiaScript covers it itself` kurz prüfen, ob dort wirklich
LiaScript selbst den Pfeil verdeckt oder aus dem Bild schiebt.

- [ ] **Step 5: README anpassen**

- In den Beispielen für `--input` und `--port` wird aus `/liascript/index.html?` jeweils `/view?`, bei der lokalen und
  bei der Netzwerkadresse. Das Beispiel zu `--test` bleibt.
- Nach dem Bild `pics/preview.gif` folgt ein kurzer englischer Absatz mit drei Punkten: was die Leiste zeigt (Haus, Pfad,
  Devices), dass `/liascript/index.html?…` den Kurs ohne Leiste zeigt und dass `/device` weiter funktioniert.

Run: `grep -n "liascript/index.html" README.md`
Expected: nur noch der Hinweis auf die Adresse ohne Leiste.

- [ ] **Step 6: Aussehen ansehen**

Headless Screenshots in den Scratchpad-Ordner machen, nicht ins Repo: `/view` bei 1280 und 390 px, jeweils hell und
dunkel, mit geschlossener und offener Gerätezeile. Mit dem Entwurf B1 (ohne Web page, Phone und Tutor) und B2
vergleichen: nichts überlappt, der Text ist lesbar, und die Icons sind vollständig.

- [ ] **Step 7: Paket prüfen und committen**

Run: `npm pack --dry-run --ignore-scripts 2>&1 | grep -E "views/(view|device)\.|docs/|check-view"`
Expected: nur `views/view.html` und `views/device.js`, kein `views/device.html`, kein `docs/`, kein `check-view.js`.

```bash
git add src/lib.ts src/check-view.js README.md
git commit -m "feat: courses open with the bar, the button over the arrow is gone" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
