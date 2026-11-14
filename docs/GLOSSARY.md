# Citadex Notebook

An offline research notebook for one PhD student: it keeps their documents in one place and turns them into grounded answers, audio, video, slides and study material. "Citadex" is the accepted shorthand.

## Language

### Library and Sources

**Library**:
Every Source the user has imported, each held exactly once, whether or not any Notebook uses it. It is the only place a Source lives.
_Avoid_: collection, corpus, shelf

**Source**:
One imported document (PDF, DOCX, PPTX or XLSX) in the Library, or a Note the user turned into a Source. When it is an academic paper it also carries Bibliographic details. A Source made from a Note is shown as "Your note" wherever it is cited, so it is never mistaken for a paper.
_Avoid_: paper (as a separate object), document, file

**Bibliographic details**:
A Source's citation facts: type, authors, year, venue, volume, issue, pages, DOI, URL and Citation key. Each comes from the user's edit, a BibTeX import, the PDF's own metadata, or the AI reading the first two pages, and is kept only if it appears on those pages word for word. A detail that can't be found stays empty; it is never guessed.
_Avoid_: metadata, reference, citation

**Citation key**:
The short name a Source has in BibTeX, such as `ferrara2024large`. Made once and never changed except by the user.
_Avoid_: bib key, cite key

**Possible duplicate**:
A Source whose file differs from another's but which is probably the same work: the same DOI, or the same title, first author and year (a preprint and its published version). The user keeps both or replaces the older with the newer. Identical files never become two Sources at all.
_Avoid_: duplicate (alone), copy

**Code listing**:
A block of program code inside a Source, kept exactly with its line breaks, indentation and line numbers, and its language when known. Found during Enrichment. The Code Slide layout shows one, never code the AI wrote.
_Avoid_: snippet, code sample

**Enrichment**:
The background step after a Source is Ready that adds equations as LaTeX, table structure, Code listings, and figures with their descriptions, then re-indexes the Source. The Source stays usable throughout.
_Avoid_: processing, post-processing

