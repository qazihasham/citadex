# Electron, React and TypeScript, with native engines as separate processes

The app is Electron with React and TypeScript, packaged for Windows. The models run in native engines (llama.cpp, audio.cpp, stable-diffusion.cpp) as separate processes driven by the main process, and Python is used only as a small CPU-only sidecar for Docling. Electron was chosen over Tauri because video rendering (Remotion) needs Node anyway and the design system's reference components are React. Keeping engines out of process means a crashed engine cannot take the app down and can be restarted mid-job.
