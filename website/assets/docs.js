const page = document.body.dataset.page
const main = document.querySelector('main')
const sidebar = document.querySelector('#sidebar')
const menu = document.querySelector('#menu')
const outline = document.querySelector('#outline')
const all = document.querySelector('#all')
const pager = document.querySelector('.pager')
const guide = page === 'Guide'
const markdown = sidebar.querySelector('.resources a')
const book = main.querySelector('.level1')
const chapters = page === 'Installation' ? [] :
    [...main.querySelectorAll(guide ? ':scope > .level1' : ':scope > .level1 > .level2:not(#contents)')]
const label = section => section.firstElementChild.textContent
const home = sidebar.querySelector(`a[href="${page}.html"]`)
const title = document.title

function link(href, text) {
    const a = document.createElement('a')
    a.href = href
    a.textContent = text
    return a
}

function toggleMenu(open) {
    menu.setAttribute('aria-expanded', open)
    sidebar.classList.toggle('open', open)
}

menu.hidden = false
menu.onclick = () => toggleMenu(!sidebar.classList.contains('open'))
sidebar.onclick = event => {
    if (event.target.closest('a')) toggleMenu(false)
}

if (!guide && chapters.length) {
    const list = document.createElement('div')
    list.className = 'chapters'
    for (const part of chapters) {
        list.append(link('#' + part.id, label(part)))
    }
    home.after(list)
}

const groups = {
    Overview: {
        'First steps': 'hello-world comments variables-and-assignments literals constants operators',
        'Working with data': 'types strings arrays lists maps simd',
        'Writing programs': 'control-flow functions error-handling modules contexts threads',
        'Memory': 'pointers fat-pointers arenas memory-safety',
        'Building and linking': 'the-standard-library calling-c compiling'
    },
    Library: {
        'Core': 'how-to-read-this core text lists-listslices-and-listviews maps memory threads',
        'Files and systems': 'fs os net apk system-and-gpu-bindings',
        'Data and math': 'json math utf8 bitset ring',
        'Graphics and input': 'image font gpudraw window gamepad',
        'Sound and video': 'audio sound video'
    },
    Reference: {
        'Language rules': 'syntax numbers conversions operators control-flow iteration',
        'Types and functions': 'types-in-memory unions-and-narrowing functions-and-calls generics-and-where errors simd',
        'Program structure': 'modules constants-and-contexts memory threads calling-c libraries',
        'Using the compiler': 'the-command-line files-folders-and-the-library platforms the-memory-checker debugging tests editor-support diagnostics',
        'Implementation': 'how-the-compiler-works building-the-compiler rough-edges'
    },
    Backend: {
        'Code generation': 'counted-loops arithmetic-copies-and-registers',
        'Faster rebuilds': 'incremental-compilation incremental-tests'
    }
}[page]
const directory = document.createElement('div')
if (groups) {
    directory.className = 'directory'
    const remaining = new Set(chapters.filter(c => c.id !== 'contents'))
    for (const [name, ids] of Object.entries(groups)) {
        const group = document.createElement('div')
        const heading = document.createElement('h2')
        heading.textContent = name
        group.append(heading)
        for (const id of ids.split(' ')) {
            const section = document.getElementById(id)
            if (!section) continue
            group.append(link('#' + id, label(section)))
            remaining.delete(section)
        }
        if (group.childElementCount > 1) directory.append(group)
    }
    for (const section of remaining) directory.append(link('#' + section.id, label(section)))
    book.after(directory)
    if (page === 'Library') {
        const imports = book.querySelector(':scope > p + p')
        if (imports) {
            const details = document.createElement('details')
            const summary = document.createElement('summary')
            summary.textContent = 'How to import a module'
            imports.replaceWith(details)
            details.append(summary, imports)
        }
    }
}

const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
        if (!entry.isIntersecting) continue
        for (const a of outline.querySelectorAll('a')) {
            a.classList.toggle('here', a.hash.replace(/^#all\//, '#') === '#' + entry.target.parentElement.id)
        }
    }
}, {rootMargin: '-80px 0px -60% 0px'})

