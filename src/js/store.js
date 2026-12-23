/* store.js - the single source of truth. State lives in localStorage, every
 * write validates first, and a corrupt store is never silently thrown away. */
(function (H) {
  'use strict';

  var F = H.format;
  var KEY = 'hamoola:erp:v2';
  var RAW_KEY = 'hamoola:erp:v2:unreadable';
  var listeners = [];
  var loadIssue = null;
  var memoryOnly = false;
  var memoryRaw = null;

  function nowISO() { return new Date().toISOString(); }

  function emptyState() {
    return {
      version: 2,
      vehicles: [],
      supplyTypes: [],
      loads: [],
      meta: { createdAt: nowISO(), updatedAt: nowISO() }
    };
  }

  var state = emptyState();

  function newId(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function storage() {
    try {
      var s = window.localStorage;
      var probe = '__hamoola_probe__';
      s.setItem(probe, '1');
      s.removeItem(probe);
      return s;
    } catch (e) {
      memoryOnly = true;
      return null;
    }
  }

  function readRaw() {
    var s = storage();
    if (!s) { return memoryRaw; }
    return s.getItem(KEY);
  }

  function writeRaw(text) {
    var s = storage();
    if (!s) { memoryRaw = text; return { ok: true, memoryOnly: true }; }
    try {
      s.setItem(KEY, text);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : 'write failed' };
    }
  }

  function asString(value, max) {
    var text = F.collapse(value);
    if (max && text.length > max) { text = text.slice(0, max); }
    return text;
  }

  function asQty(value) {
    if (typeof value === 'number' && isFinite(value)) {
      return Math.round(value);
    }
    var parsed = F.parseQty(value);
    return parsed.ok ? parsed.value : 0;
  }

  function normalizeVehicle(raw) {
    var v = raw && typeof raw === 'object' ? raw : {};
    var types = Array.isArray(v.supplyTypeIds) ? v.supplyTypeIds.filter(function (t) { return typeof t === 'string'; }) : [];
    return {
      id: typeof v.id === 'string' && v.id ? v.id : newId('veh'),
      plate: asString(v.plate, 40),
      capacity: asQty(v.capacity),
      trailerNo: asString(v.trailerNo, 40),
      trailerCapacity: asQty(v.trailerCapacity),
      status: v.status === 'stopped' ? 'stopped' : 'active',
      supplyTypeIds: types,
      notes: asString(v.notes, 500),
      createdAt: typeof v.createdAt === 'string' ? v.createdAt : nowISO(),
      updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : nowISO()
    };
  }

  function normalizeSupplyType(raw) {
    var t = raw && typeof raw === 'object' ? raw : {};
    return {
      id: typeof t.id === 'string' && t.id ? t.id : newId('typ'),
      name: asString(t.name, 60),
      createdAt: typeof t.createdAt === 'string' ? t.createdAt : nowISO()
    };
  }

  function normalizeLoad(raw) {
    var l = raw && typeof raw === 'object' ? raw : {};
    var date = F.isValidISO(l.date) ? l.date : F.todayISO();
    return {
      id: typeof l.id === 'string' && l.id ? l.id : newId('lod'),
      date: date,
      vehicleId: typeof l.vehicleId === 'string' ? l.vehicleId : '',
      supplyTypeId: typeof l.supplyTypeId === 'string' ? l.supplyTypeId : '',
      qty: asQty(l.qty),
      notes: asString(l.notes, 300),
      createdAt: typeof l.createdAt === 'string' ? l.createdAt : nowISO(),
      updatedAt: typeof l.updatedAt === 'string' ? l.updatedAt : nowISO()
    };
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.vehicles) || !Array.isArray(raw.loads)) {
      return null;
    }
    var next = {
      version: 2,
      vehicles: raw.vehicles.map(normalizeVehicle).filter(function (v) { return v.plate !== ''; }),
      supplyTypes: (Array.isArray(raw.supplyTypes) ? raw.supplyTypes : []).map(normalizeSupplyType).filter(function (t) { return t.name !== ''; }),
      loads: raw.loads.map(normalizeLoad).filter(function (l) { return l.vehicleId !== '' && l.qty > 0; }),
      meta: {
        createdAt: raw.meta && typeof raw.meta.createdAt === 'string' ? raw.meta.createdAt : nowISO(),
        updatedAt: raw.meta && typeof raw.meta.updatedAt === 'string' ? raw.meta.updatedAt : nowISO()
      }
    };
    return next;
  }

  function load() {
    var raw = readRaw();
    loadIssue = null;
    if (!raw) { state = emptyState(); return; }
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    var next = normalizeState(parsed);
    if (!next) {
      var s = storage();
      if (s) { try { s.setItem(RAW_KEY, raw); } catch (e) { /* keep going */ } }
      state = emptyState();
      loadIssue = 'unreadable';
      return;
    }
    state = next;
  }

  function emit() {
    listeners.forEach(function (fn) {
      try { fn(state); } catch (e) { /* a broken listener must not stop a save */ }
    });
  }

  function save() {
    state.meta.updatedAt = nowISO();
    var result = writeRaw(JSON.stringify(state));
    if (!result.ok) { return result; }
    emit();
    return result;
  }

  function subscribe(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (other) { return other !== fn; });
    };
  }

  /* ------------------------------------------------------------ selectors */

  function vehicles() { return state.vehicles.slice(); }
  function supplyTypes() { return state.supplyTypes.slice(); }
  function loads() { return state.loads.slice(); }
  function getState() { return state; }
  function issue() { return loadIssue; }
  function isMemoryOnly() { return memoryOnly; }

  function vehicleById(id) {
    return state.vehicles.filter(function (v) { return v.id === id; })[0] || null;
  }

  function supplyTypeById(id) {
    return state.supplyTypes.filter(function (t) { return t.id === id; })[0] || null;
  }

  function supplyTypeName(id) {
    var t = supplyTypeById(id);
    return t ? t.name : '';
  }

  function vehicleName(id) {
    var v = vehicleById(id);
    return v ? v.plate : '';
  }

  function sortedLoads(list) {
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
      if (a.createdAt !== b.createdAt) { return a.createdAt < b.createdAt ? 1 : -1; }
      return 0;
    });
  }

  function filterLoads(filter) {
    var f = filter || {};
    return sortedLoads(state.loads.filter(function (l) {
      if (!F.inRange(l.date, f.from, f.to)) { return false; }
      if (f.vehicleId && l.vehicleId !== f.vehicleId) { return false; }
      if (f.supplyTypeId && l.supplyTypeId !== f.supplyTypeId) { return false; }
      if (f.text && !F.matches(vehicleName(l.vehicleId) + ' ' + supplyTypeName(l.supplyTypeId) + ' ' + l.notes, f.text)) {
        return false;
      }
      return true;
    }));
  }

  function totals(list) {
    var count = 0;
    var qty = 0;
    list.forEach(function (l) { count += 1; qty += l.qty; });
    return { count: count, qty: qty };
  }

  function groupByDate(list) {
    var groups = [];
    var index = {};
    sortedLoads(list).forEach(function (l) {
      if (!index[l.date]) {
        index[l.date] = { date: l.date, items: [], qty: 0, count: 0 };
        groups.push(index[l.date]);
      }
      index[l.date].items.push(l);
      index[l.date].qty += l.qty;
      index[l.date].count += 1;
    });
    return groups;
  }

  function byVehicle(list) {
    var rows = state.vehicles.map(function (v) {
      return { id: v.id, label: v.plate, count: 0, qty: 0 };
    });
    var index = {};
    rows.forEach(function (r) { index[r.id] = r; });
    list.forEach(function (l) {
      var row = index[l.vehicleId];
      if (!row) {
        row = { id: l.vehicleId, label: vehicleName(l.vehicleId) || 'عربية محذوفة', count: 0, qty: 0 };
        index[l.vehicleId] = row;
        rows.push(row);
      }
      row.count += 1;
      row.qty += l.qty;
    });
    return rows.filter(function (r) { return r.count > 0; }).sort(function (a, b) { return b.qty - a.qty || b.count - a.count; });
  }

  function bySupplyType(list) {
    var rows = state.supplyTypes.map(function (t) {
      return { id: t.id, label: t.name, count: 0, qty: 0 };
    });
    var index = {};
    rows.forEach(function (r) { index[r.id] = r; });
    list.forEach(function (l) {
      var row = index[l.supplyTypeId];
      if (!row) {
        row = { id: l.supplyTypeId, label: supplyTypeName(l.supplyTypeId) || 'نوع محذوف', count: 0, qty: 0 };
        index[l.supplyTypeId] = row;
        rows.push(row);
      }
      row.count += 1;
      row.qty += l.qty;
    });
    return rows.filter(function (r) { return r.count > 0; }).sort(function (a, b) { return b.qty - a.qty || b.count - a.count; });
  }

  function typesForVehicle(vehicleId) {
    var vehicle = vehicleId ? vehicleById(vehicleId) : null;
    var allowed = vehicle && vehicle.supplyTypeIds && vehicle.supplyTypeIds.length ? vehicle.supplyTypeIds : null;
    if (!allowed) { return supplyTypes(); }
    return state.supplyTypes.filter(function (type) { return allowed.indexOf(type.id) !== -1; });
  }

  function allowTypeForVehicle(vehicleId, typeId) {
    var vehicle = vehicleById(vehicleId);
    if (!vehicle || !supplyTypeById(typeId)) { return { ok: false }; }
    if (vehicle.supplyTypeIds.indexOf(typeId) === -1) {
      vehicle.supplyTypeIds.push(typeId);
      vehicle.updatedAt = nowISO();
      save();
    }
    return { ok: true };
  }

  function searchVehicles(query) {
    return state.vehicles.filter(function (v) {
      return F.matches(v.plate + ' ' + v.trailerNo + ' ' + v.notes, query);
    });
  }

  function loadsForVehicle(vehicleId) {
    return sortedLoads(state.loads.filter(function (l) { return l.vehicleId === vehicleId; }));
  }

  function loadCountForVehicle(vehicleId) {
    return state.loads.filter(function (l) { return l.vehicleId === vehicleId; }).length;
  }

  function loadCountForSupplyType(typeId) {
    return state.loads.filter(function (l) { return l.supplyTypeId === typeId; }).length;
  }

  /* ------------------------------------------------------------ mutations */

  function validateVehicle(input, ignoreId) {
    var errors = {};
    var plate = asString(input.plate, 40);
    if (!plate) { errors.plate = 'اكتب رقم العربية'; }
    var key = F.plateKey(plate);
    var clash = state.vehicles.filter(function (v) { return v.id !== ignoreId && F.plateKey(v.plate) === key; })[0];
    if (key && clash) { errors.plate = 'الرقم ده مسجل لعربية تانية'; }
    if (input.capacity && F.collapse(input.capacity) !== '' && !F.parseQty(input.capacity).ok) {
      errors.capacity = 'السعة لازم رقم أكبر من صفر';
    }
    if (input.trailerCapacity && F.collapse(input.trailerCapacity) !== '' && !F.parseQty(input.trailerCapacity).ok) {
      errors.trailerCapacity = 'سعة المقطورة لازم رقم أكبر من صفر';
    }
    return errors;
  }

  function vehiclePayload(input) {
    var capacity = F.collapse(input.capacity) === '' ? 0 : (F.parseQty(input.capacity).value || 0);
    var trailerCapacity = F.collapse(input.trailerCapacity) === '' ? 0 : (F.parseQty(input.trailerCapacity).value || 0);
    return {
      plate: asString(input.plate, 40),
      capacity: capacity,
      trailerNo: asString(input.trailerNo, 40),
      trailerCapacity: trailerCapacity,
      status: input.status === 'stopped' ? 'stopped' : 'active',
      supplyTypeIds: Array.isArray(input.supplyTypeIds) ? input.supplyTypeIds : [],
      notes: asString(input.notes, 500)
    };
  }

  function addVehicle(input) {
    var errors = validateVehicle(input, null);
    if (Object.keys(errors).length) { return { ok: false, errors: errors }; }
    var vehicle = normalizeVehicle(vehiclePayload(input));
    state.vehicles.push(vehicle);
    var saved = save();
    if (!saved.ok) { return { ok: false, errors: { form: saved.error } }; }
    return { ok: true, id: vehicle.id };
  }

  function updateVehicle(id, input) {
    var current = vehicleById(id);
    if (!current) { return { ok: false, errors: { form: 'العربية مش موجودة' } }; }
    var errors = validateVehicle(input, id);
    if (Object.keys(errors).length) { return { ok: false, errors: errors }; }
    var payload = vehiclePayload(input);
    Object.keys(payload).forEach(function (k) { current[k] = payload[k]; });
    current.updatedAt = nowISO();
    var saved = save();
    if (!saved.ok) { return { ok: false, errors: { form: saved.error } }; }
    return { ok: true, id: id };
  }

  function deleteVehicle(id) {
    var loadsCount = loadCountForVehicle(id);
    state.vehicles = state.vehicles.filter(function (v) { return v.id !== id; });
    state.loads = state.loads.filter(function (l) { return l.vehicleId !== id; });
    var saved = save();
    return { ok: saved.ok, loads: loadsCount };
  }

  function validateLoad(input) {
    var errors = {};
    var date = F.parseDate(input.date);
    if (!date.ok) { errors.date = 'التاريخ غير صحيح'; }
    if (!input.vehicleId || !vehicleById(input.vehicleId)) { errors.vehicleId = 'اختر العربية'; }
    if (!input.supplyTypeId || !supplyTypeById(input.supplyTypeId)) { errors.supplyTypeId = 'اختر نوع التوريد'; }
    var qty = F.parseQty(input.qty);
    if (!qty.ok) {
      errors.qty = qty.code === 'empty' ? 'اكتب الكمية' : 'الكمية لازم رقم أكبر من صفر';
    }
    return { errors: errors, date: date, qty: qty };
  }

  function addLoad(input) {
    var check = validateLoad(input);
    if (Object.keys(check.errors).length) { return { ok: false, errors: check.errors }; }
    var record = normalizeLoad({
      date: check.date.iso,
      vehicleId: input.vehicleId,
      supplyTypeId: input.supplyTypeId,
      qty: check.qty.value,
      notes: input.notes
    });
    state.loads.push(record);
    var saved = save();
    if (!saved.ok) { return { ok: false, errors: { form: saved.error } }; }
    return { ok: true, id: record.id };
  }

  function updateLoad(id, input) {
    var current = state.loads.filter(function (l) { return l.id === id; })[0];
    if (!current) { return { ok: false, errors: { form: 'التكعيبة مش موجودة' } }; }
    var check = validateLoad(input);
    if (Object.keys(check.errors).length) { return { ok: false, errors: check.errors }; }
    current.date = check.date.iso;
    current.vehicleId = input.vehicleId;
    current.supplyTypeId = input.supplyTypeId;
    current.qty = check.qty.value;
    current.notes = asString(input.notes, 300);
    current.updatedAt = nowISO();
    var saved = save();
    if (!saved.ok) { return { ok: false, errors: { form: saved.error } }; }
    return { ok: true, id: id };
  }

  function deleteLoad(id) {
    state.loads = state.loads.filter(function (l) { return l.id !== id; });
    var saved = save();
    return { ok: saved.ok };
  }

  function addSupplyType(name) {
    var clean = asString(name, 60);
    if (!clean) { return { ok: false, errors: { name: 'اكتب اسم النوع' } }; }
    var clash = state.supplyTypes.filter(function (t) { return F.collapse(t.name) === clean; })[0];
    if (clash) { return { ok: false, errors: { name: 'النوع ده موجود بالفعل' } }; }
    var type = normalizeSupplyType({ name: clean });
    state.supplyTypes.push(type);
    var saved = save();
    if (!saved.ok) { return { ok: false, errors: { form: saved.error } }; }
    return { ok: true, id: type.id };
  }

  function renameSupplyType(id, name) {
    var current = supplyTypeById(id);
    if (!current) { return { ok: false, errors: { form: 'النوع مش موجود' } }; }
    var clean = asString(name, 60);
    if (!clean) { return { ok: false, errors: { name: 'اكتب اسم النوع' } }; }
    var clash = state.supplyTypes.filter(function (t) { return t.id !== id && F.collapse(t.name) === clean; })[0];
    if (clash) { return { ok: false, errors: { name: 'النوع ده موجود بالفعل' } }; }
    current.name = clean;
    var saved = save();
    return { ok: saved.ok, errors: saved.ok ? {} : { form: saved.error } };
  }

  function deleteSupplyType(id) {
    var used = loadCountForSupplyType(id);
    if (used > 0) { return { ok: false, used: used }; }
    state.supplyTypes = state.supplyTypes.filter(function (t) { return t.id !== id; });
    state.vehicles.forEach(function (v) {
      v.supplyTypeIds = v.supplyTypeIds.filter(function (t) { return t !== id; });
    });
    var saved = save();
    return { ok: saved.ok, used: 0 };
  }

  function ensureSupplyTypeByName(name) {
    var clean = asString(name, 60);
    if (!clean) { return null; }
    var existing = state.supplyTypes.filter(function (t) { return F.collapse(t.name) === clean; })[0];
    if (existing) { return existing.id; }
    var type = normalizeSupplyType({ name: clean });
    state.supplyTypes.push(type);
    return type.id;
  }

  function replaceState(next) {
    var normalized = normalizeState(next);
    if (!normalized) { return { ok: false }; }
    state = normalized;
    var saved = save();
    return { ok: saved.ok };
  }

  function exportPayload() {
    return {
      app: 'حمولة',
      format: 'hamoola-backup',
      version: 2,
      exportedAt: nowISO(),
      data: {
        vehicles: state.vehicles,
        supplyTypes: state.supplyTypes,
        loads: state.loads
      }
    };
  }

  function clearAll() {
    state = emptyState();
    var saved = save();
    return { ok: saved.ok };
  }

  H.store = {
    KEY: KEY,
    RAW_KEY: RAW_KEY,
    load: load,
    save: save,
    subscribe: subscribe,
    getState: getState,
    issue: issue,
    isMemoryOnly: isMemoryOnly,
    vehicles: vehicles,
    supplyTypes: supplyTypes,
    loads: loads,
    vehicleById: vehicleById,
    supplyTypeById: supplyTypeById,
    supplyTypeName: supplyTypeName,
    vehicleName: vehicleName,
    sortedLoads: sortedLoads,
    filterLoads: filterLoads,
    totals: totals,
    groupByDate: groupByDate,
    byVehicle: byVehicle,
    bySupplyType: bySupplyType,
    loadsForVehicle: loadsForVehicle,
    typesForVehicle: typesForVehicle,
    allowTypeForVehicle: allowTypeForVehicle,
    searchVehicles: searchVehicles,
    loadCountForVehicle: loadCountForVehicle,
    loadCountForSupplyType: loadCountForSupplyType,
    addVehicle: addVehicle,
    updateVehicle: updateVehicle,
    deleteVehicle: deleteVehicle,
    addLoad: addLoad,
    updateLoad: updateLoad,
    deleteLoad: deleteLoad,
    addSupplyType: addSupplyType,
    renameSupplyType: renameSupplyType,
    deleteSupplyType: deleteSupplyType,
    ensureSupplyTypeByName: ensureSupplyTypeByName,
    replaceState: replaceState,
    exportPayload: exportPayload,
    clearAll: clearAll
  };
})(window.H = window.H || {});
