# Models and index on C:, the user's files on D:

Models, engines, the app, the database and the search index live on C: (1 TB NVMe, about 50 GB allowed); Sources, Artifacts and Trash live under the storage root on D: (2 TB HDD). Because of `0002`, a podcast job loads several 3–10 GB models in turn: from the HDD at about 150 MB/s each load takes about a minute, from the NVMe a few seconds. The owner's files must stay on D:, and the database and index are small but read constantly, so they go to C:.

## Consequences

- The app has two locations to configure at first run, not one.
- Backing up the user's work means backing up D:'s storage root plus the database on C:.
- The installed size on C: (estimated 40–45 GB) must be re-measured after M0 picks the models.
