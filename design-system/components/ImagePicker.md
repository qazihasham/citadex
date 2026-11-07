# ImagePicker

A horizontally scrolling row of visual choices, each a picture with a caption (infographic styles, themes).

- Provide `label`, `options` (`{value, label, color? | src? | art?}`) and `value`/`onChange` or `defaultValue`.
- The selected tile gets a 2px `accent` ring and a check badge. With more than four options a round "show more" button scrolls the row.
- Use real previews of the result; never decorative stock images.
