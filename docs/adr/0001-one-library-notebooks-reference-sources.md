# One Library; Notebooks only reference Sources

Every imported file becomes exactly one Source in the Library, wherever the import starts, and is parsed and indexed once. Notebooks hold references to Sources, never copies; Projects hold only Notebooks, never Sources. "Copy to Notebook" adds a reference. We chose this over per-Notebook copies or Project-level shelves so that a paper used in ten Notebooks has one set of metadata, tags and search index, and deleting or replacing it has one well-defined effect (Trash, then stored quotes keep old citations readable).

## Consequences

- Retrieval for a Chat or Studio generation filters the shared index by that Notebook's Sources and the current Source selection.
- Removing the last reference to a Source does not delete it; the user is asked whether to keep it in the Library or send it to Trash.
