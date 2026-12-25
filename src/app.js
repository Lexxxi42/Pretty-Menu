// Старт-панель v1.2 — плитки, группы, темы, свой фон из файла
// Фон-картинка — отдельно от темы, работает с любой темой.
// 5 стилей часов, стекло с бликами.

let data = {
  groups: [
    { id: 'default', name: 'Основные', color: '#007aff' },
  ],
  tiles: [
    { id: 't1', title: 'Google', url: 'https://google.com', group: 'default', icon: '', color: '#e8eaf6', transparent: true },
    { id: 't2', title: 'YouTube', url: 'https://youtube.com', group: 'default', icon: '', color: '#ffe0b2', transparent: true },
    { id: 't3', title: 'GitHub', url: 'https://github.com', group: 'default', icon: '', color: '#c8e6c9', transparent: true },
  ],
  userIcons: [], // [{ dataUrl: string }] — пользовательские иконки
settings: {
    clock: true,
    search: true,
    autoFavicon: true,
    hoverGroups: false,
    theme: 'light',
    accentColor: '#007aff',
    clockStyle: 'default',
    clockColor: 'auto',
    textColor: 'auto',
    bgFit: 'cover',
    bgData: '',
    bgMode: 'single',          // 'single' — одна картинка, 'carousel' — карусель
    bgCarousel: [],            // [dataUrl] — все обои из выбранной папки
    carouselIndex: 0,
    carouselIntervalSec: 60,
    calendar: false,           // виджет календаря
    calClientId: '',           // Client ID из Google Cloud
    calPos: null,              // позиция виджета {x, y} — если задана, перекрывает CSS
    calLocked: false,        // блокировка позиции календаря
    stocksLocked: false,     // блокировка позиции акций
    notesLocked: false,      // блокировка позиции заметок
    todoLocked: false,       // блокировка позиции задач
    stocks: false,             // виджет акций
    stockTickers: 'SBER GAZP YNDX LKOH',  // тикеры через пробел
    stockRange: '1M',          // период графика: 1W, 1M, 3M, 6M, 1Y
    widgetSize: 'sm',          // размер виджетов: sm, md, lg
    notes: false,            // виджет заметок
    notesList: [],           // [{ id, text, created, tasks }]
    stocksPos: null,         // позиция виджета акций
    notesPos: null,          // позиция виджета заметок
    todoPos: null,           // позиция виджета задач
    todo: false,             // виджет задач
    todoList: [],            // [{ id, text, done }]
  },
  activeGroup: 'default',
}

let nextId = 100
let editingTileId = null
let editingGroupId = null
let editingEventId = null   // id события Google Календаря при правке
let calEventsCache = []     // ближайшие события (для правого клика)

function uid() { return 'id-' + nextId++ }

// localStorage
function save() {
  try {
    localStorage.setItem('startpanel_data', JSON.stringify(data))
  } catch (e) {
    if (e.name === 'QuotaExceededError' || e.code === 22) {
      // сначала усекаем карусель — самые старые обои
      if (data.settings.bgCarousel && data.settings.bgCarousel.length > 1) {
        const n = Math.max(1, Math.floor(data.settings.bgCarousel.length / 2))
        data.settings.bgCarousel = data.settings.bgCarousel.slice(0, data.settings.bgCarousel.length - n)
        if (data.settings.carouselIndex >= data.settings.bgCarousel.length) {
          data.settings.carouselIndex = 0
        }
        try { localStorage.setItem('startpanel_data', JSON.stringify(data)); return } catch (_) {}
      }
      // если всё ещё не влезает — оставляем один текущий обои, остальное чистим
      toast('Картинки слишком большие, часть карусели удалена')
      const keep = (data.settings.bgCarousel[data.settings.carouselIndex] || data.settings.bgData) || ''
      data.settings.bgMode = 'single'
      data.settings.bgCarousel = []
      data.settings.carouselIndex = 0
      data.settings.bgData = keep
      try { localStorage.setItem('startpanel_data', JSON.stringify(data)) } catch (_) {}
    }
  }
  syncGroups()
}

// синхронизируем группы в chrome.storage — для подменю при правом клике
function syncGroups() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      chrome.storage.local.set({ startpanel_groups: data.groups }, () => {
        void chrome.runtime.lastError
      })
    }
  } catch (e) {}
}

function load() {
  const raw = localStorage.getItem('startpanel_data')
  if (!raw) return
  try {
    const p = JSON.parse(raw)
    data.groups = p.groups || data.groups
    data.tiles = (p.tiles || []).map(t => ({ ...t, transparent: t.transparent !== false })) // true по умолчанию
    data.userIcons = p.userIcons || []
    data.settings = { ...data.settings, ...(p.settings || {}) }
    data.activeGroup = p.activeGroup || 'default'
    const nums = []
    for (const t of p.tiles || []) {
      const n = parseInt(t.id.replace('id-', ''))
      if (!isNaN(n)) nums.push(n)
    }
    if (nums.length) nextId = Math.max(...nums) + 1
  } catch (e) {}
}

// рендер
function renderAll() {
  renderTabs()
  renderGrid()
  renderClock()
  renderSearch()
  renderCalendar()
  renderStocks()
  renderNotes()
  renderTodo()
  applySettings()
}

function renderTabs(noAnim) {
  const el = document.getElementById('tabs')
  const activeId = data.activeGroup

  const domTabs = el.querySelectorAll('.tab[data-gid]')
  const needRebuild =
    domTabs.length === 0 ||
    domTabs.length !== data.groups.length ||
    (domTabs.length && domTabs[0].dataset.gid !== data.groups[0].id)

  if (needRebuild) {
    el.innerHTML = data.groups.map(g => {
      const txtColor = textColor(g.color || '#007aff')
      return `
        <button class="tab${g.id === activeId ? ' active' : ''}"
          style="--tab-color:${g.color || '#007aff'};--tab-text:${txtColor}"
          data-gid="${g.id}">${esc(g.name)}</button>
      `
    }).join('') + `<button class="tab tab-add" title="Создать группу">+</button>`

    let glow = el.querySelector('.tab-glow')
    if (!glow) {
      glow = document.createElement('div')
      glow.className = 'tab-glow'
      el.prepend(glow)
    }
    requestAnimationFrame(() => moveGlow(activeId, true))
  } else {
    domTabs.forEach(b => {
      const gid = b.dataset.gid
      const g = data.groups.find(gr => gr.id === gid)
      const isActive = gid === activeId
      b.classList.toggle('active', isActive)
      if (g) {
        b.style.setProperty('--tab-color', g.color || '#007aff')
        b.style.setProperty('--tab-text', textColor(g.color || '#007aff'))
      }
    })

    moveGlow(activeId, noAnim)
  }

  if (!el._listeners) {
    el.addEventListener('click', onTabClick)
    el.addEventListener('mouseover', onTabHover)
    el.addEventListener('mouseleave', onTabLeave)
    el._listeners = true
  }
}

function moveGlow(gid, instant) {
  const el = document.getElementById('tabs')
  const glow = el.querySelector('.tab-glow')
  const tab = el.querySelector(`.tab[data-gid="${gid}"]`)
  if (!glow || !tab) return
  if (instant) glow.classList.add('no-anim')
  glow.style.left = tab.offsetLeft + 'px'
  glow.style.top = tab.offsetTop + 'px'
  glow.style.width = tab.offsetWidth + 'px'
  glow.style.height = tab.offsetHeight + 'px'
  const g = data.groups.find(gr => gr.id === gid)
  const c = (g && g.color) || 'var(--accent)'
  glow.style.setProperty('--glow-color', c)
  if (instant) {
    glow.offsetHeight
    glow.classList.remove('no-anim')
  }
}

let hoverTimer = null

function onTabClick(e) {
  const b = e.target.closest('.tab')
  if (!b) return
  if (b.classList.contains('tab-add')) { openGroupModal(null); return }
  if (!b.dataset.gid) return
  switchGroup(b.dataset.gid)
}

function onTabHover(e) {
  const b = e.target.closest('.tab')
  if (!b || !b.dataset.gid || b.classList.contains('tab-add') || !data.settings.hoverGroups) return
  clearTimeout(hoverTimer)
  hoverTimer = setTimeout(() => {
    if (b.dataset.gid !== data.activeGroup) switchGroup(b.dataset.gid)
  }, 100)
}

function onTabLeave(e) {
  clearTimeout(hoverTimer)
}

function switchGroup(gid) {
  if (gid === data.activeGroup) return
  data.activeGroup = gid
  save()
  document.getElementById('tabs').querySelectorAll('.tab[data-gid]').forEach(b => {
    b.classList.toggle('active', b.dataset.gid === gid)
  })
  moveGlow(gid)
  renderGrid()
}

function renderGrid() {
  const el = document.getElementById('grid')
  const tiles = data.tiles.filter(t => t.group === data.activeGroup)
  const hint = document.getElementById('empty-hint')

  if (!tiles.length) {
    hint.classList.remove('hidden')
    el.innerHTML = renderAddTileBtn()
  } else {
    hint.classList.add('hidden')
    el.innerHTML = tiles.map((t, i) => tileHTML(t, i)).join('') + renderAddTileBtn()
  }

  el.querySelectorAll('.add-tile-btn').forEach(b => {
    b.addEventListener('click', () => openTileModal(null))
  })

  if (!tiles.length) return

  let dragTid = null
  el.querySelectorAll('.tile[draggable]').forEach(a => {
    a.addEventListener('dragstart', e => {
      dragTid = a.dataset.tid
      a.classList.add('dragging')
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', a.dataset.tid)
    })
    a.addEventListener('dragend', () => {
      a.classList.remove('dragging')
      dragTid = null
    })
    a.querySelector('.x').addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation()
      deleteTile(a.dataset.tid)
    })
  })

  el.addEventListener('dragover', e => e.preventDefault())
  el.addEventListener('drop', e => {
    e.preventDefault()
    if (!dragTid) return
    const target = e.target.closest('.tile')
    if (!target || target.dataset.tid === dragTid) return
    const fromIdx = data.tiles.findIndex(t => t.id === dragTid)
    const toIdx = data.tiles.findIndex(t => t.id === target.dataset.tid)
    if (fromIdx === -1 || toIdx === -1) return
    const [moved] = data.tiles.splice(fromIdx, 1)
    const newTo = data.tiles.findIndex(t => t.id === target.dataset.tid)
    data.tiles.splice(newTo, 0, moved)
    save()
    renderAll()
  })
}

function tileHTML(t, i = 0) {
  const ico = t.icon
    ? `<img src="${esc(t.icon)}" alt="">`
    : t.title.charAt(0).toUpperCase()
  const icoStyle = t.transparent ? 'color:inherit;background:transparent' : `background:${t.color || '#e8eaf6'};color:${textColor(t.color)}`
  return `
    <a href="${esc(t.url)}" class="tile" draggable="true" data-tid="${t.id}" style="--i:${i}">
      <div class="ico" style="${icoStyle}">${ico}</div>
      <span class="name">${esc(t.title)}</span>
      <button class="x" data-tid="${t.id}" title="Удалить">✕</button>
    </a>
  `
}

function appendTileDOM(t) {
  const el = document.getElementById('grid')
  const hint = document.getElementById('empty-hint')
  hint.classList.add('hidden')

  const tmp = document.createElement('div')
  tmp.innerHTML = tileHTML(t, el.querySelectorAll('.tile').length)
  const node = tmp.firstElementChild

  const addBtn = el.querySelector('.add-tile-btn')
  if (addBtn) el.insertBefore(node, addBtn)
  else el.appendChild(node)

  node.querySelector('.x').addEventListener('click', e => {
    e.preventDefault(); e.stopPropagation()
    deleteTile(t.id)
  })

  if (el.querySelector('.tile') && !addBtn) {
  }
}

function cleanupGrid() {
  const el = document.getElementById('grid')
  const tiles = data.tiles.filter(t => t.group === data.activeGroup)
  const hint = document.getElementById('empty-hint')
  if (!tiles.length) {
    hint.classList.remove('hidden')
    el.innerHTML = renderAddTileBtn()
    el.querySelector('.add-tile-btn').addEventListener('click', () => openTileModal(null))
  }
}

function renderAddTileBtn() {
  return `
    <div class="add-tile-btn">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      <span>Добавить</span>
    </div>
  `
}

// активный фон (одна картинка или текущий кадр карусели)
function getActiveBg() {
  const s = data.settings
  const isCarousel = s.bgMode === 'carousel' && Array.isArray(s.bgCarousel) && s.bgCarousel.length > 0
  if (isCarousel) {
    const activeItem = s.bgCarousel[(s.carouselIndex || 0) % s.bgCarousel.length]
    return (activeItem && activeItem.dataUrl) || activeItem || ''
  }
  return s.bgData || ''
}

