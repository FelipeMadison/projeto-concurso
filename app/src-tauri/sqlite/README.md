SQLite3 Multiple Ciphers 2.8.0 (MIT), baseado no SQLite 3.54.1.
Origem: https://github.com/utelle/SQLite3MultipleCiphers/releases/tag/v2.8.0, arquivo `sqlite3mc-2.8.0-sqlite-3.54.1-amalgamation.zip`,
SHA-256 426d5f6c1800f6da21bb2f6b8c1ec8f7cd219b48bc4d54319859e5c345444c0f.
Para refazer `sqlite3.lib`, no prompt x64 do Visual Studio:
`cl /O2 /MD /c /DSQLITE_ENABLE_FTS5=1 /DSQLITE_THREADSAFE=1 /Fosqlite3.obj sqlite3mc_amalgamation.c` e `lib /OUT:sqlite3.lib sqlite3.obj`.
