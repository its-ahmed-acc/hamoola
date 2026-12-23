/* legacy.js - reading the old حمولة 1.0.1 backup and its AsyncStorage record
 * shape. The old app stored an array of records under
 * "@hamoola/fleet-records:v1", each record like:
 *   {id, plateNumber, capacityM3, trailerNumber, trailerCapacityM3,
 *    supplyTypes: ["تربة ورمال", ...], notes, createdAt, updatedAt, version}
 * It exported the same array as a JSON backup. Nothing is overwritten: a
 * vehicle whose plate already exists is skipped, as the old app did. */
(function (H) {
  'use strict';

  var F = H.format;

  function pick(record, names) {
    for (var i = 0; i < names.length; i += 1) {
      var value = record[names[i]];
      if (value !== undefined && value !== null && String(value).trim() !== '') { return value; }
    }
    return '';
  }

  function asRecordList(value) {
    if (Array.isArray(value)) { return value; }
    if (!value || typeof value !== 'object') { return null; }
    if (Array.isArray(value.records)) { return value.records; }
    if (value.data && Array.isArray(value.data.records)) { return value.data.records; }
    if (value.state && Array.isArray(value.state.records)) { return value.state.records; }
    if (value.data && Array.isArray(value.data.vehicles)) { return null; }
    return null;
  }

  function looksLikeOldRecord(item) {
    return !!item && typeof item === 'object' && (
      item.plateNumber !== undefined || item.trailerNumber !== undefined || item.supplyTypes !== undefined
    );
  }

  /* Accepts a parsed JSON value in any of the shapes the old app or a browser
   * storage dump can produce, and returns the record array or null. */
  function extractRecords(value, depth) {
    var level = depth || 0;
    if (level > 4) { return null; }

    var list = asRecordList(value);
    if (list && list.some(looksLikeOldRecord)) { return list; }

    if (Array.isArray(value)) {
      if (value.some(looksLikeOldRecord)) { return value; }
      // [[key, value], ...] storage dump
      for (var i = 0; i < value.length; i += 1) {
        var pair = value[i];
        if (Array.isArray(pair) && pair.length === 2) {
          var candidate = pair[1];
          if (typeof candidate === 'string') {
            var text = candidate.trim();
            if (text.charAt(0) === '[' || text.charAt(0) === '{') {
              try { candidate = JSON.parse(text); } catch (e) { candidate = null; }
            }
          }
          if (candidate) {
            var inner = extractRecords(candidate, level + 1);
            if (inner) { return inner; }
          }
        }
      }
      return null;
    }

    if (!value || typeof value !== 'object') { return null; }

    if (typeof value.value === 'string') {
      try {
        var parsed = JSON.parse(value.value);
        var fromString = extractRecords(parsed, level + 1);
        if (fromString) { return fromString; }
      } catch (e) { /* not JSON, keep looking */ }
    }
    if (value.value && typeof value.value === 'object') {
      var fromObject = extractRecords(value.value, level + 1);
      if (fromObject) { return fromObject; }
    }
    var keys = Object.keys(value);
    for (var k = 0; k < keys.length; k += 1) {
      var child = value[keys[k]];
      if (typeof child === 'string' && child.length > 1) {
        var trimmed = child.trim();
        if (trimmed.charAt(0) === '[' || trimmed.charAt(0) === '{') {
          try {
            var parsedChild = extractRecords(JSON.parse(trimmed), level + 1);
            if (parsedChild) { return parsedChild; }
          } catch (e) { /* not JSON */ }
        }
      } else if (child && typeof child === 'object') {
        var found = extractRecords(child, level + 1);
        if (found) { return found; }
      }
    }
    return null;
  }

  function detect(value) {
    if (value && typeof value === 'object' && value.format === 'hamoola-backup' && value.data && Array.isArray(value.data.vehicles)) {
      return 'backup-v2';
    }
    var records = extractRecords(value, 0);
    if (records) { return 'legacy'; }
    if (value && typeof value === 'object' && (Array.isArray(value.vehicles) || (value.data && Array.isArray(value.data.vehicles)))) {
      return 'state-v2';
    }
    return 'unknown';
  }

  /* Maps one old record to the new vehicle shape. */
  function mapRecord(record) {
    var supplyNames = record.supplyTypes;
    if (typeof supplyNames === 'string') { supplyNames = supplyNames.split(/[,،]/); }
    if (!Array.isArray(supplyNames)) { supplyNames = []; }
    return {
      plate: F.collapse(F.toLatinDigits(pick(record, ['plateNumber', 'plate', 'number', 'vehicleNumber']))),
      capacityRaw: pick(record, ['capacityM3', 'capacity', 'capacity_m3', 'totalCapacity']),
      trailerNo: F.collapse(F.toLatinDigits(pick(record, ['trailerNumber', 'trailer', 'trailerNo']))),
      trailerCapacityRaw: pick(record, ['trailerCapacityM3', 'trailerCapacity', 'trailer_capacity']),
      supplyTypes: supplyNames.map(function (name) { return F.collapse(F.toLatinDigits(name)); }).filter(Boolean),
      notes: F.collapse(pick(record, ['notes', 'note'])),
      createdAt: pick(record, ['createdAt', 'created_at', 'savedAt'])
    };
  }

  function importRecords(records) {
    var store = H.store;
    var report = { added: 0, skipped: 0, typesAdded: 0, loadsAdded: 0, errors: [] };
    var existing = {};
    store.vehicles().forEach(function (v) { existing[F.plateKey(v.plate)] = true; });
    var typesBefore = store.supplyTypes().length;

    records.forEach(function (raw, index) {
      var mapped = mapRecord(raw);
      if (!mapped.plate) {
        report.errors.push('سجل رقم ' + (index + 1) + ' من غير رقم عربية');
        return;
      }
      var key = F.plateKey(mapped.plate);
      if (existing[key]) { report.skipped += 1; return; }
      var typeIds = mapped.supplyTypes.map(function (name) { return store.ensureSupplyTypeByName(name); }).filter(Boolean);
      var capacity = mapped.capacityRaw === '' ? '' : String(mapped.capacityRaw);
      var trailerCapacity = mapped.trailerCapacityRaw === '' ? '' : String(mapped.trailerCapacityRaw);
      var result = store.addVehicle({
        plate: mapped.plate,
        capacity: capacity,
        trailerNo: mapped.trailerNo,
        trailerCapacity: trailerCapacity,
        status: 'active',
        supplyTypeIds: typeIds,
        notes: mapped.notes
      });
      if (result.ok) {
        report.added += 1;
        existing[key] = true;
      } else {
        report.errors.push(mapped.plate + ': ' + (result.errors.plate || result.errors.form || 'تعذر الحفظ'));
      }
    });

    report.typesAdded = Math.max(0, store.supplyTypes().length - typesBefore);
    return report;
  }

  function importJSON(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) {
      return { ok: false, code: 'json', message: 'الملف مش JSON صالح' };
    }
    var kind = detect(parsed);
    if (kind === 'backup-v2') {
      var merged = {
        vehicles: parsed.data.vehicles,
        supplyTypes: parsed.data.supplyTypes || [],
        loads: parsed.data.loads || []
      };
      var replaced = H.store.replaceState(merged);
      if (!replaced.ok) { return { ok: false, code: 'state', message: 'تعذر استرجاع النسخة' }; }
      return {
        ok: true,
        kind: 'backup-v2',
        message: 'تم استرجاع النسخة: ' + merged.vehicles.length + ' عربية و' + merged.loads.length + ' تكعيبة'
      };
    }
    if (kind === 'state-v2') {
      var payload = parsed.data && Array.isArray(parsed.data.vehicles) ? parsed.data : parsed;
      var done = H.store.replaceState(payload);
      if (!done.ok) { return { ok: false, code: 'state', message: 'تعذر استرجاع النسخة' }; }
      return { ok: true, kind: 'state-v2', message: 'تم استرجاع البيانات' };
    }
    if (kind === 'legacy') {
      var records = extractRecords(parsed, 0);
      var report = importRecords(records);
      return {
        ok: true,
        kind: 'legacy',
        report: report,
        message: 'تم الاستيراد: ' + report.added + ' عربية جديدة، ' + report.skipped + ' موجودة بالفعل' +
          (report.typesAdded ? '، و' + report.typesAdded + ' نوع توريد' : '')
      };
    }
    return { ok: false, code: 'shape', message: 'الملف مش نسخة من التطبيق القديم ولا من حمولة' };
  }

  H.legacy = {
    detect: detect,
    extractRecords: extractRecords,
    mapRecord: mapRecord,
    importRecords: importRecords,
    importJSON: importJSON
  };
})(window.H = window.H || {});
