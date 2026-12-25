import { SAMPLE_CARS } from './sample-cars';
import { correlationOf, findingOf, layoutSampleView, SAMPLE_VIEWS } from './sample-views';

const valuesBetween = (column: number, from: number, to: number) => SAMPLE_CARS.filter((row) => row[column] >= from && row[column] < to).length;

describe('start page sample', () => {
    it('holds the whole Cars demo and every view Data Autopilot finds in it', () => {
        expect(SAMPLE_CARS).toHaveLength(406);
        expect(SAMPLE_VIEWS).toHaveLength(36);
    });

    it('lays out every view without broken coordinates', () => {
        for (const view of SAMPLE_VIEWS) {
            const geometry = layoutSampleView(view, 640, 290);
            const paths = [geometry.grid, geometry.line, ...Object.values(geometry.marks)].join('');
            expect(paths).not.toMatch(/NaN|undefined|Infinity/);
            expect(Object.values(geometry.marks).some(Boolean)).toBe(true);
            for (const tick of [...geometry.xTicks, ...geometry.yTicks]) {
                expect(tick.position).toBeGreaterThanOrEqual(0);
                expect(tick.position).toBeLessThanOrEqual(100);
            }
        }
    });

    it('only claims what the data shows', () => {
        for (const view of SAMPLE_VIEWS) {
            const finding = findingOf(view);
            if (finding.key === 'together') expect(correlationOf(finding.x, finding.y)).toBeGreaterThan(0.7);
        }
        const mpgKnown = SAMPLE_CARS.filter((row) => row[0] > 0).length;
        expect(Math.round((valuesBetween(0, 15, 30) / mpgKnown) * 10)).toBe(6);
        expect(valuesBetween(5, 14, 18) / SAMPLE_CARS.length).toBeGreaterThan(0.5);
        expect(findingOf({ type: 'bar', y: 'mpg' })).toEqual({ key: 'topOrigin', field: 'mpg', origin: 2 });
        expect(findingOf({ type: 'line', y: 'mpg' })).toMatchObject({ key: 'rise', from: '17.7', to: '31.0' });
        for (const field of ['wt', 'disp', 'hp', 'cyl'] as const) expect(correlationOf(field, 'mpg')).toBeLessThan(-0.7);
        expect(Math.abs(correlationOf('acc', 'mpg'))).toBeLessThan(0.5);
    });
});
