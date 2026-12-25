import { useMemo, type FC } from 'react';
import type { IDatasetPreview } from '../../utils/dataset-preview';

/** A dataset's fingerprint for lists. Keeps its space when there is nothing to draw. */
export const DatasetSpark: FC<{ bins?: readonly number[] }> = ({ bins }) => (
    <svg width={56} height={20} viewBox="0 0 56 20" className="shrink-0" aria-hidden>
        {(bins ?? []).map((height, index) => {
            const h = Math.max(1, height * 19);
            return <rect key={index} x={index * 4} y={20 - h} width={3} height={h} className="fill-chart-neutral" />;
        })}
    </svg>
);

const WIDTH = 640;
const HEIGHT = 250;
const PAD = 8;

export const DatasetScatter: FC<{ scatter: NonNullable<IDatasetPreview['scatter']>; label: string }> = ({ scatter, label }) => {
    const path = useMemo(
        () =>
            scatter.points
                .map(([x, y]) => {
                    const cx = (PAD + x * (WIDTH - 2 * PAD)).toFixed(1);
                    const cy = (HEIGHT - PAD - y * (HEIGHT - 2 * PAD)).toFixed(1);
                    return `M${cx} ${cy}m-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`;
                })
                .join(''),
        [scatter]
    );
    const grid = [0, 0.25, 0.5, 0.75, 1].map((ratio) => `M0 ${PAD + ratio * (HEIGHT - 2 * PAD)}H${WIDTH}`).join('');
    return (
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-auto w-full" role="img" aria-label={label}>
            <path d={grid} className="fill-none stroke-border" strokeOpacity={0.7} />
            <path d={path} className="fill-chart-neutral" fillOpacity={0.85} />
        </svg>
    );
};
