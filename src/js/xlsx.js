/* xlsx.js - the Excel export. Built with ExcelJS, which writes real cell
 * styles: fills, borders, fonts, widths, a frozen header, RTL sheets and
 * number formats. The palette is read from tokens.css, so the sheet carries
 * the same colours as the app instead of a second hard-coded set. */
(function (H) {
  'use strict';

  var F = H.format;

  function argb(hex) {
    var value = String(hex || '').trim().replace('#', '');
    if (value.length === 3) {
      value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    }
    if (value.length !== 6) { return 'FF000000'; }
    return ('FF' + value).toUpperCase();
  }

  // Reads the live design tokens, so the workbook cannot drift from the UI.
  function paletteFromCSS(doc) {
    var style = (doc || document).defaultView.getComputedStyle((doc || document).documentElement);
    function token(name) { return style.getPropertyValue(name) || ''; }
    return {
      accent: argb(token('--accent')),
      accentSoft: argb(token('--accent-soft')),
      onAccent: argb(token('--on-accent')),
      text: argb(token('--text')),
      muted: argb(token('--text-muted')),
      line: argb(token('--line')),
      lineStrong: argb(token('--line-strong')),
      raised: argb(token('--surface-raised'))
    };
  }

  var FONT = 'Arial';

  function thinBorder(color) {
    var side = { style: 'thin', color: { argb: color } };
    return { top: side, left: side, bottom: side, right: side };
  }

  function styleTitle(ws, range, text, palette) {
    ws.mergeCells(range);
    var cell = ws.getCell(range.split(':')[0]);
    cell.value = text;
    cell.font = { name: FONT, size: 14, bold: true, color: { argb: palette.text } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', readingOrder: 'rtl' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.accentSoft } };
  }

  function styleSubtitle(ws, range, text, palette) {
    ws.mergeCells(range);
    var cell = ws.getCell(range.split(':')[0]);
    cell.value = text;
    cell.font = { name: FONT, size: 10, color: { argb: palette.muted } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', readingOrder: 'rtl' };
  }

  function styleHeaderRow(ws, rowNumber, count, palette) {
    var row = ws.getRow(rowNumber);
    for (var c = 1; c <= count; c += 1) {
      var cell = row.getCell(c);
      cell.font = { name: FONT, size: 11, bold: true, color: { argb: palette.onAccent } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', readingOrder: 'rtl', wrapText: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.accent } };
      cell.border = thinBorder(palette.lineStrong);
    }
    row.height = 26;
  }

  function styleDataRow(ws, rowNumber, count, palette, alignments) {
    var row = ws.getRow(rowNumber);
    for (var c = 1; c <= count; c += 1) {
      var cell = row.getCell(c);
      cell.font = { name: FONT, size: 11, color: { argb: palette.text } };
      cell.border = thinBorder(palette.line);
      cell.alignment = {
        horizontal: alignments[c - 1] || 'right',
        vertical: 'middle',
        readingOrder: 'rtl',
        wrapText: true
      };
    }
    row.height = 20;
  }

  function styleTotalRow(ws, rowNumber, count, palette) {
    var row = ws.getRow(rowNumber);
    for (var c = 1; c <= count; c += 1) {
      var cell = row.getCell(c);
      cell.font = { name: FONT, size: 11, bold: true, color: { argb: palette.text } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: palette.raised } };
      cell.border = thinBorder(palette.lineStrong);
      cell.alignment = { horizontal: 'right', vertical: 'middle', readingOrder: 'rtl' };
    }
    row.height = 22;
  }

  function pageSetup(ws) {
    ws.pageSetup.paperSize = 9;
    ws.pageSetup.orientation = 'landscape';
    ws.pageSetup.fitToPage = true;
    ws.pageSetup.fitToWidth = 1;
    ws.pageSetup.fitToHeight = 0;
    ws.pageSetup.horizontalCentered = true;
    ws.pageSetup.margins = { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 };
    ws.headerFooter.oddFooter = '&Cصفحة &P من &N';
  }

  /* rows: [{date, plate, type, qty, notes}]
   * byVehicle: [{label, capacity, count, qty}]
   * bySupplyType: [{label, count, qty}]
   * totals: {count, qty}
   * period: {from, to} (ISO) or null for all data */
  function build(ExcelJS, model, palette) {
    var wb = new ExcelJS.Workbook();
    wb.creator = 'حمولة';
    wb.lastModifiedBy = 'حمولة';
    wb.created = new Date();

    var period = model.period && model.period.from
      ? 'من ' + F.formatDate(model.period.from) + ' إلى ' + F.formatDate(model.period.to)
      : 'كل البيانات';
    var stamp = 'تاريخ التصدير: ' + F.formatDate(F.todayISO());

    /* ---------------------------------------------------------- التكعيبات */
    var ws = wb.addWorksheet('التكعيبات', {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 3 }],
      properties: { defaultRowHeight: 20 }
    });
    ws.columns = [
      { key: 'date', width: 14 },
      { key: 'plate', width: 24 },
      { key: 'type', width: 22 },
      { key: 'qty', width: 16 },
      { key: 'notes', width: 36 }
    ];
    styleTitle(ws, 'A1:E1', 'حمولة | سجل التكعيبات', palette);
    styleSubtitle(ws, 'A2:E2', period + '   ' + stamp, palette);
    ws.getRow(1).height = 30;
    ws.getRow(2).height = 20;
    ws.getRow(3).values = ['التاريخ', 'العربية', 'نوع التوريد', 'الكمية (م³)', 'ملاحظات'];
    styleHeaderRow(ws, 3, 5, palette);

    model.rows.forEach(function (row, index) {
      var r = 4 + index;
      ws.getRow(r).values = [F.formatDate(row.date), row.plate, row.type, row.qty / 1000, row.notes || ''];
      styleDataRow(ws, r, 5, palette, ['center', 'right', 'right', 'right', 'right']);
      ws.getRow(r).getCell(4).numFmt = '0.###';
    });

    var totalRow = 4 + model.rows.length;
    ws.mergeCells('A' + totalRow + ':C' + totalRow);
    ws.getRow(totalRow).getCell(1).value = 'الإجمالي: ' + model.totals.count + ' تكعيبة';
    ws.getRow(totalRow).getCell(4).value = model.totals.qty / 1000;
    ws.getRow(totalRow).getCell(4).numFmt = '0.###';
    styleTotalRow(ws, totalRow, 5, palette);
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + model.rows.length, column: 5 } };
    pageSetup(ws);

    /* -------------------------------------------------------- حسب العربية */
    var wv = wb.addWorksheet('حسب العربية', {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 3 }]
    });
    wv.columns = [
      { key: 'label', width: 26 },
      { key: 'capacity', width: 16 },
      { key: 'count', width: 16 },
      { key: 'qty', width: 20 }
    ];
    styleTitle(wv, 'A1:D1', 'حمولة | التكعيبات حسب العربية', palette);
    styleSubtitle(wv, 'A2:D2', period + '   ' + stamp, palette);
    wv.getRow(1).height = 30;
    wv.getRow(2).height = 20;
    wv.getRow(3).values = ['العربية', 'السعة (م³)', 'عدد التكعيبات', 'إجمالي الكمية (م³)'];
    styleHeaderRow(wv, 3, 4, palette);
    model.byVehicle.forEach(function (row, index) {
      var r = 4 + index;
      wv.getRow(r).values = [row.label, row.capacity ? row.capacity / 1000 : '', row.count, row.qty / 1000];
      styleDataRow(wv, r, 4, palette, ['right', 'right', 'center', 'right']);
      wv.getRow(r).getCell(2).numFmt = '0.###';
      wv.getRow(r).getCell(4).numFmt = '0.###';
    });
    var vTotal = 4 + model.byVehicle.length;
    wv.mergeCells('A' + vTotal + ':B' + vTotal);
    wv.getRow(vTotal).getCell(1).value = 'الإجمالي';
    wv.getRow(vTotal).getCell(3).value = model.totals.count;
    wv.getRow(vTotal).getCell(4).value = model.totals.qty / 1000;
    wv.getRow(vTotal).getCell(4).numFmt = '0.###';
    styleTotalRow(wv, vTotal, 4, palette);
    pageSetup(wv);

    /* --------------------------------------------------- حسب نوع التوريد */
    var wt = wb.addWorksheet('حسب نوع التوريد', {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 3 }]
    });
    wt.columns = [
      { key: 'label', width: 28 },
      { key: 'count', width: 16 },
      { key: 'qty', width: 20 }
    ];
    styleTitle(wt, 'A1:C1', 'حمولة | التكعيبات حسب نوع التوريد', palette);
    styleSubtitle(wt, 'A2:C2', period + '   ' + stamp, palette);
    wt.getRow(1).height = 30;
    wt.getRow(2).height = 20;
    wt.getRow(3).values = ['نوع التوريد', 'عدد التكعيبات', 'إجمالي الكمية (م³)'];
    styleHeaderRow(wt, 3, 3, palette);
    model.bySupplyType.forEach(function (row, index) {
      var r = 4 + index;
      wt.getRow(r).values = [row.label, row.count, row.qty / 1000];
      styleDataRow(wt, r, 3, palette, ['right', 'center', 'right']);
      wt.getRow(r).getCell(3).numFmt = '0.###';
    });
    var tTotal = 4 + model.bySupplyType.length;
    wt.getRow(tTotal).getCell(1).value = 'الإجمالي';
    wt.getRow(tTotal).getCell(2).value = model.totals.count;
    wt.getRow(tTotal).getCell(3).value = model.totals.qty / 1000;
    wt.getRow(tTotal).getCell(3).numFmt = '0.###';
    styleTotalRow(wt, tTotal, 3, palette);
    pageSetup(wt);

    return wb;
  }

  // ISO order in the name so a folder of exports sorts by date. With a period
  // the two ends are in the name, which is what management asks for.
  function fileName(prefix, from, to) {
    if (from && to) { return prefix + '-' + from + '_' + to + '.xlsx'; }
    return prefix + '-' + F.todayISO() + '.xlsx';
  }

  H.xlsx = {
    argb: argb,
    paletteFromCSS: paletteFromCSS,
    build: build,
    fileName: fileName
  };
})(window.H = window.H || {});
