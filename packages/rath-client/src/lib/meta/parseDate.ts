/** Rewrites a value of a date column into text that `Date` and the date expansion both understand. */
export type DateFormatter = (value: unknown) => string | null;

export interface IDateNameHints {
    year: boolean;
    month: boolean;
    time: boolean;
}

type TextParser = (text: string) => string | null;

interface IClock {
    hour: number;
    minute: number;
    second: number;
    /** With its leading dot. */
    fraction: string;
    /** `Z`, `+08:00` or an empty string for local time. */
    zone: string;
    /** Not on a 24-hour clock, or the zone is not in ISO notation. */
    irregular: boolean;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_OF_NAME = new Map(MONTHS.flatMap((name, index) => [[name, index + 1], [name.slice(0, 3), index + 1]] as [string, number][]));
MONTH_OF_NAME.set('sept', 9);

const WEEKDAY = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+)?';
const CLOCK_TEXT = '(?:(?:\\s*T\\s*|,?\\s+)(\\d.*))?';
const CLOCK =
    /^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:[.,:](\d{1,9}))?)?\s*([ap]\.?m\.?)?\s*(z|(?:utc|gmt)?\s*[+-]\d{2}(?::?\d{2})?|utc|gmt)?(?:\s*\([^)]*\))?$/i;
const STRICT_ZONE = /(?:Z|[+-]\d{2}:\d{2})$/;

const pad = (value: number, size = 2) => String(value).padStart(size, '0');

function toFullYear(text: string): number {
    if (text.length > 2) return Number(text);
    const year = 2000 + Number(text);
    return year <= new Date().getFullYear() + 10 ? year : year - 100;
}

