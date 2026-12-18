// End-to-end check of the bar of the chat shell (--mcp) against the BUILT
// server: `npm run build`, then `node src/check-shell.js [section …]` (all by
// default). Headless, with the variables of src/check-view.js.
// It never calls the tools `chat` or `goto`: without a connected shell they
// open a real browser.

const assert = require('assert')
const fs = require('fs')
const http = require('http')
const net = require('net')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')

const ROOT = path.join(__dirname, '..')
const PROJECT = fs.mkdtempSync(path.join(os.tmpdir(), 'liascript-shell-'))
// the server keeps --share and the login of git in the home folder
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'liascript-home-'))
const KEY = 'liascript-devserver:previewDevice'

function write(file, text) {
  const full = path.join(PROJECT, file)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, text)
}
write('README.md', '<!--\nauthor: Test\nlanguage: en\n-->\n\n# Start\n\nOne\n\n## Two\n\nTwo\n\n## Three\n\nThree\n')
write('unit-2/respiration.md', '# Respiration\n\nOne\n\n## In the cell\n\nTwo\n')
write('unit-2/quiz.md', '# Quiz\n\nSix times seven?\n\n    [[42]]\n\n## Next\n\nTwo\n')
write('unit-2/links.md', '# Links\n\n[pdf](a.pdf) [deep](a.pdf#page=2) [linked](linked.pdf) [app](app/index.html) [course](respiration.md)\n')
write('unit-2/app/index.html', `<!doctype html><link rel="stylesheet" href="style.css"><p>App</p>
  <script type="module" src="main.mjs"></script>`)
write('unit-2/app/style.css', 'p { color: rgb(1, 2, 3) }')
write('unit-2/app/main.mjs', `window.notes = await (await fetch('notes.md')).text()`)
write('unit-2/app/notes.md', '# Notes')
fs.symlinkSync('a.pdf', path.join(PROJECT, 'unit-2/linked.pdf'))
write('unit-2/notes.txt', 'notes')
write('unit-2/data.zip', Buffer.from([80, 75, 0, 0]))
write('unit-2/page.html', '<!doctype html><title>Page</title><a href="#part">go</a><p id="part">Part</p>')
write('unit-2/dot.png', Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'))
write('unit-2/a.pdf', `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF
`)

// a page for each text, without an xref table: pdf.js rebuilds it
const pdf = (texts) => `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[${texts.map((_, i) => `${100 + i} 0 R`).join(' ')}]/Count ${texts.length}>>endobj
3 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
${texts.map((text, i) => {
  const draw = `BT /F1 24 Tf 40 500 Td (${text}) Tj ET`
  return `${100 + i} 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 600]/Resources<</Font<</F1 3 0 R>>>>/Contents ${200 + i} 0 R>>endobj
${200 + i} 0 obj<</Length ${draw.length}>>stream
${draw}
endstream endobj`
}).join('\n')}
trailer<</Root 1 0 R>>
%%EOF
`
write('unit-2/text.pdf', pdf(['First page', 'Second page', 'Third page']))
// more pages than pdf.js renders at once
write('unit-2/long.pdf', pdf(Array.from({ length: 40 }, (_, i) => 'Sheet ' + (i + 1) + ([19, 39].includes(i) ? ' needle' : ''))))
write('unit-2/a #1?.pdf', pdf(['Odd name', 'Odd end']))
write('unit-2/broken.pdf', 'no PDF')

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

// one request, redirects are not followed
function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    http
      .get(url, { headers }, (res) => {
        res.resume()
        res.on('end', () => resolve(res))
      })
      .on('error', reject)
  })
}

// the server with --mcp, it ends when its stdin does
async function serve(input, ...args) {
  const port = await freePort()
  const child = spawn(process.execPath, [path.join(ROOT, 'dist/index.js'), '--mcp', '-p', port, '-i', input, ...args], {
    cwd: PROJECT,
    env: { ...process.env, HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: path.join(HOME, '.config') },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const answers = new Map()
  require('readline').createInterface({ input: child.stdout }).on('line', (line) => {
    const msg = JSON.parse(line)
    answers.get(msg.id)?.(msg)
    answers.delete(msg.id)
  })
  let err = ''
  child.stderr.on('data', (c) => (err += c))
  servers.push(child)
  const origin = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) {
    if (await get(origin + '/').catch(() => null)) {
      let id = 0
      // a call of the agent, its answer is not needed
      const call = (method, params) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) + '\n')
      call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'check', version: '0' } })
      const ask = (name, args) =>
        new Promise((resolve) => {
          answers.set(id + 1, ({ result }) => {
            const { text } = result.content[0]
            resolve(result.isError ? { error: text } : JSON.parse(text))
          })
          call('tools/call', { name, arguments: args })
        })
      return { port, origin, ask, state: () => ask('get_state', {}), tool: (name, args) => call('tools/call', { name, arguments: args }) }
    }
    if (child.exitCode !== null) break
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('the server did not start:\n' + err)
}

let browser

// a page in a context of its own, init runs in it and in its frames
async function newPage({ width = 1280, height = 800, init, ...options } = {}) {
  if (!browser) {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright')
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH })
  }
  const context = await browser.newContext({ viewport: { width, height }, ...options })
  await context.route(
    (url) => /^https?:$/.test(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname),
    (route) => route.abort(),
  )
  if (init) await context.addInitScript(init)
  return context.newPage()
}

// the frame of the course, next to it there is the one of the messages
async function course(page) {
  return (await page.$('#course')).contentFrame()
}

// opens the shell with a course and waits until it is there
async function openShell(url, options) {
  const page = await newPage(options)
  await page.goto(url)
  await page.frameLocator('#course').locator('#lia-btn-prev').waitFor({ state: 'attached' })
  return page
}

function box(page, selector) {
  return page.evaluate((selector) => {
    const r = document.querySelector(selector).getBoundingClientRect()
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }
  }, selector)
}

const sections = {}

// the bar is there in every view and takes its own room
sections.bar = async () => {
  const s = await serve('README.md')
  const url = `${s.origin}/liascript/chat.html?${s.origin}/README.md`

  async function check(p, height, what) {
    const top = await box(p, '#top')
    const { width } = p.viewportSize()
    assert.deepStrictEqual(top, { left: 0, top: 0, right: width, bottom: height }, what)
    assert.strictEqual((await box(p, '#view')).top, height, what)
    assert.strictEqual(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, what)
    assert.strictEqual(await p.evaluate(() => {
      const top = document.querySelector('#top')
      return top.scrollWidth > top.clientWidth
    }), false, what + ': the bar is too wide')
    for (const id of ['#home', '#browse']) {
      assert.ok(await p.isVisible('#top ' + id), what + id)
      // nothing lies over it
      const b = await box(p, id)
      assert.ok(await p.evaluate(([id, x, y]) => !!document.elementFromPoint(x, y).closest(id), [id, (b.left + b.right) / 2, (b.top + b.bottom) / 2]), what + id)
    }
    assert.strictEqual(await p.locator('#panel #home, #panel #browse, #panel #phone').count(), 0, what)
  }

  const wide = await openShell(url)
  assert.ok(await wide.evaluate(() => document.body.classList.contains('docked')))
  await check(wide, 36, 'docked')
  // the head of the chat is below the bar, its input in the window
  assert.strictEqual((await box(wide, '#chat')).top, 36)
  assert.ok((await box(wide, '#say')).bottom <= 800)
  assert.strictEqual((await box(wide, '#view')).right, (await box(wide, '#chat')).left)
  await wide.click('#dock')
  await check(wide, 36, 'floating')
  await wide.evaluate(() => (document.querySelector('#chat').open = false))
  await check(wide, 36, 'closed')
  assert.strictEqual((await box(wide, '#view')).right, 1280)

  for (const width of [320, 390, 767]) {
    const narrow = await openShell(url, { width, height: 844 })
    await check(narrow, 32, width + ' course')
    // --switch-h leaves 3 px more than the bar at the bottom needs
    const gap = (await box(narrow, '#switch')).top - (await box(narrow, '#view')).bottom
    assert.ok(gap >= 0 && gap <= 3, width + ': ' + gap)
    for (const id of ['#devices', '#row', '#chat-button']) assert.strictEqual(await narrow.isVisible(id), false, id)
    await narrow.click('#to-chat')
    await check(narrow, 32, width + ' chat')
    assert.strictEqual((await box(narrow, '#chat')).top, 32)
    assert.ok((await box(narrow, '#say')).bottom <= (await box(narrow, '#switch')).top)
  }

  // the colours of the design system, light and dark like LiaScript
  const color = (p) => p.evaluate(() => getComputedStyle(document.querySelector('#top')).backgroundColor)
  assert.strictEqual(await color(wide), 'rgb(244, 247, 247)')
  const settings = await (await wide.waitForFunction(() => localStorage.getItem('settings'))).jsonValue()
  const dark = await openShell(url, {
    init: `localStorage.setItem('settings', ${JSON.stringify(JSON.stringify({ ...JSON.parse(settings), light: false }))})`,
  })
  assert.strictEqual(await color(dark), 'rgb(26, 35, 36)')
}

