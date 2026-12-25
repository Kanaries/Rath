import { useCallback, useMemo } from 'react';
import { toJS, when } from 'mobx';
import { notify } from '../components/error';
import { PIVOT_KEYS } from '../constants';
import type { IMuteFieldBase, IRow } from '../interfaces';
import { useDemoDataOptions, type IDemoDataKey } from '../pages/dataSource/config';
import { useGlobalStore } from '../store';
import { RathDemoVirtualExt, requestDemoData } from '../utils/demo-data';
import type { ILastSession } from '../utils/last-session';
import { DataSourceTag, getDataStorageById, setDataStorage, type IDBMeta } from '../utils/storage';

const ANALYSIS_READY_TIMEOUT = 60_000;

/** Loads datasets into the workspace: imported ones, bundled samples and ones from history. */
export function useDatasetLoader() {
    const { dataSourceStore, commonStore, ltsPipeLineStore, megaAutoStore, semiAutoStore } = useGlobalStore();
    const demoOptions = useDemoDataOptions();

    const onLoadingFailed = useCallback(
        (err: unknown) => {
            dataSourceStore.setLoading(false);
            notify({ type: 'error', title: '[Data Loading Error]', content: `${err}` });
        },
        [dataSourceStore]
    );

    const loadDataset = useCallback(
        async (fields: IMuteFieldBase[], dataSource: IRow[], name?: string, tag?: DataSourceTag, withHistory?: IDBMeta) => {
            megaAutoStore.init();
            semiAutoStore.init();
            await dataSourceStore.loadDataWithInferMetas(dataSource, fields, tag);
            if (name && tag !== undefined) {
                // Loading resets the store, the dataset id included, so the id is only set afterwards.
                dataSourceStore.setDatasetId(name);
                await setDataStorage(name, fields, dataSource, tag, withHistory);
            }
        },
        [dataSourceStore, megaAutoStore, semiAutoStore]
    );

    const onDataLoaded = useCallback(
        (...args: Parameters<typeof loadDataset>) => {
            loadDataset(...args).catch(onLoadingFailed);
        },
        [loadDataset, onLoadingFailed]
    );

    /** Runs Data Autopilot on the dataset that was just loaded and opens one of its views. */
    const analyze = useCallback(
        async (viewIndex = 0) => {
            commonStore.setAppKey(PIVOT_KEYS.megaAuto);
            await when(() => dataSourceStore.satisfyAnalysisCondition && dataSourceStore.fieldMetas.length > 0, {
                timeout: ANALYSIS_READY_TIMEOUT,
            });
            await ltsPipeLineStore.startTask(commonStore.taskMode, toJS(megaAutoStore.visualConfig.viewSizeLimit));
            megaAutoStore.emitViewChangeTransaction(viewIndex < megaAutoStore.insightSpaces.length ? viewIndex : 0);
        },
        [commonStore, dataSourceStore, ltsPipeLineStore, megaAutoStore]
    );

    /** Loads a bundled sample. `page` is where to land; Data Autopilot starts by itself. */
    const openSample = useCallback(
        async (page?: string, key: IDemoDataKey = 'CARS') => {
            const demo = demoOptions.find((option) => option.key === key);
            if (!demo) return;
            dataSourceStore.setLoading(true);
            try {
                const { fields, dataSource } = await requestDemoData(key);
                await loadDataset(fields, dataSource, `${demo.text}.${RathDemoVirtualExt}`, DataSourceTag.DEMO);
                if (page === PIVOT_KEYS.megaAuto) await analyze();
                else if (page) commonStore.setAppKey(page);
            } catch (err) {
                onLoadingFailed(err);
            }
        },
        [analyze, commonStore, dataSourceStore, demoOptions, loadDataset, onLoadingFailed]
    );

    /** Reopens a dataset from history, on the page the user left when it is known. */
    const openHistory = useCallback(
        async (meta: IDBMeta, session?: Pick<ILastSession, 'page' | 'viewIndex' | 'viewCount'>) => {
            const page = session?.page ?? PIVOT_KEYS.dataSource;
            if (dataSourceStore.datasetId === meta.id && dataSourceStore.rawDataMetaInfo.length > 0) {
                commonStore.setAppKey(page);
                return;
            }
            dataSourceStore.setLoading(true);
            try {
                const { fields, dataSource } = await getDataStorageById(meta.id);
                if (!dataSource) throw new Error(`"${meta.name}" is no longer stored in this browser.`);
                await loadDataset(fields, dataSource, meta.name, meta.tag ?? DataSourceTag.FILE, meta);
                if (page === PIVOT_KEYS.megaAuto && session?.viewCount) await analyze(session.viewIndex);
                else commonStore.setAppKey(page);
            } catch (err) {
                onLoadingFailed(err);
            }
        },
        [analyze, commonStore, dataSourceStore, loadDataset, onLoadingFailed]
    );

    return useMemo(() => ({ onDataLoaded, onLoadingFailed, openSample, openHistory }), [onDataLoaded, onLoadingFailed, openSample, openHistory]);
}
