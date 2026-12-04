// Chat shell of the LiaScript DevServer (--mcp). The course runs in the iframe
// and reports to the server on its own; this page only does the chat, which
// therefore survives every reload of the course.

// '' here, the folder of the share page through --share (e.g. /share): every
// path of the server starts with it, the service worker strips it again
var BASE = location.pathname.slice(0, location.pathname.lastIndexOf('/liascript/'))

var course = document.getElementById('course')
var log = document.getElementById('log')
var say = document.getElementById('say')

// ?/home/… is the file listing of the project, ?web=<url> a web page, else
// ?<url> the course
// a file may have a query with web= of its own
var web = Bar.isHome(location.search) ? '' : new URLSearchParams(location.search).get('web') || ''
if (web) {
  whenExtension(function () {
    course.src = webPage(web)
  })
} else {
  course.src =
    (/^\?\/home/.test(location.search) ? BASE + location.search.slice(1) : 'index.html' + location.search) + location.hash
}

// the extension sets up its tab within moments, else the proxy
function whenExtension(go) {
  if (document.documentElement.dataset.liaExtension != 'pending') return go()
  var done = false
  function once() {
    if (!done) go()
    done = true
  }
  setTimeout(once, 1000)
  document.addEventListener('lia-extension', once)
}

// The browser extension (extension/) lets the real page into the frame, with
// the user's logins. Else the proxy of the server (--proxy), which off refuses.
// A course on the LiaScript website opens in the player of this server: the
// one of the site takes the address of the proxy for its course, and only
// ours reports slides and quizzes (agent.js).
// shortcut: a link to such a course in a web page behind the proxy still goes to the proxy (web.js), redirect it in the proxy of lib.ts if that matters
function webPage(url) {
  var html = document.documentElement.dataset
  var site = /^https?:\/\/liascript\.github\.io\/(?:course|nightly)\/(?:index\.html)?(\?.+)/i.exec(url)
  if (site) return BASE + '/liascript/index.html' + site[1]
  return html.liaExtension == 'ready' && html.proxy != 'off' ? url : BASE + '/web?url=' + encodeURIComponent(url)
}

// the player, not the listing or a web page
function isPlayer() {
  try {
    return course.contentWindow.location.pathname == BASE + '/liascript/index.html'
  } catch (e) {
    return false
  }
}

function post(msg) {
  return fetch(BASE + '/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(msg),
  }).then(function (res) {
    if (!res.ok) throw new Error(res.status)
    return res
  })
}

// ---------------------------------------------------------------- language

// The chat speaks the language of the course, which the player puts on its
// document; a text without a translation stays English. The English text is
// the key, so the progress lines of the server translate as well.
var TEXTS = {
  de: {
    'LiaScript course': 'LiaScript-Kurs',
    Resize: 'Größe ändern',
    Agent: 'Assistent',
    'Message to the AI': 'Nachricht an die KI',
    'Ask the AI about this course …': 'Frage zum Kurs …',
    Send: 'Senden',
    'Send answer': 'Antwort senden',
    '+ New chat': '+ Neuer Chat',
    'New chat': 'Neuer Chat',
    'Send again': 'Erneut senden',
    'Attach a file': 'Datei anhängen',
    'Drag to resize the input': 'Ziehen, um die Eingabe zu vergrößern',
    'Resize the input': 'Eingabe vergrößern oder verkleinern',
    'Could not upload the file': 'Die Datei konnte nicht hochgeladen werden',
    'Enlarged picture': 'Vergrößertes Bild',
    'not delivered': 'nicht zugestellt',
    'No longer open': 'Nicht mehr offen',
    'Open question ↑': 'Offene Frage ↑',
    'Open question ↓': 'Offene Frage ↓',
    'New ↓': 'Neu ↓',
    BC: 'v. Chr.',
    'Read aloud': 'Vorlesen',
    'Read this message aloud': 'Diese Nachricht vorlesen',
    Stop: 'Stopp',
    'Stop reading': 'Vorlesen beenden',
    'Cannot read aloud': 'Kann nicht vorlesen',
    'Dock at the side': 'Am Rand andocken',
    'Read everything aloud': 'Alles vorlesen',
    'One moment, I am thinking.': 'Moment, ich denke nach.',
    'Float over the course': 'Über dem Kurs schweben lassen',
    'Open a web page': 'Webseite öffnen',
    'Web address': 'Webadresse',
    'Back to the start of the course': 'Zurück zum Anfang des Kurses',
    Files: 'Dateien',
    'Project folder': 'Projektordner',
    Devices: 'Geräte',
    'Preview on different devices': 'Vorschau auf verschiedenen Geräten',
    'Web page': 'Webseite',
    Phone: 'Handy',
    'Preview device': 'Gerät für die Vorschau',
    'Rotate device': 'Gerät drehen',
    Rotate: 'Drehen',
    'Scale the device to fit the window': 'Das Gerät an das Fenster anpassen',
    Fit: 'Anpassen',
    'Show at actual size (scroll)': 'In Originalgröße zeigen (scrollen)',
    'Display scaling inside the device': 'Skalierung der Anzeige im Gerät',
    Phones: 'Handys',
    'Desktop & beamer': 'Desktop & Beamer',
    'Responsive (fill window)': 'Responsiv (ganzes Fenster)',
    Scaling: 'Skalierung',
    'Open on a phone': 'Auf dem Handy öffnen',
    'Scan it with the phone: course and chat open there, you continue where you are.':
      'Mit dem Handy scannen: Kurs und Chat öffnen sich dort, es geht an derselben Stelle weiter.',
    'Copy link': 'Link kopieren',
    'Copied': 'Kopiert',
    'Stop sharing': 'Teilen beenden',
    'Anyone with the link sees the course and the chat and can write to the assistant.':
      'Wer den Link hat, sieht Kurs und Chat und kann dem Assistenten schreiben.',
    'Sharing did not start.': 'Das Teilen ist nicht gestartet.',
    'This browser cannot read aloud, it has no speech voices. Chrome and Edge bring their own, Firefox on Linux needs speech-dispatcher with a voice. The assistant can help to set it up.':
      'Dieser Browser kann nicht vorlesen, ihm fehlen die Stimmen. Chrome und Edge bringen eigene mit, Firefox unter Linux braucht speech-dispatcher mit einer Stimme. Der Assistent hilft beim Einrichten.',
    'Waiting for the assistant…': 'Wartet auf den Assistenten …',
    'Thinking…': 'Denkt nach …',
    'Looking at your answer…': 'Schaut sich die Antwort an …',
    'One moment, I am looking at your answer.': 'Moment, ich schaue mir die Antwort an.',
    'The assistant has not reacted yet.': 'Der Assistent hat noch nicht reagiert.',
    'The connection to the server is lost, connecting again…': 'Die Verbindung zum Server ist unterbrochen, verbinde neu …',
    'The assistant has not reacted yet, maybe it is not connected. The message is saved, it answers once it starts.':
      'Der Assistent hat noch nicht reagiert, vielleicht ist er nicht verbunden. Die Nachricht ist gespeichert, er antwortet, sobald er startet.',
    'The assistant is still working, this can take a while.': 'Der Assistent arbeitet noch, das kann eine Weile dauern.',
  },
}
var lang = ''

// in the language of the chat, or in another one if there is a table for it
function t(text, other) {
  var table = TEXTS[(other || lang).slice(0, 2).toLowerCase()]
  return (table && table[text]) || text
}

// sets the text, or with attr an attribute, and keeps the English one for a
// change of the language
function tr(el, text, attr) {
  el.setAttribute(attr ? 'data-t-' + attr : 'data-t', text)
  if (attr) el.setAttribute(attr, t(text))
  else el.textContent = t(text)
  return el
}

// in the language of the chat
function when(time, options) {
  try {
    return new Date(time).toLocaleString(lang || [], options)
  } catch (e) {
    // not a language tag the browser knows
    return new Date(time).toLocaleString([], options)
  }
}

function clock(time) {
  return when(time, { hour: '2-digit', minute: '2-digit' })
}

function localize() {
  var now = language()
  if (now == lang) return
  lang = now
  try {
    localStorage.setItem(LANG, lang)
  } catch (e) {}
  document.documentElement.lang = lang
  // the shell, its parts in the messages, and the parts of a replay that
  // wait for their message: built before the course told its language
  ;[document, frame()]
    .concat(
      parts.filter(function (msg) {
        return !msg.isConnected
      }),
    )
    .forEach(translate)
  showSessions(sessionList)
  preview.retranslate()
  shownPath = null
  showPath()
  chatLang()
}

function translate(root) {
  if (!root) return
  root.querySelectorAll('[data-t]').forEach(function (el) {
    el.textContent = t(el.getAttribute('data-t'))
  })
  ;['title', 'placeholder', 'aria-label'].forEach(function (attr) {
    root.querySelectorAll('[data-t-' + attr + ']').forEach(function (el) {
      el.setAttribute(attr, t(el.getAttribute('data-t-' + attr)))
    })
  })
  root.querySelectorAll('.msg time, #class time').forEach(function (el) {
    el.textContent = el.classList.contains('gap') ? gapText(el) : clock(el.dateTime)
  })
}

// LiaScript describes a formula (aria-label, and what is read aloud) in the
// language of its document, and the chat app sets that once from its header:
// en. The messages are in the language of the course, so is their document.
function chatLang() {
  var doc = frame()
  if (!doc || !lang || doc.documentElement.lang == lang) return
  doc.documentElement.lang = lang
  doc.querySelectorAll('lia-formula').forEach(function (formula) {
    if (formula.render) formula.render()
  })
}

// The chat takes the color of the course: LiaScript's --color-highlight,
// "r,g,b", which the player sets with the theme class of its document. A
// listing or a web page keeps the last one.
function accent() {
  try {
    var color = getComputedStyle(course.contentDocument.documentElement).getPropertyValue('--color-highlight').trim()
    if (/^\d+,\s*\d+,\s*\d+$/.test(color)) document.documentElement.style.setProperty('--hl', color)
  } catch (e) {}
}
course.addEventListener('load', function () {
  accent()
  try {
    new MutationObserver(accent).observe(course.contentDocument.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    })
  } catch (e) {}
})

