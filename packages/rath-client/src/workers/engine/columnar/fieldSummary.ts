import { IDataType, IFieldSummary, ISemanticType, Utils } from 'visual-insights';
import type { ColumnTable } from './columnTable';

/** Same as BIN_NUM_FOR_ANALYTIC in visual-insights. */
const ENTROPY_BIN_NUM = 16;

const isMissing = (value: any) => value === null || value === undefined;
const isTime = (value: any) => Utils.isFieldTime([{ value }], 'value');

const DATA_TYPE_TESTS: [IDataType, (value: any) => boolean][] = [
    ['boolean', (value) => value === 'true' || value === 'false' || value === true || value === false],
    // eslint-disable-next-line no-bitwise
    ['integer', (value) => +value === ~~+value],
    ['number', (value) => !isNaN(+value)],
    ['date', (value) => !isNaN(Date.parse(value))],
];

function inferDataType(members: any[]): IDataType {
    // eslint-disable-next-line no-self-compare
    const valid = members.filter((value) => !isMissing(value) && value === value);
    const matched = DATA_TYPE_TESTS.find(([, test]) => valid.every(test));
    return matched ? matched[0] : 'string';
}

function inferSemanticType(members: any[]): ISemanticType {
    if (members.every(isTime)) return 'temporal';
    if (members.every((value) => isMissing(value) || !isNaN(+value))) {
        return members.length > ENTROPY_BIN_NUM ? 'quantitative' : 'ordinal';
    }
    return 'nominal';
}

function entropyOf(counts: ArrayLike<number>): number {
    let total = 0;
    for (let i = 0; i < counts.length; i++) total += counts[i];
    let sum = 0;
    for (let i = 0; i < counts.length; i++) {
        const p = counts[i] / total;
        sum += p * Math.log2(p);
    }
    return -sum;
}

function binnedEntropy(table: ColumnTable, fid: string): number {
    const column = table.numbers(fid);
    const [min, max] = table.range(fid);
    const step = (max - min) / ENTROPY_BIN_NUM;
    const counts = new Array<number>(ENTROPY_BIN_NUM).fill(0);
    for (let i = 0; i < column.length; i++) {
        const bin = Math.floor((column[i] - min) / step);
        if (bin >= 0) counts[Math.min(bin, ENTROPY_BIN_NUM - 1)]++;
    }
    return entropyOf(counts);
}

/**
 * Columnar version of `getFieldsSummary` in visual-insights. Type inference only depends on the set of
 * members, so that it runs on distinct values instead of all the rows.
 */
export function summarizeField(table: ColumnTable, fid: string): IFieldSummary {
    const { values, counts } = table.encoded(fid);
    const dataType = inferDataType(values);
    const semanticType = inferSemanticType(values);
    const isMeasure = (dataType === 'integer' || dataType === 'number') && semanticType !== 'ordinal';
    const useBins = isMeasure && values.length > ENTROPY_BIN_NUM;
    const [min, max] = useBins ? table.range(fid) : [Infinity, -Infinity];
    return {
        key: fid,
        analyticType: isMeasure ? 'measure' : 'dimension',
        semanticType,
        dataType,
        features: {
            unique: values.length,
            size: table.size,
            entropy: useBins ? binnedEntropy(table, fid) : entropyOf(counts),
            maxEntropy: Math.log2(useBins ? ENTROPY_BIN_NUM : values.length),
            min,
            max,
        },
    } as IFieldSummary;
}
