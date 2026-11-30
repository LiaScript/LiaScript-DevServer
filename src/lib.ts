import * as express from 'express'

import * as fs from 'fs'
import * as path from 'path'
const packageJson = require('../package.json')

const cors = require('cors')
const handlebars = require('express-handlebars')
const ip = require('ip')
const open = require('open')
const bodyParser = require('body-parser')
const reload = require('reload')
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

// small button on a top-level course page that opens it in the device preview
// (views/device.html); not shown inside that preview's iframe or without a course
const deviceButtonScript = `<script>
if (window === window.top && document.location.search) {
  window.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('button')
    b.title = 'Preview on different devices'
    b.setAttribute('aria-label', b.title)
    b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="14" height="10" rx="1"/><rect x="15" y="9" width="7" height="12" rx="1"/><path d="M5 18h7"/></svg>'
    b.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:100000;padding:4px;line-height:0;border:1px solid #888;border-radius:4px;background:#fff;color:#333;opacity:.35;cursor:pointer'
    b.onmouseenter = b.onfocus = function () { b.style.opacity = 1 }
    b.onmouseleave = b.onblur = function () { b.style.opacity = .35 }
    b.onclick = function () {
      window.location.href = '/device' + document.location.search + document.location.hash
    }
    // outside <body>, which LiaScript's Elm runtime owns and would clear
    document.documentElement.appendChild(b)
  })
}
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
      : `${origin}/liascript/index.html?${origin}/${file}`
  }

  app.set('view engine', 'hbs')
  app.engine(
    'hbs',
    handlebars({
      layoutsDir: path.resolve(path.join(dirname, 'views/layouts')),
      defaultLayout: 'main',
      extname: 'hbs',
    }),
  )
  app.set('views', path.resolve(path.join(dirname, 'views')))

  // Initialize reload BEFORE routes to ensure its routes are registered first
  if (liveReload) {
    const watchPath = path.join(project.path, project.readme || '')
    console.log(`✨ watching for changes on: "${watchPath}"`)

    try {
      reloadInstance = await reload(app, { port: reloadPort(port) })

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

    const stats = fs.lstatSync(currentPath)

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
        start: !!project.readme && !testOnline,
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
      if (req.params[0].toLocaleLowerCase().endsWith('.md')) {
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
    '/liascript/device.js',
    function (req: express.Request, res: express.Response) {
      sendView(res, 'device.js')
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
             ${gotoScript}${deviceButtonScript}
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
                ${gotoScript}${deviceButtonScript}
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
                ${gotoScript}${deviceButtonScript}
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
            res.send(data.replace('</head>', `${gotoScript}${deviceButtonScript}</head>`))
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

  const server = app.listen(port)

  server.on('error', (e: any) => {
    throw e
  })

  if (openInBrowser) {
    open(localURL)
  }

  console.log('📡 starting server')
  console.log(`   - local:           ${localURL}`)
  console.log(`   - on your network: ${startURL(ip.address())}`)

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
    reloadInstance.closeServer().catch(() => {})
    reloadInstance = null
  }
}

// keeps the live-reload websocket port derived from (and as unique as) the
// main devserver port, instead of reload's hardcoded 9856 default, so
// multiple simultaneously running instances never collide
function reloadPort(port: number): number {
  return port < 55535 ? port + 10000 : port - 10000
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
