import { ICubeStorageManageMode, StatFuncName } from 'visual-insights';
import type { IRow } from '../../../interfaces';
import { ColumnTable, DIST_BIN_NUM } from './columnTable';
import { CodeColumn, groupByCodes, Grouping } from './grouping';

const MB = 1024 * 1024;

/**
 * How much memory cuboids are allowed to retain. Evicted cuboids are computed again on demand, which is
 * cheaper than a round trip to the disk.
 */
const MEMORY_BUDGET: { [mode in ICubeStorageManageMode]: number } = {
    [ICubeStorageManageMode.LocalCache]: Infinity,
    [ICubeStorageManageMode.LocalMix]: 256 * MB,
    [ICubeStorageManageMode.LocalDisk]: 32 * MB,
};

/** Merging a group costs as much as reading several rows, since there is a whole distribution to merge. */
const GROUP_MERGE_COST = 4;

type ScalarStat = 'sum' | 'min' | 'max';

const SCALAR_INIT: { [stat in ScalarStat]: number } = { sum: 0, min: Infinity, max: -Infinity };

function reduceScalar(stat: ScalarStat, values: Float64Array, groupOf: Uint32Array, size: number): Float64Array {
    const ans = new Float64Array(size).fill(SCALAR_INIT[stat]);
    if (stat === 'sum') {
        for (let i = 0; i < values.length; i++) ans[groupOf[i]] += values[i];
    } else if (stat === 'min') {
        for (let i = 0; i < values.length; i++) if (values[i] < ans[groupOf[i]]) ans[groupOf[i]] = values[i];
    } else {
        for (let i = 0; i < values.length; i++) if (values[i] > ans[groupOf[i]]) ans[groupOf[i]] = values[i];
    }
    return ans;
}

/** Aggregation is done from either the raw table (null) or a finer cuboid. */
type CuboidSource = ColumnarCuboid | null;

export class ColumnarCuboid {
    public readonly dimensions: readonly string[];
    /** number of groups */
    public readonly size: number;
    /** group -> number of rows */
    public readonly counts: Uint32Array;
    private readonly table: ColumnTable;
    private readonly resolveSource: (dimensions: readonly string[]) => CuboidSource;
    /** dimension -> group -> member code */
    private readonly codes: Map<string, Uint32Array> = new Map();
    private readonly dists: Map<string, Uint32Array> = new Map();
    private readonly scalars: Map<string, Float64Array> = new Map();
    /** The way from source to this cuboid. It is as long as the source, so it is not kept after use. */
    private link: { source: CuboidSource; groupOf: Uint32Array } | null = null;

    public constructor(
        table: ColumnTable,
        dimensions: readonly string[],
        resolveSource: (dimensions: readonly string[]) => CuboidSource
    ) {
        this.table = table;
        this.dimensions = dimensions;
        this.resolveSource = resolveSource;
        const { source, grouping } = this.connect();
        const { groupOf, firstRow, size } = grouping;
        this.size = size;
        this.counts = new Uint32Array(size);
        if (source === null) {
            for (let i = 0; i < groupOf.length; i++) this.counts[groupOf[i]]++;
        } else {
            for (let i = 0; i < groupOf.length; i++) this.counts[groupOf[i]] += source.counts[i];
        }
        for (const dim of dimensions) {
            const sourceCodes = source === null ? table.dimension(dim).codes : source.codes.get(dim)!;
            this.codes.set(
                dim,
                firstRow.map((row) => sourceCodes[row])
            );
        }
    }

    /**
     * Groups are always in order of first appearance in the table no matter which source is used,
     * so it is safe to switch to another source for statistics computed later.
     */
    private connect(): { source: CuboidSource; grouping: Grouping } {
        const { table, dimensions } = this;
        const source = this.resolveSource(dimensions);
        const columns: CodeColumn[] = dimensions.map((dim) => {
            const { codes, members } = table.dimension(dim);
            return { codes: source === null ? codes : source.codes.get(dim)!, cardinality: members.length };
        });
        const grouping = groupByCodes(columns, source === null ? table.size : source.size);
        this.link = { source, groupOf: grouping.groupOf };
        return { source, grouping };
    }

    private getLink() {
        if (this.link === null) this.connect();
        return this.link!;
    }

    /** Forget the mapping from source. Statistics which are already computed are kept. */
    public releaseSource() {
        this.link = null;
    }

    /** Estimated retained memory if all the measures are visited. */
    public estimateBytes(measureCount: number): number {
        return this.size * (4 * (1 + this.dimensions.length) + measureCount * (4 * DIST_BIN_NUM + 8));
    }

    /** Distributions of a measure, bin b of group g is at g * DIST_BIN_NUM + b. */
    public getDist(measure: string): Uint32Array {
        let dist = this.dists.get(measure);
        if (dist === undefined) {
            const { source, groupOf } = this.getLink();
            dist = new Uint32Array(this.size * DIST_BIN_NUM);
            if (source === null) {
                const bins = this.table.bins(measure);
                for (let i = 0; i < bins.length; i++) {
                    if (bins[i] < DIST_BIN_NUM) dist[groupOf[i] * DIST_BIN_NUM + bins[i]]++;
                }
            } else {
                const sourceDist = source.getDist(measure);
                for (let i = 0; i < groupOf.length; i++) {
                    const from = i * DIST_BIN_NUM;
                    const to = groupOf[i] * DIST_BIN_NUM;
                    for (let b = 0; b < DIST_BIN_NUM; b++) dist[to + b] += sourceDist[from + b];
                }
            }
            this.dists.set(measure, dist);
        }
        return dist;
    }

