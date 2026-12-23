/* screens.js - every screen. Each function returns a node; the router in app.js
 * owns the appbar title and actions. */
(function (H) {
  'use strict';

  var F = H.format;
  var U = H.ui;
  var h = U.h;

  var loadsFilter = { key: 'all', from: '', to: '', vehicleId: '', supplyTypeId: '', text: '' };
  var vehicleSearch = { text: '' };

  function loadsWord(count) {
    if (count === 1) { return 'تكعيبة'; }
    if (count === 2) { return 'تكعيبتين'; }
    if (count >= 3 && count <= 10) { return 'تكعيبات'; }
    return 'تكعيبة';
  }

  function num(value) {
    return h('span', { class: 'ltr-num', text: value });
  }

  function qtyText(thousandths) {
    return h('span', { class: 'qty num', text: F.formatQty(thousandths) },
      h('span', { class: 'unit', text: 'م³' }));
  }

  /* ------------------------------------------------------------- rows */

  function loadRow(load, ctx) {
    var typeName = H.store.supplyTypeName(load.supplyTypeId) || 'نوع محذوف';
    var plate = H.store.vehicleName(load.vehicleId) || 'عربية محذوفة';
    return h('button', {
      class: 'row',
      type: 'button',
      'data-testid': 'load-row',
      onclick: function () { openLoadForm(load, ctx); }
    },
      h('div', { class: 'row-main' },
        h('span', { class: 'row-title', text: plate }),
        h('span', { class: 'row-sub' },
          h('span', { text: typeName }),
          load.notes ? h('span', { class: 'note-dot', title: load.notes, html: H.icons.svg('note') }) : null
        )
      ),
      h('div', { class: 'row-end' }, qtyText(load.qty))
    );
  }

  function vehicleRow(vehicle, ctx) {
    var status = vehicle.status === 'stopped'
      ? h('span', { class: 'badge badge-bad', text: 'موقوفة' })
      : h('span', { class: 'badge badge-ok', text: 'شغالة' });
    var sub = [];
    if (vehicle.trailerNo) { sub.push(h('span', { text: 'مقطورة ' + vehicle.trailerNo })); }
    else { sub.push(h('span', { text: 'بدون مقطورة' })); }
    return h('button', {
      class: 'row',
      type: 'button',
      'data-testid': 'vehicle-row',
      onclick: function () { ctx.openVehicle(vehicle.id); }
    },
      h('div', { class: 'row-main' },
        h('span', { class: 'row-title', text: vehicle.plate }),
        h('span', { class: 'row-sub' }, sub)
      ),
      h('div', { class: 'row-end' },
        vehicle.capacity ? h('span', { class: 'qty num', text: F.formatQty(vehicle.capacity) },
          h('span', { class: 'unit', text: 'م³' })) : null,
        status,
        U.icon('chev')
      )
    );
  }

  function dayGroups(list, ctx) {
    var wrap = h('div');
    H.store.groupByDate(list).forEach(function (group) {
      wrap.appendChild(h('div', { class: 'dayhead' },
        h('span', { class: 'num', text: F.formatDate(group.date) }),
        h('span', { text: F.weekdayName(group.date) + ' · ' + group.count + ' ' + loadsWord(group.count) })
      ));
      group.items.forEach(function (load) { wrap.appendChild(loadRow(load, ctx)); });
    });
    return wrap;
  }

  /* ------------------------------------------------------------- forms */

  function vehicleSelect(selectedId) {
    var select = h('select', { class: 'input', 'data-testid': 'load-vehicle' });
    select.appendChild(h('option', { value: '', text: 'اختر العربية' }));
    H.store.vehicles().forEach(function (vehicle) {
      var option = h('option', { value: vehicle.id, text: vehicle.plate });
      if (vehicle.id === selectedId) { option.selected = true; }
      select.appendChild(option);
    });
    return select;
  }

  function typeSelect(selectedId, vehicleId) {
    var select = h('select', { class: 'input', 'data-testid': 'load-type' });
    select.appendChild(h('option', { value: '', text: 'اختر نوع التوريد' }));
    var vehicle = vehicleId ? H.store.vehicleById(vehicleId) : null;
    var allowed = vehicle && vehicle.supplyTypeIds && vehicle.supplyTypeIds.length ? vehicle.supplyTypeIds : null;
    H.store.supplyTypes().forEach(function (type) {
      if (allowed && allowed.indexOf(type.id) === -1 && type.id !== selectedId) { return; }
      var option = h('option', { value: type.id, text: type.name });
      if (type.id === selectedId) { option.selected = true; }
      select.appendChild(option);
    });
    return select;
  }

  function openLoadForm(load, ctx) {
    var editing = !!load;
    var vehicles = H.store.vehicles();
    var types = H.store.supplyTypes();

    if (!vehicles.length) {
      U.sheet({
        title: 'تسجيل تكعيبة',
        focus: false,
        body: h('div', {},
          U.emptyState({
            icon: 'truck',
            title: 'مفيش عربيات مسجلة',
            text: 'التكعيبة بتتسجل على عربية، فضيف العربية الأول.',
            actionLabel: 'إضافة عربية',
            onAction: function () { U.closeSheet(); ctx.go('vehicles'); }
          })
        )
      });
      return;
    }

    // A text field, not type=date: the native control follows the phone's
    // locale and would print 12/23/2026. Here the date is always dd/mm/yyyy.
    var dateInput = h('input', {
      class: 'input num',
      type: 'text',
      inputmode: 'numeric',
      autocomplete: 'off',
      value: F.formatDate(load ? load.date : F.todayISO()),
      'data-testid': 'load-date'
    });
    var vehicleField = vehicleSelect(load ? load.vehicleId : '');
    var typeField = typeSelect(load ? load.supplyTypeId : '', load ? load.vehicleId : '');
    var qtyInput = h('input', {
      class: 'input num',
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      value: load ? F.formatQty(load.qty) : '',
      'data-testid': 'load-qty'
    });
    var notesInput = h('textarea', { class: 'input', 'data-testid': 'load-notes' });
    if (load && load.notes) { notesInput.value = load.notes; }

    var errorBox = h('div', { class: 'hint', hidden: true });

    vehicleField.addEventListener('change', function () {
      var current = typeField.value;
      var rebuilt = typeSelect(current, vehicleField.value);
      typeField.parentNode.replaceChild(rebuilt, typeField);
      typeField = rebuilt;
    });

    var body = h('div', {},
      U.field('التاريخ', dateInput, { required: true }),
      U.field('العربية', vehicleField, { required: true }),
      U.field('نوع التوريد', typeField, { required: true }),
      U.field('الكمية بالمتر المكعب', qtyInput, { required: true }),
      U.field('ملاحظات', notesInput, {}),
      types.length ? null : h('div', { class: 'hint' },
        h('span', { text: 'مفيش أنواع توريد، والتكعيبة محتاجة نوع. ضيفها من البيانات.' }),
        h('div', { class: 'btn-row' },
          h('button', {
            class: 'btn btn-primary btn-block',
            type: 'button',
            onclick: function () { U.closeSheet(); ctx.openTypes(); }
          }, U.icon('plus'), 'إضافة نوع توريد')
        )
      ),
      errorBox
    );

    var footer = [];
    if (editing) {
      footer.push(h('button', {
        class: 'btn btn-danger',
        type: 'button',
        onclick: function () {
          U.confirm({
            title: 'حذف التكعيبة',
            message: 'هتتشال من السجل نهائي. مفيش رجوع.',
            confirmLabel: 'احذف',
            danger: true
          }).then(function (yes) {
            if (!yes) { return; }
            H.store.deleteLoad(load.id);
            U.closeSheet();
            U.toast('اتشالت');
            ctx.refresh();
          });
        }
      }, 'حذف'));
    }
    footer.push(h('button', {
      class: 'btn',
      type: 'button',
      onclick: function () { U.closeSheet(); }
    }, 'إلغاء'));
    footer.push(h('button', {
      class: 'btn btn-primary',
      type: 'button',
      'data-testid': 'load-save',
      onclick: function () { save(); }
    }, 'حفظ'));

    function showError(message) {
      errorBox.textContent = message;
      errorBox.hidden = false;
    }

    function save() {
      var payload = {
        date: F.parseDate(dateInput.value).ok ? F.parseDate(dateInput.value).iso : dateInput.value,
        vehicleId: vehicleField.value,
        supplyTypeId: typeField.value,
        qty: qtyInput.value,
        notes: notesInput.value
      };
      var result = editing ? H.store.updateLoad(load.id, payload) : H.store.addLoad(payload);
      if (!result.ok) {
        var first = Object.keys(result.errors)[0];
        showError(result.errors[first]);
        return;
      }
      U.closeSheet();
      U.toast(editing ? 'اتحفظت' : 'اتسجلت');
      ctx.refresh();
    }

    U.sheet({ title: editing ? 'تعديل تكعيبة' : 'تسجيل تكعيبة', body: body, footer: footer });
  }

  function openVehicleForm(vehicle, ctx) {
    var editing = !!vehicle;
    var plateInput = h('input', {
      class: 'input',
      type: 'text',
      autocomplete: 'off',
      value: vehicle ? vehicle.plate : '',
      'data-testid': 'vehicle-plate'
    });
    var capacityInput = h('input', {
      class: 'input num',
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      value: vehicle && vehicle.capacity ? F.formatQty(vehicle.capacity) : '',
      'data-testid': 'vehicle-capacity'
    });
    var trailerInput = h('input', {
      class: 'input',
      type: 'text',
      autocomplete: 'off',
      value: vehicle ? vehicle.trailerNo : '',
      'data-testid': 'vehicle-trailer'
    });
    var trailerCapacityInput = h('input', {
      class: 'input num',
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      value: vehicle && vehicle.trailerCapacity ? F.formatQty(vehicle.trailerCapacity) : ''
    });
    var notesInput = h('textarea', { class: 'input' });
    if (vehicle && vehicle.notes) { notesInput.value = vehicle.notes; }

    var status = vehicle ? vehicle.status : 'active';
    var statusRow = h('div', { class: 'seg' });
    [['active', 'شغالة'], ['stopped', 'موقوفة']].forEach(function (pair) {
      var button = h('button', {
        type: 'button',
        'aria-pressed': status === pair[0] ? 'true' : 'false',
        text: pair[1],
        onclick: function () {
          status = pair[0];
          Array.prototype.forEach.call(statusRow.children, function (child) {
            child.setAttribute('aria-pressed', child === button ? 'true' : 'false');
          });
        }
      });
      statusRow.appendChild(button);
    });

    var selectedTypes = vehicle && vehicle.supplyTypeIds ? vehicle.supplyTypeIds.slice() : [];
    var typeChips = h('div', { class: 'checkrow' });
    var allTypes = H.store.supplyTypes();
    allTypes.forEach(function (type) {
      var chip = h('button', {
        class: 'chip',
        type: 'button',
        'aria-pressed': selectedTypes.indexOf(type.id) === -1 ? 'false' : 'true',
        text: type.name,
        onclick: function () {
          var at = selectedTypes.indexOf(type.id);
          if (at === -1) { selectedTypes.push(type.id); } else { selectedTypes.splice(at, 1); }
          chip.setAttribute('aria-pressed', at === -1 ? 'true' : 'false');
        }
      });
      typeChips.appendChild(chip);
    });

    var errorBox = h('div', { class: 'hint', hidden: true });

    var body = h('div', {},
      U.field('رقم العربية', plateInput, { required: true }),
      U.field('سعة العربية بالمتر المكعب', capacityInput, {}),
      U.field('رقم المقطورة', trailerInput, {}),
      U.field('سعة المقطورة', trailerCapacityInput, {}),
      U.field('الحالة', statusRow, {}),
      allTypes.length
        ? U.field('أنواع التوريد المسموحة', typeChips, {})
        : h('p', { class: 'hint', text: 'مفيش أنواع توريد. تقدر تضيفها من البيانات.' }),
      U.field('ملاحظات', notesInput, {}),
      errorBox
    );

    var footer = [];
    if (editing) {
      footer.push(h('button', {
        class: 'btn btn-danger',
        type: 'button',
        onclick: function () {
          var count = H.store.loadCountForVehicle(vehicle.id);
          U.confirm({
            title: 'حذف العربية',
            message: count
              ? 'العربية عليها ' + count + ' تكعيبة، وهتتشال معاها. مفيش رجوع.'
              : 'هتتشال من السجل نهائي. مفيش رجوع.',
            confirmLabel: 'احذف',
            danger: true
          }).then(function (yes) {
            if (!yes) { return; }
            H.store.deleteVehicle(vehicle.id);
            U.closeSheet();
            U.toast('اتشالت');
            ctx.go('vehicles');
          });
        }
      }, 'حذف'));
    }
    footer.push(h('button', { class: 'btn', type: 'button', onclick: function () { U.closeSheet(); } }, 'إلغاء'));
    footer.push(h('button', {
      class: 'btn btn-primary',
      type: 'button',
      'data-testid': 'vehicle-save',
      onclick: function () { save(); }
    }, 'حفظ'));

    function save() {
      var payload = {
        plate: plateInput.value,
        capacity: capacityInput.value,
        trailerNo: trailerInput.value,
        trailerCapacity: trailerCapacityInput.value,
        status: status,
        supplyTypeIds: selectedTypes,
        notes: notesInput.value
      };
      var result = editing ? H.store.updateVehicle(vehicle.id, payload) : H.store.addVehicle(payload);
      if (!result.ok) {
        var first = Object.keys(result.errors)[0];
        errorBox.textContent = result.errors[first];
        errorBox.hidden = false;
        return;
      }
      U.closeSheet();
      U.toast(editing ? 'اتحفظت' : 'اتضافت');
      if (!editing) { ctx.go('vehicles'); } else { ctx.refresh(); }
    }

    U.sheet({ title: editing ? 'تعديل عربية' : 'إضافة عربية', body: body, footer: footer });
  }

  function openTypeForm(type, ctx) {
    var editing = !!type;
    var nameInput = h('input', {
      class: 'input',
      type: 'text',
      autocomplete: 'off',
      value: type ? type.name : '',
      'data-testid': 'type-name'
    });
    var errorBox = h('div', { class: 'hint', hidden: true });
    var body = h('div', {}, U.field('اسم النوع', nameInput, { required: true }), errorBox);
    var footer = [];
    if (editing) {
      footer.push(h('button', {
        class: 'btn btn-danger',
        type: 'button',
        onclick: function () {
          var used = H.store.loadCountForSupplyType(type.id);
          if (used) {
            errorBox.textContent = 'النوع مستخدم في ' + used + ' تكعيبة، مش هينفع يتمسح.';
            errorBox.hidden = false;
            return;
          }
          U.confirm({
            title: 'حذف النوع',
            message: 'هيتشال من القائمة. مفيش رجوع.',
            confirmLabel: 'احذف',
            danger: true
          }).then(function (yes) {
            if (!yes) { return; }
            H.store.deleteSupplyType(type.id);
            U.closeSheet();
            ctx.refresh();
          });
        }
      }, 'حذف'));
    }
    footer.push(h('button', { class: 'btn', type: 'button', onclick: function () { U.closeSheet(); } }, 'إلغاء'));
    footer.push(h('button', {
      class: 'btn btn-primary',
      type: 'button',
      'data-testid': 'type-save',
      onclick: function () {
        var result = editing ? H.store.renameSupplyType(type.id, nameInput.value) : H.store.addSupplyType(nameInput.value);
        if (!result.ok) {
          var first = Object.keys(result.errors)[0];
          errorBox.textContent = result.errors[first];
          errorBox.hidden = false;
          return;
        }
        U.closeSheet();
        ctx.refresh();
      }
    }, 'حفظ'));
    U.sheet({ title: editing ? 'تعديل نوع توريد' : 'إضافة نوع توريد', body: body, footer: footer });
  }

  /* ------------------------------------------------------------- screens */

  function home(ctx) {
    var store = H.store;
    var today = F.todayISO();
    var month = F.monthRange(today);
    var todayTotals = store.totals(store.filterLoads({ from: today, to: today }));
    var monthTotals = store.totals(store.filterLoads({ from: month.from, to: month.to }));

    var wrap = h('div', { 'data-testid': 'screen-home' });
    wrap.appendChild(U.statGrid([
      ['تكعيبات النهارده', todayTotals.count, '', 'stat-today-count'],
      ['كمية النهارده', F.formatQty(todayTotals.qty), 'م³', 'stat-today-qty'],
      ['تكعيبات الشهر', monthTotals.count, '', 'stat-month-count'],
      ['كمية الشهر', F.formatQty(monthTotals.qty), 'م³', 'stat-month-qty']
    ]));

    if (!store.vehicles().length) {
      wrap.appendChild(U.emptyState({
        icon: 'truck',
        title: 'مفيش عربيات ولا تكعيبات',
        text: 'ابدأ بإضافة عربية، وبعدها سجّل التكعيبات عليها.',
        actionLabel: 'إضافة عربية',
        onAction: function () { ctx.go('vehicles'); }
      }));
      return wrap;
    }

    wrap.appendChild(h('div', { class: 'btn-row' },
      h('button', {
        class: 'btn btn-primary btn-block',
        type: 'button',
        'data-testid': 'home-add-load',
        onclick: function () { openLoadForm(null, ctx); }
      }, U.icon('plus'), 'تسجيل تكعيبة')
    ));

    var recent = store.sortedLoads(store.loads()).slice(0, 6);
    wrap.appendChild(h('div', { class: 'section-title' },
      h('span', { text: 'آخر التكعيبات' }),
      h('button', {
        class: 'linkbtn',
        type: 'button',
        onclick: function () { ctx.go('loads'); }
      }, 'الكل')
    ));
    if (!recent.length) {
      wrap.appendChild(U.emptyState({
        icon: 'list',
        title: 'لسه مفيش تكعيبات',
        text: 'أول تكعيبة تسجلها هتظهر هنا.',
        actionLabel: 'تسجيل تكعيبة',
        onAction: function () { openLoadForm(null, ctx); }
      }));
    } else {
      recent.forEach(function (load) { wrap.appendChild(loadRow(load, ctx)); });
    }
    return wrap;
  }

  function periodRange(key) {
    var today = F.todayISO();
    if (key === 'today') { return { from: today, to: today }; }
    if (key === 'week') { return { from: F.addDays(today, -6), to: today }; }
    if (key === 'month') { return F.monthRange(today); }
    return { from: '', to: '' };
  }

  function searchBar(id, value, onInput) {
    var input = h('input', {
      id: id,
      class: 'input',
      type: 'search',
      inputmode: 'search',
      autocomplete: 'off',
      autocapitalize: 'off',
      spellcheck: 'false',
      'aria-label': 'ابحث برقم العربية',
      placeholder: 'رقم العربية',
      value: value || ''
    });
    input.addEventListener('input', function () {
      document.getElementById('view').dataset.pendingFocus = id;
      onInput(input.value);
    });
    return h('div', { class: 'searchbar' }, U.icon('search'), input);
  }

  function loads(ctx) {
    var store = H.store;
    var wrap = h('div', { 'data-testid': 'screen-loads' });

    wrap.appendChild(searchBar('loadSearch', loadsFilter.text, function (value) {
      loadsFilter.text = value;
      ctx.refresh();
    }));

    var chips = h('div', { class: 'chipbar' });
    [['all', 'الكل'], ['today', 'النهارده'], ['week', '٧ أيام'], ['month', 'الشهر']].forEach(function (pair) {
      chips.appendChild(h('button', {
        class: 'chip',
        type: 'button',
        'aria-pressed': loadsFilter.key === pair[0] ? 'true' : 'false',
        text: pair[1],
        onclick: function () {
          loadsFilter.key = pair[0];
          var range = periodRange(pair[0]);
          loadsFilter.from = range.from;
          loadsFilter.to = range.to;
          ctx.refresh();
        }
      }));
    });
    chips.appendChild(h('button', {
      class: 'chip',
      type: 'button',
      'aria-pressed': (loadsFilter.vehicleId || loadsFilter.supplyTypeId) ? 'true' : 'false',
      onclick: function () { openFilterSheet(ctx); }
    }, U.icon('filter'), 'فلتر'));
    wrap.appendChild(chips);

    var active = [];
    if (loadsFilter.vehicleId) {
      active.push(h('button', {
        class: 'chip',
        type: 'button',
        onclick: function () { loadsFilter.vehicleId = ''; ctx.refresh(); }
      }, H.store.vehicleName(loadsFilter.vehicleId) || 'عربية', U.icon('close', 'chip-x')));
    }
    if (loadsFilter.supplyTypeId) {
      active.push(h('button', {
        class: 'chip',
        type: 'button',
        onclick: function () { loadsFilter.supplyTypeId = ''; ctx.refresh(); }
      }, H.store.supplyTypeName(loadsFilter.supplyTypeId) || 'نوع', U.icon('close', 'chip-x')));
    }
    if (active.length) { wrap.appendChild(h('div', { class: 'chipbar' }, active)); }

    var list = store.filterLoads(loadsFilter);
    if (!list.length) {
      wrap.appendChild(U.emptyState({
        icon: 'list',
        title: store.loads().length ? 'مفيش تكعيبات في الفلتر ده' : 'مفيش تكعيبات مسجلة',
        text: store.loads().length ? 'غيّر الفلتر أو شيله.' : 'كل تكعيبة بتتسجل بتاريخ وعربية ونوع وكمية.',
        actionLabel: store.loads().length ? null : 'تسجيل تكعيبة',
        onAction: function () { openLoadForm(null, ctx); }
      }));
      return wrap;
    }

    var totals = store.totals(list);
    wrap.appendChild(h('div', { class: 'section-title' },
      h('span', { text: list.length + ' ' + loadsWord(list.length) }),
      h('span', { class: 'num', text: F.formatQty(totals.qty) + ' م³' })
    ));
    wrap.appendChild(dayGroups(list, ctx));
    return wrap;
  }

  function openFilterSheet(ctx) {
    var vehicleSelectEl = h('select', { class: 'input' });
    vehicleSelectEl.appendChild(h('option', { value: '', text: 'كل العربيات' }));
    H.store.vehicles().forEach(function (vehicle) {
      var option = h('option', { value: vehicle.id, text: vehicle.plate });
      if (vehicle.id === loadsFilter.vehicleId) { option.selected = true; }
      vehicleSelectEl.appendChild(option);
    });
    var typeSelectEl = h('select', { class: 'input' });
    typeSelectEl.appendChild(h('option', { value: '', text: 'كل الأنواع' }));
    H.store.supplyTypes().forEach(function (type) {
      var option = h('option', { value: type.id, text: type.name });
      if (type.id === loadsFilter.supplyTypeId) { option.selected = true; }
      typeSelectEl.appendChild(option);
    });
    U.sheet({
      title: 'فلتر التكعيبات',
      focus: false,
      body: h('div', {},
        U.field('العربية', vehicleSelectEl, {}),
        U.field('نوع التوريد', typeSelectEl, {})
      ),
      footer: [
        h('button', {
          class: 'btn',
          type: 'button',
          onclick: function () {
            loadsFilter.vehicleId = '';
            loadsFilter.supplyTypeId = '';
            U.closeSheet();
            ctx.refresh();
          }
        }, 'امسح'),
        h('button', {
          class: 'btn btn-primary',
          type: 'button',
          onclick: function () {
            loadsFilter.vehicleId = vehicleSelectEl.value;
            loadsFilter.supplyTypeId = typeSelectEl.value;
            U.closeSheet();
            ctx.refresh();
          }
        }, 'تطبيق')
      ]
    });
  }

  function vehicles(ctx) {
    var store = H.store;
    var wrap = h('div', { 'data-testid': 'screen-vehicles' });
    var all = store.vehicles();
    var query = vehicleSearch.text;
    var list = query ? store.searchVehicles(query) : all;

    if (all.length) {
      wrap.appendChild(searchBar('vehicleSearch', query, function (value) {
        vehicleSearch.text = value;
        ctx.refresh();
      }));
    }

    if (!all.length) {
      wrap.appendChild(U.emptyState({
        icon: 'truck',
        title: 'مفيش عربيات مسجلة',
        text: 'سجل رقم العربية وسعتها والمقطورة، وبعدها ابدأ تسجل التكعيبات.',
        actionLabel: 'إضافة عربية',
        onAction: function () { openVehicleForm(null, ctx); }
      }));
      return wrap;
    }
    if (!list.length) {
      wrap.appendChild(U.emptyState({
        icon: 'search',
        title: 'مفيش عربية بالرقم ده',
        text: 'جرّب جزء من الرقم، أو شيل البحث.',
        actionLabel: 'شيل البحث',
        onAction: function () { vehicleSearch.text = ''; ctx.refresh(); }
      }));
      return wrap;
    }

    wrap.appendChild(h('div', { class: 'section-title' },
      h('span', { text: list.length + ' عربية' })
    ));
    list.forEach(function (vehicle) { wrap.appendChild(vehicleRow(vehicle, ctx)); });
    return wrap;
  }

  function vehicleDetail(ctx, id) {
    var store = H.store;
    var vehicle = store.vehicleById(id);
    if (!vehicle) {
      return U.emptyState({ icon: 'truck', title: 'العربية مش موجودة', text: 'يمكن اتمسحت.' });
    }
    var list = store.loadsForVehicle(id);
    var totals = store.totals(list);
    var wrap = h('div', { 'data-testid': 'screen-vehicle' });

    wrap.appendChild(h('dl', { class: 'kv' },
      h('dt', { text: 'السعة' }),
      h('dd', { class: 'num', text: vehicle.capacity ? F.formatQty(vehicle.capacity) + ' م³' : 'غير محددة' })
    ));
    wrap.appendChild(h('dl', { class: 'kv' },
      h('dt', { text: 'المقطورة' }),
      h('dd', { class: 'num', text: vehicle.trailerNo ? vehicle.trailerNo + (vehicle.trailerCapacity ? ' · ' + F.formatQty(vehicle.trailerCapacity) + ' م³' : '') : 'بدون مقطورة' })
    ));
    wrap.appendChild(h('dl', { class: 'kv' },
      h('dt', { text: 'الحالة' }),
      h('dd', { text: vehicle.status === 'stopped' ? 'موقوفة' : 'شغالة' })
    ));
    if (vehicle.supplyTypeIds.length) {
      wrap.appendChild(h('dl', { class: 'kv' },
        h('dt', { text: 'أنواع التوريد' }),
        h('dd', { text: vehicle.supplyTypeIds.map(function (typeId) { return store.supplyTypeName(typeId); }).filter(Boolean).join(' · ') })
      ));
    }
    if (vehicle.notes) {
      wrap.appendChild(h('dl', { class: 'kv' },
        h('dt', { text: 'ملاحظات' }),
        h('dd', { text: vehicle.notes })
      ));
    }

    wrap.appendChild(U.statGrid([
      ['تكعيبات العربية', totals.count, '', 'vehicle-total-count'],
      ['إجمالي الكمية', F.formatQty(totals.qty), 'م³', 'vehicle-total-qty']
    ]));

    wrap.appendChild(h('div', { class: 'section-title' }, h('span', { text: 'تكعيباتها' })));
    if (!list.length) {
      wrap.appendChild(U.emptyState({
        icon: 'list',
        title: 'مفيش تكعيبات على العربية دي',
        text: 'أول تكعيبة تتحسب عليها هنا.',
        actionLabel: 'تسجيل تكعيبة',
        onAction: function () { openLoadForm(null, ctx); }
      }));
    } else {
      list.forEach(function (load) { wrap.appendChild(loadRow(load, ctx)); });
    }
    return wrap;
  }

  function types(ctx) {
    var store = H.store;
    var wrap = h('div', { 'data-testid': 'screen-types' });
    var list = store.supplyTypes();
    if (!list.length) {
      wrap.appendChild(U.emptyState({
        icon: 'file',
        title: 'مفيش أنواع توريد',
        text: 'زي تربة ورمال أو سن ومحاجر. التكعيبة لازم يكون لها نوع.',
        actionLabel: 'إضافة نوع',
        onAction: function () { openTypeForm(null, ctx); }
      }));
      return wrap;
    }
    list.forEach(function (type) {
      var used = store.loadCountForSupplyType(type.id);
      wrap.appendChild(h('button', {
        class: 'row',
        type: 'button',
        onclick: function () { openTypeForm(type, ctx); }
      },
        h('div', { class: 'row-main' },
          h('span', { class: 'row-title', text: type.name }),
          h('span', { class: 'row-sub', text: used + ' ' + loadsWord(used) })
        ),
        U.icon('chev')
      ));
    });
    wrap.appendChild(h('div', { class: 'btn-row' },
      h('button', {
        class: 'btn btn-primary btn-block',
        type: 'button',
        'data-testid': 'add-type',
        onclick: function () { openTypeForm(null, ctx); }
      }, U.icon('plus'), 'إضافة نوع توريد')
    ));
    return wrap;
  }

  var reportRange = { key: 'month', from: '', to: '' };

  function reportPeriod() {
    var today = F.todayISO();
    if (reportRange.key === 'month') { return F.monthRange(today); }
    if (reportRange.key === 'prev') { return F.prevMonthRange(today); }
    if (reportRange.key === 'week') { return F.lastNDaysRange(today, 7); }
    if (reportRange.key === 'all') { return { from: '', to: '' }; }
    return { from: reportRange.from, to: reportRange.to };
  }

  function reportTable(head, rows, totalLabel, totals) {
    var table = h('table', { class: 'grid' },
      h('thead', {}, h('tr', {},
        head.map(function (cell, index) {
          return h('th', { class: index === 0 ? null : 'end', text: cell });
        })
      )),
      h('tbody', {},
        rows.map(function (row) {
          return h('tr', {},
            h('td', { text: row[0] }),
            h('td', { class: 'end num', text: row[1] }),
            h('td', { class: 'end num', text: row[2] })
          );
        }),
        h('tr', { class: 'total' },
          h('td', { text: totalLabel }),
          h('td', { class: 'end num', text: totals.count }),
          h('td', { class: 'end num', text: F.formatQty(totals.qty) })
        )
      )
    );
    return h('div', { class: 'tablewrap' }, table);
  }

  function reports(ctx) {
    var store = H.store;
    var period = reportPeriod();
    var loads = store.filterLoads(period);
    var totals = store.totals(loads);
    var wrap = h('div', { 'data-testid': 'screen-reports' });

    var chips = h('div', { class: 'chipbar chipbar-tight' });
    [['month', 'الشهر'], ['prev', 'السابق'], ['week', '٧ أيام'], ['all', 'الكل'], ['custom', 'مخصص']].forEach(function (pair) {
      chips.appendChild(h('button', {
        class: 'chip',
        type: 'button',
        'aria-pressed': reportRange.key === pair[0] ? 'true' : 'false',
        text: pair[1],
        onclick: function () {
          if (pair[0] === 'custom') { openRangeSheet(ctx); return; }
          reportRange.key = pair[0];
          ctx.refresh();
        }
      }));
    });
    wrap.appendChild(chips);

    wrap.appendChild(h('div', { class: 'section-title' },
      h('span', { class: 'ltr-num', text: period.from ? F.formatDate(period.from) + ' - ' + F.formatDate(period.to) : 'كل البيانات' }),
      h('span', { class: 'num', text: totals.count + ' ' + loadsWord(totals.count) })
    ));

    if (!loads.length) {
      wrap.appendChild(U.emptyState({
        icon: 'chart',
        title: 'مفيش تكعيبات في الفترة دي',
        text: 'غيّر الفترة أو سجّل تكعيبة الأول.',
        actionLabel: 'تسجيل تكعيبة',
        onAction: function () { openLoadForm(null, ctx); }
      }));
      return wrap;
    }

    wrap.appendChild(h('div', { class: 'section-title' }, h('span', { text: 'حسب العربية' })));
    wrap.appendChild(reportTable(
      ['العربية', 'تكعيبات', 'الكمية م³'],
      store.byVehicle(loads).map(function (row) { return [row.label, row.count, F.formatQty(row.qty)]; }),
      'الإجمالي',
      totals
    ));

    wrap.appendChild(h('div', { class: 'section-title' }, h('span', { text: 'حسب نوع التوريد' })));
    wrap.appendChild(reportTable(
      ['نوع التوريد', 'تكعيبات', 'الكمية م³'],
      store.bySupplyType(loads).map(function (row) { return [row.label, row.count, F.formatQty(row.qty)]; }),
      'الإجمالي',
      totals
    ));

    wrap.appendChild(h('div', { class: 'btn-row' },
      h('button', {
        class: 'btn btn-primary btn-block',
        type: 'button',
        'data-testid': 'reports-export',
        onclick: function () { exportExcelFor(loads, period.from ? period : null); }
      }, U.icon('download'), 'تصدير Excel')
    ));
    return wrap;
  }

  function openRangeSheet(ctx) {
    var fromInput = h('input', {
      class: 'input num',
      type: 'text',
      inputmode: 'numeric',
      value: reportRange.from ? F.formatDate(reportRange.from) : F.formatDate(F.monthRange(F.todayISO()).from)
    });
    var toInput = h('input', {
      class: 'input num',
      type: 'text',
      inputmode: 'numeric',
      value: reportRange.to ? F.formatDate(reportRange.to) : F.formatDate(F.todayISO())
    });
    var errorBox = h('div', { class: 'hint', hidden: true });
    U.sheet({
      title: 'فترة مخصصة',
      body: h('div', {},
        U.field('من تاريخ', fromInput, { required: true }),
        U.field('إلى تاريخ', toInput, { required: true }),
        errorBox
      ),
      footer: [
        h('button', { class: 'btn', type: 'button', onclick: function () { U.closeSheet(); } }, 'إلغاء'),
        h('button', {
          class: 'btn btn-primary',
          type: 'button',
          onclick: function () {
            var from = F.parseDate(fromInput.value);
            var to = F.parseDate(toInput.value);
            if (!from.ok || !to.ok) {
              errorBox.textContent = 'التواريخ لازم تكون يوم/شهر/سنة';
              errorBox.hidden = false;
              return;
            }
            if (from.iso > to.iso) {
              errorBox.textContent = 'تاريخ البداية بعد النهاية';
              errorBox.hidden = false;
              return;
            }
            reportRange.key = 'custom';
            reportRange.from = from.iso;
            reportRange.to = to.iso;
            U.closeSheet();
            ctx.refresh();
          }
        }, 'تطبيق')
      ]
    });
  }

  function data(ctx) {
    var store = H.store;
    var wrap = h('div', { 'data-testid': 'screen-data' });

    if (store.issue() === 'unreadable') {
      wrap.appendChild(h('div', { class: 'hint' },
        h('span', { class: 'err', text: 'البيانات المحفوظة كانت تالفة ومقدرناش نقراها. النسخة الخام اتحفظت زي ما هي، والبرنامج بدأ فاضي.' })
      ));
    }
    if (store.isMemoryOnly()) {
      wrap.appendChild(h('div', { class: 'hint' },
        h('span', { class: 'err', text: 'التخزين على الجهاز مش متاح، فأي حاجة تسجلها هتضيع لما تقفل. اتصدّر نسخة احتياطية.' })
      ));
    }

    function actionRow(iconName, title, sub, onClick) {
      return h('button', { class: 'row', type: 'button', onclick: onClick },
        h('div', { class: 'row-main' },
          h('span', { class: 'row-title', text: title }),
          sub ? h('span', { class: 'row-sub', text: sub }) : null
        ),
        U.icon(iconName === 'chev' ? 'chev' : 'chev')
      );
    }

    wrap.appendChild(actionRow('file', 'أنواع التوريد', 'إضافة وتعديل · ' + store.supplyTypes().length + ' أنواع', function () { ctx.openTypes(); }));
    wrap.appendChild(actionRow('download', 'نسخة احتياطية', 'ملف JSON تنقله أو تحتفظ بيه', function () { exportBackup(); }));
    wrap.appendChild(actionRow('upload', 'استعادة نسخة', 'من ملف JSON', function () { restoreBackup(ctx); }));
    wrap.appendChild(actionRow('chart', 'تصدير Excel', 'التكعيبات وحسب العربية وحسب النوع', function () { exportExcel(ctx); }));

    wrap.appendChild(h('div', { class: 'section-title' }, h('span', { text: 'من التطبيق القديم' })));
    wrap.appendChild(actionRow('upload', 'استيراد سجل العربيات', 'نسخة حمولة 1.0.1 الاحتياطية', function () { importLegacy(ctx); }));

    wrap.appendChild(h('div', { class: 'section-title' }, h('span', { text: 'إعدادات' })));
    wrap.appendChild(actionRow('trash', 'مسح كل البيانات', 'العربيات والتكعيبات والأنواع', function () { clearAll(ctx); }));

    var totals = store.totals(store.loads());
    wrap.appendChild(h('dl', { class: 'kv' },
      h('dt', { text: 'المحفوظ' }),
      h('dd', { class: 'num', text: store.vehicles().length + ' عربية · ' + totals.count + ' تكعيبة · ' + F.formatQty(totals.qty) + ' م³' })
    ));
    var version = (window.Hamoola && window.Hamoola.version) ? window.Hamoola.version() : '2.0.0';
    wrap.appendChild(h('p', { class: 'hint' },
      h('span', { text: 'البيانات محفوظة على الجهاز بس، من غير إنترنت ولا حساب.' }),
      h('br'),
      h('span', { text: 'الإصدار ' }),
      h('span', { class: 'ltr-num', text: version })
    ));
    return wrap;
  }

  function exportBackup() {
    var payload = H.store.exportPayload();
    var text = JSON.stringify(payload, null, 2);
    var bytes = new window.TextEncoder().encode(text);
    var name = 'hamoola-backup-' + F.todayISO() + '.json';
    U.saveBytes(name, bytes, 'application/json');
    U.toast('اتحفظت النسخة: ' + name);
  }

  function restoreBackup(ctx) {
    U.pickFile('.json,application/json').then(function (file) {
      if (!file) { return; }
      if (file.error) { U.toast('مقدرناش نقرا الملف'); return; }
      var result = H.legacy.importJSON(file.text);
      U.toast(result.message);
      if (result.ok) { ctx.refresh(); }
    });
  }

  function importLegacy(ctx) {
    U.pickFile('.json,application/json').then(function (file) {
      if (!file) { return; }
      if (file.error) { U.toast('مقدرناش نقرا الملف'); return; }
      var result = H.legacy.importJSON(file.text);
      U.toast(result.message);
      if (result.ok) { ctx.refresh(); }
    });
  }

  // The workbook model, built once for the data screen (all data) and the
  // reports screen (one period).
  function excelModel(loads, period) {
    var store = H.store;
    return {
      period: period || null,
      rows: loads.map(function (load) {
        return {
          date: load.date,
          plate: store.vehicleName(load.vehicleId),
          type: store.supplyTypeName(load.supplyTypeId),
          qty: load.qty,
          notes: load.notes
        };
      }),
      byVehicle: store.byVehicle(loads).map(function (row) {
        var vehicle = store.vehicleById(row.id);
        return { label: row.label, capacity: vehicle ? vehicle.capacity : 0, count: row.count, qty: row.qty };
      }),
      bySupplyType: store.bySupplyType(loads),
      totals: store.totals(loads)
    };
  }

  function exportExcelFor(loads, period) {
    if (!loads.length) { U.toast('مفيش تكعيبات تتصدر'); return; }
    if (!window.ExcelJS) { U.toast('مكتبة Excel مش محملة'); return; }
    var model = excelModel(loads, period);
    var workbook = H.xlsx.build(window.ExcelJS, model, H.xlsx.paletteFromCSS(document));
    workbook.xlsx.writeBuffer().then(function (buffer) {
      var bytes = new Uint8Array(buffer);
      var name = period && period.from
        ? H.xlsx.fileName('hamoola', period.from, period.to)
        : H.xlsx.fileName('hamoola');
      U.saveBytes(name, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      U.toast('اتصدّر: ' + name);
    }).catch(function () {
      U.toast('التصدير فشل، جرّب تاني');
    });
  }

  function exportExcel(ctx) {
    exportExcelFor(H.store.sortedLoads(H.store.loads()), null);
  }

  function clearAll(ctx) {
    var totals = H.store.totals(H.store.loads());
    U.confirm({
      title: 'مسح كل البيانات',
      message: 'هتتشال ' + H.store.vehicles().length + ' عربية و' + totals.count + ' تكعيبة نهائي. صدّر نسخة احتياطية الأول لو مش متأكد.',
      confirmLabel: 'امسح الكل',
      danger: true
    }).then(function (yes) {
      if (!yes) { return; }
      H.store.clearAll();
      U.toast('اتمسح كله');
      ctx.refresh();
    });
  }

  H.screens = {
    home: home,
    loads: loads,
    vehicles: vehicles,
    vehicleDetail: vehicleDetail,
    types: types,
    reports: reports,
    data: data,
    openLoadForm: openLoadForm,
    openVehicleForm: openVehicleForm,
    openTypeForm: openTypeForm,
    resetLoadsFilter: function () {
      loadsFilter = { key: 'all', from: '', to: '', vehicleId: '', supplyTypeId: '', text: '' };
    },
    loadsFilter: function () { return loadsFilter; }
  };
})(window.H = window.H || {});
