import intl from 'react-intl-universal';
import { DEMO_DATASETS } from '../pages/dataSource/config';
import { RathDemoVirtualExt } from './demo-data';

/** The name to show for a stored dataset: samples are translated, files keep their file name. */
export function getDatasetDisplayName(name: string): string {
    const suffix = `.${RathDemoVirtualExt}`;
    if (!name.endsWith(suffix)) return name;
    const text = name.slice(0, -suffix.length);
    const demo = DEMO_DATASETS.find((item) => item.text === text);
    return demo ? intl.get(`dataSource.demoDataset.${demo.key}.title`) || text : text;
}
