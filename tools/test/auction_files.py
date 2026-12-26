#!/usr/bin/env python3
"""Reads the files the auction room hands out the way the programs people open them in do (check_auction_files.js and
check_auction_roundtrip.js write them): Python's csv and openpyxl, and LibreOffice without its window when it's installed.

    python3 tools/test/auction_files.py <folder>                    the CSV files and the copies, against truth.json
    python3 tools/test/auction_files.py <folder> --book a.xlsx ...  the .xlsx files: types, formats, the same in LibreOffice"""
import csv
import datetime as dt
import glob
import io
import json
import os
import shutil
import subprocess
import sys

import openpyxl

n = bad = 0


def ok(c, what, *got):
    global n, bad
    n += 1
    if not c:
        bad += 1
        print('  ✗ ' + what, *[repr(g)[:400] for g in got])


def office(files, out, sep):
    """as LibreOffice reads them, with "detect special numbers" on: what Excel does with every CSV. {file: rows}, or None without it"""
    exe = shutil.which('soffice') or shutil.which('libreoffice')
    if not exe:
        return None
    prof = os.path.join(out, 'profile-%d' % sep)
    subprocess.run([exe, '-env:UserInstallation=file://' + prof, '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML'] +
                   (['--infilter=CSV:%d,34,76,1,,0,false,true' % sep] if sep else []) + ['--outdir', out] + files, capture_output=True, timeout=120)
    got = {}
    for f in files:
        x = os.path.join(out, os.path.splitext(os.path.basename(f))[0] + '.xlsx')
        ok(os.path.exists(x), 'LibreOffice opens ' + os.path.basename(f))
        if os.path.exists(x):
            got[os.path.basename(f)] = x
    return got


def grid(x, formulas=False):
    ws = openpyxl.load_workbook(x).active
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    ok(not any(c.data_type == 'f' for r in ws.iter_rows() for c in r), os.path.basename(x) + ': no cell became a formula')
    return rows


def table(rows):
    head = [str(h) for h in rows[0]]
    return head, [dict(zip(head, r)) for r in rows[1:]]


def num(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool)


