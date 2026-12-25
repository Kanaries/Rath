import { SAMPLE_CARS, type SampleCar } from './sample-cars';

export type CarField = 'mpg' | 'cyl' | 'disp' | 'hp' | 'wt' | 'acc';
type SizeBy = 'cyl' | 'hp' | 'year';
type ColorBy = 'origin' | 'year';

export type SampleView =
    | { type: 'scatter'; x: CarField; y: CarField; size?: SizeBy; color?: ColorBy }
    | { type: 'histogram'; x: 'mpg' | 'acc' }
    | { type: 'bar'; y: CarField }
    | { type: 'line'; y: CarField };

const scatter = (x: CarField, y: CarField, size?: SizeBy, color?: ColorBy): SampleView => ({ type: 'scatter', x, y, size, color });
const bar = (y: CarField): SampleView => ({ type: 'bar', y });
const line = (y: CarField): SampleView => ({ type: 'line', y });

/** The views Data Autopilot finds in the Cars demo, in the order it ranks them. */
export const SAMPLE_VIEWS: readonly SampleView[] = [
    scatter('hp', 'disp', 'cyl'),
    scatter('hp', 'wt', 'cyl'),
    { type: 'histogram', x: 'mpg' },
    { type: 'histogram', x: 'acc' },
    bar('disp'),
    scatter('cyl', 'disp', undefined, 'origin'),
    scatter('disp', 'wt', undefined, 'origin'),
    scatter('wt', 'disp', 'cyl', 'origin'),
    bar('cyl'),
    scatter('cyl', 'wt', undefined, 'origin'),
    bar('wt'),
    scatter('hp', 'disp', 'cyl', 'origin'),
    scatter('wt', 'disp', 'hp', 'origin'),
    scatter('hp', 'disp', undefined, 'origin'),
    scatter('hp', 'wt', 'cyl', 'origin'),
    bar('mpg'),
    scatter('cyl', 'hp', undefined, 'origin'),
    scatter('hp', 'wt', undefined, 'origin'),
    line('mpg'),
    bar('hp'),
    line('hp'),
    scatter('hp', 'disp', 'year'),
    line('disp'),
    scatter('wt', 'disp', 'hp', 'year'),
    scatter('hp', 'wt', 'year'),
    scatter('disp', 'wt', 'year'),
    line('wt'),
    scatter('hp', 'disp', 'cyl', 'year'),
    scatter('hp', 'wt', 'cyl', 'year'),
    scatter('wt', 'disp', 'cyl', 'year'),
    scatter('cyl', 'hp', 'year'),
    scatter('cyl', 'disp', 'year'),
    scatter('cyl', 'wt', 'year'),
    line('acc'),
    line('cyl'),
    bar('acc'),
];

export const DEFAULT_SAMPLE_VIEW = 7;

const COLUMN: Record<CarField, number> = { mpg: 0, cyl: 1, disp: 2, hp: 3, wt: 4, acc: 5 };
const YEAR = 6;
const ORIGIN = 7;

const SCATTER_AXIS: Record<CarField, { min: number; max: number; step: number }> = {
    mpg: { min: 0, max: 50, step: 10 },
    cyl: { min: 2, max: 9, step: 1 },
    disp: { min: 0, max: 500, step: 100 },
    hp: { min: 40, max: 240, step: 40 },
    wt: { min: 1500, max: 5500, step: 1000 },
    acc: { min: 0, max: 25, step: 5 },
};
const BAR_AXIS: Record<CarField, { max: number; step: number }> = {
    mpg: { max: 40, step: 10 },
    cyl: { max: 8, step: 2 },
    disp: { max: 250, step: 50 },
    hp: { max: 150, step: 50 },
    wt: { max: 4000, step: 1000 },
    acc: { max: 20, step: 5 },
};
const LINE_AXIS: Record<CarField, { min: number; max: number; step: number }> = {
    mpg: { min: 10, max: 35, step: 5 },
    cyl: { min: 3, max: 8, step: 1 },
    disp: { min: 100, max: 300, step: 50 },
    hp: { min: 60, max: 180, step: 40 },
    wt: { min: 2000, max: 3500, step: 500 },
    acc: { min: 12, max: 18, step: 2 },
};
const HISTOGRAM_AXIS = {
    mpg: { min: 5, max: 50, bin: 5, top: 100, step: 25, highlight: [15, 30] },
    acc: { min: 8, max: 26, bin: 2, top: 140, step: 35, highlight: [14, 18] },
} as const;

