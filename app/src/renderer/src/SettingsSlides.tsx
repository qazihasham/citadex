import { useEffect, useState } from 'react'
import type { SlidesDefaults } from '../../shared/citadex'
import { SegmentedControl, TextField } from './components'

export function SettingsSlides() {
  const [defaults, setDefaults] = useState<SlidesDefaults>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    let active = true
    void window.citadex.settings.slidesDefaults().then(value => { if (active) setDefaults(value) })
      .catch(() => { if (active) setError('Could not load Slides settings. Go Back and open Settings to try again.') })
    return () => { active = false }
  }, [])

  return <section className="flex min-w-0 flex-col gap-6" aria-labelledby="slides-defaults-title">
    <h2 className="cx-text-sheet-title m-0" id="slides-defaults-title">Slides</h2>
    {defaults && <>
      <TextField label="Slide instructions" multiline recommendedLength={300} placeholder="How should slide text read? For example, short plain phrases, or detailed bullets with technical terms." value={defaults.instructions} onChange={event => {
        const instructions = event.currentTarget.value
        setDefaults(current => current && ({ ...current, instructions }))
        setError(undefined)
        void window.citadex.settings.set('slides.instructions', instructions).catch(() => setError('Could not save Slides settings. Try again.'))
      }} />
      <SegmentedControl label="Slide count" value={String(defaults.slideCount)} onChange={value => {
        const slideCount = Number(value) as SlidesDefaults['slideCount']
        setDefaults(current => current && ({ ...current, slideCount }))
        setError(undefined)
        void window.citadex.settings.set('slides.slideCount', value).catch(() => setError('Could not save Slides settings. Try again.'))
      }} options={[{ value: '8', label: 'About 8' }, { value: '12', label: 'About 12' }, { value: '20', label: 'About 20' }]} />
    </>}
    {error && <p className="m-0 text-meta text-danger" role="alert">{error}</p>}
  </section>
}
