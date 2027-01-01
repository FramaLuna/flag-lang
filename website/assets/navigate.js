const pages = new Map()
let hover

function load(path) {
    if (!pages.has(path)) {
        pages.set(path, fetch(path).then(reply => reply.ok ? reply.text() : Promise.reject(reply)))
    }
    return pages.get(path)
}

async function show(path, event) {
    const next = new DOMParser().parseFromString(await load(path), 'text/html')
    if (event.signal.aborted) return
    const scroll = document.querySelector('#sidebar')?.scrollTop
    document.title = next.title
    document.querySelector('#style').replaceWith(next.querySelector('#style'))
    document.body.replaceWith(next.body)
    if (scroll && document.querySelector('#sidebar')) document.querySelector('#sidebar').scrollTop = scroll
    new Function(document.querySelector('body > script').textContent)()
    if (event.navigationType === 'traverse') return scrollTo(0, navigation.currentEntry.getState())
    scrollTo(0, 0)
    event.scroll()
}

document.fonts.forEach(font => font.load())
document.addEventListener('pointerover', event => {
    const a = event.target.closest('a')
    clearTimeout(hover)
    if (!window.navigation || a?.origin !== location.origin || a.pathname.includes('.')) return
    hover = setTimeout(() => load(a.pathname).catch(() => pages.delete(a.pathname)), 50)
})
window.navigation?.addEventListener('navigate', event => {
    navigation.updateCurrentEntry({state: scrollY})
    const path = new URL(event.destination.url).pathname
    if (!event.canIntercept || event.hashChange || event.navigationType === 'reload' || path.includes('.')) return
    event.intercept({scroll: 'manual', handler: () => show(path, event).catch(() => location.reload())})
})
