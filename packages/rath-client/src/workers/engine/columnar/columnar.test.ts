import { Cube, ICubeStorageManageMode, IFieldSummary, InsightFlow, StatFuncName, Statistics } from 'visual-insights';
import type { IRow } from '../../../interfaces';
import { RathEngine } from '../core';
import { ColumnTable } from './columnTable';
import { cramersVMatrix, pearsonMatrix } from './correlation';
import { ColumnarCube } from './cube';
import { groupByCodes } from './grouping';

const OPS: StatFuncName[] = ['sum', 'mean', 'count', 'min', 'max', 'dist'];

function createRandom(seed: number) {
    let state = seed;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const DIMENSIONS = ['city', 'grade', 'mixed', 'id'];
const MEASURES = ['price', 'cost', 'constant', 'sparse'];

/** `mixed` has missing values and members which are only different in type, `sparse` has missing values. */
function createRows(size: number): IRow[] {
    const random = createRandom(7);
    const mixedMembers = [1, '1', null, undefined, '', 'a', true];
    return Array.from({ length: size }, (_, i) => {
        const base = random();
        return {
            city: `city-${Math.floor(base * 6)}`,
            grade: Math.floor((base * 0.6 + random() * 0.4) * 4),
            mixed: mixedMembers[Math.floor(random() * mixedMembers.length)],
            id: `id-${i % Math.ceil(size * 0.8)}`,
            price: base * 100 + random() * 10,
            cost: base * -50 + random(),
            constant: 3,
            sparse: random() < 0.2 ? null : 1 + random() * 5,
        };
    });
}

function createCubes(rows: IRow[], dimensions: string[], measures: string[], memoryBudget?: number) {
    const reference = new Cube({
        dimensions,
        measures,
        dataSource: rows,
        cubeStorageManageMode: ICubeStorageManageMode.LocalCache,
        storage: {} as Cube['storage'],
    });
    const cube = new ColumnarCube({ dimensions, measures, table: new ColumnTable(rows), memoryBudget });
    return { reference, cube };
}

const isClose = (a: any, b: any): boolean => {
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => isClose(v, b[i]));
    if (typeof a === 'number' && typeof b === 'number') return Object.is(a, b) || Math.abs(a - b) < 1e-8;
    return a === b;
};

/** Collects mismatched rows before asserting, since an assertion for each cell is slow. */
function expectCloseRows(actual: IRow[], expected: IRow[]) {
    expect(actual.length).toBe(expected.length);
    const mismatched = actual
        .map((row, i) => ({ actual: row, expected: expected[i] }))
        .filter(({ actual: x, expected: y }) => {
            const keys = Object.keys(y);
            return Object.keys(x).length !== keys.length || !keys.every((key) => isClose(x[key], y[key]));
        });
    expect(mismatched).toEqual([]);
}

describe('groupByCodes', () => {
    test('dense and hash grouping number the groups in order of first appearance', () => {
        const random = createRandom(3);
        for (const cardinality of [3, 3000]) {
            const size = 5000;
            const encode = () => {
                const seen = new Map<number, number>();
                const codes = Uint32Array.from({ length: size }, () => {
                    const value = Math.floor(random() * cardinality);
                    if (!seen.has(value)) seen.set(value, seen.size);
                    return seen.get(value)!;
                });
                return { codes, cardinality: seen.size };
            };
            const columns = [encode(), encode(), encode()];
            const { groupOf, firstRow, size: groupCount } = groupByCodes(columns, size);
            const expected = new Map<string, number>();
            const expectedFirst: number[] = [];
            const expectedGroupOf: number[] = [];
            for (let i = 0; i < size; i++) {
                const key = columns.map((c) => c.codes[i]).join('|');
                if (!expected.has(key)) {
                    expected.set(key, expected.size);
                    expectedFirst.push(i);
                }
                expectedGroupOf.push(expected.get(key)!);
            }
            expect(Array.from(groupOf)).toEqual(expectedGroupOf);
            expect(groupCount).toBe(expected.size);
            expect(Array.from(firstRow)).toEqual(expectedFirst);
        }
    });
});