/** The series colors, from quiet to loud. Only one series ever gets the accent. */
export type Tone = 'neutral' | 'light' | 'accent';
const ORIGIN_TONE: readonly Tone[] = ['neutral', 'light', 'accent'];
const ERA_TONE: readonly Tone[] = ['neutral', 'light', 'accent'];

export interface AxisTick {
    /** Either the number to print or an origin index for categorical axes. */
    value: number;
    /** Percent of the drawing's width or height. */
    position: number;
}

export interface ChartGeometry {
    width: number;
    height: number;
    grid: string;
    marks: Record<Tone, string>;
    line: string;
    xTicks: AxisTick[];
    yTicks: AxisTick[];
    xIsOrigin: boolean;
}

const hasValue = (row: SampleCar, field: CarField) => field === 'cyl' || field === 'acc' || row[COLUMN[field]] > 0;
const valueOf = (row: SampleCar, field: CarField) => row[COLUMN[field]];
const eraOf = (row: SampleCar) => (row[YEAR] < 4 ? 0 : row[YEAR] < 8 ? 1 : 2);
const round = (value: number) => Math.round(value * 10) / 10;

export function meanOf(field: CarField, rows: readonly SampleCar[] = SAMPLE_CARS): number {
    const values = rows.filter((row) => hasValue(row, field)).map((row) => valueOf(row, field));
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function correlationOf(a: CarField, b: CarField): number {
    const rows = SAMPLE_CARS.filter((row) => hasValue(row, a) && hasValue(row, b));
    const meanA = meanOf(a, rows);
    const meanB = meanOf(b, rows);
    let covariance = 0;
    let varianceA = 0;
    let varianceB = 0;
    for (const row of rows) {
        const da = valueOf(row, a) - meanA;
        const db = valueOf(row, b) - meanB;
        covariance += da * db;
        varianceA += da * da;
        varianceB += db * db;
    }
    return covariance / Math.sqrt(varianceA * varianceB);
}

const originMeans = (field: CarField) =>
    [0, 1, 2].map((origin) =>
        meanOf(
            field,
            SAMPLE_CARS.filter((row) => row[ORIGIN] === origin)
        )
    );

function yearlyMeans(field: CarField): Array<{ year: number; value: number }> {
    const years = [...new Set(SAMPLE_CARS.map((row) => row[YEAR]))].sort((a, b) => a - b);
    return years.map((year) => ({
        year,
        value: meanOf(
            field,
            SAMPLE_CARS.filter((row) => row[YEAR] === year)
        ),
    }));
}

export type SampleFinding =
    | { key: 'together'; x: CarField; y: CarField }
    | { key: 'mpgRange' }
    | { key: 'accRange' }
    | { key: 'topOrigin'; field: CarField; origin: number }
    | { key: 'rise' | 'fall'; field: CarField; from: string; to: string };

/** The sentence a view is titled with, as data so that every language can phrase it. */
export function findingOf(view: SampleView): SampleFinding {
    if (view.type === 'scatter') return { key: 'together', x: view.x, y: view.y };
    if (view.type === 'histogram') return { key: view.x === 'mpg' ? 'mpgRange' : 'accRange' };
    if (view.type === 'bar') {
        const means = originMeans(view.y);
        return { key: 'topOrigin', field: view.y, origin: means.indexOf(Math.max(...means)) };
    }
    const means = yearlyMeans(view.y);
    const from = means[0].value;
    const to = means[means.length - 1].value;
    const digits = view.y === 'wt' || view.y === 'disp' || view.y === 'hp' ? 0 : 1;
    return { key: from < to ? 'rise' : 'fall', field: view.y, from: from.toFixed(digits), to: to.toFixed(digits) };
}

const PADDING = { left: 44, right: 10, top: 10, bottom: 30 };

export function layoutSampleView(view: SampleView, width: number, height: number): ChartGeometry {
    const { left, right, top, bottom } = PADDING;
    const toX = (ratio: number) => left + ratio * (width - left - right);
    const toY = (ratio: number) => height - bottom - ratio * (height - top - bottom);
    const geometry: ChartGeometry = {
        width,
        height,
        grid: '',
        marks: { neutral: '', light: '', accent: '' },
        line: '',
        xTicks: [],
        yTicks: [],
        xIsOrigin: view.type === 'bar',
    };
    const addYAxis = (min: number, max: number, step: number) => {
        for (let value = Math.ceil(min / step) * step; value <= max; value += step) {
            const y = toY((value - min) / (max - min));
            geometry.grid += `M${left} ${round(y)}H${width - right}`;
            geometry.yTicks.push({ value, position: round((y / height) * 100) });
        }
    };
    const addXTick = (value: number, ratio: number) => geometry.xTicks.push({ value, position: round((toX(ratio) / width) * 100) });
    const addDot = (tone: Tone, x: number, y: number, radius: number) => {
        const r = round(radius);
        geometry.marks[tone] += `M${round(x - r)} ${round(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    };
    const addRect = (tone: Tone, x0: number, x1: number, ratio: number) => {
        geometry.marks[tone] += `M${round(x0)} ${round(toY(0))}V${round(toY(ratio))}H${round(x1)}V${round(toY(0))}Z`;
    };

    if (view.type === 'scatter') {
        const xAxis = SCATTER_AXIS[view.x];
        const yAxis = SCATTER_AXIS[view.y];
        addYAxis(yAxis.min, yAxis.max, yAxis.step);
        for (let value = Math.ceil(xAxis.min / xAxis.step) * xAxis.step; value <= xAxis.max; value += xAxis.step) {
            if (view.x === 'cyl' && (value <= 2 || value >= 9)) continue;
            addXTick(value, (value - xAxis.min) / (xAxis.max - xAxis.min));
        }
        SAMPLE_CARS.forEach((row, index) => {
            if (!hasValue(row, view.x) || !hasValue(row, view.y)) return;
            // Cylinders take five values only: spread them a little so that dots do not hide each other.
            const jitter = view.x === 'cyl' ? (((index * 37) % 17) / 17 - 0.5) * 0.34 : 0;
            const x = toX((valueOf(row, view.x) + jitter - xAxis.min) / (xAxis.max - xAxis.min));
            const y = toY((valueOf(row, view.y) - yAxis.min) / (yAxis.max - yAxis.min));
            let weight = 0.4;
            if (view.size === 'cyl') weight = (row[COLUMN.cyl] - 2) / 6;
            else if (view.size === 'hp') weight = row[COLUMN.hp] / 230;
            else if (view.size === 'year') weight = row[YEAR] / 12;
            let tone: Tone = 'neutral';
            if (view.color === 'origin') tone = ORIGIN_TONE[row[ORIGIN]];
            else if (view.color === 'year') tone = ERA_TONE[eraOf(row)];
            addDot(tone, x, y, 2.2 + weight * 2.6);
        });
    } else if (view.type === 'histogram') {
        const { min, max, bin, top: topCount, step, highlight } = HISTOGRAM_AXIS[view.x];
        const counts = new Array<number>((max - min) / bin).fill(0);
        for (const row of SAMPLE_CARS) {
            if (hasValue(row, view.x)) counts[Math.min(counts.length - 1, Math.floor((valueOf(row, view.x) - min) / bin))] += 1;
        }
        addYAxis(0, topCount, step);
        counts.forEach((count, index) => {
            const start = min + index * bin;
            const highlighted = start >= highlight[0] && start < highlight[1];
            addRect(highlighted ? 'light' : 'neutral', toX(index / counts.length) + 2, toX((index + 1) / counts.length) - 2, count / topCount);
            addXTick(start, index / counts.length);
        });
    } else if (view.type === 'bar') {
        const { max, step } = BAR_AXIS[view.y];
        addYAxis(0, max, step);
        originMeans(view.y).forEach((mean, origin) => {
            const center = (origin + 0.5) / 3;
            addRect(ORIGIN_TONE[origin], toX(center - 0.06), toX(center + 0.06), mean / max);
            addXTick(origin, center);
        });
    } else {
        const { min, max, step } = LINE_AXIS[view.y];
        addYAxis(min, max, step);
        const means = yearlyMeans(view.y);
        means.forEach(({ year, value }, index) => {
            const x = toX(year / 12);
            const y = toY((value - min) / (max - min));
            geometry.line += `${index ? 'L' : 'M'}${round(x)} ${round(y)}`;
            if (index === 0 || index === means.length - 1) addDot('accent', x, y, 3.5);
        });
        for (const year of [0, 4, 8, 12]) addXTick(1970 + year, year / 12);
    }
    return geometry;
}
