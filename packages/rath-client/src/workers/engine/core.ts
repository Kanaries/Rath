
import { getCombination } from '@kanaries/loa';
import { Cube, ICubeStorageManageMode, IDataStorage, IFieldSummary, IInsightSpace, IMutField, InsightFlow, IStorage, ViewSpace } from 'visual-insights'
import { IRow, PreferencePanelConfig } from '../../interfaces';
import { IVizSpace } from '../../store/megaAutomation';
import { isSetEqual } from '../../utils';
import { ColumnTable, DIST_BIN_NUM } from './columnar/columnTable';
import { cramersVMatrix, pearsonMatrix } from './columnar/correlation';
import { ColumnarCube, ColumnarCuboid } from './columnar/cube';
import { summarizeField } from './columnar/fieldSummary';
// import { setStateInStorage } from '../../utils/storage';
import { intersect, setStateInStorage } from './utils';

const { VIEngine, DataGraph } = InsightFlow

/** Members of the most frequent groups are evaluated one by one, the rest are merged as noise. */
const DEFAULT_BIN_NUM = 16;
/** Minimal interval between two reports of progress (ms). */
const PROGRESS_INTERVAL = 200;

/** Entropy of the distribution stored in fl[start, end), empty bins are ignored. */
function entropyOfSlice(fl: ArrayLike<number>, start: number, end: number): number {
    let total = 0;
    for (let i = start; i < end; i++) total += fl[i];
    const tLog = Math.log2(total);
    let ent = 0;
    for (let i = start; i < end; i++) {
        if (fl[i] > 0) ent = ent + fl[i] * (Math.log2(fl[i]) - tLog) / total;
    }
    return -ent;
}

/**
 * Entropy of a measure under the condition of the view.
 * @param dist distributions of all the groups, see ColumnarCuboid.getDist
 */
function conditionalEntropy(dist: Uint32Array, groupCount: number, totalCount: number): number {
    // the most frequent groups in descending order, former group first when there is a tie.
    const topGroups: number[] = [];
    const topFreqs: number[] = [];
    const topSize = DEFAULT_BIN_NUM - 1;
    const noise = new Array<number>(DIST_BIN_NUM).fill(0);
    let noiseFreq = 0;
    const addNoise = (group: number, freq: number) => {
        for (let b = 0; b < DIST_BIN_NUM; b++) noise[b] += dist[group * DIST_BIN_NUM + b];
        noiseFreq += freq;
    };
    for (let group = 0; group < groupCount; group++) {
        // TODO: [discuss] 讨论是否应当直接使用count
        // Hao Chen, 9 months ago   (March 14th, 2022 7:03 PM) 
        // props: 节省计算量
        // cons: 强依赖于cube必须去计算count
        let freq = 0;
        for (let b = 0; b < DIST_BIN_NUM; b++) freq += dist[group * DIST_BIN_NUM + b];
        if (topGroups.length === topSize) {
            if (freq <= topFreqs[topSize - 1]) {
                addNoise(group, freq);
                continue;
            }
            addNoise(topGroups.pop()!, topFreqs.pop()!);
        }
        let pos = topGroups.length;
        while (pos > 0 && topFreqs[pos - 1] < freq) pos--;
        topGroups.splice(pos, 0, group);
        topFreqs.splice(pos, 0, freq);
    }
    // An option which has been tried and turned off (useNestInfluence): if the frequency of a group, or of the noise
    // group, is less than DEFAULT_BIN_NUM, use the entropy without condition instead of the entropy of the group:
    //     conEnt += (freq / totalCount) * ent
    let conEnt = 0;
    for (let i = 0; i < topGroups.length; i++) {
        const start = topGroups[i] * DIST_BIN_NUM;
        conEnt += (topFreqs[i] / totalCount) * entropyOfSlice(dist, start, start + DIST_BIN_NUM);
    }
    if (noiseFreq > 0) {
        conEnt += (noiseFreq / totalCount) * entropyOfSlice(noise, 0, DIST_BIN_NUM);
    }
    return conEnt;
}

class CustomDataGraph extends DataGraph {
    private readonly table: ColumnTable;
    public constructor(dimensions: string[], measures: string[], table: ColumnTable) {
        super(dimensions, measures);
        this.table = table;
    }
    public computeDGraph(): number[][] {
        this.DG = cramersVMatrix(this.table, this.dimensions);
        return this.DG;
    }
    public computeMGraph(): number[][] {
        this.MG = pearsonMatrix(this.table, this.measures);
        return this.MG;
    }

