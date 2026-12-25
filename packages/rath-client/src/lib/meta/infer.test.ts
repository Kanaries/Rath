import { parseDateTimeArray } from '../../dev/workers/engine/dateTimeExpand';
import type { IMuteFieldBase } from '../../interfaces';
import { inferMeta } from '../../workers/engine/metaInfer';
import { inferIDFromName } from './infer';

const repeat = <T>(values: T[], times = 10): T[] => Array.from({ length: values.length * times }, (_, i) => values[i % values.length]);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

function infer(name: string, values: unknown[], declared: Partial<IMuteFieldBase> = {}, siblings: string[] = []) {
    const field = (fid: string, title: string): IMuteFieldBase => ({
        fid,
        name: title,
        analyticType: '?',
        semanticType: '?',
        geoRole: '?',
        disable: '?',
    });
    const { fields, columns } = inferMeta({
        dataSource: values.map((value) => ({ f: value })),
        fields: [{ ...field('f', name), ...declared }, ...siblings.map((title, i) => field(`s${i}`, title))],
    });
    return { ...fields[0], values: columns.f ?? values, rewritten: Boolean(columns.f) };
}
const typeOf = (name: string, values: unknown[]) => {
    const { semanticType, analyticType } = infer(name, values);
    return `${semanticType} ${analyticType}`;
};

const MEASURE = 'quantitative measure';
const ORDINAL = 'ordinal dimension';
const NOMINAL = 'nominal dimension';
const TEMPORAL = 'temporal dimension';

describe('numbers', () => {
    test.each<[string, unknown[], unknown[]]>([
        ['missing value placeholders', ['1.5', 'N/A', '2.25', '-', '', 'null', null], ['1.5', '', '2.25', '', '', '', null]],
        ['thousands separators', ['1,234.50', '12', '-1,000,000'], ['1234.50', '12', '-1000000']],
        ['a currency', ['$1,200', '-$3.5', '($40)', '$0'], ['1200', '-3.5', '-40', '0']],
        ['a suffix currency', ['12.5元', '300 元'], ['12.5', '300']],
        ['percents', ['12.5%', '0', '99%'], ['12.5', '0', '99']],
    ])('reads %s', (_, values, expected) => {
        const result = infer('v', values);
        expect(result.semanticType).toBe('quantitative');
        expect(result.analyticType).toBe('measure');
        expect(result.values).toEqual(expected);
    });

    test('leaves plain numbers as they are', () => {
        for (const values of [['1.5', '2e3', '-.5'], [1.5, 2000, null], ['0.10', '', '7']]) {
            const result = infer('v', values);
            expect(result.semanticType).toBe('quantitative');
            expect(result.rewritten).toBe(false);
        }
    });

    test.each<[string, unknown[]]>([
        ['mixed currencies', ['$5', '€7', '$9']],
        ['percents mixed with numbers', ['50%', '0.5', '20%']],
        ['misplaced separators', ['1,23', '12,3456']],
        ['units', ['12 kg', '15 kg']],
        ['a real category among numbers', ['1.5', '2.5', 'unknown']],
        ['codes with leading zeros', ['00501', '10001', '94105']],
        ['integers too long to be exact', ['12345678901234567890', '12345678901234567891']],
        ['booleans', [true, false, null]],
        ['objects', [[1], [2], { a: 1 }]],
        ['nothing', ['', null, 'NA']],
    ])('does not take %s for numbers', (_, values) => {
        const result = infer('v', repeat(values));
        expect(`${result.semanticType} ${result.analyticType}`).toBe(NOMINAL);
        expect(result.rewritten).toBe(false);
    });
});

describe('ordinal integers', () => {
    test('are few, consecutive and repeated', () => {
        expect(typeOf('Pclass', repeat(['3', '1', '2']))).toBe(ORDINAL);
        expect(typeOf('Cylinders', repeat([3, 4, 5, 6, 8]))).toBe(MEASURE);
        expect(typeOf('v', [1, 2, 3, 4, 5])).toBe(MEASURE);
        expect(typeOf('v', repeat(range(1, 17)))).toBe(MEASURE);
    });

    test('are not flags, whose mean is a rate, or amounts', () => {
        expect(typeOf('Survived', repeat([0, 1]))).toBe(MEASURE);
        expect(typeOf('Quantity', repeat([1, 2, 3]))).toBe(MEASURE);
        expect(typeOf('购买数量', repeat([1, 2, 3]))).toBe(MEASURE);
    });

    test('include parts of a date', () => {
        expect(typeOf('hour', repeat(range(0, 23)))).toBe(ORDINAL);
        expect(typeOf('OrderMonth', [1, 5, 12])).toBe(ORDINAL);
        expect(typeOf('月份', [1, 5, 12])).toBe(ORDINAL);
        expect(typeOf('month', [100, 250, 312])).toBe(MEASURE);
        expect(typeOf('days', [3, 9, 30])).toBe(MEASURE);
    });
});

