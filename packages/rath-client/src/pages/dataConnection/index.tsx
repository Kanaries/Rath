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

import React, { useCallback, useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import intl from 'react-intl-universal';
import { notify } from '../../components/error';
import { PageBody, PageHeader } from '../../components/page-header';
import { Button } from '../../components/ui/button';
import { RathIcon } from '../../components/icons';
import { IDataSourceType } from '../../global';
import { useGlobalStore } from '../../store';
import { readLastSession } from '../../utils/last-session';
import { getDataStorageList, type IDBMeta } from '../../utils/storage';
import FirstVisit from '../home/first-visit';
import ReturningVisit from '../home/returning-visit';
import { isFileTooLarge } from './file/file-size';
import SourceForm from './source-form';

type View = { kind: 'home' } | { kind: 'import' } | { kind: 'source'; source: IDataSourceType; file?: File };

const HOME: View = { kind: 'home' };

const DataConnection: React.FC = () => {
    const { commonStore } = useGlobalStore();
    const [view, setView] = useState<View>(() => (commonStore.importRequested ? { kind: 'import' } : HOME));
    const [datasets, setDatasets] = useState<IDBMeta[] | null>(null);
    const [session] = useState(readLastSession);

    useEffect(() => {
        commonStore.clearImportRequest();
        let active = true;
        getDataStorageList()
            .then((list) => active && setDatasets(list.sort((a, b) => b.editTime - a.editTime)))
            .catch(() => active && setDatasets([]));
        return () => {
            active = false;
        };
    }, [commonStore]);

    const openSource = useCallback((source: IDataSourceType) => setView({ kind: 'source', source }), []);
    const openFile = useCallback((file: File) => {
        if (isFileTooLarge(file)) {
            notify({ type: 'error', title: 'Failed to upload', content: intl.get('dataSource.advice.upload_file_too_large') });
            return;
        }
        setView({ kind: 'source', source: IDataSourceType.FILE, file });
    }, []);

    const title = intl.get('menu.connection');
    // Wait for the history before drawing, so that returning users never see the first-visit page flash by.
    if (datasets === null) return <PageHeader title={title} />;

    const returning = datasets.length > 0;

    if (view.kind === 'source') {
        return (
            <SourceForm
                source={view.source}
                initialFile={view.file}
                homeLabel={title}
                onBack={() => setView(returning ? { kind: 'import' } : HOME)}
            />
        );
    }

    const showImport = view.kind === 'import' || !returning;
    return (
        <>
            <PageHeader title={title}>
                {returning && (
                    <Button
                        type="button"
                        variant="outline"
                        className="gap-1.5 bg-transparent text-[13px]"
                        onClick={() => setView(showImport ? HOME : { kind: 'import' })}
                    >
                        <RathIcon name={showImport ? 'Back' : 'Upload'} size={15} />
                        {intl.get(showImport ? 'home.recent.title' : 'home.import.title')}
                    </Button>
                )}
            </PageHeader>
            <PageBody>
                {showImport ? <FirstVisit onFile={openFile} onSource={openSource} /> : <ReturningVisit datasets={datasets} session={session} />}
            </PageBody>
        </>
    );
};

export default observer(DataConnection);
