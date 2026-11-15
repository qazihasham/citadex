/** A display figure is a compact quantity, optionally a range or an uncertainty. */
export function isNumberFigure(text: string): boolean {
  const number = '[+−-]?(?:\\d+(?:[.,]\\d+)*|\\.\\d+)(?:[eE][+−-]?\\d+)?'
  const unit = '(?:[%‰]|°?[\\p{L}µμ]+(?:[²³]|\\/[\\p{L}µμ]+)?)'
  const quantity = `[£$€¥]?\\s*${number}\\s*${unit}?`
  return text.trim().split(/\s+/).length <= 6 && new RegExp(`^${quantity}(?:\\s*(?:±|\\+/-|[–−-])\\s*${quantity})?$`, 'u').test(text.trim())
}

export function describesFigure(text: string): boolean { return /\p{L}/u.test(text) && !isNumberFigure(text) }
