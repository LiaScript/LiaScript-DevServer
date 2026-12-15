// End-to-end check of the course view against the BUILT server:
// `npm run build`, then `node src/check-view.js [section …]` (all by default).
// Works in a temporary project. The sections with a browser run it headless:
// Playwright comes from PLAYWRIGHT_MODULE_PATH, else the `playwright` package,
// PLAYWRIGHT_CHROMIUM_PATH names a Chromium if its own is missing.

const assert = require('assert')
const fs = require('fs')
const http = require('http')
const net = require('net')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')

const ROOT = path.join(__dirname, '..')
const PROJECT = fs.mkdtempSync(path.join(os.tmpdir(), 'liascript-view-'))

function write(file, text) {
  const full = path.join(PROJECT, file)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text)
}
write('README.md', '<!--\nauthor: Test\nlanguage: en\n-->\n\n# Start\n\nOne\n\n## Two\n\nTwo\n\n## Three\n\nThree\n')
write('unit-2/respiration.md', '# Respiration\n\nOne\n\n## In the cell\n\nTwo\n')
write('Kurs 1/übung.md', '# Übung\n\nEins\n')
const LONG = 'a-long-folder-name/'.repeat(9) + 'a-very-long-file-name-for-a-course.md'
write(LONG, '# Long\n\nOne\n')

write('pics/dot.png', Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
write('pics/sheet.pdf', `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`)

const servers = []

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.on('error', reject)
    probe.listen(0, () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

// the server on input, a path in the project
async function serve(input, ...args) {
  const port = await freePort()
  const child = spawn(process.execPath, [path.join(ROOT, 'dist/index.js'), '-p', port, '-i', input, ...args], {
    cwd: PROJECT,
  })
  let out = ''
  child.stdout.on('data', (c) => (out += c))
  child.stderr.on('data', (c) => (out += c))
  const server = {
    port,
    origin: `http://localhost:${port}`,
    log: () => out,
    stop: () => child.kill(),
  }
  servers.push(server)
  for (let i = 0; i < 100; i++) {
    if (/on your network:.*\n/.test(out)) return server
    if (child.exitCode !== null) break
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('the server did not start:\n' + out)
}

// one request, redirects are not followed
function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    http
      .get(url, { headers }, (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (c) => (body += c))
        res.on('end', () => resolve({ status: res.statusCode, location: res.headers.location, body }))
      })
      .on('error', reject)
  })
}

let browser

// a page in a context of its own, init runs in it and in its frames
async function newPage({ width = 1280, height = 800, init } = {}) {
  if (!browser) {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright')
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH })
  }
  const context = await browser.newContext({ viewport: { width, height } })
  // the player asks a proxy on the web for a course that it cannot load
  await context.route(
    (url) => /^https?:$/.test(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => route.abort(),
  )
  if (init) await context.addInitScript(init)
  return context.newPage()
}

// the frame of the course in the view
function course(page) {
  return page.mainFrame().childFrames()[0]
}

// opens a course, in the view or bare, and waits until it is there
async function openPage(url, options) {
  const page = await newPage(options)
  await page.goto(url)
  const inView = new URL(page.url()).pathname.startsWith('/view')
  await (inView ? page.frameLocator('#frame') : page).locator('#lia-btn-prev').waitFor({ state: 'attached' })
  return page
}

const sections = {}

