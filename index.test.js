const assert = require('node:assert/strict');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');
const Scrapper = require('./index');

test('emulates a phone and collects links without reaching live websites', async (t) => {
    const dir = await mkdtemp(join(tmpdir(), 'puppeteer-example-'));
    const cwd = process.cwd();
    const scrapper = new Scrapper();
    t.after(async () => {
        process.chdir(cwd);
        await rm(dir, { recursive: true, force: true });
    });
    process.chdir(dir);
    await scrapper.spawn();
    t.after(() => scrapper.kill());

    const newPage = scrapper._browser.newPage.bind(scrapper._browser);
    const pages = [];
    t.mock.method(scrapper._browser, 'newPage', async () => {
        const page = await newPage();
        pages.push(page);
        await page.setRequestInterception(true);
        page.on('request', request => request.respond({
            status: 200,
            contentType: 'text/html',
            body: '<title>Fixture</title><textarea name="q"></textarea><div class="title"><a href="/news">Story</a></div>',
        }));
        return page;
    });
    const output = t.mock.method(console, 'log', () => {});

    await scrapper.getPageTitle();
    await scrapper.controlMobileKeyboard();
    await scrapper.scrapLinks();

    assert.equal(output.mock.calls[0].arguments[0], 'Fixture');
    assert.equal(pages[1].viewport().isMobile, true);
    assert.equal(await pages[1].$eval('[name="q"]', field => field.value), 'i am typing using puppeteer !');
    assert.equal((await readFile('keyboard.png')).subarray(1, 4).toString(), 'PNG');
    assert.deepEqual(output.mock.calls[1].arguments[0], ['https://sparktoro.com/news']);
});
