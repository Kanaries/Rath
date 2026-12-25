import type { ISemanticType } from 'visual-insights';
import type { IGeoRole } from '../../interfaces';
import { detectDateFormat, type IDateNameHints } from './parseDate';
import { detectNumberFormat, isMissingValue } from './parseNumber';

/** Integers with more distinct values than this are quantities. Same as BIN_NUM_FOR_ANALYTIC in visual-insights. */
const MAX_ORDINAL_MEMBERS = 16;

/** Words that end with "id" and are not identifiers. */
const NOT_ID_WORDS = new Set([
    'acid', 'aid', 'amid', 'android', 'arid', 'asteroid', 'avoid', 'bid', 'braid', 'covid', 'did', 'fluid', 'grid', 'hybrid', 'humid',
    'invalid', 'kid', 'lid', 'liquid', 'maid', 'mid', 'paid', 'plaid', 'prepaid', 'rapid', 'raid', 'rid', 'said', 'solid', 'squid',
    'steroid', 'thyroid', 'unpaid', 'valid', 'vivid', 'void',
]);
const CODE_WORDS = new Set(['zip', 'zipcode', 'postcode', 'postalcode', 'code', 'phone', 'telephone', 'ssn', 'isbn', 'sku']);
const CJK_CODE = /(?:编号|编码|代码|邮编|邮政编码|电话|手机|手机号|手机号码|学号|工号|单号|证号|身份证|账号|卡号)$/;

/** Integers with such names are added up or averaged, even when there are only a few of them. */
const MEASURE_WORDS = new Set([
    'quantity', 'qty', 'count', 'cnt', 'num', 'number', 'total', 'sum', 'amount', 'sales', 'revenue', 'profit', 'price', 'cost', 'score',
    'rating',
]);
const CJK_MEASURE = /(?:数量|个数|次数|人数|件数|总数|销量|销售额|金额|价格|单价|成本|利润|得分|分数|评分)$/;

/** Splits `userName`, `user_name` and `User Name (raw)` into lower case words. */
function wordsOf(name: string): string[] {
    return name
        .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
        .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2')
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .map((word) => word.toLowerCase());
}

const hasWord = (words: readonly string[], ...targets: string[]) => words.some((word) => targets.includes(word));

export function inferIDFromName(colName?: string): boolean {
    if (!colName) return false;
    const last = wordsOf(colName).pop();
    if (last === undefined) return false;
    return CODE_WORDS.has(last) || CJK_CODE.test(last) || (last.endsWith('id') && !NOT_ID_WORDS.has(last));
}

function dateHintsOf(name: string): IDateNameHints {
    const words = wordsOf(name);
    return {
        year: hasWord(words, 'year', 'yr', 'yyyy') || /年[份度]?$/.test(name),
        month: hasWord(words, 'month', 'yearmonth', 'yyyymm', 'ym') || /(?:月份?|年月)$/.test(name),
        time:
            hasWord(words, 'date', 'time', 'datetime', 'timestamp', 'ts', 'day', 'created', 'updated', 'at') ||
            words.some((word) => /(?:date|time|timestamp)$/.test(word)) ||
            /(?:日期|时间|时间戳)$/.test(name),
    };
}

/** The values a part of a date can have, when the name says that the column is one. */
function datePartRange(name: string): [number, number] | null {
    const words = wordsOf(name);
    const last = words[words.length - 1];
    if (hasWord(words, 'weekday', 'dayofweek', 'dow') || /(?:星期|周几)$/.test(name)) return [0, 7];
    if (hasWord(words, 'quarter', 'qtr') || /季度?$/.test(name)) return [1, 4];
    if (hasWord(words, 'month') || /月份?$/.test(name)) return [0, 12];
    if (hasWord(words, 'hour') || /(?:小时|时段)$/.test(name)) return [0, 24];
    if (last === 'day' || /日$/.test(name)) return [1, 31];
    if (last === 'week' || hasWord(words, 'weekofyear') || /周$/.test(name)) return [0, 53];
    return null;
}

/** What type inference needs to know about a column. It depends on distinct values, not on rows. */
export interface IColumnProfile {
    /** Distinct values, without the missing ones. */
    values: unknown[];
    /** The number of rows that have a value. */
    count: number;
}