// the devices change only the size of the frame
sections.devices = async () => {
  const s = await serve('README.md')
  const q = `?${s.origin}/README.md`
  const p = await openShell(`${s.origin}/liascript/chat.html${q}`)
  await (await course(p)).evaluate(() => (window.__mark = true))
  const width = async () => (await course(p)).evaluate(() => innerWidth)
  const full = await width()

  await p.click('#devices')
  assert.strictEqual((await box(p, '#top')).bottom, 72)
  await p.waitForFunction(() => document.querySelector('#view').getBoundingClientRect().top === 72)
  assert.strictEqual((await box(p, '#chat')).top, 72)
  assert.strictEqual(await width(), 393)
  await p.selectOption('#device', 'tablet')
  assert.strictEqual(await width(), 820)
  // this shell has no keypad for the KaiOS phone, only its screen
  await p.selectOption('#device', 'kaios')
  assert.strictEqual(await width(), 240)
  await p.selectOption('#device', 'iphone')
  // the device is inside the view, not under the chat
  const frame = await box(p, '#holder')
  const view = await box(p, '#view')
  assert.ok(frame.left >= view.left && frame.right <= view.right && frame.top >= view.top && frame.bottom <= view.bottom)
  await p.click('#devices')
  await p.waitForFunction(() => document.querySelector('#view').getBoundingClientRect().top === 36)
  assert.strictEqual(await width(), full)
  assert.strictEqual(await (await course(p)).evaluate(() => window.__mark), true)

  // a listing has no device, the choice stays
  await p.click('#devices')
  const saved = await p.evaluate((key) => localStorage.getItem(key), KEY)
  await p.evaluate(() => (document.querySelector('#course').src = '/home'))
  await p.waitForFunction(() => document.querySelector('#devices').disabled)
  assert.strictEqual(await p.isVisible('#row'), false)
  assert.strictEqual(await p.evaluate((key) => localStorage.getItem(key), KEY), saved)

  // the old address: devices open, slide kept, marker gone
  const old = await openShell(`${s.origin}/device${q}#2`)
  assert.strictEqual(old.url(), `${s.origin}/liascript/chat.html${q}#2`)
  assert.strictEqual(await old.isVisible('#row'), true)
  assert.strictEqual(await (await course(old)).evaluate(() => location.hash), '#2')

  // the menus speak the language of the course
  write('deutsch.md', '<!--\nlanguage: de\n-->\n\n# Deutsch\n\nEins\n')
  const de = await openShell(`${s.origin}/liascript/chat.html?${s.origin}/deutsch.md`)
  await de.waitForFunction(() => document.querySelector('#devices').textContent.trim() === 'Geräte')
  assert.strictEqual(await de.getAttribute('#device optgroup', 'label'), 'Handys')
  assert.strictEqual(await de.textContent('#device option'), 'Responsiv (ganzes Fenster)')
  assert.strictEqual(await de.textContent('#scaling option'), 'Skalierung 50 %')
}

// a device saved on a wide screen does not apply to a phone
sections.phone = async () => {
  const s = await serve('README.md')
  const saved = JSON.stringify({ open: true, device: 'iphone', landscape: false, zoom: 'fit', scaling: 1 })
  const p = await openShell(`${s.origin}/liascript/chat.html?${s.origin}/README.md`, {
    width: 390,
    height: 844,
    init: `localStorage.setItem('${KEY}', '${saved}')`,
  })
  const bare = async () => {
    await p.waitForFunction(() => !document.querySelector('#course').style.transform)
    assert.deepStrictEqual(await box(p, '#course'), await box(p, '#view'))
  }
  await bare()
  await (await course(p)).evaluate(() => (window.__mark = true))
  await p.setViewportSize({ width: 1280, height: 800 })
  await p.waitForFunction(() => document.querySelector('#course').contentWindow.innerWidth === 393)
  assert.strictEqual(await p.isVisible('#row'), true)
  await p.setViewportSize({ width: 390, height: 844 })
  await bare()
  assert.strictEqual(await (await course(p)).evaluate(() => window.__mark), true)
  await p.context().close()

  // in the chat, whatever changes the course leads to it, at once after the load
  const view = (p) => p.evaluate(() => document.body.dataset.view)
  const q = `?${s.origin}/unit-2/respiration.md`
  for (const go of [
    (p) => p.click('#home'),
    (p) => p.click('#path .folder'),
    async (p) => {
      await p.route('**/web?*', (route) => route.fulfill({ contentType: 'text/html', body: 'web' }))
      await p.click('#browse')
      assert.strictEqual(await view(p), 'chat', 'only opened')
      await p.fill('#address input', 'example.org')
      await p.press('#address input', 'Enter')
      assert.strictEqual(await p.isVisible('#address'), false)
    },
  ]) {
    const phone = await openShell(`${s.origin}/liascript/chat.html${q}`, { width: 390, height: 844 })
    await phone.click('#to-chat')
    assert.strictEqual(await view(phone), 'chat')
    await phone.waitForSelector('#home:enabled')
    await go(phone)
    assert.strictEqual(await view(phone), 'course')
    await phone.context().close()
  }
  const phone = await openShell(`${s.origin}/liascript/chat.html${q}`, { width: 390, height: 844 })
  assert.strictEqual(await phone.$eval('#path .folder', (a) => a.textContent + ' ' + a.pathname), 'respiration.md /home/unit-2')
  for (const to of ['#to-chat', '#to-course']) {
    await phone.click(to)
    await phone.evaluate(() => showShare({ on: true, link: 'https://example.org/share', qr: '', show: true }))
    assert.ok(await phone.isVisible('#share-stop'), to)
    await phone.keyboard.press('Escape')
  }
}

// the path as text, the address, and the name of the file in it
function at(page, search, text) {
  return page.waitForFunction(([search, text]) => {
    const path = [...document.querySelectorAll('#path .root, #path .folders a, #path .file')]
    return location.search === search && path.map((el) => el.textContent).join('/') === text
  }, [search, text], { timeout: 5000 })
}

