/** Limits count displayed rows, including blank lines and excerpt ellipses. */
export function fitCodeListing(code: string, aspect: 'landscape' | 'portrait', fontSize: number, minimumSize: number, fits: (size: number) => boolean = () => true) {
  const rows = code.split(/\r\n|\n|\r/)
  const characters = Math.max(0, ...rows.map(row => {
    let column = 0
    for (const character of row) column += character === '\t' ? 8 - column % 8 : 1
    return column
  }))
  const [normalLines, normalCharacters, maximumLines, maximumCharacters] = aspect === 'landscape' ? [16, 70, 20, 80] : [12, 40, 15, 48]
  if (rows.length > maximumLines || characters > maximumCharacters) return { fontSize: minimumSize, overflow: true }
  const reduction = Math.max(0, (rows.length - normalLines) / (maximumLines - normalLines), (characters - normalCharacters) / (maximumCharacters - normalCharacters))
  const preferred = fontSize - (fontSize - minimumSize) * reduction
  if (fits(preferred)) return { fontSize: preferred, overflow: false }
  if (!fits(minimumSize)) return { fontSize: minimumSize, overflow: true }
  let low = minimumSize
  let high = preferred
  for (let pass = 0; pass < 16; pass++) {
    const middle = (low + high) / 2
    if (fits(middle)) low = middle
    else high = middle
  }
  return { fontSize: low, overflow: false }
}
