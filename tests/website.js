window.addEventListener('load', async () => {
    try {
        for (const a of document.links) {
            const leaves = a.origin !== location.origin && !a.pathname.endsWith('.gz')
            if (leaves !== (getComputedStyle(a, '::after').content !== 'none')) throw Error('Wrong icon on ' + a.href)
        }
        if (document.querySelector('.topics')) {
            const links = document.querySelectorAll('.topics a')
            const descriptions = [...document.querySelectorAll('.topics p')]
            if (links.length !== 12 || descriptions.length !== links.length) throw Error('Missing features')
            for (const a of links) {
                if (!a.getAttribute('href').startsWith('#')) throw Error('External feature link')
                if (a.hasAttribute('aria-expanded') || getComputedStyle(a, '::after').content !== 'none') {
                    throw Error('Feature has a toggle')
                }
                a.click()
                if (location.hash !== a.hash || descriptions.some(p => !p.offsetHeight)) throw Error(a.href)
                if (document.documentElement.scrollWidth > innerWidth) throw Error('Page overflow at ' + a.hash)
            }
            document.body.dataset.test = 'passed'
            return
        }
        if (window.flagIndex || document.querySelector('script[src]')) throw Error('Search loaded before use')
        search.click()
        if (!window.flagIndex) {
            await new Promise((resolve, reject) => {
                const index = document.querySelector('script[src$="search-index.js"]')
                index.addEventListener('load', resolve)
                index.addEventListener('error', reject)
            })
        }
        if (results.querySelectorAll('a[href$="#simd"]').length !== 1) throw Error('Repeated SIMD suggestion')
        for (const term of ['sin', 'cos', 'pow', 'sqrt', 'all', 'ends_with', 'upper', 'trim_end', 'fs.read_file()']) {
            input.value = term
            input.dispatchEvent(new Event('input'))
            const name = term === 'fs.read_file()' ? 'read_file' : term
            const first = results.firstElementChild
            if (!first.hash.startsWith('#fn-' + name)) throw Error(term + ' found ' + first.hash)
            if (term === 'sqrt' && !first.getAttribute('href').startsWith('/docs/Library-math#')) throw Error('sqrt outside math')
        }
        const current = document.querySelector('.release').textContent.match(/\d+\.\d+/)[0]
        for (const version of ['0.1.0', current, 'v0.9.0']) {
            input.value = version
            input.dispatchEvent(new Event('input'))
            const first = results.firstElementChild
            if (!/^\/docs\/Changelog(-\d+)?#/.test(first.getAttribute('href'))) throw Error(version + ' found ' + first.href)
        }
        dialog.close()
        if (document.getElementById('functions')) throw Error('Fetched the entire manual')
        if (!document.querySelector('#all[href="/docs/Overview-all"]')) throw Error('No full manual link')
        if (!document.querySelector('.directory a[href="/docs/Overview-functions#functions"]')) throw Error('No chapter link')
        document.body.dataset.test = 'passed'
    } catch (error) {
        document.body.textContent = String(error)
    }
})