    private getScalar(measure: string, stat: ScalarStat): Float64Array {
        const key = `${stat}:${measure}`;
        let scalar = this.scalars.get(key);
        if (scalar === undefined) {
            const { source, groupOf } = this.getLink();
            const values = source === null ? this.table.numbers(measure) : source.getScalar(measure, stat);
            scalar = reduceScalar(stat, values, groupOf, this.size);
            this.scalars.set(key, scalar);
        }
        return scalar;
    }

    private getReader(measure: string, op: StatFuncName): (group: number) => number | number[] | undefined {
        switch (op) {
            case 'count':
                return (group) => this.counts[group];
            case 'mean': {
                const sums = this.getScalar(measure, 'sum');
                return (group) => sums[group] / this.counts[group];
            }
            case 'sum':
            case 'min':
            case 'max': {
                const scalar = this.getScalar(measure, op);
                return (group) => scalar[group];
            }
            case 'dist': {
                const dist = this.getDist(measure);
                return (group) => Array.from(dist.subarray(group * DIST_BIN_NUM, (group + 1) * DIST_BIN_NUM));
            }
            default:
                return () => undefined;
        }
    }

    public async getAggregatedRows(measures: string[], ops: StatFuncName[]): Promise<IRow[]> {
        const { dimensions, size, table } = this;
        const dims = dimensions.map((fid) => ({ fid, codes: this.codes.get(fid)!, members: table.dimension(fid).members }));
        const meas = measures.map((fid, i) => ({ fid, read: this.getReader(fid, ops[i]) }));
        this.releaseSource();
        const rows: IRow[] = new Array(size);
        for (let group = 0; group < size; group++) {
            const row: IRow = {};
            for (const { fid, codes, members } of dims) row[fid] = members[codes[group]];
            for (const { fid, read } of meas) row[fid] = read(group);
            rows[group] = row;
        }
        return rows;
    }
}

interface ColumnarCubeProps {
    dimensions: string[];
    measures: string[];
    table: ColumnTable;
    cubeStorageManageMode?: ICubeStorageManageMode;
    /** in bytes, it is decided by cubeStorageManageMode by default. */
    memoryBudget?: number;
}

/**
 * In-memory cube on typed arrays. It answers the same queries as `Cube` in visual-insights, while
 *  - rows are grouped by integer codes instead of joined strings.
 *  - a cuboid is aggregated from the cheapest source (raw table or any finer cuboid), so there is no need
 *    to materialize all the ancestors of a cuboid.
 *  - statistics are computed when they are visited for the first time.
 */
export class ColumnarCube {
    public readonly dimensions: string[];
    public readonly measures: string[];
    private readonly table: ColumnTable;
    private readonly dimOrder: Map<string, number>;
    private readonly memoryBudget: number;
    private usedMemory: number = 0;
    /** In order of last visit. */
    private readonly cuboids: Map<string, ColumnarCuboid> = new Map();

    public constructor(props: ColumnarCubeProps) {
        const { dimensions, measures, table, cubeStorageManageMode = ICubeStorageManageMode.LocalCache } = props;
        this.dimensions = dimensions;
        this.measures = measures;
        this.table = table;
        this.dimOrder = new Map(dimensions.map((dim, i) => [dim, i]));
        this.memoryBudget = props.memoryBudget ?? MEMORY_BUDGET[cubeStorageManageMode];
    }

    public get cuboidSize(): number {
        return this.cuboids.size;
    }

    private keyOf(dimensions: readonly string[]): string {
        return JSON.stringify(dimensions.map((dim) => this.dimOrder.get(dim) ?? dim).sort());
    }

    private findSource = (dimensions: readonly string[]): CuboidSource => {
        let source: CuboidSource = null;
        let cost = this.table.size;
        this.cuboids.forEach((cuboid) => {
            if (cuboid.dimensions.length <= dimensions.length || cuboid.size * GROUP_MERGE_COST >= cost) return;
            if (dimensions.every((dim) => cuboid.dimensions.includes(dim))) {
                source = cuboid;
                cost = cuboid.size * GROUP_MERGE_COST;
            }
        });
        return source;
    };

    private store(key: string, cuboid: ColumnarCuboid) {
        this.cuboids.set(key, cuboid);
        this.usedMemory += cuboid.estimateBytes(this.measures.length);
        if (this.usedMemory <= this.memoryBudget) return;
        for (const [oldKey, old] of Array.from(this.cuboids)) {
            if (this.usedMemory <= this.memoryBudget || oldKey === key) break;
            this.cuboids.delete(oldKey);
            this.usedMemory -= old.estimateBytes(this.measures.length);
        }
    }

    public async getCuboid(dimensions: readonly string[]): Promise<ColumnarCuboid> {
        const key = this.keyOf(dimensions);
        let cuboid = this.cuboids.get(key);
        if (cuboid === undefined) {
            cuboid = new ColumnarCuboid(this.table, dimensions, this.findSource);
            this.store(key, cuboid);
        } else {
            this.cuboids.delete(key);
            this.cuboids.set(key, cuboid);
        }
        return cuboid;
    }

    /** Prepare a cuboid which is able to be the source of all the views inside of a cluster. */
    public async buildCuboidOnCluster(dimensions: readonly string[]): Promise<void> {
        const cuboid = new ColumnarCuboid(this.table, dimensions, this.findSource);
        // Otherwise the raw table is always a better source.
        if (cuboid.size * GROUP_MERGE_COST < this.table.size) this.store(this.keyOf(dimensions), cuboid);
    }

    /** Cuboids are cheap to rebuild, so they are never a part of the exported file. */
    public exportCuboids(): { [key: string]: never[] } {
        return {};
    }
}
