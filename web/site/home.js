const $ = (selector) => document.querySelector(selector)
const root = document.documentElement
const language = $('#language')
const words = Array.from(document.querySelectorAll('[data-zh]'), (el) => [el, el.textContent])
const comparison = $('.compare')
const divider = $('.compare input')
const before = $('#before')
const after = $('#after')
const film = $('#film')
const video = film.querySelector('video')
let locale = 'en'
try { locale = localStorage.getItem('language') || locale } catch {}
let zh = (new URLSearchParams(location.search).get('lang') || locale).startsWith('zh')

function slide() {
  const value = divider.valueAsNumber
  const width = comparison.clientWidth
  // Each name stays on its own side.
  const room = (share, label) => (share / 100 - 0.04) * width >= label.offsetWidth
  before.style.visibility = room(value, before) ? '' : 'hidden'
  after.style.visibility = room(100 - value, after) ? '' : 'hidden'
  comparison.style.setProperty('--split', value + '%')
  divider.setAttribute('aria-valuetext', before.textContent + ' ' + value + '%, ' + after.textContent + ' ' + (100 - value) + '%')
}

function translate() {
  root.lang = zh ? 'zh-Hans' : 'en'
  document.title = zh ? 'TokyoRT · 走进东京' : 'TokyoRT · Explore Tokyo'
  language.lang = zh ? 'en' : 'zh-Hans'
  language.textContent = zh ? 'EN' : '中文'
  for (const [el, en] of words) el.textContent = zh ? el.dataset.zh : en
  for (const el of document.querySelectorAll('a[href^="/play/"]')) {
    const dest = new URL(el.href)
    dest.searchParams.set('lang', zh ? 'zh' : 'en')
    el.setAttribute('href', dest.pathname + dest.search + dest.hash)
  }
  divider.setAttribute('aria-label', zh ? '左右拖动对比画面' : 'Image comparison divider')
  $('#close').setAttribute('aria-label', zh ? '关闭短片' : 'Close film')
  slide()
}
language.addEventListener('click', () => {
  zh = !zh
  const url = new URL(location.href)
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', zh ? 'zh' : 'en')
    history.replaceState(null, '', url)
  }
  try { localStorage.setItem('language', zh ? 'zh' : 'en') } catch {}
  translate()
})
divider.addEventListener('input', slide)
new ResizeObserver(slide).observe(comparison)
translate()

function openFilm(play) {
  if ($('#watch').hidden) return
  if (!film.open) film.showModal()
  if (play) video.play().catch(() => {}) // The player keeps its own controls.
}
// The local preview serves only built static files. The film lives in the release bucket.
if (root.hasAttribute('data-offline')) $('#watch').hidden = true
$('#watch').addEventListener('click', () => openFilm(true))
$('#close').addEventListener('click', () => film.close())
film.addEventListener('click', (event) => { if (event.target === film) film.close() })
film.addEventListener('close', () => {
  video.pause()
  if (location.hash === '#film') history.replaceState(null, '', location.pathname + location.search)
})
function followAnchor() {
  if (location.hash === '#film') openFilm(false)
  if (location.hash === '#credits') $('#credits').open = true
}
window.addEventListener('hashchange', followAnchor)
followAnchor()

const gpu = navigator.gpu ? navigator.gpu.requestAdapter().catch(() => null) : Promise.resolve(null)
gpu.then((adapter) => { if (!adapter) root.classList.add('unsupported') })

// The app opens a link of its own. A browser does not say when nothing did.
for (const link of document.querySelectorAll('a[href^="threert:"]')) link.addEventListener('click', () => {
  root.classList.remove('missed')
  let left = false
  const away = () => { left = true }
  addEventListener('blur', away, { once: true })
  document.addEventListener('visibilitychange', away, { once: true })
  setTimeout(() => {
    removeEventListener('blur', away)
    document.removeEventListener('visibilitychange', away)
    if (!left && document.hasFocus()) root.classList.add('missed')
  }, 1600)
})
