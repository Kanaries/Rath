import { useMemo, useState, type FC } from 'react';
import intl from 'react-intl-universal';
import { ChartColumn, ChartColumnBig, ChartLine, ChartScatter } from 'lucide-react';
import { ChartPanel, Frame, FRAME_LIST_CLASS, frameRowClass, ORIGIN_KEYS, SampleChart, type LegendItem } from './chart-figure';
import { DEFAULT_SAMPLE_VIEW, findingOf, layoutSampleView, SAMPLE_VIEWS, type CarField, type SampleView, type Tone } from './sample-views';

const VIEW_ICON = { scatter: ChartScatter, histogram: ChartColumnBig, bar: ChartColumn, line: ChartLine };
const TONES: readonly Tone[] = ['neutral', 'light', 'accent'];

const fieldName = (field: CarField) => intl.get(`home.field.${field}`);
const axisName = (field: CarField) => intl.get(`home.axis.${field}`);
const meanName = (field: CarField) => intl.get('home.sample.mean', { name: fieldName(field) });

function describeView(view: SampleView): { name: string; by: string } {
    if (view.type === 'scatter') {
        const by = [
            view.color === 'origin' && intl.get('home.sample.origin'),
            (view.color === 'year' || view.size === 'year') && intl.get('home.sample.year'),
            (view.size === 'cyl' || view.size === 'hp') && fieldName(view.size),
        ].filter(Boolean);
        return { name: intl.get('home.sample.pair', { x: fieldName(view.x), y: fieldName(view.y) }), by: by.join(intl.get('home.sample.separator')) };
    }
    if (view.type === 'histogram') return { name: intl.get('home.sample.distribution', { name: fieldName(view.x) }), by: '' };
    return { name: meanName(view.y), by: intl.get(view.type === 'bar' ? 'home.sample.origin' : 'home.sample.year') };
}

function phraseFinding(view: SampleView): string {
    const finding = findingOf(view);
    switch (finding.key) {
        case 'together':
            return intl.get('home.finding.together', { x: intl.get(`home.more.${finding.x}`), y: intl.get(`home.more.${finding.y}`) });
        case 'topOrigin':
            return intl.get(`home.finding.top.${finding.field}`, { origin: intl.get(`home.origin.${ORIGIN_KEYS[finding.origin]}`) });
        case 'rise':
        case 'fall':
            return intl.get(`home.finding.${finding.key}`, { name: meanName(finding.field), from: finding.from, to: finding.to });
        default:
            return intl.get(`home.finding.${finding.key}`);
    }
}

function legendOf(view: SampleView): LegendItem[] {
    if (view.type !== 'scatter' || !view.color) return [];
    const labels = view.color === 'origin' ? ORIGIN_KEYS.map((key) => intl.get(`home.origin.${key}`)) : ['1970–1973', '1974–1977', '1978–1982'];
    return labels.map((label, index) => ({ label, tone: TONES[index] }));
}

function axesOf(view: SampleView): { x: string; y: string } {
    if (view.type === 'scatter') return { x: axisName(view.x), y: axisName(view.y) };
    if (view.type === 'histogram') return { x: axisName(view.x), y: intl.get('home.sample.count') };
    return { x: intl.get(view.type === 'bar' ? 'home.sample.origin' : 'home.sample.year'), y: axisName(view.y) };
}

/** All views Data Autopilot finds in the Cars sample, drawn without loading anything. */
const SampleExplorer: FC = () => {
    const [selected, setSelected] = useState(DEFAULT_SAMPLE_VIEW);
    const view = SAMPLE_VIEWS[selected];
    const geometry = useMemo(() => layoutSampleView(view, 640, 290), [view]);
    const title = phraseFinding(view);
    const axes = axesOf(view);

    return (
        <Frame>
            <div
                role="group"
                aria-label={intl.get('home.sample.list')}
                className={`${FRAME_LIST_CLASS} max-h-[216px] overflow-y-auto md:max-h-[396px]`}
            >
                {SAMPLE_VIEWS.map((item, index) => {
                    const Icon = VIEW_ICON[item.type];
                    const { name, by } = describeView(item);
                    return (
                        <button
                            key={index}
                            type="button"
                            aria-pressed={index === selected}
                            className={frameRowClass(index === selected)}
                            onClick={() => setSelected(index)}
                        >
                            <Icon size={14} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden />
                            <span className="min-w-0 flex-1 truncate first-letter:uppercase">{name}</span>
                            <span className="max-w-[45%] shrink-0 truncate text-xs text-muted-foreground">{by}</span>
                        </button>
                    );
                })}
            </div>
            <ChartPanel
                title={title}
                legend={legendOf(view)}
                note={view.type === 'scatter' && view.size ? intl.get(`home.sample.sizeBy.${view.size}`) : undefined}
                xLabel={axes.x}
                yLabel={axes.y}
            >
                <SampleChart geometry={geometry} label={title} />
            </ChartPanel>
        </Frame>
    );
};

export default SampleExplorer;
