import { expect, test, type Page } from '@playwright/test';

const autopilotViews = (page: Page) => page.getByText('36', { exact: true });

test.beforeEach(async ({ page }) => {
    await page.route('**/_vercel/insights/script.js', (route) => route.fulfill({ status: 204, contentType: 'text/javascript', body: '' }));
});

test('the sample on the start page can be browsed and opened', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const views = page.getByRole('group', { name: 'All views in the sample' }).getByRole('button');
    await views.nth(18).click();
    await expect(views.nth(18)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Average mileage rose from 17.7 to 31.0 between 1970 and 1982' })).toBeVisible();

    await page.getByRole('button', { name: 'Open sample' }).click();
    await expect(autopilotViews(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Current dataset: Cars' })).toBeVisible();
});

test('analysis pages explain themselves until there is data', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    for (const [name, title] of [
        ['Data Autopilot', 'Data Autopilot finds the charts worth a look'],
        ['Data Copilot', 'Pick a measure and see what relates to it'],
        ['Exploration', 'Drag fields to build the chart you have in mind'],
        ['Causal', 'Go beyond correlation to possible causes'],
        ['DataSource', 'Import a dataset first'],
    ]) {
        await page.getByRole('button', { name, exact: true }).click();
        await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }

    await page.getByRole('button', { name: 'Data Copilot', exact: true }).click();
    await page.getByRole('button', { name: 'Try the Cars sample' }).click();
    await expect(page.getByRole('heading', { name: 'Associated Patterns' })).toBeVisible();
});

test('a chosen file is previewed, loaded and offered again after a reload', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const rows = Array.from({ length: 120 }, (_, i) => `${['North', 'South'][i % 2]},${100 + i * 3 + ((i * 37) % 190)},${60 + i * 2}`);
    await page.locator('input[type="file"]').setInputFiles({
        name: 'sales.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(['region,sales,cost', ...rows].join('\n')),
    });
    await page.getByRole('button', { name: 'Load Data' }).click();
    await expect(page.getByText(/× 120 rows/)).toBeVisible();

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: 'Pick up where you left off' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'sales.csv' })).toBeVisible();
    await expect(page.getByText('120 rows, 3 columns')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText(/× 120 rows/)).toBeVisible();
});

test('continuing returns to the Data Autopilot view that was open', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Open sample' }).click();
    await expect(autopilotViews(page)).toBeVisible();
    await page.getByText('4', { exact: true }).first().click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('rath:last-session') ?? '{}').viewIndex)).toBe(3);

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('View 4 of 36')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(autopilotViews(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('rath:last-session') ?? '{}').viewIndex)).toBe(3);
});