// listings, files and the start course open in the frame, the chat stays
sections.files = async () => {
  const s = await serve('README.md')
  const first = `?${s.origin}/README.md`
  for (const open of [true, false]) {
    const p = await openShell(`${s.origin}/liascript/chat.html${first}`)
    if (!open) await p.evaluate(() => (document.querySelector('#chat').open = false))
    await p.evaluate(() => (window.shellMark = true))
    const same = async () => {
      assert.strictEqual(await p.evaluate(() => document.querySelector('#chat').open), open)
      assert.strictEqual(await p.evaluate(() => window.shellMark), true)
    }
    await at(p, first, 'Project folder/README.md')
    assert.strictEqual(await p.isDisabled('#home'), true, 'it is open already')

    await p.click('#path .root')
    await at(p, '?/home', 'Project folder')
    assert.strictEqual(await p.isDisabled('#home'), false)
    await p.frameLocator('#course').locator('a:has-text("unit-2")').click()
    await at(p, '?/home/unit-2', 'Project folder/unit-2')
    for (const file of ['notes.txt', 'dot.png', 'a.pdf']) {
      await p.frameLocator('#course').locator(`a:has-text("${file}")`).click()
      await at(p, '?/home/unit-2/' + file, 'Project folder/unit-2/' + file)
      assert.match(await p.title(), new RegExp(file.replace('.', '\\.')))
      assert.strictEqual(await p.isDisabled('#devices'), true)
      await same()
      await p.click('#path .folders a')
      await at(p, '?/home/unit-2', 'Project folder/unit-2')
    }
    await p.click('#home')
    await at(p, first, 'Project folder/README.md')
    await p.waitForFunction(() => document.querySelector('#home').disabled)
    await same()
    await p.context().close()
  }

  // F5, a link of its own in a tab, also where a name looks like HTML
  for (const file of ['notes.txt', 'dot.png', 'a.pdf']) {
    const p = await newPage()
    await p.goto(`${s.origin}/home/unit-2/${file}`)
    await at(p, '?/home/unit-2/' + file, 'Project folder/unit-2/' + file)
    await p.reload()
    await at(p, '?/home/unit-2/' + file, 'Project folder/unit-2/' + file)
    await p.context().close()
  }
  const evil = await newPage()
  await evil.goto(`${s.origin}/liascript/chat.html?${s.origin}/${encodeURIComponent('<img src=x onerror=alert(1)>.md')}`)
  await evil.waitForFunction(() => document.querySelector('#path .file')?.textContent === '<img src=x onerror=alert(1)>.md')
  assert.strictEqual(await evil.locator('#top img').count(), 0)

  // a link of the course to a file: in the frame, Back leads to the course
  const links = `?${s.origin}/unit-2/links.md`
  const p = await openShell(`${s.origin}/liascript/chat.html${links}`)
  await p.frameLocator('#course').locator('a[href$="a.pdf"]').click()
  await at(p, '?/home/unit-2/a.pdf', 'Project folder/unit-2/a.pdf')
  assert.strictEqual(p.context().pages().length, 1)
  await p.goBack()
  await at(p, links, 'Project folder/unit-2/links.md')
  // the same for a symbolic link to a file
  const [linked] = await Promise.all([
    p.waitForResponse((r) => r.url().endsWith('/home/unit-2/linked.pdf')),
    p.frameLocator('#course').locator('a[href$="linked.pdf"]').click(),
  ])
  assert.match(linked.headers()['content-type'], /application\/pdf/)
  await at(p, '?/home/unit-2/linked.pdf', 'Project folder/unit-2/linked.pdf')
  await p.goBack()
  await at(p, links, 'Project folder/unit-2/links.md')

  // an HTML page opens in a tab, its own files come as they are
  const [app] = await Promise.all([
    p.context().waitForEvent('page', { timeout: 5000 }),
    p.frameLocator('#course').locator('a[href$="app/index.html"]').click(),
  ])
  await app.waitForFunction(() => window.notes !== undefined, null, { timeout: 5000 })
  assert.strictEqual(new URL(app.url()).pathname, '/unit-2/app/index.html')
  assert.strictEqual(await app.evaluate(() => window.notes), '# Notes')
  assert.strictEqual(await app.evaluate(() => getComputedStyle(document.querySelector('p')).color), 'rgb(1, 2, 3)')
  await app.close()

  // a frame that cannot be read (the PDF viewer of Firefox): the click tells
  // the file, and after F5 the address. The agent hears of it too.
  const closed = await newPage()
  await closed.route((url) => url.pathname === '/home/unit-2/a.pdf', (route) =>
    route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': 'sandbox' }, body: 'PDF' }))
  await closed.goto(`${s.origin}/liascript/chat.html${links}`)
  const reported = () => closed.waitForRequest((r) => r.url().endsWith('/agent') && (r.postData() || '').includes('"title":"/home/unit-2/a.pdf"'))
  let report = reported()
  await closed.frameLocator('#course').locator('a[href$="a.pdf"]').click()
  await at(closed, '?/home/unit-2/a.pdf', 'Project folder/unit-2/a.pdf')
  assert.strictEqual(await closed.title(), 'a.pdf')
  await report
  report = reported()
  await closed.reload()
  await at(closed, '?/home/unit-2/a.pdf', 'Project folder/unit-2/a.pdf')
  await report
  assert.strictEqual(await closed.title(), 'a.pdf')
  // the place in it
  await closed.goto(`${s.origin}/liascript/chat.html${links}`)
  await closed.frameLocator('#course').locator('a[href$="#page=2"]').click()
  await at(closed, '?/home/unit-2/a.pdf', 'Project folder/unit-2/a.pdf')
  assert.strictEqual(new URL(closed.url()).hash, '#page=2')

  // a click that opens a tab or a download is not the file of the frame, also
  // not for the agent
  const wrong = []
  closed.on('request', (r) => {
    if (r.url().endsWith('/agent') && /dot\.png|data\.zip/.test(r.postData() || '')) wrong.push(r.postData())
  })
  for (const other of [
    async () => {
      const [tab] = await Promise.all([
        closed.context().waitForEvent('page'),
        closed.frameLocator('#course').locator('a:has-text("dot.png")').click({ modifiers: ['Control'] }),
      ])
      await tab.close()
    },
    () => Promise.all([closed.waitForEvent('download'), closed.frameLocator('#course').locator('a:has-text("data.zip")').click()]),
  ]) {
    await closed.goto(`${s.origin}/liascript/chat.html?/home/unit-2`)
    await at(closed, '?/home/unit-2', 'Project folder/unit-2')
    await closed.frameLocator('#course').locator('a:has-text("data.zip")').waitFor()
    await other()
    // the shell loads a page that cannot be read
    await closed.evaluate(() => (document.querySelector('#course').src = '/home/unit-2/a.pdf'))
    await closed.waitForFunction(() => {
      try { return !document.querySelector('#course').contentWindow.location.href } catch (e) { return true }
    }, null, { timeout: 5000 })
    await closed.waitForTimeout(500)
    await at(closed, '?/home/unit-2', 'Project folder/unit-2')
  }
  assert.deepStrictEqual(wrong, [])

  // query and hash of a file, also after F5, and a query is no web page
  const file = '/home/unit-2/page.html?x=1&web=https://example.org/'
  const page = await newPage()
  const loaded = () => page.waitForFunction(() => document.querySelector('#course').contentDocument?.title === 'Page', null, { timeout: 5000 })
  await page.goto(s.origin + file + '#part')
  for (let i = 0; i < 2; i++) {
    await at(page, '?' + file, 'Project folder/unit-2/page.html')
    await loaded()
    assert.strictEqual(new URL(page.url()).hash, '#part')
    assert.strictEqual(await (await course(page)).evaluate(() => location.search + location.hash), '?x=1&web=https://example.org/#part')
    await page.reload()
  }
  // another place in the page that is open
  await page.goto(s.origin + '/home/unit-2/page.html')
  await at(page, '?/home/unit-2/page.html', 'Project folder/unit-2/page.html')
  await loaded()
  await (await course(page)).click('a')
  await page.waitForFunction(() => location.hash === '#part', null, { timeout: 5000 })

  // Ctrl+P prints the course, from the shell and from the frame
  const print = await openShell(`${s.origin}/liascript/chat.html${links}`)
  for (const where of ['shell', 'frame']) {
    await (await course(print)).evaluate(() => {
      window.printed = 0
      window.print = () => window.printed++
    })
    await print.evaluate(() => (window.print = () => (window.shellPrinted = true)))
    if (where === 'shell') await print.focus('#browse')
    else await (await course(print)).evaluate(() => (window.focus(), document.body.focus()))
    await print.keyboard.press('Control+p')
    assert.strictEqual(await (await course(print)).evaluate(() => window.printed), 1, where)
    assert.strictEqual(await print.evaluate(() => window.shellPrinted), undefined, where)
  }

  // the house with the keyboard: it is off then, the keys go on in the course
  await print.focus('#home')
  await print.keyboard.press('Enter')
  await print.waitForFunction(() => document.querySelector('#home').disabled)
  assert.strictEqual(await print.evaluate(() => document.activeElement.id), 'course')

  // a web page: its host
  await p.evaluate(() => window.dispatchEvent(new MessageEvent('message', {
    data: { web: 'https://example.org/a', title: 'Web' },
    source: document.querySelector('#course').contentWindow,
  })))
  await at(p, '?web=https%3A%2F%2Fexample.org%2Fa', 'Project folder/example.org')

  // the language of the course
  write('deutsch.md', '<!--\nlanguage: de\n-->\n\n# Deutsch\n\nEins\n')
  const de = await openShell(`${s.origin}/liascript/chat.html?${s.origin}/deutsch.md`)
  await at(de, `?${s.origin}/deutsch.md`, 'Projektordner/deutsch.md')

  // without a first course the house leads nowhere
  const folder = await serve('.')
  const none = await newPage()
  await none.goto(folder.origin + '/')
  await at(none, '?/home', 'Project folder')
  assert.strictEqual(await none.isDisabled('#home'), true)
}

// web page and phone fold out below the bar, one at a time
sections.popovers = async () => {
  const s = await serve('README.md')
  const url = `${s.origin}/liascript/chat.html?${s.origin}/README.md`
  for (const width of [320, 390, 1280]) {
    const p = await openShell(url, { width, height: 844 })
    await p.route('**/share', (route) => {
      const { on } = route.request().postDataJSON()
      return route.fulfill({ json: on ? { link: 'https://example.org/share', qr: '<svg viewBox="0 0 1 1"></svg>' } : {} })
    })
    if (width === 1280) await p.evaluate(() => (document.querySelector('#chat').open = false))
    const view = await p.evaluate(() => document.body.dataset.view)
    const expanded = async () => [await p.getAttribute('#browse', 'aria-expanded'), await p.getAttribute('#phone', 'aria-expanded')]
    const shown = async (id) => {
      const b = await box(p, id)
      const top = await box(p, '#top')
      assert.ok(b.left >= 0 && b.right <= width && b.bottom <= 844 && b.top === top.bottom, width + id + JSON.stringify(b))
      assert.strictEqual(await p.locator('#chat ' + id).count(), 0)
      assert.ok(await p.evaluate(([id, x, y]) => !!document.elementFromPoint(x, y).closest(id), [id, b.left + 8, b.top + 8]), id + ' is covered')
    }

    await p.waitForSelector('#phone:not([hidden])')
    assert.deepStrictEqual(await expanded(), ['false', 'false'])
    await p.click('#phone')
    await p.waitForSelector('#share:not([hidden])')
    await shown('#share')
    assert.deepStrictEqual(await expanded(), ['false', 'true'])
    await p.click('#browse')
    assert.strictEqual(await p.isVisible('#share'), false)
    await shown('#address')
    assert.deepStrictEqual(await expanded(), ['true', 'false'])
    assert.strictEqual(await p.evaluate(() => document.activeElement.name), 'url')
    await p.keyboard.press('Escape')
    assert.strictEqual(await p.isVisible('#address'), false)
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'browse')
    assert.deepStrictEqual(await expanded(), ['false', 'false'])

    // Escape elsewhere closes it too, but the keys stay there
    if (width === 1280) {
      await p.click('#chat-button')
      await p.click('#browse')
      await p.focus('#say textarea')
      await p.keyboard.press('Escape')
      assert.strictEqual(await p.isVisible('#address'), false)
      assert.strictEqual(await p.evaluate(() => document.activeElement.name), 'text')
      await p.click('#chat-button')
    }

    // the server opens it, e.g. for the tool share; an error as well
    await p.click('#browse')
    await p.evaluate(() => showShare({ on: true, link: 'https://example.org/share', qr: '', show: true }))
    assert.strictEqual(await p.isVisible('#address'), false)
    await shown('#share')
    await p.keyboard.press('Escape')
    assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'phone')
    await p.click('#phone')
    await p.click('#share-stop')
    await p.waitForSelector('#share', { state: 'hidden' })
    assert.strictEqual(await p.getAttribute('#phone', 'aria-pressed'), 'false')
    await p.unroute('**/share')
    await p.route('**/share', (route) => route.fulfill({ status: 409, json: { error: 'busy' } }))
    await p.click('#browse')
    await p.click('#phone')
    await p.waitForSelector('#share-error:not([hidden])')
    assert.strictEqual(await p.isVisible('#address'), false)

    // opening them changes neither the view of a phone nor the chat
    assert.strictEqual(await p.evaluate(() => document.body.dataset.view), view)
    assert.strictEqual(await p.evaluate(() => document.querySelector('#chat').open), width !== 1280)
    await p.context().close()
  }

  // until the server offers it there is no phone, e.g. on the device of --share
  const alone = await newPage()
  await alone.route('**/gotoLine*', (route) => route.abort())
  await alone.goto(url)
  await alone.waitForSelector('#browse')
  assert.strictEqual(await alone.isVisible('#phone'), false)

  const off = await serve('README.md', '--proxy', 'off')
  const p = await openShell(`${off.origin}/liascript/chat.html?${off.origin}/README.md`)
  await p.waitForSelector('#browse', { state: 'hidden' })
}

