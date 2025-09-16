#!/usr/bin/env bun
/*!
	DB2 Command Line Tool
	Based on WDCReader from wow.export (https://github.com/Kruithne/wow.export)
	Authors: Kruithne <kruithne@gmail.com>, Marlamin <marlamin@marlamin.com>
	License: MIT
 */

import fs from 'fs';
import path from 'path';
import os from 'os';

const FieldType = {
	String: Symbol('dbFieldString'),
	Int8: Symbol('dbFieldInt8'),
	UInt8: Symbol('dbFieldUInt8'),
	Int16: Symbol('dbFieldInt16'),
	UInt16: Symbol('dbFieldUInt16'),
	Int32: Symbol('dbFieldInt32'),
	UInt32: Symbol('dbFieldUInt32'),
	Int64: Symbol('dbFieldInt64'),
	UInt64: Symbol('dbFieldUInt64'),
	Float: Symbol('dbFieldFloat'),
	Relation: Symbol('dbFieldRelation'),
	NonInlineID: Symbol('dbFieldNonInlineID')
} as const;

const CompressionType = {
	None: 0,
	Bitpacked: 1,
	CommonData: 2,
	BitpackedIndexed: 3,
	BitpackedIndexedArray: 4,
	BitpackedSigned: 5
} as const;

const TABLE_FORMATS = {
	0x32434457: { name: 'WDC2', wdcVersion: 2 },
	0x434C5331: { name: 'CLS1', wdcVersion: 2 },
	0x33434457: { name: 'WDC3', wdcVersion: 3 },
	0x34434457: { name: 'WDC4', wdcVersion: 4 },
	0x35434457: { name: 'WDC5', wdcVersion: 5 },
} as const;

const DBD_BASE_URL = 'https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions/';

class BufferWrapper {
	private buffer: Buffer;
	public offset: number;

	constructor(buffer: Buffer) {
		this.buffer = buffer;
		this.offset = 0;
	}

	static alloc(length: number, secure = false): BufferWrapper {
		return new BufferWrapper(secure ? Buffer.alloc(length) : Buffer.allocUnsafe(length));
	}

	static from(data: Uint8Array | Buffer | string): BufferWrapper {
		return new BufferWrapper(Buffer.from(data));
	}

	get remainingBytes(): number {
		return this.buffer.length - this.offset;
	}

	get length(): number {
		return this.buffer.length;
	}

	seek(offset: number): void {
		this.offset = offset;
	}

	move(bytes: number): void {
		this.offset += bytes;
	}

	indexOf(value: number): number {
		return this.buffer.indexOf(value, this.offset);
	}

	readUInt8(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readUInt8(this.offset));
				this.offset += 1;
			}
			return result;
		}
		const value = this.buffer.readUInt8(this.offset);
		this.offset += 1;
		return value;
	}

	readInt8(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readInt8(this.offset));
				this.offset += 1;
			}
			return result;
		}
		const value = this.buffer.readInt8(this.offset);
		this.offset += 1;
		return value;
	}

	readUInt16LE(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readUInt16LE(this.offset));
				this.offset += 2;
			}
			return result;
		}
		const value = this.buffer.readUInt16LE(this.offset);
		this.offset += 2;
		return value;
	}

	readInt16LE(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readInt16LE(this.offset));
				this.offset += 2;
			}
			return result;
		}
		const value = this.buffer.readInt16LE(this.offset);
		this.offset += 2;
		return value;
	}

	readUInt32LE(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readUInt32LE(this.offset));
				this.offset += 4;
			}
			return result;
		}
		const value = this.buffer.readUInt32LE(this.offset);
		this.offset += 4;
		return value;
	}

	readInt32LE(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readInt32LE(this.offset));
				this.offset += 4;
			}
			return result;
		}
		const value = this.buffer.readInt32LE(this.offset);
		this.offset += 4;
		return value;
	}

	readBigUInt64LE(count?: number): bigint | bigint[] {
		if (count !== undefined) {
			const result: bigint[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readBigUInt64LE(this.offset));
				this.offset += 8;
			}
			return result;
		}
		const value = this.buffer.readBigUInt64LE(this.offset);
		this.offset += 8;
		return value;
	}

	readBigInt64LE(count?: number): bigint | bigint[] {
		if (count !== undefined) {
			const result: bigint[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readBigInt64LE(this.offset));
				this.offset += 8;
			}
			return result;
		}
		const value = this.buffer.readBigInt64LE(this.offset);
		this.offset += 8;
		return value;
	}

	readInt64LE(count?: number): bigint | bigint[] {
		return this.readBigInt64LE(count);
	}

	readUInt64LE(count?: number): bigint | bigint[] {
		return this.readBigUInt64LE(count);
	}

	readFloatLE(count?: number): number | number[] {
		if (count !== undefined) {
			const result: number[] = [];
			for (let i = 0; i < count; i++) {
				result.push(this.buffer.readFloatLE(this.offset));
				this.offset += 4;
			}
			return result;
		}
		const value = this.buffer.readFloatLE(this.offset);
		this.offset += 4;
		return value;
	}

	readString(length: number, encoding: BufferEncoding = 'utf8'): string {
		const value = this.buffer.subarray(this.offset, this.offset + length).toString(encoding);
		this.offset += length;
		return value;
	}

	writeBuffer(source: BufferWrapper): void {
		const remaining = Math.min(source.remainingBytes, this.remainingBytes);
		source.buffer.copy(this.buffer, this.offset, source.offset, source.offset + remaining);
		this.offset += remaining;
		source.offset += remaining;
	}

	writeBigInt64LE(value: bigint): void {
		this.buffer.writeBigInt64LE(value, this.offset);
		this.offset += 8;
	}

	writeBigUInt64LE(value: bigint): void {
		this.buffer.writeBigUInt64LE(value, this.offset);
		this.offset += 8;
	}
}

interface DBDField {
	name: string;
	type: string;
	size: number;
	isSigned: boolean;
	isInline: boolean;
	isID: boolean;
	isRelation: boolean;
	arrayLength: number;
}

