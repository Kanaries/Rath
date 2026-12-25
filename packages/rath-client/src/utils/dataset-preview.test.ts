import { RATH_INDEX_COLUMN_KEY } from '../constants';
import type { IMuteFieldBase, IRow } from '../interfaces';
import { buildDatasetPreview } from './dataset-preview';

const field = (fid: string, name?: string) => ({ fid, name } as IMuteFieldBase);

describe('buildDatasetPreview', () => {
    it('draws the most related pair, and reads numbers stored as text', () => {
        const rows: IRow[] = Array.from({ length: 300 }, (_, i) => ({
            label: `row ${i}`,
            noise: (i * 7919) % 101,
            size: String(i),
            price: i * 3 + ((i * 31) % 400),
        }));
        const preview = buildDatasetPreview([field('label'), field('noise'), field('size', 'Size'), field('price', 'Price')], rows);
        expect(preview.scatter).toMatchObject({ x: 'Size', y: 'Price' });
        expect(preview.scatter!.points.length).toBeLessThanOrEqual(240);
        expect(preview.scatter!.points.flat().every((value) => value >= 0 && value <= 1)).toBe(true);
        expect(preview.spark).toHaveLength(14);
        expect(Math.max(...preview.spark!)).toBe(1);
    });

    it('ignores the generated row id and prefers measures with many values', () => {
        const rows: IRow[] = Array.from({ length: 200 }, (_, i) => ({
            [RATH_INDEX_COLUMN_KEY]: i,
            level: Math.floor(i / 50),
            sales: i * 3 + ((i * 37) % 200),
            cost: i * 2 + ((i * 53) % 200),
        }));
        const preview = buildDatasetPreview([field(RATH_INDEX_COLUMN_KEY), field('level'), field('sales'), field('cost')], rows);
        expect(preview.scatter).toMatchObject({ x: 'sales', y: 'cost' });
    });

    it('skips a pair that is only a unit change', () => {
        const rows: IRow[] = Array.from({ length: 50 }, (_, i) => ({ cm: i, inch: i / 2.54 }));
        expect(buildDatasetPreview([field('cm'), field('inch')], rows).scatter).toBeUndefined();
    });

    it('returns nothing to draw for text-only and empty datasets', () => {
        expect(buildDatasetPreview([field('name')], [{ name: 'a' }, { name: 'b' }])).toEqual({});
        expect(buildDatasetPreview([], [])).toEqual({});
    });
});
