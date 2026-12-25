import { RATH_INDEX_COLUMN_KEY } from '../constants';
import type { IMuteFieldBase, IRow } from '../interfaces';

const MAX_SCANNED_ROWS = 2000;
const MAX_SCANNED_FIELDS = 12;
const MAX_POINTS = 240;
const SPARK_BINS = 14;
/** A pair this close to a straight line is a copy or a unit change, not something worth looking at. */
const DUPLICATE_CORRELATION = 0.995;

/** A tiny, serializable picture of a dataset, stored beside its meta so that lists never load the rows. */
export interface IDatasetPreview {
    /** Bin heights in [0, 1] for the first measure. */
    spark?: number[];
    /** The two most related measures. Points are [x, y] in [0, 1]. */
    scatter?: { x: string; y: string; points: Array<[number, number]> };
}

function toNumber(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string' || value.trim() === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function sampleEvenly<T>(items: readonly T[], size: number): T[] {
    if (items.length <= size) return items.slice();
    const step = items.length / size;
    return Array.from({ length: size }, (_, index) => items[Math.floor(index * step)]);
}

/** The range that holds the middle 98% of values, so one outlier does not flatten the picture. */
function robustRange(values: readonly number[]): [number, number] {
    const sorted = values.slice().sort((a, b) => a - b);
    const cut = Math.floor(sorted.length * 0.01);
    return [sorted[cut], sorted[sorted.length - 1 - cut]];
}

const round = (value: number) => Math.round(value * 1000) / 1000;

function correlation(pairs: ReadonlyArray<[number, number]>): number {
    const n = pairs.length;
    const meanX = pairs.reduce((sum, [x]) => sum + x, 0) / n;
    const meanY = pairs.reduce((sum, [, y]) => sum + y, 0) / n;
    let covariance = 0;
    let varianceX = 0;
    let varianceY = 0;
    for (const [x, y] of pairs) {
        covariance += (x - meanX) * (y - meanY);
        varianceX += (x - meanX) ** 2;
        varianceY += (y - meanY) ** 2;
    }
    return varianceX > 0 && varianceY > 0 ? covariance / Math.sqrt(varianceX * varianceY) : 0;
}

export function buildDatasetPreview(fields: readonly IMuteFieldBase[], dataSource: readonly IRow[]): IDatasetPreview {
    const rows = sampleEvenly(dataSource, MAX_SCANNED_ROWS);
    const measures = fields
        .filter((field) => field.fid !== RATH_INDEX_COLUMN_KEY)
        .map((field) => ({ name: field.name || field.fid, values: rows.map((row) => toNumber(row[field.fid])) }))
        .filter(({ values }) => {
            const present = values.filter((value) => value !== null);
            return present.length >= Math.max(2, rows.length * 0.6) && new Set(present).size > 2;
        })
        .slice(0, MAX_SCANNED_FIELDS);
    if (measures.length === 0) return {};

    const preview: IDatasetPreview = {};
    // Prefer measures with some spread: codes and small counts line up in stripes.
    const continuous = measures.filter(({ values }) => new Set(values).size > SPARK_BINS);
    const main = continuous[0] ?? measures[0];
    const candidates = continuous.length > 1 ? continuous : measures;
    const mainValues = main.values.filter((value): value is number => value !== null);
    const [min, max] = robustRange(mainValues);
    if (max > min) {
        const bins = new Array<number>(SPARK_BINS).fill(0);
        for (const value of mainValues) {
            if (value < min || value > max) continue;
            bins[Math.min(SPARK_BINS - 1, Math.floor(((value - min) / (max - min)) * SPARK_BINS))] += 1;
        }
        const top = Math.max(...bins);
        preview.spark = bins.map((count) => round(count / top));
    }

    let best: { x: number; y: number; pairs: Array<[number, number]>; strength: number } | null = null;
    for (let x = 0; x < candidates.length; x++) {
        for (let y = x + 1; y < candidates.length; y++) {
            const pairs: Array<[number, number]> = [];
            for (let index = 0; index < rows.length; index++) {
                const a = candidates[x].values[index];
                const b = candidates[y].values[index];
                if (a !== null && b !== null) pairs.push([a, b]);
            }
            if (pairs.length < 8) continue;
            const strength = Math.abs(correlation(pairs));
            if (strength < DUPLICATE_CORRELATION && strength > (best?.strength ?? 0)) best = { x, y, pairs, strength };
        }
    }
    if (best) {
        const [minX, maxX] = robustRange(best.pairs.map(([x]) => x));
        const [minY, maxY] = robustRange(best.pairs.map(([, y]) => y));
        if (maxX > minX && maxY > minY) {
            preview.scatter = {
                x: candidates[best.x].name,
                y: candidates[best.y].name,
                points: sampleEvenly(best.pairs, MAX_POINTS)
                    .filter(([x, y]) => x >= minX && x <= maxX && y >= minY && y <= maxY)
                    .map(([x, y]) => [round((x - minX) / (maxX - minX)), round((y - minY) / (maxY - minY))]),
            };
        }
    }
    return preview;
}