sections.server = async () => {
  const PLAYER = '/view?'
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

  const lan = /on your network:\s+(\S+)/.exec(file.log())[1]
  const host = new URL(lan).host
  assert.strictEqual(lan, `http://${host}${PLAYER}http://${host}/README.md`)
  assert.notStrictEqual(new URL(lan).hostname, 'localhost')

  const folder = await serve('.')
  // in the view at once: the share page loads it in a frame, no tab. With
  // its own address in front, --share needs that too
  for (const p of ['/', '/start'])
    assert.strictEqual((await get(folder.origin + p)).location, folder.origin + '/view?/home')
  const testFolder = await serve('.', '--test')
  assert.strictEqual((await get(testFolder.origin + '/start')).location, testFolder.origin + '/home')
  assert.match(folder.log(), new RegExp(`local:\\s+http://localhost:${folder.port}\\n`))

  const test = await serve('README.md', '--test')
  const online = 'https://LiaScript.github.io/course/?'
  assert.ok(test.log().includes(`${online}http://localhost:${test.port}/README.md`))
  assert.match(
    test.log(),
    /on your network:\s+https:\/\/LiaScript\.github\.io\/course\/\?http:\/\/(?!localhost)\S+\/README\.md/,
  )
  // the configured host, not the one of the request
  assert.strictEqual(
    (await get(test.origin + '/home/README.md', { Host: `127.0.0.1:${test.port}` })).location,
    `${online}http://localhost:${test.port}/README.md`,
  )
  for (const p of ['/', '/start'])
    assert.strictEqual(
      (await get(test.origin + p, { Host: `127.0.0.1:${test.port}` })).location,
      `${online}http://localhost:${test.port}/README.md`,
    )

  // a tab gets listings and files below the bar, a frame and others as they are
  const tab = { 'Sec-Fetch-Dest': 'document' }
  for (const p of ['/home', '/home/unit-2', '/home/pics/dot.png', '/home/pics/sheet.pdf', '/home/Kurs%201']) {
    assert.strictEqual((await get(file.origin + p, tab)).location, file.origin + '/view?' + p)
    for (const headers of [{ 'Sec-Fetch-Dest': 'iframe' }, {}])
      assert.strictEqual((await get(file.origin + p, headers)).status, 200, p)
  }
  // with the query of the address
  assert.ok((await get(file.origin + '/home/pics/dot.png?x=1&y=%20', tab)).location.endsWith('/view?/home/pics/dot.png?x=1&y=%20'))

  // a link to a file is the file, as without /home, one to a folder stays
  // closed, and what does not exist is not found
  fs.symlinkSync('sheet.pdf', path.join(PROJECT, 'pics/linked.pdf'))
  fs.symlinkSync('missing.pdf', path.join(PROJECT, 'pics/broken.pdf'))
  fs.symlinkSync('../unit-2', path.join(PROJECT, 'pics/linked-folder'))
  for (const p of ['/pics/linked.pdf', '/home/pics/linked.pdf']) {
    const linked = await get(file.origin + p)
    assert.strictEqual(linked.status, 200, p)
    assert.ok(linked.body.startsWith('%PDF'), p)
  }
  assert.ok(!(await get(file.origin + '/home/pics/linked-folder')).body.includes('respiration.md'))
  for (const p of ['/home/pics/gone.pdf', '/home/pics/broken.pdf', '/home/gone']) {
    for (const headers of [tab, { 'Sec-Fetch-Dest': 'iframe' }]) {
      const gone = await get(file.origin + p, headers)
      assert.strictEqual(gone.status, 404, p)
      assert.ok(!gone.body.includes(PROJECT), 'no paths of the server')
    }
  }

  // --test has no bar
  const bare = await get(test.origin + '/home', tab)
  assert.strictEqual(bare.status, 200)
  assert.ok(!bare.body.includes('/view'))
}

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
  assert.strictEqual((await get(s.origin + '/device' + raw)).location, s.origin + '/view-devices' + raw)
  for (const p of ['/view', '/view-devices', '/device'])
    assert.strictEqual((await get(s.origin + p)).location, s.origin + '/start')

  // an iPhone of the old preview does not apply by itself
  const old = await openPage(s.origin + '/view' + q, {
    init: `localStorage.setItem('${KEY}', JSON.stringify({ device: 'iphone', zoom: 'fit', scaling: 1 }))`,
  })
  assert.deepStrictEqual(await full(old), [0, 36, 1280, 764])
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
  // KaiOS: the phone with its keypad fits the stage (CASE in device.js), 6 is the next slide
  assert.strictEqual(await old.isVisible('#keypad'), false)
  await old.selectOption('#device', 'kaios')
  assert.strictEqual(await old.isVisible('#keypad'), true)
  const fits = await old.evaluate(() => {
    const [p, s] = ['#phone', '#stage'].map((n) => document.querySelector(n).getBoundingClientRect())
    return p.top >= s.top && p.bottom <= s.bottom && p.height > s.height - 64
  })
  assert.ok(fits)
  await old.click('#keypad [data-key="6"]')
  await course(old).waitForFunction(() => location.hash === '#2')
  await old.selectOption('#device', 'tablet')
  assert.strictEqual(await old.isVisible('#keypad'), false)
  await old.click('#devices')
  assert.deepStrictEqual(await full(old), [0, 36, 1280, 764])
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
  // the number of hits: assert would print a whole element handle, without end
  assert.strictEqual((await course(outer).$$('#devices')).length, 0)
}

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
  await p.frameLocator('#frame').locator('a:has-text("übung.md")').waitFor()
  assert.strictEqual(p.url(), s.origin + '/view?/home/Kurs%201')

  // narrow: the file name is the link to its folder
  p = await view('unit-2/respiration.md', { width: 390, height: 844 })
  assert.deepStrictEqual(await links(p), [['respiration.md', '/home/unit-2']])

  for (const [width, name] of [[390, '#path .folder'], [1280, '#path .file']]) {
    p = await view(LONG, { width, height: 844 })
    const at = await p.evaluate((name) => {
      const r = document.querySelector(name).getBoundingClientRect()
      const b = document.querySelector('#devices').getBoundingClientRect()
      return { over: document.documentElement.scrollWidth - innerWidth, w: r.width, right: r.right, devices: b.left, end: b.right }
    }, name)
    assert.ok(at.over <= 0 && at.w >= 60 && at.right <= at.devices && at.end <= width, JSON.stringify(at))
  }
  // at 1280 px: the folders do not fit and give way, the whole name is there
  const fit = await p.evaluate(() => {
    const [folders, file] = ['.folders a', '.file'].map((name) => document.querySelector('#path ' + name))
    return [folders.scrollWidth > folders.clientWidth, file.scrollWidth <= file.clientWidth]
  })
  assert.deepStrictEqual(fit, [true, true])

  // another server: only its host (localhost and 127.0.0.1 are two origins)
  const foreign = `${s.origin}/view?http://127.0.0.1:${s.port}/README.md`
  p = await openPage(foreign)
  assert.deepStrictEqual(await links(p), [['Project folder', '/home']])
  assert.strictEqual((await p.textContent('#path .file')).trim(), `127.0.0.1:${s.port}`)
  p = await openPage(foreign, { width: 390, height: 844 })
  assert.deepStrictEqual(await links(p), [['Project folder', '/home']])

  // over the network address the course is our own
  p = await openPage(`http://127.0.0.1:${s.port}/view?http://127.0.0.1:${s.port}/README.md`)
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'README.md')

  // broken or hostile: text only, the bar works; these are no courses, so no openPage
  for (const bad of ['?<img src=x onerror="window.top.hit=1">', '?%E0%A4%A', `?${s.origin}/%E0%A4%A.md`]) {
    const raw = await newPage()
    await raw.goto(s.origin + '/view' + bad)
    await raw.waitForSelector('#path a')
    await raw.click('#devices')
    assert.strictEqual(await raw.isVisible('#row'), true)
    assert.strictEqual((await raw.$$('#path img')).length, 0)
  }

  const IMG = '<img src=x onerror="window.hit=1">'
  const evil = await newPage()
  await evil.goto(`${s.origin}/view?${s.origin}/${encodeURIComponent(IMG)}/${encodeURIComponent(IMG)}.md`)
  assert.strictEqual((await evil.textContent('#path .file')).trim(), IMG + '.md')
  assert.strictEqual((await links(evil))[1][0], IMG)
  await evil.waitForTimeout(300) // onerror would come later
  assert.strictEqual((await evil.$$('#path img')).length, 0)
  assert.strictEqual(await evil.evaluate(() => window.hit), undefined)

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
  await p.waitForURL(/\/view\?\/home$/)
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