// through --share, see check-view.js: one bar, and all links in its folder,
// with and without Sec-Fetch-Dest
sections.share = async () => {
  for (const dest of [true, false]) await share(dest)
}

// the server below the path of a tab, without dest like an older share page
async function tunnel(s, dest) {
  const base = '/share/tab-x'
  const proxy = http.createServer((req, res) => {
    if (!req.url.startsWith(base + '/')) {
      res.setHeader('Content-Type', 'text/html')
      return res.end(`<iframe src="${base}/" style="width: 1000px; height: 700px"></iframe>`)
    }
    const headers = {
      ...req.headers,
      host: `127.0.0.1:${s.port}`,
      origin: `http://127.0.0.1:${s.port}`,
      'x-lia-origin': `http://127.0.0.1:${proxy.address().port}${base}`,
    }
    if (!dest) delete headers['sec-fetch-dest']
    const out = http.request({ host: '127.0.0.1', port: s.port, method: req.method, path: req.url.slice(base.length), headers }, (back) => {
      res.writeHead(back.statusCode, back.headers)
      back.pipe(res)
    })
    out.on('error', () => res.destroy())
    res.on('close', () => out.destroy())
    req.pipe(out)
  })
  await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve))
  return { base, proxy }
}

async function share(dest) {
  const s = await serve('README.md')
  const { base, proxy } = await tunnel(s, dest)
  try {
    const p = await newPage()
    // agent.js is there too: the course tells the agent where the user is
    let reported = false
    p.on('request', (r) => {
      if (new URL(r.url()).pathname === base + '/agent' && (r.postData() || '').includes('"file":"README.md"')) reported = true
    })
    await p.goto(`http://127.0.0.1:${proxy.address().port}/share/`)
    // the shell with this path, and no other bar in any frame
    const shell = async (text) => {
      for (let i = 0; i < 100; i++) {
        const bars = []
        for (const f of p.frames()) {
          const path = await f.evaluate(() =>
            document.querySelector('#top') &&
            [...document.querySelectorAll('#path .root, #path .folders a, #path .file')].map((el) => el.textContent).join('/')).catch(() => null)
          if (path !== null) bars.push([f, path])
        }
        if (bars.length === 1 && bars[0][1] === text) {
          const links = await bars[0][0].$$eval('#path a', (all) => all.map((a) => new URL(a.href).pathname))
          assert.ok(links.length && links.every((l) => l.startsWith(base + '/')), String(links))
          return bars[0][0]
        }
        await p.waitForTimeout(100)
      }
      throw new Error(`not one bar with "${text}" in ${p.frames().map((f) => f.url()).join(' ')}`)
    }
    const frame = await shell('Project folder/README.md')
    for (let i = 0; i < 50 && !reported; i++) await p.waitForTimeout(100)
    assert.ok(reported, 'the course reports nothing')
    await frame.click('#path .root')
    const listing = await shell('Project folder')
    await listing.frameLocator('#course').locator('a:has-text("unit-2")').click()
    await (await shell('Project folder/unit-2')).frameLocator('#course').locator('a:has-text("links.md")').click()
    const course = (await shell('Project folder/unit-2/links.md')).frameLocator('#course')
    await course.locator('a[href$="a.pdf"]').click()
    await (await shell('Project folder/unit-2/a.pdf')).click('#home')
    await shell('Project folder/README.md')
  } finally {
    proxy.close()
    proxy.closeAllConnections()
  }
}

