import * as express from 'express'

import * as fs from 'fs'
import * as http from 'http'
import * as os from 'os'
import * as path from 'path'
const packageJson = require('../package.json')

const cors = require('cors')
const handlebars = require('handlebars')
const open = require('open')
const bodyParser = require('body-parser')
// shortcut: the file of reload's own CLI, its index drops the server argument; check it after updating reload
const reload = require('reload/lib/reload')
const chokidar = require('chokidar')

const app: express.Application = express()
app.use(bodyParser.json())
app.locals.version = packageJson.version

var dirname = ''
var node_modules
var liascriptPath = ''
var reloadInstance: any = null
var watcher: any = null

var clients: any[] = []

// the address the browser used, so that a course opened over the network does
// not point to the localhost of the other device
function originOf(req: express.Request): string {
  return `${req.protocol}://${req.get('host')}`
}

const gotoScript = `<script>
if (!window.LIA) {
  window.LIA = {}
}

var filename__ = document.location.search.replace("?"+document.location.origin, "")

window.LIA.lineGoto = function(linenumber) {
  fetch("/lineGoto", {
    method: "POST",
    headers: {'Content-Type': 'application/json'}, 
    body: JSON.stringify({
      "linenumber": linenumber,
      "filename": filename__
    })
  }).then(res => {
    console.log("Goto line", linenumber);
  });
}

const events = new EventSource('/gotoLine');
events.onmessage = (event) => {
  try {
    const data = JSON.parse(event.data);
    if (data.filename == filename__) {
      console.log("goto line:", data.linenumber);
      window.LIA.gotoLine(data.linenumber)
    }
  } catch (e) {
    console.warn("gotoLine failed")
  }
};
</script>`

var serverPointer: any

init(__dirname)

export function init(serverPath?: string, nodeModulesPath?: string) {
  dirname = serverPath || path.join(__dirname, '..')

  // the editor in node_modules of the package, or next to it (npx and a local
  // npm install put the dependencies up, beside @liascript/devserver)
  node_modules = nodeModulesPath || path.join(dirname, 'node_modules')
  if (!nodeModulesPath)
    for (let d = dirname; ; d = path.dirname(d)) {
      if (fs.existsSync(path.join(d, 'node_modules', '@liascript/editor/dist'))) {
        node_modules = path.join(d, 'node_modules')
        break
      }
      if (path.dirname(d) === d) break
    }

  liascriptPath = path.resolve(
    path.join(node_modules, '@liascript/editor/dist'),
  )
}

// What is at a path of the project, null if nothing is. A link to a file is
// that file, as in its address without /home. One to a folder stays a link, a
// listing of it could show what is outside of the project.
function statsOf(file: string): fs.Stats | null {
  try {
    const stats = fs.lstatSync(file)
    if (!stats.isSymbolicLink()) return stats
    const target = fs.statSync(file)
    return target.isFile() ? target : stats
  } catch (e) {
    return null
  }
}

