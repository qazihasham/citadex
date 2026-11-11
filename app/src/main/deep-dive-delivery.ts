const OPENERS = ['So,', 'Well,', 'Hmm,', 'Um,', 'Uh,', 'Right, so', "Let's see, so", 'I mean,', 'You know,']
const OPENER_PROBABILITY = 1 / 6
const MID_HESITATION_PROBABILITY = 1 / 10
const LONG_PAUSE_PROBABILITY = 1 / 8
const ORDINARY_GAP = [0.15, 0.35] as const
const QUESTION_GAP = [0.3, 0.5] as const
const LONG_GAP = [0.6, 0.85] as const

interface DeliveryUnit { text: string; fixed?: boolean }
interface DeliveryTurn { units: DeliveryUnit[] }

function seededRandom(seed: string): () => number {
  let hash = 2166136261
  for (const character of seed) {
    hash ^= character.charCodeAt(0)
    hash = Math.imul(hash, 16777619)
  }
  let state = hash >>> 0
  return () => {
    state += 0x6D2B79F5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function inRange(random: () => number, [minimum, maximum]: readonly [number, number]): number {
  return minimum + random() * (maximum - minimum)
}

export function addFillers(turns: DeliveryTurn[], seed: string): string[][] {
  const openerRandom = seededRandom(`${seed}:openers`)
  const hesitationRandom = seededRandom(`${seed}:hesitations`)
  const voiced = turns.map(turn => turn.units.map(unit => unit.text))
  let previousOpenerIndex = -2
  const recentOpeners: { index: number; text: string }[] = []

  for (let turnIndex = 0; turnIndex < turns.length; turnIndex++) {
    const units = turns[turnIndex].units
    if (turnIndex > 0 && turnIndex < turns.length - 1) {
      const firstSpokenUnit = units.findIndex(unit => !unit.fixed)
      if (firstSpokenUnit >= 0 && turnIndex - previousOpenerIndex > 1 && openerRandom() < OPENER_PROBABILITY) {
        const available = OPENERS.filter(opener => recentOpeners.every(previous =>
          turnIndex - previous.index > 6 || previous.text !== opener))
        if (available.length) {
          const opener = available[Math.floor(openerRandom() * available.length)]
          voiced[turnIndex][firstSpokenUnit] = `${opener} ${voiced[turnIndex][firstSpokenUnit]}`
          previousOpenerIndex = turnIndex
          recentOpeners.push({ index: turnIndex, text: opener })
        }
      }
    }

    if (units.length > 1 && hesitationRandom() < MID_HESITATION_PROBABILITY) {
      const laterUnits = units.map((unit, index) => ({ unit, index })).filter(({ unit, index }) => index > 0 && !unit.fixed)
      if (laterUnits.length) {
        const { index } = laterUnits[Math.floor(hesitationRandom() * laterUnits.length)]
        const filler = hesitationRandom() < 0.5 ? 'uh,' : 'um,'
        // Keep capitalization when it could be a proper noun or acronym.
        voiced[turnIndex][index] = `${filler} ${voiced[turnIndex][index]}`
      }
    }
  }
  return voiced
}

export function turnGaps(turns: DeliveryTurn[], seed: string): number[] {
  const random = seededRandom(seed)
  const gaps: number[] = []
  let previousWasLong = false
  for (let index = 0; index < turns.length - 1; index++) {
    const isQuestion = turns[index].units.at(-1)?.text.trimEnd().endsWith('?') ?? false
    const isLong: boolean = !previousWasLong && random() < LONG_PAUSE_PROBABILITY
    const range = isLong ? LONG_GAP : isQuestion ? QUESTION_GAP : ORDINARY_GAP
    gaps.push(inRange(random, range))
    previousWasLong = isLong
  }
  return gaps
}
