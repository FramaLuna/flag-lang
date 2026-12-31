const copy = document.querySelector('.copy')
const statusText = copy.querySelector('span')
let timer
function reset() {
    clearTimeout(timer)
    statusText.textContent = 'Copy'
    copy.classList.remove('copied')
}
document.querySelector('.examples').onchange = reset
copy.hidden = false
copy.onclick = async () => {
    const code = document.querySelector('input:checked + label + .sample code')
    let copied = false
    try {
        await navigator.clipboard.writeText(code.textContent)
        copied = true
    } catch {
        const range = document.createRange()
        range.selectNodeContents(code)
        const selection = getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        copied = document.execCommand('copy')
        if (copied) selection.removeAllRanges()
    }
    statusText.textContent = copied ? 'Copied' : 'Selected'
    copy.classList.toggle('copied', copied)
    clearTimeout(timer)
    timer = setTimeout(reset, 1500)
}