    // public clusterDGraph(dataSource: IRow[], CORRELATION_THRESHOLD?: number) {
    //     const { dimensions, DIMENSION_CORRELATION_THRESHOLD } = this;
    //     // console.log(JSON.stringify(this.DG))
    //     // this.DClusters = getDimClusterGroups(
    //     //     this.DG,
    //     //     dimensions,
    //     //     CORRELATION_THRESHOLD || DIMENSION_CORRELATION_THRESHOLD
    //     // );
    //     const threshold = CORRELATION_THRESHOLD || DIMENSION_CORRELATION_THRESHOLD;
    //     const DG = this.DG;
    //     const clusters: string[][] = [];
    //     for (let i = 0; i < dimensions.length; i++) {
    //         const groups: string[] = []
    //         for (let j = 0; j < dimensions.length; j++) {
    //             if (DG[i][j] >= threshold) {
    //                 groups.push(dimensions[j]);
    //             }
    //         }
    //         clusters.push(groups)
    //     }
    //     let uniqueClusters: string[][] = [];
    //     for (let i = 0; i < clusters.length; i++) {
    //         let unique = true
    //         for (let j = i + 1; j < clusters.length; j++) {
    //             if (isSetEqual(clusters[i], clusters[j])) {
    //                 unique = false;
    //                 break;
    //             }
    //         }
    //         if (unique) {
    //             uniqueClusters.push(clusters[i])
    //         }
    //     }
    //     this.DClusters = uniqueClusters
    //     return uniqueClusters//this.DClusters;
    // }
    public clusterMGraph(dataSource: IRow[], CORRELATION_THRESHOLD?: number) {
        const { measures, MEASURE_CORRELATION_THRESHOLD } = this;
        // console.log(JSON.stringify(this.MG))
        // this.DClusters = getDimClusterGroups(
        //     this.MG,
        //     measures,
        //     CORRELATION_THRESHOLD || MEASURE_CORRELATION_THRESHOLD
        // );
        const threshold = CORRELATION_THRESHOLD || MEASURE_CORRELATION_THRESHOLD;
        const MG = this.MG;
        const clusters: string[][] = [];
        for (let i = 0; i < measures.length; i++) {
            const groups: string[] = []
            for (let j = 0; j < measures.length; j++) {
                if (MG[i][j] >= threshold) {
                    groups.push(measures[j]);
                }
            }
            clusters.push(groups)
        }
        let uniqueClusters: string[][] = [];
        for (let i = 0; i < clusters.length; i++) {
            let unique = true
            for (let j = i + 1; j < clusters.length; j++) {
                if (isSetEqual(clusters[i], clusters[j])) {
                    unique = false;
                    break;
                }
            }
            if (unique) {
                uniqueClusters.push(clusters[i])
            }
        }
        this.MClusters = uniqueClusters
        return uniqueClusters
    }
    // computeDGraph(dataSource: IRow[], cc?: CorrelationCoefficient): number[][] {
    //     super.computeDGraph(dataSource, cc);
    //     for (let i = 0; i < this.DG.length; i++) {
    //         let maxIndex = 0;
    //         let maxVal = 0;
    //         for (let j = 0; j < this.DG.length; j++) {
    //             if (i === j) continue;
    //             if (this.DG[i][j] > maxVal) {
    //                 maxVal = Math.abs(this.DG[i][j]);
    //                 maxIndex = j;
    //             }
    //         }
    //         for (let j = 0; j < this.DG.length; j++) {
    //             this.DG[i][j] = 0;
    //         }
    //         if (maxVal > this.DIMENSION_CORRELATION_THRESHOLD) {
    //             this.DG[i][maxIndex] = 1;
    //         }
    //     }
    //     // console.log(JSON.stringify(this.DG))
    //     return this.DG;
    // }
}
/** Same as DOMMAIN_SIZE_THRESHOLD_MAYBE_DROP in visual-insights. */
const DOMAIN_SIZE_THRESHOLD_MAYBE_DROP = 20;