function navigate() {
    const full = location.hash === '#all' || location.hash.startsWith('#all/')
    const target = document.getElementById(location.hash.slice(full ? 5 : 1))
    const prefix = full ? '#all/' : '#'
    if (main.dataset.full !== String(full)) {
        for (const a of main.querySelectorAll('a[href^="#"]:not(.top)')) {
            a.href = prefix + a.hash.replace(/^#(all\/)?/, '')
        }
        main.dataset.full = full
    }
    let part = chapters.find(chapter => chapter.contains(target))
    if (!part && (guide || page === 'Changelog')) part = chapters[0]
    directory.hidden = full || !!part
    for (const chapter of chapters) {
        chapter.hidden = !full && chapter !== part
        chapter.classList.toggle('reading', !full && chapter === part && !guide)
    }
    if (!guide && chapters.length) {
        for (const node of book.children) {
            if (node.matches('section:not(#contents)')) continue
            node.hidden = !full && (!!part || node.matches('ul, #contents, hr'))
        }
    }
    const active = full || !part || part.id === 'quickstart' ? home :
        [...sidebar.querySelectorAll('a')].find(a => a.hash === '#' + part.id)
    sidebar.querySelector('[aria-current]')?.removeAttribute('aria-current')
    active.setAttribute('aria-current', 'page')
    if (active.offsetTop < sidebar.scrollTop || active.offsetTop + 45 > sidebar.scrollTop + sidebar.clientHeight) {
        sidebar.scrollTop = active.offsetTop - sidebar.clientHeight / 3
    }

    const current = full ? main : part || book
    markdown.href = part && !full && !guide && page !== 'Changelog' ? page + '-' + part.id + '.md' : page + '.md'
    document.title = part && !full ? label(part) + ' · ' + title : title
    observer.disconnect()
    outline.replaceChildren()
    const headings = full ? chapters : [...current.querySelectorAll(':scope > section:not([hidden])')]
    if (headings.length) {
        const caption = document.createElement('h2')
        caption.textContent = 'On this page'
        outline.append(caption)
        for (const section of headings) {
            outline.append(link(prefix + section.id, label(section)))
            observer.observe(section.firstElementChild)
        }
    }
    all.hidden = !chapters.length
    const unit = page === 'Changelog' ? 'version' : guide ? 'guide' : 'chapter'
    all.textContent = full ? 'Read by ' + unit : 'Show all ' + unit + 's'
    all.onclick = () => { location.hash = full ? part?.id || '' : 'all' }

    pager.replaceChildren()
    if (!full && chapters.length) {
        const at = chapters.indexOf(part)
        if (at > 0) pager.append(link('#' + chapters[at - 1].id, '← ' + label(chapters[at - 1])))
        if (at + 1 < chapters.length) {
            const next = chapters[at + 1]
            const a = link('#' + next.id, label(next) + ' →')
            a.className = 'next'
            pager.append(a)
        }
    }
    if (target && main.contains(target) && (full || target !== part) && !target.hidden) target.scrollIntoView()
    else window.scrollTo(0, 0)
}

main.querySelector('.top').onclick = event => {
    event.preventDefault()
    window.scrollTo(0, 0)
}
window.addEventListener('hashchange', navigate)
navigate()

for (const pre of main.querySelectorAll('pre.flag, pre.sh')) {
    const copy = document.createElement('button')
    copy.className = 'copy-code'
    copy.setAttribute('aria-label', 'Copy code')
    copy.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="2"/><path d="M12 5V4q0-2-2-2H4Q2 2 2 4v7q0 2 2 2h1"/></svg>'
    const code = pre.querySelector('code')
    copy.onclick = async () => {
        try {
            await navigator.clipboard.writeText(code.textContent)
            copy.dataset.status = 'Copied'
        } catch {
            const range = document.createRange()
            range.selectNodeContents(code)
            getSelection().removeAllRanges()
            getSelection().addRange(range)
            copy.dataset.status = 'Selected'
        }
        setTimeout(() => delete copy.dataset.status, 1400)
    }
    pre.prepend(copy)
}

const dialog = document.querySelector('dialog')
const search = document.querySelector('#search')
const input = dialog.querySelector('input')
const statusLine = document.querySelector('#status')
const results = document.querySelector('#results')
let selected = 0

function select(at) {
    const rows = results.children
    if (!rows.length) return
    rows[selected]?.setAttribute('aria-selected', 'false')
    selected = (at + rows.length) % rows.length
    const row = rows[selected]
    row.setAttribute('aria-selected', 'true')
    input.setAttribute('aria-activedescendant', row.id)
    row.scrollIntoView({block: 'nearest'})
}

function find() {
    if (!window.flagIndex) return
    const query = input.value.trim().toLowerCase().replace(/\(\)$/, '')
        .replace(/^v(?=\d+\.)/, '').replace(/^([a-z_]\w*)\.(\w+)/, '$1 $2')
    const terms = query.split(/\s+/)
    const matches = []
    for (const [file, id, heading, group, text] of window.flagIndex) {
        const name = heading.toLowerCase()
        const title = (file + ' ' + group + ' ' + heading).toLowerCase()
        const body = text.toLowerCase()
        if (!query && !['Guide#quickstart', 'Guide#manage-memory', 'Library#fn-read_file',
            'Overview#simd', 'Reference#the-memory-checker'].includes(file + '#' + id)) continue
        if (!terms.every(t => title.includes(t) || body.includes(t))) continue
        let score = name === query ? 100 : name.startsWith(query) ? 70 : name.includes(query) ? 55 : 0
        if (query && terms.every(t => title.includes(t))) score += 30
        if (body.includes(query)) score += 8
        if (file === 'Changelog' && name !== query && !name.startsWith(query + '.')) score -= 120
        if (query === '-memory' && id === 'the-memory-checker') score += 150
        if (query === ':=' && id === 'variables-and-assignments') score += 150
        if (file === 'Guide') score += 3
        if (id.startsWith('fn-') && name === query) score += body.startsWith(query) ? 10 : 8
        matches.push({file, id, heading, group, text, score})
    }
    matches.sort((a, b) => b.score - a.score)
    results.replaceChildren()
    input.removeAttribute('aria-activedescendant')
    statusLine.textContent = !query ? 'Suggested topics' : !matches.length ? 'No results. Try a function name or a keyword.' :
        matches.length > 30 ? 'Top 30 of ' + matches.length + ' results' : matches.length + (matches.length === 1 ? ' result' : ' results')
    for (const {file, id, heading, group, text} of matches.slice(0, 30)) {
        const a = link(file + '.html#' + id, heading)
        a.id = 'result-' + results.childElementCount
        a.setAttribute('role', 'option')
        a.tabIndex = -1
        const scope = document.createElement('small')
        scope.textContent = group && group !== heading ? file + ' / ' + group : file
        a.prepend(scope)
        const snippet = document.createElement('span')
        const match = text.toLowerCase().indexOf(query)
        if (query && match >= 0) {
            const mark = document.createElement('mark')
            mark.textContent = text.slice(match, match + query.length)
            const start = Math.max(0, match - 32)
            snippet.append((start ? '…' : '') + text.slice(start, match), mark, text.slice(match + query.length, match + 120))
        } else {
            snippet.textContent = text.slice(0, 150)
        }
        a.append(snippet)
        results.append(a)
    }
    results.scrollTop = 0
    select(0)
}

search.hidden = false
if (/Mac|iPhone|iPad/.test(navigator.platform)) search.querySelector('kbd').textContent = '⌘ K'
search.onclick = () => {
    toggleMenu(false)
    dialog.showModal()
    input.focus()
    input.select()
    if (window.flagIndex) return find()
    statusLine.textContent = 'Loading topics…'
    const script = document.createElement('script')
    script.src = '../assets/search-index.js'
    script.onload = find
    script.onerror = () => { statusLine.textContent = 'Could not load the search index. Close and reopen to retry.' }
    document.head.append(script)
}
document.querySelector('#close').onclick = () => dialog.close()
dialog.onclick = event => {
    const result = event.target.closest('a')
    if (event.target === dialog || result) dialog.close()
    if (result?.href === location.href) navigate()
}
input.oninput = find
input.onkeydown = event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        select(selected + (event.key === 'ArrowDown' ? 1 : -1))
    }
    if (event.key === 'Enter') results.children[selected]?.click()
    if (event.key === 'Escape') {
        event.preventDefault()
        dialog.close()
    }
}
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggleMenu(false)
    if (dialog.open || event.altKey || event.target.matches('input, textarea, [contenteditable]')) return
    if ((event.key === '/' && !event.ctrlKey && !event.metaKey) ||
        (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
        event.preventDefault()
        search.click()
    }
})
