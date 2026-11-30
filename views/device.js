// The device preview of a course: a row of controls that folds out and resizes
// the frame of the course. The page hands in its elements, so that another
// shell with other ids can use it as well:
// {button, row, device, rotate, fit, actual, scaling, size, stage, holder, frame}
// Folded in, the frame fills the stage and the chosen device is only kept.
// setEnabled(false) does the same for pages that are no course, the row opens
// again with the next course. It saves nothing.
// text translates the names in the menus, retranslate() after a change of the
// language.
window.devicePreview = function (el, text = (s) => s) {
  // same presets as LiveEdit (src/ts/previewDevices.ts), sizes in CSS pixels
  const DEVICES = [
    { id: 'responsive', name: 'Responsive (fill window)', w: 0, h: 0 },
    { id: 'iphone', name: 'iPhone 15', group: 'Phones', w: 393, h: 852, rotatable: true },
    { id: 'iphone-se', name: 'iPhone SE', group: 'Phones', w: 375, h: 667, rotatable: true },
    { id: 'android', name: 'Android', group: 'Phones', w: 412, h: 915, rotatable: true },
    { id: 'kaios', name: 'KaiOS (Nokia 2780)', group: 'Phones', w: 240, h: 320 },
    { id: 'tablet', name: 'Tablet', group: 'Tablets', w: 820, h: 1180, rotatable: true },
    { id: 'laptop', name: 'Laptop', group: 'Desktop & beamer', w: 1366, h: 768 },
    { id: 'fullhd', name: 'Full HD monitor / beamer', group: 'Desktop & beamer', w: 1920, h: 1080 },
    { id: 'ultrawide', name: 'Ultrawide monitor', group: 'Desktop & beamer', w: 3440, h: 1440 },
    { id: 'beamer4k', name: '4K beamer', group: 'Desktop & beamer', w: 3840, h: 2160 },
  ]
  const SCALINGS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]
  const KEY = 'liascript-devserver:previewDevice'

  const state = { open: false, device: 'iphone', landscape: false, zoom: 'fit', scaling: 1 }
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}')
    if (DEVICES.some((d) => d.id === saved.device)) state.device = saved.device
    state.open = saved.open === true
    state.landscape = saved.landscape === true
    state.zoom = saved.zoom === '100' ? '100' : 'fit'
    if (SCALINGS.includes(saved.scaling)) state.scaling = saved.scaling
  } catch (e) {
    // storage blocked or corrupt: keep the defaults
  }

  // build the device and scaling menus
  const labels = []
  function label(target, key, make) {
    labels.push(() => (target[key] = make()))
    target[key] = make()
  }
  function retranslate() {
    for (const update of labels) update()
  }

  const groups = {}
  for (const d of DEVICES) {
    const option = new Option('', d.id)
    label(option, 'text', () => (d.w ? `${d.name} (${d.w}×${d.h})` : text(d.name)))
    if (!d.group) { el.device.add(option); continue }
    if (!groups[d.group]) {
      groups[d.group] = document.createElement('optgroup')
      label(groups[d.group], 'label', () => text(d.group))
      el.device.add(groups[d.group])
    }
    groups[d.group].appendChild(option)
  }
  for (const s of SCALINGS) {
    const option = new Option('', s)
    label(option, 'text', () => `${text('Scaling')} ${s * 100} %`)
    el.scaling.add(option)
  }

  let enabled = true

  function layout() {
    const d = DEVICES.find((x) => x.id === state.device)
    const open = enabled && state.open
    const { holder, frame, stage } = el
    el.button.disabled = !enabled
    el.button.setAttribute('aria-expanded', open)
    // before the stage is measured, the row takes its height
    el.row.hidden = !open
    el.device.value = d.id
    el.scaling.value = state.scaling
    el.rotate.disabled = !d.rotatable
    el.rotate.setAttribute('aria-pressed', !!(d.rotatable && state.landscape))
    el.fit.setAttribute('aria-pressed', state.zoom === 'fit')
    el.actual.setAttribute('aria-pressed', state.zoom === '100')
    for (const control of [el.scaling, el.fit, el.actual]) control.disabled = !d.w

    const sized = open && !!d.w
    holder.classList.toggle('device', sized)
    stage.classList.toggle('scroll', sized && state.zoom === '100')
    if (!sized) {
      holder.style.width = holder.style.height = frame.style.width = frame.style.height = '100%'
      frame.style.transform = ''
      el.size.textContent = `${stage.clientWidth} × ${stage.clientHeight}`
      return
    }

    const [w, h] = d.rotatable && state.landscape ? [d.h, d.w] : [d.w, d.h]
    const PAD = 32
    const fit = state.zoom === '100'
      ? 1
      : Math.max(0.02, Math.min((stage.clientWidth - PAD) / w, (stage.clientHeight - PAD) / h))

    holder.style.width = w * fit + 'px'
    holder.style.height = h * fit + 'px'
    // display scaling: a smaller CSS viewport, magnified back to the device size
    frame.style.width = w / state.scaling + 'px'
    frame.style.height = h / state.scaling + 'px'
    frame.style.transform = `scale(${fit * state.scaling})`
    el.size.textContent = `${w} × ${h} · ${Math.round(fit * 100)} %`
  }

  function update(change) {
    Object.assign(state, change)
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch (e) {}
    layout()
  }

  function setOpen(open) {
    update({ open })
  }

  function setEnabled(on) {
    if (on === enabled) return
    enabled = on
    layout()
  }

  el.button.onclick = () => setOpen(!state.open)
  el.device.onchange = (e) => update({ device: e.target.value })
  el.scaling.onchange = (e) => update({ scaling: Number(e.target.value) })
  el.rotate.onclick = () => update({ landscape: !state.landscape })
  el.fit.onclick = () => update({ zoom: 'fit' })
  el.actual.onclick = () => update({ zoom: '100' })

  // the iframe is only resized, never moved, so switching devices keeps the course state
  new ResizeObserver(layout).observe(el.stage)
  layout()

  return { setOpen, setEnabled, layout, retranslate }
}
