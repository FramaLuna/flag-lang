window.addEventListener('load', async () => {
    try {
        for (const a of document.links) {
            const leaves = a.origin !== location.origin && !a.pathname.endsWith('.gz')
            if (leaves !== (getComputedStyle(a, '::after').content !== 'none')) throw Error('Wrong icon on ' + a.href)
        }
        if (document.querySelector('.topics')) {
            const features = document.querySelectorAll('.topics li')
            if (features.length !== 12) throw Error('Missing features')
            for (const feature of features) {
                const title = feature.querySelector('h3')
                if (title.offsetWidth >= feature.offsetWidth) throw Error('The whole row opens ' + title.textContent)
                title.focus()
                const open = [...document.querySelectorAll('.card')].filter(card => card.offsetHeight)
                if (open.length !== 1 || open[0].parentElement !== feature) throw Error('Wrong card for ' + title.textContent + ', page focused: ' + document.hasFocus())
                const {left, right} = open[0].getBoundingClientRect()
                const code = open[0].querySelector('pre')
                if (left < 0 || right > innerWidth || code.scrollWidth > code.clientWidth) throw Error('Cut off ' + feature.textContent)
                open[0].scrollIntoView({block: 'center'})
                open[0].style.pointerEvents = 'auto'
                const {top, bottom} = open[0].getBoundingClientRect()
                for (let y = top + 9; y < bottom - 9; y += 9) {
                    if (!feature.contains(document.elementFromPoint(left + 40, y))) throw Error('Covered ' + feature.textContent)
                }
                open[0].style.pointerEvents = ''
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
        scrollTo(0, 9999)
        for (const [name, title] of [['Installation', 'Download'], ['Library', 'Standard Library']]) {
            document.querySelector('#sidebar a[href="/docs/' + name + '"]').click()
            await navigation.transition.finished
            if (location.pathname !== '/docs/' + name || !document.querySelector('h1').textContent.startsWith(title)) throw Error('Did not open ' + name)
            if (scrollY || document.querySelector('#search').hidden) throw Error('Did not start ' + name)
        }
        const logo = () => {
            const {x, y, width} = document.querySelector('.brand img').getBoundingClientRect()
            return [x, y, width, document.querySelector('header').offsetHeight].join()
        }
        const place = logo()
        scrollTo(0, 200)
        await new Promise(resolve => setTimeout(resolve, 300))
        document.querySelector('.brand').click()
        await navigation.transition.finished
        if (!document.querySelector('.topics') || document.querySelector('.copy').hidden) throw Error('Did not open the home page')
        if (logo() !== place) throw Error('The logo moved from ' + place + ' to ' + logo())
        document.querySelector('main').remove()
        if (logo() !== place) throw Error('The scrollbar moved the logo from ' + place + ' to ' + logo())
        await navigation.back().finished
        if (location.pathname !== '/docs/Library' || scrollY !== 200) throw Error('Did not go back')
        document.body.dataset.test = 'passed'
    } catch (error) {
        document.body.textContent = String(error)
    }
})
