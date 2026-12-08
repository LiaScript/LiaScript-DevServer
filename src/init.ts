// `lialms init` and `lialms update`: LiaAgent, the LiaScript skills and
// MCP configurations in the current folder. isomorphic-git fetches the agent and skills, so it works
// where git cannot be installed, like git.ts.
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'

const git = require('isomorphic-git')
const http = require('isomorphic-git/http/node')
const toml = require('smol-toml')

// only these: the repository may hold a README.md or journal.md of its own,
// which must never overwrite the course
const AGENT = [
  'CLAUDE.md',
  'AGENTS.md',
  '.windsurfrules',
  '.cursor/rules/agent.md',
  '.codex/AGENTS.md',
  '.github/copilot-instructions.md',
  'specs',
]
// Claude Code reads .claude/skills, Codex, Copilot and others .agents/skills;
// copies, not symlinks, which Windows allows without admin rights only in developer mode
const SKILLS = ['.claude/skills', '.agents/skills']

// update replaces, init keeps what is there. A file of the user's own (CLAUDE.md
// of another project) stays in both: every generated one starts with the name
// of the project, which was Teaching-Agent before LiaAgent
function foreign(file: string) {
  return fs.statSync(file).isFile() && !/^# (LiaAgent|Teaching-Agent)/.test(fs.readFileSync(file, 'utf8'))
}

