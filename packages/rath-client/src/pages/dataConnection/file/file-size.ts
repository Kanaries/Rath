export const MAX_UPLOAD_SIZE = 1024 * 1024 * 128;

/** CSV files are read as a stream and can be sampled, so only the other formats have a limit. */
export function isFileTooLarge(file: Pick<File, 'name' | 'size'>): boolean {
    return !file.name.toLowerCase().endsWith('.csv') && file.size > MAX_UPLOAD_SIZE;
}
