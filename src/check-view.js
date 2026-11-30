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
write('a-long-folder-name/another-long-folder-name/a-very-long-file-name-for-a-course.md', '# Long\n\nOne\n')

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

const sections = {}

sections.server = async () => {
  const PLAYER = '/liascript/index.html?'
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
  assert.match(
    test.log(),
    /on your network:\s+https:\/\/LiaScript\.github\.io\/course\/\?http:\/\/(?!localhost)\S+\/README\.md/,
  )
  // unchanged, with its double slash and the configured host
  assert.strictEqual(
    (await get(test.origin + '/home/README.md', { Host: `127.0.0.1:${test.port}` })).location,
    `${online}http://localhost:${test.port}//README.md`,
  )
  assert.ok(!(await get(test.origin + '/home')).body.includes('Back to the start of the course'))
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
  .then(() => {
    servers.forEach((server) => server.stop())
    fs.rmSync(PROJECT, { recursive: true, force: true })
    process.exit()
  })
