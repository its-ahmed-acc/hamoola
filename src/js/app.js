/* app.js - the router, the tab bar and boot. */
(function (H) {
  'use strict';

  var U = H.ui;
  var h = U.h;

  var TABS = [
    { id: 'home', label: 'الرئيسية', icon: 'home', title: 'حمولة' },
    { id: 'loads', label: 'التكعيبات', icon: 'list', title: 'التكعيبات' },
    { id: 'vehicles', label: 'العربيات', icon: 'truck', title: 'العربيات' },
    { id: 'reports', label: 'التقارير', icon: 'chart', title: 'التقارير' },
    { id: 'data', label: 'البيانات', icon: 'data', title: 'البيانات' }
  ];

  var route = { tab: 'home', stack: [] };
  var viewNode = null;

  function tabById(id) {
    return TABS.filter(function (tab) { return tab.id === id; })[0] || TABS[0];
  }

  function ctx() {
    return {
      go: go,
      refresh: render,
      openVehicle: openVehicle,
      openTypes: openTypes
    };
  }

  function go(tabId) {
    route = { tab: tabId, stack: [] };
    render();
  }

  function openVehicle(id) {
    route.stack.push({ name: 'vehicle', id: id });
    render();
  }

  function openTypes() {
    route.stack.push({ name: 'types' });
    render();
  }

  function back() {
    if (U.isSheetOpen()) { U.closeSheet(); return true; }
    if (route.stack.length) { route.stack.pop(); render(); return true; }
    if (route.tab !== 'home') { go('home'); return true; }
    return false;
  }

  function setAppbar(title, actions) {
    document.getElementById('appTitle').textContent = title;
    var box = document.getElementById('appActions');
    U.clear(box);
    (actions || []).forEach(function (action) { box.appendChild(action); });
    document.getElementById('backBtn').hidden = route.stack.length === 0;
  }

  function renderTabs() {
    var bar = document.getElementById('tabbar');
    U.clear(bar);
    TABS.forEach(function (tab) {
      var button = h('button', {
        class: 'tab',
        type: 'button',
        'data-tab': tab.id,
        'aria-current': route.tab === tab.id ? 'page' : null,
        onclick: function () { go(tab.id); }
      }, h('span', { html: H.icons.svg(tab.icon) }), h('span', { text: tab.label }));
      bar.appendChild(button);
    });
  }

  function render() {
    renderTabs();
    var top = route.stack.length ? route.stack[route.stack.length - 1] : null;
    var node;
    var actions = [];

    if (top && top.name === 'vehicle') {
      setAppbar('عربية', [
        U.iconBtn('edit', 'تعديل العربية', function () {
          H.screens.openVehicleForm(H.store.vehicleById(top.id), ctx());
        })
      ]);
      node = H.screens.vehicleDetail(ctx(), top.id);
    } else if (top && top.name === 'types') {
      setAppbar('أنواع التوريد', [
        U.iconBtn('plus', 'إضافة نوع', function () { H.screens.openTypeForm(null, ctx()); })
      ]);
      node = H.screens.types(ctx());
    } else {
      var tab = tabById(route.tab);
      if (tab.id === 'loads') {
        actions.push(U.iconBtn('plus', 'تسجيل تكعيبة', function () { H.screens.openLoadForm(null, ctx()); }));
      }
      if (tab.id === 'vehicles') {
        actions.push(U.iconBtn('plus', 'إضافة عربية', function () { H.screens.openVehicleForm(null, ctx()); }));
      }
      setAppbar(tab.title, actions);
      if (tab.id === 'home') { node = H.screens.home(ctx()); }
      else if (tab.id === 'loads') { node = H.screens.loads(ctx()); }
      else if (tab.id === 'vehicles') { node = H.screens.vehicles(ctx()); }
      else if (tab.id === 'reports') { node = H.screens.reports(ctx()); }
      else { node = H.screens.data(ctx()); }
    }

    var view = document.getElementById('view');
    var pendingFocus = view.dataset.pendingFocus || '';
    U.clear(view);
    viewNode = node;
    view.appendChild(node);
    view.scrollTop = 0;
    // Typing in a search field re-renders the screen; put the caret back where
    // the user left it instead of dropping focus on every keystroke.
    if (pendingFocus) {
      var field = document.getElementById(pendingFocus);
      if (field) {
        field.focus();
        try { field.setSelectionRange(field.value.length, field.value.length); } catch (error) { /* not a text field */ }
      }
      view.dataset.pendingFocus = '';
    }
  }

  // The data screen needs to reach the types screen, which is a stack screen.
  H.screens.openTypes = openTypes;

  function handleBack() {
    return back() ? 'handled' : 'exit';
  }

  function boot() {
    window.addEventListener('error', function (event) {
      if (window.console && window.console.error) {
        window.console.error(event && event.message ? event.message : event);
      }
      U.toast('حصل خطأ، جرّب تاني');
    });
    H.store.load();

    var params = window.location.search.replace(/^\?/, '').split('&');
    params.forEach(function (pair) {
      var bits = pair.split('=');
      if (bits[0] === 'fixture' && window.__FIXTURES && window.__FIXTURES[bits[1]]) {
        H.store.replaceState(window.__FIXTURES[bits[1]]);
      }
    });

    document.getElementById('backBtn').innerHTML = H.icons.svg('back');
    document.getElementById('backBtn').addEventListener('click', function () { back(); });

    render();
  }

  H.app = {
    boot: boot,
    go: go,
    render: render,
    back: back,
    handleBack: handleBack,
    openVehicle: openVehicle,
    openTypes: openTypes,
    ctx: ctx,
    route: function () { return route; },
    view: function () { return viewNode; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.H = window.H || {});