bare = lambda x: str(x or '').lstrip("'").replace('\n', ' ').replace('\t', ' ')     # (a name that starts like a formula has a ' in front)
cents = lambda x: round(float(x) * 100)
utc = lambda ms: dt.datetime.fromtimestamp(ms // 60000 * 60, dt.timezone.utc).replace(tzinfo=None)


def check(files, T, how):
    """files: {name: rows}, typed (LibreOffice) or as text (csv)"""
    typed, season = how == 'LibreOffice', lambda k: '%d-%02d' % (T['y0'] + k, (T['y0'] + k + 1) % 100)
    isnum = num if typed else (lambda x: x != '' and num(float(x)))
    y = lambda x: int(x) if typed or x else 0
    for f, rows in files.items():
        ok(len({len(r) for r in rows}) == 1, '%s, %s: every row has as many cells as the heading' % (how, f), {len(r) for r in rows})
    # ---- the results
    head, R = table(files['results.csv'])
    ok(head[:10] == ['Sale', 'Player', 'Pos', 'NHL team', 'Fantasy team', 'Winning bid ($M)', 'Hometown discount', 'Pays ($M)', 'Contract', 'Years'], how + ', results: the columns', head)
    ok(len(R) == len(T['sales']), how + ', results: a row for each sale', len(R))
    for r, s in zip(R, T['sales']):
        ok(bare(r['Player']) == bare(s['n']) and bare(r['Fantasy team']) == bare(s['team']) and isnum(r['Winning bid ($M)']) and isnum(r['Pays ($M)']) and cents(r['Winning bid ($M)']) == s['bid'] and
           cents(r['Pays ($M)']) == s['pay'] and y(r['Years']) == s['y'] and r['First season'] == season(0) and r['Last season'] == season(s['y'] - 1) and bool(r['Hometown discount']) == (s['bid'] != s['pay']) and bare(r['Traded to'] or '') == bare(s['to']), how + ', results: ' + s['n'], r)
        ok(r['Sold at (UTC)'] == utc(s['at']) if typed else r['Sold at (UTC)'] == utc(s['at']).strftime('%Y-%m-%d %H:%M'), how + ', results: when ' + s['n'] + ' was sold is a date', r['Sold at (UTC)'], utc(s['at']))
    # ---- the contract sheet's rows, and the ones to paste
    heads = []
    for f, want in (('contract-sheet-rows.csv', T['sales']), ('sheet.tsv', T['sales']), ('kept.tsv', T['kept'])):
        head, R = table(files[f])
        heads.append(head)
        ok(head[:10] == ['Player', 'Team', 'Position', 'GM', 'Age', 'Salary', 'Contract', 'Contract Signed', 'Term Length', '%02d Offseason Action Required' % ((T['y0'] + 1) % 100)] and
           head[10:] == [season(k) for k in range(-1, 7)], '%s, %s: the league sheet\'s columns' % (how, f), head)
        ok(len(R) == len(want), '%s, %s: a row for each contract' % (how, f), len(R))
        for r, s in zip(R, want):
            yrs = [r[season(k)] for k in range(7)]
            ok(bare(r['Player']) == bare(s['n']) and r['GM'] == s['t'] and r['Position'] in 'FDG' and isnum(r['Salary']) and float(r['Salary']) == s['pay'] * 10000 and y(r['Contract Signed']) == T['y0'] and y(r['Term Length']) == s['y'] and
               all(isnum(v) and cents(v) == s['pay'] for v in yrs[:s['y']]) and yrs[s['y']] == 'UFA | BID' and not any(yrs[s['y'] + 1:]), '%s, %s: %s' % (how, f, s['n']), r)
    # ---- the contract calls, as a file and as a copy
    for f in ('contract-calls.csv', 'calls.tsv'):
        head, R = table(files[f])
        ok(head[:4] + head[6:7] == ['Player', 'Team', 'Position', 'GM', 'Contract'] and len(R) == T['calls'], '%s, %s: the columns, and a row for each call' % (how, f), head)
        K = [r for r in R if r['Decision'] == 'Resign']
        ok([(bare(r['Player']), r['GM'], y(r['Years']), cents(r['New Salary ($M)'])) for r in K] == [(bare(s['n']), s['by'], s['y'], s['pay']) for s in T['kept']], '%s, %s: the ones kept' % (how, f))
        ok(all(isnum(r['Salary ($M)']) and isnum(r['2-Yr']) for r in R), '%s, %s: money is numbers' % (how, f))
    # ---- the history
    head, R = table(files['history.csv'])
    ok(len(R) == T['log'] and [y(r['#']) for r in R] == sorted(y(r['#']) for r in R), how + ', history: a row for every move', len(R))
    ok(all(isinstance(r['Time (UTC)'], dt.datetime) if typed else dt.datetime.strptime(r['Time (UTC)'], '%Y-%m-%d %H:%M:%S') for r in R), how + ', history: times are dates')
    ok(all(r['Amount ($M)'] in (None, '') or isnum(r['Amount ($M)']) for r in R) and all(str(r['What'])[0].isupper() for r in R), how + ', history: amounts are numbers, and what happened is in words', sorted({str(r['What']) for r in R}))
    # (what a sale taken back or corrected leaves standing is what the results say)
    live = {}
    for r in R:
        p = bare(r['Player'])
        if r['What'] == 'Sold':
            live[p] = cents(r['Amount ($M)'])
        elif r['What'] in ('Sale given back', 'Sale corrected'):
            live.pop(p, None)
    ok(live == {bare(s['n']): s['bid'] for s in T['sales']}, how + ', history: the sales that stand are the results')
    # ---- every file adds up to the room's own money, team by team
    for t in T['teams']:
        a = [r for r in table(files['results.csv'])[1] if bare(r['Traded to'] or r['Fantasy team']) == bare(t['name'])]
        b = [r for r in table(files['contract-sheet-rows.csv'])[1] if r['GM'] == t['t']]
        ok([len(a), sum(cents(r['Pays ($M)']) for r in a)] == [t['won'], t['paid']] == [len(b), sum(cents(r[season(0)]) for r in b)] and sum(float(r['Salary']) for r in b) == t['paid'] * 10000, how + ': ' + t['name'] + '\'s players from the auction add up to the room\'s', len(a), t)
    for b in T['bad']:
        ok(b in live or all(bare(b) != bare(r['Player']) for r in table(files['results.csv'])[1]), how + ': a sale given back is in no file', b)


def folder(d):
    T = json.load(open(os.path.join(d, 'truth.json'), encoding='utf-8'))
    C, V = sorted(glob.glob(os.path.join(d, '*.csv'))), sorted(glob.glob(os.path.join(d, '*.tsv')))
    raw = {os.path.basename(f): open(f, encoding='utf-8', newline='').read() for f in C + V}
    ok(all(x.startswith('\ufeff') for f, x in raw.items() if f.endswith('.csv')), 'a CSV with accents says it is UTF-8 (Excel needs it)')
    ok(not any(x.count('\ufeff') for f, x in raw.items() if f.endswith('.tsv')), 'a copy has no such mark')
    check({f: list(csv.reader(io.StringIO(x.lstrip('\ufeff'), newline=''), delimiter=',' if f.endswith('.csv') else '\t')) for f, x in raw.items()}, T, 'as text')
    a, b = office(C, os.path.join(d, 'lo'), 44), office(V, os.path.join(d, 'lo'), 9)
    if a is None:
        print('  (LibreOffice isn\'t installed here: read as text only)')
        return
    a.update(b)
    check({f: grid(x) for f, x in a.items()}, T, 'LibreOffice')


def book(f, d):
    """an .xlsx the room made: text is text, money has its look, and LibreOffice has the same cells"""
    nm = os.path.basename(f)
    wb = openpyxl.load_workbook(f)
    for ws in wb:
        cells = [c for r in ws.iter_rows() for c in r if c.value is not None]
        ok(not any(c.data_type == 'f' for c in cells), '%s, %s: no formulas' % (nm, ws.title))
        ok(not any(isinstance(c.value, str) and c.value.replace('.', '', 1).isdigit() for c in cells), '%s, %s: no number is kept as text' % (nm, ws.title))
        ok(not any(isinstance(c.value, float) and c.value != c.value for c in cells), '%s, %s: every number is one' % (nm, ws.title))
    ws = wb.worksheets[0]
    head = [c.value for c in ws[1]]
    i, j = head.index('Salary'), head.index('Term Length')
    ok(all(isinstance(r[i].value, int) and '$' in r[i].number_format for r in ws.iter_rows(min_row=2)), nm + ': salaries are whole dollars and look like it')
    ok(all(r[j].value is None or isinstance(r[j].value, int) for r in ws.iter_rows(min_row=2)), nm + ': years are numbers')
    # the players won here, team by team, against the room's Teams & cap page (check_auction_roundtrip.js reads it off the screen)
    if os.path.exists(os.path.join(d, 'page.json')):
        P = json.load(open(os.path.join(d, 'page.json'), encoding='utf-8'))
        rows = [dict(zip(head, r)) for r in ws.iter_rows(min_row=2, values_only=True)]
        for t in P['teams']:
            mine = [r for r in rows if r['GM'] == t['t'] and r['Contract'] == 'BID' and r['Contract Signed'] == P['y0']]
            ok([len(mine), sum(r['Salary'] for r in mine)] == [t['won'], t['paid'] * 10000], '%s: the players %s won, as on the Teams & cap page' % (nm, t['name']), [len(mine), sum(r['Salary'] for r in mine)], t)
    out = os.path.join(d, 'lo')
    a = office([f], out, 0)
    if a:
        lo = openpyxl.load_workbook(a[nm])
        for ws in wb:
            v = lambda s: [[None if c == '' else c for c in r] for r in s.iter_rows(values_only=True)]
            ok(v(ws) == v(lo[ws.title]), '%s, %s: LibreOffice has the same cells' % (nm, ws.title))


if __name__ == '__main__':
    d = sys.argv[1]
    os.makedirs(os.path.join(d, 'lo'), exist_ok=True)
    if '--book' in sys.argv:
        for f in sys.argv[sys.argv.index('--book') + 1:]:
            book(f, d)
    else:
        folder(d)
    print(('❌' if bad else '✅') + ' read back: %d checks, %d failed' % (n, bad))
    sys.exit(1 if bad else 0)