// часы
function renderClock() {
  const wrap = document.querySelector('.clock-wrap')
  wrap.style.display = data.settings.clock ? '' : 'none'
  if (!data.settings.clock) return

  const now = new Date()
  const h = String(now.getHours()).padStart(2, '0')
  const m = String(now.getMinutes()).padStart(2, '0')
  document.getElementById('clock').textContent = h + ':' + m
  const timeStr = h + ':' + m

  const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
  const days = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб']
  const dateStr = days[now.getDay()] + ', ' + now.getDate() + ' ' + months[now.getMonth()]
  document.getElementById('date').textContent = dateStr

  document.body.classList.forEach(c => { if (c.startsWith('clock-')) document.body.classList.remove(c) })
  if (data.settings.clockStyle && data.settings.clockStyle !== 'default') {
    document.body.classList.add('clock-' + data.settings.clockStyle)
  }
  document.body.classList.remove('clockwhite', 'clockdark')
  if (data.settings.clockColor === 'white') document.body.classList.add('clockwhite')
  else if (data.settings.clockColor === 'dark') document.body.classList.add('clockdark')

  if (data.settings.clockStyle === 'glass') drawClockCanvas(timeStr, dateStr)
}

// рисует часы «под стекло»: blur живого фона строго внутри букв.
// Размер адаптивный: подстраивается под ширину вёрстки (≤620) и DPI экрана.
function drawClockCanvas(timeStr, dateStr) {
  const canvas = document.getElementById('clock-canvas')
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // реальная ширина в CSS-пикселях (100% от .center-col, но не больше 620)
  let cssW = canvas.clientWidth
  if (!cssW) {
    const col = canvas.closest('.center-col')
    cssW = (col && col.clientWidth) || (canvas.parentElement && canvas.parentElement.clientWidth) || 0
  }
  cssW = Math.max(180, Math.min(620, Math.round(cssW || 520)))

  const k = cssW / 620                       // коэффициент масштаба от базовых 620×180
  const cssH = Math.round(180 * k)
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1))

  // внутреннее разрешение с учётом DPI; дальше рисуем в CSS-пикселях
  canvas.width = Math.round(cssW * dpr)
  canvas.height = Math.round(cssH * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const W = cssW, H = cssH
  const timeFont = Math.max(20, Math.round(92 * k))
  const dateFont = Math.max(10, Math.round(30 * k))
  const timeY = H / 2 - 10 * k
  const dateY = H / 2 + 70 * k
  const timeFontCss = '700 ' + timeFont + 'px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif'
  const dateFontCss = '600 ' + dateFont + 'px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'

  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = getActiveBg() || ''

  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    // фоновая картинка по центру, cover
    const bg = img.complete && img.naturalWidth ? img : null

    // 1) размытая версия фона (как у плашек)
    ctx.filter = 'blur(' + Math.max(6, Math.round(24 * k)) + 'px) saturate(1.8) brightness(1.02)'
    if (bg) {
      const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight)
      const dw = bg.naturalWidth * s, dh = bg.naturalHeight * s
      ctx.drawImage(bg, (W - dw) / 2, (H - dh) / 2, dw, dh)
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.35)'
      ctx.fillRect(0, 0, W, H)
    }

    // 2) вырезаем из размытого слоя буквы
    ctx.globalCompositeOperation = 'source-in'
    ctx.filter = 'none'
    ctx.fillStyle = '#fff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = timeFontCss
    ctx.fillText(timeStr, W / 2, timeY)
    ctx.font = dateFontCss
    ctx.fillText(dateStr.toUpperCase(), W / 2, dateY)

    // 3) сброс
    ctx.globalCompositeOperation = 'source-over'

    // 4) светлая кромка букв (фаска стекла)
    ctx.filter = 'none'
    ctx.lineWidth = Math.max(1, 2 * k)
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.font = timeFontCss
    ctx.strokeText(timeStr, W / 2, timeY)
  }

  if (img.complete && img.naturalWidth) { draw(); return }
  img.onload = draw
  img.onerror = draw
  if (!img.src) setTimeout(draw, 0)
}

// перерисовка адаптивных часов при изменении размера окна
let clockResizeTimer = null
window.addEventListener('resize', () => {
  updateDockMode()
  if (!data.settings.clock || data.settings.clockStyle !== 'glass') return
  clearTimeout(clockResizeTimer)
  clockResizeTimer = setTimeout(() => renderClock(), 120)
})

// Адаптив виджетов: на узком окне fixed-виджеты наезжают на плитки,
// поэтому включаем док-режим и переносим их в поток под контентом.
// Сохранённые вручную позиции при этом не теряются — они снова применятся
// на широком экране, когда dock-mode выключится.
const DOCK_BREAKPOINT = 1500

function updateDockMode() {
  if (typeof data === 'undefined' || !data) return
  const dock = window.innerWidth < DOCK_BREAKPOINT
  document.body.classList.toggle('dock-mode', dock)
}

// поиск
function renderSearch() {
  const wrap = document.getElementById('search-wrap')
  wrap.style.display = data.settings.search ? '' : 'none'
}

document.getElementById('search-form').addEventListener('submit', e => {
  e.preventDefault()
  const q = document.getElementById('search-input').value.trim()
  if (q) window.location.href = 'https://google.com/search?q=' + encodeURIComponent(q)
})

// Google Suggest
document.getElementById('search-input').addEventListener('input', function () {
  const q = this.value.trim()
  const box = document.getElementById('suggestions')
  if (q.length < 2) { box.classList.add('hidden'); return }

  try {
    fetch('https://www.google.com/complete/search?client=chrome&q=' + encodeURIComponent(q))
      .then(r => r.json())
      .then(data => {
        box.innerHTML = (data[1] || []).map(s => {
          const safeUrl = s ? encodeURIComponent(s) : ''
          return `<div><img src="https://www.google.com/s2/favicons?sz=16&domain=${safeUrl}" loading="lazy">${esc(s || '')}</div>`
        }).join('')
        box.querySelectorAll('div').forEach(d => {
          d.addEventListener('click', () => {
            document.getElementById('search-input').value = d.textContent.trim()
            document.getElementById('search-form').dispatchEvent(new Event('submit'))
          })
        })
        box.classList.remove('hidden')
      })
      .catch(() => {})
  } catch (e) {}
})

document.addEventListener('click', e => {
  if (!e.target.closest('.search-wrap')) {
    document.getElementById('suggestions').classList.add('hidden')
  }
})

// Google Lens
const lensMenu = document.getElementById('lens-menu')

const btnLens = document.getElementById('btn-lens')
const lensFileBtn = document.getElementById('lens-file')
const lensUrlBtn = document.getElementById('lens-url')

if (lensMenu && btnLens) {
  btnLens.addEventListener('click', e => {
    e.stopPropagation()
    lensMenu.classList.toggle('hidden')
  })
}

document.addEventListener('click', e => {
  if (lensMenu && !e.target.closest('.search-wrap')) lensMenu.classList.add('hidden')
})

// TODO: загрузка из файла, пока открывается только форма гугла, если загружать напрямую - exception windows.open  
if (lensFileBtn) {
  lensFileBtn.addEventListener('click', () => {
    lensMenu.classList.add('hidden')
    const url = 'https://www.google.com/imghp'
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      chrome.runtime.sendMessage({ type: 'lensOpenUrl', url })
    } else {
      window.open(url, '_blank')
    }
  })
}

// поиск по URL картинки
if (lensUrlBtn) {
  lensUrlBtn.addEventListener('click', () => {
    lensMenu.classList.add('hidden')
    askText('Ссылка на изображение', 'https://', { multiline: false, placeholder: 'https://…' }).then(u => {
      if (!u || !u.trim()) return
      const url = 'https://www.google.com/searchbyimage?image_url=' + encodeURIComponent(u.trim())
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.sendMessage({ type: 'lensOpenUrl', url })
      } else {
        window.open(url, '_blank')
      }
    })
  })
}

// CRUD
function addTile(title, url, icon, color, group, transparent) {
  const tile = { id: uid(), title, url, icon: icon || '', color: color || '#e8eaf6', transparent: true, group }
  data.tiles.push(tile)
  save()
  if (group === data.activeGroup) appendTileDOM(tile)
  else renderGrid()
}

function updateTile(id, title, url, icon, color, transparent) {
  const t = data.tiles.find(t => t.id === id)
  if (!t) return
  t.title = title; t.url = url; t.icon = icon || ''; t.color = color || '#e8eaf6'; t.transparent = !!transparent
  save()
  const el = document.querySelector(`.tile[data-tid="${id}"]`)
  if (el) {
    el.href = esc(url)
    el.querySelector('.name').textContent = title
    const ico = el.querySelector('.ico')
    if (icon) { ico.innerHTML = `<img src="${esc(icon)}" alt="">`; ico.style.cssText = '' }
    else { ico.innerHTML = title.charAt(0).toUpperCase(); ico.style.cssText = t.transparent ? 'color:inherit;background:transparent' : `background:${color || '#e8eaf6'};color:${textColor(color)}` }
  }
}

function deleteTile(id) {
  data.tiles = data.tiles.filter(t => t.id !== id)
  save()
  const el = document.querySelector(`.tile[data-tid="${id}"]`)
  if (el) { el.remove(); cleanupGrid() }
}

function addGroup(name, color) {
  const id = uid()
  data.groups.push({ id, name, color: color || '#007aff' })
  data.activeGroup = id
  save(); renderAll()
}

function updateGroup(id, name, color) {
  const g = data.groups.find(g => g.id === id)
  if (!g) return
  g.name = name; g.color = color || '#007aff'
  save(); renderAll()
}

function deleteGroup(id) {
  if (data.groups.length <= 1) { toast('Нельзя удалить последнюю группу'); return }
  data.groups = data.groups.filter(g => g.id !== id)
  const first = data.groups[0].id
  data.tiles.forEach(t => { if (t.group === id) t.group = first })
  data.activeGroup = first
  save(); renderAll()
}

function moveGroup(from, to) {
  const [g] = data.groups.splice(from, 1)
  data.groups.splice(to, 0, g)
  save(); renderAll()
}

// модалка плитки
const modalTile = document.getElementById('modal-tile')

function openTileModal(tile) {
  editingTileId = tile ? tile.id : null
  document.getElementById('tile-modal-title').textContent = tile ? 'Редактировать' : 'Новая плитка'
  document.getElementById('tile-delete').classList.toggle('hidden', !tile)
  document.getElementById('f-title').value = tile ? tile.title : ''
  document.getElementById('f-url').value = tile ? tile.url : ''
  document.getElementById('f-color').value = tile ? tile.color : '#e8eaf6'
  document.getElementById('f-group').value = tile ? tile.group : data.activeGroup
  document.getElementById('f-favicon').checked = tile ? !tile.icon : data.settings.autoFavicon
  document.getElementById('f-noiconbg').checked = tile ? !!tile.transparent : true
  buildIconPicker(tile ? tile.icon : '')
  syncSwatches()
  modalTile.classList.remove('hidden')
  document.getElementById('f-title').focus()
}

// выбор иконки из набора
const ICON_PRESETS = [
  { name: 'Google', url: 'https://www.google.com/s2/favicons?sz=64&domain=google.com' },
  { name: 'YouTube', url: 'https://www.google.com/s2/favicons?sz=64&domain=youtube.com' },
  { name: 'GitHub', url: 'https://www.google.com/s2/favicons?sz=64&domain=github.com' },
  { name: 'Gmail', url: 'https://www.google.com/s2/favicons?sz=64&domain=gmail.com' },
  { name: 'Telegram', url: 'https://www.google.com/s2/favicons?sz=64&domain=telegram.org' },
  { name: 'VK', url: 'https://www.google.com/s2/favicons?sz=64&domain=vk.com' },
  { name: 'X', url: 'https://www.google.com/s2/favicons?sz=64&domain=x.com' },
  { name: 'Wikipedia', url: 'https://www.google.com/s2/favicons?sz=64&domain=wikipedia.org' },
]

function addUserIcon(dataUrl) {
  if (data.userIcons.some(i => i.dataUrl === dataUrl)) return
  data.userIcons.push({ dataUrl })
  // лимит — последние 20 иконок
  if (data.userIcons.length > 20) data.userIcons.splice(0, data.userIcons.length - 20)
  save()
}

function removeUserIcon(dataUrl) {
  data.userIcons = data.userIcons.filter(i => i.dataUrl !== dataUrl)
  save()
  const picker = document.getElementById('icon-picker')
  if (picker._val && picker._val() === dataUrl) picker._valReset()
}