describe('ColumnarCube', () => {
    const rows = createRows(1200);
    const views = [[], ['city'], ['mixed'], ['id'], ['grade', 'city'], ['mixed', 'grade'], ['id', 'city'], ['city', 'grade', 'mixed'], DIMENSIONS];

    // a tiny budget keeps evicting cuboids, results should not be affected.
    test.each([undefined, 1])('answers the same as Cube in visual-insights, budget: %s', async (memoryBudget) => {
        const measures = MEASURES.filter((mea) => mea !== 'sparse');
        const { reference, cube } = createCubes(rows, DIMENSIONS, measures, memoryBudget);
        await reference.buildBaseCuboid();
        await cube.buildCuboidOnCluster(['city', 'grade', 'mixed']);
        for (const view of [...views, ...views]) {
            const expected = await reference.getCuboid(view);
            const actual = await cube.getCuboid(view);
            for (const op of OPS) {
                const ops = measures.map(() => op);
                expectCloseRows(await actual.getAggregatedRows(measures, ops), await expected.getAggregatedRows(measures, ops));
            }
        }
        if (memoryBudget !== undefined) expect(cube.cuboidSize).toBe(1);
    });

    test('missing values of measures are counted as 0', async () => {
        const { reference, cube } = createCubes(rows, ['city'], ['sparse']);
        await reference.buildBaseCuboid();
        for (const op of ['sum', 'mean', 'count', 'dist'] as StatFuncName[]) {
            const expected = await (await reference.getCuboid(['city'])).getAggregatedRows(['sparse'], [op]);
            expectCloseRows(await (await cube.getCuboid(['city'])).getAggregatedRows(['sparse'], [op]), expected);
        }
    });

    test('empty data source', async () => {
        const { cube } = createCubes([], ['city'], ['price']);
        for (const view of [[], ['city']]) {
            expect(await (await cube.getCuboid(view)).getAggregatedRows(['price'], ['dist'])).toEqual([]);
        }
    });
});

describe('correlation', () => {
    test('is the same as visual-insights', () => {
        const rows = createRows(800);
        const table = new ColumnTable(rows);
        const cases: [string[], number[][], (rows: IRow[], x: string, y: string) => number][] = [
            [DIMENSIONS, cramersVMatrix(table, DIMENSIONS), Statistics.cramersV],
            [MEASURES, pearsonMatrix(table, MEASURES), Statistics.pearsonCC],
        ];
        for (const [fields, matrix, reference] of cases) {
            for (let i = 0; i < fields.length; i++) {
                expect(matrix[i][i]).toBe(1);
                for (let j = i + 1; j < fields.length; j++) {
                    const expected = reference(rows, fields[i], fields[j]);
                    if (Number.isNaN(expected)) expect(matrix[i][j]).toBeNaN();
                    else expect(matrix[i][j]).toBeCloseTo(expected, 10);
                    expect(matrix[j][i]).toBe(matrix[i][j]);
                }
            }
        }
    });
});

