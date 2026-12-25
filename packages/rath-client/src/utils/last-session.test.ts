import { parseLastSession } from './last-session';
import { formatOpenedAt } from './opened-at';

describe('parseLastSession', () => {
    it('keeps a valid session', () => {
        const session = { datasetId: 'sales.csv', page: 'megaAuto', viewIndex: 11, viewCount: 36 };
        expect(parseLastSession(JSON.stringify(session))).toEqual(session);
    });

    it('drops a view that does not exist and rejects unknown pages', () => {
        expect(parseLastSession('{"datasetId":"a","page":"megaAuto","viewIndex":9,"viewCount":3}')).toEqual({ datasetId: 'a', page: 'megaAuto' });
        expect(parseLastSession('{"datasetId":"a","page":"connection"}')).toBeNull();
        expect(parseLastSession('not json')).toBeNull();
        expect(parseLastSession(null)).toBeNull();
    });
});

describe('formatOpenedAt', () => {
    const labels = { today: 'Today', yesterday: 'Yesterday' };
    const now = new Date(2026, 0, 1, 15, 0);

    it('names today and yesterday across a year boundary', () => {
        expect(formatOpenedAt(new Date(2026, 0, 1, 9, 5).getTime(), 'en-US', labels, now)).toBe('Today 09:05');
        expect(formatOpenedAt(new Date(2025, 11, 31, 23, 0).getTime(), 'en-US', labels, now)).toBe('Yesterday');
    });

    it('adds the year only when it differs', () => {
        expect(formatOpenedAt(new Date(2025, 11, 18).getTime(), 'en-US', labels, now)).toBe('Dec 18, 2025');
        expect(formatOpenedAt(new Date(2026, 0, 3).getTime(), 'en-US', labels, new Date(2026, 0, 9))).toBe('Jan 3');
    });
});
