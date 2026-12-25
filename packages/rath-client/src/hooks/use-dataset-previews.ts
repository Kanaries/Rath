import { useEffect, useState } from 'react';
import { buildDatasetPreview, type IDatasetPreview } from '../utils/dataset-preview';
import { getDataStorageById, updateDataStoragePreview, type IDBMeta } from '../utils/storage';

const MAX_BACKFILLS = 12;
/** kb. Reading more than this only to draw a thumbnail would make the start page feel slow. */
const MAX_BACKFILL_SIZE = 20 * 1024;

/** Previews by dataset id. Datasets stored before previews existed get theirs here, one at a time. */
export function useDatasetPreviews(datasets: readonly IDBMeta[]): Record<string, IDatasetPreview | undefined> {
    const [backfilled, setBackfilled] = useState<Record<string, IDatasetPreview>>({});

    useEffect(() => {
        let active = true;
        const missing = datasets.filter((item) => !item.preview && item.size <= MAX_BACKFILL_SIZE).slice(0, MAX_BACKFILLS);
        void (async () => {
            for (const { id } of missing) {
                try {
                    const { fields, dataSource } = await getDataStorageById(id);
                    if (!active) return;
                    if (!dataSource) continue;
                    const preview = buildDatasetPreview(fields, dataSource);
                    setBackfilled((current) => ({ ...current, [id]: preview }));
                    await updateDataStoragePreview(id, preview);
                } catch {
                    // A dataset without a thumbnail is still listed and can still be opened.
                }
            }
        })();
        return () => {
            active = false;
        };
    }, [datasets]);

    return Object.fromEntries(datasets.map((item) => [item.id, item.preview ?? backfilled[item.id]]));
}