const PATTERN_COLUMN = /^(int|float|locstring|string)(<[^:]+::[^>]+>)?\s([^\s]+)/;
const PATTERN_BUILD = /^BUILD\s(.*)/;
const PATTERN_BUILD_RANGE = /([^-]+)-(.*)/;
const PATTERN_COMMENT = /^COMMENT\s/;
const PATTERN_LAYOUT = /^LAYOUT\s(.*)/;
const PATTERN_FIELD = /^(\$([^$]+)\$)?([^<[]+)(<(u|)(\d+)>)?(\[(\d+)\])?$/;
const PATTERN_BUILD_ID = /(\d+).(\d+).(\d+).(\d+)/;

interface ParsedBuild {
	major: number;
	minor: number;
	patch: number;
	rev: number;
}

function parseBuildID(buildID: string): ParsedBuild {
	const parts = buildID.match(PATTERN_BUILD_ID);
	const entry: ParsedBuild = { major: 0, minor: 0, patch: 0, rev: 0 };

	if (parts !== null) {
		entry.major = parseInt(parts[1]);
		entry.minor = parseInt(parts[2]);
		entry.patch = parseInt(parts[3]);
		entry.rev = parseInt(parts[4]);
	}

	return entry;
}

function isBuildInRange(build: string, min: string, max: string): boolean {
	const buildParsed = parseBuildID(build);
	const minParsed = parseBuildID(min);
	const maxParsed = parseBuildID(max);

	if (buildParsed.major < minParsed.major || buildParsed.major > maxParsed.major)
		return false;

	if (buildParsed.minor < minParsed.minor || buildParsed.minor > maxParsed.minor)
		return false;

	if (buildParsed.patch < minParsed.patch || buildParsed.patch > maxParsed.patch)
		return false;

	if (buildParsed.rev < minParsed.rev || buildParsed.rev > maxParsed.rev)
		return false;

	return true;
}

class DBDField_Internal {
	public type: string;
	public name: string;
	public isSigned: boolean = true;
	public isID: boolean = false;
	public isInline: boolean = true;
	public isRelation: boolean = false;
	public arrayLength: number = -1;
	public size: number = -1;

	constructor(fieldName: string, fieldType: string) {
		this.type = fieldType;
		this.name = fieldName;
	}
}

class DBDEntry {
	public builds = new Set<string>();
	public buildRanges = new Set<{ min: string; max: string }>();
	public layoutHashes = new Set<string>();
	public fields = new Set<DBDField_Internal>();

	addBuild(min: string, max?: string) {
		if (max !== undefined)
			this.buildRanges.add({ min, max });
		else
			this.builds.add(min);
	}

	addLayoutHashes(...hashes: string[]) {
		for (const hash of hashes)
			this.layoutHashes.add(hash);
	}

	addField(field: DBDField_Internal) {
		this.fields.add(field);
	}

	isValidFor(buildID: string, layoutHash: string): boolean {
		// Layout hash takes priority, being the quickest to check.
		if (this.layoutHashes.has(layoutHash))
			return true;

		// Check for a single build ID.
		if (this.builds.has(buildID))
			return true;

		// Fallback to checking build ranges.
		for (const range of this.buildRanges) {
			if (isBuildInRange(buildID, range.min, range.max))
				return true;
		}

		return false;
	}
}

class DBDParser {
	private entries = new Set<DBDEntry>();
	private columns = new Map<string, string>();

	constructor(data: Buffer) {
		this.parse(data);
	}

	getStructure(buildID: string, layoutHash: string): DBDEntry | null {
		for (const entry of this.entries) {
			if (entry.isValidFor(buildID, layoutHash))
				return entry;
		}

		return null;
	}

	private parse(data: Buffer) {
		const lines = data.toString('utf8').split('\n').map(line => line.trim()).filter(line => line.length > 0 || line === '');

		// Separate the file into chunks separated by empty lines.
		let chunk: string[] = [];
		for (const line of lines) {
			if (line.trim().length > 0) {
				chunk.push(line);
			} else {
				this.parseChunk(chunk);
				chunk = [];
			}
		}

		// Ensure last chunk is accounted for.
		if (chunk.length > 0)
			this.parseChunk(chunk);

		if (this.columns.size === 0)
			throw new Error('Invalid DBD: No columns defined.');
	}

	private parseChunk(chunk: string[]) {
		if (chunk[0] === 'COLUMNS') {
			this.parseColumnChunk(chunk);
		} else {
			const entry = new DBDEntry();
			for (const line of chunk) {
				// Build IDs.
				const buildMatch = line.match(PATTERN_BUILD);
				if (buildMatch !== null) {
					// BUILD 1.7.0.4671-1.8.0.4714
					// BUILD 0.9.1.3810
					// BUILD 1.13.6.36231, 1.13.6.36310
					const builds = buildMatch[1].split(',');
					for (const build of builds) {
						const buildRange = build.match(PATTERN_BUILD_RANGE);
						if (buildRange !== null)
							entry.addBuild(buildRange[1], buildRange[2]);
						else
							entry.addBuild(build.trim());
					}

					continue;
				}

				// Skip comments.
				const commentMatch = line.match(PATTERN_COMMENT);
				if (commentMatch !== null)
					continue;

				// Layout hashes.
				const layoutMatch = line.match(PATTERN_LAYOUT);
				if (layoutMatch !== null) {
					// LAYOUT 0E84A21C, 35353535
					entry.addLayoutHashes(...(layoutMatch[1].split(',').map(e => e.trim())));
					continue;
				}

				const fieldMatch = line.match(PATTERN_FIELD);
				if (fieldMatch !== null) {
					const fieldName = fieldMatch[3];
					const fieldType = this.columns.get(fieldName);

					if (fieldType === undefined)
						throw new Error('Invalid DBD: No field type defined for ' + fieldName);

					const field = new DBDField_Internal(fieldName, fieldType);

					// Parse annotations, (eg 'id,noninline,relation').
					if (fieldMatch[2] !== undefined) {
						const annotations = fieldMatch[2].split(',');
						if (annotations.includes('id'))
							field.isID = true;

						if (annotations.includes('noninline'))
							field.isInline = false;

						if (annotations.includes('relation'))
							field.isRelation = true;
					}

					// Parse signedness, either 'u' or undefined.
					if (fieldMatch[5]?.length > 0)
						field.isSigned = false;

					// Parse data size (eg '32').
					if (fieldMatch[6] !== undefined) {
						const dataSize = parseInt(fieldMatch[6]);
						if (!isNaN(dataSize))
							field.size = dataSize;
					}

					// Parse array size (eg '2').
					if (fieldMatch[8] !== undefined) {
						const arrayLength = parseInt(fieldMatch[8]);
						if (!isNaN(arrayLength))
							field.arrayLength = arrayLength;
					}

					entry.addField(field);
				}
			}

			this.entries.add(entry);
		}
	}

	private parseColumnChunk(chunk: string[]) {
		if (chunk === undefined)
			throw new Error('Invalid DBD: Missing column definitions.');

		// Remove the COLUMNS header.
		chunk.shift();

		for (const entry of chunk) {
			const match = entry.match(PATTERN_COLUMN);
			if (match !== null) {
				const columnType = match[1]; // int|float|locstring|string
				//const columnForeignKey = match[2]; // <TableName::ColumnName> or undefined
				const columnName = match[3].replace('?', ''); // Field_6_0_1_18179_000?

				// TODO: Support foreign key support.

				this.columns.set(columnName, columnType);
			}
		}
	}
}

const convertDBDToSchemaType = (entry: DBDField_Internal): symbol => {
	if (!entry.isInline && entry.isRelation)
		return FieldType.Relation;

	if (!entry.isInline && entry.isID)
		return FieldType.NonInlineID;

	// TODO: Handle string separate to locstring in the event we need it.
	if (entry.type === 'string' || entry.type === 'locstring')
		return FieldType.String;

	if (entry.type === 'float')
		return FieldType.Float;

	if (entry.type === 'int') {
		switch (entry.size) {
			case 8: return entry.isSigned ? FieldType.Int8 : FieldType.UInt8;
			case 16: return entry.isSigned ? FieldType.Int16 : FieldType.UInt16;
			case 32: return entry.isSigned ? FieldType.Int32 : FieldType.UInt32;
			case 64: return entry.isSigned ? FieldType.Int64 : FieldType.UInt64;
			default: throw new Error('Unsupported DBD integer size ' + entry.size);
		}
	}

	throw new Error('Unrecognized DBD type ' + entry.type);
};

class DB2Reader {
	private fileName: string;
	private rows = new Map<number, any>();
	private copyTable = new Map<number, number>();
	private stringTable = new Map<number, string>();
	private schema = new Map<string, symbol | [symbol, number]>();
	private isLoaded = false;
	private isInflated = false;
	private idField: string | null = null;
	private idFieldIndex: number | null = null;
	private relationshipLookup = new Map<number, number[]>();

	constructor(fileName: string) {
		this.fileName = fileName;
	}

	get size(): number {
		return this.rows.size + this.copyTable.size;
	}

	getRow(recordID: number): any | null {
		if (!this.isLoaded)
			throw new Error('Attempted to read a data table row before table was loaded.');

		recordID = parseInt(recordID.toString());

		const record = this.rows.get(recordID);
		if (record !== undefined) {
			return record;
		}

		const copyID = this.copyTable.get(recordID);
		if (copyID !== undefined) {
			const copy = this.rows.get(copyID);
			if (copy !== undefined) {
				const tempCopy = Object.assign({}, copy);
				tempCopy.ID = recordID;
				return tempCopy;
			}
		}

		return null;
	}

	getAllRows(): Map<number, any> {
		if (!this.isLoaded) {
			throw new Error('Attempted to read data table rows before table was loaded.');
		}

		const rows = this.rows;

		// Inflate all copy table data before returning.
		if (!this.isInflated) {
			for (const [destID, srcID] of this.copyTable) {
				const rowData = Object.assign({}, rows.get(srcID));
				rowData.ID = destID;
				rows.set(destID, rowData);
			}

			this.isInflated = true;
		}

		return rows;
	}

	private async loadSchema(layoutHash: string): Promise<void> {
		const tableName = path.basename(this.fileName, '.db2');
		const dbdName = tableName + '.dbd';

		// Try to load cached DBD first
		const cacheDir = path.join(os.tmpdir(), 'db2_cache');
		const cachedPath = path.join(cacheDir, dbdName);

		let rawDbd: Buffer;
		let structure: DBDEntry | null = null;

		if (fs.existsSync(cachedPath)) {
			rawDbd = fs.readFileSync(cachedPath);
			structure = new DBDParser(rawDbd).getStructure('*', layoutHash);
		}

		// If no cached version or structure not found, download it
		if (!structure) {
			const dbdUrl = DBD_BASE_URL + dbdName;

			try {
				const response = await fetch(dbdUrl);
				if (!response.ok) {
					throw new Error(`Failed to download DBD: ${response.status}`);
				}

				rawDbd = Buffer.from(await response.arrayBuffer());

				// Cache the downloaded DBD
				if (!fs.existsSync(cacheDir)) {
					fs.mkdirSync(cacheDir, { recursive: true });
				}
				fs.writeFileSync(cachedPath, rawDbd);

				structure = new DBDParser(rawDbd).getStructure('*', layoutHash);
			} catch (e) {
				throw new Error(`Unable to download DBD for ${tableName}: ${e}`);
			}
		}

		if (!structure) {
			throw new Error(`No table definition available for ${tableName} with layout ${layoutHash}`);
		}

		this.buildSchemaFromDBDStructure(structure);
	}

	private buildSchemaFromDBDStructure(structure: DBDEntry): void {
		for (const field of structure.fields) {
			const fieldType = convertDBDToSchemaType(field);
			if (field.arrayLength > -1) {
				this.schema.set(field.name, [fieldType, field.arrayLength]);
			} else {
				this.schema.set(field.name, fieldType);
			}
		}
	}

	/**
	 * Parse the data table (heavily ported from wow.export WDCReader)
	 */
	async parse(filePath: string): Promise<void> {

		const data = new BufferWrapper(fs.readFileSync(filePath));

		// wdc_magic
		const magic = data.readUInt32LE() as number;
		const format = (TABLE_FORMATS as any)[magic];

		if (!format)
			throw new Error('Unsupported DB2 type: 0x' + magic.toString(16));

		const wdcVersion = format.wdcVersion;

		// Skip over WDC5 specific information for now
		if (wdcVersion === 5) {
			data.readUInt32LE(); // Schema version?
			data.readUInt8(128); // Schema build string
		}

		// wdc_db2_header
		const recordCount = data.readUInt32LE() as number;
		data.move(4); // fieldCount
		const recordSize = data.readUInt32LE() as number;
		data.move(4); // stringTableSize
		data.move(4); // tableHash
		const layoutHashBytes = data.readUInt8(4) as number[];
		const layoutHash = layoutHashBytes.reverse().map(e => e.toString(16).padStart(2, '0')).join('').toUpperCase();
		const minID = data.readUInt32LE() as number;
		const maxID = data.readUInt32LE() as number;
		data.move(4); // locale
		const flags = data.readUInt16LE() as number;
		const idIndex = data.readUInt16LE() as number;
		this.idFieldIndex = idIndex as number;
		const totalFieldCount = data.readUInt32LE() as number;
		data.move(4); // bitpackedDataOffset
		data.move(4); // lookupColumnCount
		const fieldStorageInfoSize = data.readUInt32LE() as number;
		const commonDataSize = data.readUInt32LE() as number;
		const palletDataSize = data.readUInt32LE() as number;
		const sectionCount = data.readUInt32LE() as number;

		// Load the DBD and parse a schema from it.
		await this.loadSchema(layoutHash);

		// wdc_section_header section_headers[section_count]
		const sectionHeaders: any[] = [];
		for (let i = 0; i < sectionCount; i++) {
			if (wdcVersion === 2) {
				sectionHeaders[i] = {
					tactKeyHash: data.readUInt64LE() as bigint,
					fileOffset: data.readUInt32LE() as number,
					recordCount: data.readUInt32LE() as number,
					stringTableSize: data.readUInt32LE() as number,
					copyTableSize: data.readUInt32LE() as number,
					offsetMapOffset: data.readUInt32LE() as number,
					idListSize: data.readUInt32LE() as number,
					relationshipDataSize: data.readUInt32LE() as number
				};
			} else {
				sectionHeaders[i] = {
					tactKeyHash: data.readUInt64LE() as bigint,
					fileOffset: data.readUInt32LE() as number,
					recordCount: data.readUInt32LE() as number,
					stringTableSize: data.readUInt32LE() as number,
					offsetRecordsEnd: data.readUInt32LE() as number,
					idListSize: data.readUInt32LE() as number,
					relationshipDataSize: data.readUInt32LE() as number,
					offsetMapIDCount: data.readUInt32LE() as number,
					copyTableCount: data.readUInt32LE() as number
				};
			}
		}

		// fields[header.total_field_count]
		const fields: { size: number; position: number }[] = [];
		for (let i = 0; i < totalFieldCount; i++)
			fields[i] = { size: data.readInt16LE() as number, position: data.readUInt16LE() as number };

		// field_info[header.field_storage_info_size / sizeof(field_storage_info)]
		const fieldInfo: any[] = [];
		for (let i = 0, n = fieldStorageInfoSize / (4 * 6); i < n; i++) {
			fieldInfo[i] = {
				fieldOffsetBits: data.readUInt16LE() as number,
				fieldSizeBits: data.readUInt16LE() as number,
				additionalDataSize: data.readUInt32LE() as number,
				fieldCompression: data.readUInt32LE() as number,
				fieldCompressionPacking: data.readUInt32LE(3) as number[]
			};
		}

		// char pallet_data[header.pallet_data_size];
		let prevPos = data.offset;

		const palletData: any[] = [];
		for (let fieldIndex = 0, nFields = fieldInfo.length; fieldIndex < nFields; fieldIndex++) {
			const thisFieldInfo = fieldInfo[fieldIndex];
			if (thisFieldInfo.fieldCompression === CompressionType.BitpackedIndexed || thisFieldInfo.fieldCompression === CompressionType.BitpackedIndexedArray) {
				palletData[fieldIndex] = [];
				for (let i = 0; i < thisFieldInfo.additionalDataSize / 4; i++)
					palletData[fieldIndex][i] = data.readUInt32LE() as number;
			}
		}

		// Ensure we've read the expected amount of pallet data.
		if (data.offset !== prevPos + palletDataSize) {
			throw new Error('Read incorrect amount of pallet data');
		}

		prevPos = data.offset;

		// char common_data[header.common_data_size];
		const commonData: any[] = [];
		for (let fieldIndex = 0, nFields = fieldInfo.length; fieldIndex < nFields; fieldIndex++) {
			const thisFieldInfo = fieldInfo[fieldIndex];
			if (thisFieldInfo.fieldCompression === CompressionType.CommonData) {
				const commonDataMap = commonData[fieldIndex] = new Map();

				for (let i = 0; i < thisFieldInfo.additionalDataSize / 8; i++)
					commonDataMap.set(data.readUInt32LE() as number, data.readUInt32LE() as number);
			}
		}

		// Ensure we've read the expected amount of common data.
		if (data.offset !== prevPos + commonDataSize) {
			throw new Error('Read incorrect amount of common data');
		}

		// New WDC4 chunk: TODO read
		if (wdcVersion > 3) {
			for (let sectionIndex = 0; sectionIndex < sectionCount - 1; sectionIndex++) {
				const entryCount = data.readUInt32LE() as number;
				data.move(entryCount * 4);
			}
		}

		// data_sections[header.section_count];
		const sections: any[] = [];
		const copyTable = this.copyTable;
		const stringTable = this.stringTable;
		let previousStringTableSize = 0;

		for (let sectionIndex = 0; sectionIndex < sectionCount; sectionIndex++) {
			const header = sectionHeaders[sectionIndex];
			const isNormal = !(flags & 1);

			const recordDataOfs = data.offset;
			const recordsOfs = wdcVersion === 2 ? header.offsetMapOffset : header.offsetRecordsEnd;
			const recordDataSize = isNormal ? recordSize * header.recordCount : recordsOfs - header.fileOffset;
			const stringBlockOfs = recordDataOfs + recordDataSize;

			let offsetMap: any;
			if (wdcVersion === 2 && !isNormal) {
				data.seek(header.offsetMapOffset);
				// offset_map_entry offset_map[header.max_id - header.min_id + 1];
				const offsetMapCount = maxID - minID + 1;
				offsetMap = [];
				for (let i = 0, n = offsetMapCount; i < n; i++)
					offsetMap[minID + i] = { offset: data.readUInt32LE() as number, size: data.readUInt16LE() as number };
			}

			if ((wdcVersion > 2) && isNormal) {
				data.seek(stringBlockOfs);
				for (let i = 0; i < header.stringTableSize;) {
					const oldPos = data.offset;
					const stringResult = data.readString(data.indexOf(0x0) - data.offset, 'utf8');

					if (stringResult !== "")
						stringTable.set(i + previousStringTableSize, stringResult);

					if (data.offset === oldPos)
						data.seek(oldPos + 1);

					i += (data.offset - oldPos);
				}

				previousStringTableSize += header.stringTableSize;
			}

			data.seek(stringBlockOfs + header.stringTableSize);

			// uint32_t id_list[section_headers.id_list_size / 4];
			const idListData = data.readUInt32LE(header.idListSize / 4);
			const idList = Array.isArray(idListData) ? idListData : [idListData];

			// copy_table_entry copy_table[section_headers.copy_table_count];
			const copyTableCount = wdcVersion === 2 ? (header.copyTableSize / 8) : header.copyTableCount;
			for (let i = 0; i < copyTableCount; i++) {
				const destinationRowID = data.readInt32LE() as number;
				const sourceRowID = data.readInt32LE() as number;
				if (destinationRowID !== sourceRowID)
					copyTable.set(destinationRowID, sourceRowID);
			}

			if (wdcVersion > 2) {
				// offset_map_entry offset_map[section_headers.offset_map_id_count];
				offsetMap = [];
				for (let i = 0, n = header.offsetMapIDCount; i < n; i++)
					offsetMap[i] = { offset: data.readUInt32LE() as number, size: data.readUInt16LE() as number };
			}

			prevPos = data.offset;

			// relationship_map
			let relationshipMap: Map<number, number> | undefined;

			if (header.relationshipDataSize > 0) {
				const relationshipEntryCount = data.readUInt32LE() as number;
				data.move(8); // relationshipMinID (UInt32) and relationshipMaxID (UInt32)

				relationshipMap = new Map();
				for (let i = 0; i < relationshipEntryCount; i++) {
					const foreignID = data.readUInt32LE() as number;
					const recordIndex = data.readUInt32LE() as number;
					relationshipMap.set(recordIndex, foreignID);
				}

				// If a section is encrypted it is highly likely we don't read the correct amount of data here. Skip ahead if so.
				if (prevPos + header.relationshipDataSize !== data.offset)
					data.seek(prevPos + header.relationshipDataSize);
			}

			// uint32_t offset_map_id_list[section_headers.offset_map_id_count];
			// Duplicate of id_list for sections with offset records.
			// TODO: Read
			if (wdcVersion > 2)
				data.move(header.offsetMapIDCount * 4);

			sections[sectionIndex] = { header, isNormal, recordDataOfs, recordDataSize, stringBlockOfs, idList, offsetMap, relationshipMap };
		}

		const castBuffer = BufferWrapper.alloc(8, true);

		// Parse section records.
		for (let sectionIndex = 0; sectionIndex < sectionCount; sectionIndex++) {
			const section = sections[sectionIndex];
			const header = section.header;
			const offsetMap = section.offsetMap;
			const isNormal = section.isNormal;

			// Skip parsing entries from encrypted sections.
			if (header.tactKeyHash !== BigInt(0)) {
				let isZeroed = true;

				// Check if record data is all zeroes
				data.seek(section.recordDataOfs);
				for (let i = 0, n = section.recordDataSize; i < n; i++) {
					if ((data.readUInt8() as number) !== 0x0) {
						isZeroed = false;
						break;
					}
				}

				// Check if first integer after string block (from id list or copy table) is non-0
				if (isZeroed && (wdcVersion > 2) && isNormal && (header.idListSize > 0 || header.copyTableCount > 0)) {
					data.seek(section.stringBlockOfs + header.stringTableSize);
					isZeroed = (data.readUInt32LE() as number) === 0;
				}

				// Check if first entry in offsetMap has size 0
				if (isZeroed && (wdcVersion > 2) && header.offsetMapIDCount > 0)
					isZeroed = offsetMap[0].size === 0;

				if (isZeroed) {
					continue;
				}
			}

			// Total recordDataSize of all forward sections
			let outsideDataSize = 0;

			for (let i = 0; i < sectionCount; i++) {
				if (i < sectionIndex)
					outsideDataSize += sections[i].recordDataSize;
			}

			const hasIDMap = section.idList.length > 0;
			const emptyIDMap = hasIDMap && section.idList.every((id: number) => id === 0);

			for (let i = 0, n = header.recordCount; i < n; i++) {
				let recordID: number = i; // Initialize with default value

				if (hasIDMap)
					recordID = section.idList[i];

				if (hasIDMap && emptyIDMap)
					recordID = i;

				const recordOfs = isNormal ? (i * recordSize) : offsetMap[wdcVersion === 2 ? recordID : i].offset;

				const absoluteRecordOffs = recordOfs - (recordCount * recordSize);

				if (!isNormal)
					data.seek(recordOfs);
				else
					data.seek(section.recordDataOfs + recordOfs);

				const out: any = {};
				let fieldIndex = 0;

				for (const [prop, type] of this.schema.entries()) {
					if (type === FieldType.Relation) {
						if (section.relationshipMap && section.relationshipMap.has(i))
							out[prop] = section.relationshipMap.get(i);
						else
							out[prop] = 0;

						continue;
					}

					if (type === FieldType.NonInlineID) {
						if (hasIDMap)
							out[prop] = section.idList[i];

						continue;
					}

					const recordFieldInfo = fieldInfo[fieldIndex];

					let count: number | undefined;
					let fieldType = type;
					if (Array.isArray(type))
						[fieldType, count] = type;

					const fieldOffsetBytes = Math.floor(recordFieldInfo.fieldOffsetBits / 8);

					switch (recordFieldInfo.fieldCompression) {
						case CompressionType.None:
							switch (fieldType) {
								case FieldType.String:
									if (isNormal) {
										if (count !== undefined && count > 0) {
											out[prop] = new Array(count);
											for (let stringArrayIndex = 0; stringArrayIndex < count; stringArrayIndex++) {
												const dataPos = (recordFieldInfo.fieldOffsetBits + (stringArrayIndex * (recordFieldInfo.fieldSizeBits / count))) >> 3;
												const ofs = data.readUInt32LE() as number;

												const stringTableIndex = outsideDataSize + absoluteRecordOffs + dataPos + ofs;

												if (ofs === 0 || stringTableIndex === 0) {
													out[prop][stringArrayIndex] = "";
												} else {
													if (stringTable.has(stringTableIndex))
														out[prop][stringArrayIndex] = stringTable.get(stringTableIndex);
													else
														throw new Error('Missing stringtable entry');
												}
											}
										} else {
											const dataPos = recordFieldInfo.fieldOffsetBits >> 3;
											const ofs = data.readUInt32LE() as number;

											const stringTableIndex = outsideDataSize + absoluteRecordOffs + dataPos + ofs;

											if (ofs === 0 || stringTableIndex === 0) {
												out[prop] = "";
											} else {
												if (stringTable.has(stringTableIndex))
													out[prop] = stringTable.get(stringTableIndex);
												else
													throw new Error('Missing stringtable entry');
											}
										}
									} else {
										if (count !== undefined && count > 0) {
											out[prop] = new Array(count);
											for (let stringArrayIndex = 0; stringArrayIndex < count; stringArrayIndex++) {
												out[prop][stringArrayIndex] = data.readString(data.indexOf(0x0) - data.offset, 'utf8');
												data.readInt8(); // Read NUL character
											}
										} else {
											out[prop] = data.readString(data.indexOf(0x0) - data.offset, 'utf8');
											data.readInt8(); // Read NUL character
										}
									}
									break;

								case FieldType.Int8: out[prop] = data.readInt8(count); break;
								case FieldType.UInt8: out[prop] = data.readUInt8(count); break;
								case FieldType.Int16: out[prop] = data.readInt16LE(count); break;
								case FieldType.UInt16: out[prop] = data.readUInt16LE(count); break;
								case FieldType.Int32: out[prop] = data.readInt32LE(count); break;
								case FieldType.UInt32: out[prop] = data.readUInt32LE(count); break;
								case FieldType.Int64: out[prop] = data.readInt64LE(count); break;
								case FieldType.UInt64: out[prop] = data.readUInt64LE(count); break;
								case FieldType.Float: out[prop] = data.readFloatLE(count); break;
							}
							break;

						case CompressionType.CommonData:
							if (commonData[fieldIndex].has(recordID))
								out[prop] = commonData[fieldIndex].get(recordID);
							else
								out[prop] = recordFieldInfo.fieldCompressionPacking[0]; // Default value
							break;

						case CompressionType.Bitpacked:
						case CompressionType.BitpackedSigned:
						case CompressionType.BitpackedIndexed:
						case CompressionType.BitpackedIndexedArray: {
							// TODO: All bitpacked stuff requires testing on more DB2s before being able to call it done.
							data.seek(section.recordDataOfs + recordOfs + fieldOffsetBytes);

							let rawValue: bigint;
							if (data.remainingBytes >= 8) {
								rawValue = data.readUInt64LE() as bigint;
							} else {
								castBuffer.seek(0);
								castBuffer.writeBuffer(data);

								castBuffer.seek(0);
								rawValue = castBuffer.readUInt64LE() as bigint;
							}

							// Read bitpacked value, in the case BitpackedIndex(Array) this is an index into palletData.

							// Get the remaining amount of bits that remain (we read to the nearest byte)
							const bitOffset = BigInt(recordFieldInfo.fieldOffsetBits & 7);
							const bitSize = 1n << BigInt(recordFieldInfo.fieldSizeBits);
							const bitpackedValue = (rawValue >> bitOffset) & (bitSize - BigInt(1));

							if (recordFieldInfo.fieldCompression === CompressionType.BitpackedIndexedArray) {
								out[prop] = new Array(recordFieldInfo.fieldCompressionPacking[2]);
								for (let i = 0; i < recordFieldInfo.fieldCompressionPacking[2]; i++)
									out[prop][i] = palletData[fieldIndex][(Number(bitpackedValue) * recordFieldInfo.fieldCompressionPacking[2]) + i];
							} else if (recordFieldInfo.fieldCompression === CompressionType.BitpackedIndexed) {
								if (Number(bitpackedValue) in palletData[fieldIndex])
									out[prop] = palletData[fieldIndex][Number(bitpackedValue)];
								else
									throw new Error('Encountered missing pallet data entry for key ' + bitpackedValue + ', field ' + fieldIndex);
							} else {
								out[prop] = bitpackedValue;
							}

							if (recordFieldInfo.fieldCompression === CompressionType.BitpackedSigned)
								out[prop] = BigInt(BigInt.asIntN(recordFieldInfo.fieldSizeBits, bitpackedValue));

							break;
						}
					}

					// Reinterpret field correctly for compression types other than None
					if (recordFieldInfo.fieldCompression !== CompressionType.None) {
						if (!Array.isArray(type)) {
							castBuffer.seek(0);
							if (out[prop] < 0)
								castBuffer.writeBigInt64LE(BigInt(out[prop]));
							else
								castBuffer.writeBigUInt64LE(BigInt(out[prop]));

							castBuffer.seek(0);
							switch (fieldType) {
								case FieldType.String:
									throw new Error('Compressed string arrays currently not used/supported.');

								case FieldType.Int8: out[prop] = castBuffer.readInt8(); break;
								case FieldType.UInt8: out[prop] = castBuffer.readUInt8(); break;
								case FieldType.Int16: out[prop] = castBuffer.readInt16LE(); break;
								case FieldType.UInt16: out[prop] = castBuffer.readUInt16LE(); break;
								case FieldType.Int32: out[prop] = castBuffer.readInt32LE(); break;
								case FieldType.UInt32: out[prop] = castBuffer.readUInt32LE(); break;
								case FieldType.Int64: out[prop] = castBuffer.readInt64LE(); break;
								case FieldType.UInt64: out[prop] = castBuffer.readUInt64LE(); break;
								case FieldType.Float: out[prop] = castBuffer.readFloatLE(); break;
							}
						} else {
							for (let i = 0; i < recordFieldInfo.fieldCompressionPacking[2]; i++) {
								castBuffer.seek(0);
								if (out[prop] < 0)
									castBuffer.writeBigInt64LE(BigInt(out[prop][i]));
								else
									castBuffer.writeBigUInt64LE(BigInt(out[prop][i]));

								castBuffer.seek(0);
								switch (fieldType) {
									case FieldType.String:
										throw new Error('Compressed string arrays currently not used/supported.');

									case FieldType.Int8: out[prop][i] = castBuffer.readInt8(); break;
									case FieldType.UInt8: out[prop][i] = castBuffer.readUInt8(); break;
									case FieldType.Int16: out[prop][i] = castBuffer.readInt16LE(); break;
									case FieldType.UInt16: out[prop][i] = castBuffer.readUInt16LE(); break;
									case FieldType.Int32: out[prop][i] = castBuffer.readInt32LE(); break;
									case FieldType.UInt32: out[prop][i] = castBuffer.readUInt32LE(); break;
									case FieldType.Int64: out[prop][i] = castBuffer.readInt64LE(); break;
									case FieldType.UInt64: out[prop][i] = castBuffer.readUInt64LE(); break;
									case FieldType.Float: out[prop][i] = castBuffer.readFloatLE(); break;
								}
							}
						}
					}

					// Round floats correctly
					if (fieldType === FieldType.Float) {
						if (count !== undefined && count > 0) {
							for (let i = 0; i < count; i++)
								(out[prop] as number[])[i] = Math.round((out[prop] as number[])[i] * 100) / 100;
						} else {
							out[prop] = Math.round((out[prop] as number) * 100) / 100;
						}
					}

					if (!hasIDMap && fieldIndex === idIndex) {
						recordID = out[prop];
						this.idField = prop;
					}

					fieldIndex++;
				}

				this.rows.set(recordID, out);

				if (section.relationshipMap && section.relationshipMap.has(i)) {
					const foreignID = section.relationshipMap.get(i);
					if (foreignID !== undefined) {
						if (!this.relationshipLookup.has(foreignID))
							this.relationshipLookup.set(foreignID, []);

						this.relationshipLookup.get(foreignID)!.push(recordID);
					}
				}
			}
		}

		this.isLoaded = true;
	}

	private filterRow(row: any, filters: Array<{column: string, pattern: string}>): boolean {
		if (filters.length === 0)
			return true;

		for (const filter of filters) {
			const columnName = this.findColumnName(filter.column);
			if (!columnName)
				continue;

			const value = row[columnName];
			const valueStr = Array.isArray(value) ? value.join(',') : String(value ?? '');

			try {
				const regex = new RegExp(filter.pattern, 'i');
				if (!regex.test(valueStr))
					return false;
			} catch (e) {
				if (!valueStr.toLowerCase().includes(filter.pattern.toLowerCase()))
					return false;
			}
		}

		return true;
	}

	private findColumnName(searchColumn: string): string | null {
		const lowerSearchColumn = searchColumn.toLowerCase();
		for (const [fieldName] of this.schema) {
			if (fieldName.toLowerCase() === lowerSearchColumn)
				return fieldName;
		}
		return null;
	}

	private getSelectedSchema(selectedColumns: string[]): Map<string, symbol | [symbol, number]> {
		if (selectedColumns.length === 0)
			return this.schema;

		const selectedSchema = new Map<string, symbol | [symbol, number]>();
		for (const selectedColumn of selectedColumns) {
			const colName = this.findColumnName(selectedColumn);
			if (colName && this.schema.has(colName))
				selectedSchema.set(colName, this.schema.get(colName)!);
		}
		return selectedSchema;
	}

	outputCSV(limit?: number, filters: Array<{column: string, pattern: string}> = [], headOnly = false, selectedColumns: string[] = []): void {
		if (!this.isLoaded)
			throw new Error('Table not loaded');

		const allRows = this.getAllRows();
		if (allRows.size === 0)
			return;

		const selectedSchema = this.getSelectedSchema(selectedColumns);

		const fieldNames: string[] = [];
		for (const [fieldName, fieldType] of selectedSchema) {
			if (Array.isArray(fieldType)) {
				const [, count] = fieldType;
				for (let i = 0; i < count; i++)
					fieldNames.push(`${fieldName}[${i}]`);
			} else {
				fieldNames.push(fieldName);
			}
		}

		console.log(fieldNames.join(';'));

		if (headOnly)
			return;

		let rowCount = 0;
		for (const [, row] of allRows) {
			if (!this.filterRow(row, filters))
				continue;

			if (limit !== undefined && rowCount >= limit)
				break;

			const values: string[] = [];

			for (const [fieldName, fieldType] of selectedSchema) {
				const value = row[fieldName];

				if (Array.isArray(fieldType)) {
					const [, count] = fieldType;
					for (let i = 0; i < count; i++) {
						let cellValue = '';
						if (Array.isArray(value) && i < value.length) {
							cellValue = String(value[i]);
						}
						if (cellValue.includes(';') || cellValue.includes('"') || cellValue.includes('\n')) {
							cellValue = '"' + cellValue.replace(/"/g, '""') + '"';
						}
						values.push(cellValue);
					}
				} else {
					let cellValue = value !== undefined ? String(value) : '';
					if (cellValue.includes(';') || cellValue.includes('"') || cellValue.includes('\n')) {
						cellValue = '"' + cellValue.replace(/"/g, '""') + '"';
					}
					values.push(cellValue);
				}
			}

			console.log(values.join(';'));
			rowCount++;
		}
	}

	outputJSON(limit?: number, filters: Array<{column: string, pattern: string}> = [], headOnly = false, selectedColumns: string[] = []): void {
		if (!this.isLoaded)
			throw new Error('Table not loaded');

		const selectedSchema = this.getSelectedSchema(selectedColumns);

		if (headOnly) {
			const fieldNames: string[] = [];
			for (const [fieldName] of selectedSchema)
				fieldNames.push(fieldName);

			console.log(JSON.stringify(fieldNames, null, 2));
			return;
		}

		const allRows = this.getAllRows();
		const filteredRows: any[] = [];

		for (const [, row] of allRows) {
			if (!this.filterRow(row, filters))
				continue;

			if (limit !== undefined && filteredRows.length >= limit)
				break;

			// Filter the row to only include selected columns
			const filteredRow: any = {};
			for (const [fieldName] of selectedSchema) {
				if (row.hasOwnProperty(fieldName))
					filteredRow[fieldName] = row[fieldName];
			}

			filteredRows.push(filteredRow);
		}

		console.log(JSON.stringify(filteredRows, null, 2));
	}

	outputCount(filters: Array<{column: string, pattern: string}> = []): void {
		if (!this.isLoaded)
			throw new Error('Table not loaded');

		const allRows = this.getAllRows();
		let count = 0;

		for (const [, row] of allRows) {
			if (this.filterRow(row, filters))
				count++;
		}

		console.log(count);
	}
}

async function main() {
	const rawArgs = process.argv.slice(2);
	const validParams = ['json', 'csv', 'limit', 'filter', 'head', 'columns', 'count'];

	const params = new Map<string, string | boolean>();
	const args: string[] = [];

	for (const arg of rawArgs) {
		if (arg.startsWith('--')) {
			const paramName = arg.substring(2);
			let key = paramName;
			let value: string | boolean = true;

			if (paramName.includes('='))
				[key, value] = paramName.split('=', 2);

			if (!validParams.includes(key)) {
				console.error(`Unknown flag: --${key}`);
				console.error('Usage: db2 [--json|--csv] [--limit=N] [--filter=column:pattern] [--head] [--columns=col1,col2] [--count] <db2_file>');
				process.exit(1);
			}

			params.set(key, value);
		} else {
			args.push(arg);
		}
	}

	let outputFormat = 'csv';
	let limit: number | undefined;
	let filters: Array<{column: string, pattern: string}> = [];
	let headOnly = false;
	let selectedColumns: string[] = [];
	let countOnly = false;

	if (params.has('json')) {
		outputFormat = 'json';
	} else if (params.has('csv')) {
		outputFormat = 'csv';
	}

	if (params.has('limit')) {
		const limitStr = params.get('limit') as string;
		const limitNum = parseInt(limitStr);
		if (isNaN(limitNum) || limitNum <= 0) {
			console.error(`Error: Invalid limit value: ${limitStr}`);
			process.exit(1);
		}
		limit = limitNum;
	}

	if (params.has('filter')) {
		const filterValues = rawArgs.filter(arg => arg.startsWith('--filter=')).map(arg => arg.substring(9));
		for (const filterStr of filterValues) {
			const colonIndex = filterStr.indexOf(':');
			if (colonIndex === -1) {
				console.error(`Error: Invalid filter format: ${filterStr}. Use --filter=column:pattern`);
				process.exit(1);
			}
			const column = filterStr.substring(0, colonIndex).trim();
			const pattern = filterStr.substring(colonIndex + 1).trim();
			if (column === '' || pattern === '') {
				console.error(`Error: Invalid filter format: ${filterStr}. Use --filter=column:pattern`);
				process.exit(1);
			}
			filters.push({column, pattern});
		}
	}

	if (params.has('head'))
		headOnly = true;

	if (params.has('columns')) {
		const columnsStr = params.get('columns') as string;
		if (columnsStr && columnsStr.length > 0)
			selectedColumns = columnsStr.split(',').map(col => col.trim());
	}

	if (params.has('count'))
		countOnly = true;

	const filePath = args[0];
	if (!filePath) {
		console.error('Usage: db2 [--json|--csv] [--limit=N] [--filter=column:pattern] [--head] [--columns=col1,col2] [--count] <db2_file>');
		process.exit(1);
	}

	if (args.length > 1) {
		console.error('Usage: db2 [--json|--csv] [--limit=N] [--filter=column:pattern] [--head] [--columns=col1,col2] [--count] <db2_file>');
		process.exit(1);
	}

	if (!fs.existsSync(filePath)) {
		console.error(`Error: File ${filePath} does not exist`);
		process.exit(1);
	}

	try {
		const reader = new DB2Reader(path.basename(filePath));
		await reader.parse(filePath);

		if (countOnly) {
			reader.outputCount(filters);
		} else if (outputFormat === 'json') {
			reader.outputJSON(limit, filters, headOnly, selectedColumns);
		} else {
			reader.outputCSV(limit, filters, headOnly, selectedColumns);
		}
	} catch (error) {
		console.error(`Error: ${error}`);
		process.exit(1);
	}
}

// Run if called directly
if (import.meta.main) {
	main().catch(error => {
		console.error(`Fatal error: ${error}`);
		process.exit(1);
	});
}