function buildIconPicker(current) {
  const box = document.getElementById('icon-picker')
  box.innerHTML = ''
  let val = current
  updateIconClearBtn()

  // пользовательские иконки (крестик виден всегда)
  data.userIcons.forEach(u => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'icon-opt' + (u.dataUrl === current ? ' active' : '')
    const img = document.createElement('img'); img.src = u.dataUrl; img.loading = 'lazy'
    b.appendChild(img)
    const x = document.createElement('span'); x.className = 'icon-del icon-del-visible'
    x.textContent = '✕'
    x.addEventListener('click', ev => { ev.stopPropagation(); removeUserIcon(u.dataUrl); b.remove(); updateIconClearBtn() })
    b.appendChild(x)
    b.addEventListener('click', () => {
      box.querySelectorAll('.icon-opt').forEach(el => el.classList.remove('active'))
      b.classList.add('active')
      document.getElementById('f-favicon').checked = false
      val = u.dataUrl
    })
    box.appendChild(b)
  })

  // разделитель если есть и пользовательские, и пресеты
  if (data.userIcons.length && ICON_PRESETS.length) {
    const sep = document.createElement('div'); sep.className = 'icon-sep'
    box.appendChild(sep)
  }

  // пресеты
  ICON_PRESETS.forEach(p => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'icon-opt' + (p.url === current ? ' active' : '')
    b.title = p.name
    const img = document.createElement('img'); img.src = p.url; img.loading = 'lazy'
    img.onerror = () => { b.style.display = 'none' }
    b.appendChild(img)
    b.addEventListener('click', () => {
      box.querySelectorAll('.icon-opt').forEach(el => el.classList.remove('active'))
      b.classList.add('active')
      document.getElementById('f-favicon').checked = false
      val = p.url
    })
    box.appendChild(b)
  })

  box._val = () => val
  box._valReset = () => { val = ''; box.querySelectorAll('.icon-opt').forEach(el => el.classList.remove('active')) }
}

// добавление иконки по ссылке
document.getElementById('btn-icon-url').addEventListener('click', () => {
  askText('Ссылка на изображение (иконка)', 'https://', { multiline: false, placeholder: 'https://…' }).then(u => {
    if (!u || !u.trim()) return
    const url = u.trim()
    addUserIcon(url)
    buildIconPicker(url)
  })
})

// добавление иконки из файла
document.getElementById('icon-file-input').addEventListener('change', function () {
  const file = this.files[0]
  this.value = ''
  if (!file) return
  const reader = new FileReader()
  reader.onload = function (e) {
    const dataUrl = e.target.result
    addUserIcon(dataUrl)
    buildIconPicker(dataUrl)
  }
  reader.readAsDataURL(file)
})

// очистка всех загруженных иконок
document.getElementById('btn-icon-clear').addEventListener('click', () => {
  if (!data.userIcons.length) return
  askConfirm('Удалить все загруженные иконки?', 'Это действие нельзя отменить.', 'Удалить').then(ok => {
    if (!ok) return
    data.userIcons = []
    save()
    buildIconPicker('')
    toast('Иконки удалены')
  })
})

// показываем/скрываем кнопку «Очистить» в зависимости от наличия иконок
function updateIconClearBtn() {
  const btn = document.getElementById('btn-icon-clear')
  if (btn) btn.classList.toggle('hidden', !data.userIcons.length)
}

// красивый выбор цвета — кружок + hex-подпись синхронизируются с input
const SWATCH_PAIRS = [
  ['f-color', 'f-color-circle', 'f-color-hex'],
  ['g-color', 'g-color-circle', 'g-color-hex'],
]

function syncSwatches() {
  SWATCH_PAIRS.forEach(([inputId, circleId, hexId]) => {
    const input = document.getElementById(inputId)
    const circle = document.getElementById(circleId)
    const hex = document.getElementById(hexId)
    if (!input || !circle || !hex) return
    const v = input.value
    circle.style.background = v
    hex.textContent = v
  })
}

SWATCH_PAIRS.forEach(([inputId, circleId, hexId]) => {
  const input = document.getElementById(inputId)
  const circle = document.getElementById(circleId)
  if (!input || !circle) return
  input.addEventListener('input', syncSwatches)
  circle.addEventListener('click', () => input.click())
})
syncSwatches()

document.getElementById('tile-form').addEventListener('submit', e => {
  e.preventDefault()
  let title = document.getElementById('f-title').value.trim()
  let url = document.getElementById('f-url').value.trim()
  const color = document.getElementById('f-color').value
  const group = document.getElementById('f-group').value || data.activeGroup
  const autoFav = document.getElementById('f-favicon').checked
  const transparent = document.getElementById('f-noiconbg').checked
  if (!title || !url) return
  if (!url.startsWith('http://') && !url.startsWith('https://')) url = 'https://' + url
  let icon = ''
  if (autoFav) {
    icon = 'https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(url)
  } else {
    const picker = document.getElementById('icon-picker')
    icon = picker._val ? picker._val() : ''
  }
  if (editingTileId) updateTile(editingTileId, title, url, icon, color, transparent)
  else addTile(title, url, icon, color, group, transparent)
  modalTile.classList.add('hidden')
})

document.addEventListener('dblclick', e => {
  const tile = e.target.closest('.tile')
  if (!tile) return
  e.preventDefault()
  const t = data.tiles.find(t => t.id === tile.dataset.tid)
  if (t) openTileModal(t)
})

document.getElementById('tile-delete').addEventListener('click', () => {
  if (editingTileId) deleteTile(editingTileId)
  modalTile.classList.add('hidden')
})

// модалка группы
const modalGroup = document.getElementById('modal-group')

function openGroupModal(group) {
  editingGroupId = group ? group.id : null
  document.getElementById('group-modal-title').textContent = group ? 'Редактировать группу' : 'Новая группа'
  document.getElementById('group-delete').classList.toggle('hidden', !group)
  document.getElementById('g-name').value = group ? group.name : ''
  document.getElementById('g-color').value = group ? group.color : '#007aff'
  syncSwatches()
  modalGroup.classList.remove('hidden')
  document.getElementById('g-name').focus()
}

document.getElementById('group-form').addEventListener('submit', e => {
  e.preventDefault()
  const name = document.getElementById('g-name').value.trim()
  const color = document.getElementById('g-color').value
  if (!name) return
  if (editingGroupId) updateGroup(editingGroupId, name, color)
  else addGroup(name, color)
  modalGroup.classList.add('hidden')
})

document.addEventListener('dblclick', e => {
  const tab = e.target.closest('.tab')
  if (!tab || !tab.dataset.gid) return
  const g = data.groups.find(g => g.id === tab.dataset.gid)
  if (!g) return
  openGroupModal(g)
})

document.getElementById('group-delete').addEventListener('click', () => {
  if (editingGroupId) deleteGroup(editingGroupId)
  modalGroup.classList.add('hidden')
})

// настройки
const modalSettings = document.getElementById('modal-settings')

document.getElementById('btn-settings').addEventListener('click', () => {
  document.getElementById('s-clock').checked = data.settings.clock
  document.getElementById('s-search').checked = data.settings.search
  document.getElementById('s-favicon').checked = data.settings.autoFavicon
  document.getElementById('s-hovergroups').checked = data.settings.hoverGroups
  document.getElementById('s-calendar').checked = !!data.settings.calendar
  document.getElementById('s-stocks').checked = !!data.settings.stocks
  document.getElementById('s-notes').checked = !!data.settings.notes
  document.getElementById('s-todo').checked = !!data.settings.todo
  const sizeSel = document.getElementById('s-widgetsize')
  if (sizeSel) sizeSel.value = data.settings.widgetSize || 'sm'
  const tickInput = document.getElementById('s-stocktickers')
  if (tickInput) tickInput.value = data.settings.stockTickers || ''
  const calInput = document.getElementById('s-calclientid')
  if (calInput) calInput.value = data.settings.calClientId || ''
  updateCalStatus()
  // темы
  document.querySelectorAll('.theme-btn[data-theme]').forEach(b => {
    b.classList.toggle('active', b.dataset.theme === data.settings.theme)
  })
  // акцентный цвет
  const curAccent = data.settings.accentColor || '#007aff'
  document.querySelectorAll('.accent-picker').forEach(b => {
    b.classList.toggle('active', b.dataset.accent === curAccent)
  })
  document.getElementById('s-accent').value = curAccent
  // стиль часов
  document.querySelectorAll('.theme-btn[data-clock]').forEach(b => {
    b.classList.toggle('active', b.dataset.clock === data.settings.clockStyle)
  })
  // цвет часов
  document.querySelectorAll('.theme-btn[data-clockcolor]').forEach(b => {
    b.classList.toggle('active', b.dataset.clockcolor === data.settings.clockColor)
  })
  // цвет текста
  document.querySelectorAll('[data-text]').forEach(b => {
    b.classList.toggle('active', b.dataset.text === data.settings.textColor)
  })
  if (data.settings.textColor && data.settings.textColor.startsWith('#')) {
    document.getElementById('s-textcolor').value = data.settings.textColor
  }
  // режим фона
  document.querySelectorAll('.bg-fit-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.fit === (data.settings.bgFit || 'cover'))
  })
  // режим фона: одна картинка / карусель
  document.querySelectorAll('[data-bgmode]').forEach(b => {
    b.classList.toggle('active', b.dataset.bgmode === (data.settings.bgMode || 'single'))
  })
  updateBgModeBlocks()
  // карусель
  document.querySelectorAll('[data-carinterval]').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.carinterval) === (data.settings.carouselIntervalSec || 60))
  })
  updateCarouselMeta()
  // превью фона
  updateBgPreview()
  syncColorFields()
  modalSettings.classList.remove('hidden')
})

// обновляет подписи hex у круглых свотчей цвета
function syncColorFields() {
  const pairs = [['s-accent', 's-accent-hex'], ['s-textcolor', 's-textcolor-hex']]
  pairs.forEach(([inputId, labelId]) => {
    const inp = document.getElementById(inputId)
    const lab = document.getElementById(labelId)
    if (inp && lab) lab.textContent = inp.value
  })
}

function updateBgModeBlocks() {
  const isCarousel = data.settings.bgMode === 'carousel'
  const single = document.getElementById('bg-single-block')
  const car = document.getElementById('carousel-settings')
  if (single) single.style.display = isCarousel ? 'none' : ''
  if (car) car.style.display = isCarousel ? '' : 'none'
}

function updateCarouselMeta() {
  const meta = document.getElementById('carousel-meta')
  const count = document.getElementById('carousel-count')
  const clearBtn = document.getElementById('s-carousel-clear')
  const list = data.settings.bgCarousel || []
  if (meta) {
    meta.textContent = list.length
      ? (data.settings.carouselIndex || 0) + 1 + ' / ' + list.length
      : 'Папка ещё не выбрана'
  }
  if (count) count.textContent = list.length ? 'Всего обоев: ' + list.length : ''
  if (clearBtn) clearBtn.disabled = !list.length
}

// выбор темы
document.querySelectorAll('.theme-btn[data-theme]').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.theme-btn[data-theme]').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.theme = b.dataset.theme
    save()
    applySettings()
  })
})

// акцентный цвет — пресеты
document.querySelectorAll('.accent-picker').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.accent-picker').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    const c = b.dataset.accent
    data.settings.accentColor = c
    document.getElementById('s-accent').value = c
    syncColorFields()
    save()
    applySettings()
  })
})
// акцентный цвет — свой
document.getElementById('s-accent').addEventListener('input', function () {
  document.querySelectorAll('.accent-picker').forEach(bb => bb.classList.remove('active'))
  data.settings.accentColor = this.value
  syncColorFields()
  save()
  applySettings()
})

// стиль часов
document.querySelectorAll('.theme-btn[data-clock]').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.theme-btn[data-clock]').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.clockStyle = b.dataset.clock
    save()
    renderClock()
  })
})

// цвет часов
document.querySelectorAll('.theme-btn[data-clockcolor]').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.theme-btn[data-clockcolor]').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.clockColor = b.dataset.clockcolor
    save()
    renderClock()
  })
})

// загрузка картинки из файла
document.getElementById('s-bgfile').addEventListener('change', function () {
  const file = this.files[0]
  if (!file) return
  loadImageAsDataUrl(file, 'bg')
})

// сжатие изображения в dataUrl (jpeg до 4K, качество 0.92 — маленькие как есть)
function compressImageToDataUrl(img) {
  const maxW = 3840
  let w = img.naturalWidth, h = img.naturalHeight
  if (w > maxW) { h = Math.round(h * maxW / w); w = maxW }
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  c.getContext('2d').drawImage(img, 0, 0, w, h)
  return c.toDataURL('image/jpeg', 0.92)
}

function loadImageAsDataUrl(file, kind, onDone, onError) {
  const reader = new FileReader()
  reader.onload = function (e) {
    const img = new Image()
    img.onload = function () {
      try {
        const dataUrl = compressImageToDataUrl(img)
        if (kind === 'bg') {
          data.settings.bgData = dataUrl
          data.settings.bgMode = 'single'
          updateBgPreview()
          save()
          applySettings()
        } else if (kind === 'carousel' && onDone) {
          onDone(dataUrl)
        }
      } catch (err) {
        if (onError) onError()
      }
    }
    img.onerror = function () { if (onError) onError() }
    img.src = e.target.result
  }
  reader.onerror = function () { if (onError) onError() }
  reader.readAsDataURL(file)
}

