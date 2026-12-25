import type { FC } from 'react';
import intl from 'react-intl-universal';
import { observer } from 'mobx-react-lite';
import { Button } from '../../components/ui/button';
import { PIVOT_KEYS } from '../../constants';
import { IDataSourceType } from '../../global';
import { useDatasetLoader } from '../../hooks/use-dataset-loader';
import { useGlobalStore } from '../../store';
import ImportBox from './import-box';
import SampleExplorer from './sample-explorer';
import { SAMPLE_CARS } from './sample-cars';
import { SAMPLE_VIEWS } from './sample-views';

interface FirstVisitProps {
    onFile: (file: File) => void;
    onSource: (source: IDataSourceType) => void;
}

const FirstVisit: FC<FirstVisitProps> = ({ onFile, onSource }) => {
    const { dataSourceStore } = useGlobalStore();
    const { openSample } = useDatasetLoader();

    return (
        <>
            <section>
                <h1 className="text-balance text-[28px] font-semibold leading-snug tracking-tight">{intl.get('home.title')}</h1>
                <p className="mb-6 mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">{intl.get('home.description')}</p>
                <ImportBox onFile={onFile} onSource={onSource} />
            </section>
            <section>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex flex-wrap gap-x-2.5 text-sm font-medium">
                        {intl.get('home.sample.title')}
                        <span className="font-normal text-muted-foreground">
                            {intl.get('home.sample.summary', { cars: SAMPLE_CARS.length, views: SAMPLE_VIEWS.length })}
                        </span>
                    </h2>
                    <div className="flex items-center gap-1.5">
                        <Button
                            type="button"
                            variant="ghost"
                            className="text-[13px] text-muted-foreground"
                            onClick={() => onSource(IDataSourceType.DEMO)}
                        >
                            {intl.get('home.sample.more')}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="bg-transparent text-[13px]"
                            disabled={dataSourceStore.loading}
                            onClick={() => openSample(PIVOT_KEYS.megaAuto)}
                        >
                            {intl.get('home.sample.open')}
                        </Button>
                    </div>
                </div>
                <SampleExplorer />
            </section>
        </>
    );
};

export default observer(FirstVisit);