// the agent is always in the bar, only its button and the head of the chat
// open and close the chat
sections.chat = async () => {
  const s = await serve('README.md')
  const url = `${s.origin}/liascript/chat.html?${s.origin}/README.md`
  const p = await openShell(url)
  const open = (is) => p.waitForFunction((is) => {
    const chat = document.querySelector('#chat')
    return chat.open === is && chat.getClientRects().length > 0 === is &&
      document.querySelector('#chat-button').getAttribute('aria-expanded') === String(is)
  }, is, { timeout: 5000 })

  await open(true)
  assert.strictEqual(await p.getAttribute('#chat-button', 'aria-label'), 'LiaAgent')
  await p.click('#chat-button')
  await open(false)
  assert.strictEqual((await box(p, '#view')).right, 1280)
  await p.click('#chat-button')
  await open(true)
  await p.click('#who')
  await open(false)
  await p.waitForFunction(() => document.activeElement.id === 'chat-button')

  // closed, on every page, and whatever the bar does
  await p.click('#devices')
  await p.click('#devices')
  await p.click('#browse')
  await p.keyboard.press('Escape')
  await p.click('#path .root')
  await at(p, '?/home', 'Project folder')
  for (const file of ['unit-2', 'dot.png', 'a.pdf']) {
    await p.frameLocator('#course').locator(`a:has-text("${file}")`).click()
    await p.waitForFunction((file) => document.querySelector('#path .file')?.textContent === file, file)
    assert.ok(await p.isVisible('#chat-button'), file)
    await open(false)
    if (file !== 'unit-2') await p.click('#path .folders a')
    await at(p, '?/home/unit-2', 'Project folder/unit-2')
  }
  await p.click('#home')
  await at(p, `?${s.origin}/README.md`, 'Project folder/README.md')
  await open(false)

  // the same name and face, with the green dot
  s.tool('set_agent', { name: 'tutor', emoji: '🎓', label: 'Tutor' })
  await p.waitForFunction(() => document.querySelector('#chat-button').textContent.includes('Tutor'))
  assert.strictEqual(await p.getAttribute('#chat-button', 'aria-label'), 'Tutor')
  assert.strictEqual(await p.locator('#chat-button .face.live svg').count(), 1)
  await p.click('#chat-button')
  await open(true)
  assert.ok((await p.textContent('#who')).includes('Tutor'))

  // docked below the bar, also with the devices
  for (const height of [36, 72, 36]) {
    await p.waitForFunction((height) => document.querySelector('#chat').getBoundingClientRect().top === height, height)
    assert.strictEqual((await box(p, '#top')).bottom, height)
    assert.ok((await box(p, '#say')).bottom <= 800)
    await p.click('#devices')
  }
  await p.context().close()

  // floating it is never over the bar: the place and size of an older version,
  // after a drag and a resize, below the devices, and in a lower window
  const f = await openShell(url, {
    init: `localStorage.getItem('liascript-chat-layout') || localStorage.setItem('liascript-chat-layout',
      JSON.stringify({ right: '0px', bottom: '5000px', height: '5000px', dock: false }))`,
  })
  const below = async (what) => {
    await f.waitForTimeout(300)
    const chat = await box(f, '#chat')
    assert.ok(chat.top >= (await box(f, '#top')).bottom, what + JSON.stringify(chat))
    assert.ok(chat.bottom <= f.viewportSize().height, what + JSON.stringify(chat))
  }
  const drag = async (selector, dx, dy) => {
    const b = await box(f, selector)
    const [x, y] = selector === '#grip' ? [b.left + 4, b.top + 4] : [b.left + 60, b.top + 15]
    await f.mouse.move(x, y)
    await f.mouse.down()
    await f.mouse.move(x + dx / 2, y + dy / 2)
    await f.mouse.move(x + dx, y + dy)
    await f.mouse.up()
  }
  await below('loaded ')
  await f.evaluate(() => {
    document.querySelector('#panel').style.height = '300px'
  })
  await drag('#who', -100, -900)
  await below('dragged ')
  assert.ok((await box(f, '#chat')).top < 100, 'it was dragged to the top')
  await drag('#who', 0, 300)
  await drag('#grip', -50, -900)
  await below('resized ')
  await f.click('#devices')
  await below('devices ')
  await f.click('#chat-button')
  await f.waitForSelector('#chat', { state: 'hidden' })
  await f.setViewportSize({ width: 1280, height: 500 })
  await f.waitForTimeout(200)
  await f.click('#chat-button')
  await below('lower ')
}

// nothing of the shell covers the arrows of LiaScript, see check-view.js
sections.arrows = async () => {
  const s = await serve('README.md')
  const q = `?${s.origin}/README.md#2`
  const ARROWS = ['lia-btn-prev', 'lia-btn-next']
  const hit = (id) => {
    const r = document.getElementById(id).getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + r.height / 2
    return { x, y, ok: document.elementFromPoint(x, y)?.closest('button')?.id === id }
  }
  // LiaScript takes only complete settings, so we change its own
  const first = await openShell(`${s.origin}/liascript/chat.html${q}`)
  const settings = JSON.parse(await (await first.waitForFunction(() => localStorage.getItem('settings'))).jsonValue())
  await first.context().close()

  let compared = 0
  let states = 0
  // from 768 px with the docked and the closed chat, below it in the view of
  // the course
  for (const [width, closed] of [[390], [600], [767], [900], [1280], [900, true], [1280, true]])
    for (const mode of ['Textbook', 'Presentation', 'Slides'])
      for (const toc of [true, false]) {
        const init = `localStorage.setItem('settings', ${JSON.stringify(JSON.stringify({ ...settings, mode, table_of_contents: toc }))})`
        const shell = await openShell(`${s.origin}/liascript/chat.html${q}`, { width, init })
        if (closed) {
          await shell.click('#chat-button')
          await shell.waitForSelector('#chat', { state: 'hidden' })
        }
        await shell.waitForFunction((docked) => document.body.classList.contains('docked') === docked, width >= 768 && !closed)
        const inside = await course(shell)
        const size = await inside.evaluate(() => ({ width: innerWidth, height: innerHeight }))
        const bare = await newPage({ ...size, init })
        await bare.goto(`${s.origin}/liascript/index.html${q}`)
        await bare.locator('#lia-btn-prev').waitFor({ state: 'attached' })
        for (const f of [bare, inside]) {
          const canvas = await f.locator('.lia-canvas').getAttribute('class')
          assert.ok(canvas.includes('lia-mode--' + mode.toLowerCase()), `${width} ${mode}: ${canvas}`)
        }
        for (const hidden of [false, true]) {
          for (const f of [bare, inside]) {
            if (hidden)
              await f.evaluate(() =>
                document.querySelector('.lia-canvas').classList.replace('lia-navigation--visible', 'lia-navigation--hidden'))
            await f.waitForTimeout(700) // LiaScript's transitions
          }
          for (const id of ARROWS) {
            states++
            const state = JSON.stringify({ width, closed, mode, toc, hidden, id })
            if (!(await bare.evaluate(hit, id)).ok) {
              console.log('  LiaScript covers it itself:', state)
              continue
            }
            const at = await inside.evaluate(hit, id)
            assert.ok(at.ok, 'in the frame: ' + state)
            const over = await shell.evaluate(([x, y]) => {
              const r = document.querySelector('#course').getBoundingClientRect()
              return document.elementFromPoint(r.left + x, r.top + y)?.id
            }, [at.x, at.y])
            assert.strictEqual(over, 'course', 'over the frame: ' + state)
            compared++
          }
        }
        await bare.context().close()
        await shell.context().close()
      }
  console.log(`  ${compared} of ${states} arrows compared`)
  assert.ok(compared > states / 2, 'most states must be comparable')
}