// выбор папки с обоями (карусель)
document.getElementById('s-bgfolder').addEventListener('change', function () {
  const files = Array.from(this.files || [])
  this.value = ''
  if (!files.length) return
  // только изображения, отсортированные по имени
  const imgs = files.filter(f => /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name))
  if (!imgs.length) { toast('В папке нет изображений'); return }
  imgs.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  // очищаем прошлую карусель
  data.settings.bgCarousel = []
  data.settings.carouselIndex = 0
  data.settings.bgMode = 'single'
  let processed = 0
  const total = imgs.length
  let done = 0
  imgs.forEach((f) => {
    loadImageAsDataUrl(
      f,
      'carousel',
      (dataUrl) => {
        data.settings.bgCarousel.push({ dataUrl, name: f.name })
        done++
        finishIfReady()
      },
      () => {
        finishIfReady()
      }
    )
  })

  function finishIfReady() {
    processed++
    if (processed < total) return
    const list = data.settings.bgCarousel
    if (!list.length) {
      data.settings.bgMode = 'single'
      toast('Не удалось загрузить обои из папки')
      return
    }
    data.settings.bgMode = 'carousel'
    save()
    applySettings()
    updateCarouselMeta()
    toast('Загружено обоев: ' + list.length + (list.length === total ? '' : ' (пропущено ' + (total - list.length) + ')'))
  }
})

// очистка карусели
document.getElementById('s-carousel-clear').addEventListener('click', () => {
  data.settings.bgCarousel = []
  data.settings.carouselIndex = 0
  data.settings.bgMode = 'single'
  save()
  applySettings()
  updateCarouselMeta()
  toast('Карусель очищена')
})

// смена интервала карусели
document.querySelectorAll('[data-carinterval]').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-carinterval]').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.carouselIntervalSec = Number(b.dataset.carinterval)
    save()
    restartCarouselTimer()
    toast('Интервал смены: ' + b.textContent.trim())
  })
})

// режим фона: одна картинка / карусель
document.querySelectorAll('[data-bgmode]').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-bgmode]').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.bgMode = b.dataset.bgmode
    save()
    applySettings()
    updateBgModeBlocks()
    restartCarouselTimer()
  })
})

// кнопка «следующие обои»
document.getElementById('carousel-fab').addEventListener('click', () => {
  nextCarouselWallpaper()
})

function nextCarouselWallpaper() {
  const list = data.settings.bgCarousel || []
  if (!list.length || data.settings.bgMode !== 'carousel') return
  data.settings.carouselIndex = ((data.settings.carouselIndex || 0) + 1) % list.length
  save()
  applySettings()
}

let carouselTimer = null
function restartCarouselTimer() {
  if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null }
  if (data.settings.bgMode !== 'carousel' || !(data.settings.bgCarousel || []).length) return
  const sec = Math.max(5, data.settings.carouselIntervalSec || 60) * 1000
  carouselTimer = setInterval(() => nextCarouselWallpaper(), sec)
}

// режим растяжения фона
document.querySelectorAll('.bg-fit-btn').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.bg-fit-btn').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.bgFit = b.dataset.fit
    save()
    applySettings()
  })
})

// цвет текста — пресеты
document.querySelectorAll('[data-text]').forEach(b => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-text]').forEach(bb => bb.classList.remove('active'))
    b.classList.add('active')
    data.settings.textColor = b.dataset.text
    save()
    applySettings()
  })
})
// цвет текста — свой
document.getElementById('s-textcolor').addEventListener('input', function () {
  document.querySelectorAll('[data-text]').forEach(bb => bb.classList.remove('active'))
  data.settings.textColor = this.value
  save()
  applySettings()
})

document.getElementById('s-bgclear').addEventListener('click', () => {
  data.settings.bgData = ''
  updateBgPreview()
  save()
  applySettings()
})

function updateBgPreview() {
  const preview = document.getElementById('bg-preview')
  const clearBtn = document.getElementById('s-bgclear')
  if (data.settings.bgData) {
    preview.style.backgroundImage = `url(${data.settings.bgData})`
    preview.classList.remove('hidden')
    clearBtn.classList.remove('hidden')
  } else {
    preview.classList.add('hidden')
    clearBtn.classList.add('hidden')
  }
}

// чекбоксы
document.getElementById('s-clock').addEventListener('change', () => {
  data.settings.clock = document.getElementById('s-clock').checked
  save(); renderAll()
})
document.getElementById('s-search').addEventListener('change', () => {
  data.settings.search = document.getElementById('s-search').checked
  save(); renderAll()
})
document.getElementById('s-favicon').addEventListener('change', () => {
  data.settings.autoFavicon = document.getElementById('s-favicon').checked
  save()
})
document.getElementById('s-hovergroups').addEventListener('change', () => {
  data.settings.hoverGroups = document.getElementById('s-hovergroups').checked
  save()
  renderAll()
})

// ---- Google Календарь ----
document.getElementById('s-calendar').addEventListener('change', () => {
  data.settings.calendar = document.getElementById('s-calendar').checked
  save()
  renderAll()
  if (data.settings.calendar) refreshCalendar(true)
})

document.getElementById('s-calclientid').addEventListener('input', function () {
  data.settings.calClientId = this.value.trim()
  save()
})

document.getElementById('s-calconnect').addEventListener('click', async () => {
  const id = (document.getElementById('s-calclientid').value || '').trim()
  if (!id || !/\.apps\.googleusercontent\.com$/.test(id)) {
    toast('Введи корректный Client ID, заканчивающийся на .apps.googleusercontent.com')
    return
  }
  data.settings.calClientId = id
  save()
  await connectCalendar()
})

document.getElementById('s-callocout').addEventListener('click', () => {
  disconnectCalendar()
})

document.getElementById('cal-refresh').addEventListener('click', () => refreshCalendar(true))

// открыть модалку нового события
document.getElementById('cal-add').addEventListener('click', () => {
  if (!data.settings.calendar) return
  editingEventId = null
  document.getElementById('event-modal-title').textContent = 'Новое событие'
  document.getElementById('event-submit-btn').textContent = 'Создать'
  document.getElementById('event-delete').classList.add('hidden')
  const d = new Date()
  const pad = n => String(n).padStart(2, '0')
  document.getElementById('ev-date').value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  document.getElementById('ev-time').value = pad(d.getHours()) + ':' + pad(d.getMinutes())
  document.getElementById('ev-allday').checked = false
  document.getElementById('ev-title').value = ''
  document.getElementById('ev-desc').value = ''
  document.getElementById('modal-event').classList.remove('hidden')
  document.getElementById('ev-title').focus()
})

// правый клик по событию — меню «Править / Удалить»
document.getElementById('cal-body').addEventListener('contextmenu', (e) => {
  const evEl = e.target.closest('.cal-event[data-eid]')
  hideCtxMenu()
  if (!evEl) return
  e.preventDefault()
  const eid = evEl.dataset.eid
  const ev = calEventsCache.find(x => String(x.id) === String(eid))
  if (!ev) return
  showCtxMenu([
    { label: 'Редактировать', icon: '✎', action: () => openEditEventModal(ev) },
    { divider: true },
    { label: 'Удалить', icon: '✕', danger: true, action: () => deleteCalendarEvent(eid) },
  ], e.clientX, e.clientY)
})

// создание события
async function createCalendarEvent(ev) {
  const token = await getOAuthToken()
  return postCalendarEvent(ev, token)
}

async function postCalendarEvent(ev, token) {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(ev),
  })
  // 403 — обычно застрял токен со старым scope: сбросить и получить новый
  if (res.status === 403) {
    await clearOAuthToken()
    const fresh = await getOAuthToken()
    const retry = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + fresh, 'Content-Type': 'application/json' },
      body: JSON.stringify(ev),
    })
    if (!retry.ok) throw new Error('HTTP ' + retry.status)
    return retry.json()
  }
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.json()
}

document.getElementById('event-form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const title = document.getElementById('ev-title').value.trim()
  const dateStr = document.getElementById('ev-date').value
  const timeStr = document.getElementById('ev-time').value
  const allDay = document.getElementById('ev-allday').checked
  const desc = document.getElementById('ev-desc').value.trim()
  if (!title || !dateStr) { toast('Укажи название и дату'); return }

  const eventObj = buildEventPayload(title, dateStr, timeStr, allDay, desc)

  try {
    if (editingEventId) {
      await updateCalendarEvent(editingEventId, eventObj)
      toast('Событие обновлено')
    } else {
      await createCalendarEvent(eventObj)
      toast('Событие создано')
    }
    document.getElementById('modal-event').classList.add('hidden')
    editingEventId = null
    renderCalendar()
  } catch (err) {
    toast((editingEventId ? 'Не удалось обновить' : 'Не удалось создать') + ': ' + (err.message || 'ошибка'))
  }
})

function buildEventPayload(title, dateStr, timeStr, allDay, desc) {
  if (allDay) {
    return { summary: title, description: desc, start: { date: dateStr }, end: { date: dateStr } }
  }
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Yekaterinburg'
  const startDateTime = dateStr + 'T' + (timeStr || '09:00') + ':00'
  const end = new Date(new Date(startDateTime).getTime() + 60 * 60 * 1000)
  const pad = n => String(n).padStart(2, '0')
  const endStr = end.getFullYear() + '-' + pad(end.getMonth() + 1) + '-' + pad(end.getDate()) + 'T' + pad(end.getHours()) + ':' + pad(end.getMinutes()) + ':00'
  return {
    summary: title,
    description: desc,
    start: { dateTime: startDateTime, timeZone: tz },
    end: { dateTime: endStr, timeZone: tz },
  }
}

// редактирование события (PUT)
async function updateCalendarEvent(eid, ev) {
  const token = await getOAuthToken()
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events/' + encodeURIComponent(eid), {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(ev),
  })
  if (res.status === 403) {
    await clearOAuthToken()
    const fresh = await getOAuthToken()
    const retry = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events/' + encodeURIComponent(eid), {
      method: 'PUT',
      headers: { Authorization: 'Bearer ' + fresh, 'Content-Type': 'application/json' },
      body: JSON.stringify(ev),
    })
    if (!retry.ok) throw new Error('HTTP ' + retry.status)
    return retry.json()
  }
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return res.json()
}

// удаление события (DELETE)
async function deleteCalendarEvent(eid) {
  const ok = await askConfirm('Удалить это событие?', 'Событие будет удалено из Google Календаря.', 'Удалить')
  if (!ok) return
  try {
    const token = await getOAuthToken()
    const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events/' + encodeURIComponent(eid), {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + token },
    })
    if (res.status === 403) {
      await clearOAuthToken()
      const fresh = await getOAuthToken()
      const retry = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events/' + encodeURIComponent(eid), {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + fresh },
      })
      if (!retry.ok && retry.status !== 410) throw new Error('HTTP ' + retry.status)
    } else if (!res.ok && res.status !== 410) {
      throw new Error('HTTP ' + res.status)
    }
    toast('Событие удалено')
    renderCalendar()
  } catch (err) {
    toast('Не удалось удалить: ' + (err.message || 'ошибка'))
  }
}

// заполнение формы значениями события и открытие в режиме правки
function openEditEventModal(ev) {
  if (!ev) return
  editingEventId = ev.id
  document.getElementById('event-modal-title').textContent = 'Редактировать событие'
  document.getElementById('event-submit-btn').textContent = 'Сохранить'
  document.getElementById('event-delete').classList.remove('hidden')
  document.getElementById('ev-title').value = ev.summary || ''
  document.getElementById('ev-desc').value = ev.description || ''
  const isAllDay = !!(ev.start && ev.start.date)
  document.getElementById('ev-allday').checked = isAllDay
  if (isAllDay) {
    document.getElementById('ev-date').value = ev.start.date
    document.getElementById('ev-time').value = ''
  } else {
    const st = new Date(ev.start.dateTime || ev.start.date)
    const pad = n => String(n).padStart(2, '0')
    document.getElementById('ev-date').value = st.getFullYear() + '-' + pad(st.getMonth() + 1) + '-' + pad(st.getDate())
    document.getElementById('ev-time').value = pad(st.getHours()) + ':' + pad(st.getMinutes())
  }
  document.getElementById('modal-event').classList.remove('hidden')
  document.getElementById('ev-title').focus()
}

// кнопка «Удалить» в модалке правки
document.getElementById('event-delete').addEventListener('click', () => {
  if (editingEventId) {
    const eid = editingEventId
    document.getElementById('modal-event').classList.add('hidden')
    editingEventId = null
    deleteCalendarEvent(eid)
  }
})

