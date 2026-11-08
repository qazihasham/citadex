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

**Enrichment**:
The background step after a Source is Ready that adds equations as LaTeX, table structure, and figures with their descriptions, then re-indexes the Source. The Source stays usable throughout.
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

**Presenter**:
The one speaker in a video. Not a Host.
_Avoid_: narrator, host
