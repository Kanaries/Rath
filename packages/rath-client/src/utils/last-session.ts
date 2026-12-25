import { PIVOT_KEYS } from '../constants';

export const LAST_SESSION_STORAGE_KEY = 'rath:last-session';

export const RESUMABLE_PAGES = [PIVOT_KEYS.dataSource, PIVOT_KEYS.editor, PIVOT_KEYS.semiAuto, PIVOT_KEYS.megaAuto, PIVOT_KEYS.causal] as const;
export type ResumablePage = typeof RESUMABLE_PAGES[number];

/** Where the user left off, so that the start page can take them back. */
export interface ILastSession {
    datasetId: string;
    page: ResumablePage;
    /** Zero-based index of the open Data Autopilot view, when the dataset has been analyzed. */
    viewIndex?: number;
    viewCount?: number;
}

export function isResumablePage(page: string): page is ResumablePage {
    return (RESUMABLE_PAGES as readonly string[]).includes(page);
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

export function parseLastSession(raw: string | null): ILastSession | null {
    if (!raw) return null;
    try {
        const value = JSON.parse(raw) as Partial<ILastSession> | null;
        if (!value || typeof value.datasetId !== 'string' || typeof value.page !== 'string' || !isResumablePage(value.page)) return null;
        const session: ILastSession = { datasetId: value.datasetId, page: value.page };
        if (isCount(value.viewIndex) && isCount(value.viewCount) && value.viewIndex < value.viewCount) {
            session.viewIndex = value.viewIndex;
            session.viewCount = value.viewCount;
        }
        return session;
    } catch {
        return null;
    }
}

export function readLastSession(): ILastSession | null {
    try {
        return parseLastSession(window.localStorage.getItem(LAST_SESSION_STORAGE_KEY));
    } catch {
        return null;
    }
}

export function writeLastSession(session: ILastSession): void {
    try {
        window.localStorage.setItem(LAST_SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
        // Resuming is a convenience: without storage the start page still lists recent datasets.
    }
}