// универсальное перетаскивание виджета за заголовок
function initWidgetDrag(widgetId, settingsKey, label, lockKey) {
  const widget = document.getElementById(widgetId)
  if (!widget) return
  const handle = widget.querySelector('.cal-header')
  if (!handle || handle._dragInit) return
  handle._dragInit = true

  // применяем сохранённую позицию
  applyWidgetPos(widget, settingsKey)
  // синхронизируем состояние кнопки-замка
  syncWidgetLock(widget, lockKey)

  handle.addEventListener('mousedown', (e) => {
    // не тащим, если виджет заблокирован
    if (lockKey && data.settings[lockKey]) return
    // в док-режиме виджеты стоят в потоке — перетаскивать их по экрану нельзя
    if (document.body.classList.contains('dock-mode')) return
    if (e.target.closest('.cal-refresh') || e.target.closest('.cal-add') || e.target.closest('.widget-lock')) return
    e.preventDefault()
    handle.style.cursor = 'grabbing'
    const rect = widget.getBoundingClientRect()
    const offX = e.clientX - rect.left
    const offY = e.clientY - rect.top

    function onMove(ev) {
      const x = Math.max(4, Math.min(ev.clientX - offX, window.innerWidth - 60))
      const y = Math.max(4, Math.min(ev.clientY - offY, window.innerHeight - 40))
      widget.style.left = x + 'px'
      widget.style.top = y + 'px'
      widget.style.right = 'auto'
    }
    function onUp() {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
      handle.style.cursor = data.settings[lockKey] ? 'default' : 'grab'
      data.settings[settingsKey] = { x: parseInt(widget.style.left), y: parseInt(widget.style.top) }
      save()
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  })

  // двойной клик по заголовку — сброс позиции по умолчанию
  handle.addEventListener('dblclick', () => {
    if (lockKey && data.settings[lockKey]) return
    data.settings[settingsKey] = null
    widget.style.left = ''
    widget.style.top = ''
    widget.style.right = ''
    save()
    if (label) toast('Позиция «' + label + '» сброшена')
  })

  // кнопка-замок: блокирует/разблокирует сдвиг виджета
  const lockBtn = widget.querySelector('.widget-lock')
  if (lockBtn && lockKey) {
    lockBtn.addEventListener('click', () => {
      data.settings[lockKey] = !data.settings[lockKey]
      save()
      syncWidgetLock(widget, lockKey)
      toast(data.settings[lockKey] ? 'Позиция «' + label + '» заблокирована' : 'Позиция «' + label + '» разблокирована')
    })
  }
}

// обновляет иконку замка и курсор (заблокирован / разблокирован)
function syncWidgetLock(widget, lockKey) {
  if (!widget || !lockKey) return
  const locked = !!data.settings[lockKey]
  const btn = widget.querySelector('.widget-lock')
  const handle = widget.querySelector('.cal-header')
  if (btn) {
    btn.textContent = locked ? '🔒' : '🔓'
    btn.title = locked ? 'Разблокировать позицию' : 'Заблокировать позицию'
  }
  if (handle) handle.style.cursor = locked ? 'default' : 'grab'
}

// применять сохранённую позицию к виджету (если задана)
function applyWidgetPos(widget, settingsKey) {
  const p = data.settings[settingsKey]
  if (!widget) return
  if (p) {
    widget.style.left = p.x + 'px'
    widget.style.top = p.y + 'px'
    widget.style.right = 'auto'
  }
}

function updateCalStatus() {
  const status = document.getElementById('s-calstatus')
  if (!status) return
  if (!data.settings.calClientId) status.textContent = clientIdMatchesManifest()
    ? 'Client ID совпадает с манифестом — готово к подключению'
    : 'Укажи Client ID и нажми «Подключить»'
  else status.textContent = 'Отключено'
}

// Client ID может быть задан прямо в manifest.json (oauth2.client_id)
function clientIdMatchesManifest() {
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.getManifest) return false
  try {
    const m = chrome.runtime.getManifest()
    const cid = m && m.oauth2 && m.oauth2.client_id
    return !!cid && cid !== 'ВАШ_CLIENT_ID.apps.googleusercontent.com'
  } catch (e) { return false }
}

function getOAuthToken() {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.identity || !chrome.identity.getAuthToken) {
      reject(new Error('no identity'))
      return
    }
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message))
      else resolve(token)
    })
  })
}

async function connectCalendar() {
  try {
    const token = await getOAuthToken()
    if (token) {
      data.settings.calendar = true
      document.getElementById('s-calendar').checked = true
      save()
      renderAll()
      refreshCalendar(true)
      toast('Календарь подключён')
    }
  } catch (e) {
    toast('Не удалось авторизоваться: ' + (e.message || 'ошибка'))
  }
}

function clearOAuthToken() {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.identity) { resolve(); return }
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      if (chrome.runtime.lastError || !token) { resolve(); return }
      chrome.identity.removeCachedAuthToken({ token }, () => resolve())
    })
  })
}

async function disconnectCalendar() {
  await clearOAuthToken()
  data.settings.calendar = false
  document.getElementById('s-calendar').checked = false
  save()
  renderAll()
  toast('Календарь отключён')
}

// загрузка ближайших событий
async function fetchCalendarEvents() {
  const token = await getOAuthToken()
  const now = new Date()
  const timeMin = now.toISOString()
  const timeMax = new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString()
  const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events?'
    + 'timeMin=' + encodeURIComponent(timeMin)
    + '&timeMax=' + encodeURIComponent(timeMax)
    + '&maxResults=12&singleEvents=true&orderBy=startTime'
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token } })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const json = await res.json()
  return (json.items || []).filter(ev => !(ev.transparency === 'transparent'));
}

// renderCalendar: показывает/скрывает виджет и заливает события
async function renderCalendar() {
  const widget = document.getElementById('calendar-widget')
  const body = document.getElementById('cal-body')
  if (!widget || !body) return
  if (!data.settings.calendar || !data.settings.calClientId && !clientIdMatchesManifest()) {
    widget.classList.add('hidden')
    return
  }
  widget.classList.remove('hidden')
  body.innerHTML = '<span class="cal-empty">Загрузка…</span>'
  try {
    const events = await fetchCalendarEvents()
    renderCalendarBody(body, events)
  } catch (e) {
    body.innerHTML = '<span class="cal-empty">Ошибка загрузки. Проверь подключение.</span>'
  }
}

let calendarTimer = null
function refreshCalendar(manual) {
  if (!data.settings.calendar) return
  if (calendarTimer) { clearTimeout(calendarTimer); calendarTimer = null }
  renderCalendar()
  if (manual) {
    // повторное автообновление через 15 минут
    calendarTimer = setTimeout(() => refreshCalendar(false), 15 * 60 * 1000)
  }
}

// группировка событий по дням + рендер
function renderCalendarBody(body, events) {
  if (!events.length) {
    body.innerHTML = '<span class="cal-empty">Событий нет на ближайшую неделю</span>'
    return
  }
  const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек']
  const days = ['вс','пн','вт','ср','чт','пт','сб']
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const todayStr = now.toDateString()

  let html = ''
  let lastDay = ''
  events.forEach((ev, i) => {
    const start = ev.start && (ev.start.dateTime || ev.start.date)
    if (!start) return
    const isAllDay = !!ev.start.date
    const dt = new Date(start)
    const dayKey = dt.toDateString()
    let timeStr = ''
    if (isAllDay) timeStr = 'весь день'
    else {
      const h = String(dt.getHours()).padStart(2,'0')
      const m = String(dt.getMinutes()).padStart(2,'0')
      timeStr = h + ':' + m
    }
    // заголовок дня
    if (dayKey !== lastDay) {
      const label = dayKey === todayStr
        ? 'Сегодня'
        : days[dt.getDay()] + ', ' + dt.getDate() + ' ' + months[dt.getMonth()]
      html += '<div class="cal-day">' + label + '</div>'
      lastDay = dayKey
    }
    html += '<div class="cal-event" data-eid="' + esc(ev.id || '') + '" title="ПКМ — редактировать"><span class="cal-time">' + timeStr + '</span><span class="cal-ev-title">' + esc(ev.summary || 'Без названия') + '</span></div>'
  })
  body.innerHTML = html || '<span class="cal-empty">Событий нет на ближайшую неделю</span>'
  calEventsCache = events
}

// применение темы + фона
function applySettings() {
  const s = data.settings
  // очищаем всё
  document.body.classList.remove('dark', 'glass', 'hasImage', 'bg-contain', 'bg-stretch', 'textwhite', 'textdark')
  if (s.theme === 'dark') document.body.classList.add('dark')
  else if (s.theme === 'glass') document.body.classList.add('glass')
  // light — ничего не добавляем, это дефолт

  // акцентный цвет
  if (s.accentColor && s.accentColor !== '#007aff') {
    document.body.style.setProperty('--accent', s.accentColor)
    document.body.style.setProperty('--accent-hover', s.accentColor + 'dd')
  } else {
    document.body.style.removeProperty('--accent')
    document.body.style.removeProperty('--accent-hover')
  }

  // цвет текста (переопределяем --text и --text-muted)
  document.body.style.removeProperty('--text')
  document.body.style.removeProperty('--text-muted')
  if (s.textColor === 'white') {
    document.body.classList.add('textwhite')
    document.body.style.setProperty('--text', '#ffffff')
    document.body.style.setProperty('--text-muted', 'rgba(255,255,255,0.7)')
  } else if (s.textColor === 'dark') {
    document.body.classList.add('textdark')
    document.body.style.setProperty('--text', '#1d1d1f')
    document.body.style.setProperty('--text-muted', 'rgba(0,0,0,0.6)')
  } else if (s.textColor && s.textColor.startsWith('#')) {
    document.body.style.setProperty('--text', s.textColor)
  }

  // режим растяжения фона
  if (s.bgFit === 'contain') document.body.classList.add('bg-contain')
  else if (s.bgFit === 'stretch') document.body.classList.add('bg-stretch')

  // фоновая картинка поверх темы
  const isCarousel = s.bgMode === 'carousel' && Array.isArray(s.bgCarousel) && s.bgCarousel.length > 0
  const activeItem = isCarousel
    ? s.bgCarousel[(s.carouselIndex || 0) % s.bgCarousel.length]
    : null
  const activeImg = isCarousel
    ? (activeItem && activeItem.dataUrl) || activeItem || ''
    : s.bgData

  if (activeImg) {
    document.body.classList.add('hasImage')
    document.getElementById('bg-layer').style.backgroundImage = `url(${activeImg})`
  } else {
    document.getElementById('bg-layer').style.backgroundImage = ''
  }

  // кнопка «следующие обои» — только в режиме карусели
  const fab = document.getElementById('carousel-fab')
  if (fab) fab.style.display = isCarousel ? '' : 'none'

  // часы «под стекло» перерисовываются при смене фона
  if (s.clockStyle === 'glass' && s.clock) {
    const now = new Date()
    const hh = String(now.getHours()).padStart(2, '0')
    const mm = String(now.getMinutes()).padStart(2, '0')
    const mons = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек']
    const dys = ['вс','пн','вт','ср','чт','пт','сб']
    const ds = dys[now.getDay()] + ', ' + now.getDate() + ' ' + mons[now.getMonth()]
    drawClockCanvas(hh + ':' + mm, ds)
  }

  // размер виджетов
  applyWidgetSize(s.widgetSize || 'sm')
}

// размер виджетов: sm / md / lg
// вешаем префикс wz- на body, CSS задаёт ширину/макс-высоту по классам
function applyWidgetSize(size) {
  const valid = ['sm', 'md', 'lg'].includes(size) ? size : 'sm'
  document.body.classList.remove('wz-sm', 'wz-md', 'wz-lg')
  document.body.classList.add('wz-' + valid)
}

// ---- Режим редактирования: растягивание виджетов за рамку ----
const WIDGET_IDS = ['calendar-widget', 'stocks-widget', 'notes-widget', 'todo-widget']
// минимальные размеры при растягивании
const WIDGET_MIN = { w: 180, h: 120 }

// применяет сохранённый размер (из data.settings.widgetSizes) к виджету
function applyWidgetSizes() {
  const sizes = data.settings.widgetSizes || {}
  WIDGET_IDS.forEach(id => {
    const w = document.getElementById(id)
    if (!w) return
    const sz = sizes[id]
    if (sz && sz.w && sz.h) {
      w.style.width = sz.w + 'px'
      w.style.height = sz.h + 'px'
      w.style.maxHeight = 'none'
    } else {
      w.style.width = ''
      w.style.height = ''
      w.style.maxHeight = ''
    }
  })
}

// сбрасывает сохранённый размер конкретного виджета
function clearWidgetSize(id) {
  if (!data.settings.widgetSizes) data.settings.widgetSizes = {}
  delete data.settings.widgetSizes[id]
  save()
  applyWidgetSizes()
}

