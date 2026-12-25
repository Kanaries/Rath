// Copyright (C) 2023 observedobserver
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as
// published by the Free Software Foundation, either version 3 of the
// License, or (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with this program.  If not, see <http://www.gnu.org/licenses/>.

import React, { useCallback, type JSX } from 'react';
import { observer } from 'mobx-react-lite';
import intl from 'react-intl-universal';
import { IDataSourceType } from '../../global';
import DataLoadingStatus from '../dataSource/dataLoadingStatus';
import { useGlobalStore } from '../../store';
import { PIVOT_KEYS } from '../../constants';
import { PageBody, PageHeader } from '../../components/page-header';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '../../components/ui/breadcrumb';
import { Spinner } from '../../components/ui/spinner';
import { useDatasetLoader } from '../../hooks/use-dataset-loader';
import DatabaseConnector from './database/main';
import FileData from './file';
import DemoData from './demo';
import JSONAPI from './jsonAPI';
import OLAPData from './olap';
import HistoryPanel from './history';
import AirTableSource from './airtable';

interface SourceFormProps {
    source: IDataSourceType;
    /** A file the user already picked or dropped on the start page. */
    initialFile?: File;
    homeLabel: string;
    onBack: () => void;
}

const SourceForm: React.FC<SourceFormProps> = ({ source, initialFile, homeLabel, onBack }) => {
    const { dataSourceStore, commonStore } = useGlobalStore();
    const { loading } = dataSourceStore;
    const { onDataLoaded, onLoadingFailed } = useDatasetLoader();

    const onClose = useCallback(() => commonStore.setAppKey(PIVOT_KEYS.dataSource), [commonStore]);
    const onStartLoading = useCallback(() => dataSourceStore.setLoading(true), [dataSourceStore]);
    const toggleLoadingAnimation = useCallback((on: boolean) => dataSourceStore.setLoading(on), [dataSourceStore]);
    const onDataLoading = useCallback((p: number) => dataSourceStore.setLoadingDataProgress(Math.floor(p * 100) / 100), [dataSourceStore]);

    const common = { onClose, onDataLoaded, onLoadingFailed };
    const forms: Record<IDataSourceType, () => JSX.Element> = {
        [IDataSourceType.FILE]: () => (
            <FileData {...common} initialFile={initialFile} onDataLoading={onDataLoading} toggleLoadingAnimation={toggleLoadingAnimation} />
        ),
        [IDataSourceType.DEMO]: () => <DemoData {...common} onStartLoading={onStartLoading} />,
        [IDataSourceType.OLAP]: () => <OLAPData onClose={onClose} onDataLoaded={onDataLoaded} />,
        [IDataSourceType.RESTFUL]: () => <JSONAPI {...common} onStartLoading={onStartLoading} />,
        [IDataSourceType.LOCAL]: () => <HistoryPanel {...common} />,
        [IDataSourceType.DATABASE]: () => <DatabaseConnector onClose={onClose} onDataLoaded={onDataLoaded} />,
        [IDataSourceType.AIRTABLE]: () => <AirTableSource {...common} onStartLoading={onStartLoading} />,
    };

    return (
        <>
            <PageHeader
                title={
                    <Breadcrumb>
                        <BreadcrumbList className="text-[13px]">
                            <BreadcrumbItem>
                                <BreadcrumbLink asChild>
                                    <button type="button" onClick={onBack}>
                                        {homeLabel}
                                    </button>
                                </BreadcrumbLink>
                            </BreadcrumbItem>
                            <BreadcrumbSeparator />
                            <BreadcrumbItem>
                                <BreadcrumbPage className="font-medium">
                                    {intl.get(`dataSource.importData.type.${source}`) || intl.get(`dataSource.importData.sources.${source}.name`)}
                                </BreadcrumbPage>
                            </BreadcrumbItem>
                        </BreadcrumbList>
                    </Breadcrumb>
                }
            />
            <PageBody>
                <div>
                    <p className="mb-4 text-sm text-muted-foreground">{intl.get(`dataSource.importData.sources.${source}.desc`)}</p>
                    {loading && source !== IDataSourceType.FILE && (
                        <div role="status" className="my-3 flex items-center gap-2 text-sm text-muted-foreground">
                            <Spinner />
                            {intl.get('home.loading')}
                        </div>
                    )}
                    {loading && source === IDataSourceType.FILE && <DataLoadingStatus />}
                    {forms[source]()}
                </div>
            </PageBody>
        </>
    );
};

export default observer(SourceForm);