describe('dates', () => {
    const local = (...args: [number, number, number, number?, number?, number?]) => new Date(args[0], args[1] - 1, ...(args.slice(2) as [number])).getTime();

    test.each<[string, string, unknown[], number[]]>([
        ['D/M/Y', 'd', ['01/02/2020', '31/12/2020'], [local(2020, 2, 1), local(2020, 12, 31)]],
        ['M/D/Y', 'd', ['01/02/2020', '12/31/2020'], [local(2020, 1, 2), local(2020, 12, 31)]],
        ['D.M.Y', 'd', ['01.02.2020', '05.06.2020 08:30'], [local(2020, 2, 1), local(2020, 6, 5, 8, 30)]],
        ['short years', 'd', ['98-05-09', '02-04-09'], [local(1998, 5, 9), local(2002, 4, 9)]],
        ['12-hour clocks', 'd', ['1/2/2020 3:05 PM', '1/2/2020 12:00 AM'], [local(2020, 1, 2, 15, 5), local(2020, 1, 2)]],
        ['month names', 'd', ['Sep 1, 2020', 'March 15th, 2021 13:13'], [local(2020, 9, 1), local(2021, 3, 15, 13, 13)]],
        ['day and month name', 'd', ['1-Mar-2020', '29 feb 2020'], [local(2020, 3, 1), local(2020, 2, 29)]],
        ['spreadsheet months', 'd', ['Jan-20', 'Dec-19'], [local(2020, 1, 1), local(2019, 12, 1)]],
        ['Chinese', 'd', ['2020年3月5日', '2020年12月31日 下午3时05分'], [local(2020, 3, 5), local(2020, 12, 31, 15, 5)]],
        ['Chinese months', 'd', ['2020年3月', '2020年4月'], [local(2020, 3, 1), local(2020, 4, 1)]],
        ['YYYYMMDD', 'd', ['20200131', '20201231'], [local(2020, 1, 31), local(2020, 12, 31)]],
        ['YYYYMMDD numbers', 'd', [20200131, 20201231], [local(2020, 1, 31), local(2020, 12, 31)]],
        ['YYYYMM numbers', 'month', [202001, 202012], [local(2020, 1, 1), local(2020, 12, 1)]],
        ['zones', 'd', ['2020-01-01T10:00:00Z', '2020-01-01 10:00:00+08'], [Date.UTC(2020, 0, 1, 10), Date.UTC(2020, 0, 1, 2)]],
        ['Unix seconds', 'created_at', [1600000000, 1600000001], [1600000000000, 1600000001000]],
        ['Unix milliseconds', 'timestamp', ['1600000000000', '1600000000500'], [1600000000000, 1600000000500]],
        ['Date#toString', 'd', ['Wed Jan 01 2020 10:00:00 GMT+0800 (CST)'], [Date.UTC(2020, 0, 1, 2)]],
        ['several formats', 'd', ['2020/1/5', '2020年1月6日', 'Jan 7, 2020'], [local(2020, 1, 5), local(2020, 1, 6), local(2020, 1, 7)]],
        ['missing values', 'd', ['31.12.2020', 'NA', null], [local(2020, 12, 31), NaN, NaN]],
    ])('reads %s', (_, name, values, expected) => {
        const result = infer(name, values);
        expect(`${result.semanticType} ${result.analyticType}`).toBe(TEMPORAL);
        // Charts and filters read them this way.
        expect(result.values.map((value) => (value === null ? NaN : new Date(value as string).getTime()))).toEqual(expected);
        // Values are stored after they are rewritten and inferred again when the dataset is opened.
        const again = infer(name, result.values);
        expect(again.semanticType).toBe('temporal');
        expect(again.rewritten).toBe(false);
    });

    test('are understood by the date expansion', () => {
        for (const values of [['01/02/2020', '31/12/2020'], ['1-Feb-2020', '31-Dec-2020'], ['2020年2月1日', '2020年12月31日']]) {
            const { $y, $M, $D } = parseDateTimeArray(infer('d', values).values as string[]);
            expect([$y, $M, $D]).toEqual([[2020, 2020], [2, 12], [1, 31]]);
        }
    });

    test('are left as they are when nothing has to change', () => {
        for (const values of [['2020-01-05', ''], ['2020/1/5 10:00:00'], ['2020-01'], ['2/13/2012'], ['2020-01-05T10:00:00.123Z']]) {
            const result = infer('d', values);
            expect(result.semanticType).toBe('temporal');
            expect(result.rewritten).toBe(false);
        }
    });

    test('can be years', () => {
        expect(typeOf('Year', repeat(['2018', '', '2020']))).toBe(TEMPORAL);
        expect(typeOf('v', repeat([2018, 2019]))).toBe(TEMPORAL);
        expect(infer('year', ['2018.0', '2019.0']).values).toEqual(['2018', '2019']);
        expect(typeOf('price', [1999.5, 2010.25, 1950])).toBe(MEASURE);
        expect(typeOf('weight', [1810, 1950, 2140])).toBe(MEASURE);
    });

    test.each<[string, unknown[], string]>([
        ['blood pressures', ['120/80', '135/90'], NOMINAL],
        ['ranges', ['1-3', '4-6', '10-12'], NOMINAL],
        ['versions', ['1.2.3', '1.10.0'], NOMINAL],
        ['order codes', ['1001-1', '1001-2'], NOMINAL],
        ['days that do not exist', ['2020-02-30', '2020-02-01'], NOMINAL],
        ['times of day', ['12:00:00', '1:00:00'], NOMINAL],
        ['IP addresses', ['10.0.0.1', '10.0.0.2'], NOMINAL],
        ['words with numbers', ['Model 3 2020', 'group 1 2021'], NOMINAL],
        ['eight digit numbers', ['12345678', '20209999'], MEASURE],
        ['numbers of ten digits', [1600000000, 1600000001], MEASURE],
    ])('are not %s', (_, values, expected) => {
        expect(typeOf('v', values)).toBe(expected);
    });
});