// инициализация ручек изменения размера у виджета
function initWidgetResize(widgetId) {
  const widget = document.getElementById(widgetId)
  if (!widget) return
  const handles = widget.querySelectorAll('.wrh')
  if (!handles.length) return

  handles.forEach(h => {
    h.addEventListener('mousedown', (e) => {
      if (!document.body.classList.contains('edit-mode')) return
      e.preventDefault()
      e.stopPropagation()

      const dir = h.dataset.dir || ''
      const rect = widget.getBoundingClientRect()
      const start = {
        x: e.clientX, y: e.clientY,
        left: rect.left, top: rect.top,
        w: rect.width, h: rect.height
      }

      // фиксируем левый/верхний край в px, чтобы изменение W/N работало без скачков
      widget.style.right = 'auto'
      widget.style.left = start.left + 'px'
      widget.style.top = start.top + 'px'

      function onMove(ev) {
        const dx = ev.clientX - start.x
        const dy = ev.clientY - start.y
        let w = start.w, hgt = start.h, left = start.left, top = start.top

        if (dir.includes('e')) w = start.w + dx
        if (dir.includes('s')) hgt = start.h + dy
        if (dir.includes('w')) { w = start.w - dx; left = start.left + dx }
        if (dir.includes('n')) { hgt = start.h - dy; top = start.top + dy }

        // не даём уйти в минус/слишком маленький размер
        if (w < WIDGET_MIN.w) {
          if (dir.includes('w')) left = start.left + (start.w - WIDGET_MIN.w)
          w = WIDGET_MIN.w
        }
        if (hgt < WIDGET_MIN.h) {
          if (dir.includes('n')) top = start.top + (start.h - WIDGET_MIN.h)
          hgt = WIDGET_MIN.h
        }
        // не вылезать за пределы окна
        w = Math.min(w, window.innerWidth - 8)
        hgt = Math.min(hgt, window.innerHeight - 8)
        left = Math.max(0, Math.min(left, window.innerWidth - w))
        top = Math.max(0, Math.min(top, window.innerHeight - hgt))

        widget.style.left = left + 'px'
        widget.style.top = top + 'px'
        widget.style.width = w + 'px'
        widget.style.height = hgt + 'px'
        widget.style.maxHeight = 'none'
      }

      function onUp() {
        document.removeEventListener('mousemove', onMove)
        document.removeEventListener('mouseup', onUp)
        if (!data.settings.widgetSizes) data.settings.widgetSizes = {}
        data.settings.widgetSizes[widgetId] = {
          w: Math.round(parseFloat(widget.style.width)),
          h: Math.round(parseFloat(widget.style.height))
        }
        // запоминаем и позицию (левый/верхний край), т.к. W/N меняют её
        save()
      }

      document.addEventListener('mousemove', onMove)
      document.addEventListener('mouseup', onUp)
    })
  })
}

// включает/выключает режим редактирования
function setEditMode(on) {
  document.body.classList.toggle('edit-mode', on)
  const btn = document.getElementById('btn-editmode')
  if (btn) btn.classList.toggle('active', on)
  data.settings.editMode = on
  save()
  if (on) toast('Режим редактирования: тяните рамки виджетов')
}

document.getElementById('btn-editmode').addEventListener('click', () => {
  setEditMode(!document.body.classList.contains('edit-mode'))
})

// двойной клик по ручке/рамке виджета — сброс размера
WIDGET_IDS.forEach(id => {
  const w = document.getElementById(id)
  if (!w) return
  w.addEventListener('dblclick', (e) => {
    if (!document.body.classList.contains('edit-mode')) return
    if (e.target.closest('.widget-resize-handles')) {
      clearWidgetSize(id)
      toast('Размер виджета сброшен')
    }
  })
})

// бэкап
document.getElementById('btn-backup').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'startpanel-backup-' + new Date().toISOString().slice(0, 10) + '.json'
  a.click()
  URL.revokeObjectURL(a.href)
  toast('Бэкап скачан')
})

document.getElementById('s-backupfile').addEventListener('change', function () {
  const file = this.files[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = function (e) {
    try {
      const imported = JSON.parse(e.target.result)
      if (!imported.groups || !imported.tiles || !imported.settings) {
        toast('Неправильный формат бэкапа')
        return
      }
      data = imported
      save()
      renderAll()
      toast('Данные восстановлены')
    } catch (err) {
      toast('Ошибка при чтении файла')
    }
  }
  reader.readAsText(file)
  this.value = ''
})

// навигация по подсказкам поиска стрелками
document.getElementById('search-input').addEventListener('keydown', function (e) {
  const box = document.getElementById('suggestions')
  const items = box.querySelectorAll('div')

  if (!items.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    this.dispatchEvent(new Event('input'))
    return
  }

  if (!items.length || box.classList.contains('hidden')) return

  const active = box.querySelector('.s-active')
  let idx = -1
  if (active) idx = Array.from(items).indexOf(active)

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    if (active) active.classList.remove('s-active')
    idx = Math.min(idx + 1, items.length - 1)
    items[idx].classList.add('s-active')
    items[idx].scrollIntoView({ block: 'nearest' })
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    if (active) active.classList.remove('s-active')
    idx = Math.max(idx - 1, 0)
    items[idx].classList.add('s-active')
    items[idx].scrollIntoView({ block: 'nearest' })
  } else if (e.key === 'Enter' && active) {
    e.preventDefault()
    this.value = active.textContent.trim()
    document.getElementById('search-form').dispatchEvent(new Event('submit'))
  }
})

const ctxMenu = document.getElementById('ctx-menu')

function showCtxMenu(items, x, y) {
  ctxMenu.innerHTML = ''
  items.forEach((item, i) => {
    if (item.divider) {
      const div = document.createElement('div')
      div.className = 'ctx-divider'
      ctxMenu.appendChild(div)
      return
    }
    const btn = document.createElement('button')
    btn.className = 'ctx-item' + (item.danger ? ' danger' : '')
    btn.innerHTML = (item.icon ? item.icon + ' ' : '') + esc(item.label)
    btn.addEventListener('click', e => { e.stopPropagation(); item.action(); hideCtxMenu() })
    ctxMenu.appendChild(btn)
  })
  ctxMenu.style.left = x + 'px'
  ctxMenu.style.top = y + 'px'
  ctxMenu.classList.remove('hidden')
  const rect = ctxMenu.getBoundingClientRect()
  if (rect.right > window.innerWidth) ctxMenu.style.left = (window.innerWidth - rect.width - 8) + 'px'
  if (rect.bottom > window.innerHeight) ctxMenu.style.top = (window.innerHeight - rect.height - 8) + 'px'
}

function hideCtxMenu() {
  ctxMenu.classList.add('hidden')
}

document.addEventListener('click', e => {
  if (!e.target.closest('.ctx-menu')) hideCtxMenu()
})

// контекстное меню на плитке
document.getElementById('grid').addEventListener('contextmenu', e => {
  const tile = e.target.closest('.tile')
  if (tile) {
    e.preventDefault()
    const t = data.tiles.find(t => t.id === tile.dataset.tid)
    if (!t) return
    const items = [
      { label: 'Редактировать', icon: '✎', action: () => openTileModal(t) },
    ]
    // переместит в другую группу
    const otherGroups = data.groups.filter(g => g.id !== t.group)
    if (otherGroups.length) {
      items.push({ divider: true })
      otherGroups.forEach(g => {
        items.push({
          label: 'Переместить → ' + g.name,
          icon: '▸',
          action: () => { t.group = g.id; save(); renderAll() },
        })
      })
    }
    items.push({ divider: true })
    items.push({ label: 'Удалить', icon: '✕', danger: true, action: () => deleteTile(t.id) })
    showCtxMenu(items, e.clientX, e.clientY)
    return
  }
  // клик по пустому месту в сетке — добавить плитку
  if (e.target.closest('.grid') || e.target.closest('#empty-hint')) {
    e.preventDefault()
    showCtxMenu([
      { label: 'Добавить плитку', icon: '+', action: () => openTileModal(null) },
    ], e.clientX, e.clientY)
  }
})

// контекстное меню на вкладке группы
document.getElementById('tabs').addEventListener('contextmenu', e => {
  const tab = e.target.closest('.tab')
  if (!tab || tab.classList.contains('tab-add')) return
  e.preventDefault()
  const g = data.groups.find(g => g.id === tab.dataset.gid)
  if (!g) return
  const idx = data.groups.indexOf(g)
  const items = [
    { label: 'Редактировать', icon: '✎', action: () => openGroupModal(g) },
  ]
  if (idx > 0) {
    items.push({ label: 'Влево', icon: '←', action: () => moveGroup(idx, idx - 1) })
  }
  if (idx < data.groups.length - 1) {
    items.push({ label: 'Вправо', icon: '→', action: () => moveGroup(idx, idx + 1) })
  }
  items.push({ divider: true })
  items.push({ label: 'Удалить группу', icon: '✕', danger: true, action: () => deleteGroup(g.id) })
  showCtxMenu(items, e.clientX, e.clientY)
})

// закрытие модалок
document.querySelectorAll('[data-close]').forEach(b => {
  b.addEventListener('click', () => { b.closest('.modal').classList.add('hidden') })
})
document.querySelectorAll('.modal').forEach(m => {
  m.addEventListener('click', e => { if (e.target === m) m.classList.add('hidden') })
})

// helpers
function esc(s) {
  const d = document.createElement('div')
  d.textContent = s
  return d.innerHTML
}

// HACK: грубая прикидка яркости цвета — если фон светлый, буква тёмная, и наоборот
function textColor(bg) {
  if (!bg) return '#fff'
  const hex = bg.replace('#', '')
  const r = parseInt(hex.slice(0,2), 16), g = parseInt(hex.slice(2,4), 16), b = parseInt(hex.slice(4,6), 16)
  // относительная яркость по формуле WCAG
  return (0.299*r + 0.587*g + 0.114*b) > 160 ? '#333' : '#fff'
}

let toastTimer = null
function toast(msg) {
  const el = document.getElementById('toast')
  el.textContent = msg
  el.classList.remove('hidden')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2500)
}

// Универсальное окно: ввод текста или подтверждение (вместо нативных prompt/confirm).
// opts: { title, value, placeholder, okText, cancelText, message, multiline, confirmOnly }
// Возвращает Promise: string (введённый текст) | true (подтверждение) | null (отмена)
function dialogAsk(opts = {}) {
  return new Promise(resolve => {
    const modal = document.getElementById('modal-dialog')
    const titleEl = document.getElementById('dlg-title')
    const msgEl = document.getElementById('dlg-message')
    const input = document.getElementById('dlg-input')
    const okBtn = document.getElementById('dlg-ok')
    const cancelBtn = document.getElementById('dlg-cancel')

    const confirmOnly = !!opts.confirmOnly
    titleEl.textContent = opts.title || (confirmOnly ? 'Подтверждение' : 'Ввод')
    if (opts.message) { msgEl.textContent = opts.message; msgEl.classList.remove('hidden') }
    else msgEl.classList.add('hidden')

    input.classList.toggle('hidden', confirmOnly)
    input.value = opts.value != null ? opts.value : ''
    input.placeholder = opts.placeholder || ''
    input.rows = opts.multiline ? 4 : 2

    okBtn.textContent = opts.okText || (confirmOnly ? 'Да' : 'Сохранить')
    cancelBtn.textContent = opts.cancelText || 'Отмена'

    modal.classList.remove('hidden')
    // фокус и выделение текста — удобно для правки
    if (!confirmOnly) {
      setTimeout(() => { input.focus(); input.select() }, 30)
    } else {
      setTimeout(() => okBtn.focus(), 30)
    }

    function cleanup() {
      modal.classList.add('hidden')
      okBtn.removeEventListener('click', onOk)
      cancelBtn.removeEventListener('click', onCancel)
      input.removeEventListener('keydown', onKey)
      modal.removeEventListener('mousedown', onBackdrop)
      document.removeEventListener('keydown', onDocKey)
    }
    function done(val) { cleanup(); resolve(val) }
    function onOk() { done(confirmOnly ? true : input.value) }
    function onCancel() { done(null) }
    function onKey(e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !opts.multiline)) {
        e.preventDefault(); onOk()
      } else if (e.key === 'Escape') {
        e.preventDefault(); onCancel()
      }
    }
    function onDocKey(e) { if (e.key === 'Escape') { e.preventDefault(); onCancel() } }
    function onBackdrop(e) { if (e.target === modal) onCancel() }

    okBtn.addEventListener('click', onOk)
    cancelBtn.addEventListener('click', onCancel)
    input.addEventListener('keydown', onKey)
    modal.addEventListener('mousedown', onBackdrop)
    document.addEventListener('keydown', onDocKey)
  })
}

// короткие обёртки
function askText(title, value, opts) {
  return dialogAsk(Object.assign({ title, value, multiline: true }, opts || {}))
}
function askConfirm(title, message, okText) {
  return dialogAsk({ title, message, confirmOnly: true, okText: okText || 'Да' })
}

// часы каждые 30 сек
setInterval(renderClock, 30000)

// старт
load()
// миграция: раньше картинка была темой, теперь это отдельный фон
if (data.settings.theme === 'image') data.settings.theme = 'light'

// подхватываем плитки, добавленные из контекстного меню Chrome
function ingestPendingTiles(pending) {
  if (!pending || !pending.length) return
  pending.forEach(t => {
    t.transparent = t.transparent !== false // true по умолчанию
    data.tiles.push(t)
    nextId = Math.max(nextId, parseInt(t.id.replace(/^\D+/g, '')) || 0) + 1
    // точечно вставляем в DOM, если плитка относится к активной группе
    if (t.group === data.activeGroup) appendTileDOM(t)
  })
  save()
}

