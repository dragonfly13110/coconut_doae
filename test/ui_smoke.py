"""Run with python test/ui_smoke.py from the project root (Playwright and Chrome)."""
import json
import mimetypes
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

public = Path('public')
plots = [dict(id=i, province_code='samut_sakhon', full_name=f'ทดสอบ {i}',
              plot_label=f'แปลงที่ {i}', trees_per_rai=25, productive_area_rai=3)
         for i in range(1, 10)]
macro = json.loads(Path('src/macro-baseline.json').read_text(encoding='utf8'))
xml = subprocess.check_output(['node', '--input-type=module', '-e',
    """import {generateChallengeExcelXml} from './src/challenge-export.js';
    process.stdout.write(generateChallengeExcelXml({plots:[{full_name:'รายใหม่ ทดสอบ', total_area_rai:7}]}))"""])
errors = []
writes = []


def serve(route):
    request = route.request
    url = urlsplit(request.url)
    if url.hostname != 'local.test' or (request.resource_type == 'document' and request.frame.parent_frame):
        return route.abort()
    if url.path.startswith('/api/'):
        if request.method != 'GET':
            writes.append(request.post_data_json)
        return route.fulfill(json=dict(user=dict(role='admin', province_label='ทดสอบ'),
            roundDates=[], rounds=[], entries=[], records=macro, plots=plots, plot=plots[0],
            matrixMap={"2_1": 9, "3_12": 4}, december={"1": 2},
            plotSummary=dict(activeTreesCount=3, estimatedPlotYieldPerYear=140),
            cuts=[dict(cut_round=1, cut_date='2027-01-22', total_yield=52, id=1)]))
    path = public / (url.path.strip('/') or 'index.html')
    if not path.is_file():
        return route.abort()
    mime = 'text/javascript' if path.suffix == '.js' else mimetypes.guess_type(str(path))[0]
    route.fulfill(path=path, content_type=mime or 'application/octet-stream')


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for width in (360, 390, 768, 1280, 1440):
        page = browser.new_page(viewport=dict(width=width, height=844))
        page.set_default_timeout(4000)
        page.route('**/*', serve)
        page.on('pageerror', lambda e: errors.append(e.stack))
        page.goto('http://local.test/')
        loc = page.locator
        loc('#entryForm').wait_for()
        writes.clear()
        assert loc('#quality').bounding_box()['width'] >= 42
        save = loc('#entryForm button[type=submit]')
        assert save.bounding_box()['y'] < 844, (width, save.bounding_box())
        loc('#changePinBtn').click()
        loc('#changePinModal').wait_for()
        loc('#btnCloseChangePinModal').click()
        for key, prefix in [('tab', '#appView'), ('chal-tab', '#headerChallengeTabs')]:
            if key == 'chal-tab':
                loc('#btnModeChallenge').click()
            tabs = loc(f'[data-{key}]')
            for i, tab in enumerate(tabs.all()):
                name = tab.get_attribute('data-' + key)
                if width < 1100:
                    loc(prefix + ' .page-menu').select_option(str(i))
                else:
                    tab.click()
                panel = '#' + (name + 'Tab' if key == 'tab' else 'chalTab_' + name)
                loc(panel).wait_for()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), name
                if name == 'farmers':
                    loc('#plotSearch').fill('ทดสอบ 2')
                    loc('#chalFarmersTableBody .actions-cell').wait_for()
                    assert loc('#chalFarmersTableBody tr').count() == 1
                    loc('#plotSearch').clear()
                    assert loc('#chalFarmersTableBody tr').count() == 9
                    assert loc('.farmer-table').evaluate('e=>e.offsetWidth<=e.parentNode.clientWidth+1')
                if name == 'economy':
                    assert loc(panel).evaluate('e=>e.scrollWidth <= e.clientWidth')
                if name == 'forecast':
                    rows = loc('.matrix-row-month')
                    rows.first.wait_for()
                    assert rows.count() == 13
                    assert [r.locator('strong').inner_text() for r in (rows.first, rows.nth(1), rows.last)] == ['ธ.ค. 69', 'ม.ค. 70', 'ธ.ค. 70']
                    assert loc('#decemberCarryTotal').inner_text() == '2 ผล'
                    assert loc('#annualForecastTotal').inner_text() == '13 ผล'
                    assert loc('#chalBottomGrandTotal').inner_text() == '15 ผล'
                    assert not loc('#chalForecastYearSelect').count()
                    loc('#chalViewBtnTimeline').click()
                    cuts = loc('#chalTimelineSchedule tbody tr')
                    assert cuts.count() == 21
                    previous = cuts.first.locator('td').nth(1)
                    assert previous.inner_text() == '11 ธ.ค. 2569'
                    interval = loc('#chalCycleInterval')
                    interval.fill('20')
                    interval.blur()
                    assert previous.inner_text() == '12 ธ.ค. 2569'
                    start = loc('#chalCycleStartDate')
                    start.fill('2027-01-05')
                    start.blur()
                    assert previous.inner_text() == '16 ธ.ค. 2569'
                    start.fill('2027-02-01')
                    start.blur()
                    assert previous.inner_text() == 'ธ.ค. 2569'
                    assert '12 ม.ค. 2570' in loc('.previous-cut').inner_text()
                    assert cuts.last.locator('.timeline-cumul-val').inner_text() == '15'
                    start.fill('2027-01-01')
                    interval.fill('21')
                    interval.blur()
                    assert cuts.first.locator('input').input_value() == '2'
                    assert 'ยกมา' not in cuts.first.inner_text()
                    assert 'ม.ค. 2570' not in cuts.first.inner_text()
                    assert cuts.nth(1).locator('td').nth(1).inner_text() == '1 ม.ค. 2570'
                    assert cuts.nth(2).locator('td').nth(1).inner_text() == '22 ม.ค. 2570'
                    assert cuts.nth(3).locator('td').nth(1).inner_text() == 'ธ.ค. 2570'
                    assert cuts.last.locator('.timeline-cumul-val').inner_text() == '15'
                    cuts.first.locator('input').fill('7')
                    assert loc('#decemberCarryTotal').inner_text() == '7 ผล'
                    assert loc('#annualForecastTotal').inner_text() == '13 ผล'
                    loc('#addDecember').click()
                    cuts.nth(1).locator('input').fill('3')
                    assert cuts.last.locator('.timeline-cumul-val').inner_text() == '23'
                    assert loc('#annualForecastTotal').inner_text() == '13 ผล'
                    cuts.nth(1).locator('input').clear()
                    cuts.first.locator('input').fill('2')
                    loc('#chalViewBtnMatrix').click()
                    loc('#chalTreeTabs button').last.click()
                    assert loc('#chalTreeTabs').evaluate('e=>e.scrollWidth <= e.clientWidth+1')
                if name == 'board2d':
                    loc('[data-board-status="incomplete"]').click()
                    if width <= 768:
                        assert loc('#btnBoardViewCards').evaluate("e=>e.classList.contains('active')")
                if name == 'harvest':
                    loc('#chalCutTotalYield').fill('120')
                    loc('#chalCutPrice').fill('10')
                    assert '1200' in loc('#chalCutEstRevenue').input_value().replace(',', '')
                if name == 'macro':
                    loc('#chalMacroProvSelect').select_option('ratchaburi')
                    loc('#macroSort').select_option('total_yield_fruit')
                    rows = loc('#chalMacroTableBody tr:not(.macro-total-row) td:nth-child(4)').all_text_contents()
                    vals = [int(v.replace(',', '')) for v in rows]
                    assert len(vals) == 10 and vals == sorted(vals, reverse=True), vals
                if panel == '#chalTab_dashboard':
                    loc('#compareBars progress').last.wait_for()
                    assert '52' in loc('#compareBars').inner_text()
                    loc('#compareYear').select_option('2569')
                    loc('#compareBars progress').wait_for()
                    assert '52' not in loc('#compareBars').inner_text()
                if name == 'io':
                    file = loc('#chalExcelFileInput')
                    file.set_input_files(dict(name='invalid.xls', mimeType='text/xml', buffer=b'bad'))
                    page.wait_for_function("document.querySelector('#chalImportStatus').textContent.length > 0")
                    assert loc('#reviewPlot').is_hidden()
                    file.set_input_files(dict(name='test.xls', mimeType='text/xml', buffer=xml))
                    loc('#reviewPlot').click()
                    assert loc('#chalPlotTotalArea').input_value() == '7'
                    assert not writes
                    loc('#chalPlotProvince').select_option('samut_sakhon')
                    loc('#chalPlotDistrict').select_option(index=1)
                    loc('#chalPlotLabel').fill('แปลงใหม่')
                    loc('#chalPlotSubmitBtn').click()
                    loc('#chalPlotModal').wait_for(state='hidden')
                    assert len(writes) == 1 and writes[0]['full_name'] == 'รายใหม่ ทดสอบ'
            loc('#btnFooterOpenKnowledge').click()
            loc('#knowledgeTab' if key == 'tab' else '#chalTab_knowledge').wait_for()
        assert not errors, errors
        print(width, 'passed')
        page.close()
    browser.close()