// --pdf: the agent knows the page and the selection of a PDF
sections.pdf = async () => {
  const IFRAME = { 'Sec-Fetch-Dest': 'iframe' }
  const type = async (s, headers) => (await get(s.origin + '/home/unit-2/text.pdf', headers)).headers['content-type']

  const plain = await serve('README.md')
  assert.match(await type(plain, IFRAME), /application\/pdf/, 'without --pdf the viewer of the browser')

  const s = await serve('README.md', '--pdf')
  assert.match(await type(s, IFRAME), /text\/html/, 'the viewer in the frame')
  assert.match(await type(s, { 'Sec-Fetch-Dest': 'empty' }), /application\/pdf/, 'the file for its fetch')
  // plain http and older share pages send no Sec-Fetch-Dest
  assert.match(await type(s, { Accept: 'text/html,*/*;q=0.8' }), /text\/html/, 'a frame asks for html')
  assert.match(await type(s, { Accept: '*/*' }), /application\/pdf/, 'a fetch for anything')
  assert.match(await type(s, {}), /application\/pdf/)

  // what get_state says, once it fits
  async function until(what, test) {
    let state
    for (let i = 0; i < 50; i++) {
      state = await s.state()
      if (test(state)) return state
      await new Promise((r) => setTimeout(r, 100))
    }
    assert.fail(what + ': ' + JSON.stringify(state))
  }

  const p = await newPage()
  const problems = []
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('console', (m) => /Content Security Policy|pdf/i.test(m.text()) && m.type() === 'error' && problems.push(m.text()))
  await p.goto(`${s.origin}/liascript/chat.html?/home/unit-2/text.pdf`)
  const frame = p.frameLocator('#course')
  await frame.locator('.textLayer :text("First page")').waitFor()
  assert.strictEqual(await frame.locator('#pages').textContent(), '3')
  const first = await until('first page', (state) => state.page === 1)
  assert.strictEqual(first.title, '/home/unit-2/text.pdf')
  assert.strictEqual(first.file, '')
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'text.pdf')

  // turning pages
  await frame.locator('#next').click()
  await until('next', (state) => state.page === 2)
  await frame.locator('#page').fill('3')
  await frame.locator('#page').press('Enter')
  await until('typed', (state) => state.page === 3)
  await frame.locator('#page').fill('99')
  await frame.locator('#page').press('Enter')
  assert.strictEqual(await frame.locator('#page').inputValue(), '3', 'no such page')
  await frame.locator('#previous').click()
  await until('previous', (state) => state.page === 2)

  // zoom
  const width = async () => (await frame.locator('.page').first().boundingBox()).width
  const before = await width()
  await frame.locator('#in').click()
  assert.ok((await width()) > before, 'larger')
  await frame.locator('#out').click()
  await frame.locator('#out').click()
  assert.ok((await width()) < before, 'smaller')
  await frame.locator('#fit').click()
  assert.ok(Math.abs((await width()) - before) < 2, 'the width of the window')
  await until('zoom keeps the page', (state) => state.page === 2)

  // F5 comes back to the page
  await p.waitForFunction(() => location.hash === '#page=2')
  await p.reload()
  await frame.locator('.textLayer :text("Second page")').waitFor()
  await until('after F5', (state) => state.page === 2)

  // the selection, also while the user types in the chat
  await frame.locator('.textLayer :text("Second page")').evaluate((el) => getSelection().selectAllChildren(el))
  await p.click('#say')
  const selected = await until('selection', (state) => state.selection)
  assert.strictEqual(selected.selection, 'Second page')
  assert.strictEqual(selected.page, 2)
  assert.strictEqual(selected.title, '/home/unit-2/text.pdf')

  // something else forgets both
  await p.click('#path .folders a')
  const listing = await until('listing', (state) => state.title === '/home/unit-2')
  assert.strictEqual(listing.page, 0)
  assert.strictEqual(listing.selection, '')

  // the page is a number, whatever the browser sends
  for (const [sent, page] of [['x', 0], [-1, 0], [1.5, 0], [7, 7], [1e12, 99999]]) {
    await p.evaluate((page) => fetch('/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'state', context: { file: '', title: 'x', page } }),
    }), sent)
    assert.strictEqual((await s.state()).page, page, String(sent))
  }
  assert.deepStrictEqual(problems, [])

  // a file that is no PDF says so
  await p.goto(`${s.origin}/liascript/chat.html?/home/unit-2/broken.pdf`)
  await frame.locator('#error:visible').waitFor()
  await until('a broken file', (state) => state.title === '/home/unit-2/broken.pdf' && state.page === 0)
}

// the search of the viewer, also on pages that are not rendered
sections.find = async () => {
  const s = await serve('README.md', '--pdf')
  const p = await newPage()
  await p.goto(`${s.origin}/liascript/chat.html?/home/unit-2/long.pdf`)
  const frame = p.frameLocator('#course')
  await frame.locator('.textLayer :text("Sheet 1")').first().waitFor()
  assert.strictEqual(await frame.locator('.page[data-page-number="20"] .textLayer').count(), 0, 'not rendered yet')

  const found = (text) => frame.locator('#found', { hasText: text }).waitFor({ timeout: 5000 })
  const page = (n) => frame.locator('#container').evaluate((_, n) => new Promise((resolve, reject) => {
    const input = document.getElementById('page')
    let left = 50
    const timer = setInterval(() => {
      if (input.value === String(n)) resolve(clearInterval(timer))
      else if (!--left) reject(new Error('page ' + input.value + ', not ' + n, clearInterval(timer)))
    }, 100)
  }), n)

  // Ctrl+F is the search field, not that of the browser
  await frame.locator('#container').focus()
  await p.keyboard.press('Control+f')
  assert.strictEqual(await frame.locator('#find').evaluate((el) => document.activeElement === el), true)
  await p.keyboard.type('NEEDLE')
  await found('1 / 2')
  await page(20)
  await frame.locator('.page[data-page-number="20"] .highlight.selected').waitFor()
  await p.keyboard.press('Enter')
  await found('2 / 2')
  await page(40)
  await p.keyboard.press('Shift+Enter')
  await found('1 / 2')
  await page(20)
  await frame.locator('#forward').click()
  await found('2 / 2')
  await frame.locator('#back').click()
  await found('1 / 2')

  await frame.locator('#find').fill('haystack')
  await found('No matches')
  await frame.locator('#find').fill('needle')
  await found('1 / 2')
  await frame.locator('#find').press('Escape')
  assert.strictEqual(await frame.locator('#find').inputValue(), '')
  await frame.locator('.highlight').first().waitFor({ state: 'detached' })
  assert.strictEqual(await frame.locator('#found').textContent(), '')
  assert.strictEqual(await frame.locator('#container').evaluate((el) => document.activeElement === el), true, 'back to the pages')

  // beside a wide chat the tools wrap and cover no page
  await p.setViewportSize({ width: 800, height: 700 })
  assert.strictEqual(await frame.locator('#tools').evaluate((el) =>
    el.scrollWidth <= el.clientWidth &&
    el.getBoundingClientRect().bottom <= document.querySelector('#container').getBoundingClientRect().top), true)
}

