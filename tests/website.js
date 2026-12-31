window.addEventListener('load', async () => {
    try {
        if (document.querySelector('.topics')) {
            const links = document.querySelectorAll('.topics a')
            if (!links.length) throw Error('No feature links')
            for (const a of links) {
                if (!a.getAttribute('href').startsWith('#')) throw Error('External feature link')
                a.click()
                const open = document.querySelectorAll('.topics p:not([hidden])')
                if (location.hash !== a.hash || open.length !== 1 || !open[0].closest(a.hash)) throw Error(a.href)
                if (document.documentElement.scrollWidth > innerWidth) throw Error('Page overflow at ' + a.hash)
                a.click()
                if (!open[0].hidden) throw Error('Could not collapse ' + a.hash)
            }
            document.body.dataset.test = 'passed'
            return
        }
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
            if (term === 'sqrt' && !first.querySelector('small').textContent.includes('math')) throw Error('sqrt outside math')
        }
        const current = document.querySelector('.release').textContent.match(/\d+\.\d+/)[0]
        for (const version of ['0.1.0', current, 'v0.9.0']) {
            input.value = version
            input.dispatchEvent(new Event('input'))
            const first = results.firstElementChild
            if (!first.getAttribute('href').startsWith('Changelog.html#')) throw Error(version + ' found ' + first.href)
        }
        dialog.close()
        for (const selector of ['#all', '#outline a[href$="functions"]']) {
            const moved = new Promise(resolve => window.addEventListener('hashchange', resolve, {once: true}))
            document.querySelector(selector).click()
            await moved
            if (chapters.some(section => section.hidden)) throw Error('Left full manual at ' + location.hash)
        }
        if (!location.hash.endsWith('functions')) throw Error('Did not reach Functions')
        document.body.dataset.test = 'passed'
    } catch (error) {
        document.body.textContent = String(error)
    }
})
