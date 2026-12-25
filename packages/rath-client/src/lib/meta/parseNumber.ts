const MISSING_TOKENS = new Set([
    '',
    'na',
    'n/a',
    '#n/a',
    'nan',
    'null',
    'nil',
    'none',
    'undefined',
    'missing',
    '-',
    '--',
    '—',
    '?',
    '#div/0!',
    '#value!',
    '#ref!',
    '无',
    '缺失',
    '暂无',
]);

/** Placeholders for "no value" say nothing about the type of a column. */
export function isMissingValue(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === 'number') return Number.isNaN(value);
    return typeof value === 'string' && MISSING_TOKENS.has(value.trim().toLowerCase());
}

const PLAIN_NUMBER = /^[+-]?(?:(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|Infinity)$/i;
const CURRENCY = '[$€£¥￥₹₩]';
const FORMATTED_NUMBER = new RegExp(
    `^(\\()?([+-])?\\s*(${CURRENCY})?\\s*([+-])?(\\d{1,3}(?:,\\d{3})+|\\d+)?(\\.\\d+)?\\s*([%％元]|${CURRENCY})?(\\))?$`
);

interface ParsedNumber {
    /** The number in plain notation, kept as text so that no digit is lost. */
    text: string;
    unit: string;
}

function parseNumberText(raw: string): ParsedNumber | null {
    const text = raw.trim();
    if (PLAIN_NUMBER.test(text)) return { text, unit: '' };
    const match = FORMATTED_NUMBER.exec(text);
    if (!match) return null;
    const [, open, sign, prefix, innerSign, integer, fraction, suffix, close] = match;
    if (!integer && !fraction) return null;
    if (Boolean(open) !== Boolean(close) || (sign && innerSign) || (prefix && suffix)) return null;
    // Accounting style: (1,234) is -1234.
    if (open && (sign || innerSign)) return null;
    const negative = Boolean(open) || sign === '-' || innerSign === '-';
    const unit = (prefix ?? suffix ?? '').replace('￥', '¥').replace('％', '%');
    return { text: `${negative ? '-' : ''}${(integer ?? '0').replace(/,/g, '')}${fraction ?? ''}`, unit };
}

/**
 * Finds how to turn every value of a column into plain numeric text, or null when it is not numeric.
 * Thousands separators, one currency symbol, percent signs and accounting negatives are supported.
 * `12.5%` becomes `12.5`, the number that people see. Missing values must be left out.
 */
export function detectNumberFormat(values: readonly unknown[]): ((value: unknown) => string) | null {
    if (values.length === 0) return null;
    let unit = '';
    let hasBareNumber = false;
    for (const value of values) {
        if (typeof value === 'number' || typeof value === 'bigint') {
            hasBareNumber = hasBareNumber || Number(value) !== 0;
            continue;
        }
        if (typeof value !== 'string') return null;
        const parsed = parseNumberText(value);
        if (!parsed) return null;
        if (parsed.unit) {
            if (unit && unit !== parsed.unit) return null;
            unit = parsed.unit;
        } else if (Number(parsed.text) !== 0) {
            hasBareNumber = true;
        }
    }
    // "0.5" next to "50%" may be the same number or not.
    if (unit === '%' && hasBareNumber) return null;
    return (value) => (typeof value === 'string' ? parseNumberText(value)?.text ?? value : String(value));
}