// the player sets its language and title once the course is parsed, again
// after a reload
course.addEventListener('load', function () {
  localize()
  try {
    var doc = course.contentDocument
    new MutationObserver(localize).observe(doc.documentElement, { attributes: true, attributeFilter: ['lang'] })
    new MutationObserver(localize).observe(doc.head, { childList: true, subtree: true, characterData: true })
  } catch (e) {}
})

// The course of --input: after a goto to another file there was no way back
// to it but asking the agent.
var homeCourse = ''
var homeButton = document.getElementById('home')

function showHome() {
  var away = !!homeCourse
  try {
    away = away && !(isPlayer() && new URL(course.contentWindow.location.search.slice(1)).pathname == BASE + '/' + encodeURI(homeCourse))
  } catch (e) {}
  // off, it would lose the keys: they go on in the course it opened
  var keys = !away && document.activeElement == homeButton
  homeButton.disabled = !away
  if (keys) course.focus()
}
course.addEventListener('load', showHome)
homeButton.addEventListener('click', function () {
  course.src = 'index.html?' + location.origin + BASE + '/' + encodeURI(homeCourse)
  showCourse()
})

// What the user opens shows in the course, on a phone instead of the chat
// (phone.js). Not shell(): during the replay of a stream it is no click.
function showCourse() {
  document.dispatchEvent(new CustomEvent('lia:shell', { detail: { kind: 'goto' } }))
}

// The path to what is in the frame (bar.js), of a web page its host. A page
// that tells nothing leaves it as it is. Its links load in the frame.
var pathBar = document.getElementById('path')
var shownPath = null

function showPath() {
  var search = ''
  try {
    search = Bar.searchOf(course.contentWindow.location, BASE)
  } catch (e) {}
  search = web ? '?' + web : search || location.search
  if (search == shownPath) return
  shownPath = search
  Bar.render(pathBar, search, BASE, t)
}
showPath()
pathBar.addEventListener('click', function (e) {
  // with a modifier it opens a tab of its own
  if (e.target.closest('a') && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) showCourse()
})

// Listings and files do not report like the player: no course is open, and F5
// comes back to them. Links of a course to files open in the frame (bar.js).
var clicks = Bar.clicks(course, BASE)

function showFile(search, hash, title, reports) {
  if (!Bar.isHome(search)) return
  history.replaceState(null, '', location.pathname + search + hash)
  // an image, a text or a PDF has no title
  document.title = title || Bar.parse(search, BASE).file
  // the viewer of --pdf (pdf.js) does it itself, with page and selection
  if (reports) return
  var where = search.slice(1).split('?')[0]
  try {
    where = decodeURIComponent(where)
  } catch (e) {}
  post({ type: 'state', context: { file: '', title: where } }).catch(function () {})
}

// false if the frame cannot be read
function readFile() {
  try {
    var at = course.contentWindow.location
    var title = course.contentDocument.title
    var reports = course.contentDocument.documentElement.dataset.viewer == 'pdf'
    // this origin again, no web page
    web = ''
    showFile(Bar.searchOf(at, BASE), at.hash, title, reports)
    return true
  } catch (e) {
    return false
  }
}

// the keys of the shell and of the frame: the browser would print this page
// with only the part of the course that the frame shows
function printCourse(e) {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() != 'p') return
  try {
    // fails for another origin, then the browser prints as usual
    var print = course.contentWindow.print
    e.preventDefault()
    print.call(course.contentWindow)
  } catch (err) {}
}
addEventListener('keydown', printCourse, true)

course.addEventListener('load', function () {
  var file = clicks.take()
  if (readFile()) {
    var win = course.contentWindow
    clicks.watch(win)
    win.addEventListener('hashchange', readFile)
    win.addEventListener('keydown', printCourse, true)
  } else if (file) {
    web = ''
    showFile(file.search, file.hash, '')
  }
  showPath()
})

// A web page reports through views/web.js from the origin of the proxy, or
// through the extension from its own. Its strings are page content, the
// server caps them.
addEventListener('message', function (e) {
  var m = e.data
  if (e.source != course.contentWindow || !m) return
  // what the code of run_in_page returned
  if (typeof m.page == 'string') {
    return post({ type: 'page', params: { id: m.page, result: m.result, error: m.error } }).catch(function () {})
  }
  if (typeof m.web != 'string') return
  web = m.web
  history.replaceState(null, '', location.pathname + '?web=' + encodeURIComponent(web))
  document.title = String(m.title)
  showPath()
  post({ type: 'state', context: { file: '', web: web, title: m.title, selection: m.selection } }).catch(function () {})
})

// What folds out below the bar, each with its button: one at a time, null
// closes them
var address = document.getElementById('address')
var browse = document.getElementById('browse')
var sharePanel = document.getElementById('share')
var phone = document.getElementById('phone')
var popovers = [
  { panel: address, button: browse },
  { panel: sharePanel, button: phone },
]

function openPopover(el) {
  popovers.forEach(function (p) {
    p.panel.hidden = p.panel != el
    p.button.setAttribute('aria-expanded', String(p.panel == el))
  })
}

function closePopover(el) {
  if (!el.hidden) openPopover(null)
}

document.addEventListener('keydown', function (e) {
  if (e.key != 'Escape') return
  var open = popovers.filter(function (p) {
    return !p.panel.hidden
  })[0]
  if (!open) return
  // back to its button, unless the keys are somewhere else, e.g. in the chat
  var now = document.activeElement
  var here = now == document.body || popovers.some(function (p) {
    return p.panel.contains(now) || p.button == now
  })
  openPopover(null)
  if (here) open.button.focus()
})

// the address field: any web page, read together with the chat
browse.addEventListener('click', function () {
  if (!address.hidden) return closePopover(address)
  openPopover(address)
  address.url.value = web
  address.url.focus()
  address.url.select()
})
address.addEventListener('submit', function (e) {
  e.preventDefault()
  var url = address.url.value.trim()
  if (!url) return
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url
  course.src = webPage(url)
  closePopover(address)
  showCourse()
})

// LiaScript's light or dark mode, not the system's: the player keeps it in
// the settings of localStorage, which this page and the messages share
function theme() {
  var dark = false
  try {
    dark = JSON.parse(localStorage.getItem('settings')).light === false
  } catch (e) {}
  ;[document, frame()].forEach(function (doc) {
    if (!doc) return
    doc.documentElement.classList.toggle('lia-variant-dark', dark)
    doc.documentElement.classList.toggle('lia-variant-light', !dark)
  })
}
window.addEventListener('storage', function (e) {
  if (e.key == 'settings') theme()
})

// ---------------------------------------------------------------- messages

// Every message is LiaScript: quizzes, surveys, code, templates. The package
// @liascript/chat renders them in an iframe of this origin, one add() is one
// .lia-chat__msg there, in order. Into each the shell hangs its part (.msg):
// a form, the read-aloud button, robot and time. Relative links and images
// are those of the course. The app appends them to base: its folder, not the
// file (uploads/a.png became README.mduploads/a.png).
var lia = document.createElement('lia-chat')
try {
  lia.setAttribute('base', new URL('.', decodeURIComponent(location.search.slice(1))).href)
} catch (e) {
  // a listing, file or web page: the project folder, else the app takes the
  // address of the shell (chat.html?/homeuploads/a.png)
  lia.setAttribute('base', location.origin + BASE + '/')
}
// the forms of the shell in the messages submit, their handler stops it
lia.iframe.sandbox.add('allow-forms')
log.append(lia)
lia.iframe.addEventListener('load', function () {
  theme()
  chatLang()
  try {
    new MutationObserver(chatLang).observe(frame().documentElement, { attributes: true, attributeFilter: ['lang'] })
  } catch (e) {}
})

var parts = [] // the part of every message since the last clear(), in order
var forms = [] // the forms among them
var synced = true // false from clear() until the iframe shows its result
var rounds = 0

function frame() {
  try {
    return lia.iframe.contentDocument
  } catch (e) {}
}

// The n-th message is the n-th .lia-chat__msg, once the iframe shows it
function place() {
  var doc = frame()
  if (!synced || !doc) return
  var bubbles = doc.querySelectorAll('.lia-chat__msg')
  var moved = false
  parts.forEach(function (msg, i) {
    var bubble = bubbles[i]
    if (!bubble || msg.parentNode == bubble) return
    bubble.append(msg)
    if (msg.lang) bubble.lang = msg.lang
    moved = true
    msg.resolve()
    // what the user did themselves: the newest is what they look for
    if (msg.classList.contains('me')) anchor = null
    else if (msg.live && !anchor) anchor = bubble
  })
  if (moved) (stick = true), bottom()
}

// The newest message stays in view while the reader is at the bottom, also
// when a message grows later (images, quizzes, a replay) and when a phone
// shows the chat again: hidden, its frame had no height to scroll in.
// anchor: the first message of the AI since the user last wrote, clicked or
// scrolled. It stays in view: an answer and a form right after it
// pushed the answer out of sight, and the user asked whether anything came.
var stick = true
var anchor = null
function bottom() {
  var el = frame() && frame().scrollingElement
  if (el && stick) {
    var end = el.scrollHeight - el.clientHeight
    if (anchor && !anchor.isConnected) anchor = null
    var top = anchor ? anchor.getBoundingClientRect().top + el.scrollTop - 12 : end
    el.scrollTop = Math.min(end, top)
  }
  jumpState()
}
new ResizeObserver(bottom).observe(lia.iframe)
lia.iframe.addEventListener('load', function () {
  var doc = frame()
  if (!doc) return
  // the user scrolls, clicks or types: from now on they decide what is seen
  ;['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach(function (type) {
    doc.addEventListener(type, function () {
      anchor = null
    }, { passive: true })
  })
  doc.addEventListener('scroll', function () {
    var el = doc.scrollingElement
    if (!el.clientHeight) return
    // the chat app scrolls to its newest message by itself: the anchor wins
    var top = anchor ? anchor.getBoundingClientRect().top : 0
    if (top < 0) return (el.scrollTop += top - 12)
    stick = el.scrollHeight - el.scrollTop - el.clientHeight < 48
    jumpState()
  })
  new ResizeObserver(bottom).observe(doc.body)
})

