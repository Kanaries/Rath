import type { FC, ReactNode } from 'react';
import intl from 'react-intl-universal';
import type { ChartGeometry, Tone } from './sample-views';

export const TONE_CLASS: Record<Tone, string> = {
    neutral: 'fill-chart-neutral',
    light: 'fill-chart-light',
    accent: 'fill-chart-accent',
};
const DOT_CLASS: Record<Tone, string> = {
    neutral: 'bg-chart-neutral',
    light: 'bg-chart-light',
    accent: 'bg-chart-accent',
};
const TONES: readonly Tone[] = ['neutral', 'light', 'accent'];
export const ORIGIN_KEYS = ['usa', 'europe', 'japan'] as const;

export interface LegendItem {
    tone: Tone;
    label: string;
}

/** Draws a laid out sample view. Labels are HTML so that they keep their size at any width. */
export const SampleChart: FC<{ geometry: ChartGeometry; label: string }> = ({ geometry, label }) => {
    const { width, height, grid, marks, line, xTicks, yTicks, xIsOrigin } = geometry;
    return (
        <div className="relative" role="img" aria-label={label}>
            <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full overflow-visible" aria-hidden>
                <path d={grid} className="fill-none stroke-border" strokeOpacity={0.7} />
                {TONES.map((tone) => (
                    <path key={tone} d={marks[tone]} className={TONE_CLASS[tone]} fillOpacity={0.9} />
                ))}
                {line && <path d={line} className="fill-none stroke-chart-light" strokeWidth={1.75} strokeLinejoin="round" />}
            </svg>
            <div aria-hidden className="text-[11px] leading-none tabular-nums text-muted-foreground">
                {yTicks.map((tick) => (
                    <span
                        key={tick.value}
                        className="absolute left-0 -translate-y-1/2 text-right"
                        style={{ top: `${tick.position}%`, width: `${(34 / width) * 100}%` }}
                    >
                        {tick.value}
                    </span>
                ))}
                {xTicks.map((tick) => (
                    <span
                        key={tick.value}
                        className="absolute -translate-x-1/2 whitespace-nowrap"
                        style={{ left: `${tick.position}%`, top: `${((height - 18) / height) * 100}%` }}
                    >
                        {xIsOrigin ? intl.get(`home.origin.${ORIGIN_KEYS[tick.value]}`) : tick.value}
                    </span>
                ))}
            </div>
        </div>
    );
};

interface ChartPanelProps {
    title: string;
    legend?: readonly LegendItem[];
    note?: string;
    xLabel: string;
    yLabel: string;
    children: ReactNode;
}

export const ChartPanel: FC<ChartPanelProps> = ({ title, legend, note, xLabel, yLabel, children }) => (
    <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-3.5 px-[22px] pb-4 pt-[18px]">
        <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium leading-normal">{title}</h3>
            <div className="flex min-h-[18px] flex-wrap items-center gap-x-3.5 gap-y-0.5 text-xs text-muted-foreground">
                {legend?.map((item) => (
                    <span key={item.tone} className="inline-flex items-center gap-1.5">
                        <span className={`h-[7px] w-[7px] rounded-full ${DOT_CLASS[item.tone]}`} />
                        {item.label}
                    </span>
                ))}
                {note && <span>{note}</span>}
            </div>
        </div>
        <div>
            <div className="mb-2.5 flex justify-between gap-4 text-[11px] text-muted-foreground">
                <span className="truncate">{intl.get('home.chart.yAxis', { name: yLabel })}</span>
                <span className="truncate">{intl.get('home.chart.xAxis', { name: xLabel })}</span>
            </div>
            {children}
        </div>
    </div>
);

/** The framed pair used across the start and empty pages: a quiet list beside one chart. */
export const Frame: FC<{ children: ReactNode }> = ({ children }) => (
    <div className="flex flex-wrap overflow-hidden rounded-[10px] border bg-card">{children}</div>
);

export const FRAME_LIST_CLASS = 'flex min-w-0 flex-[1_1_270px] flex-col gap-px border-b p-2 md:border-b-0 md:border-r';

export const frameRowClass = (selected: boolean) =>
    `flex min-h-8 w-full shrink-0 items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-accent/60 focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring ${
        selected ? 'bg-accent text-foreground' : 'text-secondary-foreground'
    }`;