function processPendingTiles() {
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return
  try {
    chrome.storage.local.get('startpanel_pending', (res) => {
      const pending = res.startpanel_pending || []
      if (!pending.length) return
      ingestPendingTiles(pending)
      chrome.storage.local.set({ startpanel_pending: [] })
    })
  } catch (e) {}
}

// фоновое обновление: контекстное меню пишет плитку в storage —
// ловим изменение и добавляем её в DOM без перезагрузки страницы
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.startpanel_pending) {
        const pending = changes.startpanel_pending.newValue || []
        const tiles = pending.filter(t => !data.tiles.some(dt => dt.id === t.id))
        if (!tiles.length) return
        ingestPendingTiles(tiles)
        // забираем обработанные из очереди
        chrome.storage.local.set({ startpanel_pending: pending.filter(t => !tiles.some(nt => nt.id === t.id)) })
      }
    })
  } catch (e) {}
}

// сообщение от фонового скрипта — мгновенное добавление без перезагрузки
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  try {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg && msg.type === 'addTileFromExt' && msg.tile) {
        msg.tile.transparent = msg.tile.transparent !== false
        data.tiles.push(msg.tile)
        if (msg.tile.group === data.activeGroup) appendTileDOM(msg.tile)
        save()
        if (sendResponse) sendResponse({ ok: true })
      }
    })
  } catch (e) {}
}

// ---- Акции Мосбиржи ----
document.getElementById('s-widgetsize').addEventListener('change', (e) => {
  data.settings.widgetSize = e.target.value
  save()
  applyWidgetSize(data.settings.widgetSize)
})

document.getElementById('s-stocks').addEventListener('change', () => {
  data.settings.stocks = document.getElementById('s-stocks').checked
  save()
  renderStocks()
})

document.getElementById('s-stocktickers').addEventListener('input', function () {
  data.settings.stockTickers = this.value.trim().toUpperCase()
  save()
})

document.getElementById('s-stockssave').addEventListener('click', () => {
  const inp = document.getElementById('s-stocktickers')
  data.settings.stockTickers = (inp.value || '').trim().toUpperCase()
  save()
  renderStocks()
  toast('Тикеры сохранены')
})

document.getElementById('stocks-refresh').addEventListener('click', () => renderStocks(true))

let stocksCache = {}  // ticker -> { last, change, prev, history: [..] }

async function fetchStockBoard() {
  const ticks = (data.settings.stockTickers || '').toUpperCase().split(/[\s,;\n]+/).filter(Boolean)
  // дедуп тикеров и убираем @-суффикс у ETF/облигаций вида TBRU@ -> TBRU
  const tickers = []
  ticks.forEach(t => {
    const clean = t.replace(/@+$/, '')
    if (clean && tickers.indexOf(clean) === -1) tickers.push(clean)
  })
  if (!tickers.length) return []
  const secid = tickers.join(',')

  // акции на фондовом рынке
  const list = []
  try {
    const stockUrl = 'https://iss.moex.com/iss/engines/stock/markets/shares/securities.json?'
      + 'iss.meta=off&iss.only=securities,marketdata&lang=ru'
      + '&securities=' + encodeURIComponent(secid)
    const stockJson = await (await fetch(stockUrl)).json()
    const sec = (stockJson.securities && stockJson.securities.data) || []
    const md = (stockJson.marketdata && stockJson.marketdata.data) || []
    sec.forEach((row, i) => {
      const mdRow = md[i]
      if (!mdRow) return
      const t = row[0]
      const last = mdRow[12]
      if (last == null) return
      list.push({
        ticker: t,
        name: row[2],
        board: row[1],
        last,
        prev: mdRow[13],
        change: mdRow[14],
      })
    })
  } catch (e) {}

  // тикеры, которые акции не вернули (металлы, валютные пары) — ищем на валютном рынке
  const found = {}
  list.forEach(s => { found[s.ticker] = true })
  const missing = tickers.filter(t => !found[t])
  if (missing.length) {
    try {
      const curUrl = 'https://iss.moex.com/iss/engines/currency/markets/selt/securities.json?'
        + 'iss.meta=off&iss.only=securities,marketdata&lang=ru'
        + '&securities=' + encodeURIComponent(missing.join(','))
      const curJson = await (await fetch(curUrl)).json()
      const sec = (curJson.securities && curJson.securities.data) || []
      const md = (curJson.marketdata && curJson.marketdata.data) || []
      const lastByTicker = {}   // основной борд (первый с non-null LAST)
      sec.forEach((row, i) => {
        const t = row[0]
        const mdRow = md[i]
        if (!mdRow) return
        const last = mdRow[8]
        if (last == null) return
        // учитываем только первый (основной) борд каждого тикера
        if (lastByTicker[t]) return
        // LASTCHANGEPRCNT в колонке 29, CHANGE в 28
        lastByTicker[t] = { ticker: t, name: row[2], board: row[1], last, prev: mdRow[28], change: mdRow[29] }
      })
      missing.forEach(t => {
        if (lastByTicker[t]) list.push(lastByTicker[t])
      })
    } catch (e) {}
  }

  return list
}

async function fetchStockHistory(ticker, range) {
  const daysMap = { '1W': 10, '1M': 30, '3M': 90, '6M': 180, '1Y': 365 }
  const n = daysMap[range] || 90
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - n)
  const fmt = d => d.toISOString().slice(0, 10)
  const q = '?iss.meta=off&interval=24&from=' + fmt(from) + '&till=' + fmt(to)

  const parse = (json) => {
    // candles.data: [open, close, high, low, value, volume, begin, end]
    const rows = (json && json.candles && json.candles.data) || []
    return rows.map(r => ({ t: r[7] || r[6], close: r[1] })).filter(r => r.close != null)
  }

  // акции — фондовый рынок
  try {
    const sUrl = 'https://iss.moex.com/iss/engines/stock/markets/shares/securities/'
      + encodeURIComponent(ticker) + '/candles.json' + q
    const json = await (await fetch(sUrl)).json()
    const rows = parse(json)
    if (rows.length) return rows
  } catch (e) {}

  // металлы/валютные пары — валютный рынок (борд CETS)
  try {
    const cUrl = 'https://iss.moex.com/iss/engines/currency/markets/selt/securities/'
      + encodeURIComponent(ticker) + '/candles.json' + q
    const json = await (await fetch(cUrl)).json()
    return parse(json)
  } catch (e) {
    throw new Error('HTTP ' + (e && e.message || 'fetch failed'))
  }
}

function renderStocks(force) {
  const widget = document.getElementById('stocks-widget')
  const body = document.getElementById('stocks-body')
  if (!widget || !body) return
  if (!data.settings.stocks) { widget.classList.add('hidden'); return }
  widget.classList.remove('hidden')
  body.innerHTML = '<span class="cal-empty">Загрузка…</span>'
  const tickers = (data.settings.stockTickers || '').trim().split(/\s+/).map(s => s.toUpperCase()).filter(Boolean)
  if (!tickers.length) { body.innerHTML = '<span class="cal-empty">Добавь тикеры в настройках</span>'; return }

  fetchStockBoard().then(list => {
    if (!list.length) { body.innerHTML = '<span class="cal-empty">Нет данных</span>'; return }
    // дедуп по тикеру (MOEX может вернуться по нескольким board)
    const seen = {}
    const unique = []
    list.forEach(s => {
      if (seen[s.ticker]) return
      seen[s.ticker] = true
      unique.push(s)
    })
    unique.forEach(s => {
      const prev = stocksCache[s.ticker] || {}
      stocksCache[s.ticker] = { ...s, history: prev.history, historyRange: prev.historyRange }
    })
    const range = data.settings.stockRange
    // процент за выбранный период из истории (last vs first), иначе сессионный change
    const chgFor = (s) => {
      if (s.history && s.history.length >= 2 && s.historyRange === range) {
        const h = s.history, first = h[0].close, last = h[h.length - 1].close
        if (first) return (last - first) / first * 100
      }
      return null
    }
    const rowHtml = (s) => {
      const base = chgFor(s)
      const chg = base != null ? base : (s.change || 0)
      const color = chg > 0 ? 'var(--up,#34c759)' : (chg < 0 ? 'var(--down,#ff3b30)' : 'var(--text-muted)')
      const arrow = chg > 0 ? '▲' : (chg < 0 ? '▼' : '—')
      return '<div class="stock-item" data-ticker="' + esc(s.ticker) + '" title="Нажми, чтобы открыть график">'
        + '<span class="stock-name">' + esc(s.ticker) + '</span>'
        + '<span class="stock-price">' + s.last.toFixed(2) + '</span>'
        + '<span class="stock-chg" style="color:' + color + '">' + arrow + ' ' + (chg > 0 ? '+' : '') + chg.toFixed(2) + '%</span>'
        + '</div>'
    }
    const applyChg = (el, chg) => {
      const color = chg > 0 ? 'var(--up,#34c759)' : (chg < 0 ? 'var(--down,#ff3b30)' : 'var(--text-muted)')
      const arrow = chg > 0 ? '▲' : (chg < 0 ? '▼' : '—')
      const span = el.querySelector('.stock-chg')
      if (!span) return
      span.style.color = color
      span.textContent = arrow + ' ' + (chg > 0 ? '+' : '') + chg.toFixed(2) + '%'
    }

    let html = ''
    unique.forEach(s => { html += rowHtml(s) })
    body.innerHTML = html
    body.querySelectorAll('.stock-item').forEach(el => {
      el.addEventListener('click', () => openStockChart(el.dataset.ticker))
    })

    // для тикеров без истории за этот период подгружаем и обновляем динамику
    unique.forEach(s => {
      if (s.history && s.history.length >= 2 && s.historyRange === range) return
      fetchStockHistory(s.ticker, range).then(hist => {
        const cur = stocksCache[s.ticker]
        if (cur) { cur.history = hist; cur.historyRange = range }
        const c = chgFor(cur || s)
        if (c == null) return
        const row = Array.prototype.find.call(body.querySelectorAll('.stock-item'), el => el.dataset.ticker === s.ticker)
        if (row) applyChg(row, c)
      }).catch(() => {})
    })
  }).catch(() => {
    body.innerHTML = '<span class="cal-empty">Не удалось загрузить котировки</span>'
  })
}

// открытие графика акции по клику
function openStockChart(ticker) {
  const widget = document.getElementById('stocks-widget')
  const body = document.getElementById('stocks-body')
  const s = stocksCache[ticker]
  if (!s) return

  const ranges = ['1W', '1M', '3M', '6M', '1Y']
  const labels = { '1W': 'нед', '1M': 'мес', '3M': '3м', '6M': '6м', '1Y': 'год' }
  const rangeBtns = ranges.map(r =>
    '<button class="chart-range' + (r === data.settings.stockRange ? ' active' : '') + '" data-range="' + r + '">' + labels[r] + '</button>'
  ).join('')

  body.innerHTML =
    '<div class="stock-chart-head">'
    + '<span class="stock-name">' + esc(ticker) + '</span>'
    + '<button class="chart-back" title="Назад к списку">←</button>'
    + '</div>'
    + '<div class="chart-range-row">' + rangeBtns + '</div>'
    + '<canvas id="stocks-chart" class="stocks-chart" width="600" height="180"></canvas>'
    + '<div class="stock-chart-foot"><span class="cal-empty">Загрузка графика…</span></div>'

  body.querySelector('.chart-back').addEventListener('click', () => renderStocks(true))
  body.querySelectorAll('.chart-range').forEach(b => {
    b.addEventListener('click', () => {
      data.settings.stockRange = b.dataset.range
      save()
      drawStockChart(ticker)
    })
  })

  // адаптивная ширина canvas по контейнеру (при изменении размера виджета)
  const canvasEl = body.querySelector('#stocks-chart')
  if (canvasEl && body.clientWidth > 20) {
    canvasEl.width = body.clientWidth - 24
    canvasEl.height = Math.max(120, Math.round(canvasEl.width * 0.3))
  }

  drawStockChart(ticker)
}