// the viewer through --share: everything stays below the path of the tab
sections.pdfshare = async () => {
  for (const dest of [true, false]) {
    const s = await serve('README.md', '--pdf')
    const { base, proxy } = await tunnel(s, dest)
    try {
      const origin = `http://127.0.0.1:${proxy.address().port}`
      const p = await newPage()
      const outside = []
      p.on('request', (r) => {
        const { pathname } = new URL(r.url())
        if (r.url().startsWith(origin) && !pathname.startsWith(base + '/') && pathname !== '/favicon.ico') outside.push(pathname)
      })
      const until = async (what, test) => {
        let state
        for (let i = 0; i < 50; i++) {
          state = await s.state()
          if (test(state)) return state
          await new Promise((r) => setTimeout(r, 100))
        }
        assert.fail(what + ': ' + JSON.stringify(state))
      }
      await p.goto(`${origin}${base}/liascript/chat.html?/home/unit-2/text.pdf`)
      const frame = p.frameLocator('#course')
      await frame.locator('.textLayer :text("First page")').waitFor({ timeout: 8000 })
      assert.strictEqual((await until('page 1', (state) => state.page === 1)).title, '/home/unit-2/text.pdf')
      await frame.locator('#next').click()
      await until('page 2', (state) => state.page === 2)
      await p.waitForFunction(() => location.hash === '#page=2')
      const at = new URL(p.url())
      assert.deepStrictEqual([at.pathname, at.search], [base + '/liascript/chat.html', '?/home/unit-2/text.pdf'])
      await p.reload()
      await frame.locator('.textLayer :text("Second page")').waitFor({ timeout: 8000 })
      await until('after F5', (state) => state.page === 2 && state.connected)
      await frame.locator('#find').fill('Third')
      await frame.locator('#found', { hasText: '1 / 1' }).waitFor({ timeout: 5000 })
      assert.strictEqual((await s.state()).connected, true)
      const gone = await s.ask('goto', { file: 'unit-2/long.pdf', page: 20 })
      assert.deepStrictEqual([gone.title, gone.page, gone.warning], ['/home/unit-2/long.pdf', 20, undefined])
      assert.deepStrictEqual(outside, [])
    } finally {
      proxy.close()
      proxy.closeAllConnections()
    }
  }
}

// on a phone the tools fit, and the chat in between changes nothing
sections.pdfphone = async () => {
  const s = await serve('README.md', '--pdf')
  for (const width of [320, 390]) {
    const p = await newPage({ width, height: 844, hasTouch: true, isMobile: true })
    await p.goto(`${s.origin}/liascript/chat.html?/home/unit-2/long.pdf#page=20`)
    const frame = p.frameLocator('#course')
    await frame.locator('.page[data-page-number="20"] .textLayer :text("needle")').waitFor()
    const size = () => frame.locator('#container').evaluate((el) => ({
      page: document.getElementById('page').value,
      width: Math.round(document.querySelector('.page').getBoundingClientRect().width),
      fits: document.querySelector('.page').getBoundingClientRect().width <= el.clientWidth,
      tools: document.getElementById('tools').scrollWidth <= innerWidth,
      high: document.getElementById('tools').offsetHeight,
      // smaller ones are hard to hit, below 16 px iOS zooms into a field
      small: [...document.querySelectorAll('#tools button')].filter((b) => b.offsetHeight < 40 || b.offsetWidth < 40).length,
      font: Math.min(...[...document.querySelectorAll('#tools input')].map((i) => parseFloat(getComputedStyle(i).fontSize))),
    }))
    const before = await size()
    assert.deepStrictEqual({ ...before, width: 0, high: 0 }, { page: '20', width: 0, fits: true, tools: true, high: 0, small: 0, font: 16 }, width + '')
    assert.ok(before.high <= 110, width + ': tools ' + before.high)

    await frame.locator('.page[data-page-number="20"] .textLayer :text("needle")').evaluate((el) => getSelection().selectAllChildren(el))
    await p.waitForTimeout(400)
    await p.tap('#to-chat')
    await p.waitForTimeout(600)
    const hidden = await s.state()
    assert.deepStrictEqual([hidden.page, hidden.selection], [20, 'Sheet 20 needle'], width + ': asked in the chat')
    await p.tap('#to-course')
    await p.waitForTimeout(600)
    assert.deepStrictEqual(await size(), before, width + ': back from the chat')

    // turned around
    await p.setViewportSize({ width: 740, height: width })
    await p.waitForTimeout(600)
    const turned = await size()
    assert.ok(turned.fits && turned.width > before.width && turned.page === '20', JSON.stringify(turned))
    await p.context().close()
  }
}

// goto opens a PDF and turns its pages
sections.goto = async () => {
  // refused before a browser could open
  const plain = await serve('README.md')
  assert.match((await plain.ask('goto', { file: 'unit-2/text.pdf' })).error, /--pdf/)
  assert.match((await plain.ask('goto', { page: 2 })).error, /--pdf/)

  const s = await serve('README.md', '--pdf')
  assert.match((await s.ask('goto', { page: 2 })).error, /no PDF is open/)
  const p = await openShell(`${s.origin}/liascript/chat.html?${s.origin}/README.md`)
  const frame = p.frameLocator('#course')
  // goto opens a real browser without a shell
  async function go(args) {
    assert.strictEqual((await s.state()).connected, true)
    return s.ask('goto', args)
  }
  for (let i = 0; i < 50 && (await s.state()).file !== 'README.md'; i++) await new Promise((r) => setTimeout(r, 100))

  for (const [args, message] of [
    [{ page: 2 }, /no PDF is open/],
    [{ file: 'unit-2/text.pdf', page: 0 }, /page must be/],
    [{ file: 'unit-2/text.pdf', page: 2, slide: 2 }, /combines/],
    [{ file: 'unit-2/text.pdf', section: '# A' }, /combines/],
    [{ url: 'https://example.org/', page: 2 }, /combines/],
    [{ file: 'README.md', page: 2 }, /\.pdf/],
    [{ file: '../x.pdf' }, /below root/],
    [{ file: '/etc/x.pdf' }, /below root/],
    [{ file: 'unit-2/missing.pdf' }, /no such file/],
  ]) assert.match((await go(args)).error || 'no error', message, JSON.stringify(args))

  // from a course
  let state = await go({ file: 'unit-2/long.pdf', page: 20 })
  assert.deepStrictEqual([state.title, state.page, state.file, state.warning], ['/home/unit-2/long.pdf', 20, '', undefined])
  assert.strictEqual((await p.textContent('#path .file')).trim(), 'long.pdf')

  // the open one is not loaded again
  await (await course(p)).evaluate(() => (window.__mark = true))
  state = await go({ page: 33 })
  assert.deepStrictEqual([state.page, state.warning], [33, undefined])
  state = await go({ file: 'unit-2/long.pdf', page: 5 })
  assert.deepStrictEqual([state.page, state.warning], [5, undefined])
  assert.strictEqual(await (await course(p)).evaluate(() => window.__mark), true)
  // it is there already: no report comes, no long wait
  const start = Date.now()
  state = await go({ page: 5 })
  assert.deepStrictEqual([state.page, state.warning], [5, undefined])
  assert.ok(Date.now() - start < 4000, 'waited ' + (Date.now() - start))

  // another one, from its first page
  state = await go({ file: 'unit-2/a #1?.pdf' })
  assert.deepStrictEqual([state.title, state.page, state.warning], ['/home/unit-2/a #1?.pdf', 1, undefined])
  await frame.locator('.textLayer :text("Odd name")').waitFor()
  state = await go({ page: 9 })
  assert.strictEqual(state.page, 1)
  assert.match(state.warning, /page 1/, 'no such page')

  // and back to a course
  state = await go({ file: 'README.md', slide: 2 })
  assert.deepStrictEqual([state.file, state.slide, state.page], ['README.md', 2, 0])
}

