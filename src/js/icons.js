/* icons.js - the icon set. Inline SVG, one stroke weight, no emoji. */
(function (H) {
  'use strict';

  var PATHS = {
    home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    list: 'M4 6h16M4 12h16M4 18h10',
    truck: 'M2 7h11v9H2zM13 11h4l4 3v2h-8zM6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    chart: 'M4 20V11M10 20V5M16 20v-6M22 20H2',
    data: 'M12 3c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    plus: 'M12 5v14M5 12h14',
    filter: 'M3 5h18l-7 8v6l-4 2v-8z',
    back: 'M9 6l6 6-6 6',
    chev: 'M15 6l-6 6 6 6',
    edit: 'M4 20h4L18 10l-4-4L4 16zM14 6l4 4',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M4 12l5 5L20 6',
    note: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h4',
    download: 'M12 3v12M7 11l5 5 5-5M4 20h16',
    upload: 'M12 21V9M7 13l5-5 5 5M4 4h16',
    info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z',
    file: 'M6 3h8l4 4v14H6zM14 3v4h4',
    search: 'M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4'
  };

  function svg(name) {
    var d = PATHS[name] || PATHS.info;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      '<path d="' + d + '"/></svg>';
  }

  H.icons = { svg: svg, names: Object.keys(PATHS) };
})(window.H = window.H || {});
