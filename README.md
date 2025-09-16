<p align="center"><img width="100" src="res/db2.svg"></p>

# db2 &middot; ![typescript](https://img.shields.io/badge/language-typescript-blue) [![license badge](https://img.shields.io/github/license/Kruithne/db2?color=yellow)](LICENSE)

`db2` is a command-line tool for reading DB2 files from World of Warcraft. It is a direct port of the DB2 specific handling from [wow.export](https://github.com/Kruithne/wow.export).

## Syntax

    db2 [--json|--csv] <db2_file>

## Options

    --csv       Output in CSV format (default)
    --json      Output in JSON format

## Examples

    db2 Item.db2
    db2 --csv Item.db2
    db2 --json Item.db2