describe('RathEngine', () => {
    const createEngine = <T extends InstanceType<typeof InsightFlow.VIEngine>>(engine: T, rows: IRow[], fids: string[]): T => {
        engine.setData(rows).setFields(fids.map((key) => ({ key, semanticType: '?', analyticType: '?', dataType: '?' })));
        engine.univarSelection();
        return engine;
    };
    const expectSameFields = (actual: IFieldSummary[], expected: IFieldSummary[]) => {
        expect(actual.map((f) => ({ ...f, features: null }))).toEqual(expected.map((f) => ({ ...f, features: null })));
        actual.forEach((field, i) => {
            for (const key of Object.keys(expected[i].features)) {
                const value = expected[i].features[key];
                if (Number.isFinite(value)) expect(field.features[key]).toBeCloseTo(value, 10);
                else expect(field.features[key]).toBe(value);
            }
        });
    };

    test('field summary and selection are the same as VIEngine', () => {
        const rows = createRows(1000).map((row, i) => ({
            ...row,
            date: `2020-0${(i % 9) + 1}-11`,
            year: 1990 + (i % 30),
            datetimeText: `Dec ${(i % 28) + 1}, 2020 10:00`,
            flag: i % 3 === 0,
            numberText: `${i * 0.5}`,
            nan: i % 50 === 0 ? NaN : i,
            missing: undefined,
            blank: i % 2 ? '' : i,
            zero: i % 2 ? 0 : -0,
        }));
        const fids = Object.keys(rows[0]);
        const actual = createEngine(new RathEngine(), rows, fids);
        const expected = createEngine(new InsightFlow.VIEngine(), rows, fids);
        expectSameFields(actual.rawFields, expected.rawFields);
        expectSameFields(actual.fields, expected.fields);
        // more than 25 fields, some of them are dropped.
        const wideRows = rows.map((row) => ({ ...row, ...Object.fromEntries(Object.entries(row).map(([k, v]) => [`${k}_2`, v])) }));
        const wideFids = Object.keys(wideRows[0]);
        expectSameFields(
            createEngine(new RathEngine(), wideRows, wideFids).fields,
            createEngine(new InsightFlow.VIEngine(), wideRows, wideFids).fields
        );
    });

    test('views are scored by entropy loss', async () => {
        const rows = createRows(1500);
        const engine = createEngine(new RathEngine(), rows, ['city', 'grade', 'price', 'cost']);
        engine.fields.forEach((f) => {
            f.analyticType = MEASURES.includes(f.key) ? 'measure' : 'dimension';
        });
        engine.buildGraph();
        engine.clusterFields();
        await engine.buildCube();
        engine.buildSubspaces();
        const spaces = await engine.createInsightSpaces();
        const reference = new Cube({
            dimensions: engine.dimensions,
            measures: engine.measures,
            dataSource: rows,
            storage: {} as Cube['storage'],
        });
        await reference.buildBaseCuboid();
        const entropy = (counts: number[]) => {
            const total = counts.reduce((t, v) => t + v, 0);
            return -counts.filter((v) => v > 0).reduce((t, v) => t + (v / total) * Math.log2(v / total), 0);
        };
        const views = spaces.filter((s) => s.dimensions.length > 0);
        expect(views.some((s) => s.dimensions.length === 2)).toBe(true);
        for (const { dimensions, measures, score } of views) {
            const ops = measures.map((): StatFuncName => 'dist');
            const [total] = await (await reference.getCuboid([])).getAggregatedRows(measures, ops);
            const groups = await (await reference.getCuboid(dimensions)).getAggregatedRows(measures, ops);
            let expected = 0;
            for (const mea of measures) {
                const freq = (dist: number[]) => dist.reduce((t, v) => t + v, 0);
                const dists: number[][] = groups.map((g) => g[mea]).sort((a, b) => freq(b) - freq(a));
                const noise = dists.slice(15).reduce((t, d) => t.map((v, b) => v + d[b]), new Array(8).fill(0));
                const conditional = [...dists.slice(0, 15), noise]
                    .filter((d) => freq(d) > 0)
                    .reduce((t, d) => t + (freq(d) / rows.length) * entropy(d), 0);
                expected += (entropy(total[mea]) - conditional) / Math.log2(Math.min(16, dists.length)) / measures.length;
            }
            expect(score).toBeCloseTo(expected, 10);
        }
    });

    test('is able to answer queries after import', async () => {
        const rows = createRows(300);
        const engine = createEngine(new RathEngine(), rows, ['city', 'price']);
        engine.buildGraph();
        engine.clusterFields();
        await engine.buildCube();
        engine.buildSubspaces();
        await engine.createInsightSpaces();
        const { storage, dataStorage } = JSON.parse(JSON.stringify(engine.serialize()));
        const imported = new RathEngine();
        imported.deSerialize(storage, dataStorage);
        const space = { dimensions: ['city'], measures: ['price'], significance: 1 };
        expect(await imported.specification(space)).toEqual(await engine.specification(space));
    });
});
