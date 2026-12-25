import { useMemo, useState, type FC } from 'react';
import intl from 'react-intl-universal';
import { ChartPanel, Frame, FRAME_LIST_CLASS, frameRowClass, ORIGIN_KEYS, SampleChart } from './chart-figure';
import { correlationOf, layoutSampleView, type CarField, type Tone } from './sample-views';

const TONES: readonly Tone[] = ['neutral', 'light', 'accent'];
const RELATED = (['wt', 'disp', 'hp', 'cyl', 'acc'] as CarField[])
    .map((field) => ({ field, strength: Math.abs(correlationOf(field, 'mpg')) }))
    .sort((a, b) => b.strength - a.strength);

/** What Data Copilot answers for one measure, shown on the Cars sample. */
const SampleRelations: FC = () => {
    const [selected, setSelected] = useState(0);
    const { field } = RELATED[selected];
    const geometry = useMemo(() => layoutSampleView({ type: 'scatter', x: field, y: 'mpg', color: 'origin' }, 640, 320), [field]);
    const title = intl.get(`home.relation.${field}`);

    return (
        <Frame>
            <div className={FRAME_LIST_CLASS}>
                <div className="flex justify-between px-2 pb-2 pt-1.5 text-xs text-muted-foreground" aria-hidden>
                    <span>{intl.get('common.field')}</span>
                    <span>{intl.get('home.relation.strength')}</span>
                </div>
                {RELATED.map((item, index) => (
                    <button
                        key={item.field}
                        type="button"
                        aria-pressed={index === selected}
                        className={frameRowClass(index === selected)}
                        onClick={() => setSelected(index)}
                    >
                        <span className="w-[42%] shrink-0 truncate first-letter:uppercase">{intl.get(`home.field.${item.field}`)}</span>
                        <span className="h-[3px] flex-1 rounded-full bg-border" aria-hidden>
                            <span
                                className={`block h-full rounded-full ${index === selected ? 'bg-chart-accent' : 'bg-chart-neutral'}`}
                                style={{ width: `${item.strength * 100}%` }}
                            />
                        </span>
                        <span className="w-8 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{item.strength.toFixed(2)}</span>
                    </button>
                ))}
            </div>
            <ChartPanel
                title={title}
                legend={ORIGIN_KEYS.map((key, index) => ({ label: intl.get(`home.origin.${key}`), tone: TONES[index] }))}
                xLabel={intl.get(`home.axis.${field}`)}
                yLabel={intl.get('home.axis.mpg')}
            >
                <SampleChart geometry={geometry} label={title} />
            </ChartPanel>
        </Frame>
    );
};

export default SampleRelations;
