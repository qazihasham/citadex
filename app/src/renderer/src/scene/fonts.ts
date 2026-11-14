import jetbrainsMono400 from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2?url'
import font0 from '@fontsource/kalam/files/kalam-latin-700-normal.woff2?url'
import font1 from '@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-400-normal.woff2?url'
import font2 from '@fontsource/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-700-normal.woff2?url'
import font3 from '@fontsource/fredoka/files/fredoka-latin-400-normal.woff2?url'
import font4 from '@fontsource/fredoka/files/fredoka-latin-500-normal.woff2?url'
import font5 from '@fontsource/fredoka/files/fredoka-latin-600-normal.woff2?url'
import font6 from '@fontsource/fredoka/files/fredoka-latin-700-normal.woff2?url'
import font7 from '@fontsource/nunito/files/nunito-latin-400-normal.woff2?url'
import font8 from '@fontsource/nunito/files/nunito-latin-500-normal.woff2?url'
import font9 from '@fontsource/nunito/files/nunito-latin-600-normal.woff2?url'
import font10 from '@fontsource/nunito/files/nunito-latin-700-normal.woff2?url'
import font11 from '@fontsource/space-grotesk/files/space-grotesk-latin-400-normal.woff2?url'
import font12 from '@fontsource/space-grotesk/files/space-grotesk-latin-500-normal.woff2?url'
import font13 from '@fontsource/space-grotesk/files/space-grotesk-latin-600-normal.woff2?url'
import font14 from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2?url'
import font15 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url'
import font16 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url'
import font17 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url'
import font18 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url'
import font19 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff2?url'
import font20 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff2?url'
import font21 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff2?url'
import font22 from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2?url'
import font23 from '@fontsource/quicksand/files/quicksand-latin-400-normal.woff2?url'
import font24 from '@fontsource/quicksand/files/quicksand-latin-500-normal.woff2?url'
import font25 from '@fontsource/quicksand/files/quicksand-latin-600-normal.woff2?url'
import font26 from '@fontsource/quicksand/files/quicksand-latin-700-normal.woff2?url'
import font27 from '@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff2?url'
import font28 from '@fontsource/source-serif-4/files/source-serif-4-latin-500-normal.woff2?url'
import font29 from '@fontsource/source-serif-4/files/source-serif-4-latin-600-normal.woff2?url'
import font30 from '@fontsource/source-serif-4/files/source-serif-4-latin-700-normal.woff2?url'
import font31 from '@fontsource/source-sans-3/files/source-sans-3-latin-400-normal.woff2?url'
import font32 from '@fontsource/source-sans-3/files/source-sans-3-latin-500-normal.woff2?url'
import font33 from '@fontsource/source-sans-3/files/source-sans-3-latin-600-normal.woff2?url'
import font34 from '@fontsource/source-sans-3/files/source-sans-3-latin-700-normal.woff2?url'
import font35 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff2?url'
import font36 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff2?url'
import font37 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff2?url'
import font38 from '@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff2?url'
import font39 from '@fontsource/shantell-sans/files/shantell-sans-latin-400-normal.woff2?url'
import font40 from '@fontsource/shantell-sans/files/shantell-sans-latin-700-normal.woff2?url'
import font41 from '@fontsource/lexend/files/lexend-latin-400-normal.woff2?url'
import font42 from '@fontsource/lexend/files/lexend-latin-700-normal.woff2?url'
import lora400 from '@fontsource/lora/files/lora-latin-400-normal.woff2?url'
import merriweather400 from '@fontsource/merriweather/files/merriweather-latin-400-normal.woff2?url'
import robotoSlab400 from '@fontsource/roboto-slab/files/roboto-slab-latin-400-normal.woff2?url'
import workSans400 from '@fontsource/work-sans/files/work-sans-latin-400-normal.woff2?url'
import lora700 from '@fontsource/lora/files/lora-latin-700-normal.woff2?url'
import merriweather700 from '@fontsource/merriweather/files/merriweather-latin-700-normal.woff2?url'
import robotoSlab700 from '@fontsource/roboto-slab/files/roboto-slab-latin-700-normal.woff2?url'
import workSans700 from '@fontsource/work-sans/files/work-sans-latin-700-normal.woff2?url'
export const bundledFontFamilies = ['Kalam', 'Atkinson Hyperlegible Next', 'Fredoka', 'Nunito', 'Space Grotesk', 'Inter', 'Plus Jakarta Sans', 'Quicksand', 'Source Serif 4', 'Source Sans 3', 'IBM Plex Sans', 'Shantell Sans', 'Lexend', 'Lora', 'Merriweather', 'Roboto Slab', 'Work Sans'] as const
const addedFonts = { Lora: [lora400, lora700], Merriweather: [merriweather400, merriweather700], 'Roboto Slab': [robotoSlab400, robotoSlab700], 'Work Sans': [workSans400, workSans700] } as const
const requestedFonts = new Set<string>()
export function loadBundledFont(family: string): void {
  const files = addedFonts[family as keyof typeof addedFonts]
  if (!files || typeof FontFace === 'undefined' || !('fonts' in document)) return
  for (const [index, file] of files.entries()) {
    const weight = index === 0 ? '400' : '700'
    const request = `${family}-${weight}`
    if (requestedFonts.has(request) || [...document.fonts].some(face => face.family === family && face.weight === weight)) continue
    requestedFonts.add(request)
    const face = new FontFace(family, `url("${file}")`, { weight })
    void face.load().then(loaded => document.fonts.add(loaded)).catch(() => { requestedFonts.delete(request) })
  }
}
export const fontFaceCss = `@font-face { font-family: "Kalam"; src: url("${font0}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Atkinson Hyperlegible Next"; src: url("${font1}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Atkinson Hyperlegible Next"; src: url("${font2}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Fredoka"; src: url("${font3}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Fredoka"; src: url("${font4}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Fredoka"; src: url("${font5}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Fredoka"; src: url("${font6}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Nunito"; src: url("${font7}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Nunito"; src: url("${font8}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Nunito"; src: url("${font9}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Nunito"; src: url("${font10}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Space Grotesk"; src: url("${font11}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Space Grotesk"; src: url("${font12}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Space Grotesk"; src: url("${font13}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Space Grotesk"; src: url("${font14}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Inter"; src: url("${font15}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Inter"; src: url("${font16}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Inter"; src: url("${font17}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Inter"; src: url("${font18}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Plus Jakarta Sans"; src: url("${font19}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Plus Jakarta Sans"; src: url("${font20}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Plus Jakarta Sans"; src: url("${font21}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Plus Jakarta Sans"; src: url("${font22}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Quicksand"; src: url("${font23}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Quicksand"; src: url("${font24}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Quicksand"; src: url("${font25}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Quicksand"; src: url("${font26}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Source Serif 4"; src: url("${font27}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Source Serif 4"; src: url("${font28}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Source Serif 4"; src: url("${font29}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Source Serif 4"; src: url("${font30}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Source Sans 3"; src: url("${font31}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Source Sans 3"; src: url("${font32}") format("woff2"); font-weight: 500; }
@font-face { font-family: "Source Sans 3"; src: url("${font33}") format("woff2"); font-weight: 600; }
@font-face { font-family: "Source Sans 3"; src: url("${font34}") format("woff2"); font-weight: 700; }
@font-face { font-family: "IBM Plex Sans"; src: url("${font35}") format("woff2"); font-weight: 400; }
@font-face { font-family: "IBM Plex Sans"; src: url("${font36}") format("woff2"); font-weight: 500; }
@font-face { font-family: "IBM Plex Sans"; src: url("${font37}") format("woff2"); font-weight: 600; }
@font-face { font-family: "IBM Plex Sans"; src: url("${font38}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Shantell Sans"; src: url("${font39}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Shantell Sans"; src: url("${font40}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Lexend"; src: url("${font41}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Lexend"; src: url("${font42}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Lora"; src: url("${lora400}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Lora"; src: url("${lora700}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Merriweather"; src: url("${merriweather400}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Merriweather"; src: url("${merriweather700}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Roboto Slab"; src: url("${robotoSlab400}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Roboto Slab"; src: url("${robotoSlab700}") format("woff2"); font-weight: 700; }
@font-face { font-family: "Work Sans"; src: url("${workSans400}") format("woff2"); font-weight: 400; }
@font-face { font-family: "Work Sans"; src: url("${workSans700}") format("woff2"); font-weight: 700; }
@font-face { font-family: "JetBrains Mono"; src: url("${jetbrainsMono400}") format("woff2"); font-weight: 400; }`
