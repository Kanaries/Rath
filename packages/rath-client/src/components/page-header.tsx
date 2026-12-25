import type { ReactNode } from 'react';

/** The slim title bar at the top of a page panel. Actions sit on the right. */
export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
    return (
        <header className="flex min-h-[46px] shrink-0 items-center justify-between gap-3 border-b pl-12 pr-2.5 md:pl-[18px]">
            <div className="min-w-0 truncate text-[13px] font-medium">{title}</div>
            {children && <div className="flex shrink-0 items-center gap-1.5">{children}</div>}
        </header>
    );
}

/** Scrolls inside the panel and keeps clear of the copyright line at its bottom edge. */
export function PageBody({ children }: { children: ReactNode }) {
    return (
        <div className="mb-7 min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-10 px-4 pb-6 pt-8 sm:px-6 md:pt-[46px]">{children}</div>
        </div>
    );
}
