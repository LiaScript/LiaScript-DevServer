// The viewer of pdf.html. The ones of the browsers tell nobody the page and the
// selection, this one reports them to the agent like agent.js does for a course.
// shortcut: no search, print, download, phone or --share, add them before it
// replaces the viewer of the browser.

// first: pdf_viewer.mjs takes it from globalThis.pdfjsLib
import { getDocument, GlobalWorkerOptions, normalizeUnicode } from './pdfjs/pdf.min.mjs'
import { EventBus, LinkTarget, PDFLinkService, PDFViewer } from './pdfjs/pdf_viewer.mjs'

const lib = (file) => new URL('./pdfjs/' + file, import.meta.url).href
const $ = (id) => document.getElementById(id)
const number = $('page')

GlobalWorkerOptions.workerSrc = lib('pdf.worker.min.mjs')

const eventBus = new EventBus()
const linkService = new PDFLinkService({ eventBus, externalLinkTarget: LinkTarget.BLANK })
const viewer = new PDFViewer({ container: $('container'), viewer: $('viewer'), eventBus, linkService })
linkService.setViewer(viewer)

let title = location.pathname
try {
  title = decodeURIComponent(title)
} catch (e) {}

// the pages are there, before that #page=n is where to go
let ready = false
let timer

// only text of the PDF, Chrome also returns that of the number field
function selection() {
  const s = getSelection()
  if (!s.rangeCount || !s.getRangeAt(0).intersectsNode($('viewer'))) return ''
  return normalizeUnicode(String(s)).replace(/\0/g, '').slice(0, 2000)
}

function report() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (ready) {
      // F5 of the shell comes back to this page
      history.replaceState(null, '', '#page=' + viewer.currentPageNumber)
      try {
        if (parent !== window)
          parent.history.replaceState(
            null, '', parent.location.pathname + '?' + location.pathname + location.search + location.hash)
      } catch (e) {}
    }
    fetch('/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'state',
        context: { file: '', title, page: ready ? viewer.currentPageNumber : 0, selection: selection() },
      }),
    }).catch(() => {})
  }, 150)
}

eventBus.on('pagesinit', () => {
  viewer.currentScaleValue = 'page-width'
  if (location.hash) linkService.setHash(location.hash.slice(1))
  ready = true
  number.value = viewer.currentPageNumber
  report()
})
eventBus.on('pagechanging', ({ pageNumber }) => {
  number.value = pageNumber
  report()
})
document.addEventListener('selectionchange', report)
addEventListener('hashchange', () => ready && linkService.setHash(location.hash.slice(1)))

// the chat beside it changes the width
new ResizeObserver(() => {
  if (ready && viewer.currentScaleValue === 'page-width') viewer.currentScaleValue = 'page-width'
}).observe($('container'))

// pdf.js ignores a page that does not exist
function go(page) {
  if (!ready) return
  if (Number.isInteger(page) && page >= 1 && page <= viewer.pagesCount) viewer.currentPageNumber = page
  number.value = viewer.currentPageNumber
}
$('previous').onclick = () => go(viewer.currentPageNumber - 1)
$('next').onclick = () => go(viewer.currentPageNumber + 1)
number.onchange = () => go(Number(number.value))
$('out').onclick = () => ready && viewer.decreaseScale()
$('in').onclick = () => ready && viewer.increaseScale()
$('fit').onclick = () => ready && (viewer.currentScaleValue = 'page-width')

report()
try {
  // the address of this page: a fetch gets the file, only the frame the viewer
  const pdf = await getDocument({
    url: location.pathname + location.search,
    cMapUrl: lib('cmaps/'),
    standardFontDataUrl: lib('standard_fonts/'),
    wasmUrl: lib('wasm/'),
    iccUrl: lib('iccs/'),
  }).promise
  $('pages').textContent = number.max = pdf.numPages
  linkService.setDocument(pdf)
  viewer.setDocument(pdf)
} catch (e) {
  $('error').textContent = 'This PDF cannot be shown: ' + e.message
  $('error').hidden = false
}
