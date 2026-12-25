export interface CodeColumn {
    codes: Uint32Array;
    cardinality: number;
}

export interface Grouping {
    /** row -> group. Groups are numbered in order of first appearance. */
    groupOf: Uint32Array;
    /** group -> its first row */
    firstRow: Uint32Array;
    size: number;
}

/** Tables below this size are always addressed directly. */
const MIN_DENSE_SIZE = 1 << 16;

function firstRows(groupOf: Uint32Array, size: number): Uint32Array {
    const firstRow = new Uint32Array(size);
    let next = 0;
    for (let i = 0; next < size; i++) {
        if (groupOf[i] === next) firstRow[next++] = i;
    }
    return firstRow;
}

function refineDense(left: Uint32Array, right: CodeColumn, leftSize: number): Grouping {
    const n = left.length;
    const { codes, cardinality } = right;
    const groupOf = new Uint32Array(n);
    const table = new Uint32Array(leftSize * cardinality); // group + 1, 0 means empty
    let size = 0;
    for (let i = 0; i < n; i++) {
        const cell = left[i] * cardinality + codes[i];
        let group = table[cell];
        if (group === 0) {
            group = ++size;
            table[cell] = group;
        }
        groupOf[i] = group - 1;
    }
    return { groupOf, size, firstRow: firstRows(groupOf, size) };
}

function refineHash(left: Uint32Array, right: CodeColumn): Grouping {
    const n = left.length;
    const { codes } = right;
    const groupOf = new Uint32Array(n);
    const firstRow = new Uint32Array(n);
    let capacity = 1024;
    while (capacity < n * 2) capacity *= 2;
    const mask = capacity - 1;
    const table = new Uint32Array(capacity); // group + 1, 0 means empty
    let size = 0;
    for (let i = 0; i < n; i++) {
        const a = left[i];
        const b = codes[i];
        const h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b);
        let slot = (h ^ (h >>> 15)) & mask;
        let group = table[slot];
        while (group !== 0) {
            const row = firstRow[group - 1];
            if (left[row] === a && codes[row] === b) break;
            slot = (slot + 1) & mask;
            group = table[slot];
        }
        if (group === 0) {
            firstRow[size] = i;
            group = ++size;
            table[slot] = group;
        }
        groupOf[i] = group - 1;
    }
    return { groupOf, size, firstRow: firstRow.slice(0, size) };
}

/**
 * Group rows by several code columns.
 * The codes of each column must be dense and numbered in order of first appearance.
 */
export function groupByCodes(columns: readonly CodeColumn[], rowCount: number): Grouping {
    if (columns.length === 0 || rowCount === 0) {
        const size = rowCount === 0 ? 0 : 1;
        return { groupOf: new Uint32Array(rowCount), firstRow: new Uint32Array(size), size };
    }
    let size = columns[0].cardinality;
    let groupOf = columns[0].codes;
    if (columns.length === 1) return { groupOf, size, firstRow: firstRows(groupOf, size) };
    let grouping: Grouping | null = null;
    for (let i = 1; i < columns.length; i++) {
        const dense = size * columns[i].cardinality <= Math.max(MIN_DENSE_SIZE, rowCount * 4);
        grouping = dense ? refineDense(groupOf, columns[i], size) : refineHash(groupOf, columns[i]);
        groupOf = grouping.groupOf;
        size = grouping.size;
    }
    return grouping!;
}