export async function start(
  port?: number,
  hostname?: string,
  input?: string,
  responsiveVoice?: string,
  liveReload?: boolean,
  openInBrowser?: boolean,
  testOnline?: boolean,
  gotoCallback?: (linenumber: number, filename: string) => void,
) {
  port = port || 3000
  hostname = hostname || 'localhost'
  openInBrowser = openInBrowser || false
  input = input || '.'
  liveReload = liveReload || false
  testOnline = testOnline || false

  var project: {
    path: string
    readme?: string
  } = {
    path: input,
    readme: undefined,
  }

  if (input) {
    const stats = fs.lstatSync(input)

    // Is it a directory?
    if (stats.isDirectory()) {
      project.path = input
    } else if (stats.isFile()) {
      project.path = path.dirname(input)
      project.readme = path.basename(input)
    }
  }

  // where the course file opens, origin is this server as the browser sees it
  function courseURL(origin: string, file: string): string {
    return testOnline
      ? `https://LiaScript.github.io/course/?${origin}/${file}`
      : `${origin}/view?${origin}/${file}`
  }

  // one page and one layout: handlebars itself, express-handlebars pulled in a vulnerable glob
  const hbs = (file: string, data: any) => handlebars.compile(fs.readFileSync(file, 'utf8'))(data)
  app.set('view engine', 'hbs')
  app.engine('hbs', (file: string, options: any, callback: Function) => {
    try {
      const layout = path.join(dirname, 'views/layouts', (options.layout || 'main') + '.hbs')
      callback(null, hbs(layout, { ...options, body: hbs(file, options) }))
    } catch (e) {
      callback(e)
    }
  })
  app.set('views', path.resolve(path.join(dirname, 'views')))

  const server = http.createServer(app)

  // Initialize reload BEFORE routes to ensure its routes are registered first
  if (liveReload) {
    const watchPath = path.join(project.path, project.readme || '')
    console.log(`✨ watching for changes on: "${watchPath}"`)

    try {
      // its WebSocket on this server: a port of its own was open on every interface
      reloadInstance = await reload(app, {}, server)
      // with a server reload leaves its client to the caller, as its own CLI does
      app.get('/reload/reload.js', (req: express.Request, res: express.Response) => {
        res.type('text/javascript').send(reloadInstance.reloadClientCode())
      })

      // Watch the file for changes using chokidar (more reliable than fs.watch)
      watcher = chokidar.watch(watchPath, {
        ignoreInitial: true,
        awaitWriteFinish: {
          stabilityThreshold: 100,
          pollInterval: 50,
        },
      })

      watcher.on('change', (filePath: string) => {
        console.log('📝 file changed, reloading...')
        reloadInstance.reload()
      })

      watcher.on('error', (error: any) => {
        console.error('Watcher error:', error)
      })
    } catch (err) {
      console.error('Reload could not start:', err)
    }
  }

  app.get('/', function (req: express.Request, res: express.Response) {
    res.redirect('/home')
  })

  // the course of --input, a folder lists its files
  app.get('/start', function (req: express.Request, res: express.Response) {
    res.redirect(
      project.readme ? courseURL(originOf(req), project.readme) : '/home',
    )
  })

  app.get('/gotoLine', eventsHandler)

  app.get('/home*', function (req: express.Request, res: express.Response) {
    const currentPath = project.path + '/' + req.params[0]

    const stats = statsOf(currentPath)
    if (!stats) {
      res.sendStatus(404)
      return
    }

    // A tab shows listings and files below the bar, the frame of the view and
    // every other client get them as they are. A course has its own address.
    // Over http in the network browsers do not send this header, there the
    // script of the layout opens the view.
    res.vary('Sec-Fetch-Dest')
    const isCourse =
      stats.isFile() && req.params[0].toLocaleLowerCase().endsWith('.md')
    if (
      !testOnline &&
      !isCourse &&
      req.headers['sec-fetch-dest'] === 'document'
    ) {
      res.redirect('/view?' + req.originalUrl)
      return
    }

    // Is it a directory?
    if (stats.isDirectory()) {
      const files = fs.readdirSync(currentPath).filter((e: string) => {
        return e[0] !== '.'
      })

      let basePath = '/home'
      let pathNames = req.params[0].split('/').filter((e: string) => {
        return e !== ''
      })

      let paths: { name: string; href: string }[] = []
      for (let i = 0; i < pathNames.length; i++) {
        basePath += '/' + pathNames[i]
        paths.push({ name: pathNames[i], href: basePath })
      }

      res.render('main', {
        layout: 'index',
        bar: !testOnline,
        path: paths,
        file: files
          .map((file: string) => {
            return {
              name: file,
              href: `${originOf(req)}/home${req.params[0]}/${file}`,
              isDirectory: fs.lstatSync(currentPath + '/' + file).isDirectory(),
            }
          })
          .sort(
            (
              a: {
                name: string
                href: string
                isDirectory: boolean
              },
              b: {
                name: string
                href: string
                isDirectory: boolean
              },
            ) => {
              if (a.isDirectory && !b.isDirectory) {
                return -1
              } else if (!a.isDirectory && b.isDirectory) {
                return 1
              } else {
                if (a.name.toLocaleLowerCase() < b.name.toLocaleLowerCase()) {
                  return -1
                } else {
                  return 1
                }
              }
              return 0
            },
          ),
      })
    } else if (stats.isFile()) {
      if (isCourse) {
        if (testOnline) {
          res.redirect(
            `https://LiaScript.github.io/course/?http://${hostname}:${port}/${req.params[0]}`,
          )
        } else {
          res.redirect(
            courseURL(originOf(req), req.params[0].replace(/^\/+/, '')),
          )
        }
      } else {
        res.sendFile(req.params[0], { root: project.path })
      }
    } else {
      res.send('ups, something went wrong')
    }
  })

  // the files of the view, revalidated on every load: a cached one from an
  // older version may not fit to the others
  function sendView(res: express.Response, file: string) {
    res.sendFile(file, {
      root: path.resolve(path.join(dirname, 'views')),
      headers: { 'Cache-Control': 'no-cache' },
    })
  }

  // the course from the query string in an iframe below the bar,
  // /view-devices comes with the device preview open
  app.get(
    ['/view', '/view-devices'],
    function (req: express.Request, res: express.Response) {
      if (req.originalUrl.includes('?')) sendView(res, 'view.html')
      else res.redirect('/start')
    },
  )

  // the address of older versions. The query is the address of the course, it
  // has to stay as it is, so no req.query
  app.get('/device', function (req: express.Request, res: express.Response) {
    const query = req.originalUrl.indexOf('?')
    res.redirect(
      query < 0 ? '/start' : '/view-devices' + req.originalUrl.slice(query),
    )
  })

  app.get(
    ['/liascript/bar.js', '/liascript/device.js'],
    function (req: express.Request, res: express.Response) {
      sendView(res, path.basename(req.path))
    },
  )

  app.get(
    '/liascript/',
    function (req: express.Request, res: express.Response) {
      res.redirect('/liascript/index.html')
    },
  )

  app.get(
    '/liascript/index.html',
    function (req: express.Request, res: express.Response) {
      // ------------------------------------
      if (liveReload && responsiveVoice) {
        fs.readFile(
          liascriptPath + '/index.html',
          'utf8',
          function (err: any, data: string) {
            if (err || !data) {
              res.status(500).send('index.html not found or could not be read')
              return
            }
            res.send(
              data.replace(
                '</head>',
                `<script type='text/javascript' src='/reload/reload.js'></script>
             <script type='text/javascript' src='https://code.responsivevoice.org/responsivevoice.js?key=${responsiveVoice}'></script>
             ${gotoScript}
             </head>`,
              ),
            )
          },
        )
      }
      // ------------------------------------
      else if (liveReload) {
        fs.readFile(
          liascriptPath + '/index.html',
          'utf8',
          function (err: any, data: string) {
            if (err || !data) {
              res.status(500).send('index.html not found or could not be read')
              return
            }
            res.send(
              data.replace(
                '</head>',
                `<script type='text/javascript' src='/reload/reload.js'></script>
                ${gotoScript}
                </head>`,
              ),
            )
          },
        )
      }
      // ------------------------------------
      else if (responsiveVoice) {
        fs.readFile(
          liascriptPath + '/index.html',
          'utf8',
          function (err: any, data: string) {
            if (err || !data) {
              res.status(500).send('index.html not found or could not be read')
              return
            }
            res.send(
              data.replace(
                '</head>',
                `<script type='text/javascript' src='https://code.responsivevoice.org/responsivevoice.js?key=${responsiveVoice}'></script>
                ${gotoScript}
                </head>`,
              ),
            )
          },
        )
      }
      // ------------------------------------
      else {
        fs.readFile(
          liascriptPath + '/index.html',
          'utf8',
          function (err: any, data: string) {
            if (err || !data) {
              res.status(500).send('index.html not found or could not be read')
              return
            }
            res.send(data.replace('</head>', `${gotoScript}</head>`))
          },
        )
      }
    },
  )

  // load everything from the liascript folder
  app.get(
    '/liascript/*',
    function (req: express.Request, res: express.Response) {
      res.sendFile(req.params[0], { root: liascriptPath }, (err) => {
        if (err) {
          // Extract the file path by removing the '/liascript/' prefix
          const projectPath = req.params[0]
          console.log(
            `File not found in liascriptPath, trying project.path: ${projectPath}`,
            project.path,
          )
          res.sendFile(projectPath, { root: project.path })
        }
      })
    },
  )
  // ignore this one
  app.get('/sw.js', function (req: express.Request, res: express.Response) {})
  app.get(
    '/favicon.ico',
    function (req: express.Request, res: express.Response) {},
  )

  // react to click-events
  app.post('/lineGoto', function (req: express.Request, res: express.Response) {
    if (gotoCallback) {
      try {
        const linenumber = req.body.linenumber
        const filename = req.body.filename
        gotoCallback(linenumber, filename)
      } catch (e) {
        console.warn(
          "lineGoto event with wrong datatype, you have to provide {'linenumber': int, 'filename': string}",
        )
      }
    }
    return res.json({})
  })

  // everything else comes from the current project folder
  app.use(
    '/*',
    cors(),
    function (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) {
      // Skip reload and socket.io paths - let reload package handle them
      if (
        req.originalUrl.startsWith('/reload/') ||
        req.originalUrl.startsWith('/socket.io')
      ) {
        return next()
      }
      res.sendFile(req.originalUrl, { root: project.path })
    },
  )

  // built for each host: replacing it in the finished address missed the one
  // in the address of the course
  function startURL(host: string): string {
    const origin = `http://${host}:${port}`
    return project.readme ? courseURL(origin, project.readme) : origin
  }

  const localURL = startURL(hostname)

  server.listen(port)

  server.on('error', (e: any) => {
    throw e
  })

  if (openInBrowser) {
    open(localURL)
  }

  console.log('📡 starting server')
  console.log(`   - local:           ${localURL}`)
  console.log(`   - on your network: ${startURL(lanAddress())}`)

  serverPointer = server
}