// Below the messages: the way to the open form when it is out of sight, else
// to new messages below the anchor.
var jump = document.getElementById('jump')
function jumpState() {
  if (!jump) return
  var el = frame() && frame().scrollingElement
  var height = el && el.clientHeight
  var text = ''
  var last = forms[forms.length - 1]
  if (height && waitingForm() && last.isConnected) {
    var box = last.getBoundingClientRect()
    if (box.bottom < 40) text = 'Open question ↑'
    else if (box.top > height - 40) text = 'Open question ↓'
  }
  if (!text && height && anchor && el.scrollHeight - el.scrollTop - height > 48) text = 'New ↓'
  if (text) tr(jump, text)
  jump.hidden = !text
}
jump.addEventListener('click', function () {
  var el = frame() && frame().scrollingElement
  if (!el) return
  var last = forms[forms.length - 1]
  // the user moves on: the anchor would pull the view back
  anchor = null
  if (/^Open/.test(jump.dataset.t) && waitingForm()) {
    last.scrollIntoView({ block: 'center', behavior: 'smooth' })
  } else {
    stick = true
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }
})

// Elm keeps the nodes of the old messages for the new ones and shows clear()
// and the add()s after it in one go: the old parts go at once, the new ones
// only after a round trip through the iframe and its next frame.
function clear() {
  parts.forEach(function (msg) {
    msg.remove()
  })
  parts = []
  forms = []
  seen = {}
  anchor = null
  lastTime = 0
  Activity.reset()
  synced = false
  var round = ++rounds
  lia.clear()
  lia.export().then(function () {
    lia.iframe.contentWindow.requestAnimationFrame(function () {
      if (round != rounds) return
      synced = true
      place()
    })
  })
}

lia.iframe.addEventListener('load', function () {
  var doc = frame()
  var css = doc.createElement('link')
  css.rel = 'stylesheet'
  css.href = new URL('chat.css', location.href).href
  doc.head.append(css)
  // the rules of chat.css for this document only, the glass shows through
  doc.documentElement.classList.add('lia-chat-frame')
  doc.body.classList.toggle('can-speak', log.classList.contains('can-speak'))
  // the link a click on agent: was about, for its text
  doc.addEventListener(
    'click',
    function (e) {
      lastLink = e.target.closest && e.target.closest('a')
      // [Station 1](#station-1) or (#3) shows that slide of the course: the
      // chat has no slides of its own
      var href = lastLink && lastLink.getAttribute('href')
      if (!href || href[0] != '#' || href.length < 2 || !isPlayer()) return
      e.preventDefault()
      e.stopPropagation()
      course.contentWindow.location.hash = href
    },
    true,
  )
  dropOn(doc)
  // a click on a picture enlarges it as in a course: LIA.img.click is only a
  // stub in @liascript/chat, so the shell shows it over the whole page
  var LIA = doc.defaultView.LIA
  if (LIA && LIA.img)
    LIA.img.click = function (url) {
      // the CSP of the shell loads pictures of this server only
      if (new URL(url, location.href).origin != location.origin) return open(url, '_blank', 'noopener')
      zoom.firstElementChild.src = url
      zoom.showModal()
    }
  new MutationObserver(place).observe(doc.body, { childList: true, subtree: true })
  place()
})