sections.entries = async () => {
  const s = await serve('README.md', '--live')
  const bare = await openPage(`${s.origin}/liascript/index.html?${s.origin}/README.md`)
  assert.strictEqual((await bare.$$('#devices, button[title="Preview on different devices"]')).length, 0)

  // live reload in the frame: slide and bar stay. The client connects only
  // after the load, a change before that reloads nothing, in no page.
  const p = await newPage()
  const connected = p.waitForEvent('websocket')
  await p.goto(`${s.origin}/start`)
  // on the server's own port, no second one open to the network
  assert.strictEqual(new URL((await connected).url()).port, String(s.port), 'reload shares the port')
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
  await course(p).click('a:has-text("unit-2")')
  await course(p).click('a:has-text("respiration.md")')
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
  // LiaScript takes only complete settings, so we change its own
  const first = await openPage(`${s.origin}/liascript/index.html${q}`)
  const saved = await first.waitForFunction(() => localStorage.getItem('settings'))
  const settings = JSON.parse(await saved.jsonValue())
  await first.context().close()

  let compared = 0
  for (const width of [390, 600, 767, 900, 1280])
    for (const mode of ['Textbook', 'Presentation', 'Slides'])
      for (const toc of [true, false]) {
        const init = `localStorage.setItem('settings', ${JSON.stringify(JSON.stringify({ ...settings, mode, table_of_contents: toc }))})`
        const bare = await openPage(`${s.origin}/liascript/index.html${q}`, { width, height: 800 - (width < 768 ? 32 : 36), init })
        const view = await openPage(`${s.origin}/view${q}`, { width, height: 800, init })
        // without this every mode may silently be the same one
        for (const f of [bare, course(view)]) {
          const canvas = await f.locator('.lia-canvas').getAttribute('class')
          assert.ok(canvas.includes('lia-mode--' + mode.toLowerCase()), `${width} ${mode}: ${canvas}`)
          if (width >= 768) assert.ok(canvas.includes(toc ? 'lia-toc--visible' : 'lia-toc--hidden'), `${width} ${toc}: ${canvas}`)
        }
        assert.strictEqual(await bare.evaluate(() => innerHeight), await course(view).evaluate(() => innerHeight))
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

// what a course does without the bar, it does below it as well
sections.shell = async () => {
  const s = await serve('README.md')
  const url = `${s.origin}/view?${s.origin}/README.md`
  // the address, the frame and what LiaScript shows
  const slide = (p, n) => p.waitForFunction((n) => {
    const doc = document.querySelector('#frame').contentDocument
    const number = doc.querySelector('.lia-pagination__current')
    return location.hash === '#' + n && doc.location.hash === '#' + n && number && number.textContent.trim().endsWith(' ' + n)
  }, n, { timeout: 5000 })

  // another slide in the address, and back through all steps
  let p = await openPage(url + '#1')
  await slide(p, 1)
  await p.evaluate(() => (location.hash = '#3'))
  await slide(p, 3)
  await course(p).click('#lia-btn-prev')
  await slide(p, 2)
  for (const n of [3, 1]) {
    await p.goBack()
    await slide(p, n)
  }
  for (const n of [3, 2]) {
    await p.goForward()
    await slide(p, n)
  }

  // the keys work at once, but the focus is not taken from the bar
  p = await openPage(url + '#1')
  await slide(p, 1)
  await p.waitForFunction(() => document.activeElement.id === 'frame', null, { timeout: 5000 })
  await p.keyboard.press('ArrowRight')
  await slide(p, 2)
  await p.focus('#devices')
  await p.evaluate(() => new Promise((done) => {
    const f = document.querySelector('#frame')
    f.addEventListener('load', () => setTimeout(done, 100), { once: true })
    f.contentWindow.location.reload()
  }))
  assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'devices')

  // Ctrl+P prints the course and not the part of it that the frame shows
  await course(p).waitForSelector('#lia-btn-prev', { state: 'attached' })
  await course(p).evaluate(() => {
    window.printed = 0
    window.print = () => window.printed++
  })
  await p.keyboard.press('Control+p')
  assert.strictEqual(await course(p).evaluate(() => window.printed), 1, 'focus in the bar')
  await p.focus('#frame')
  await p.keyboard.press('Control+p')
  assert.strictEqual(await course(p).evaluate(() => window.printed), 2, 'focus in the course')
  // the print of the browser itself does not come as well
  for (const f of [p.mainFrame(), course(p)]) {
    const prevented = await f.evaluate(() => {
      const e = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, cancelable: true, bubbles: true })
      document.body.dispatchEvent(e)
      return e.defaultPrevented
    })
    assert.strictEqual(prevented, true)
  }
}

