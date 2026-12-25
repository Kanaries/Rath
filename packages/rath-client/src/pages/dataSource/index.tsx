import React, { useCallback } from 'react';
import intl from 'react-intl-universal';
import { observer } from 'mobx-react-lite';
import { useGlobalStore } from '../../store';
import { IDataPrepProgressTag, IDataPreviewMode } from '../../interfaces';
import { PIVOT_KEYS } from '../../constants';
import { useDatasetLoader } from '../../hooks/use-dataset-loader';
import { RathIcon } from '../../components/icons';
import { Button } from '../../components/ui/button';
import { Spinner } from '../../components/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '../../components/ui/tabs';
import DataTable from './dataTable/index';
import MetaView from './metaView/index';
import Selection from './selection/index';
import ImportStorage from './importStorage';
import Advice from './advice';
import FastSelection from './fastSelection';
import ProfilingView from './profilingView';
import MainActionButton from './baseActions/mainActionButton';
import DataOperations from './baseActions/dataOperations';
import DataInfo from './dataInfo';
import { NoDataActions } from '../noData';

const MARGIN_LEFT = { marginLeft: '1em' };

interface DataSourceBoardProps {}

const DataSourceBoard: React.FC<DataSourceBoardProps> = (props) => {
    const { dataSourceStore } = useGlobalStore();
    const { onDataLoaded, onLoadingFailed } = useDatasetLoader();

    const { rawDataMetaInfo, loading, showDataImportSelection, dataPreviewMode, dataPrepProgressTag } = dataSourceStore;

    const hasData = rawDataMetaInfo.length > 0;

    const onSelectPannelClose = useCallback(() => {
        dataSourceStore.setShowDataImportSelection(false);
    }, [dataSourceStore]);

    const onSelectStartLoading = useCallback(() => {
        dataSourceStore.setLoading(true);
    }, [dataSourceStore]);

    const toggleLoadingAnimation = useCallback(
        (on: boolean) => {
            dataSourceStore.setLoading(on);
        },
        [dataSourceStore]
    );

    const onDataLoading = useCallback(
        (p: number) => {
            dataSourceStore.setLoadingDataProgress(Math.floor(p * 100) / 100);
        },
        [dataSourceStore]
    );
    return (
        <div className="content-container" style={{ position: 'relative' }}>
            <div>
                <ImportStorage />
                <FastSelection />
                <div className="flex flex-row items-center">
                    <MainActionButton />
                    <Button
                        variant="secondary"
                        onClick={() => {
                            dataSourceStore.setShowDataImportSelection(true);
                        }}
                        style={MARGIN_LEFT}
                        className="gap-1.5"
                    >
                        <RathIcon name="Database" />
                        {intl.get('dataSource.importData.buttonName')}
                    </Button>

                    {dataPrepProgressTag !== IDataPrepProgressTag.none && (
                        <div className="ml-[1em] flex items-center gap-2" aria-live="assertive">
                            <Spinner />
                            <span className="text-sm">{dataPrepProgressTag}</span>
                        </div>
                    )}

                    <Selection
                        show={showDataImportSelection}
                        onDataLoading={onDataLoading}
                        loading={loading}
                        onClose={onSelectPannelClose}
                        onDataLoaded={onDataLoaded}
                        onStartLoading={onSelectStartLoading}
                        onLoadingFailed={onLoadingFailed}
                        setLoadingAnimation={toggleLoadingAnimation}
                    />
                </div>
                <hr style={{ margin: '1em 0em 0em 0em' }} />
                {hasData ? (
                    <>
                        <Tabs value={dataPreviewMode} onValueChange={(value) => dataSourceStore.setDataPreviewMode(value as IDataPreviewMode)}>
                            <TabsList>
                                <TabsTrigger value={IDataPreviewMode.data} className="gap-1.5">
                                    <RathIcon name="Table" />
                                    {intl.get('dataSource.dataView')}
                                </TabsTrigger>
                                <TabsTrigger value={IDataPreviewMode.meta} className="gap-1.5">
                                    <RathIcon name="ViewList" />
                                    {intl.get('dataSource.metaView')}
                                </TabsTrigger>
                                <TabsTrigger value={IDataPreviewMode.stat} className="gap-1.5">
                                    <RathIcon name="AnalyticsView" />
                                    {intl.get('dataSource.statView')}
                                </TabsTrigger>
                            </TabsList>
                        </Tabs>
                        <DataOperations />
                        <DataInfo />
                        <Advice />
                        {dataPreviewMode === IDataPreviewMode.data && <DataTable />}
                        {dataPreviewMode === IDataPreviewMode.meta && <MetaView />}
                        {dataPreviewMode === IDataPreviewMode.stat && <ProfilingView />}
                    </>
                ) : (
                    <div role="status" className="mx-auto flex max-w-xl flex-col items-center gap-4 px-6 py-20 text-center">
                        {loading ? (
                            <span className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Spinner />
                                {intl.get('home.loading')}
                            </span>
                        ) : (
                            <>
                                <div>
                                    <h1 className="text-lg font-semibold">{intl.get('home.noData.dataSource.title')}</h1>
                                    <p className="mt-1.5 text-pretty text-sm leading-relaxed text-muted-foreground">
                                        {intl.get('home.noData.dataSource.description')}
                                    </p>
                                </div>
                                <NoDataActions page={PIVOT_KEYS.dataSource} />
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default observer(DataSourceBoard);