// agent: {name, emoji, label} of the agent that wrote it, if the AI declared
// one, t: the time it was saved, for a message of the history. A message of
// the AI shows the robot of its agent, the robot on the stage reads it.
// Returns the part of the shell, msg.placed resolves when it is in the chat.
function add(who, text, extra, agent, t) {
  var time = document.createElement('time')
  time.dateTime = (t ? new Date(t) : new Date()).toISOString()
  time.textContent = clock(time.dateTime)
  var gap = gapBefore(Date.parse(time.dateTime))
  lia.add({
    user: who == 'ai' ? (agent ? agent.label || agent.name : 'AI') : '',
    self: who != 'ai',
    time: Date.parse(time.dateTime),
    // what the user attached lies in uploads/ of the project, not of the course's folder
    message: who == 'me' ? breaks(text).replace(/\]\(uploads\//g, '](' + location.origin + BASE + '/uploads/') : text,
  })

  var msg = document.createElement('div')
  msg.className = 'msg ' + who
  // a message as it comes, not one of the history
  msg.live = who == 'ai' && !t
  if (gap) msg.append(gap)
  if (extra) msg.append(extra)

  var stamp = document.createElement('span')
  stamp.className = 'stamp'
  // the name is visible: a tooltip is out of reach on a tablet
  if (agent) {
    var name = document.createElement('span')
    name.className = 'name'
    name.textContent = agent.label || agent.name
    stamp.append(name)
  }
  stamp.append(time)
  if (who == 'ai') stamp.prepend(Avatar.bot(agent, 16))
  msg.agent = agent
  var foot = document.createElement('div')
  foot.className = 'foot'
  foot.append(speaker(), stamp)
  msg.append(foot)

  msg.placed = new Promise(function (resolve) {
    msg.resolve = resolve
  })
  parts.push(msg)
  place()
  return msg
}

// An hour without a message or a new day: a label with the time, the day
// too if it changed. A user who came back the next day read the last message
// of yesterday as the current one.
var lastTime = 0
var GAP_MS = 60 * 60 * 1000
function gapBefore(time) {
  var before = lastTime
  lastTime = time
  if (!before || time - before < GAP_MS && new Date(time).toDateString() == new Date(before).toDateString()) return null
  var label = document.createElement('time')
  label.className = 'gap'
  label.dateTime = new Date(time).toISOString()
  if (new Date(time).toDateString() != new Date(before).toDateString()) label.dataset.day = ''
  label.textContent = gapText(label)
  return label
}
function gapText(label) {
  if (!label.hasAttribute('data-day')) return clock(label.dateTime)
  return when(label.dateTime, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

// A line break the user typed stays one: LiaScript joins lines like Markdown,
// a \ at the end of a line is its <br>. Not before a list, quote, heading or
// table, and not in a message with code.
function breaks(text) {
  if (text.indexOf('```') >= 0) return text
  var lines = text.split('\n')
  return lines
    .map(function (line, i) {
      var next = lines[i + 1]
      var plain = !/^[ \t]*(#|\|)/.test(line) && !/\\$/.test(line) && line.trim()
      var goesOn = next && next.trim() && !/^[ \t]*([-*+>][ \t]|\d+[.)][ \t]|#|\|)/.test(next)
      return plain && goesOn ? line + '\\' : line
    })
    .join('\n')
}

// what LiaScript rendered of the message, next to the part of the shell
function content(msg) {
  return msg.parentNode && msg.parentNode.firstElementChild
}

// ------------------------------------------------------------------ agents

// who the user talks to, on the button of the bar, the head of the chat and in
// the robots of a workflow
var who = document.getElementById('who')
var chatButton = document.getElementById('chat-button')
var team = document.getElementById('agents')
var current = ''
var currentAgent // {name, emoji, label} of the current agent, if there is one

function showAgents(agents) {
  var now = agents.current
  // the old agent stops talking, what it still had to say too
  if ((now ? now.name : '') != current) {
    queue = []
    stop()
  }
  current = now ? now.name : ''
  currentAgent = now
  // the learner view: only the agent who teaches, larger on the stage
  document.body.classList.toggle('learner', agents.view == 'learner')
  var name = now ? now.label || now.name : 'LiaAgent'
  ;[who, chatButton].forEach(function (el) {
    // the green dot: the agent the user talks to, here and in the robots
    var face = document.createElement('span')
    face.className = now ? 'face live' : 'face'
    face.append(Avatar.bot(now, 22))
    var label = document.createElement('span')
    label.className = 'label'
    label.textContent = name
    el.textContent = ''
    el.append(face, label)
  })
  chatButton.setAttribute('aria-label', name)

  team.textContent = ''
  ;(agents.list || []).forEach(function (agent) {
    var button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('role', 'radio')
    button.setAttribute('aria-checked', String(agent.name == current))
    button.title = agent.label || agent.name
    button.setAttribute('aria-label', button.title)
    button.append(Avatar.bot(agent, 24))
    button.addEventListener('click', function () {
      if (agent.name != current) choose(agent.name)
    })
    team.append(button)
  })
  team.classList.remove('failed')
  team.hidden = team.children.length < 2 || agents.view == 'learner'
  if (!reading) showStage(currentAgent)
}

// the same as a click on agent:<name>/switch, the server switches and the
// broadcast that follows updates button and robots
function choose(name) {
  post({ type: 'command', agent: name, cmd: 'switch', params: {} }).catch(function () {
    team.classList.add('failed')
  })
}

// ------------------------------------------------------------------- stage

// The robot of the agent below the log, next to the progress line. It shows
// the agent that talks to the user, and while a message is read aloud the
// agent that wrote it. Its bottom row shows a running light while the agent
// works, a pulse while a form waits for the user.
var stageBox = document.getElementById('bot')
var stageBot

function showStage(agent) {
  stageBot = Avatar.bot(agent, document.body.classList.contains('learner') ? 96 : 56)
  stageBox.textContent = ''
  stageBox.append(stageBot)
  stageState()
}

function stageState() {
  if (!stageBot) return
  var state = !document.getElementById('status').hidden ? 'thinking' : waitingForm() ? 'waiting' : ''
  if (state) stageBot.setAttribute('data-state', state)
  else stageBot.removeAttribute('data-state')
  jumpState()
}

// the newest form, if it can still be answered
function waitingForm() {
  var last = forms[forms.length - 1]
  return !!last && !last.classList.contains('answered') && !last.classList.contains('closed')
}

// ---------------------------------------------------------------- sessions

// The server saves every chat in .chats/ of the project and sends the one to
// show on every (re)connect, so F5 and a restart of the server keep it. The
// menu starts a new chat or reopens an old one, for every open shell.
var sessions = document.getElementById('sessions')
var chatId = '' // the session in the log
var saved = [] // the ids of all sessions with a file
var sessionList = [] // for a change of the language

function showSessions(list) {
  sessionList = list
  saved = list.map(function (session) {
    return session.id
  })
  sessions.textContent = ''
  var fresh = document.createElement('option')
  fresh.value = ''
  tr(fresh, '+ New chat')
  sessions.append(fresh)
  list.forEach(function (session) {
    var option = document.createElement('option')
    option.value = session.id
    var date = when(session.updated, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    option.textContent = session.title + ' \u00B7 ' + date
    sessions.append(option)
  })
  selectSession()
}

// a chat without messages has no file yet and counts as the new one
function selectSession() {
  sessions.value = chatId
  if (sessions.selectedIndex < 0) sessions.value = ''
  sessions.classList.remove('failed')
}

sessions.addEventListener('change', function () {
  var id = sessions.value
  post({ type: 'session', params: id ? { id: id } : {} }).catch(function () {
    selectSession()
    sessions.classList.add('failed')
  })
})
// the same as + New chat in the menu
document.getElementById('new').addEventListener('click', function () {
  sessions.value = ''
  sessions.dispatchEvent(new Event('change'))
})

// the numbers of the entries this shell shows, so that a reconnect to the
// same chat appends what it missed instead of drawing a long chat anew
var shown = {}

function showSession(session) {
  var have = Object.keys(shown).map(Number)
  var missing = []
  session.entries.forEach(function (entry, n) {
    if (!shown[n]) missing.push(n)
  })
  // only what is newer than everything shown: something older (a message
  // of another shell, which is not broadcast) needs the whole chat in order
  if (session.id == chatId && have.length && Math.min.apply(null, missing) > Math.max.apply(null, have)) {
    // shortcut: quiz states of the appended messages from another device are not loaded, F5 loads them
    missing.forEach(function (n) {
      showEntry(session.entries[n], n)
    })
    forms.forEach(function (el) {
      if (el.dataset.ask != session.open) closed(el)
    })
    return stageState()
  }
  shown = {}
  chatId = session.id
  selectSession()
  queue = []
  stop()
  clear()

  // what the learner did with the quizzes, surveys and tasks: the n-th entry
  // is the n-th message, as long as nothing else is shown in between
  var db = { quiz: [], survey: [], task: [], code: [] }
  Object.keys(session.db || {}).forEach(function (table) {
    if (!db[table]) return
    Object.keys(session.db[table]).forEach(function (n) {
      db[table][n] = session.db[table][n]
      report(table, +n, session.db[table][n], true)
    })
  })
  lia.load({ version: 1, messages: [], db: db })

  session.entries.forEach(showEntry)
  shell({
    kind: 'history',
    id: session.id,
    ai: session.entries
      .map(function (entry, n) {
        return entry.type == 'ai' ? n : -1
      })
      .filter(function (n) {
        return n >= 0
      }),
  })
  forms.forEach(function (el) {
    if (el.dataset.ask != session.open) closed(el)
  })

  // What the server never got, until it is sent again. A new chat has no
  // file before its first message, after a restart its messages go here.
  var list = outbox()
  list.forEach(function (unsent) {
    if (unsent.session != chatId && saved.indexOf(unsent.session) >= 0) return
    unsent.session = chatId
    failed(add('me', unsent.text, null, null, unsent.t), unsent)
  })
  outbox(list)
  stageState()
}

// one entry of the saved chat, from the history or as it happens. n: its
// number in the chat, which the states of its quizzes refer to
function showEntry(entry, n) {
  if (typeof n == 'number') shown[n] = true
  if (entry.type == 'ai') {
    showAI(
      {
        id: entry.ask,
        markdown: entry.markdown,
        inputs: entry.inputs,
        agent: entry.agent,
        lang: entry.lang,
        n: n,
      },
      entry.t,
    )
  } else if (entry.type == 'user') {
    add('me', entry.text, null, null, entry.t)
  } else if (entry.type == 'answer') {
    var asked
    forms.forEach(function (el) {
      if (el.dataset.ask != entry.ask) return
      asked = el
      answered(el, entry.values)
    })
    // what the user chose, so that it is clear that it arrived
    add('me act', '✓ ' + choice(entry.values, asked), null, null, entry.t)
  } else if (entry.type == 'command') {
    // a click on an agent: link, in the course or in the chat, as a statement:
    // the ▶ and arrows of the link text made it look like a button
    var label = entry.label.replace(/^[\p{So}\p{Sm}\p{M}\u200D\s]+|[\p{So}\p{Sm}\p{M}\u200D\s]+$/gu, '') || entry.label
    add('me act', '✓ ' + label, null, null, entry.t)
  }
}

// The id of a teacher form reads as the name of the person. With more than
// one question each answer follows its question: two similar ones were
// impossible to tell apart.
function choice(values, el) {
  var name = function (value) {
    var person = window.Teachers && window.Teachers.get(value)
    return person ? person.name : value
  }
  var keys = Object.keys(values)
  var question = function (key) {
    var field = keys.length > 1 && el && el.querySelector('[name="' + CSS.escape(key) + '"]')
    var legend = field && field.closest('fieldset').querySelector('legend')
    return legend ? legend.textContent + ': ' : ''
  }
  return (
    keys
      .map(function (key) {
        var said = [].concat(values[key]).map(name).join(', ')
        return said && question(key) + said
      })
      .filter(Boolean)
      .join(' · ') || '–'
  )
}

// --------------------------------------------------------------- outbox

// messages that did not reach the server, e.g. while it restarted. Per
// browser and port, like the layout.
var OUTBOX = 'liascript-chat-outbox'

function outbox(list) {
  try {
    if (list) localStorage.setItem(OUTBOX, JSON.stringify(list))
    else return JSON.parse(localStorage.getItem(OUTBOX) || '[]')
  } catch (e) {}
  return []
}

function deliver(msg, unsent) {
  post({ type: 'chat', params: { text: unsent.text } })
    .then(function (res) {
      // its number in the chat: shown already, a reconnect must not add it again
      res.json().then(function (r) {
        if (typeof r.entry == 'number') shown[r.entry] = true
      }, function () {})
      outbox(
        outbox().filter(function (other) {
          return other.t != unsent.t
        }),
      )
      msg.classList.remove('failed')
      msg.removeAttribute('title')
      msg.removeAttribute('data-t-title')
    })
    .catch(function () {
      failed(msg, unsent)
    })
}

function failed(msg, unsent) {
  var list = outbox()
  if (
    !list.some(function (other) {
      return other.t == unsent.t
    })
  ) {
    outbox(list.concat(unsent))
  }

  msg.classList.add('failed')
  tr(msg, 'not delivered', 'title')
  if (msg.querySelector('.resend')) return
  var again = document.createElement('button')
  again.type = 'button'
  again.className = 'resend'
  tr(again, 'Send again')
  again.addEventListener('click', function () {
    again.remove()
    deliver(msg, unsent)
  })
  msg.querySelector('.foot').prepend(again)
}

// ------------------------------------------------------- move and resize

// The chat stays anchored at the bottom right, so it opens upwards. The button
// moves it, the grip in the top left corner resizes the panel.
var box = document.getElementById('chat')
var panel = document.getElementById('panel')
var LAYOUT = 'liascript-chat-layout'

function px(value) {
  return Math.round(value) + 'px'
}

// Docked, the chat is a column at the right edge and the course gets the
// rest, the grip on its left edge moves the border between them. Floating,
// it is a window over the course. A narrow screen has no room for a column.
var WIDE = 768
var REM = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
// the first visit docks where there is room, then the choice of the user
var dock = { on: innerWidth >= WIDE, width: 26 * REM }
var dockButton = document.getElementById('dock')

// the height of the bar, which the devices make higher
var topBar = document.getElementById('top')
new ResizeObserver(function () {
  document.body.style.setProperty('--top', px(topBar.offsetHeight))
  // a floating chat makes room for it
  applyDock()
}).observe(topBar)

// The device preview only resizes the frame. A listing, a file or a web page
// has none, and a phone is one itself.
var preview = devicePreview(
  {
    button: document.getElementById('devices'),
    row: document.getElementById('row'),
    device: document.getElementById('device'),
    rotate: document.getElementById('rotate'),
    fit: document.getElementById('fit'),
    actual: document.getElementById('actual'),
    scaling: document.getElementById('scaling'),
    size: document.getElementById('size'),
    stage: document.getElementById('view'),
    holder: document.getElementById('holder'),
    frame: course,
  },
  t,
)

// phone.js calls it as well, when the window gets narrow or wide
function updateDevices() {
  var player = isPlayer()
  try {
    // nothing has loaded yet: what the address asks for
    if (course.contentWindow.location.href == 'about:blank') player = !web && !/^\?\/home/.test(location.search)
  } catch (e) {}
  preview.setEnabled(player && innerWidth >= WIDE)
}
updateDevices()
course.addEventListener('load', updateDevices)

// /device of older versions comes here with the devices open
if (/\/chat-devices\.html$/.test(location.pathname)) {
  preview.setOpen(true)
  history.replaceState(history.state, '', BASE + '/liascript/chat.html' + location.search + location.hash)
}

function docked() {
  return document.body.classList.contains('docked')
}

// a column of at least 16rem next to a course of at least 20rem
function dockWidth(width) {
  return Math.max(16 * REM, Math.min(width, innerWidth - 20 * REM))
}

function applyDock() {
  var room = innerWidth >= WIDE
  dockButton.hidden = !room
  // a phone: views/phone.js lets course and chat take turns
  if (document.body.classList.contains('phone')) return document.body.classList.remove('docked')
  dockButton.setAttribute('aria-pressed', String(dock.on))
  tr(dockButton, dock.on ? 'Float over the course' : 'Dock at the side', 'title')
  tr(dockButton, dock.on ? 'Float over the course' : 'Dock at the side', 'aria-label')
  // closed, the course has the whole width
  document.body.classList.toggle('docked', dock.on && room && box.open)
  if (!docked()) return clamp()
  document.body.style.setProperty('--dock', px(dockWidth(dock.width)))
  box.style.setProperty('--head', px(who.offsetHeight))
}

dockButton.addEventListener('click', function () {
  dock.on = !dock.on
  applyDock()
  save()
})

// keeps the chat on the screen, below the bar
function clamp() {
  // the CSS holds a docked one in place, its floating place stays as it was,
  // and a closed one has no size
  if (docked() || !box.open) return
  var rect = box.getBoundingClientRect()
  var right = parseFloat(getComputedStyle(box).right)
  var bottom = parseFloat(getComputedStyle(box).bottom)
  box.style.right = px(Math.max(0, Math.min(right, innerWidth - rect.width)))
  box.style.bottom = px(Math.max(0, Math.min(bottom, innerHeight - rect.height - topBar.offsetHeight)))
}

function save() {
  try {
    localStorage.setItem(
      LAYOUT,
      JSON.stringify({
        right: box.style.right,
        bottom: box.style.bottom,
        width: panel.style.width,
        height: panel.style.height,
        dock: dock.on,
        dockWidth: dock.width,
      }),
    )
  } catch (e) {}
}

try {
  var layout = JSON.parse(localStorage.getItem(LAYOUT) || '{}')
  if (layout.right) box.style.right = layout.right
  if (layout.bottom) box.style.bottom = layout.bottom
  if (layout.width) panel.style.width = layout.width
  if (layout.height) panel.style.height = layout.height
  if (typeof layout.dock == 'boolean') dock.on = layout.dock
  if (layout.dockWidth > 0) dock.width = layout.dockWidth
} catch (e) {}
applyDock()
addEventListener('resize', applyDock)
box.addEventListener('toggle', function () {
  chatButton.setAttribute('aria-expanded', String(box.open))
  applyDock()
})

chatButton.addEventListener('click', function () {
  box.open = !box.open
})
// the head goes with the chat, the keys go on at the button
who.addEventListener('click', function () {
  setTimeout(function () {
    if (!box.open) chatButton.focus()
  }, 0)
})

function swallow(e) {
  e.preventDefault()
}

// pointer capture keeps the moves coming while the pointer is over the iframe
function drag(handle, move) {
  handle.addEventListener('pointerdown', function (e) {
    if (e.button != 0 || (move.off && move.off())) return
    var x = e.clientX
    var y = e.clientY
    var started = false
    var start = move.start()
    handle.setPointerCapture(e.pointerId)

    function onMove(e) {
      var dx = e.clientX - x
      var dy = e.clientY - y
      // a click on the head still closes the chat
      if (!started && Math.abs(dx) + Math.abs(dy) < 5) return
      started = true
      document.body.classList.add('dragging')
      move.to(start, dx, dy)
    }
    function onUp() {
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('dragging')
      if (!started) return
      clamp()
      save()
      // the click that follows the drag must not toggle the chat
      handle.addEventListener('click', swallow, { once: true, capture: true })
      // in case no click follows, the next real one must work
      setTimeout(function () {
        handle.removeEventListener('click', swallow, true)
      }, 0)
    }
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)
  })
}

drag(who, {
  // a docked chat stays where it is, its head only closes it;
  // on a phone the chat fills the screen
  off: function () {
    return docked() || document.body.classList.contains('phone')
  },
  start: function () {
    var style = getComputedStyle(box)
    return { right: parseFloat(style.right), bottom: parseFloat(style.bottom) }
  },
  to: function (start, dx, dy) {
    box.style.right = px(start.right - dx)
    box.style.bottom = px(start.bottom - dy)
    clamp()
  },
})

drag(document.getElementById('grip'), {
  start: function () {
    return { width: panel.offsetWidth, height: panel.offsetHeight, dock: box.offsetWidth }
  },
  to: function (start, dx, dy) {
    // docked: the border between course and chat
    if (docked()) {
      dock.width = dockWidth(start.dock - dx)
      return applyDock()
    }
    // not past the edges of the screen and the bar, the min size comes from
    // the CSS
    var rect = box.getBoundingClientRect()
    var chrome = rect.height - panel.offsetHeight
    var right = innerWidth - rect.right
    var bottom = innerHeight - rect.bottom
    panel.style.width = px(Math.min(start.width - dx, innerWidth - right - 2))
    panel.style.height = px(Math.min(start.height - dy, innerHeight - bottom - chrome - topBar.offsetHeight))
  },
})

// ------------------------------------------------------------- read aloud

// Every message has a button that reads it aloud, with a voice of the browser
// in the language of the course. A browser without voices shows no buttons;
// with --responsiveVoice the service loaded by the player steps in. The robot on the stage moves its mouth.
var reading // what is read right now: {parts, msg, button, status}
var queue = [] // what waits for its turn, with the box "Read everything aloud"

function voices() {
  try {
    return speechSynthesis.getVoices()
  } catch (e) {
    return []
  }
}

function responsive() {
  try {
    return course.contentWindow.responsiveVoice
  } catch (e) {}
}

// The player puts the language of the course on its document, once parsed
// and only if it is not en: until then <html lang="en"><title>Lia</title> of
// its index.html is no answer, the last language known is. Every (live)
// reload of a German course flickered de, en, de.
var LANG = 'liascript-chat-lang'
function language() {
  var known = lang
  try {
    known = known || localStorage.getItem(LANG)
  } catch (e) {}
  known = known || navigator.language
  try {
    if (isPlayer() && course.contentDocument.title == 'Lia') return known
    return course.contentDocument.documentElement.lang || known
  } catch (e) {
    return known
  }
}

// The 📱 of the bar (agent mode with --share possible, a tab on this machine
// only): shares this server over liascript.github.io/share and shows the link
// as QR code, the phone continues where this tab is. {share} of the server.
var shareError = document.getElementById('share-error')
var shareLink = ''

function showShare(s) {
  phone.hidden = false
  phone.setAttribute('aria-pressed', s.on ? 'true' : 'false')
  shareLink = s.link || ''
  // an SVG of the server (src/qr.ts), only attributes
  document.getElementById('share-qr').innerHTML = s.qr || ''
  document.getElementById('share-copy').hidden = document.getElementById('share-stop').hidden = !s.on
  if (s.on) shareError.hidden = true
  if (s.show) openPopover(sharePanel)
  else if (!s.on && shareError.hidden) closePopover(sharePanel)
}

function switchShare(on) {
  return fetch(BASE + '/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ on: on }),
  })
    .then(function (res) {
      return res.json().catch(function () {
        return {}
      })
    })
    .then(function (r) {
      if (r.error || (on && !r.link)) throw new Error(r.error || '')
      showShare({ on: on, link: r.link, qr: r.qr, show: on })
    })
    .catch(function (e) {
      shareError.textContent = t('Sharing did not start.') + (e.message ? ' ' + e.message : '')
      shareError.hidden = false
      openPopover(sharePanel)
    })
}

phone.addEventListener('click', function () {
  if (phone.getAttribute('aria-pressed') != 'true') return switchShare(true)
  openPopover(sharePanel.hidden ? sharePanel : null)
})
document.getElementById('share-stop').addEventListener('click', function () {
  switchShare(false).then(function () {
    closePopover(sharePanel)
  })
})
document.getElementById('share-copy').addEventListener('click', function (event) {
  var button = event.currentTarget
  navigator.clipboard.writeText(shareLink).then(function () {
    tr(button, 'Copied')
    setTimeout(function () {
      tr(button, 'Copy link')
    }, 1500)
  })
})

// Without voices the bar shows a muted speaker, which explains it on a click:
// the user learns it once and in place, not from the AI in every greeting.
var mute = document.getElementById('mute')
var muteInfo = document.getElementById('mute-info')
var settled = false // voices and responsiveVoice had time to arrive

function canSpeak() {
  var can = voices().length > 0 || !!responsive()
  log.classList.toggle('can-speak', can)
  var doc = frame()
  if (doc && doc.body) doc.body.classList.toggle('can-speak', can)
  document.getElementById('autoread-box').hidden = !can
  mute.hidden = can || !settled
  if (can) muteInfo.hidden = true
}

mute.addEventListener('click', function () {
  muteInfo.hidden = !muteInfo.hidden
})

// Chrome loads its voices on the first call and tells when they are there,
// responsiveVoice arrives with the course
canSpeak()
try {
  speechSynthesis.addEventListener('voiceschanged', canSpeak)
} catch (e) {}
course.addEventListener('load', function () {
  canSpeak()
  setTimeout(function () {
    settled = true
    canSpeak()
  }, 3000)
})

function speaker() {
  var button = document.createElement('button')
  button.type = 'button'
  button.className = 'speak'
  idle(button)
  button.addEventListener('click', function () {
    var mine = reading && reading.button == button
    var msg = button.closest('.msg')
    queue = []
    stop()
    if (!mine) read({ parts: readable(msg), msg: msg, button: button })
  })
  return button
}

function idle(button) {
  button.textContent = '\uEA48' // play of the icon font, chat.css
  tr(button, 'Read aloud', 'title')
  tr(button, 'Read this message aloud', 'aria-label')
}

// What is read: the visible text without code blocks, diagrams, buttons, forms
// and effect numbers, in runs of one language. A message says its language
// with lang, and so does a passage in it (<span lang="fr">); everything else is
// in the language of the course. An image is read by its alt text, a formula
// by the description LiaScript gives it (formula() below). Quizzes,
// surveys and tasks are read with their options, never with their solution.
var SILENT =
  'pre, svg, form, button, input, select, textarea, script, style, lia-chart, [hidden], [aria-hidden="true"], ' +
  '.lia-code, .lia-effect__circle, .lia-effect__circle--inline, ' +
  'details:not([open]) > :not(summary)'

// LiaScript puts no space between two blocks, so ListOne and ListTwo became
// one word: a new block gets a pause, a comma between two cells of a row
var BLOCK = 'p, li, h1, h2, h3, h4, h5, h6, blockquote, figcaption, summary, dt, dd, th, td, label, div'

// a message and the questions of its form with their options: a form that
// is not read leaves a listener without the question
function readable(msg) {
  var out = runs(content(msg))
  var form = msg.querySelector('form')
  if (!form || form.classList.contains('closed')) return out
  var asked = [].map
    .call(form.querySelectorAll('fieldset'), function (set) {
      var legend = set.querySelector('legend')
      var options = [].map.call(set.querySelectorAll('label, button strong, button:not(:has(strong))'), function (el) {
        return el.textContent.trim()
      })
      return (legend ? legend.textContent.trim() + ': ' : '') + options.filter(Boolean).join(', ')
    })
    .join('. ')
  var lang = msg.lang || language()
  var last = out[out.length - 1]
  if (last && last.lang == lang) last.text = pause(last.text) + unemoji(asked)
  else if (asked) out.push({ lang: lang, text: unemoji(asked) })
  return out
}

function runs(content) {
  var course = language()
  if (!content) return []

  // only what the message itself says, not the lang of the chat page
  function passage(el) {
    var marked = el.closest('[lang]')
    return (marked && marked.closest('.lia-chat__msg') && marked.lang) || course
  }

  var out = []
  var block
  function add(text, el, lang) {
    var last = out[out.length - 1]
    if (!text.trim()) {
      if (last) last.text += text
      return
    }
    var here = el.closest(BLOCK)
    if (last && here != block) last.text = pause(last.text, here, block)
    block = here
    lang = lang || passage(el)
    if (last && last.lang == lang) last.text += text
    else out.push({ lang: lang, text: text })
  }

  var walker = content.ownerDocument.createTreeWalker(content, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      return node.nodeType == 1 && node.matches(SILENT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    },
  })
  var node
  while ((node = walker.nextNode())) {
    if (node.nodeType == 3) add(node.data, node.parentElement)
    else if (node.localName == 'img') add(node.alt || '', node)
    else if (node.localName == 'lia-formula') {
      var said = formula(node, passage(node))
      add(said.text, node, said.lang)
    }
  }
  return out
    .map(function (run) {
      return { lang: run.lang, text: unemoji(run.text) }
    })
    .filter(function (run) {
      return run.text
    })
}

// LiaScript describes a formula in a language it knows (en, de) and falls back
// to English, or uses the aria-label the author gave
function formula(node, lang) {
  if (!node.speech) return { text: node.textContent, lang: node.ownerDocument.documentElement.lang || 'en' }
  var text = node.speech(lang)
  var known = node.hasAttribute('aria-label') || /^en/i.test(lang) || text != node.speech('en')
  return { text: text, lang: known ? lang : 'en' }
}

function pause(text, here, before) {
  if (/[.!?:;,]\s*$/.test(text)) return text + ' '
  var row = here && before && here.matches('th, td') && before.matches('th, td') && here.parentNode == before.parentNode
  return text.replace(/\s*$/, row ? ', ' : '. ')
}

// Voices read an emoji by its name ("grinning face"), so it is left out, with
// its joiners, variation selectors, skin tones and flag letters; the digit of a
// keycap stays. So does the pause of a block that was only an emoji.
function unemoji(text) {
  return text
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}‍️⃣✓✔✗✘→←⇒]/gu, '')
    // a cross that marks something, not 3 × 4
    .replace(/(^|[^\d\s])\s*×(?!\s*\d)/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/(^|[.!?:;,]) ?[.,](?= |$)/g, '$1')
    // "prüfen → ." without its arrow
    .replace(/ ([.,;:!?])(?= |$)/g, '$1')
    .trim()
}

