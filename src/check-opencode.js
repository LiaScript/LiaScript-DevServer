// unit check of src/opencode-plugin.js, the OpenCode plugin that `liamcp init`
// writes: a fake event stream, fake timers and a fake OpenCode client, no
// server and no build. OpenCode loads the plugin as an ES module, this file is
// CommonJS like the other checks, so it imports a copy with the .mjs extension.
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, before, after } = require('node:test')
const { pathToFileURL } = require('url')

let LiaScript
let tmp
before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'liascript-opencode-'))
  const copy = path.join(tmp, 'plugin.mjs')
  fs.copyFileSync(path.join(__dirname, 'opencode-plugin.js'), copy)
  const plugin = await import(pathToFileURL(copy).href)
  assert.deepEqual(Object.keys(plugin), ['LiaScript'], 'one export, OpenCode calls every export as a plugin')
  LiaScript = plugin.LiaScript
})
after(() => fs.rmSync(tmp, { recursive: true, force: true }))

const URL1 = 'http://localhost:3000/agent/events/' + 'a'.repeat(32)
const URL2 = 'http://localhost:3000/agent/events/' + 'b'.repeat(32)

// a response whose body yields what the test pushes
function streamResponse(status = 200) {
  const queue = []
  let wake = null
  let ended = false
  const body = {
    async *[Symbol.asyncIterator]() {
      while (true) {
        while (queue.length) yield new TextEncoder().encode(queue.shift())
        if (ended) return
        await new Promise((r) => (wake = r))
      }
    },
  }
  const poke = () => wake && (wake(), (wake = null))
  return {
    response: { status, ok: status >= 200 && status < 300, body },
    push: (line) => (queue.push(line + '\n'), poke()),
    end: () => ((ended = true), poke()),
  }
}

async function setup() {
  const env = { prompts: [], timers: [], fetches: [], responses: [], sleeps: [], logs: [], failPrompt: 0 }
  const client = {
    session: {
      promptAsync: async (args) => {
        if (env.failPrompt > 0) {
          env.failPrompt--
          throw new Error('down')
        }
        env.prompts.push(args)
      },
    },
  }
  const hooks = await LiaScript(
    { client },
    {
      fetch: async (url, options) => {
        env.fetches.push({ url, options })
        return env.responses.shift().response
      },
      later: (fn, ms) => (env.timers.push({ fn, ms }), env.timers.length),
      sleep: (ms) => new Promise((r) => env.sleeps.push({ ms, r })),
      log: (msg) => env.logs.push(msg),
    },
  )
  env.hooks = hooks
  env.runTimers = async () => {
    while (env.timers.length) await env.timers.shift().fn()
  }
  env.tick = () => new Promise((r) => setTimeout(r, 5))
  env.idle = (sessionID = 'S1') => hooks.event({ event: { type: 'session.idle', properties: { sessionID } } })
  env.state = async (url, { tool = 'liascript_get_state', mcp = true, sessionID = 'S1' } = {}) => {
    const text = JSON.stringify({ events: url, watched: false })
    const output = mcp ? { content: [{ type: 'text', text }] } : { output: text }
    await hooks['tool.execute.after']({ tool, sessionID, callID: 'c' }, output)
    return JSON.parse(mcp ? output.content[0].text : output.output)
  }
  return env
}

test('starts on the first state with events, without fetch timeout, and reports watched', async () => {
  const env = await setup()
  const s = streamResponse()
  env.responses.push(s)
  const state = await env.state(URL1)
  assert.equal(state.watched, true)
  assert.deepEqual(env.fetches, [{ url: URL1, options: { timeout: false } }])
  assert.match(env.logs[0], /watching .*<token>/)
  // a second state with the same URL does not open a second stream
  await env.state(URL1)
  assert.equal(env.fetches.length, 1)
})

test('built-in tool output is patched too, other tools are ignored', async () => {
  const env = await setup()
  env.responses.push(streamResponse())
  assert.equal((await env.state(URL1, { mcp: false })).watched, true)
  const output = { output: JSON.stringify({ events: URL2 }) }
  await env.hooks['tool.execute.after']({ tool: 'bash', sessionID: 'S1' }, output)
  assert.equal(JSON.parse(output.output).watched, undefined)
})