function isCalendarDate(year: number, month: number, day: number): boolean {
    if (year < 1 || month < 1 || month > 12 || day < 1) return false;
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** Two numbers such as 1001-12 are more likely a code than a month, unless the year is a plausible one. */
const isPlausibleYear = (year: number) => year >= 1800 && year <= 2200;

/** `null` when there is no time of day, `undefined` when it is not valid. */
function parseClock(text: string | undefined): IClock | null | undefined {
    if (text === undefined) return null;
    const match = CLOCK.exec(text);
    if (!match) return undefined;
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const second = Number(match[3] ?? 0);
    if (minute > 59 || second > 59) return undefined;
    if (match[5]) {
        if (hour < 1 || hour > 12) return undefined;
        hour = (hour % 12) + (match[5][0].toLowerCase() === 'p' ? 12 : 0);
    } else if (hour > 23) {
        return undefined;
    }
    let zone = '';
    if (match[6]) {
        const offset = /([+-]\d{2}):?(\d{2})?$/.exec(match[6]);
        zone = offset ? `${offset[1]}:${offset[2] ?? '00'}` : 'Z';
    }
    return {
        hour,
        minute,
        second,
        fraction: match[4] ? `.${match[4]}` : '',
        zone,
        irregular: Boolean(match[5]) || (zone !== '' && !STRICT_ZONE.test(text)) || /[,]|:\d+:\d+:/.test(text),
    };
}

/**
 * Written with slashes: `2020/12/31` is midnight in local time, as other formats are, but `2020-12-31` is
 * midnight in UTC, which is the day before in America.
 */
function formatDate(year: number, month: number, day: number, clock: IClock | null): string {
    if (!clock) return `${pad(year, 4)}/${pad(month)}/${pad(day)}`;
    const time = `${pad(clock.hour)}:${pad(clock.minute)}:${pad(clock.second)}${clock.fraction}`;
    return clock.zone
        ? `${pad(year, 4)}-${pad(month)}-${pad(day)}T${time}${clock.zone}`
        : `${pad(year, 4)}/${pad(month)}/${pad(day)} ${time}`;
}

function build(year: number, month: number, day: number, clockText: string | undefined, original?: string): string | null {
    if (!isCalendarDate(year, month, day)) return null;
    const clock = parseClock(clockText);
    if (clock === undefined) return null;
    return original !== undefined && !clock?.irregular ? original : formatDate(year, month, day, clock);
}

const YEAR_FIRST = new RegExp(`^(\\d{4})([-/.\\s])(\\d{1,2})(?:\\2(\\d{1,2})${CLOCK_TEXT})?$`, 'i');
const parseYearFirst: TextParser = (text) => {
    const match = YEAR_FIRST.exec(text);
    if (!match) return null;
    const [, year, separator, month, day, clock] = match;
    if (day === undefined) {
        // 2020.10 is a number.
        if (separator !== '-' && separator !== '/') return null;
        return isPlausibleYear(Number(year)) && isCalendarDate(Number(year), Number(month), 1) ? text : null;
    }
    return build(Number(year), Number(month), Number(day), clock, /\s/.test(separator) ? undefined : text);
};

const COMPACT = /^(\d{4})(\d{2})(\d{2})(?:[T\s]?(\d{2}):?(\d{2})(?::?(\d{2}))?(Z)?)?$/i;
const parseCompact: TextParser = (text) => {
    const match = COMPACT.exec(text);
    if (!match || !isPlausibleYear(Number(match[1]))) return null;
    const [, year, month, day, hour, minute, second = '00', zone = ''] = match;
    return build(Number(year), Number(month), Number(day), hour && `${hour}:${minute}:${second}${zone}`);
};

/** 2020年1月5日 下午3时20分, 2020년 1월 5일 */
const EAST_ASIAN =
    /^(\d{4}|\d{2})\s*[年년](?:\s*(\d{1,2})\s*[月월](?:\s*(\d{1,2})\s*[日号號일])?)?\s*(?:(上午|下午|오전|오후)?\s*(\d{1,2})\s*[:：时時点點시]\s*(?:(\d{1,2})\s*[:：分분]?\s*(?:(\d{1,2})\s*[秒초]?)?)?)?$/;
const parseEastAsian: TextParser = (text) => {
    const match = EAST_ASIAN.exec(text);
    if (!match) return null;
    const [, yearText, month, day, period, hour, minute = '0', second = '0'] = match;
    const year = toFullYear(yearText);
    if (hour !== undefined && day === undefined) return null;
    if (month === undefined) return yearText.length === 4 && isPlausibleYear(year) ? yearText : null;
    let clock: string | undefined;
    if (hour !== undefined) {
        const afternoon = period === '下午' || period === '오후';
        const morning = period === '上午' || period === '오전';
        const value = Number(hour);
        clock = `${afternoon && value < 12 ? value + 12 : morning && value === 12 ? 0 : value}:${minute}:${second}`;
    }
    return build(year, Number(month), Number(day ?? 1), clock);
};

const MONTH_NAME_FIRST = new RegExp(
    `^${WEEKDAY}([a-z]{3,9})[\\s.,/-]*(\\d{1,2})(?:st|nd|rd|th)?[\\s.,/-]+(\\d{4}|\\d{2})${CLOCK_TEXT}$`,
    'i'
);
const DAY_THEN_MONTH_NAME = new RegExp(
    `^${WEEKDAY}(\\d{1,2})(?:st|nd|rd|th)?[\\s./-]*(?:of\\s+)?([a-z]{3,9})[\\s.,/-]*(\\d{4}|\\d{2})${CLOCK_TEXT}$`,
    'i'
);
const MONTH_NAME_AND_YEAR = /^([a-z]{3,9})(?:[\s.,/-]+(\d{4})|[\s-]'?(\d{2}))$/i;
const parseMonthName: TextParser = (text) => {
    let match = MONTH_NAME_FIRST.exec(text);
    if (match) {
        const month = MONTH_OF_NAME.get(match[1].toLowerCase());
        return month ? build(toFullYear(match[3]), month, Number(match[2]), match[4]) : null;
    }
    match = DAY_THEN_MONTH_NAME.exec(text);
    if (match) {
        const month = MONTH_OF_NAME.get(match[2].toLowerCase());
        return month ? build(toFullYear(match[3]), month, Number(match[1]), match[4]) : null;
    }
    // Jan 2020, and Jan-20 as spreadsheets write it.
    match = MONTH_NAME_AND_YEAR.exec(text);
    const month = match && MONTH_OF_NAME.get(match[1].toLowerCase());
    return match && month ? build(toFullYear(match[2] ?? match[3]), month, 1, undefined) : null;
};

const NUMERIC_TRIPLE = new RegExp(`^(\\d{1,2})([-/.])(\\d{1,2})\\2(\\d{4}|\\d{2})${CLOCK_TEXT}$`, 'i');
function parseTriple(text: string, order: 'MDY' | 'DMY' | 'YMD'): string | null {
    const match = NUMERIC_TRIPLE.exec(text);
    if (!match) return null;
    const [, first, separator, second, last, clock] = match;
    // 1.10.12 is more likely a version than a date.
    if (separator === '.' && last.length === 2) return null;
    if (order === 'YMD') {
        return first.length === 2 && last.length === 2 ? build(toFullYear(first), Number(second), Number(last), clock) : null;
    }
    const [month, day] = order === 'MDY' ? [first, second] : [second, first];
    // `Date` reads this one, and only this one, as it was meant.
    const native = order === 'MDY' && last.length === 4 && separator !== '.';
    return build(toFullYear(last), Number(month), Number(day), clock, native ? text : undefined);
}
const parseMonthDayYear: TextParser = (text) => parseTriple(text, 'MDY');
const parseDayMonthYear: TextParser = (text) => parseTriple(text, 'DMY');
const parseShortYearFirst: TextParser = (text) => parseTriple(text, 'YMD');

const parseMonthYear: TextParser = (text) => {
    const match = /^(\d{1,2})[-/](\d{4})$/.exec(text);
    return match && isPlausibleYear(Number(match[2])) ? build(Number(match[2]), Number(match[1]), 1, undefined) : null;
};

function matchAll(texts: readonly string[], parser: TextParser): boolean {
    return texts.every((text) => parser(text) !== null);
}

/** The order to try for dates that are only numbers. The first order that fits every value wins. */
function tripleParsers(sample: string): TextParser[] {
    const match = NUMERIC_TRIPLE.exec(sample);
    if (!match) return [];
    if (match[2] === '.') return [parseDayMonthYear, parseMonthDayYear];
    if (match[2] === '-') return [parseShortYearFirst, parseMonthDayYear, parseDayMonthYear];
    return [parseMonthDayYear, parseDayMonthYear, parseShortYearFirst];
}

const EPOCH_MIN = Date.UTC(1990, 0, 1);
const EPOCH_MAX = Date.UTC(2100, 0, 1);

/** Dates that are written as one number. All of them may be ordinary numbers too, hence the name hints. */
function detectNumericDate(texts: readonly string[], hints: IDateNameHints): TextParser | null {
    const numbers = texts.map(Number);
    if (!numbers.every(Number.isInteger)) return null;

    const [minYear, maxYear] = hints.year ? [1800, 2200] : [1900, 2100];
    if (numbers.every((value) => value >= minYear && value <= maxYear)) return (text) => String(Number(text));

    if (matchAll(texts, parseCompact)) return parseCompact;

    if (hints.month || hints.time) {
        const parseYearMonth: TextParser = (text) => {
            const match = /^(\d{4})(\d{2})$/.exec(text);
            return match && isPlausibleYear(Number(match[1])) ? build(Number(match[1]), Number(match[2]), 1, undefined) : null;
        };
        if (matchAll(texts, parseYearMonth)) return parseYearMonth;
    }
    if (hints.time) {
        for (const unit of [1000, 1]) {
            if (numbers.every((value) => value * unit >= EPOCH_MIN && value * unit < EPOCH_MAX)) {
                return (text) => new Date(Number(text) * unit).toISOString();
            }
        }
    }
    return null;
}

/**
 * Finds how the dates of a column are written, or null when it does not hold dates. Every value has to be a
 * real date in one format, so that 120/80 or 1.10.0 are not taken for one. Missing values must be left out.
 */
export function detectDateFormat(values: readonly unknown[], hints: IDateNameHints): DateFormatter | null {
    if (values.length === 0) return null;
    if (values.every((value) => value instanceof Date)) {
        return (value) => (value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString() : null);
    }
    if (!values.every((value) => typeof value === 'string' || typeof value === 'number')) return null;

    const texts = values.map((value) => String(value).trim());
    const withParser = (parser: TextParser): DateFormatter => (value) => parser(String(value).trim());

    if (texts.every((text) => text !== '' && !Number.isNaN(Number(text)))) {
        const parser = detectNumericDate(texts, hints);
        return parser && withParser(parser);
    }

    const parsers = [parseYearFirst, parseCompact, parseEastAsian, parseMonthName, parseMonthYear, ...tripleParsers(texts[0])];
    const single = parsers.find((parser) => matchAll(texts, parser));
    if (single) return withParser(single);

    // Several formats in one column.
    for (const parseNumbers of [parseMonthDayYear, parseDayMonthYear]) {
        const mixed: TextParser = (text) => parseYearFirst(text) ?? parseEastAsian(text) ?? parseMonthName(text) ?? parseNumbers(text);
        if (matchAll(texts, mixed)) return withParser(mixed);
    }
    return null;
}
