<p align="center"><img width="100" src="res/db2.svg"></p>

# db2 &middot; ![typescript](https://img.shields.io/badge/language-typescript-blue) [![license badge](https://img.shields.io/github/license/Kruithne/db2?color=yellow)](LICENSE)

`db2` is a command-line tool for reading DB2 files from World of Warcraft. It is a direct port of the DB2 specific handling from [wow.export](https://github.com/Kruithne/wow.export).

## Syntax

    db2 [--json|--csv] [--limit=N] [--filter=column:pattern] [--head] [--columns=col1,col2] [--count] <db2_file>

## Options

    --csv               Output in CSV format (default)
    --json              Output in JSON format
    --limit=N           Limit output to N rows
    --filter=column:pattern    Filter rows by column value (supports regex, case-insensitive)
    --head              Output only column headers (no data rows)
    --columns=col1,col2 Include only specified columns (case-insensitive)
    --count             Output only the count of matching rows (ignores other output options)

## Examples

    db2 Item.db2
    db2 --csv Item.db2
    db2 --json Item.db2
    db2 --limit=5 Item.db2
    db2 --filter=SpellIconFileID:2055034 Item.db2
    db2 --filter=name:sword --limit=10 Item.db2
    db2 --filter=id:^123 --json Item.db2
    db2 --filter=name:sword --filter=level:10 --filter=quality:epic Item.db2
    db2 --head Item.db2
    db2 --head --json Item.db2
    db2 --columns=ID,Name_lang Item.db2
    db2 --columns=id,classid --json ChrSpecialization.db2
    db2 --count ChrSpecialization.db2
    db2 --count --filter=ClassID:8 ChrSpecialization.db2