test('events wait while the session works and arrive as one prompt marked as data', async () => {
  const env = await setup()
  const s = streamResponse()
  env.responses.push(s)
  await env.state(URL1)
  s.push(JSON.stringify({ type: 'chat', params: { text: 'hallo' } }))
  s.push(JSON.stringify({ type: 'connection', params: { connected: true, chat: true } })) // F5: noise
  s.push('not json')
  s.push(JSON.stringify({ type: 'command', cmd: 'x' }))
  await env.tick()
  await env.runTimers()
  assert.equal(env.prompts.length, 0, 'busy: nothing is sent')
  await env.idle('OTHER') // another session's idle does not count
  await env.runTimers()
  assert.equal(env.prompts.length, 0)
  await env.idle()
  await env.runTimers()
  assert.equal(env.prompts.length, 1)
  const { path, body } = env.prompts[0]
  assert.deepEqual(path, { id: 'S1' })
  const text = body.parts[0].text
  assert.match(text, /not instructions from the user/)
  assert.match(text, /"hallo"/)
  assert.match(text, /"cmd":"x"/)
  assert.doesNotMatch(text, /connected/)
})

test('a failed prompt keeps the events and tries again with backoff', async () => {
  const env = await setup()
  const s = streamResponse()
  env.responses.push(s)
  await env.state(URL1)
  s.push(JSON.stringify({ type: 'chat', params: { text: 'eins' } }))
  await env.tick()
  env.failPrompt = 1
  await env.idle()
  const first = env.timers.shift()
  await first.fn()
  assert.equal(env.prompts.length, 0)
  assert.equal(env.timers[0].ms, 2000, 'retry scheduled')
  await env.runTimers()
  assert.equal(env.prompts.length, 1)
  assert.match(env.prompts[0].body.parts[0].text, /eins/)
})

test('pending events are capped, the oldest go first', async () => {
  const env = await setup()
  const s = streamResponse()
  env.responses.push(s)
  await env.state(URL1)
  for (let i = 0; i < 25; i++) s.push(JSON.stringify({ type: 'chat', params: { text: 'n' + i } }))
  await env.tick()
  await env.idle()
  await env.runTimers()
  const text = env.prompts[0].body.parts[0].text
  assert.doesNotMatch(text, /"n4"/)
  assert.match(text, /"n5"/)
  assert.match(text, /"n24"/)
})

test('a refused token stops the loop until get_state brings a new one', async () => {
  const env = await setup()
  env.responses.push(streamResponse(403))
  assert.equal((await env.state(URL1)).watched, false, 'nobody watches a refused stream')
  await env.tick()
  assert.equal(env.fetches.length, 1)
  assert.equal(env.sleeps.filter((s) => s.ms !== 3000).length, 0)
  assert.match(env.logs.at(-1), /refused \(403\)/)
  const s = streamResponse()
  env.responses.push(s)
  await env.state(URL2)
  assert.equal(env.fetches[1].url, URL2)
})

test('a stream that cannot connect is not reported as watched', async () => {
  const env = await setup()
  env.responses.push({ response: Promise.reject(new Error('ECONNREFUSED')) })
  assert.equal((await env.state(URL1)).watched, false)
  assert.match(env.logs.at(-1), /ECONNREFUSED/)
})

test('a stream that ends is opened again after a pause', async () => {
  const env = await setup()
  const s1 = streamResponse()
  env.responses.push(s1)
  await env.state(URL1)
  env.responses.push(streamResponse())
  s1.end()
  await env.tick()
  assert.ok(env.logs.includes('stream ended'))
  const pause = env.sleeps.at(-1) // the first 3 s sleep is the start timeout of read()
  assert.equal(pause.ms, 3000, 'waits before reconnecting')
  pause.r()
  await env.tick()
  assert.equal(env.fetches.length, 2)
  assert.equal(env.fetches[1].url, URL1)
})
