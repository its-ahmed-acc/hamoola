/* format.js - numbers, quantities and dates. The only place that knows how a
 * quantity or a date is written. Quantities are integers in thousandths of a
 * cubic metre, so a total can never drift by a rounding error. */
(function (H) {
  'use strict';

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  var WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

  function toLatinDigits(value) {
    return String(value == null ? '' : value)
      .replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String(FA_DIGITS.indexOf(d)); });
  }

  function collapse(value) {
    return String(value == null ? '' : value).replace(/[\s\u00a0]+/g, ' ').trim();
  }

  /* ------------------------------------------------------------ quantities */

  // Parses "12", "12.5", "12,25", "١٢٫٥". Returns {ok, value} in thousandths.
  function parseQty(input) {
    var raw = collapse(toLatinDigits(input)).replace(/[٫،]/g, '.');
    if (raw === '') { return { ok: false, code: 'empty' }; }
    // "1,234" is a thousands separator, "12,5" is a decimal comma.
    if (/^\d{1,3}(,\d{3})+$/.test(raw)) {
      raw = raw.replace(/,/g, '');
    } else {
      raw = raw.replace(',', '.');
    }
    if (!/^\d+(?:\.\d{1,3})?$/.test(raw)) { return { ok: false, code: 'format' }; }
    var parts = raw.split('.');
    var whole = parseInt(parts[0], 10);
    var frac = (parts[1] || '') + '000';
    var value = whole * 1000 + parseInt(frac.slice(0, 3), 10);
    if (!isFinite(value) || value <= 0) { return { ok: false, code: 'range' }; }
    if (value > 99999000) { return { ok: false, code: 'range' }; }
    return { ok: true, value: value };
  }

  // 12500 -> "12.5", 1000 -> "1", 333 -> "0.333"
  function formatQty(thousandths) {
    var n = Math.round(Number(thousandths) || 0);
    var sign = n < 0 ? '-' : '';
    n = Math.abs(n);
    var whole = Math.floor(n / 1000);
    var frac = n % 1000;
    if (frac === 0) { return sign + String(whole); }
    var text = ('00' + String(frac)).slice(-3).replace(/0+$/, '');
    return sign + whole + '.' + text;
  }

  function qtyCell(thousandths) {
    return formatQty(thousandths);
  }

  /* ------------------------------------------------------------ dates */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function isValidISO(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) { return false; }
    var p = String(iso).split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return d.getFullYear() === Number(p[0]) && d.getMonth() === Number(p[1]) - 1 && d.getDate() === Number(p[2]);
  }

  function todayISO(now) {
    var d = now ? new Date(now) : new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  // Accepts 23/12/2026, 23-12-2026, 2026-12-23, Arabic digits.
  function parseDate(input) {
    var raw = collapse(toLatinDigits(input)).replace(/[-.]/g, '/');
    if (/^\d{8}$/.test(raw)) { raw = raw.slice(0, 2) + '/' + raw.slice(2, 4) + '/' + raw.slice(4); }
    var m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    var iso;
    if (m) {
      iso = m[3] + '-' + pad2(Number(m[2])) + '-' + pad2(Number(m[1]));
    } else if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(raw)) {
      var y = raw.split('/');
      iso = y[0] + '-' + pad2(Number(y[1])) + '-' + pad2(Number(y[2]));
    } else {
      return { ok: false };
    }
    if (!isValidISO(iso)) { return { ok: false }; }
    return { ok: true, iso: iso };
  }

  // "2026-12-23" -> "23/12/2026"
  function formatDate(iso) {
    if (!isValidISO(iso)) { return String(iso || ''); }
    var p = iso.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function parts(iso) {
    var p = iso.split('-');
    return { y: Number(p[0]), m: Number(p[1]), d: Number(p[2]) };
  }

  function toDate(iso) {
    var p = parts(iso);
    return new Date(p.y, p.m - 1, p.d);
  }

  function fromDate(date) {
    return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
  }

  function addDays(iso, days) {
    var d = toDate(iso);
    d.setDate(d.getDate() + days);
    return fromDate(d);
  }

  function weekdayName(iso) {
    if (!isValidISO(iso)) { return ''; }
    return WEEKDAYS[toDate(iso).getDay()] || '';
  }

  function monthRange(iso) {
    var p = parts(iso);
    var first = p.y + '-' + pad2(p.m) + '-01';
    var lastDay = new Date(p.y, p.m, 0).getDate();
    return { from: first, to: p.y + '-' + pad2(p.m) + '-' + pad2(lastDay) };
  }

  function lastNDaysRange(iso, days) {
    return { from: addDays(iso, -(days - 1)), to: iso };
  }

  function prevMonthRange(iso) {
    var p = parts(iso);
    return monthRange(addDays(p.y + '-' + pad2(p.m) + '-01', -1));
  }

  function inRange(iso, from, to) {
    if (from && iso < from) { return false; }
    if (to && iso > to) { return false; }
    return true;
  }

  /* ------------------------------------------------------------ text */

  // A plate key ignores the things people type differently: spaces, dashes,
  // Arabic-Indic digits, hamza on the alef, ta marbuta and alef maqsura.
  function plateKey(value) {
    return collapse(toLatinDigits(value))
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064A')
      .replace(/[\s\-_/.]/g, '')
      .toUpperCase();
  }

  // The key a search compares: digits in Latin, no tashkeel, one form of the
  // alef, ta marbuta and alef maqsura, no spaces or punctuation.
  function searchKey(value) {
    return collapse(toLatinDigits(value))
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[\u0623\u0625\u0622]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064A')
      .replace(/[\s\-_/.]/g, '')
      .toLowerCase();
  }

  function matches(value, query) {
    var needle = searchKey(query);
    if (!needle) { return true; }
    return searchKey(value).indexOf(needle) !== -1;
  }

  H.format = {
    toLatinDigits: toLatinDigits,
    collapse: collapse,
    parseQty: parseQty,
    formatQty: formatQty,
    qtyCell: qtyCell,
    parseDate: parseDate,
    formatDate: formatDate,
    todayISO: todayISO,
    isValidISO: isValidISO,
    addDays: addDays,
    weekdayName: weekdayName,
    monthRange: monthRange,
    lastNDaysRange: lastNDaysRange,
    prevMonthRange: prevMonthRange,
    inRange: inRange,
    plateKey: plateKey,
    searchKey: searchKey,
    matches: matches,
    pad2: pad2
  };
})(window.H = window.H || {});
