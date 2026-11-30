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
function get(url) {
  return new Promise((resolve, reject) => {
    http
      .get(url, (res) => {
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
    stdio: ['pipe', 'ignore', 'pipe'],
  })
  let err = ''
  child.stderr.on('data', (c) => (err += c))
  servers.push(child)
  const origin = `http://localhost:${port}`
  for (let i = 0; i < 100; i++) {
    if (await get(origin + '/').catch(() => null)) return { port, origin }
    if (child.exitCode !== null) break
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('the server did not start:\n' + err)
}

let browser

// a page in a context of its own, init runs in it and in its frames
async function newPage({ width = 1280, height = 800, init } = {}) {
  if (!browser) {
    const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright')
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH })
  }
  const context = await browser.newContext({ viewport: { width, height } })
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
  // from 768 px with the docked chat, below it in the view of the course
  for (const width of [390, 600, 767, 900, 1280])
    for (const mode of ['Textbook', 'Presentation', 'Slides'])
      for (const toc of [true, false]) {
        const init = `localStorage.setItem('settings', ${JSON.stringify(JSON.stringify({ ...settings, mode, table_of_contents: toc }))})`
        const shell = await openShell(`${s.origin}/liascript/chat.html${q}`, { width, init })
        assert.strictEqual(await shell.evaluate(() => document.body.classList.contains('docked')), width >= 768)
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
            const state = JSON.stringify({ width, mode, toc, hidden, id })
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
