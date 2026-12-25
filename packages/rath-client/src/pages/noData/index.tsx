import type { FC } from 'react';
import intl from 'react-intl-universal';
import { observer } from 'mobx-react-lite';
import { FileUp } from 'lucide-react';
import { PageBody, PageHeader } from '../../components/page-header';
import { Button } from '../../components/ui/button';
import { Spinner } from '../../components/ui/spinner';
import { PIVOT_KEYS } from '../../constants';
import { useDatasetLoader } from '../../hooks/use-dataset-loader';
import { useGlobalStore } from '../../store';
import SampleExplorer from '../home/sample-explorer';
import SampleRelations from '../home/sample-relations';

export type PageNeedingData = typeof PIVOT_KEYS.editor | typeof PIVOT_KEYS.semiAuto | typeof PIVOT_KEYS.megaAuto | typeof PIVOT_KEYS.causal;

const PREVIEW: Partial<Record<PageNeedingData, FC>> = {
    [PIVOT_KEYS.megaAuto]: SampleExplorer,
    [PIVOT_KEYS.semiAuto]: SampleRelations,
};

/** The two ways out of any page that cannot do anything without a dataset. */
export const NoDataActions: FC<{ page: string }> = observer(function NoDataActions({ page }) {
    const { commonStore, dataSourceStore } = useGlobalStore();
    const { openSample } = useDatasetLoader();
    return (
        <div className="flex flex-wrap items-center gap-2">
            <Button type="button" className="gap-1.5 text-[13px]" onClick={() => commonStore.requestImport()}>
                <FileUp size={15} strokeWidth={1.75} aria-hidden />
                {intl.get('home.import.title')}
            </Button>
            <Button
                type="button"
                variant="outline"
                className="gap-1.5 bg-transparent text-[13px]"
                disabled={dataSourceStore.loading}
                onClick={() => openSample(page)}
            >
                {dataSourceStore.loading && <Spinner />}
                {intl.get('home.noData.trySample')}
            </Button>
        </div>
    );
});

/** Stands in for an analysis page until there is data: what the page does, how to start, and how it looks in use. */
const NoData: FC<{ page: PageNeedingData }> = ({ page }) => {
    const Preview = PREVIEW[page];
    return (
        <>
            <PageHeader title={intl.get(`menu.${page}`)} />
            <PageBody>
                <section>
                    <h1 className="text-balance text-[28px] font-semibold leading-snug tracking-tight">{intl.get(`home.noData.${page}.title`)}</h1>
                    <p className="mb-6 mt-2 max-w-[42rem] text-pretty text-sm leading-relaxed text-muted-foreground">
                        {intl.get(`home.noData.${page}.description`)}
                    </p>
                    <NoDataActions page={page} />
                </section>
                {Preview && (
                    <section>
                        <h2 className="mb-3 flex flex-wrap gap-x-2.5 text-sm font-medium">
                            {intl.get('home.noData.previewTitle')}
                            <span className="font-normal text-muted-foreground">{intl.get(`home.noData.${page}.preview`)}</span>
                        </h2>
                        <Preview />
                    </section>
                )}
            </PageBody>
        </>
    );
};

export default observer(NoData);
