if (location.protocol === 'https:' && !navigator.connection?.saveData) {
    const seen = new Set([location.pathname])
    let pending
    function prefetch(event) {
        const a = event.target.closest('a')
        if (!a || a.origin !== location.origin || !a.pathname.endsWith('.html') || seen.has(a.pathname)) return
        clearTimeout(pending)
        pending = setTimeout(() => {
            if (!a.matches(':hover, :focus')) return
            seen.add(a.pathname)
            const hint = document.createElement('link')
            hint.rel = 'prefetch'
            hint.href = a.pathname
            document.head.append(hint)
        }, 65)
    }
    document.addEventListener('pointerover', prefetch)
    document.addEventListener('focusin', prefetch)
}
