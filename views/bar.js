// What the bar of a shell shows and which links stay below it. base is the
// folder of the shell, every address starts with it. Only render() touches the
// page.
window.Bar = (function () {
  // ?/home/… is a listing or a file of the project, else ?<url> a course
  function isHome(search) {
    return /^\?\/home(\/|$)/.test(search)
  }

  // the part of an address in the frame that follows ? in the shell, '' for
  // others. at: a location, a URL or a link, which in an SVG has no pathname
  function searchOf(at, base) {
    const path = at.pathname || ''
    if (path === base + '/liascript/index.html') return at.search
    const search = '?' + path.slice(base.length)
    return at.origin === location.origin && path.startsWith(base + '/') && isHome(search) ? search : ''
  }

  function decode(part) {
    try { return decodeURIComponent(part) } catch (e) { return part }
  }

  // where the course, the listing or the file is: the folders above it, its
  // name (of another server only the host), the address of the last folder,
  // and the name for a narrow bar, '' for the project folder
  function parse(search, base) {
    const at = { folders: [], file: '', folder: base + '/home', narrow: '' }
    try {
      const url = isHome(search)
        ? new URL(base + search.slice('?/home'.length) + '/', location.origin)
        : new URL(search.slice(1))
      if (url.origin === location.origin && url.pathname.startsWith(base + '/')) {
        // older addresses contain //
        const parts = url.pathname.slice(base.length).split('/').filter(Boolean)
        at.file = at.narrow = decode(parts.pop() || '')
        for (const part of parts) {
          at.folder += '/' + part
          at.folders.push({ name: decode(part), href: at.folder })
        }
      } else {
        at.file = url.host
      }
    } catch (e) {
      // not the address of a course: only the way to the files
    }
    return at
  }

  // the folders as links and the name. Narrow there is one link, to the folder
  // above. The links open in the frame that data-target of nav names.
  function render(nav, search, base, text = (s) => s) {
    function make(tag, name, content, href) {
      const el = document.createElement(tag)
      el.className = name
      // only text, the address of the course may contain anything
      el.textContent = content
      // into the frame, so that everything around it stays
      if (href) Object.assign(el, { href, target: nav.dataset.target })
      return el
    }

    const at = parse(search, base)
    const root = text('Project folder')
    const folders = make('span', 'folders', '')
    for (const { name, href } of at.folders) folders.append(make('span', 'sep', '/'), make('a', '', name, href))
    nav.replaceChildren(make('a', 'root', root, base + '/home'), folders)
    if (at.file) nav.append(make('span', 'sep', '/'), make('span', 'file', at.file))
    nav.append(make('a', 'folder', at.narrow || root, at.folder))
  }

  // the routes of the server, no folders of the project
  const ROUTES = ['liascript', 'home', 'view', 'view-devices', 'start', 'device', 'web', 'reload', 'git', 'agent', 'gotoLine']

  // where a click on a link of a course leads if it is one to a file of the
  // project, '' if the browser should do as ever: for a new tab or a download,
  // what the course handles itself, courses, links with a query, which often
  // are courses too, and HTML pages: their own files would come from /home as
  // well, which shows text and courses instead of the files as they are
  function projectLink(event, base) {
    if (event.defaultPrevented || event.button) return ''
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return ''
    const link = event.target.closest && event.target.closest('a[href]')
    if (!link || link.origin !== location.origin || link.search || link.hasAttribute('download')) return ''
    // another frame of the course, or the whole tab
    if (!['', '_blank', '_self'].includes(link.target)) return ''
    if (!link.pathname.startsWith(base + '/')) return ''
    const parts = link.pathname.slice(base.length).split('/').filter(Boolean)
    const name = parts[parts.length - 1] || ''
    if (ROUTES.includes(parts[0]) || !/.\.[^.]+$/.test(name) || /\.(md|html?|xhtml)$/i.test(name)) return ''
    return base + '/home/' + parts.join('/') + link.hash
  }

  return { isHome, searchOf, parse, render, projectLink }
})()
