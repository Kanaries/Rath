import { useCallback, useRef, useState, type DragEvent, type FC } from 'react';
import intl from 'react-intl-universal';
import { Database, FileUp, Link, Table } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { IDataSourceType } from '../../global';
import { cn } from '../../utils/cn';

interface ImportBoxProps {
    onFile: (file: File) => void;
    onSource: (source: IDataSourceType) => void;
}

const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes('Files');

/** One box for every way to bring data in: drop or pick a file, or connect a source. */
const ImportBox: FC<ImportBoxProps> = ({ onFile, onSource }) => {
    const inputRef = useRef<HTMLInputElement>(null);
    // dragenter and dragleave also fire for children, so count them instead of toggling.
    const depthRef = useRef(0);
    const [dragging, setDragging] = useState(false);

    const endDrag = useCallback(() => {
        depthRef.current = 0;
        setDragging(false);
    }, []);

    const sources = [
        { key: IDataSourceType.DATABASE, icon: Database, label: intl.get(`dataSource.importData.type.${IDataSourceType.DATABASE}`) },
        { key: IDataSourceType.AIRTABLE, icon: Table, label: 'Airtable' },
        { key: IDataSourceType.RESTFUL, icon: Link, label: intl.get('home.import.url') },
    ];

    return (
        <div>
            <div
                data-testid="import-box"
                className={cn('overflow-hidden rounded-[10px] border bg-card transition-colors', dragging && 'border-ring bg-accent/60')}
                onDragEnter={(event) => {
                    if (!hasFiles(event)) return;
                    event.preventDefault();
                    depthRef.current += 1;
                    setDragging(true);
                }}
                onDragOver={(event) => {
                    if (!hasFiles(event)) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                }}
                onDragLeave={() => {
                    depthRef.current = Math.max(0, depthRef.current - 1);
                    if (depthRef.current === 0) setDragging(false);
                }}
                onDrop={(event) => {
                    if (!hasFiles(event)) return;
                    event.preventDefault();
                    endDrag();
                    const [file] = Array.from(event.dataTransfer.files);
                    if (file) onFile(file);
                }}
            >
                <div className="flex min-h-[72px] items-center gap-3 px-[18px] py-4 text-sm text-muted-foreground">
                    <FileUp size={18} strokeWidth={1.75} className="shrink-0" aria-hidden />
                    <span>{intl.get(dragging ? 'home.import.release' : 'home.import.drop')}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5">
                    <div className="flex flex-wrap gap-0.5">
                        {sources.map(({ key, icon: Icon, label }) => (
                            <Button
                                key={key}
                                type="button"
                                variant="ghost"
                                className="gap-1.5 px-2.5 text-[13px] text-muted-foreground"
                                onClick={() => onSource(key)}
                            >
                                <Icon size={15} strokeWidth={1.75} aria-hidden />
                                {label}
                            </Button>
                        ))}
                    </div>
                    <input
                        ref={inputRef}
                        type="file"
                        className="hidden"
                        aria-label={intl.get('home.import.choose')}
                        onChange={(event) => {
                            const [file] = Array.from(event.target.files ?? []);
                            event.target.value = '';
                            if (file) onFile(file);
                        }}
                    />
                    <Button type="button" className="text-[13px]" onClick={() => inputRef.current?.click()}>
                        {intl.get('home.import.choose')}
                    </Button>
                </div>
            </div>
            <p className="mt-2.5 text-xs text-muted-foreground">{intl.get('home.import.local')}</p>
        </div>
    );
};

export default ImportBox;
