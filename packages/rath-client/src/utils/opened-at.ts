const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** "Today 14:20", "Yesterday", "Dec 18" or, for other years, "Dec 18, 2025". */
export function formatOpenedAt(time: number, locale: string, labels: { today: string; yesterday: string }, now: Date = new Date()): string {
    const date = new Date(time);
    if (isSameDay(date, now)) {
        return `${labels.today} ${date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })}`;
    }
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (isSameDay(date, yesterday)) return labels.yesterday;
    return date.toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
        ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    });
}