function drawStockChart(ticker) {
  const st = stocksCache[ticker]
  const canvas = document.getElementById('stocks-chart')
  const foot = document.querySelector('.stock-chart-foot')
  if (!canvas) return
  const range = data.settings.stockRange

  // цвета из активной темы через CSS-переменные
  const cs = getComputedStyle(document.body)
  const lineColor = cs.getPropertyValue('--accent').trim() || '#007aff'
  const gridColor = cs.getPropertyValue('--surface-border').trim() || 'rgba(128,128,128,0.15)'
  const textColor = cs.getPropertyValue('--text-muted').trim() || '#86868b'

  const render = (hist) => {
    if (!hist || hist.length < 2) {
      if (foot) foot.innerHTML = '<span class="cal-empty">Недостаточно данных</span>'
      return
    }
    if (foot) foot.innerHTML = ''
    const ctx = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height
    ctx.clearRect(0, 0, W, H)

    const closes = hist.map(p => p.close)
    const min = Math.min(...closes), max = Math.max(...closes)
    const span = (max - min) || 1
    // отступ снизу под подписи дат по оси X
    const padX = 44, padY = 12, padBottom = 22
    const fmtPrice = (v) => {
      if (Math.abs(v) >= 100) return v >= 1000 ? v.toFixed(0) : v.toFixed(1)
      return v.toFixed(2)
    }
    const fmtDate = (iso) => {
      const d = new Date(iso)
      return (d.getMonth() + 1) + '.' + d.getDate()
    }

    ctx.font = (W >= 380 ? '12px' : W >= 300 ? '11px' : '10px') + ' system-ui, sans-serif'
    ctx.fillStyle = textColor
    ctx.strokeStyle = gridColor
    ctx.lineWidth = 1

    // сетка + подписи значений по оси Y (у каждого уровня)
    for (let i = 0; i <= 4; i++) {
      const y = padY + (H - padY - padBottom) * i / 4
      ctx.beginPath(); ctx.moveTo(padX, y); ctx.lineTo(W, y); ctx.stroke()
      const val = max - span * i / 4
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(fmtPrice(val), padX - 4, y)
    }

    // линия
    ctx.strokeStyle = lineColor
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'
    ctx.beginPath()
    hist.forEach((p, i) => {
      const x = padX + (W - padX) * i / (hist.length - 1)
      const y = padY + (H - padY - padBottom) * (1 - (p.close - min) / span)
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    })
    ctx.stroke()

    // подписи дат по оси X (первая и последняя точки)
    const x0 = padX, x1 = W
    ctx.textBaseline = 'top'
    ctx.textAlign = 'left'
    ctx.fillText(fmtDate(hist[0].t), x0 - 1, H - padBottom + 6)
    ctx.textAlign = 'right'
    const lastLabel = fmtDate(hist[hist.length - 1].t)
    ctx.fillText(lastLabel, W, H - padBottom + 6)

    // текущая цена
    if (foot) {
      const last = closes[closes.length - 1]
      const first = closes[0]
      const chg = ((last - first) / first * 100)
      const col = chg >= 0 ? '#34c759' : '#ff3b30'
      foot.innerHTML = '<span class="stock-price">' + last.toFixed(2) + '</span>'
        + '<span style="color:' + col + '"> ' + (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%</span>'
    }
  }

  if (st.history && st.history.length && st.historyRange === range) { render(st.history); return }
  fetchStockHistory(ticker, range).then(hist => {
    st.history = hist
    st.historyRange = range
    render(hist)
  }).catch(() => {
    if (foot) foot.innerHTML = '<span class="cal-empty">Ошибка графика</span>'
  })
}

// ---- Заметки ----
document.getElementById('s-notes').addEventListener('change', () => {
  data.settings.notes = document.getElementById('s-notes').checked
  save()
  renderNotes()
})

function renderNotes() {
  const widget = document.getElementById('notes-widget')
  const body = document.getElementById('notes-body')
  if (!widget || !body) return
  if (!data.settings.notes) { widget.classList.add('hidden'); return }
  widget.classList.remove('hidden')
  const list = data.settings.notesList || []
  if (!list.length) {
    body.innerHTML = '<span class="cal-empty">Заметок нет</span>'
    return
  }
  let html = ''
  list.slice().reverse().forEach(n => {
    const tasks = n.tasks || []
    const doneCount = tasks.filter(t => t.done).length
    const progress = tasks.length ? ' <span class="note-progress">' + doneCount + '/' + tasks.length + '</span>' : ''
    html += '<div class="note-item" data-nid="' + n.id + '">'
      + '<span class="note-caret" data-nid="' + n.id + '">▸</span>'
      + '<span class="note-text" data-nid="' + n.id + '">' + esc(n.text) + progress + '</span>'
      + '<span class="note-addtask" data-nid="' + n.id + '" title="Добавить задачу">+</span>'
      + '<button class="note-edit" data-nid="' + n.id + '" title="Редактировать">✎</button>'
      + '<button class="note-del" data-nid="' + n.id + '" title="Удалить заметку">✕</button>'
      + '</div>'
      + '<div class="note-tasks hidden" data-nid="' + n.id + '">'
      +   tasks.map(t =>
            '<div class="note-task' + (t.done ? ' done' : '') + '" data-tid="' + t.id + '">'
            + '<label class="todo-check"><input type="checkbox"' + (t.done ? ' checked' : '') + '>'
            + '<span class="todo-box"></span></label>'
            + '<span class="todo-text">' + esc(t.text) + '</span>'
            + '<button class="note-edit" title="Редактировать">✎</button>'
            + '<button class="note-del" title="Удалить">✕</button>'
            + '</div>'
          ).join('')
      + '</div>'
  })
  body.innerHTML = html

  // раскрытие/сворачивание задач заметки
  body.querySelectorAll('.note-caret, .note-text').forEach(el => {
    el.addEventListener('click', () => toggleNoteTasks(el.dataset.nid))
  })
  // добавить задачу к заметке
  body.querySelectorAll('.note-addtask').forEach(b => {
    b.addEventListener('click', () => addTaskToNote(b.dataset.nid))
  })
  // редактировать текст заметки
  body.querySelectorAll('.note-edit').forEach(b => {
    b.addEventListener('click', () => editNote(b.dataset.nid))
  })
  // удалить заметку
  body.querySelectorAll('.note-item > .note-del').forEach(b => {
    b.addEventListener('click', () => deleteNote(b.dataset.nid))
  })
  // вложенные задачи: чекбоксы и удаление
  body.querySelectorAll('.note-task').forEach(item => {
    const tid = item.dataset.tid
    item.querySelector('input[type=checkbox]').addEventListener('change', e => {
      toggleNoteTask(item.closest('.note-item').dataset.nid, tid, e.target.checked)
    })
    item.querySelector('.note-edit').addEventListener('click', () => {
      editNoteTask(item.closest('.note-item').dataset.nid, tid)
    })
    item.querySelector('.note-del').addEventListener('click', () => {
      deleteNoteTask(item.closest('.note-item').dataset.nid, tid)
    })
  })
}

function toggleNoteTasks(nid) {
  const tasksBlock = document.querySelector('.note-tasks[data-nid="' + nid + '"]')
  if (!tasksBlock) return
  tasksBlock.classList.toggle('hidden')
}

function addNote(text) {
  text = text.trim()
  if (!text) return
  data.settings.notesList = data.settings.notesList || []
  data.settings.notesList.push({ id: 'n' + Date.now() + Math.floor(Math.random() * 1000), text, created: Date.now(), tasks: [] })
  // лимит — последние 50
  if (data.settings.notesList.length > 50) data.settings.notesList.splice(0, data.settings.notesList.length - 50)
  save()
  renderNotes()
}

function deleteNote(id) {
  data.settings.notesList = (data.settings.notesList || []).filter(n => String(n.id) !== String(id))
  save()
  renderNotes()
}

function editNote(nid) {
  const n = findNote(nid)
  if (!n) return
  askText('Редактировать заметку', n.text, { multiline: true }).then(text => {
    if (text === null) return
    const trimmed = text.trim()
    if (trimmed) {
      n.text = trimmed
      save()
      renderNotes()
    }
  })
}

function findNote(nid) {
  return (data.settings.notesList || []).find(n => String(n.id) === String(nid))
}

function addTaskToNote(nid) {
  const n = findNote(nid)
  if (!n) return
  if (!n.tasks) n.tasks = []
  askText('Задача для заметки', '', { placeholder: 'Что нужно сделать?' }).then(text => {
    if (text === null || !text.trim()) return
    n.tasks.push({ id: 'nt' + Date.now() + Math.floor(Math.random() * 1000), text: text.trim(), done: false })
    save()
    renderNotes()
  })
}

function toggleNoteTask(nid, tid, done) {
  const n = findNote(nid)
  if (!n) return
  const t = (n.tasks || []).find(x => String(x.id) === String(tid))
  if (!t) return
  t.done = done
  save()
  renderNotes()
}

function deleteNoteTask(nid, tid) {
  const n = findNote(nid)
  if (!n) return
  n.tasks = (n.tasks || []).filter(x => String(x.id) !== String(tid))
  save()
  renderNotes()
}

function editNoteTask(nid, tid) {
  const n = findNote(nid)
  if (!n) return
  const t = (n.tasks || []).find(x => String(x.id) === String(tid))
  if (!t) return
  askText('Редактировать задачу', t.text).then(text => {
    if (text === null) return
    const trimmed = text.trim()
    if (trimmed) {
      t.text = trimmed
      save()
      renderNotes()
    }
  })
}

document.getElementById('notes-save').addEventListener('click', () => {
  const el = document.getElementById('notes-input')
  addNote(el.value)
  el.value = ''
})

document.getElementById('notes-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    const el = document.getElementById('notes-input')
    addNote(el.value)
    el.value = ''
  }
})

// ---- Задачи (TODO) ----
document.getElementById('s-todo').addEventListener('change', () => {
  data.settings.todo = document.getElementById('s-todo').checked
  save()
  renderTodo()
})

function renderTodo() {
  const widget = document.getElementById('todo-widget')
  const body = document.getElementById('todo-body')
  if (!widget || !body) return
  if (!data.settings.todo) { widget.classList.add('hidden'); return }
  widget.classList.remove('hidden')
  const list = data.settings.todoList || []
  if (!list.length) {
    body.innerHTML = '<span class="cal-empty">Задач нет</span>'
    return
  }
  let html = ''
  list.forEach(n => {
    html += '<div class="todo-item' + (n.done ? ' done' : '') + '" data-nid="' + n.id + '">'
      + '<label class="todo-check"><input type="checkbox"' + (n.done ? ' checked' : '') + '>'
      + '<span class="todo-box"></span></label>'
      + '<span class="todo-text">' + esc(n.text) + '</span>'
      + '<button class="note-edit" title="Редактировать">✎</button>'
      + '<button class="note-del" title="Удалить">✕</button>'
      + '</div>'
  })
  body.innerHTML = html
  body.querySelectorAll('.todo-item').forEach(item => {
    const id = item.dataset.nid
    item.querySelector('input[type=checkbox]').addEventListener('change', e => {
      toggleTodo(id, e.target.checked)
    })
    item.querySelector('.note-edit').addEventListener('click', () => editTodo(id))
    item.querySelector('.note-del').addEventListener('click', () => deleteTodo(id))
  })
}

function addTodo(text) {
  text = text.trim()
  if (!text) return
  data.settings.todoList = data.settings.todoList || []
  data.settings.todoList.push({ id: 't' + Date.now() + Math.floor(Math.random() * 1000), text, done: false })
  if (data.settings.todoList.length > 100) data.settings.todoList.splice(0, data.settings.todoList.length - 100)
  save()
  renderTodo()
}

function deleteTodo(id) {
  data.settings.todoList = (data.settings.todoList || []).filter(n => String(n.id) !== String(id))
  save()
  renderTodo()
}

function editTodo(id) {
  const n = (data.settings.todoList || []).find(x => String(x.id) === String(id))
  if (!n) return
  askText('Редактировать задачу', n.text).then(text => {
    if (text === null) return
    const trimmed = text.trim()
    if (trimmed) {
      n.text = trimmed
      save()
      renderTodo()
    }
  })
}

function toggleTodo(id, done) {
  const n = (data.settings.todoList || []).find(x => String(x.id) === String(id))
  if (!n) return
  n.done = done
  save()
  renderTodo()
}

function clearDoneTodos() {
  const before = (data.settings.todoList || []).length
  data.settings.todoList = (data.settings.todoList || []).filter(n => !n.done)
  save()
  renderTodo()
  if (data.settings.todoList.length < before) toast('Выполненные удалены')
}

document.getElementById('todo-save').addEventListener('click', () => {
  const el = document.getElementById('todo-input')
  addTodo(el.value)
  el.value = ''
})

document.getElementById('todo-input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    const el = document.getElementById('todo-input')
    addTodo(el.value)
    el.value = ''
  }
})

document.getElementById('todo-clear-done').addEventListener('click', clearDoneTodos)

renderAll()
processPendingTiles()
restartCarouselTimer()
initWidgetDrag('calendar-widget', 'calPos', 'календаря', 'calLocked')
initWidgetDrag('stocks-widget', 'stocksPos', 'акций', 'stocksLocked')
initWidgetDrag('notes-widget', 'notesPos', 'заметок', 'notesLocked')
initWidgetDrag('todo-widget', 'todoPos', 'задач', 'todoLocked')

// растягивание виджетов за рамки (только в режиме редактирования)
WIDGET_IDS.forEach(id => initWidgetResize(id))
// восстанавливаем сохранённые размеры и режим правки
applyWidgetSizes()
updateDockMode()
if (data.settings.editMode) setEditMode(true)