export function stop() {
  if (serverPointer) {
    serverPointer.close()
  }
  if (watcher) {
    watcher.close()
    watcher = null
  }
  if (reloadInstance) {
    // open sockets would keep the server from closing
    reloadInstance.wss.clients.forEach((c: any) => c.terminate())
    reloadInstance = null
  }
}

// the first IPv4 address of this machine on a network, else loopback
function lanAddress() {
  const all = Object.values(os.networkInterfaces()).flat()
  const found = all.find((a) => a && a.family === 'IPv4' && !a.internal)
  return found ? found.address : '127.0.0.1'
}

export function gotoLine(linenumber: number, filename: string) {
  clients.forEach((client) =>
    client.response.write(
      `data: ${JSON.stringify({
        linenumber: linenumber,
        filename: filename,
      })}\n\n`,
    ),
  )
}

function eventsHandler(
  request: express.Request,
  response: express.Response,
  next: any,
) {
  const headers = {
    'Content-Type': 'text/event-stream',
    Connection: 'keep-alive',
    'Cache-Control': 'no-cache',
  }
  response.writeHead(200, headers)

  const data = `data: \n\n`

  response.write(data)

  const clientId = Date.now()

  const newClient = {
    id: clientId,
    response,
  }

  clients.push(newClient)

  request.on('close', () => {
    //console.log(`${clientId} Connection closed`)
    clients = clients.filter((client) => client.id !== clientId)
  })
}
