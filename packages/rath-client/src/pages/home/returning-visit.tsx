import { useMemo, useState, type FC } from 'react';
import intl from 'react-intl-universal';
import { observer } from 'mobx-react-lite';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { RathIcon } from '../../components/icons';
import { PIVOT_KEYS, RATH_INDEX_COLUMN_KEY } from '../../constants';
import { useDatasetLoader } from '../../hooks/use-dataset-loader';
import { useDatasetPreviews } from '../../hooks/use-dataset-previews';
import { useGlobalStore } from '../../store';
import { getDatasetDisplayName } from '../../utils/dataset-name';
import { formatOpenedAt } from '../../utils/opened-at';
import type { ILastSession } from '../../utils/last-session';
import type { IDBMeta } from '../../utils/storage';
import { ChartPanel, Frame } from './chart-figure';
import { DatasetScatter, DatasetSpark } from './dataset-marks';

interface ReturningVisitProps {
    datasets: readonly IDBMeta[];
    session: ILastSession | null;
}

const describeSize = (meta: IDBMeta) =>
    meta.rows === undefined
        ? ''
        : intl.get('home.recent.size', { rows: meta.rows, cols: (meta.fields ?? []).filter((field) => field.fid !== RATH_INDEX_COLUMN_KEY).length });

const ReturningVisit: FC<ReturningVisitProps> = ({ datasets, session }) => {
    const { dataSourceStore, langStore } = useGlobalStore();
    const { openHistory } = useDatasetLoader();
    const [search, setSearch] = useState('');
    const { loading } = dataSourceStore;
    const previews = useDatasetPreviews(datasets);

    const featured = datasets.find((item) => item.id === session?.datasetId) ?? datasets[0];
    const resume = session?.datasetId === featured.id ? session : null;
    const openedAt = (meta: IDBMeta) =>
        formatOpenedAt(meta.editTime, langStore.lang, { today: intl.get('home.recent.today'), yesterday: intl.get('home.recent.yesterday') });

    const recent = useMemo(() => {
        const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
        return datasets.filter((item) => {
            if (item.id === featured.id) return false;
            const text = `${getDatasetDisplayName(item.name)} ${item.name}`.toLocaleLowerCase();
            return words.every((word) => text.includes(word));
        });
    }, [datasets, featured.id, search]);

    const featuredName = getDatasetDisplayName(featured.name);
    const scatter = previews[featured.id]?.scatter;
    const facts = [
        { label: intl.get('home.resume.opened'), value: openedAt(featured) },
        ...(resume ? [{ label: intl.get('home.resume.stoppedAt'), value: intl.get(`menu.${resume.page}`) }] : []),
        ...(resume?.viewCount
            ? [
                  {
                      label: intl.get('home.resume.progress'),
                      value: intl.get('home.resume.view', { index: (resume.viewIndex ?? 0) + 1, count: resume.viewCount }),
                  },
              ]
            : []),
    ];

    return (
        <>
            <section>
                <h1 className="mb-[18px] text-[22px] font-semibold leading-snug tracking-tight">{intl.get('home.resume.title')}</h1>
                <Frame>
                    <div className="flex min-w-0 flex-[1_1_270px] flex-col justify-between gap-7 border-b p-5 md:border-b-0 md:border-r">
                        <div>
                            <h2 className="break-words text-[15px] font-medium">{featuredName}</h2>
                            <p className="mt-0.5 text-[13px] text-muted-foreground">{describeSize(featured)}</p>
                            <dl className="mt-5 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 text-[13px]">
                                {facts.map((fact) => (
                                    <div key={fact.label} className="contents">
                                        <dt className="text-muted-foreground">{fact.label}</dt>
                                        <dd className="text-secondary-foreground">{fact.value}</dd>
                                    </div>
                                ))}
                            </dl>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button
                                type="button"
                                className="text-[13px]"
                                disabled={loading}
                                onClick={() => openHistory(featured, resume ?? undefined)}
                            >
                                {intl.get(resume ? 'home.resume.continue' : 'home.resume.open')}
                            </Button>
                            {resume && resume.page !== PIVOT_KEYS.dataSource && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="bg-transparent text-[13px]"
                                    disabled={loading}
                                    onClick={() => openHistory(featured)}
                                >
                                    {intl.get('home.resume.viewData')}
                                </Button>
                            )}
                        </div>
                    </div>
                    {scatter && (
                        <ChartPanel
                            title={intl.get('home.sample.pair', { x: scatter.x, y: scatter.y })}
                            note={intl.get('home.resume.previewNote')}
                            xLabel={scatter.x}
                            yLabel={scatter.y}
                        >
                            <DatasetScatter scatter={scatter} label={intl.get('home.sample.pair', { x: scatter.x, y: scatter.y })} />
                        </ChartPanel>
                    )}
                </Frame>
            </section>
            {datasets.length > 1 && (
                <section>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-medium">{intl.get('home.recent.title')}</h2>
                        <div className="relative">
                            <RathIcon
                                name="Search"
                                size={14}
                                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                            />
                            <Input
                                type="search"
                                name="dataset_history_search"
                                aria-label={intl.get('home.recent.search')}
                                placeholder={intl.get('home.recent.search')}
                                className="w-52 bg-transparent pl-8 text-[13px] shadow-none"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                            />
                        </div>
                    </div>
                    {recent.length > 0 ? (
                        <ul className="border-b">
                            {recent.map((item) => (
                                <li key={item.id} className="border-t">
                                    <button
                                        type="button"
                                        disabled={loading}
                                        className="flex min-h-[46px] w-full items-center gap-4 px-3.5 text-left text-[13px] transition-colors hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
                                        onClick={() => openHistory(item)}
                                    >
                                        <DatasetSpark bins={previews[item.id]?.spark} />
                                        <span className="min-w-0 flex-1 truncate font-medium">{getDatasetDisplayName(item.name)}</span>
                                        <span className="hidden w-44 shrink-0 tabular-nums text-muted-foreground sm:block">{describeSize(item)}</span>
                                        <span className="w-32 shrink-0 text-right text-muted-foreground">{openedAt(item)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="border-y py-6 text-center text-[13px] text-muted-foreground">{intl.get('home.recent.notFound')}</p>
                    )}
                </section>
            )}
        </>
    );
};

export default observer(ReturningVisit);