// listings, images and PDFs below the bar
sections.files = async () => {
  const s = await serve('README.md')
  const KEY = 'liascript-devserver:previewDevice'
  const saved = JSON.stringify({ open: true, device: 'tablet', landscape: false, zoom: 'fit', scaling: 1 })
  const p = await newPage()
  const at = (search, file) => p.waitForFunction(([search, file]) => {
    const el = document.querySelector('#path .file')
    return location.search === search && (el ? el.textContent.trim() : '') === file
  }, [search, file], { timeout: 5000 })
  // no device for them, but the choice for the courses stays
  const noDevice = async () => {
    assert.strictEqual(await p.isDisabled('#devices'), true)
    assert.strictEqual(await p.isVisible('#row'), false)
    assert.deepStrictEqual(await p.evaluate(() => {
      const f = document.querySelector('#frame').getBoundingClientRect()
      return [f.left, f.top, f.width, f.height].map(Math.round)
    }), [0, 36, 1280, 764])
    assert.strictEqual(await p.evaluate((key) => localStorage.getItem(key), KEY), saved)
  }

  await p.goto(s.origin + '/home')
  await p.evaluate(([key, value]) => localStorage.setItem(key, value), [KEY, saved])
  await p.reload()
  await at('?/home', '')
  await noDevice()
  await p.evaluate(() => (window.shell = true)) // the page itself never reloads

  await course(p).click('a:has-text("pics")')
  await at('?/home/pics', 'pics')
  await course(p).click('a:has-text("dot.png")')
  await at('?/home/pics/dot.png', 'dot.png')
  await course(p).waitForFunction(() => document.images[0] && document.images[0].naturalWidth === 1)
  assert.match(await p.title(), /dot\.png/)
  await noDevice()

  // the folder in the bar, a PDF with a title of its own, back
  await p.click('#path a:has-text("pics")')
  await at('?/home/pics', 'pics')
  await course(p).click('a:has-text("sheet.pdf")')
  await at('?/home/pics/sheet.pdf', 'sheet.pdf')
  assert.strictEqual(await p.title(), 'sheet.pdf')
  await noDevice()
  await p.goBack()
  await at('?/home/pics', 'pics')

  // the house: the first course, with its device
  await p.click('#start')
  await p.waitForFunction((search) => location.search === search, `?${s.origin}/README.md`)
  await p.frameLocator('#frame').locator('#lia-btn-prev').waitFor({ state: 'attached' })
  assert.strictEqual(await p.isDisabled('#devices'), false)
  assert.strictEqual(await p.isVisible('#row'), true)
  assert.strictEqual(await course(p).evaluate(() => innerWidth), 820)
  assert.strictEqual(await p.evaluate(() => window.shell), true)

  // F5 and a link of its own to a file
  await p.goto(s.origin + '/home/pics/dot.png')
  await at('?/home/pics/dot.png', 'dot.png')
  await p.reload()
  await course(p).waitForFunction(() => document.images[0] && document.images[0].naturalWidth === 1)
  await at('?/home/pics/dot.png', 'dot.png')
  await noDevice()

  // http in the network: the browser does not tell that it is a tab
  const lan = await newPage()
  await lan.route((url) => url.pathname === '/home/pics', async (route) => {
    const headers = { ...(await route.request().allHeaders()) }
    delete headers['sec-fetch-dest']
    await route.fulfill({ response: await route.fetch({ headers, maxRedirects: 0 }) })
  })
  await lan.goto(s.origin + '/home/pics')
  await lan.waitForURL(s.origin + '/view?/home/pics')
  await lan.frameLocator('#frame').locator('a:has-text("dot.png")').waitFor()

  // narrow: up to the folder of the file
  const narrow = await newPage({ width: 390, height: 844 })
  await narrow.goto(s.origin + '/home/pics/dot.png')
  assert.strictEqual(await narrow.$eval('#path .folder', (a) => a.textContent + ' ' + a.pathname), 'dot.png /home/pics')

  // no bar in the bar
  await narrow.evaluate(() => (document.querySelector('#frame').src = '/view?/home/pics'))
  await narrow.waitForFunction(() => document.querySelector('#frame').contentWindow.location.pathname === '/home/pics')
  assert.strictEqual((await course(narrow).$$('#devices')).length, 0)

  // where the frame cannot be read (the PDF viewer of Firefox), the click tells
  // the file: a page of another origin stands for it here
  const closed = await newPage()
  await closed.route((url) => url.pathname === '/home/pics/sheet.pdf', (route) =>
    route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': 'sandbox' }, body: 'PDF' }))
  await closed.goto(s.origin + '/home/pics')
  await course(closed).click('a:has-text("sheet.pdf")')
  await closed.waitForFunction(() => location.search === '?/home/pics/sheet.pdf', null, { timeout: 5000 })
  assert.strictEqual((await closed.textContent('#path .file')).trim(), 'sheet.pdf')
  assert.strictEqual(await closed.title(), 'sheet.pdf')

  // a click that opens a tab or a download is not the file of the frame:
  // after Forward to the PDF the bar still shows the folder
  write('pics/data.zip', Buffer.from([80, 75, 0, 0]))
  for (const other of [
    async () => {
      const [tab] = await Promise.all([
        closed.context().waitForEvent('page'),
        course(closed).click('a:has-text("dot.png")', { modifiers: ['Control'] }),
      ])
      await tab.close()
    },
    () => Promise.all([closed.waitForEvent('download'), course(closed).click('a:has-text("data.zip")')]),
  ]) {
    const inFrame = () => closed.frames().find((f) => f.name() === 'frame')
    await closed.goto(s.origin + '/home/pics')
    await inFrame().waitForSelector('a:has-text("sheet.pdf")')
    await course(closed).click('a:has-text("sheet.pdf")')
    await closed.waitForFunction(() => location.search === '?/home/pics/sheet.pdf', null, { timeout: 5000 })
    await closed.goBack()
    await closed.waitForFunction(() => location.search === '?/home/pics', null, { timeout: 5000 })
    await inFrame().waitForSelector('a:has-text("data.zip")')
    await other()
    // goForward() waits for a change of the shell, there is none
    await closed.evaluate(() => history.forward())
    await closed.waitForFunction(() => {
      try { return !document.querySelector('#frame').contentWindow.location.href } catch (e) { return true }
    }, null, { timeout: 5000 })
    await closed.waitForTimeout(500)
    assert.strictEqual(new URL(closed.url()).search, '?/home/pics')
  }

  // query and hash of a file, also after F5
  write('pics/page.html', '<!doctype html><title>Page</title><p id="part">Part</p>')
  const page = await newPage()
  await page.goto(s.origin + '/home/pics/page.html?x=1#part')
  for (let i = 0; i < 2; i++) {
    await page.waitForFunction(() => document.querySelector('#frame').contentDocument.title === 'Page')
    assert.strictEqual(page.url(), s.origin + '/view?/home/pics/page.html?x=1#part')
    assert.strictEqual(await course(page).evaluate(() => location.search + location.hash), '?x=1#part')
    assert.strictEqual((await page.textContent('#path .file')).trim(), 'page.html')
    assert.strictEqual(await page.$eval('#path .folder', (a) => a.pathname), '/home/pics')
    await page.reload()
  }
  await page.goto(s.origin + '/home?x=1')
  await page.waitForFunction(() => location.search === '?/home?x=1' && !document.querySelector('#path .file'))
  assert.strictEqual(await page.isDisabled('#devices'), true)
}

// links of a course to files of the project open below the bar
sections.links = async () => {
  for (const name of ['a.pdf', 'b c.pdf']) write('unit-2/' + name, fs.readFileSync(path.join(PROJECT, 'pics/sheet.pdf')))
  write('unit-2/links.md', '# Links\n\n[pdf](a.pdf) [space](b%20c.pdf) [deep](a.pdf#page=2) [course](respiration.md) [app](app/index.html) [web](https://example.org/x.pdf)\n')
  write('unit-2/app/index.html', `<!doctype html><link rel="stylesheet" href="style.css"><p>App</p>
    <script type="module" src="main.mjs"></script>`)
  write('unit-2/app/style.css', 'p { color: rgb(1, 2, 3) }')
  write('unit-2/app/main.mjs', `window.notes = await (await fetch('notes.md')).text()`)
  write('unit-2/app/notes.md', '# Notes')
  const s = await serve('README.md')
  const url = `${s.origin}/view?${s.origin}/unit-2/links.md`
  const at = (p, search) => p.waitForFunction((search) => location.search === search, search, { timeout: 5000 })

  const p = await openPage(url)
  await p.evaluate(() => (window.shell = true))
  await course(p).click('a[href$="a.pdf"]')
  await at(p, '?/home/unit-2/a.pdf')
  assert.strictEqual(p.context().pages().length, 1)
  assert.strictEqual(await p.textContent('#path .file'), 'a.pdf')
  await p.goBack()
  await at(p, `?${s.origin}/unit-2/links.md`)
  await p.frameLocator('#frame').locator('a[href$="b%20c.pdf"]').click()
  await at(p, '?/home/unit-2/b%20c.pdf')
  assert.strictEqual(await p.textContent('#path .file'), 'b c.pdf')
  assert.strictEqual(await p.evaluate(() => window.shell), true)

  // with a modifier, and what the course handles itself, stay as they are
  const tab = await openPage(url)
  const [opened] = await Promise.all([
    tab.context().waitForEvent('page'),
    course(tab).click('a[href$="a.pdf"]', { modifiers: ['Control'] }),
  ])
  assert.ok(opened)
  await course(tab).evaluate(() => {
    const a = document.querySelector('a[href$="a.pdf"]')
    a.addEventListener('click', (e) => e.preventDefault())
    a.click()
  })
  await tab.waitForTimeout(500)
  assert.strictEqual(new URL(tab.url()).search, `?${s.origin}/unit-2/links.md`)

  // a page brings styles, scripts and other files of its own, which /home
  // would change: it opens in a tab, as before
  const [app] = await Promise.all([tab.context().waitForEvent('page'), course(tab).click('a[href$="app/index.html"]')])
  await app.waitForFunction(() => window.notes !== undefined, null, { timeout: 5000 })
  assert.strictEqual(new URL(app.url()).pathname, '/unit-2/app/index.html')
  assert.strictEqual(await app.evaluate(() => window.notes), '# Notes')
  assert.strictEqual(await app.evaluate(() => getComputedStyle(document.querySelector('p')).color), 'rgb(1, 2, 3)')

  // which links: a click on them, with the folder of --share too
  const found = await tab.evaluate(() => {
    const link = (href, base = '', event = {}, attributes = {}) => {
      const target = document.createElement('a')
      target.href = href
      Object.assign(target, attributes)
      return Bar.projectLink({ button: 0, target, ...event }, base)
    }
    return {
      file: link('/unit-2/a.pdf#page=2'),
      share: link('/share/tab-x/unit-2/a.pdf', '/share/tab-x'),
      none: [
        link('/a.pdf', '', { ctrlKey: true }), link('/a.pdf', '', { shiftKey: true }),
        link('/a.pdf', '', { altKey: true }), link('/a.pdf', '', { metaKey: true }),
        link('/a.pdf', '', { button: 1 }), link('/a.pdf', '', { defaultPrevented: true }),
        link('/a.pdf', '', {}, { download: 'a.pdf' }), link('/a.pdf', '', {}, { target: 'viewer' }), link('/a.md'), link('/a.MD'), link('/a.html'), link('/a.HTM'), link('/a.xhtml'), link('/a.pdf?x=1'), link('/folder'),
        link('/liascript/index.html'), link('/home/a.pdf'), link('/web/a.pdf'),
        link('https://example.org/x.pdf'), link('/unit-2/a.pdf', '/share/tab-x'), link('/share/tab-xy/a.pdf', '/share/tab-x'),
        Bar.projectLink({ button: 0, target: document.body }, ''), Bar.projectLink({ button: 0, target: document }, ''),
      ],
    }
  })
  assert.strictEqual(found.file, '/home/unit-2/a.pdf#page=2')
  assert.strictEqual(found.share, '/share/tab-x/home/unit-2/a.pdf')
  assert.deepStrictEqual(found.none, found.none.map(() => ''))

  // where the frame cannot be read (the PDF viewer of Firefox), as in files
  const closed = await newPage()
  await closed.route((url) => url.pathname === '/home/unit-2/a.pdf', (route) =>
    route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': 'sandbox' }, body: 'PDF' }))
  await closed.goto(url)
  await closed.frameLocator('#frame').locator('a[href$="a.pdf"]').click()
  await at(closed, '?/home/unit-2/a.pdf')
  assert.strictEqual(await closed.textContent('#path .file'), 'a.pdf')
  assert.strictEqual(await closed.title(), 'a.pdf')

  // the place in the file, and after F5 its name as well
  await closed.goto(url)
  await closed.frameLocator('#frame').locator('a[href$="#page=2"]').click()
  await at(closed, '?/home/unit-2/a.pdf')
  assert.strictEqual(new URL(closed.url()).hash, '#page=2')
  await closed.reload()
  await closed.waitForFunction(() => document.title === 'a.pdf', null, { timeout: 5000 })
  assert.strictEqual(new URL(closed.url()).search + new URL(closed.url()).hash, '?/home/unit-2/a.pdf#page=2')
}

// --share without WebRTC: a proxy gives every address its folder, names it in
// X-Lia-Origin and, without dest, drops what the browser says about the frame,
// like an older share page. The page with the server in a frame stands for it.
async function shareProxy(target, dest) {
  const base = '/share/tab-x'
  const proxy = http.createServer((req, res) => {
    if (!req.url.startsWith(base + '/')) {
      res.setHeader('Content-Type', 'text/html')
      return res.end(`<iframe src="${base}/" style="width: 1000px; height: 700px"></iframe>`)
    }
    const headers = { ...req.headers, 'x-lia-origin': `http://127.0.0.1:${proxy.address().port}${base}` }
    if (!dest) delete headers['sec-fetch-dest']
    const out = http.request(
      { host: '127.0.0.1', port: target.port, method: req.method, path: req.url.slice(base.length), headers },
      (back) => {
        res.writeHead(back.statusCode, back.headers)
        back.pipe(res)
      },
    )
    out.on('error', () => res.destroy())
    res.on('close', () => out.destroy())
    req.pipe(out)
  })
  await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve))
  return proxy
}

