# Citadex Notebook

**A private research notebook that runs on your own PC.** Add your papers, ask questions about them, and turn them into podcasts, videos and slide decks. Everything runs on your computer. Nothing is sent to the cloud.

![Home screen with projects and notebooks](docs/screenshots/home.png)

## Why Citadex?

Reading is slow, and research piles up. Citadex helps you take in your papers in new ways: listen to them, watch them, or ask them questions. Every answer points back to the exact page it came from, so you can check it.

- **Private.** Your files never leave your computer. There is no account, no cloud and no tracking.
- **Offline.** It works without the internet. All the AI models run on your own graphics card.
- **Cited.** Answers, podcasts, videos and slides show where each fact came from.
- **Free.** No subscription. No usage limits.

## What you can do

### Ask questions and get cited answers

Pick the papers you want to ask about and type a question. The answer cites the passages it used. Hover a citation number to see the quote. Click it to open the paper at that page, with the passage highlighted.

![A chat answer with numbered citations and a quote preview](docs/screenshots/chat.png)

### Turn papers into a podcast

Make a "Deep Dive" conversation about your papers, with 2 to 4 hosts. Each host has a voice and a role, such as the lead, a curious co-host or a skeptic. The player shows a live transcript, and each line links to its source.

![The podcast player with a transcript and citations](docs/screenshots/podcast.png)

### Make an explainer video

Citadex writes a script, builds the slides, records a presenter and renders an MP4 video. Pick the length (3 to 25 minutes, or your own), the format (16:9 or 9:16), a theme and an illustration style. You can also upload your own slide deck and have it explained, with a laser pointer and highlights on the right text.

![The video player showing a slide and the transcript](docs/screenshots/video.png)

### Create slide decks

Get a slide deck from your papers, with figures taken from the papers themselves. Citadex explains why it picked each figure. Export to PowerPoint (with speaker notes) or PDF.

![A slide with a figure from the source paper](docs/screenshots/slides.png)

### Keep your library in one place

Every paper is stored once, then used in as many notebooks as you like. Citadex fills in titles, authors and years for you. It also finds duplicates and imports and exports BibTeX for your reference manager. You can tag papers, group notebooks into projects and keep your own notes next to a chat.

![The library with paper titles, authors and tags](docs/screenshots/library.png)

### Make it your own

Choose the default podcast hosts and their roles, and write your own roles. Edit the eight built-in themes for videos and slides, or make new ones with your own colours, fonts and illustration style.

![Settings for the default podcast hosts and roles](docs/screenshots/voices.png)

## Supported files

PDF, Word (DOCX), PowerPoint (PPTX) and Excel (XLSX). Equations, tables and figures in PDFs are picked up too.

## What you need

Citadex is built and tested on this setup:

- Windows 10 or 11
- An NVIDIA graphics card with 12 GB of memory (tested on an RTX 4070)
- 32 GB of RAM
- About 50 GB of free disk space for the app and its AI models

## Status

Citadex is in active development and is not ready to download yet. There is no installer, and setup is still manual. The app runs on Electron, React and TypeScript, with these local engines:

- [llama.cpp](https://github.com/ggml-org/llama.cpp) for chat and writing scripts (Qwen3.5-9B) and for search (EmbeddingGemma)
- [audio.cpp](https://huggingface.co/audio-cpp) for voices (Higgs Audio v3)
- [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp) for illustrations (FLUX.2 klein, or Z-Image Turbo)
- [Docling](https://github.com/docling-project/docling) for reading documents
- [LibreOffice](https://www.libreoffice.org/) for turning PowerPoint files into pages

The models and their sources are listed in [models/MANIFEST.md](models/MANIFEST.md) and [docs/MODELS.md](docs/MODELS.md).

To run it from source, see the project commands in [AGENTS.md](AGENTS.md). The first time it runs, a Setup screen checks your folders, graphics card and models.

Voice samples for the podcast hosts are not included in this repository. To use podcasts and videos, add your own short voice clips to `app/resources/voices/`. [catalogue.json](app/resources/voices/catalogue.json) lists the file names and the words each clip should say.

## Future roadmap

What's done so far:

- **Milestone 1:** notebooks, cited chat and Deep Dive podcasts
- **Milestone 1.5:** the library, tags, notes, BibTeX and duplicate checks
- **Milestone 2 (finishing now):** videos, slide decks, themes and the job queue

What's next:

- **More podcast formats:** Brief, Debate, Critique, Lecture and Interview.
- **Pause and ask:** pause a podcast and ask a question about what you just heard.
- **Quick quizzes:** short check-your-understanding quizzes between podcasts and videos.
- **Works with other AI apps:** connect Claude, ChatGPT and other tools through MCP, and optionally use cloud models if you choose to.
- **Stronger fact-checking:** check every claim against its source before it reaches you.
- **Study tools:** quizzes, flashcards and an interactive board.
- **Research workspace:** highlights and notes on PDFs, linked notes, a knowledge graph and search across everything.
- **Easy install:** a one-click installer that downloads the models for you.

## Credits

The screenshots use openly licensed research papers (CC BY), listed in [fixtures/golden/README.md](fixtures/golden/README.md), plus other published papers shown by title only.

Each model and engine keeps its own licence. Some models, including the Higgs Audio voice model, allow only non-commercial use.

## License

Citadex Notebook is released under the [MIT License](LICENSE).
