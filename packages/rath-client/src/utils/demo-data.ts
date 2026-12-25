import { DEMO_DATA_REQUEST_TIMEOUT } from '../constants';
import type { IDatasetBase } from '../interfaces';
import { DemoDataAssets, type IDemoDataKey } from '../pages/dataSource/config';

export const RathDemoVirtualExt = 'rath-demo.json';

function valueFix(ds: IDatasetBase): IDatasetBase {
    for (const field of ds.fields) {
        if (typeof field.analyticType !== 'string') field.analyticType = 'dimension';
        if (typeof field.semanticType !== 'string') field.semanticType = 'nominal';
        if (typeof field.geoRole !== 'string') field.geoRole = 'none';
    }
    return ds;
}

export function requestDemoData(dsKey: IDemoDataKey = 'CARS'): Promise<IDatasetBase> {
    return new Promise<IDatasetBase>((resolve, reject) => {
        const timer = setTimeout(() => reject('Demo Data Request Timeout.'), DEMO_DATA_REQUEST_TIMEOUT);
        fetch(DemoDataAssets[dsKey])
            .then((res) => res.json())
            .then((res) => resolve(valueFix(res as IDatasetBase)))
            .catch(reject)
            .finally(() => clearTimeout(timer));
    });
}