sections.share = async () => {
  for (const [input, dest] of [['README.md', true], ['README.md', false], ['.', true], ['.', false]]) {
    const s = await serve(input)
    const proxy = await shareProxy(s, dest)
    try {
      const p = await newPage()
      const bars = async () => {
        const found = []
        for (const f of p.frames()) {
          if (await f.evaluate(() => !!document.querySelector('header #path')).catch(() => false)) found.push(f)
        }
        return found
      }
      // the frame of the only bar, once it shows this name, '' for the project
      // folder, and its own frame has loaded
      const bar = async (name) => {
        for (let i = 0; i < 100; i++) {
          const found = await bars()
          const ready = found.length === 1 && (await found[0].evaluate((name) => {
            const file = document.querySelector('#path .file')
            const inside = document.querySelector('#frame').contentDocument
            return !!document.querySelector('#path a') && (file ? file.textContent : '') === name &&
              inside.URL !== 'about:blank' && inside.readyState === 'complete'
          }, name).catch(() => false))
          if (ready) {
            await p.waitForTimeout(500) // a second one would come now
            assert.strictEqual((await bars()).length, 1, input + ': one bar')
            return found[0]
          }
          await p.waitForTimeout(100)
        }
        throw new Error(`${input}: not one bar with "${name}" in ${p.frames().map((f) => f.url()).join(' ')}`)
      }
      const inFolder = async (f) => {
        const links = await f.$$eval('#path a, #start', (all) => all.map((a) => new URL(a.href).pathname))
        assert.ok(links.length > 1 && links.every((l) => l.startsWith('/share/tab-x/')), input + ': ' + links)
      }

      await p.goto(`http://127.0.0.1:${proxy.address().port}/share/`)
      const first = input === '.' ? '' : 'README.md'
      await inFolder(await bar(first))

      // a listing that comes without the bar opens below it, the house leads back
      await p.evaluate(() => (document.querySelector('iframe').src = '/share/tab-x/home/unit-2'))
      const shell = await bar('unit-2')
      await inFolder(shell)
      await shell.click('#start')
      await inFolder(await bar(first))
    } finally {
      proxy.close()
      proxy.closeAllConnections()
    }
  }
}