**Figure description**:
Text the AI writes about one figure in a Source. It helps find figures and passages, but it is never a citation's quote: claims cite the Source's own words, such as the caption.
_Avoid_: caption (which is the Source's own text), alt text

**Figure catalogue**:
Every figure found in a PDF Source, each with its full-resolution image, page, position, caption and Figure description.
_Avoid_: image list, gallery

**Source title**:
The name a Source is shown by. The first of these that exists wins: a title the user set; the title the AI finds on the first two pages, kept only if it appears there word for word; the title the parser finds; the title in the file's properties; the original filename. The stored file is never renamed.
_Avoid_: filename, name

**Notebook-only Source**:
A Source that belongs to one Notebook and is not in the Library. Its file stays where the user keeps it and is read from there. It is indexed for that Notebook only and cannot be used in, copied or moved to another Notebook. It can later be added to the Library, which turns it into an ordinary Source; copying or moving it offers to do that first. Removing it from its Notebook sends it to Trash; the user's file is never touched.
_Avoid_: temporary source, linked source, local source

**Source tag**:
A user-made label for a Source's subject area, such as HCI, AI or CG. Separate from Notebook tags.
_Avoid_: topic, category

**Trash**:
Where deleted Sources, Notebooks, Chats and Artifacts wait for 30 days before they are purged for good, and from which they can be restored.
_Avoid_: archive, bin

### Notebooks and Projects

**Home**:
The screen the app opens on: Projects, then Recent Notebooks, then all Notebooks.
_Avoid_: dashboard, start page

**Recent Notebooks**:
The Notebooks with the latest activity, newest first. Activity is creating, renaming or editing the Notebook, adding a Source, or making an Artifact in it.
_Avoid_: recents, history

**Project**:
A named group of Notebooks, and nothing else. It holds no Sources of its own; a Notebook belongs to at most one Project.
_Avoid_: folder, workspace

**Notebook**:
A workspace that uses a chosen set of Sources from the Library and holds its own Chats, Notes and Artifacts.
_Avoid_: workspace, session, lab notebook

**Notebook tag**:
A user-made label for the kind of Notebook, such as Research, Industry or Personal. Separate from Source tags.
_Avoid_: category, label

**Copy to Notebook**:
Making a Source part of another Notebook as well. Nothing is duplicated; both Notebooks use the same Source.
_Avoid_: add to notebook, duplicate

**Move to Notebook**:
Copy to Notebook, then remove the Source from the Notebook it came from.

**Remove from Notebook**:
Taking a Source out of a Notebook. The Source stays in the Library.
_Avoid_: delete (which means sending to Trash)

**Delete from Library**:
Sending a Source to Trash. It leaves every Notebook that uses it, and comes back to those Notebooks if restored within 30 days. The user's own file outside the Library is never touched.
_Avoid_: remove

### Chats, Notes and Artifacts

**Chat**:
One conversation inside a Notebook. A Notebook can have many Chats; they share nothing except the Notebook's Sources.
_Avoid_: thread, conversation (as a noun for the object)

**Linked Chat**:
The Chat that belongs to one podcast or video Artifact, made on the first pause-and-ask question about it. Every later question about that Artifact goes there.
_Avoid_: podcast chat, side chat

**Source selection**:
The Sources ticked for use. Each Chat keeps its own; the Studio keeps one per Notebook, shared by all its tools. A Source newly added to the Notebook starts ticked in every selection.
_Avoid_: filter, scope

**Note**:
An Artifact holding the user's own writing. It can be turned into a Source, which puts a copy of it in the Library; that copy changes only when the user chooses Update Source.
_Avoid_: memo, notebook

**Annotation**:
A highlight or margin note on a page of a Source.
_Avoid_: note, comment

**Studio**:
The panel of tools that make Artifacts in a Notebook, such as Audio, Video, Slides, study tools and Interactive Boards.
_Avoid_: tools, generators

**Artifact**:
Anything kept in a Notebook's Artifacts list, whether a Studio tool made it (podcast, video, slide deck, quiz) or the user wrote it (a Note, a blank Interactive Board).
_Avoid_: output, generation, result

**Verification report**:
The record kept with every generated Artifact of which claims were checked against which passages, and what was repaired or cut.
_Avoid_: fact-check, audit

**Job**:
One Artifact being made by a Studio tool, from when it is started until it is done, failed or cancelled.
_Avoid_: task, generation, render

**Queue**:
The ordered list of Jobs across all Notebooks, run one at a time. Chat always gets the GPU before the next Job step. **Pause queue** stops the running Job, frees the GPU and starts nothing until resumed; pausing one Job frees the GPU and lets the next one start.
_Avoid_: job list, scheduler

**Interactive Board**:
An Artifact of movable, editable cards (text, figures, links), started blank or filled by the AI from the Sources. It covers mind maps, infographics and ideation canvases.
_Avoid_: infographic, mind map, canvas, board (alone)

### Podcasts

**Host**:
A speaking slot in a podcast, numbered Host 1 to Host 4. Each Host has a Voice and a Role, and Hosts call each other by their Voice's name.
_Avoid_: speaker, persona, character

**Voice**:
One entry in the Voice library: a fixed name, a one-line description and a sample clip the user can preview, in which the Voice says its name. A Voice appears at most once in a Line-up.
_Avoid_: speaker, voice model

**Voice library**:
The built-in set of Voices that Hosts are chosen from.
_Avoid_: voice bank, voice list

**Role**:
What a Host does in the conversation, such as leading and explaining, or asking the listener's questions. A Role is a name plus one or two sentences of instructions that shape only tone and focus; grounding rules always win over them. Roles are kept in Settings, where the user can add, edit and delete them, and restore a predefined Role to its default instructions. There can be more Roles than Hosts, and a Line-up can use a Role more than once.
_Avoid_: persona, character, job

**Predefined Role**:
A Role that ships with Citadex, with recommended instructions: Lead, Curious co-host, Skeptic, Practitioner, Connector and Summariser. The user can edit or delete it, restore its default instructions, or bring back all deleted ones.
_Avoid_: built-in role, preset role, template

**Role instructions**:
The one or two sentences that tell a Host how to behave. About 300 characters is recommended, not enforced.
_Avoid_: role prompt, system prompt

**Line-up**:
The Hosts in one podcast, each with its Voice and Role. Each podcast can change it, and the podcast Artifact keeps a copy of the Line-up it used, Role instructions included.
_Avoid_: cast, host settings

**Default Line-up**:
The Line-up kept in Settings that every new podcast starts from: a Host count (2 unless changed) and a Voice and Role for each of the four Host slots. It starts as Host 1 = Lead and Host 2 = Curious co-host, then Host 3 = Skeptic and Host 4 = Practitioner.
_Avoid_: default hosts, preset

**Focus**:
An optional note, written for one podcast, video or slide deck, about what it should concentrate on, such as the methods or how two papers compare. It steers which findings are picked and how the script, slides and narration are written, but never overrides grounding. The Artifact keeps it. About 300 characters is recommended, not enforced.
_Avoid_: prompt, custom instructions, topic

**Slide instructions**:
An optional note, written for one slide deck or video, about how slide text should read: short or detailed, plain words or technical terms, few or many sub-bullets. Focus says what to cover; Slide instructions say how the slides read. Settings › Slides holds the default. About 300 characters is recommended, not enforced.
_Avoid_: slide prompt, slide style, text density

**Slide layout**:
How one slide arranges its content, for example Statement, Text and picture, Big number or Steps. Every slide in a deck or video has exactly one. The AI picks it per slide from a fixed set, and Slide instructions can steer the choice. A layout is separate from the Artifact theme: any layout works in any theme.
_Avoid_: template, slide type, slide kind

**Teaching style**:
How the Presenter speaks in a video: Simple (plain words, terms explained), Standard or Expert (assumes the field's vocabulary). Standard is the default.
_Avoid_: level, tone, audience

**Slides to video**:
A video made by the Presenter explaining a slide deck that is a Source (PPTX or PDF), shown page by page as it is, drawing on the Notebook's other Sources.
_Avoid_: lecture mode, deck narration

**Presenter**:
The one speaker in a video, with a Voice from the Voice library. Not a Host.
_Avoid_: narrator, host

**Default Presenter**:
The Voice every new video's Presenter starts with, kept in Settings › Video. Each video can change it.
_Avoid_: default narrator

**Illustration**:
A picture the AI draws for a video or slide deck. It is a concept sketch only (objects, metaphors, scenes) and never shows data, charts, numbers or words. Facts on screen come from cited text or a Source's own figures.
_Avoid_: image, figure, generated figure

**Illustration style**:
How Illustrations are drawn, such as manga, soft 3D clay or marker outline. Each Artifact theme suggests one; the user can choose another.
_Avoid_: theme, look

**Artifact theme**:
A named look for videos and slide decks: colours, fonts and shapes, plus a default Illustration style and the colours every Illustration is drawn in, so pictures match the slides. One Artifact theme drives both videos and slides. The user picks one when generating and can edit them in Settings. There are eight: Paper, Vivid, Bold, Calm, Whiteboard, Cozy, Academic and Night. Not the app's own Theme.
_Avoid_: generation theme, style, template

### Screens and areas

Names for the parts of the interface. Use them in tickets, specs and UI talk. Each area's root element carries the name in brackets as `data-area` in code, so an area can be found by searching for it.

**Home screen** (`home`):
The start screen: the App bar above the Notebooks tab or the Library tab.

**App bar** (`app-bar`):
The top bar of the Home screen: the brand, the Notebooks and Library tabs, the Library search, and the Trash and Settings buttons.

**Notebooks tab** (`home-notebooks`):
Home's Projects, Recent Notebooks and Notebooks, shown as cards.

**Project view** (`project-view`):
Home narrowed to one Project, with the Project's name in the header and its Notebooks below.

**Library tab** (`home-library`):
Home's list of every Library Source, with the Selection bar when Sources are ticked.

**Selection bar** (`selection-bar`):
The bar that appears over the Library tab while Sources are ticked, with bulk actions.

**Notebook screen** (`notebook`):
One Notebook: the Notebook header above the Sources panel, the Conversation panel and the Studio panel.

**Notebook header** (`notebook-header`):
The top of the Notebook screen: back button, Notebook title, its Notebook tags and the ⋯ menu.

**Sources panel** (`sources-panel`):
The left panel of the Notebook screen. It holds the Notebook Sources list (`notebook-sources`) and the Chats list (`chats-list`).
_Avoid_: left sidebar

**Conversation panel** (`conversation-panel`):
The centre column of the Notebook screen: the Chat header (`chat-header`), the messages (`messages`) and the Composer (`composer`). The Source viewer and the Note editor open here too.
_Avoid_: chat panel, centre panel

**Composer** (`composer`):
The question box at the bottom of the Conversation panel.

**Studio panel** (`studio-panel`):
The right panel of the Notebook screen: the Studio tools (`studio-tools`) and the Artifacts list (`artifacts-list`).
_Avoid_: right sidebar

**Rail** (`rail`):
A side panel collapsed to a 56px strip of icon buttons.

**Source viewer** (`source-viewer`):
Shows one Source's pages (with zoom) and, for PDFs, its Figures tab. Opens in the Conversation panel or over the Library tab.

**Note editor** (`note-editor`):
Edits one Note in the Conversation panel.

**Queue manager** (`queue`):
The full-page screen showing every Job in the Queue with its steps, progress and settings. The Queue Sheet, opened from the App bar, shows the short view.

**Settings screen** (`settings`), **Setup screen** (`setup`), **Trash screen** (`trash`):
Full-page screens reached from the App bar (Setup also on first run).

**Dialog**:
Any window that dims the screen and must be finished or cancelled. Named by its title: "New project dialog", "Rename Source dialog", "Delete forever dialog". `data-area` is `dialog`, plus the title in `aria-label`.
_Avoid_: modal, popup, panel

**Studio sheet**:
The Dialog that sets up a Studio tool, such as the Deep Dive sheet (`deep-dive-sheet`).

**Row menu**:
The Menu opened from a ⋯ button on a card, row or header (Rename, Bibliographic details…, Tags…).
_Avoid_: sub-menu, context menu

**Tag picker** (`tag-picker`):
The small floating list for ticking or creating tags ("Find or create a tag").
_Avoid_: tag panel

**Voice picker**, **Colour picker**:
The floating lists for choosing a Host's Voice and a Project's colour.

**Citation hover card**:
The card that appears over a citation number in an answer, with the cited passage and, for figures, the image.