describe('identifiers', () => {
    test.each(['id', 'ID', 'user_id', 'userId', 'UserID', 'kepid', 'zip code', '订单编号'])('%s is one', (name) => {
        expect(inferIDFromName(name)).toBe(true);
        expect(typeOf(name, [10, 25, 31])).toBe(ORDINAL);
    });

    test.each(['paid', 'amount_paid', 'Bid', 'isValid', 'humid', 'grid'])('%s is not one', (name) => {
        expect(inferIDFromName(name)).toBe(false);
        expect(typeOf(name, [10, 25, 31])).toBe(MEASURE);
    });

    test('are not dates by accident', () => {
        expect(typeOf('order_id', [20200101, 20200102])).toBe(ORDINAL);
        expect(typeOf('order_id', [2001, 2002])).toBe(ORDINAL);
    });
});

describe('coordinates', () => {
    test.each<[string, string]>([
        ['Latitude', 'latitude'],
        ['pickup_lat', 'latitude'],
        ['纬度', 'latitude'],
        ['lng', 'longitude'],
        ['startLongitude', 'longitude'],
        ['flat', 'none'],
        ['long', 'none'],
    ])('%s: %s', (name, role) => {
        const result = infer(name, ['48.14', '-12.5']);
        expect(result.geoRole).toBe(role);
        expect(result.analyticType).toBe(role === 'none' ? 'measure' : 'dimension');
    });

    test('need values in range, and "long" needs a latitude', () => {
        expect(infer('lat', [120.5, 300.25]).geoRole).toBe('none');
        expect(infer('long', [120.5, -73.25], {}, ['lat']).geoRole).toBe('longitude');
    });
});

describe('disabled columns', () => {
    const rows = range(1, 60);

    test.each<[string, unknown[], boolean]>([
        ['unique fractions', rows.map((i) => i * 1.37), false],
        ['unique fractions in text', rows.map((i) => (i * 1.37).toFixed(2)), false],
        ['unique formatted fractions', rows.map((i) => `$1,${100 + i}.50`), false],
        ['unique integers', rows, true],
        ['unique integers in text', rows.map(String), true],
        ['unique text', rows.map((i) => `name ${i}`), true],
        ['constants', rows.map(() => '1.5'), true],
        ['mostly empty columns', rows.map((i) => (i % 3 ? '1.5' : '')), true],
        ['mostly N/A columns', rows.map((i) => (i % 3 ? `${i}.5` : 'N/A')), true],
    ])('%s', (_, values, disabled) => {
        expect(infer('v', values).disable).toBe(disabled);
    });
});

test('keeps the types that are already set', () => {
    const result = infer('user_id', [1.5, 2.5, 3.5], { analyticType: 'measure', semanticType: 'quantitative', geoRole: 'none', disable: false });
    expect(result).toMatchObject({ analyticType: 'measure', semanticType: 'quantitative', geoRole: 'none', disable: false });
});