// the size of the bar: two lines with names on a wide screen, one line of
// icons on a phone
sections.compact = async () => {
  const s = await serve('README.md')
  const url = `${s.origin}/view?${s.origin}/unit-2/respiration.md`
  const look = (p) => p.evaluate(() => {
    const box = (name) => document.querySelector(name).getBoundingClientRect()
    return {
      top: Math.round(box('#frame').top),
      name: document.querySelector('#devices span').getClientRects().length > 0,
      path: document.querySelector('#path').getClientRects().length > 0,
      over: document.documentElement.scrollWidth > innerWidth,
      // the controls of the devices: below the button, or left of it in its line
      row: box('#row').height === 0 ? '' : box('#row').top >= box('#devices').bottom ? 'below' : box('#row').right <= box('#devices').left ? 'left' : 'over',
    }
  })
  // no device, so the frame starts right below the bar
  const responsive = `localStorage.setItem('liascript-devserver:previewDevice', JSON.stringify({ device: 'responsive' }))`

  for (const width of [768, 1280]) {
    const p = await openPage(url, { width, init: responsive })
    assert.deepStrictEqual(await look(p), { top: 36, name: true, path: true, over: false, row: '' })
    await p.click('#devices')
    assert.deepStrictEqual(await look(p), { top: 72, name: true, path: true, over: false, row: 'below' })
    const fits = await p.evaluate(() => {
      const row = document.querySelector('#row')
      return row.scrollWidth <= row.clientWidth
    })
    assert.ok(fits, width + ': all controls are visible')
  }

  for (const width of [320, 390, 767]) {
    const p = await openPage(url, { width, height: 844, init: responsive })
    assert.deepStrictEqual(await look(p), { top: 32, name: false, path: true, over: false, row: '' })
    await p.click('#devices')
    assert.deepStrictEqual(await look(p), { top: 32, name: false, path: false, over: false, row: 'left' })
    // every control can be reached, with the keyboard right after the button
    for (const id of ['device', 'rotate', 'fit', 'actual', 'scaling']) {
      const seen = await p.evaluate((id) => {
        const el = document.getElementById(id)
        el.disabled = false // the window itself has no fit or scaling
        el.scrollIntoView({ inline: 'nearest' })
        const r = el.getBoundingClientRect()
        return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el
      }, id)
      assert.ok(seen, `${width}: ${id}`)
    }
    await p.focus('#devices')
    await p.keyboard.press('Tab')
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'device')
    await p.click('#devices')
    assert.deepStrictEqual(await look(p), { top: 32, name: false, path: true, over: false, row: '' })
  }
}

async function main() {
  const names = process.argv.slice(2)
  const unknown = names.filter((name) => !sections[name])
  if (unknown.length) throw new Error('no such section: ' + unknown.join(', '))
  for (const name of names.length ? names : Object.keys(sections)) {
    await sections[name]()
    console.log('ok', name)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .then(async () => {
    if (browser) await browser.close()
    servers.forEach((server) => server.stop())
    fs.rmSync(PROJECT, { recursive: true, force: true })
    process.exit()
  })
