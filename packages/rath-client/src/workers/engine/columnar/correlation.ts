import type { ColumnTable } from './columnTable';
import { groupByCodes } from './grouping';

function symmetricMatrix(size: number, cell: (i: number, j: number) => number): number[][] {
    const matrix = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (let i = 0; i < size; i++) {
        matrix[i][i] = 1;
        for (let j = i + 1; j < size; j++) matrix[i][j] = matrix[j][i] = cell(i, j);
    }
    return matrix;
}

function cramersV(table: ColumnTable, fieldX: string, fieldY: string): number {
    const x = table.encoded(fieldX);
    const y = table.encoded(fieldY);
    const { groupOf, firstRow, size } = groupByCodes(
        [
            { codes: x.codes, cardinality: x.values.length },
            { codes: y.codes, cardinality: y.values.length },
        ],
        table.size
    );
    const observed = new Uint32Array(size);
    for (let i = 0; i < groupOf.length; i++) observed[groupOf[i]]++;
    let chis = 0;
    for (let g = 0; g < size; g++) {
        const row = firstRow[g];
        const expected = (x.counts[x.codes[row]] * y.counts[y.codes[row]]) / table.size;
        const diff = observed[g] - expected;
        chis += (diff * diff) / expected;
    }
    return Math.sqrt(chis / (table.size * Math.min(x.values.length - 1, y.values.length - 1)));
}

/** Cramer's V of each pair of fields. */
export function cramersVMatrix(table: ColumnTable, fields: readonly string[]): number[][] {
    return symmetricMatrix(fields.length, (i, j) => cramersV(table, fields[i], fields[j]));
}

/** Pearson correlation coefficient of each pair of fields. */
export function pearsonMatrix(table: ColumnTable, fields: readonly string[]): number[][] {
    const centered = fields.map((fid) => {
        const column = table.numbers(fid);
        let sum = 0;
        for (let i = 0; i < column.length; i++) sum += column[i];
        const mean = sum / column.length;
        const diffs = new Float64Array(column.length);
        let squares = 0;
        for (let i = 0; i < column.length; i++) {
            const diff = column[i] - mean;
            diffs[i] = diff;
            squares += diff * diff;
        }
        return { diffs, squares };
    });
    return symmetricMatrix(fields.length, (i, j) => {
        const x = centered[i].diffs;
        const y = centered[j].diffs;
        let product = 0;
        for (let k = 0; k < x.length; k++) product += x[k] * y[k];
        return product / Math.sqrt(centered[i].squares * centered[j].squares);
    });
}
