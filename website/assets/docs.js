const main = document.querySelector('main')
const sidebar = document.querySelector('#sidebar')
const menu = document.querySelector('#menu')
const outline = document.querySelector('#outline')
const page = document.body.dataset.page

function followBookmark() {
    const hash = location.hash
    if (!hash) return
    const full = '/docs/' + page + '-all'
    if (hash === '#all') location.replace(full)
    else if (hash.startsWith('#all/')) location.replace(full + '#' + hash.slice(5))
    else if (!document.getElementById(hash.slice(1))) location.replace(full + hash)
}

if (page) followBookmark()
window.onhashchange = page ? followBookmark : null

function toggleMenu(open) {
    menu.setAttribute('aria-expanded', open)
    sidebar.classList.toggle('open', open)
}

menu.hidden = false
menu.onclick = () => toggleMenu(!sidebar.classList.contains('open'))
sidebar.onclick = event => {
    if (event.target.closest('a')) toggleMenu(false)
}

const active = sidebar.querySelector('[aria-current]')
if (active && Math.abs(active.offsetTop - sidebar.scrollTop - sidebar.clientHeight / 2) > sidebar.clientHeight / 2 - 20) {
    sidebar.scrollTop = active.offsetTop - sidebar.clientHeight / 2
}

const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
        if (!entry.isIntersecting) continue
        for (const a of outline.querySelectorAll('a')) {
            a.classList.toggle('here', a.hash === '#' + entry.target.parentElement.id)
        }
    }
}, {rootMargin: '-80px 0px -60% 0px'})

for (const a of outline.querySelectorAll('a')) {
    observer.observe(document.getElementById(a.hash.slice(1)).firstElementChild)
}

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
    for (const [file, id, heading, group, text, url] of window.flagIndex) {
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
        matches.push({file, id, heading, group, text, url, score})
    }
    matches.sort((a, b) => b.score - a.score)
    results.replaceChildren()
    input.removeAttribute('aria-activedescendant')
    statusLine.textContent = !query ? 'Suggested topics' : !matches.length ? 'No results. Try a function name or a keyword.' :
        matches.length > 30 ? 'Top 30 of ' + matches.length + ' results' : matches.length + (matches.length === 1 ? ' result' : ' results')
    for (const {file, id, heading, group, text, url} of matches.slice(0, 30)) {
        const a = document.createElement('a')
        a.href = url + '#' + id
        a.textContent = heading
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
    script.src = '/assets/search-index.js'
    script.onload = find
    script.onerror = () => { statusLine.textContent = 'Could not load the search index. Close and reopen to retry.' }
    document.head.append(script)
}
document.querySelector('#close').onclick = () => dialog.close()
dialog.onclick = event => {
    const result = event.target.closest('a')
    if (event.target === dialog || result) dialog.close()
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
document.body.addEventListener('keydown', event => {
    if (event.key === 'Escape') toggleMenu(false)
    if (dialog.open || event.altKey || event.target.matches('input, textarea, [contenteditable]')) return
    if ((event.key === '/' && !event.ctrlKey && !event.metaKey) ||
        (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
        event.preventDefault()
        search.click()
    }
})
