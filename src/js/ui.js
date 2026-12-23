/* ui.js - DOM helpers, the sheet, the toast, and file in/out. */
(function (H) {
  'use strict';

  var F = H.format;
  var toastTimer = null;

  function append(node, child) {
    if (child === null || child === undefined || child === false) { return; }
    if (Array.isArray(child)) {
      child.forEach(function (item) { append(node, item); });
      return;
    }
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
      return;
    }
    node.appendChild(child);
  }

  function h(tag, props) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (key) {
        var value = props[key];
        if (value === null || value === undefined || value === false) { return; }
        if (key === 'class') { node.className = value; return; }
        if (key === 'text') { node.textContent = value; return; }
        if (key === 'html') { node.innerHTML = value; return; }
        if (key === 'value') { node.value = value; return; }
        if (key === 'dataset') {
          Object.keys(value).forEach(function (name) { node.dataset[name] = value[name]; });
          return;
        }
        if (key.slice(0, 2) === 'on' && typeof value === 'function') {
          node.addEventListener(key.slice(2).toLowerCase(), value);
          return;
        }
        node.setAttribute(key, value === true ? '' : value);
      });
    }
    for (var i = 2; i < arguments.length; i += 1) { append(node, arguments[i]); }
    return node;
  }

  function clear(node) {
    while (node.firstChild) { node.removeChild(node.firstChild); }
  }

  function icon(name, className) {
    return h('span', { class: className || 'chev', html: H.icons.svg(name) });
  }

  function iconBtn(name, label, onClick, extra) {
    var button = h('button', {
      class: 'iconbtn' + (extra ? ' ' + extra : ''),
      type: 'button',
      'aria-label': label,
      onclick: onClick
    });
    button.innerHTML = H.icons.svg(name);
    return button;
  }

  function toast(message) {
    var node = document.getElementById('toast');
    node.textContent = message;
    node.hidden = false;
    if (toastTimer) { window.clearTimeout(toastTimer); }
    toastTimer = window.setTimeout(function () {
      node.hidden = true;
    }, 2800);
  }

  /* ---------------------------------------------------------------- sheet */
  var sheetOpen = false;

  function closeSheet() {
    var host = document.getElementById('sheetHost');
    clear(host);
    host.hidden = true;
    sheetOpen = false;
    document.documentElement.style.removeProperty('overflow');
  }

  function sheet(opts) {
    var host = document.getElementById('sheetHost');
    clear(host);
    host.hidden = false;
    var head = h('div', { class: 'sheet-head' },
      h('h2', { class: 'sheet-title', text: opts.title }),
      iconBtn('close', 'إغلاق', closeSheet)
    );
    var body = h('div', { class: 'sheet-body' }, opts.body);
    var panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title }, head, body);
    if (opts.footer) { panel.appendChild(h('div', { class: 'sheet-foot' }, opts.footer)); }
    var scrim = h('div', { class: 'sheet-scrim', onclick: closeSheet });
    host.appendChild(scrim);
    host.appendChild(panel);
    sheetOpen = true;
    document.documentElement.style.overflow = 'hidden';
    // No field is focused on purpose: opening the soft keyboard as the sheet
    // appears resizes the WebView, and the first back press then lands on the
    // sheet instead of the keyboard. The user taps the field he wants.
    return { body: body, panel: panel };
  }

  function confirm(opts) {
    return new Promise(function (resolve) {
      var settled = false;
      function done(value) {
        if (settled) { return; }
        settled = true;
        closeSheet();
        resolve(value);
      }
      sheet({
        title: opts.title,
        focus: false,
        body: h('p', { class: 'hint', text: opts.message }),
        footer: [
          h('button', { class: 'btn', type: 'button', onclick: function () { done(false); } }, 'إلغاء'),
          h('button', {
            class: 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary'),
            type: 'button',
            onclick: function () { done(true); }
          }, opts.confirmLabel || 'تأكيد')
        ]
      });
    });
  }

  /* ---------------------------------------------------------------- files */
  function toBase64(bytes) {
    var binary = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return window.btoa(binary);
  }

  function saveBytes(name, bytes, mime) {
    var bridge = window.Hamoola;
    if (bridge && typeof bridge.saveFile === 'function') {
      bridge.saveFile(name, mime, toBase64(bytes));
      return { mode: 'bridge' };
    }
    var blob = new Blob([bytes], { type: mime });
    var url = window.URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    window.setTimeout(function () {
      window.URL.revokeObjectURL(url);
      if (link.parentNode) { link.parentNode.removeChild(link); }
    }, 4000);
    return { mode: 'download' };
  }

  function pickFile(accept) {
    return new Promise(function (resolve) {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = accept || '.json,application/json';
      input.style.display = 'none';
      document.body.appendChild(input);
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) { resolve(null); return; }
        var reader = new window.FileReader();
        reader.onload = function () {
          resolve({ name: file.name, text: String(reader.result || '') });
          if (input.parentNode) { input.parentNode.removeChild(input); }
        };
        reader.onerror = function () {
          resolve({ name: file.name, text: '', error: 'read' });
          if (input.parentNode) { input.parentNode.removeChild(input); }
        };
        reader.readAsText(file);
      });
      input.click();
    });
  }

  function statGrid(cells) {
    var grid = h('div', { class: 'stat-grid' });
    cells.forEach(function (cell) {
      grid.appendChild(h('div', { class: 'stat' },
        h('span', { class: 'stat-label', text: cell[0] }),
        h('span', { class: 'stat-value num', 'data-testid': cell[3] || null },
          cell[1],
          cell[2] ? h('span', { class: 'stat-unit', text: cell[2] }) : null
        )
      ));
    });
    return grid;
  }

  function emptyState(opts) {
    var node = h('div', { class: 'empty' },
      icon(opts.icon || 'file'),
      h('span', { class: 'empty-title', text: opts.title }),
      opts.text ? h('span', { class: 'empty-text', text: opts.text }) : null
    );
    if (opts.actionLabel) {
      node.appendChild(h('button', {
        class: 'btn btn-primary',
        type: 'button',
        onclick: opts.onAction
      }, opts.actionLabel));
    }
    return node;
  }

  function field(label, control, opts) {
    var options = opts || {};
    var wrap = h('label', { class: 'field' + (options.error ? ' field-bad' : '') },
      h('span', { class: 'label' },
        label,
        options.required ? h('span', { class: 'label-req', text: ' *' }) : null
      ),
      control
    );
    if (options.error) { wrap.appendChild(h('span', { class: 'err', text: options.error })); }
    return wrap;
  }

  H.ui = {
    h: h,
    clear: clear,
    icon: icon,
    iconBtn: iconBtn,
    toast: toast,
    sheet: sheet,
    closeSheet: closeSheet,
    isSheetOpen: function () { return sheetOpen; },
    confirm: confirm,
    saveBytes: saveBytes,
    pickFile: pickFile,
    statGrid: statGrid,
    emptyState: emptyState,
    field: field,
    toBase64: toBase64
  };
})(window.H = window.H || {});