// Sentence by sentence: Chrome drops an utterance of its online voices after
// about 15 seconds, so a long message would stop in the middle.
function sentences(text) {
  // at sentence ends with their closing quotes, and at a space where a
  // sentence is too long itself
  var parts = text.match(/[^.!?:;]{1,180}(?:[.!?:;]+["“”»«’)]*\s*|\s+|$)|[^.!?:;]{1,180}/g) || [text]
  var chunks = []
  parts.forEach(function (part) {
    var last = chunks.length - 1
    // "ca. | 30 Min." is no end of a sentence, nor "1. | Station"
    if (last >= 0 && ((chunks[last] + part).length <= 180 || ABBREVIATION.test(chunks[last]))) chunks[last] += part
    else chunks.push(part)
  })
  return chunks
}
// single letters for z. B., d. h., e. g.; numbers for 1. and dates
var ABBREVIATION = /(^|[\s(])(ca|bzw|usw|vgl|Nr|Min|Std|Mio|Mrd|Dr|Prof|etc|evtl|ggf|inkl|Abb|Kap|vs|Fig|No|Mr|Mrs|Ms|\p{L}|\d+)\.\s*$/u

// Stop next to the agent on the stage: with several messages read one after
// the other the button of the one that is read can be out of sight
var hush = document.getElementById('hush')
hush.addEventListener('click', function () {
  queue = []
  stop()
})

function stop() {
  var item = reading
  reading = undefined
  if (hush) hush.hidden = true
  if (item && item.button) idle(item.button)
  if (item && item.msg) item.msg.classList.remove('reading')
  try {
    speechSynthesis.cancel()
  } catch (e) {}
  var service = responsive()
  if (service) service.cancel()
  if (stageBot) Avatar.quiet([stageBot])
  if (item) showStage(currentAgent)
}

// Every robot speaks in a voice of its own (Avatar.voice): a female or male
// voice of the language where the browser has one, with its own pitch and
// rate. Without a male voice a female one gets lower and slower, and the
// other way round. Voices tell their gender only by their name.
var MALE = /\bmale\b|männlich|thorsten|karlsson|pavoque|alan|joe|norman|kusal|stefan|conrad|killian|florian|markus|yannick|hans|klaus|bernd|jonas|felix|daniel|thomas|david|guy|mark|james|george|ryan|eric|christopher|andrew|brian|jorge|diego|paul|luca|jacques|reed|rocko|eddy|fred|ralph|albert|bruce|aaron|arthur|oliver|grandpa/i
var FEMALE = /female|weiblich|kerstin|ramona|eva_k|lessac|amy|cori|kathleen|kristin|ljspeech|katja|hedda|anna|petra|helena|marlene|vicki|zira|aria|jenny|samantha|karen|moira|tessa|victoria|amelie|sandy|shelley|kathy|nora|ellen|alice|ingrid|grandma|google deutsch|google us english|google français|google italiano|google español/i

function genderOf(name) {
  if (FEMALE.test(name)) return 'female'
  if (MALE.test(name)) return 'male'
  return ''
}

// {voice, pitch, rate}: a voice of the same region, else of the same
// language. The gender of the robot counts more than the region: a British
// man for American English rather than an American woman made lower.
function voiceFor(lang, all, profile) {
  lang = lang.toLowerCase()
  // the voice the agent chose itself, if the browser has it for this language
  var own = profile.name && all.filter(function (v) {
    return v.name == profile.name && v.lang.slice(0, 2).toLowerCase() == lang.slice(0, 2)
  })[0]
  if (own) return { voice: own, pitch: profile.pitch, rate: profile.rate }
  var same = all.filter(function (v) {
    return v.lang.toLowerCase() == lang
  })
  var near = all.filter(function (v) {
    return v.lang.toLowerCase() != lang && v.lang.slice(0, 2).toLowerCase() == lang.slice(0, 2)
  })
  return pickVoice(same.length ? same : near, profile, near)
}

// others: voices to try for the gender before list is changed towards it
function pickVoice(list, profile, others) {
  var fitting = gendered(list, profile)
  if (!fitting.length && others) fitting = gendered(others, profile)
  if (fitting.length) {
    return { voice: fitting[profile.pick % fitting.length], pitch: profile.pitch, rate: profile.rate }
  }
  // none of that gender: one that says none, and changed towards it
  var voice =
    list.filter(function (v) {
      return !genderOf(v.name)
    })[0] || list[0]
  var shift = { pitch: profile.pitch, rate: profile.rate }
  if (profile.gender == 'male' && (!voice || genderOf(voice.name) != 'male')) {
    shift = { pitch: profile.pitch * 0.75, rate: profile.rate * 0.94 }
  } else if (profile.gender == 'female' && voice && genderOf(voice.name) == 'male') {
    shift = { pitch: profile.pitch * 1.25, rate: profile.rate }
  }
  return { voice: voice, pitch: Math.min(2, shift.pitch), rate: shift.rate }
}

function gendered(list, profile) {
  return list.filter(function (v) {
    return profile.gender && genderOf(v.name) == profile.gender
  })
}

// item: {parts, msg, button, status}, msg and button for a message
function read(item) {
  if (!item.parts.length) return next()
  var done = function () {
    if (reading != item) return
    stop()
    next()
  }

  reading = item
  hush.hidden = false
  var button = item.button
  if (button) {
    button.textContent = '\uEA5B' // stop
    tr(button, 'Stop', 'title')
    tr(button, 'Stop reading', 'aria-label')
  }
  if (item.msg) item.msg.classList.add('reading')
  var agent = item.msg ? item.msg.agent : currentAgent
  showStage(agent)
  var bots = [stageBot]
  var parts = item.parts
  var profile = Avatar.voice(agent)

  var all = voices()
  if (!all.length) {
    var service = responsive()
    if (!service) return done()
    // one voice of the service for the whole message, else its default; its
    // names say the gender ("Deutsch Male")
    var short = parts[0].lang.slice(0, 2).toLowerCase()
    var chosen = pickVoice(
      (service.getVoices() || []).filter(function (v) {
        return (v.lang || v.flag || '').slice(0, 2).toLowerCase() == short
      }),
      profile,
    )
    var named = chosen.voice
    var text = parts
      .map(function (run) {
        return run.text
      })
      .join(' ')
    // the service tells no words, the mouth moves in an estimated beat
    return service.speak(text, named ? named.name : undefined, {
      pitch: chosen.pitch,
      rate: chosen.rate,
      onstart: function () {
        Avatar.babble(bots, text)
      },
      onend: done,
      onerror: done,
    })
  }

  var utterances = []
  parts.forEach(function (run) {
    var chosen = voiceFor(run.lang, all, profile)
    var voice = chosen.voice
    sentences(run.text).forEach(function (chunk) {
      var utterance = new SpeechSynthesisUtterance(chunk)
      utterance.lang = voice ? voice.lang : run.lang
      if (voice) utterance.voice = voice
      utterance.pitch = chosen.pitch
      utterance.rate = chosen.rate
      // Also a cancel() that is not ours (Chrome drops the queue): else the
      // button kept ■ and reading blocked the queue for good. After our
      // stop() reading is another item or none, done() then does nothing.
      utterance.onerror = done
      // The mouth follows the words where the voice tells them, Chrome's
      // online voices do not: then it moves in a beat estimated from the text.
      var heard = false
      utterance.onboundary = function (e) {
        if ((e.name && e.name != 'word') || reading != item) return
        heard = true
        Avatar.talk(bots, chunk.slice(e.charIndex).split(/\s/)[0] || chunk)
      }
      utterance.onstart = function () {
        setTimeout(function () {
          if (!heard && reading == item) Avatar.babble(bots, chunk)
        }, 450)
      }
      utterances.push(utterance)
    })
  })
  utterances[utterances.length - 1].onend = done
  utterances.forEach(function (utterance) {
    speechSynthesis.speak(utterance)
  })
}

// the next one in the queue. Chrome speaks only after the user clicked or
// typed something on the page, e.g. after F5 with the box checked.
function next() {
  if (reading || !queue.length) return
  var ua = navigator.userActivation
  if (ua && !ua.hasBeenActive) return setTimeout(next, 1000)
  read(queue.shift())
}

// a status that still waits is outdated by everything that comes after it
function enqueue(item) {
  queue = queue.filter(function (waiting) {
    return !waiting.status
  })
  queue.push(item)
  next()
}

// Read everything aloud: new messages, and what the agent says it does. Of
// the progress lines of the server only Thinking, once for every request.
var autoread = document.getElementById('autoread')
var AUTOREAD = 'liascript-chat-autoread'
var thought = false // "One moment" was said for this request
var said = '' // the last progress line that was read
var replay = 0 // until then the stream replays what was, nothing is read

try {
  autoread.checked = localStorage.getItem(AUTOREAD) == 'on'
} catch (e) {}
autoread.addEventListener('change', function () {
  try {
    localStorage.setItem(AUTOREAD, autoread.checked ? 'on' : 'off')
  } catch (e) {}
  if (!autoread.checked) queue = []
})

// the box is checked, the stream replays nothing old and the browser can speak
function autoreading() {
  return autoread.checked && Date.now() >= replay && log.classList.contains('can-speak')
}

function readNew(msg) {
  if (!autoreading()) return
  msg.placed.then(function () {
    enqueue({ parts: readable(msg), msg: msg, button: msg.querySelector('.speak') })
  })
}

// what the server says when a request comes, as it is read aloud
var SPOKEN = {
  'Thinking…': 'One moment, I am thinking.',
  'Looking at your answer…': 'One moment, I am looking at your answer.',
}
var SPOKEN_TEXTS = new Set(Object.values(SPOKEN))
var lastLang = '' // of the newest message of the agent, '' for the course's

function readStatus(text) {
  // a new request, or the agent is done: the same line may come again
  var request = text == 'Waiting for the assistant…' || text == 'Looking at your answer…'
  if (!text || request) said = ''
  if (request) thought = false
  if (!autoreading()) return
  if (!text || text == 'Waiting for the assistant…' || text == said) return
  // once per request: "Looking" and then "Thinking" would say the same twice
  if (SPOKEN.hasOwnProperty(text)) {
    if (thought) return
    thought = true
    text = SPOKEN[text]
  }
  said = text
  // in the language the agent writes in: German messages in a course
  // without a language were followed by an English "One moment"
  var speak = lastLang || language()
  var known = t(text, speak) != text || /^en/i.test(speak) || !SPOKEN_TEXTS.has(text)
  text = unemoji(t(text, speak))
  if (text) enqueue({ parts: [{ lang: known ? speak : 'en', text: text }], status: true })
}

// a reload of the shell must not leave the browser talking
addEventListener('pagehide', stop)

// The browser went silent without end or error, seen twice in a row: the
// item is done. Not for responsiveVoice, which tells nothing like it.
var silent = 0
setInterval(function () {
  var quiet = reading && voices().length && !speechSynthesis.speaking && !speechSynthesis.pending
  silent = quiet ? silent + 1 : 0
  if (silent < 2) return
  silent = 0
  stop()
  next()
}, 1000)

// ---------------------------------------------------------------- user -> AI

say.addEventListener('submit', function (e) {
  e.preventDefault()
  var text = say.text.value.trim()
  if (!text) return

  // the field empties only once the bubble shows: a message that could not
  // be shown was gone, and nothing was sent either
  var unsent = { session: chatId, text: text, t: new Date().toISOString() }
  var msg = add('me', text, null, null, unsent.t)
  say.reset()
  deliver(msg, unsent)
})

// 📎 or a file dropped on the chat: the server keeps it in uploads/, the
// message is a link to it, an image shows. With done the link goes there
// instead of into a message.
function upload(files, done) {
  Array.prototype.forEach.call(files, function (file) {
    fetch(BASE + '/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file })
      .then(function (r) {
        return r.ok ? r.json() : Promise.reject(r.status)
      })
      .then(function (r) {
        // LiaScript embeds ![image], !?[video] and ?[audio], the rest is a link
        var kind = { image: '!', video: '!?', audio: '?' }[file.type.split('/')[0]] || ''
        var text = kind + '[' + r.path.split('/').pop() + '](' + r.path + ')'
        if (done) return done(text)
        var unsent = { session: chatId, text: text, t: new Date().toISOString() }
        deliver(add('me', text, null, null, unsent.t), unsent)
      })
      .catch(function () {
        hint(t('Could not upload the file') + ': ' + file.name)
      })
  })
}
var attach = document.querySelector('#attach input')
attach.addEventListener('change', function () {
  upload(attach.files)
  attach.value = ''
})
function dropOn(target) {
  target.addEventListener('dragover', function (e) {
    if (!e.dataTransfer || e.dataTransfer.types.indexOf('Files') < 0) return
    e.preventDefault()
    say.classList.add('drop')
  })
  target.addEventListener('dragleave', function () {
    say.classList.remove('drop')
  })
  target.addEventListener('drop', function (e) {
    say.classList.remove('drop')
    if (!e.dataTransfer || !e.dataTransfer.files.length) return
    e.preventDefault()
    upload(e.dataTransfer.files)
  })
  // Ctrl+V of a screenshot or a copied file: its link lands in the input, the
  // user writes the question next to it and sends both.
  // shortcut: a pasted file that is never sent stays in uploads/, upload on send if that bothers
  target.addEventListener('paste', function (e) {
    var data = e.clipboardData
    if (!data || !data.files.length) return
    // a copy from a spreadsheet or text program brings a picture of itself along: it stays text
    if (data.types.indexOf('text/html') >= 0 && data.types.indexOf('text/plain') >= 0) return
    e.preventDefault()
    upload(data.files, function (text) {
      say.text.setRangeText(text + ' ', say.text.selectionStart, say.text.selectionEnd, 'end')
      say.text.focus()
    })
  })
}
dropOn(document.getElementById('chat'))
// the enlarged picture of a message: a click anywhere closes it, Escape too
var zoom = document.getElementById('zoom')
zoom.addEventListener('click', function () {
  zoom.close()
})

// Enter sends, Shift+Enter breaks the line
// The input grows upwards: the pill on the top edge of the form, dragged or
// with the arrow keys, at most to 60 % of the chat; a double click goes back
// to the two rows of the HTML. Kept per browser.
var stretch = document.getElementById('stretch')
var INPUT = 'liascript-chat-input'

function inputHeight(height) {
  var most = Math.max(120, Math.min(panel.offsetHeight, innerHeight) * 0.6)
  height = Math.round(Math.min(height, most))
  say.text.style.height = height + 'px'
  try {
    localStorage.setItem(INPUT, height)
  } catch (e) {}
}

try {
  var keptInput = parseInt(localStorage.getItem(INPUT), 10)
  if (keptInput > 0) say.text.style.height = Math.min(keptInput, innerHeight * 0.5) + 'px'
} catch (e) {}

drag(stretch, {
  start: function () {
    return { height: say.text.offsetHeight }
  },
  to: function (start, dx, dy) {
    inputHeight(start.height - dy)
  },
})
stretch.addEventListener('keydown', function (e) {
  if (e.key != 'ArrowUp' && e.key != 'ArrowDown') return
  e.preventDefault()
  inputHeight(say.text.offsetHeight + (e.key == 'ArrowUp' ? 24 : -24))
})
stretch.addEventListener('dblclick', function () {
  say.text.style.height = ''
  try {
    localStorage.removeItem(INPUT)
  } catch (e) {}
})

say.text.addEventListener('keydown', function (e) {
  if (e.key == 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    say.requestSubmit()
  }
})

// agent: links work in the chat like in the course: LiaScript reports the
// href, its text comes from the click. A click elsewhere on a message reads
// nothing, it may turn a 3D model or work a quiz: only the button and the box
// "Read everything aloud" do.
var lastLink // the link of the last click in the chat

lia.addEventListener('agent', function (e) {
  var href = String(e.detail || '')
  var a = lastLink && lastLink.getAttribute('href') == href ? lastLink : null
  var command = Activity.link(href)
  if (!command) return
  command.label = a ? a.textContent.trim() : ''
  post(command).catch(function () {
    if (a) a.classList.add('failed')
  })
})

// What the learner does with a quiz, survey, task or code in a message, reported
// like those of the course (views/agent.js), chat is the number of the
// message. The server keeps the states in the chat file, for F5, code with
// its versions and output too.
var seen = {} // of code, Activity knows the rest
var STORED = ['quiz', 'survey', 'task', 'code']

function activity(id) {
  return function (kind, block, params) {
    params.kind = kind
    params.chat = String(id)
    params.block = String(block)
    post({ type: 'activity', params: params }).catch(function () {})
  }
}

lia.addEventListener('store', function (e) {
  var record = e.detail || {}
  var id = record.id
  var data = record.data
  if (typeof id != 'number' || !Array.isArray(data)) return

  var msg = parts[id]
  if (msg && typeof msg.entry == 'number' && STORED.indexOf(record.table) >= 0) {
    post({ type: 'store', params: { table: record.table, n: msg.entry, data: data } }).catch(
      function () {},
    )
  }
  report(record.table, id, data)
})

// quiet: only remember, for the states of the history
function report(table, id, data, quiet) {
  if (table != 'code') return Activity.store(table, id, data, activity(id), quiet)
  // Every run stores its result, reported like the course. A new version
  // stores an empty log first, browsing the versions stores the one shown,
  // and a failed run came twice once.
  data.forEach(function (block, i) {
    var key = id + ':' + i
    var log = block.log || {}
    var versions = (block.version || []).length
    var was = seen[key] || { runs: 0, versions: 0 }
    var text = JSON.stringify(log)
    var now = Date.now()
    var again = (log.messages || []).length && text == was.log && now - was.t < 1000
    var browsed = versions == was.versions && block.version_active != was.active
    var runs = was.runs
    seen[key] = { log: text, t: now, versions: versions, active: block.version_active, runs: runs }
    if (quiet || versions > was.versions || again || browsed) return
    if (log.ok) {
      // the first success after a failure, then quiet again
      if (!runs) return
      seen[key].runs = 0
    } else {
      seen[key].runs = ++runs
    }
    activity(id)('code', i, {
      ok: String(log.ok),
      runs: String(runs),
      error: Activity.errors(log.messages),
      code: Activity.code(block.file),
    })
  })
}

// ---------------------------------------------------------------- AI -> user

// 1867–1934, 470–399 v. Chr., 4 v. Chr.–65: BC in the language of the chat
function lived(years) {
  var el = document.createElement('small')
  var year = function (y, last) {
    el.append(String(Math.abs(y)))
    if (y < 0 && (last || years[1] >= 0)) el.append(' ', tr(document.createElement('span'), 'BC'))
  }
  year(years[0], false)
  el.append('–')
  year(years[1], true)
  return el
}

// inputs: [{id, type: buttons|radio|checkbox|teacher, label?, options: [string]}]
// (teacher: ids of teachers.js, shown as portraits)
// Built with DOM calls only, no option text ever becomes HTML.
function form(ask, inputs) {
  var el = document.createElement('form')
  el.dataset.ask = ask
  forms.push(el)
  var needsSubmit = false

  inputs.forEach(function (input) {
    var set = document.createElement('fieldset')
    set.className = input.type
    if (input.label) {
      var legend = document.createElement('legend')
      legend.textContent = input.label
      set.append(legend)
    }
    // With other questions a button only picks its answer and Send sends them
    // all: a click sent the whole form, the other questions unanswered.
    var pick = input.type == 'buttons' && inputs.length > 1
    if (pick) {
      var picked = document.createElement('input')
      picked.type = 'hidden'
      picked.name = input.id
      set.append(picked)
      needsSubmit = true
    }

    input.options.forEach(function (option) {
      if (input.type == 'teacher') {
        var person = window.Teachers && window.Teachers.get(option)
        var card = document.createElement('button')
        card.name = input.id
        card.value = option
        // the name follows as text, a screen reader reads it once
        var face = Avatar.bot({ name: option, persona: option, label: person ? person.name : option }, 64)
        face.setAttribute('aria-hidden', 'true')
        face.removeAttribute('role')
        face.removeAttribute('aria-label')
        card.append(face)
        var name = document.createElement('strong')
        name.textContent = person ? person.name : option
        card.append(name)
        if (person) card.append(lived(person.lived))
        set.append(card)
      } else if (input.type == 'buttons') {
        var button = document.createElement('button')
        button.name = input.id
        button.value = button.textContent = option
        if (pick) {
          button.type = 'button'
          button.addEventListener('click', function () {
            set.querySelectorAll('button').forEach(function (other) {
              other.classList.toggle('chosen', other == button)
            })
            picked.value = option
          })
        }
        set.append(button)
      } else {
        needsSubmit = true
        var label = document.createElement('label')
        var box = document.createElement('input')
        box.type = input.type
        box.name = input.id
        box.value = option
        box.required = input.type == 'radio'
        label.append(box, ' ' + option)
        set.append(label)
      }
    })
    el.append(set)
  })

  // a button of the form submits it together with its own value
  if (needsSubmit && (inputs.length > 1 || !el.querySelector('button'))) {
    var send = document.createElement('button')
    tr(send, 'Send answer')
    el.append(send)
  }

  el.addEventListener('submit', function (e) {
    e.preventDefault()
    var data = new FormData(el)
    var params = { ask: ask }

    inputs.forEach(function (input) {
      if (input.type == 'checkbox') params[input.id] = data.getAll(input.id)
      if (input.type == 'radio' || input.type == 'buttons') params[input.id] = data.get(input.id) || ''
    })
    if (e.submitter && e.submitter.name) {
      params[e.submitter.name] = e.submitter.value
    }

    post({ type: 'answer', params: params })
      .then(function () {
        delete params.ask
        answered(el, params)
      })
      .catch(function (e) {
        // the server closed it meanwhile
        if (e.message == '409') closed(el)
        else el.classList.add('failed')
      })
  })
  return el
}

function lock(el) {
  el.querySelectorAll('fieldset, button').forEach(function (x) {
    x.disabled = true
  })
}

// shows what the user sent, also for a form of the history, and locks it
function answered(el, values) {
  el.classList.remove('failed')
  el.classList.add('answered')
  el.querySelectorAll('input, button[name]').forEach(function (x) {
    var value = values[x.name]
    var chosen = Array.isArray(value) ? value.indexOf(x.value) >= 0 : value == x.value
    if (x.tagName == 'BUTTON') x.classList.toggle('chosen', chosen)
    else x.checked = chosen
  })
  lock(el)
  stageState()
}

// replaced by a newer form, withdrawn by the AI or asked before a restart
// reason: what the agent says about it, in the language of the chat
function closed(el, reason) {
  if (el.classList.contains('answered') || el.classList.contains('closed')) return
  el.classList.remove('failed')
  el.classList.add('closed')
  lock(el)
  // folded to this line, a click shows the questions again
  var note = document.createElement('p')
  note.className = 'note fold'
  note.addEventListener('click', function () {
    el.classList.toggle('unfolded')
  })
  el.append(tr(note, 'No longer open'))
  if (reason) {
    var why = document.createElement('p')
    why.className = 'note'
    why.textContent = reason
    el.append(why)
  }
  stageState()
}

// what the AI is doing right now, until its next message without one
function status(text) {
  var line = document.getElementById('status')
  tr(line, text || '')
  if (text && line.hidden) since = Date.now()
  if (!text) delete line.dataset.since
  line.hidden = !text
  if (text) document.getElementById('chat').open = true
  stageState()
  readStatus(text || '')
  shell({ kind: 'status', text: text || '' })
}

// After 20 s the progress line counts the seconds: a small grey line that
// stood still for a minute looked like a hang.
var since = 0
setInterval(function () {
  var line = document.getElementById('status')
  var s = Math.round((Date.now() - since) / 1000)
  if (line.hidden || s < 20) return delete line.dataset.since
  line.dataset.since = ' \u00B7 ' + (s < 120 ? s + ' s' : Math.floor(s / 60) + ' min')
}, 1000)

// what happened, for views/phone.js; replay: the first 1.5 s of a stream
function shell(detail) {
  detail.replay = Date.now() < replay
  document.dispatchEvent(new CustomEvent('lia:shell', { detail: detail }))
}

// below the progress line when the server has no sign of the AI for a while
function hint(text) {
  var line = document.getElementById('hint')
  tr(line, text)
  line.hidden = !text
}

// The server pings every PING_MS. A stream that stays silent much longer is
// dead without an error (seen in Firefox: messages of the agent never came),
// so it is opened anew; the browser retries a broken one itself.
var PING_MS = 20000
var stream
var lastHeard = 0

function connect() {
  if (stream) stream.close()
  stream = new EventSource(BASE + '/gotoLine?chat')
  lastHeard = Date.now()
  // every (re)connect first replays the chat, the agents and the progress
  // line, also the hint of the server if there is one
  stream.onopen = function () {
    replay = Date.now() + 1500
    hint('')
  }
  stream.onerror = function () {
    // only when it lasts: the line pushed the messages up and down at every
    // short break, a phone that wakes up is back within 1-2 s
    setTimeout(function () {
      if (stream.readyState != EventSource.OPEN) hint('The connection to the server is lost, connecting again…')
    }, 3000)
    // an answer that is no stream (a 502 of the tunnel of --share) ends the
    // retries of the browser
    var dead = stream
    if (dead.readyState == EventSource.CLOSED) setTimeout(function () {
      if (stream == dead) connect()
    }, 3000)
  }
  stream.onmessage = message
}
connect()
setInterval(function () {
  if (Date.now() - lastHeard > 2.5 * PING_MS) connect()
}, PING_MS / 2)

function message(event) {
  lastHeard = Date.now()
  var data
  try {
    data = JSON.parse(event.data)
  } catch (e) {
    return
  }
  if (typeof data.proxy == 'string') {
    // agent.js in the course frame reads it too
    document.documentElement.dataset.proxy = data.proxy
    browse.hidden = data.proxy == 'off'
    if (browse.hidden) closePopover(address)
    return
  }
  if (typeof data.home == 'string') {
    homeCourse = data.home
    return showHome()
  }
  // a file came or went: views/layouts/index.hbs lists anew
  if (data.files) {
    if (isListing()) course.contentWindow.location.reload()
    return
  }
  if (data.share) return showShare(data.share)
  if (typeof data.status == 'string') return status(data.status)
  if (typeof data.hint == 'string') return hint(data.hint)
  if (data.closed) {
    return forms.forEach(function (el) {
      if (el.dataset.ask == data.closed) closed(el, data.reason)
    })
  }
  if (data.agents) return showAgents(data.agents)
  if (data.sessions) return showSessions(data.sessions)
  if (data.session) return showSession(data.session)
  if (data.entry) return showEntry(data.entry, data.n)
  // run_in_page: views/web.js runs it, the frame may have moved on to
  // another page by now, which only learns the code
  if (data.page) return course.contentWindow.postMessage({ page: data.page }, '*')
  // the player follows a goto to a course itself, the file listing and a
  // web page cannot. A PDF has keys of its own, the player would open it as a
  // course.
  if (data.goto) {
    shell({ kind: 'goto' })
    var go = data.goto
    if (typeof go.url == 'string') course.src = webPage(go.url)
    // the same PDF is not loaded again, only its #page changes
    else if (go.pdf) course.src = BASE + '/home/' + go.pdf + (go.page ? '#page=' + go.page : '')
    else if (go.file && !isPlayer()) {
      course.src = 'index.html?' + location.origin + BASE + '/' + encodeURI(go.file) + (go.slide ? '#' + go.slide : '')
    }
    return
  }

  var chat = data.chat
  if (!chat) return

  readNew(showAI(chat))
  document.getElementById('chat').open = true
  shell({ kind: 'ai', n: chat.n, markdown: chat.markdown, agent: chat.agent, ask: !!(chat.inputs && chat.inputs.length) })
  status(chat.status)
}

function showAI(chat, t) {
  var msg = add(
    'ai',
    chat.markdown,
    chat.inputs && chat.inputs.length ? form(chat.id, chat.inputs) : null,
    chat.agent,
    t,
  )
  msg.entry = chat.n
  if (typeof chat.n == 'number') shown[chat.n] = true
  lastLang = typeof chat.lang == 'string' ? chat.lang : ''
  if (typeof chat.lang == 'string') {
    msg.lang = chat.lang
    // placed already, place() sets it otherwise
    if (msg.parentNode) msg.parentNode.lang = chat.lang
  }
  stageState()
  return msg
}

// the fixed texts of the page, in the language of the browser until the
// course says its own
localize()
theme()
showStage()
