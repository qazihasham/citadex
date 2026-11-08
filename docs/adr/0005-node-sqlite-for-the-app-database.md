# Node's built-in SQLite for the app database

The app database uses Node's built-in `node:sqlite` (`DatabaseSync`) in the Electron main process, not `better-sqlite3`.

Checked on 2026-11-08: Electron 45.2.3 ships Node 24.22.2 with SQLite 3.53.4, and `node:sqlite` there opens databases and supports `loadExtension` (needed for `sqlite-vec`, `docs/MODELS.md`). The system Node 24.13.1 that runs the tests has it too.

`better-sqlite3` is the mature choice, but it is a native module that must be rebuilt for each Electron version, which on Windows needs a C++ toolchain on every machine that installs from source, a real cost for an open-source project. `node:sqlite` needs no build step.

The trade-off: `node:sqlite` is still marked experimental in Node 24 (it prints an ExperimentalWarning), so its API may change between Electron upgrades. To keep that cheap, only one small database module in the main process touches `node:sqlite`; everything else uses that module. If the API breaks or a needed feature is missing, swapping in `better-sqlite3` behind the same module is the fallback.