// A link to a course on the LiaScript website: the player of the site would
// take the address of the proxy for its course, so the one of this server
// shows it and reports slide and quizzes like for a file of the project
sections.website = async () => {
  const s = await serve('README.md')
  // the course of another server
  const other = await serve('README.md')
  const link = `https://liascript.github.io/course/?${other.origin}/unit-2/quiz.md`
  const p = await openShell(`${s.origin}/liascript/chat.html?web=${encodeURIComponent(link + '#2')}`)
  assert.strictEqual((await course(p)).url(), `${s.origin}/liascript/index.html?${other.origin}/unit-2/quiz.md#2`)
  async function until(what, done) {
    let state
    for (let i = 0; i < 50 && !done((state = await s.state())); i++) await new Promise((r) => setTimeout(r, 100))
    assert.ok(done(state), what + ': ' + JSON.stringify(state))
    return state
  }
  // no file of root, and url leads back here
  let state = await until('reported', (state) => state.web && state.slide === 2)
  assert.deepStrictEqual([state.file, state.web], ['', link])
  assert.strictEqual(state.url, `${s.origin}/liascript/chat.html?web=${encodeURIComponent(link)}`)

  // goto: its slides, and from a file of the project the link again
  state = await s.ask('goto', { slide: 1 })
  assert.deepStrictEqual([state.file, state.web, state.slide], ['', link, 1])
  state = await s.ask('goto', { file: 'README.md' })
  assert.deepStrictEqual([state.file, state.web, state.warning], ['README.md', '', undefined])
  state = await s.ask('goto', { url: link })
  assert.deepStrictEqual([state.file, state.web, state.warning], ['', link, undefined])

  // the third wrong answer of a quiz asks the agent for help
  const frame = p.frameLocator('#course')
  for (const answer of ['1', '2', '3']) {
    await frame.locator('.lia-quiz input').fill(answer)
    await frame.locator('.lia-quiz__check').click()
  }
  let event
  do event = await s.ask('wait_for_event', { timeout_s: 2 })
  while (!event.timeout && !(event.type === 'activity' && event.params.help))
  assert.deepStrictEqual([event.params.kind, event.params.trial, event.context.web, event.context.file], ['quiz', '3', link, ''])
  await p.context().close()
}

// Claude Code's Monitor cuts a line at about 500 characters: a long selection
// must not push out the page and the question
sections.events = async () => {
  const s = await serve('README.md')
  let lines = ''
  const watch = http.get((await s.state()).events, (res) => res.on('data', (chunk) => (lines += chunk)))
  await new Promise((r) => setTimeout(r, 300))
  const p = await newPage()
  await p.goto(s.origin + '/liascript/bar.js')
  async function chat(text, selection) {
    lines = ''
    await p.evaluate((body) => fetch('/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }), { type: 'chat', params: { text }, context: { file: '', title: '/home/uploads/prolog.pdf', page: 20, selection } })
    for (let i = 0; i < 30 && !lines.includes('"type":"chat"'); i++) await new Promise((r) => setTimeout(r, 100))
    return lines.split('\n').find((line) => line.includes('"type":"chat"'))
  }

  const long = 'Vorfahr '.repeat(120)
  const line = await chat('What does this mean?', long)
  assert.ok(line.length < 500, line.length + ': ' + line)
  const event = JSON.parse(line)
  assert.strictEqual(event.context.page, 20)
  assert.strictEqual(event.context.selection, long.slice(0, 150))
  assert.strictEqual(event.context.selection_length, long.length)
  assert.strictEqual(event.params.text, 'What does this mean?')

  // whole everywhere else
  assert.strictEqual((await s.state()).selection, long)
  let waited
  do waited = await s.ask('wait_for_event', { timeout_s: 0 })
  while (!waited.timeout && waited.type !== 'chat')
  assert.strictEqual(waited.context.selection, long)
  assert.strictEqual('selection_length' in waited.context, false)

  // a short one stays as it is
  const short = JSON.parse(await chat('And this?', 'rot(X)'))
  assert.strictEqual(short.context.selection, 'rot(X)')
  assert.strictEqual('selection_length' in short.context, false)
  watch.destroy()
}

// Ctrl+V of a screenshot: its link waits in the input for the question, a
// copy from a text program stays text
sections.paste = async () => {
  const s = await serve('README.md')
  const p = await openShell(`${s.origin}/liascript/chat.html?${s.origin}/unit-2/respiration.md`)
  const sent = []
  p.on('request', (r) => {
    if (r.url().endsWith('/agent') && (r.postData() || '').includes('"type":"chat"')) sent.push(JSON.parse(r.postData()))
  })
  const paste = (types) => p.evaluate((types) => {
    const data = new DataTransfer()
    const dot = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    data.items.add(new File([Uint8Array.from(atob(dot), (c) => c.charCodeAt(0))], 'image.png', { type: 'image/png' }))
    types.forEach((type) => data.setData(type, 'cell'))
    document.querySelector('#say textarea').dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, types)

  await paste(['text/html', 'text/plain'])
  await paste([])
  await p.waitForFunction(() => document.querySelector('#say textarea').value === '![image.png](uploads/image.png) ')
  assert.deepStrictEqual(fs.readdirSync(path.join(PROJECT, 'uploads')), ['image.png'], 'not the copy with text')
  assert.strictEqual(sent.length, 0, 'nothing goes out before Enter')

  await p.type('#say textarea', 'What is this?')
  await p.keyboard.press('Enter')
  for (let i = 0; i < 50 && !sent.length; i++) await new Promise((r) => setTimeout(r, 100))
  assert.strictEqual(sent[0].params.text, '![image.png](uploads/image.png) What is this?')

  // the picture shows, also next to a course in a folder and over a listing
  const shows = (page) => page.frames().find((f) => f.url().includes('/lia-chat/app/'))
    .waitForFunction(() => [...document.images].some((img) => img.src.endsWith('/uploads/image.png') && img.naturalWidth === 1))
  await shows(p)
  await p.goto(`${s.origin}/liascript/chat.html?/home/unit-2`)
  await p.waitForFunction((base) => document.querySelector('lia-chat')?.getAttribute('base') === base, s.origin + '/')
  await shows(p)

  // a click enlarges it over the whole page, Escape closes
  await p.frames().find((f) => f.url().includes('/lia-chat/app/')).evaluate(() => document.images[0].click())
  await p.waitForFunction(() => document.querySelector('#zoom').open && document.querySelector('#zoom img').naturalWidth === 1)
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => !document.querySelector('#zoom').open)
  await p.context().close()
}

// live reload on the port of the server, bound like it: port + 10000 was open on every interface
sections.reload = async () => {
  const s = await serve('README.md', '--live')
  const p = await newPage()
  const connected = p.waitForEvent('websocket')
  await p.goto(`${s.origin}/liascript/chat.html?${s.origin}/README.md`)
  assert.strictEqual(new URL((await connected).url()).port, String(s.port), 'reload shares the port')
  const other = Number(new URL(s.origin).port) + 10000
  const open = await new Promise((resolve) => {
    const c = net.connect(other, '0.0.0.0').once('connect', () => resolve(c.destroy() || true)).once('error', () => resolve(false))
  })
  assert.strictEqual(open, false, 'no second port')
  await p.context().close()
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
    servers.forEach((server) => server.kill())
    for (const dir of [PROJECT, HOME]) fs.rmSync(dir, { recursive: true, force: true })
    process.exit()
  })