// true if the path is LiaAgent's or a skill's (written or kept), false for the user's own
function put(from: string, root: string, rel: string, update: boolean) {
  const to = path.join(root, rel)
  if (fs.existsSync(to) && foreign(to)) {
    console.log('kept    (your own)', rel)
    return false
  }
  if (!update && fs.existsSync(to)) {
    console.log('kept   ', rel)
    return true
  }
  fs.rmSync(to, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.cpSync(from, to, { recursive: true })
  console.log('wrote  ', rel)
  return true
}

// init and update bring LiaAgent and the skills back, the course's repository
// does not need them, nor node_modules. Adds the missing lines, keeps the rest;
// one line per skill, so skills of the user's own stay in the repository
function gitignore(root: string, ours: string[]) {
  const file = path.join(root, '.gitignore')
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const have = new Set(text.split(/\r?\n/).map((line) => line.trim()))
  const lines = ['node_modules/'].concat(
    ours.map((rel) => '/' + rel.split(path.sep).join('/') + (fs.statSync(path.join(root, rel)).isDirectory() ? '/' : ''))
  )
  const missing = lines.filter((line) => !have.has(line))
  if (!missing.length) return console.log('kept   ', '.gitignore')
  const before = text === '' ? '' : text.endsWith('\n') ? '\n' : '\n\n'
  fs.writeFileSync(file, text + before + '# lialms init\n' + missing.join('\n') + '\n')
  console.log('wrote  ', '.gitignore')
}

async function fetchRepo(url: string, tmp: string) {
  const dir = path.join(tmp, path.basename(url))
  console.log('fetch  ', url)
  await git.clone({ fs, http, dir, url, depth: 1, singleBranch: true })
  return dir
}

// a standalone binary is not on the PATH as lialms
const MCP_COMMAND = (process as any).pkg ? process.execPath : 'lialms'
const MCP_ARGS = ['--mcp', '--live', '--proxy', 'full', '--pdf', '-i', 'journal.md']
// the preview and the chat, all of them read the course or write the chat only: write_section, run_in_page
// and the git tools keep asking
const CODEX_CHAT_TOOLS = ['get_state', 'goto', 'set_agent', 'read_section', 'read_chat', 'chat', 'wait_for_event', 'outline', 'find_teacher']

// adds the liascript server, never changes one that is there
function mcpJson(root: string) {
  const file = path.join(root, '.mcp.json')
  const config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  config.mcpServers = config.mcpServers || {}
  if (config.mcpServers.liascript) return console.log('kept   ', '.mcp.json')
  config.mcpServers.liascript = {
    command: MCP_COMMAND,
    args: MCP_ARGS,
  }
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
  console.log('wrote  ', '.mcp.json')
}

function codexToml(root: string) {
  const rel = path.join('.codex', 'config.toml')
  const file = path.join(root, rel)
  const original = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const defaults = `[mcp_servers.liascript]
command = ${JSON.stringify(MCP_COMMAND)}
args = ${JSON.stringify(MCP_ARGS)}
tool_timeout_sec = 3600
`
  const parse = (text: string) => toml.parse(text, { integersAsBigInt: true })
  const config = parse(original)
  config.mcp_servers ??= {}
  const existing = config.mcp_servers.liascript
  const server = (config.mcp_servers.liascript ??= parse(defaults).mcp_servers.liascript)
  server.tools ??= {}
  const missing = CODEX_CHAT_TOOLS.filter((name) => server.tools[name]?.approval_mode === undefined)
  if (!missing.length) return console.log('kept   ', rel)

  const approvals = missing.map((name) => `[mcp_servers.liascript.tools.${name}]\napproval_mode = "approve"\n`)
  const prefix = original && (original.endsWith('\n') ? original + '\n' : original + '\n\n')
  let updated = prefix + [...(existing ? [] : [defaults]), ...approvals].join('\n')
  try {
    parse(updated)
  } catch {
    // Inline tables and tools with existing settings need to be merged structurally.
    for (const name of missing) (server.tools[name] ??= {}).approval_mode = 'approve'
    updated = toml.stringify(config, { numbersAsFloat: true })
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, updated)
  console.log('wrote  ', rel)
}

// Mistral Vibe reads no .mcp.json and loads .vibe/config.toml only in a folder the user trusted.
// Its default timeouts (10 s start, 60 s per call) are too short for a pkg binary and git_clone
function vibeToml(root: string) {
  const rel = path.join('.vibe', 'config.toml')
  const file = path.join(root, rel)
  const note = '(Vibe loads it once you trust the folder)'
  const original = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
  const server = `[[mcp_servers]]
name = "liascript"
transport = "stdio"
command = ${JSON.stringify(MCP_COMMAND)}
args = ${JSON.stringify(MCP_ARGS)}
startup_timeout_sec = 30
tool_timeout_sec = 3600
`
  const parse = (text: string) => toml.parse(text, { integersAsBigInt: true })
  const config = parse(original)
  const servers = (config.mcp_servers ??= [])
  const hasServer = servers.some((s: any) => s.name === 'liascript')
  config.tools ??= {}
  const missing = CODEX_CHAT_TOOLS.map((name) => 'liascript_' + name).filter((name) => config.tools[name]?.permission === undefined)
  if (hasServer && !missing.length) return console.log('kept   ', rel, note)

  const permissions = missing.map((name) => `[tools.${name}]\npermission = "always"\n`)
  const prefix = original && (original.endsWith('\n') ? original + '\n' : original + '\n\n')
  let updated = prefix + [...(hasServer ? [] : [server]), ...permissions].join('\n')
  try {
    parse(updated)
  } catch {
    // inline tables or tool tables with other settings need a structural merge, as for Codex
    if (!hasServer) servers.push(parse(server).mcp_servers[0])
    for (const name of missing) (config.tools[name] ??= {}).permission = 'always'
    updated = toml.stringify(config, { numbersAsFloat: true })
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, updated)
  console.log('wrote  ', rel, note)
}

// opencode does not read .mcp.json; mcp.<name> works in 1.x and 2.x, mcp.servers.<name> only in 2.x
function opencodeJson(root: string) {
  const file = path.join(root, 'opencode.json')
  const config = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { $schema: 'https://opencode.ai/config.json' }
  config.mcp = config.mcp || {}
  if (config.mcp.liascript || config.mcp.servers?.liascript) return console.log('kept   ', 'opencode.json')
  config.mcp.liascript = {
    type: 'local',
    command: [MCP_COMMAND, ...MCP_ARGS],
  }
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
  console.log('wrote  ', 'opencode.json')
}

// OpenCode has no channel and no Monitor: the plugin reads get_state.events in
// their place (src/opencode-plugin.js). Ours while its first line says so
const PLUGIN = path.join('.opencode', 'plugins', 'liascript.js')
// the bundle's __dirname is src/ of the package, the plugin is copied to dist/ by the build
const PLUGIN_SOURCE = path.join(__dirname, '..', 'dist', 'opencode-plugin.js')

function opencodePlugin(root: string, update: boolean, from: string) {
  const to = path.join(root, PLUGIN)
  if (fs.existsSync(to) && !fs.readFileSync(to, 'utf8').startsWith('// liamcp OpenCode plugin')) {
    console.log('kept    (your own)', PLUGIN)
    return false
  }
  if (!update && fs.existsSync(to)) {
    console.log('kept   ', PLUGIN)
    return true
  }
  fs.mkdirSync(path.dirname(to), { recursive: true })
  fs.copyFileSync(from, to)
  console.log('wrote  ', PLUGIN)
  return true
}

// Cline (4.x) reads the MCP servers of a project only from a plugin in .cline/plugins.
// It starts them in the plugin's folder (cwd cannot leave it, hence --cwd) and takes a
// bare command only, so not the absolute path of a standalone binary
const CLINE = path.join('.cline', 'plugins', 'liascript')

function clinePlugin(root: string) {
  const dir = path.join(root, CLINE)
  if (fs.existsSync(dir)) return console.log('kept   ', CLINE)
  if ((process as any).pkg) return console.log('skipped', CLINE, '(Cline needs lialms on the PATH)')
  const schema = 'https://agent-plugins.org/schemas/1.0.0/'
  const write = (file: string, json: object) => fs.writeFileSync(path.join(dir, file), JSON.stringify(json, null, 2) + '\n')
  fs.mkdirSync(dir, { recursive: true })
  write('plugin.json', { $schema: schema + 'plugin.schema.json', name: 'liascript', description: 'LiaScript DevServer: preview and chat' })
  write('mcp.json', {
    $schema: schema + 'mcp.schema.json',
    mcpServers: {
      liascript: { type: 'stdio', command: 'lialms', args: ['--cwd', '${PLUGIN_ROOT}/../../..', ...MCP_ARGS] },
    },
  })
  console.log('wrote  ', CLINE)
}

// Claude Code starts the server without asking (after the folder's trust prompt)
function claudeSettings(root: string) {
  const file = path.join(root, '.claude', 'settings.json')
  const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
  const enabled: string[] = (settings.enabledMcpjsonServers = settings.enabledMcpjsonServers || [])
  if (enabled.includes('liascript')) return console.log('kept   ', '.claude/settings.json')
  enabled.push('liascript')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(settings, null, 2) + '\n')
  console.log('wrote  ', '.claude/settings.json')
}

export async function init(update: boolean, root = process.cwd(), plugin = PLUGIN_SOURCE) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lialms-'))
  try {
    const agent = await fetchRepo('https://github.com/LiaScript/LiaAgent', tmp)
    const skills = path.join(await fetchRepo('https://github.com/LiaScript/skills', tmp), 'skills')

    const ours: string[] = []
    for (const rel of AGENT) {
      if (fs.existsSync(path.join(agent, rel)) && put(path.join(agent, rel), root, rel, update)) ours.push(rel)
    }
    for (const name of fs.readdirSync(skills)) {
      if (!fs.existsSync(path.join(skills, name, 'SKILL.md'))) continue
      for (const dir of SKILLS) {
        const rel = path.join(dir, name)
        if (put(path.join(skills, name), root, rel, update)) ours.push(rel)
      }
    }
    mcpJson(root)
    codexToml(root)
    vibeToml(root)
    opencodeJson(root)
    if (opencodePlugin(root, update, plugin)) ours.push(PLUGIN)
    clinePlugin(root)
    claudeSettings(root)
    gitignore(root, ours)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}
