import { useEffect } from 'react';
import { reaction } from 'mobx';
import { useGlobalStore } from '../store';
import { isResumablePage, writeLastSession } from '../utils/last-session';

/** Remembers the open dataset, page and Data Autopilot view while the user works. */
export function useLastSessionRecorder(): void {
    const { commonStore, dataSourceStore, ltsPipeLineStore, megaAutoStore } = useGlobalStore();
    useEffect(
        () =>
            reaction(
                () => ({
                    datasetId: dataSourceStore.datasetId,
                    page: commonStore.appKey,
                    computing: ltsPipeLineStore.computing,
                    viewIndex: megaAutoStore.pageIndex,
                    viewCount: megaAutoStore.insightSpaces.length,
                }),
                ({ datasetId, page, computing, viewIndex, viewCount }) => {
                    if (!datasetId || computing || !isResumablePage(page)) return;
                    writeLastSession({ datasetId, page, ...(viewCount > 0 ? { viewIndex, viewCount } : {}) });
                },
                { equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
            ),
        [commonStore, dataSourceStore, ltsPipeLineStore, megaAutoStore]
    );
}