export function profileColumn(column: Iterable<unknown>): IColumnProfile {
    const values = new Set<unknown>();
    let count = 0;
    for (const value of column) {
        if (values.has(value)) {
            count++;
        } else if (!isMissingValue(value)) {
            values.add(value);
            count++;
        }
    }
    return { values: [...values], count };
}

/** Digits that name something, such as 00501 or 9007199254740993. Reading them as numbers would change them. */
function isDigitCode(values: readonly unknown[]): boolean {
    let lossy = false;
    for (const value of values) {
        if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return false;
        lossy = lossy || /^0\d{2,}$/.test(value.trim()) || !Number.isSafeInteger(Number(value));
    }
    return lossy;
}

function isOrdinal(numbers: readonly number[], count: number, name: string): boolean {
    if (!numbers.every(Number.isInteger)) return false;
    const members = new Set(numbers);
    const min = numbers.reduce((a, b) => Math.min(a, b), Infinity);
    const max = numbers.reduce((a, b) => Math.max(a, b), -Infinity);
    const range = datePartRange(name);
    if (range && min >= range[0] && max <= range[1]) return true;

    const last = wordsOf(name).pop() ?? '';
    if (MEASURE_WORDS.has(last) || CJK_MEASURE.test(name)) return false;
    // The mean of a 0/1 column is a rate.
    if (members.size === 2 && min === 0 && max === 1) return false;
    // Levels: a few consecutive integers that repeat.
    return members.size > 1 && members.size <= MAX_ORDINAL_MEMBERS && max - min + 1 === members.size && count >= members.size * 2;
}

export function inferSemanticType(profile: IColumnProfile, name = ''): ISemanticType {
    const { values, count } = profile;
    if (values.length === 0) return 'nominal';

    const toNumberText = detectNumberFormat(values);
    const likeID = inferIDFromName(name);
    // The digits of an identifier may look like a year or a date by accident.
    if (!(likeID && toNumberText) && detectDateFormat(values, dateHintsOf(name))) return 'temporal';
    if (!toNumberText || isDigitCode(values)) return 'nominal';

    const numbers = values.map((value) => Number(toNumberText(value)));
    if (likeID && numbers.every(Number.isInteger)) return 'ordinal';
    return isOrdinal(numbers, count, name) ? 'ordinal' : 'quantitative';
}

export function inferGeoRole(profile: IColumnProfile, name: string, siblingNames: readonly string[] = []): IGeoRole {
    const words = wordsOf(name);
    const last = words[words.length - 1];
    const isLatitude = (parts: readonly string[]) => hasWord(parts, 'latitude') || parts[parts.length - 1] === 'lat';
    let role: IGeoRole = 'none';
    if (isLatitude(words) || /纬度$/.test(name)) role = 'latitude';
    else if (hasWord(words, 'longitude') || last === 'lon' || last === 'lng' || /经度$/.test(name)) role = 'longitude';
    // "long" is only a longitude next to a latitude.
    else if (last === 'long' && siblingNames.some((sibling) => isLatitude(wordsOf(sibling)))) role = 'longitude';
    if (role === 'none') return role;

    const limit = role === 'latitude' ? 90 : 180;
    return profile.values.every((value) => Math.abs(Number(value)) <= limit) ? role : 'none';
}

/**
 * The column with every value in the notation that its type is read in, or null when it already is.
 * Rows, not only charts, are read by filters, cleaning and extensions, so the values themselves are rewritten.
 */
export function normalizeColumn(column: readonly unknown[], semanticType: ISemanticType, name = ''): unknown[] | null {
    if (semanticType === 'nominal') return null;
    const { values } = profileColumn(column);
    const format = semanticType === 'temporal' ? detectDateFormat(values, dateHintsOf(name)) : detectNumberFormat(values);
    if (!format) return null;

    const rewritten = new Map<unknown, unknown>();
    for (const value of values) {
        const text = format(value);
        if (text !== null && text !== (typeof value === 'string' ? value.trim() : String(value))) rewritten.set(value, text);
    }
    let changed = false;
    const result = column.map((value) => {
        const next = rewritten.has(value) ? rewritten.get(value) : typeof value === 'string' && isMissingValue(value) ? '' : value;
        changed = changed || next !== value;
        return next;
    });
    return changed ? result : null;
}
