// Shared by Electron main and the renderer so capture and output cannot diverge.
function captureSize(aspect) {
  return aspect === "landscape" ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };
}

module.exports = { captureSize };
