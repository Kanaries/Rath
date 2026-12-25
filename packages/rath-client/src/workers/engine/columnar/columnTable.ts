import type { IRow } from '../../../interfaces';

/** A column encoded as dense integer codes. Codes are handed out in order of first appearance. */
export interface EncodedColumn {
    codes: Uint32Array;
    /** code -> value */
    values: any[];
    /** code -> number of rows */
    counts: Uint32Array;
}

/** A dimension as the cube sees it: members are identified by their string form. */
export interface DimensionColumn {
    codes: Uint32Array;
    members: string[];
}

/** Number of bins of the `dist` aggregator. Same as DEFAULT_BIN_NUM in visual-insights. */
export const DIST_BIN_NUM = 8;
/** Marks a row whose value can not be put in any bin (e.g. NaN). */
const NO_BIN = 255;

function encodeNumbers(data: Float64Array): EncodedColumn {
    const n = data.length;
    const codes = new Uint32Array(n);
    const values: number[] = [];
    const counts: number[] = [];
    const float = new Float64Array(1);
    const bits = new Uint32Array(float.buffer);
    const hash = (value: number) => {
        float[0] = value;
        const h = Math.imul(bits[0], 0x9e3779b1) ^ Math.imul(bits[1], 0x85ebca6b);
        return (h ^ (h >>> 15)) >>> 0;
    };
    // open addressing table of code + 1, 0 means empty
    let mask = 1023;
    let table = new Uint32Array(mask + 1);
    let nanCode = -1;
    for (let i = 0; i < n; i++) {
        // -0 + 0 === 0, so that both zeros share a code like they do in a Map.
        const value = data[i] + 0;
        if (value !== value) {
            if (nanCode === -1) {
                nanCode = values.length;
                values.push(value);
                counts.push(0);
            }
            codes[i] = nanCode;
            counts[nanCode]++;
            continue;
        }
        let slot = hash(value) & mask;
        while (table[slot] !== 0 && values[table[slot] - 1] !== value) slot = (slot + 1) & mask;
        if (table[slot] !== 0) {
            const code = table[slot] - 1;
            codes[i] = code;
            counts[code]++;
            continue;
        }
        codes[i] = values.length;
        values.push(value);
        counts.push(1);
        table[slot] = values.length;
        if (values.length * 2 > mask) {
            mask = mask * 2 + 1;
            table = new Uint32Array(mask + 1);
            for (let code = 0; code < values.length; code++) {
                if (code === nanCode) continue;
                let s = hash(values[code]) & mask;
                while (table[s] !== 0) s = (s + 1) & mask;
                table[s] = code + 1;
            }
        }
    }
    return { codes, values, counts: Uint32Array.from(counts) };
}

function encodeValues(rows: readonly IRow[], fid: string): EncodedColumn {
    const codes = new Uint32Array(rows.length);
    const values: any[] = [];
    const counts: number[] = [];
    const codeOf = new Map<any, number>();
    for (let i = 0; i < rows.length; i++) {
        const value = rows[i][fid];
        let code = codeOf.get(value);
        if (code === undefined) {
            code = values.length;
            codeOf.set(value, code);
            values.push(value);
            counts.push(0);
        }
        codes[i] = code;
        counts[code]++;
    }
    return { codes, values, counts: Uint32Array.from(counts) };
}

/**
 * Columnar view of a row based data source. Every column is extracted at most once and shared by
 * field summary, correlation graph and cube.
 */
export class ColumnTable {
    public readonly rows: readonly IRow[];
    public readonly size: number;
    private encodedColumns: Map<string, EncodedColumn> = new Map();
    private dimensionColumns: Map<string, DimensionColumn> = new Map();
    private numericColumns: Map<string, Float64Array> = new Map();
    private binColumns: Map<string, Uint8Array> = new Map();
    private ranges: Map<string, [number, number]> = new Map();

    public constructor(rows: readonly IRow[]) {
        this.rows = rows;
        this.size = rows.length;
    }

    /** Values are distinguished in the same way as a Map does, 1 and '1' are different. */
    public encoded(fid: string): EncodedColumn {
        let column = this.encodedColumns.get(fid);
        if (column === undefined) {
            const { rows } = this;
            const allNumbers = rows.every((row) => typeof row[fid] === 'number');
            column = allNumbers ? encodeNumbers(this.numbers(fid)) : encodeValues(rows, fid);
            this.encodedColumns.set(fid, column);
        }
        return column;
    }

    public dimension(fid: string): DimensionColumn {
        let column = this.dimensionColumns.get(fid);
        if (column === undefined) {
            const { codes, values } = this.encoded(fid);
            const members: string[] = [];
            const memberCode = new Map<string, number>();
            const recode = new Uint32Array(values.length);
            for (let i = 0; i < values.length; i++) {
                const member = values[i] === null || values[i] === undefined ? '' : String(values[i]);
                let code = memberCode.get(member);
                if (code === undefined) {
                    code = members.length;
                    memberCode.set(member, code);
                    members.push(member);
                }
                recode[i] = code;
            }
            column = { codes: members.length === values.length ? codes : codes.map((code) => recode[code]), members };
            this.dimensionColumns.set(fid, column);
        }
        return column;
    }

    public numbers(fid: string): Float64Array {
        let column = this.numericColumns.get(fid);
        if (column === undefined) {
            const { rows, size } = this;
            column = new Float64Array(size);
            for (let i = 0; i < size; i++) column[i] = Number(rows[i][fid]);
            this.numericColumns.set(fid, column);
        }
        return column;
    }

    /** [min, max], or [NaN, NaN] if there is any value which is not a number. */
    public range(fid: string): [number, number] {
        let range = this.ranges.get(fid);
        if (range === undefined) {
            const column = this.numbers(fid);
            let min = Infinity;
            let max = -Infinity;
            for (let i = 0; i < column.length; i++) {
                const value = column[i];
                if (value !== value) {
                    min = max = NaN;
                    break;
                }
                if (value < min) min = value;
                if (value > max) max = value;
            }
            range = [min, max];
            this.ranges.set(fid, range);
        }
        return range;
    }

    /** Index of the equal width bin of each row. */
    public bins(fid: string): Uint8Array {
        let bins = this.binColumns.get(fid);
        if (bins === undefined) {
            const column = this.numbers(fid);
            const [min, max] = this.range(fid);
            const step = ((min === max ? max + 0.1 : max) - min) / DIST_BIN_NUM;
            bins = new Uint8Array(column.length);
            for (let i = 0; i < column.length; i++) {
                const bin = Math.floor((column[i] - min) / step);
                if (bin >= 0 && bin < DIST_BIN_NUM) bins[i] = bin;
                else bins[i] = bin === DIST_BIN_NUM ? DIST_BIN_NUM - 1 : NO_BIN;
            }
            this.binColumns.set(fid, bins);
        }
        return bins;
    }

    /** Drop the codes of fields which are not going to be grouped by, they are as long as the table. */
    public releaseEncoded(fids: readonly string[]) {
        for (const fid of fids) this.encodedColumns.delete(fid);
    }
}