/** Same as autoFieldSelect in visual-insights: fields with less entropy first, keep parts of them if there are too many. */
function autoFieldSelect(fields: IFieldSummary[]): IFieldSummary[] {
    const FULL_FIELD_USE_THRESHOLD = 25;
    const PARTS_FIELD_THRESHOLD = 500;
    const sorted = [...fields].sort((a, b) => a.features.entropy - b.features.entropy);
    if (fields.length < FULL_FIELD_USE_THRESHOLD) return sorted;
    if (fields.length >= PARTS_FIELD_THRESHOLD) return sorted.slice(0, 100);
    const omiga = Math.round(Math.pow(100 - FULL_FIELD_USE_THRESHOLD, 2) / PARTS_FIELD_THRESHOLD);
    return sorted.slice(0, Math.round(Math.sqrt(omiga * (fields.length - FULL_FIELD_USE_THRESHOLD)) + FULL_FIELD_USE_THRESHOLD));
}

export class RathEngine extends VIEngine {
    public cubeStorageManageMode: ICubeStorageManageMode = ICubeStorageManageMode.LocalCache;
    private columnTable: ColumnTable | null = null;
    private columnarCube: ColumnarCube | null = null;
    public params: {
        limit: PreferencePanelConfig['viewSizeLimit']
    } = {
        limit: {
            dimension: 2,
            measure: 3
        }
    }
    public constructor() {
        super();
        // this.workerCollection.register('clusters', KNNClusterWorker);
        // this.workerCollection.enable('clusters', true);
        // this.DIMENSION_NUM_IN_VIEW = {
        //     MIN: 0,
        //     MAX: 3
        // }
        // vie.workerCollection.register('identity', identityWorker);
        // vie.workerCollection.enable(DefaultIWorker.outlier, false);
        // vie.workerCollection.enable(DefaultIWorker.trend, false);
    }
    /** Columns are extracted lazily and shared by all the steps, as long as the data is not changed. */
    private getColumnTable(): ColumnTable {
        if (this.columnTable === null || this.columnTable.rows !== this.dataSource) {
            this.columnTable = new ColumnTable(this.dataSource);
        }
        return this.columnTable;
    }
    private useColumnarCube(): ColumnarCube {
        const cube = new ColumnarCube({
            dimensions: this.dimensions,
            measures: this.measures,
            table: this.getColumnTable(),
            cubeStorageManageMode: this.cubeStorageManageMode,
        });
        this.columnarCube = cube;
        // VIEngine only depends on getCuboid, getAggregatedRows and exportCuboids, which ColumnarCube provides.
        this.cube = cube as unknown as Cube;
        return cube;
    }
    public setData(dataSource: IRow[]): this {
        // rows are never mutated by the engine, there is no need to copy them.
        this.rawDataSource = dataSource;
        this.dataSource = dataSource;
        return this;
    }
    public setFields(mutFields: IMutField[]) {
        const table = this.getColumnTable();
        this.rawFields = mutFields.map(({ key, dataType, semanticType, analyticType }) => {
            const summary = summarizeField(table, key);
            const field: IFieldSummary = {
                ...summary,
                // types given by users come first
                dataType: dataType === '?' ? summary.dataType : dataType,
                semanticType: semanticType === '?' ? summary.semanticType : semanticType,
                analyticType: analyticType === '?' ? summary.analyticType : analyticType,
            };
            if (field.analyticType === 'measure') table.releaseEncoded([key]);
            return field;
        });
    }
    /** Same as the default (auto) mode of VIEngine, but reuses the summary made in setFields. */
    public univarSelection() {
        const { rawFields, rawDataSource, minDistEvalSampleSize } = this;
        const cookedFields = rawFields
            .filter(({ analyticType, semanticType, features }) => {
                if (analyticType !== 'dimension') return true;
                if (semanticType !== 'nominal' && semanticType !== 'ordinal') return true;
                return (
                    features.unique <= DOMAIN_SIZE_THRESHOLD_MAYBE_DROP || rawDataSource.length / features.unique >= minDistEvalSampleSize
                );
            })
            .map((field) => ({ ...field, features: { ...field.features } }));
        this.fields = autoFieldSelect(cookedFields);
        if (this.fields.every((f) => f.analyticType !== 'dimension')) {
            const dims = cookedFields.filter((f) => f.analyticType === 'dimension').sort((a, b) => a.features.entropy - b.features.entropy);
            if (dims.length > 0) this.fields.push(dims[0]);
        }
        this.fieldDictonary = new Map(cookedFields.map((f) => [f.key, f]));
    }
    public deSerialize(storage: IStorage, dataStorage?: IDataStorage) {
        super.deSerialize(storage, dataStorage);
        if (dataStorage) this.useColumnarCube();
    }
    public async buildCube() {
        const cube = this.useColumnarCube();
        for (const group of this.dataGraph.DClusters) {
            await cube.buildCuboidOnCluster(group);
        }
        return this;
    }
    public async createInsightSpaces(viewSpaces: ViewSpace[] = this.subSpaces): Promise<IInsightSpace[]> {
        const uniqueSet: Set<string> = new Set()
        let uniqueViews = viewSpaces.filter(s => {
            const k = s.dimensions.join('-') + '||' + s.measures.join('-');
            if (uniqueSet.has(k)) return false;
            uniqueSet.add(k)
            return true
        })
        const ansSpaces = await this.exploreViews(uniqueViews);
        this.insightSpaces = ansSpaces;
        return ansSpaces
    }
    public buildGraph(): this {
        this.dataGraph = new CustomDataGraph(this.dimensions, this.measures, this.getColumnTable());
        this.dataGraph.computeDGraph(this.dataSource);
        this.dataGraph.computeMGraph(this.dataSource);
        if (this.dimensions.length < 5) {
            this.dataGraph.DIMENSION_CORRELATION_THRESHOLD = -100
        }
        return this;
    }
    public async searchPointInterests(viewSpace: ViewSpace) {
        // const globalMeasures = this.measures;
        let ansSet: any[] = []
        if (viewSpace.dimensions.length > 0 && this.cube !== null) {
            const viewCuboid = await this.cube.getCuboid(viewSpace.dimensions);
            const globalCuboid = await this.cube.getCuboid([]);
            const globalDist = await globalCuboid.getAggregatedRows(viewSpace.measures, viewSpace.measures.map(() => 'dist'));
            const localDist = await viewCuboid.getAggregatedRows(viewSpace.measures, viewSpace.measures.map(() => 'dist'))
            if (globalDist.length === 0) return ansSet;
            const globalDistMapByMeasure: Map<string, number[]> = new Map();
            for (let mea of viewSpace.measures) {
                const _sum: number = globalDist[0][mea].reduce((total: number, value: number) => total + value, 0)
                const pbDist: number[] = globalDist[0][mea].map((v: number) => v / _sum)
                globalDistMapByMeasure.set(mea, pbDist);
            }
            for (let ld of localDist) {
                let EKL = 0;
                for (let mea of viewSpace.measures) {
                    let kl = 0;
                    const globalPbDist: number[] = globalDistMapByMeasure.get(mea)!;
                    const localDist: number[] = ld[mea];
                    const localSum: number = localDist.reduce((total, value) => total + value, 0);
                    for (let b = 0; b < globalPbDist.length; b++) {
                        const px = localDist[b] / localSum;
                        const py = globalPbDist[b]
                        if (px > 0 && py > 0) {
                            kl += px * Math.log2(px / py)
                        }
                    }
                    EKL += kl;
                }
                EKL /= viewSpace.measures.length
                ansSet.push({
                    ...ld,
                    kl: EKL
                })
            }
        } else {
            // todo
        }
        ansSet.sort((a, b) => b.kl - a.kl)
        return ansSet
    }
    public async associate(space: { dimensions: string[]; measures: string[] }) {
        const { insightSpaces } = this;
        const { dimensions, measures, dataGraph } = this;
        // type1: meas cor assSpacesT1
        // type2: dims cor assSpacesT2
        // this.vie.dataGraph.DG
        const dimIndices = space.dimensions.map(f => dimensions.findIndex(d => f === d));
        const meaIndices = space.measures.map(f => measures.findIndex(m => f === m));
        const assSpacesT1: IVizSpace[] = [];
        const assSpacesT2: IVizSpace[] = [];
        for (let i = 0; i < insightSpaces.length; i++) {
            // if (i === spaceIndex) continue;
            if (space.dimensions.length > 0 && !intersect(insightSpaces[i].dimensions, space.dimensions)) continue;
            if (isSetEqual(insightSpaces[i].measures, space.measures)) continue;
            if (space.dimensions.length > 0 && !isSetEqual(insightSpaces[i].dimensions, space.dimensions)) continue;
            if (space.dimensions.length === 0 && !intersect(insightSpaces[i].measures, space.measures)) continue;
            if (space.dimensions.length === 0 && insightSpaces[i].dimensions.length !== 0) continue;
            let t1_score = 0;
            const iteMeaIndices = insightSpaces[i].measures.map(f => measures.findIndex(m => f === m));
            if (dataGraph !== null) {
                for (let j = 0; j < meaIndices.length; j++) {
                    for (let k = 0; k < iteMeaIndices.length; k++) {
                        t1_score += dataGraph.MG[meaIndices[j]][iteMeaIndices[k]]
                    }
                }
            }
            t1_score /= (meaIndices.length * iteMeaIndices.length)
            if (t1_score > 0.7) {
                const card = insightSpaces[i].dimensions.map(d => this.fields.find(f => f.key === d))
                .filter(f => f !== undefined)
                .map(f => Number(f?.features.unique))
                .reduce((t, v) => t * v, 1)
                const spec = await this.specification(insightSpaces[i])
                if (spec) {
                    // assSpacesT1.push({
                    //     schema: spec.schema,

                    // })
                    assSpacesT1.push({
                        ...insightSpaces[i],
                        score: t1_score / card / iteMeaIndices.length,
                        card,
                        // ...spec,
                        schema: spec.schema,
                        dataView: spec.dataView
                    })
                }
            }
        }
        for (let i = 0; i < insightSpaces.length; i++) {
            // if (i === spaceIndex) continue;
            if (!intersect(insightSpaces[i].measures, space.measures) && !intersect(insightSpaces[i].dimensions, space.dimensions)) continue;
            if (isSetEqual(insightSpaces[i].dimensions, space.dimensions)) continue;
            // if (!isSetEqual(insightSpaces[i].measures, space.measures)) continue;
            let t1_score = 0;
            const iteDimIndices = insightSpaces[i].dimensions.map(f => dimensions.findIndex(m => f === m));
            if (dataGraph !== null) {
                for (let j = 0; j < dimIndices.length; j++) {
                    for (let k = 0; k < iteDimIndices.length; k++) {
                        t1_score += dataGraph.DG[dimIndices[j]][iteDimIndices[k]]
                    }
                }
            }
            t1_score /= (dimIndices.length * iteDimIndices.length)
            if (t1_score > 0.15) { // (1 + 0.3) / 2
                const card = insightSpaces[i].dimensions.map(d => this.fields.find(f => f.key === d))
                .filter(f => f !== undefined)
                .map(f => Number(f?.features.unique))
                // .reduce((t, v) => t * v, 1)
                .reduce((t, v) => t + v, 0)
                const spec = await this.specification(insightSpaces[i])
                if (spec) {
                    assSpacesT2.push({
                        ...insightSpaces[i],
                        score: t1_score / card,
                        card,
                        ...spec
                    })
                }
            } else if (space.dimensions.length === 0) {
                // if (isSetEqual(insightSpaces[i].measures, space.measures)) {
                    const spec = await this.specification(insightSpaces[i])
                    const card = insightSpaces[i].dimensions.map(d => this.fields.find(f => f.key === d))
                        .filter(f => f !== undefined)
                        .map(f => Number(f?.features.unique))
                        .reduce((t, v) => t + v, 0);
                        if (spec) {
                            assSpacesT2.push({
                                ...insightSpaces[i],
                                score: t1_score / card,
                                card,
                                ...spec
                            })
                        }
                // }
            }
        }
        // assSpacesT1.sort((a, b) => (b.score || 0) / (b.impurity || 0) - (a.score || 0) / (a.impurity || 0))
        // assSpacesT2.sort((a, b) => (b.score || 0) / (b.impurity || 0) - (a.score || 0) / (a.impurity || 0))
        assSpacesT1.sort((a, b) => (b.score || 0) - (a.score || 0))
        assSpacesT2.sort((a, b) => (b.score || 0) - (a.score || 0))
        return {
            assSpacesT1,
            assSpacesT2
        }
    }
    public async exploreViews(viewSpaces: ViewSpace[] = this.subSpaces): Promise<IInsightSpace[]> {
        // console.log(JSON.stringify(this.dimensions), JSON.stringify(this.dataGraph.DG), JSON.stringify(this.dataGraph.DClusters), JSON.stringify(this.dataGraph.dimensions))
        // console.log(this.dataGraph.dimensions.map(d => this.fields.find(f => f.key === d)!.name))
        const context = this;
        const { columnarCube: cube, measures: globalMeasures, fieldDictonary, params } = context
        let ansSpace: IInsightSpace[] = [];
        if (cube === null) return ansSpace;
        const globalCuboid = await cube.getCuboid([]);
        /** entropy of measures without any condition */
        const globalEntropy: Map<string, number> = new Map(
            globalMeasures.map((mea) => [mea, globalCuboid.size > 0 ? entropyOfSlice(globalCuboid.getDist(mea), 0, DIST_BIN_NUM) : 0])
        );
        globalCuboid.releaseSource();
        const pureMeasureViewMeasures: string[][] = [];
        for (let measures of context.dataGraph.MClusters) {
            if (measures.length > params.limit.measure) {
                pureMeasureViewMeasures.push(...getCombination(measures, params.limit.measure, params.limit.measure))
            } else {
                pureMeasureViewMeasures.push(measures)
            }
        }
        const meaUniqSet: Set<string> = new Set();
        const tmpAnsSpace: IInsightSpace[] = []
        for (let measures of pureMeasureViewMeasures) {
            // const ent = 
            let totalEntLoss = 0;
            for (let mea of measures) {
                const ent = globalEntropy.get(mea)!;
                totalEntLoss += (Math.log2(DEFAULT_BIN_NUM) - ent) / Math.log2(DEFAULT_BIN_NUM)
            }
            totalEntLoss /= measures.length;
            
            tmpAnsSpace.push({
                dimensions: [],
                measures: measures,
                significance: 1,
                score: totalEntLoss,
                impurity: totalEntLoss
            })
        }
        tmpAnsSpace.sort((a, b) => Number(b.score) - Number(a.score));
        for (let space of tmpAnsSpace) {
            if (space.measures.every(m => meaUniqSet.has(m))) {
                continue;
            }
            for (let mea of space.measures) {
                meaUniqSet.add(mea);
            }
            ansSpace.push(space);
            if (meaUniqSet.size === context.measures.length) break;
        }
        /**
         * Entropy loss only depends on the dimensions and a single measure, while a measure appears in lots of
         * measure sets. `drop` means the dimensions tell almost nothing about the measure.
         */
        const lossOfCuboid: WeakMap<ColumnarCuboid, Map<string, { value: number; drop: boolean }>> = new WeakMap();
        const getEntropyLoss = (cuboid: ColumnarCuboid, mea: string) => {
            let losses = lossOfCuboid.get(cuboid);
            if (losses === undefined) {
                losses = new Map();
                lossOfCuboid.set(cuboid, losses);
            }
            let loss = losses.get(mea);
            if (loss === undefined) {
                const ent = globalEntropy.get(mea)!;
                const totalCount = fieldDictonary.get(mea)!.features.size;
                const gain = ent - conditionalEntropy(cuboid.getDist(mea), cuboid.size, totalCount);
                loss = {
                    value: gain / Math.log2(Math.min(DEFAULT_BIN_NUM, cuboid.size)),
                    // alternatives of value:
                    // gain / Math.log2(DEFAULT_BIN_NUM)
                    // gain / Math.min(DEFAULT_BIN_NUM, cuboid.size)
                    drop: gain / ent < 0.005
                };
                losses.set(mea, loss);
            }
            return loss;
        }
        let lastReport = performance.now();
        let lastCuboid: ColumnarCuboid | null = null;
        for (let ii = 0; ii < viewSpaces.length; ii++) {
            if (performance.now() - lastReport > PROGRESS_INTERVAL) {
                // progress is nice to have, it should never break the analysis.
                await setStateInStorage('explore_progress', ii / viewSpaces.length).catch(() => undefined);
                lastReport = performance.now();
            }
            const { dimensions, measures } = viewSpaces[ii];
            if (dimensions.length > params.limit.dimension || measures.length > params.limit.measure) {
                continue;
            }
            let dropSpace = false;
            const localCuboid = await cube.getCuboid(dimensions);
            if (lastCuboid !== localCuboid) {
                lastCuboid?.releaseSource();
                lastCuboid = localCuboid;
            }
            let totalEntLoss = 0;
            for (let mea of measures) {
                if (!fieldDictonary.has(mea)) {
                    continue;
                }
                const loss = getEntropyLoss(localCuboid, mea);
                totalEntLoss += loss.value;
                if (loss.drop) {
                    dropSpace = true;
                    break;
                }
            }
            totalEntLoss /= measures.length;
            if (dropSpace) continue;
            ansSpace.push({
                dimensions,
                measures,
                significance: 1,
                score: totalEntLoss,
                impurity: totalEntLoss
            })
        }
        lastCuboid?.releaseSource();
        ansSpace.sort((a, b) => Number(b.score) - Number(a.score));
        return ansSpace;
    }
}