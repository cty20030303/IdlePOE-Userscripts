// ==UserScript==
// @name         储藏装备管理
// @namespace    fpoe.local.stash
// @version      1.15.3
// @description  【基于他人脚本修改】装备与技能石仓库、多选原生批量通货/品质/丢弃、原生操作同步、拖动分类和高级查询
// @match        https://poe.faith.wang/*
// @run-at       document-idle
// @grant        none
// @license MIT
// @author cty200303gmail.com
// @updateURL https://raw.githubusercontent.com/cty20030303/IdlePOE-Userscripts/main/IdlePOE-stash-manager.user.js
// @downloadURL https://raw.githubusercontent.com/cty20030303/IdlePOE-Userscripts/main/IdlePOE-stash-manager.user.js
// ==/UserScript==
/*
仅在 GitHub 维护，请勿同步到 OpenUserJS。
本版基于他人的《储藏装备管理》修改。原作者及原始授权待核实，原作权利归原作者所有。
脚本头部账号为修改维护者。以下 MIT 许可仅适用于维护者自行编写的修改部分。

MIT License
Copyright (c) 2026 cty200303gmail.com (modifications only)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

/* The core is also exported to Node for protocol and reconciliation tests. */
(function () {
  'use strict';
  const Core = (() => {
    // Same masks as the assistant/native inventory selector; keep decimal strings for 64-bit values.
    const types = [['2305843009213726719','所有武器'],['511','单手武器'],['2305843009213726208','双手武器'],['2017823749294482432','所有防具'],['844424930131968','所有饰品'],['1','单手剑'],['2','单手斧'],['4','法杖'],['8','爪'],['16','匕首'],['32','细剑'],['64','单手锤'],['128','短杖'],['256','符文匕首'],['512','弓'],['1024','长杖'],['2048','双手剑'],['4096','双手斧'],['8192','双手锤'],['16384','战杖'],['2064384','手套'],['132120576','鞋子'],['17045651456','胸甲'],['288231458483470336','头部'],['69269232549888','盾牌'],['70368744177664','箭袋'],['140737488355328','腰带'],['281474976710656','项链'],['562949953421312','戒指'],['72057594037927936','珠宝'],['1125899906842624','药剂'],['2251799813685248','生命药剂'],['4503599627370496','魔力药剂'],['9007199254740992','复合药剂'],['18014398509481984','功能药剂'],['144115188075855872','酊剂'],['2305843009213693952','鱼竿']];
    const armorMask = String(0xfc00000000n | 17045651456n | 2064384n | 132120576n | 69269232549888n | 70368744177664n | (7n << 58n));
    const normalizeType = value => String(value) === '2017823749294482432' ? armorMask : String(value);
    types.find(t => t[1] === '所有防具')[0] = armorMask;
    const id = item => String(item.id);
    const empty = () => ({ version: 1, tabs: [], assignments: {}, items: [], syncedAt: 0 });
    // Timestamp throttle with a single trailing wake-up per account. New
    // responses can trigger an eligible flush directly; no periodic polling.
    function createBatchGate(action, interval, { hasWork, now = () => globalThis.performance?.now() ?? Date.now(), schedule = setTimeout, cancel = clearTimeout } = {}) {
      const lanes = new Map();
      const request = key => {
        let lane = lanes.get(key);
        if (!lane) { lane = { last: -Infinity, running: false, wake: null }; lanes.set(key, lane); }
        if (!hasWork(key) || lane.running) return;
        const remaining = Math.max(0, interval - (now() - lane.last));
        if (remaining > 0) {
          if (lane.wake === null) lane.wake = schedule(() => { lane.wake = null; request(key); }, remaining);
          return;
        }
        if (lane.wake !== null) { cancel(lane.wake); lane.wake = null; }
        lane.running = true; lane.last = now();
        Promise.resolve().then(() => action(key)).finally(() => { lane.running = false; if (hasWork(key)) request(key); }).catch(() => {});
        // Retain timestamps across serial requests, without retaining old roles.
        if (lanes.size > 8) for (const [oldKey, old] of lanes) {
          if (oldKey !== key && !old.running && old.wake === null && !hasWork(oldKey)) lanes.delete(oldKey);
          if (lanes.size <= 8) break;
        }
      };
      return { request };
    }
    // Lossless per-chunk unique templates. Unknown fields remain in the delta.
    function itemDelta(base, value, codec) {
      if (Object.is(base, value)) return null;
      if (value && typeof value === 'object' && codec?.valueIndexes.size) {
        const key = JSON.stringify(value), index = codec.valueIndexes.get(key);
        if (index !== undefined) return JSON.stringify(base) === key ? null : [3, index];
      }
      if (!base || !value || typeof base !== 'object' || typeof value !== 'object' || Array.isArray(base) !== Array.isArray(value)) return [0, value];
      const patch = {}, removed = Object.keys(base).filter(key => !Object.hasOwn(value, key));
      for (const key of Object.keys(value)) {
        const delta = Object.hasOwn(base, key) ? itemDelta(base[key], value[key], codec) : [0, value[key]];
        if (delta) Object.defineProperty(patch, key, { value: delta, enumerable: true });
      }
      if (!removed.length && !Object.keys(patch).length && (!Array.isArray(value) || base.length === value.length)) return null;
      const delta = [Array.isArray(value) ? 2 : 1, patch, Array.isArray(value) ? value.length : removed];
      return JSON.stringify(delta).length < JSON.stringify(value).length + 4 ? delta : [0, value];
    }
    // Copy each object only once. Strings are immutable and can safely share storage;
    // arrays/objects are always independent, including nested Roll values.
    function setItemField(object, key, value) {
      if (key === '__proto__') Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
      else object[key] = value;
    }
    function copyItemValue(value, pool) {
      if (typeof value === 'string' && pool && value.length > 3 && !/^[a-f0-9]{24}$/.test(value)) {
        const shared = pool.get(value);
        if (shared !== undefined) return shared;
        if (pool.size < 8192) pool.set(value, value);
        return value;
      }
      if (!value || typeof value !== 'object') return value;
      if (Array.isArray(value)) return value.map(child => copyItemValue(child, pool));
      const result = {};
      for (const key of Object.keys(value)) setItemField(result, key, copyItemValue(value[key], pool));
      return result;
    }
    function applyItemDelta(base, delta, pool, values = []) {
      if (!delta) return copyItemValue(base, pool);
      if (delta[0] === 0) return copyItemValue(delta[1], pool);
      if (delta[0] === 3) {
        if (!Object.hasOwn(values, delta[1])) throw Error('暗金缓存缺少共享字段');
        return copyItemValue(values[delta[1]], pool);
      }
      const patch = delta[1], array = delta[0] === 2;
      const result = array ? new Array(delta[2]) : {}, removed = array ? null : new Set(delta[2]);
      for (const key of Object.keys(base)) {
        if (array ? Number(key) >= delta[2] : removed.has(key)) continue;
        setItemField(result, key, applyItemDelta(base[key], patch[key], pool, values));
      }
      for (const key of Object.keys(patch)) if (!Object.hasOwn(base, key)) setItemField(result, key, applyItemDelta(undefined, patch[key], pool, values));
      return result;
    }
    function compactableItem(value, seen = new WeakSet()) {
      if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
      if (typeof value === 'number') return Number.isFinite(value);
      if (typeof value !== 'object' || seen.has(value)) return false;
      if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype) return false;
      seen.add(value);
      const valid = (!Array.isArray(value) || Object.keys(value).length === value.length) && Object.values(value).every(child => compactableItem(child, seen));
      seen.delete(value);
      return valid;
    }
    const uniqueCompressionMinimum = 10;
    const uniqueGroupKey = item => JSON.stringify([item.uniqueId ?? null, item.name, item.baseId ?? item.baseName ?? null, String(item.equipmentType)]);
    function shareItemStrings(items) {
      const pool = new Map();
      const visit = value => {
        if (typeof value === 'string' && value.length > 3 && !/^[a-f0-9]{24}$/.test(value)) {
          if (pool.has(value)) return pool.get(value);
          if (pool.size < 8192) pool.set(value, value);
        } else if (value && typeof value === 'object' && !Object.isFrozen(value)) {
          for (const key of Object.keys(value)) value[key] = visit(value[key]);
        }
        return value;
      };
      for (const item of items) if (!pagedNodes.has(item) && Number(item.rarity) === 4 && compactableItem(item)) visit(item);
      return items;
    }
    function prepareItemCodec(items, minimum = uniqueCompressionMinimum) {
      const groups = new Map();
      for (const input of items) { const item = materializeItem(input); if (Number(item.rarity) === 4 && compactableItem(item)) {
        const key = uniqueGroupKey(item), group = groups.get(key);
        if (group) group.count++; else groups.set(key, { count: 1, item });
      } }
      const templates = [], indexes = new Map();
      for (const [key, group] of groups) if (group.count >= minimum) {
        indexes.set(key, templates.length); templates.push(group.item);
      }
      // Dictionary entries are exact repeated JSON subtrees observed in this inventory.
      // No affix catalog, item-specific rule or guessed defaults are involved.
      const repeats = new Map();
      const visit = value => {
        if (!value || typeof value !== 'object') return;
        const key = JSON.stringify(value);
        if (key.length >= 64 && key.length <= 2048) {
          const previous = repeats.get(key);
          if (previous) previous.count++; else repeats.set(key, { count: 1, value });
        }
        for (const child of Object.values(value)) visit(child);
      };
      for (const input of items) { const item = materializeItem(input); if (Number(item.rarity) === 4 && indexes.has(uniqueGroupKey(item)) && compactableItem(item)) {
        for (const child of Object.values(item)) visit(child);
      } }
      const values = [], valueIndexes = new Map();
      for (const [key, group] of repeats) if (group.count >= 10) { valueIndexes.set(key, values.length); values.push(group.value); }
      return { templates, indexes, values, valueIndexes };
    }
    const codecGrowth = new WeakMap();
    function extendItemCodec(codec, items, minimum = uniqueCompressionMinimum) {
      let pending = codecGrowth.get(codec);
      if (!pending) { pending = new Map(); codecGrowth.set(codec, pending); }
      const added = new Map();
      for (const input of items) {
        const item = materializeItem(input);
        if (Number(item.rarity) !== 4) continue;
        const key = uniqueGroupKey(item);
        if (codec.indexes.has(key) || added.has(key) || !compactableItem(item)) continue;
        let group = pending.get(key);
        if (!group) { group = { ids: new Set(), sample: copyItemValue(item) }; pending.set(key, group); }
        group.ids.add(item.id);
        if (group.ids.size >= minimum) { added.set(key, group.sample); pending.delete(key); }
        if (pending.size > 256) pending.delete(pending.keys().next().value);
      }
      if (!added.size) return codec;
      const templates = codec.templates.slice(), indexes = new Map(codec.indexes);
      for (const [key, sample] of added) { indexes.set(key, templates.length); templates.push(sample); }
      const next = { ...codec, templates, indexes }; codecGrowth.set(next, pending);
      return next;
    }
    function itemCodecFromTemplates(templates = [], values = []) {
      return { templates, indexes: new Map(templates.map((item, index) => [uniqueGroupKey(item), index])), values,
        valueIndexes: new Map(values.map((value, index) => [JSON.stringify(value), index])) };
    }
    function encodeItems(items, externalCodec) {
      items = items.map(materializeItem);
      const codec = externalCodec || prepareItemCodec(items);
      if (!codec.templates.length) return items;
      let compressed = 0, savedBytes = 0, rawBytes = 0;
      const entries = items.map(item => {
        const index = Number(item.rarity) === 4 ? codec.indexes.get(uniqueGroupKey(item)) : undefined;
        if (index === undefined || !compactableItem(item)) { savedBytes -= 4; return [0, item]; }
        const entry = [1, index, itemDelta(codec.templates[index], item, codec)];
        // Poorly shared/exceptional variants stay full without disabling neighbors.
        const fullSize = JSON.stringify(item).length, compactSize = JSON.stringify(entry).length;
        if (compactSize >= fullSize * 0.9) { savedBytes -= 4; return [0, item]; }
        savedBytes += fullSize - compactSize; rawBytes += fullSize;
        compressed++; return entry;
      });
      if (!compressed) return items;
      const packed = { uniqueCodec: 2, ...(externalCodec ? {} : { templates: codec.templates, values: codec.values }), entries };
      // External templates are amortized across the account, not duplicated per chunk.
      const templateBytes = externalCodec ? 0 : JSON.stringify([codec.templates, codec.values]).length;
      return savedBytes - templateBytes > Math.max(64, rawBytes * 0.1) ? packed : items;
    }
    function decodeItems(value, templates, pool = new Map(), values = []) {
      if (Array.isArray(value)) return value;
      if (![1, 2].includes(value?.uniqueCodec) || !Array.isArray(value.entries)) throw Error('暗金缓存格式异常');
      const bases = value.templates || templates;
      if (!Array.isArray(bases)) throw Error('暗金缓存缺少共享模板');
      return value.entries.map(entry => {
        if (entry[0] === 0) return entry[1];
        if (!bases[entry[1]]) throw Error('暗金缓存模板索引异常');
        return applyItemDelta(bases[entry[1]], entry[2], pool, value.values || values);
      });
    }
    // The inventory retains compact rows, not 23k expanded equipment objects.
    // Facades preserve existing callers; only the current working set is decoded.
    const pagedArrays = new WeakMap(), pagedNodes = new WeakMap();
    function materializeItem(item) {
      const node = pagedNodes.get(item);
      if (node) return pageValue(node);
      // A value update may spread a row into a new object. Unwrap its nested
      // facades before IndexedDB structured cloning, without cloning plain data.
      let result = item;
      if (item && typeof item === 'object') for (const key of Object.keys(item)) {
        const child = pagedNodes.get(item[key]);
        if (child) { if (result === item) result = { ...item }; setItemField(result, key, pageValue(child)); }
      }
      return result;
    }
    function pageRoot(store, index) {
      let value = store.cache.get(index);
      if (value) { store.cache.delete(index); store.cache.set(index, value); return value; }
      const row = store.rows[index], entry = row.raw ? null : JSON.parse(row.json);
      value = row.raw || (entry[0] === 0 ? entry[1] : applyItemDelta(store.templates[entry[1]], entry[2], store.strings, store.values));
      store.cache.set(index, value); store.decoded++;
      if (store.cache.size > store.limit) store.cache.delete(store.cache.keys().next().value);
      return value;
    }
    function pageValue(node) {
      let value = pageRoot(node.store, node.index);
      for (const key of node.path) value = value?.[key];
      return value;
    }
    function pageChanged(node) {
      const root = pageRoot(node.store, node.index), row = node.store.rows[node.index];
      // Mutations survive cache eviction, including nested Roll/array changes.
      if (compactableItem(root)) { row.json = JSON.stringify([0, root]); delete row.raw; }
      else { row.raw = root; delete row.json; }
      row.id = root.id;
    }
    const pageHandler = {
      get(target, key) {
        const node = pagedNodes.get(target);
        if (!node.path.length && key === 'id') return node.store.rows[node.index].id;
        if (!node.path.length && key === 'localSnapshotMissing') {
          const row = node.store.rows[node.index];
          if (!row.raw && !row.missingInTemplate && !row.json.includes('"localSnapshotMissing"')) return undefined;
        }
        if (key === 'toJSON') return () => pageValue(node);
        const value = pageValue(node)?.[key];
        return value && typeof value === 'object' && (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype)
          ? pageNode(node.store, node.index, [...node.path, key], Array.isArray(value)) : value;
      },
      set(target, key, value) {
        const node = pagedNodes.get(target);
        // Do not retain a facade from another row inside this row.
        setItemField(pageValue(node), key, pagedNodes.has(value) ? copyItemValue(value) : value);
        pageChanged(node); return true;
      },
      deleteProperty(target, key) { const node = pagedNodes.get(target); const result = Reflect.deleteProperty(pageValue(node), key); pageChanged(node); return result; },
      ownKeys(target) { return Reflect.ownKeys(pageValue(pagedNodes.get(target))); },
      has(target, key) { return key in pageValue(pagedNodes.get(target)); },
      getOwnPropertyDescriptor(target, key) {
        const descriptor = Object.getOwnPropertyDescriptor(pageValue(pagedNodes.get(target)), key);
        if (!descriptor) return undefined;
        return key === 'length' && Array.isArray(target) ? descriptor : { ...descriptor, configurable: true };
      },
      defineProperty(target, key, descriptor) {
        if (descriptor.configurable === false || descriptor.get || descriptor.set) throw Error('库存字段不支持访问器或不可配置属性');
        const node = pagedNodes.get(target); Object.defineProperty(pageValue(node), key, descriptor); pageChanged(node); return true;
      },
      preventExtensions() { return false; }
    };
    function pageNode(store, index, path = [], array = false) {
      const target = array ? [] : {};
      pagedNodes.set(target, { store, index, path });
      const proxy = new Proxy(target, pageHandler); pagedNodes.set(proxy, pagedNodes.get(target)); return proxy;
    }
    function pagedItems(chunks, templates = [], values = [], order = [], displayOrder = order) {
      const store = { rows: [], templates, values, cache: new Map(), strings: new Map(), decoded: 0, limit: 120 }, items = [];
      for (const chunk of chunks) {
        // Legacy embedded templates and exceptional raw records remain readable.
        if (Array.isArray(chunk) || chunk.templates) {
          for (const item of decodeItems(chunk, templates, store.strings, values)) items.push(item);
          continue;
        }
        if (chunk.uniqueCodec !== 2 || !Array.isArray(chunk.entries)) throw Error('暗金缓存格式异常');
        for (const entry of chunk.entries) {
          if (entry[0] === 0) { items.push(entry[1]); continue; }
          if (!templates[entry[1]]) throw Error('暗金缓存模板索引异常');
          const index = store.rows.length;
          // The persisted order vector supplies IDs without decoding any records.
          store.rows.push({ id: order[items.length], json: JSON.stringify(entry), missingInTemplate: Object.hasOwn(templates[entry[1]], 'localSnapshotMissing') });
          if (store.rows[index].id === undefined) store.rows[index].id = pageRoot(store, index).id;
          items.push(pageNode(store, index));
        }
      }
      if (displayOrder !== order) {
        const byId = new Map(items.map(item => [item.id, item]));
        const sorted = displayOrder.map(id => byId.get(id)).filter(Boolean);
        pagedArrays.set(sorted, store); return sorted;
      }
      pagedArrays.set(items, store); return items;
    }
    function pageCacheInfo(items) {
      const store = pagedArrays.get(items);
      return store ? { rows: store.rows.length, resident: store.cache.size, decoded: store.decoded, limit: store.limit } : null;
    }
    function inheritItemPages(previous, items) {
      const store = pagedArrays.get(previous);
      if (store) pagedArrays.set(items, store);
      return items;
    }
    function setItemPageSize(items, size) {
      const direct = pagedArrays.get(items), stores = direct ? new Set([direct]) : new Set();
      if (!direct) for (const item of items) { const node = pagedNodes.get(item); if (node) stores.add(node.store); }
      for (const store of stores) {
        store.limit = pageSize(size) * 2;
        while (store.cache.size > store.limit) store.cache.delete(store.cache.keys().next().value);
      }
    }
    function warmItemPage(items, offset, size) {
      for (let i = Math.max(0, offset); i < Math.min(items.length, offset + size); i++) materializeItem(items[i]);
    }
    const packedOwners = new WeakSet(), packedCounts = new WeakMap();
    function packItems(owner, onRestore) {
      if (packedOwners.has(owner) || !owner.items?.length) return false;
      // Keep a compact, lossless snapshot; existing read/write paths transparently
      // restore the array. Never substitute an empty inventory in persistence.
      packedCounts.set(owner, owner.items.length);
      const paged = pagedArrays.get(owner.items), retained = paged ? owner.items : null;
      if (paged) { paged.cache.clear(); paged.strings.clear(); }
      let snapshot = paged ? null : JSON.stringify(encodeItems(owner.items));
      const restore = value => {
        snapshot = null;
        Object.defineProperty(owner, 'items', { value, writable: true, enumerable: true, configurable: true });
        packedOwners.delete(owner); packedCounts.delete(owner); onRestore?.();
        return value;
      };
      Object.defineProperty(owner, 'items', {
        enumerable: true, configurable: true,
        get: () => restore(retained || decodeItems(JSON.parse(snapshot))), set: restore
      });
      packedOwners.add(owner);
      return true;
    }
    const itemsPacked = owner => packedOwners.has(owner);
    const itemCount = owner => packedCounts.get(owner) ?? owner.items.length;
    // Array identity owns the index. Membership/order changes must replace the
    // array; value-only updates use replaceItem and advance its view revision.
    const itemIndexes = new WeakMap(), itemRevisions = new WeakMap();
    function itemsRevision(items) {
      let value = itemRevisions.get(items);
      if (!value) { value = { length: items.length, revision: 0 }; itemRevisions.set(items, value); }
      else if (value.length !== items.length) { value.length = items.length; value.revision++; }
      return value.revision;
    }
    function itemIndex(items) {
      let index = itemIndexes.get(items);
      if (!index || index.length !== items.length) {
        index = { positions: new Map(items.map((item, i) => [item.id, i])), revision: itemsRevision(items), length: items.length };
        itemIndexes.set(items, index);
      }
      return index;
    }
    function findItem(items, id) { const position = itemIndex(items).positions.get(id); return position === undefined ? undefined : items[position]; }
    function replaceItem(items, item) {
      const index = itemIndex(items), position = index.positions.get(item.id);
      if (position === undefined) return false;
      items[position] = item; index.revision = itemsRevision(items) + 1; itemRevisions.get(items).revision = index.revision; return true;
    }
    const affixes = item => [
      ...Object.entries({ fixed: item.fixedMagics, corrupted: item.corruptedMagics, enchant: item.enchantmentMagics }).filter(([, m]) => m).map(([source, magics]) => ({ source, magics })),
      ...(item.affixes || []).map(a => ({ ...a, source: a.type === 1 ? 'prefix' : a.type === 2 ? 'suffix' : 'fixed' })),
    ];
    const sockets = item => item.socketConfiguration?.groups || item.sockets || [];
    function affixLabel(a) {
      if (a.isCrafted && a.source === 'prefix') return 'PR';
      if (a.isCrafted && a.source === 'suffix') return 'SR';
      const source = { fixed: '基底', corrupted: '腐化', enchant: '附魔', explicit: '外延' }[a.source];
      if (source) return source;
      if (a.tier == null || a.tier === '' || !Number.isFinite(Number(a.tier))) return { prefix: 'P', suffix: 'S' }[a.source] || '';
      return ({ prefix: 'P', suffix: 'S' }[a.source] || 'T') + a.tier;
    }
    function displayAffixes(item) {
      const seen = new Set();
      const entries = [{ source: 'fixed', magics: item.flask?.utilityEffects }, ...affixes(item)];
      return entries.map(a => ({ ...a, source: Number(item.rarity) === 4 && a.type != null && Number(a.type) === 0 ? 'explicit' : a.source, magics: Object.fromEntries(Object.entries(a.magics || {}).filter(([key, values]) => {
        const signature = key + ':' + JSON.stringify(values);
        if (seen.has(signature)) return false;
        seen.add(signature); return true;
      })) })).filter(a => Object.keys(a.magics).length);
    }
    function passiveLine(values, item, magic = 7502) {
      const ids = Array.isArray(values) ? values : [values];
      const native = (item?.affixes || []).find(a => a.name && a.name !== '附魔' && JSON.stringify(a.magics?.[magic]) === JSON.stringify(ids));
      // Native Equipment's anoint renderer uses the server-provided affix name.
      if (native) return [...new Set(native.name.split('\n').filter(Boolean))].join(' · ');
      if (Number(magic) === 7503) return '菌潮塔涂油配方 ' + ids[0];
      return [...new Set(ids.filter(Boolean))].map(id => '配置【' + id + '】').join(' · ');
    }
    const influenceName = value => ({ Shaper: '塑界者', Elder: '裂界者', Crusader: '圣战者', Redeemer: '救赎者', Hunter: '狩猎者', Warlord: '督军', SearingExarch: '焚界者', EaterOfWorlds: '灭界者' }[value] || value);
    function socketText(item) {
      const color = socket => {
        const raw = socket && typeof socket === 'object' ? socket.type ?? socket.color ?? socket.socketType : socket;
        const key = String(raw ?? '').trim().toLowerCase();
        return ({ '1': 'R', red: 'R', r: 'R', '红': 'R', '红色': 'R', '2': 'G', green: 'G', g: 'G', '绿': 'G', '绿色': 'G', '3': 'B', blue: 'B', b: 'B', '蓝': 'B', '蓝色': 'B', '0': 'W', '4': 'W', white: 'W', gray: 'W', grey: 'W', w: 'W', '白': 'W', '白色': 'W' })[key] || '?';
      };
      return sockets(item).filter(g => Array.isArray(g) && g.length).map(g => g.map(socket => ({ R: '红', G: '绿', B: '蓝', W: '白' })[color(socket)] || '?').join('=')).join(' ');
    }
    function damageRanges(item) {
      // Native Equipment renders physicalDamage separately, and uses damages
      // 2/3/4/5 for fire/cold/lightning/chaos. These already include local mods.
      // Keep legacy named ranges as fallbacks; never add affix damage again.
      return { physicalDamage: item.physicalDamage, fireDamage: item.damages?.[2] ?? item.fireDamage,
        coldDamage: item.damages?.[3] ?? item.coldDamage, lightningDamage: item.damages?.[4] ?? item.lightningDamage,
        chaosDamage: item.damages?.[5] ?? item.chaosDamage };
    }
    function dps(item) {
      const speed = Number(item.attackSpeed);
      if (item.attackSpeed == null || !Number.isFinite(speed) || speed <= 0) return null;
      const ranges = damageRanges(item);
      const mean = key => { const r = ranges[key]; return r?.min != null && r?.max != null && Number.isFinite(Number(r.min)) && Number.isFinite(Number(r.max)) ? (Number(r.min) + Number(r.max)) / 2 : 0; };
      return { physical: mean('physicalDamage') * speed, elemental: ['fireDamage', 'coldDamage', 'lightningDamage'].reduce((sum, key) => sum + mean(key), 0) * speed, chaos: mean('chaosDamage') * speed };
    }
    // 7178 的人物编号只在所属阵营内有效，按正式服助手中文目录排列。
    const dynasties = {
      '光彩夺目':['夏巴夸亚','阿华纳','多里亚尼'],
      '致命的骄傲':['冈姆','拉其塔','阿亚'],
      '残酷的约束':['贝尔巴拉','安赛娜丝','纳西玛'],
      '好战的信仰':['玛萨留斯','多米纳斯','阿瓦留斯'],
      '优雅的狂妄':['卡迪罗','维多利奥','卡斯皮罗'],
      '英勇悲剧':['沃拉娜']
    };
    function timeless(item) {
      const known = Object.hasOwn(dynasties,item.name);
      const raw = item.fixedMagics?.[7178] ?? item.affixes?.find(a=>a.magics?.[7178]!=null)?.magics[7178] ?? item.magics?.[7178];
      if (raw == null) return known || item.baseName==='永恒珠宝' ? {name:item.name} : null;
      const values = (Array.isArray(raw) ? raw : typeof raw==='object' ? Object.values(raw) : [raw]).flat()
        .map(v=>Number(v?.parsedValue ?? v?.value ?? v));
      const [faction,n,person] = values;
      const name = known ? item.name : Object.keys(dynasties)[faction-1] || item.name;
      const seed = name==='英勇悲剧' && values.length===1 ? faction : n;
      return {name,seed:Number.isSafeInteger(seed)&&seed>0 ? seed : undefined,
        ruler:name==='英勇悲剧' ? '沃拉娜' : Object.hasOwn(dynasties,name) ? dynasties[name][person-1] : undefined};
    }
    function jewelLabel(item) {
      const j=timeless(item);
      return j ? [j.ruler || '统治人未知','种子 '+(j.seed ?? '未知')].join(' · ') : '';
    }
    function seedSet(raw) {
      if (!raw?.trim()) return null;
      const tokens=raw.replace(/^\s*\|?\s*:?-{3,}:?\s*\|?\s*$/gm,' ')
        .split(/[\s|,，、;；]+/).filter(Boolean);
      if (!tokens.length || tokens.some(t=>!/^\d+$/.test(t)||!Number.isSafeInteger(+t)||+t<1))
        throw Error('种子列表只接受正整数，请检查分隔符和表头');
      return new Set(tokens.map(Number));
    }
    function jewelCheck(f) {
      const seeds=seedSet(f.seedList);
      const names=choices(f.jewelName), rulers=choices(f.ruler);
      const {seedMin:lo,seedMax:hi}=f;
      if (!seeds && !names.length && !rulers.length && !hasValue(lo) && !hasValue(hi)) return null;
      if ([lo,hi].some(x=>hasValue(x) && (!/^\d+$/.test(String(x)) || !Number.isSafeInteger(+x))) ||
          (hasValue(lo)&&hasValue(hi)&&+lo>+hi)) throw Error('种子须为非负整数，且下限不能超过上限');
      return item=>{
        const j=timeless(item);
        return !!j && (!names.length || names.includes('*') || names.includes(j.name)) &&
          (!rulers.length || rulers.includes(j.ruler)) && range(j.seed,lo,hi) && (!seeds || seeds.has(j.seed));
      };
    }
    const text = item => [item.name, jewelLabel(item), item.baseName, item.baseId, ...(item.affixes || []).flatMap(a => [a.name, a.id])].filter(Boolean).join(' ').toLowerCase();
    const range = (v, min, max) => (min === '' || min == null || Number(v) >= Number(min)) && (max === '' || max == null || Number(v) <= Number(max));
    const hasValue = value => value != null && value !== '';
    const choices = value => (Array.isArray(value) ? value : value === '' || value == null ? [] : [value]).map(String);
    const accepts = (value, actual) => !choices(value).length || choices(value).includes(String(actual));
    function validateFilter(f) {
      if (!f || typeof f !== 'object' || Array.isArray(f)) throw Error('筛选规则格式错误');
      for (const [key, value] of Object.entries(f)) {
        if (['jewelName','ruler','rarity', 'type', 'corrupted', 'fractured', 'copied', 'influence'].includes(key) && Array.isArray(value) && value.every(v => typeof v === 'string' || typeof v === 'number')) continue;
        if (key !== 'groups' && typeof value !== 'string' && typeof value !== 'number') throw Error('筛选字段格式错误');
      }
      jewelCheck(f);
      if (f.groups !== undefined && (!Array.isArray(f.groups) || f.groups.length > 100)) throw Error('条件组格式错误');
      for (const g of f.groups || []) {
        if (!g || !Array.isArray(g.conditions) || !g.conditions.length || g.conditions.length > 100) throw Error('每组须有 1～100 条词缀条件');
        const mode = g.mode ?? 'legacy';
        if (!['legacy', 'all', 'count', 'not'].includes(mode)) throw Error('条件组类型无效');
        for (const c of g.conditions) {
          if (!c || typeof c !== 'object' || Array.isArray(c)) throw Error('词缀条件格式错误');
          for (const [key, value] of Object.entries(c)) {
            if (key === 'exclude' && typeof value === 'boolean') continue;
            if (key === 'source' && Array.isArray(value) && value.every(v => typeof v === 'string')) continue;
            if (typeof value !== 'string' && typeof value !== 'number') throw Error('词缀条件字段格式错误');
          }
          if (hasValue(c.count) && (!Number.isInteger(Number(c.count)) || Number(c.count) < 0)) throw Error('词缀数量须为非负整数');
          if (hasValue(c.tier) && (!Number.isInteger(Number(c.tier)) || Number(c.tier) < 1)) throw Error('最高 T 须为正整数');
          if (c.affix && typeof c.affix !== 'string') throw Error('词缀名称格式错误');
          if (hasValue(c.magic) && !/^[1-9]\d*$/.test(String(c.magic))) throw Error('属性编号须为正整数');
          if (hasValue(c.parameter) && (!Number.isInteger(Number(c.parameter)) || Number(c.parameter) < 1)) throw Error('数值位置须为正整数');
          if ([c.min, c.max].some(v => hasValue(v) && !Number.isFinite(Number(v)))) throw Error('属性数值须为有限数字');
          if (hasValue(c.min) && hasValue(c.max) && Number(c.min) > Number(c.max)) throw Error('属性数值下限不能大于上限');
        }
        if (mode === 'legacy' || mode === 'count') {
          const count = g.conditions.filter(c => mode === 'count' || !c.exclude).length;
          const floor = mode === 'legacy' && count ? 1 : 0;
          const maximum = mode === 'count' && hasValue(g.maximum) ? Number(g.maximum) : count;
          if (!Number.isInteger(g.minimum) || !Number.isInteger(maximum) || g.minimum < floor || maximum < g.minimum || maximum > count) {
            throw Error('组内命中数量范围无效');
          }
        }
      }
      return f;
    }
    function condition(item, c, entries = affixes(item)) {
      if (c.count !== '' && c.count != null && entries.filter(a => accepts(c.source, a.source)).length !== Number(c.count)) return false;
      if (!c.affix && !c.magic && !c.tier && c.count !== '' && c.count != null) return true;
      return entries.some(a => {
        if (!accepts(c.source, a.source)) return false;
        if (c.affix && ![a.id, a.name].some(v => String(v || '').toLowerCase().includes(c.affix.toLowerCase()))) return false;
        if (c.tier && (!hasValue(a.tier) || !Number.isFinite(Number(a.tier)) || Number(a.tier) < 1 || Number(a.tier) > Number(c.tier))) return false;
        if (!c.magic) return !!(c.affix || choices(c.source).length || c.tier);
        if (!a.magics || !Object.hasOwn(a.magics, c.magic)) return false;
        if (!hasValue(c.min) && !hasValue(c.max)) return true;
        const values = [].concat(a.magics[c.magic]);
        const value = values[Number(c.parameter || 1) - 1];
        return hasValue(value) && Number.isFinite(Number(value)) && range(value, c.min, c.max);
      });
    }
    function compileGroup(group) {
      const { conditions, mode } = group;
      if (!conditions.length) return () => false;
      if (mode === 'all') return (item, entries) => conditions.every(c => condition(item, c, entries));
      if (mode === 'not') return (item, entries) => !conditions.some(c => condition(item, c, entries));
      const included = mode === 'count' ? conditions : conditions.filter(c => !c.exclude);
      const excluded = mode === 'count' ? [] : conditions.filter(c => c.exclude);
      const minimum = Number(group.minimum ?? (included.length ? 1 : 0));
      const maximum = mode === 'count' && hasValue(group.maximum) ? Number(group.maximum) : included.length;
      return (item, entries) => {
        if (excluded.some(c => condition(item, c, entries))) return false;
        let hits = 0;
        for (const c of included) {
          if (condition(item, c, entries) && ++hits > maximum) return false;
          if (hits >= minimum && maximum === included.length) return true;
        }
        return hits >= minimum;
      };
    }
    function matches(item, f = {}) { return createMatcher(f)(item); }
    // Compile constants once per query/router; never globally cache mutable rules.
    function createMatcher(f = {}) {
      const checks = [], keyword = f.keyword?.toLowerCase().trim(), base = f.base?.trim();
      for (const [field, get] of [
        ['rarity', item => item.rarity], ['corrupted', item => item.corrupted ? 'yes' : 'no'],
        ['copied', item => item.isCopy ? 'yes' : 'no'],
        ['fractured', item => item.fractured || item.isFractured || item.affixes?.some(a => a.fractured || a.isFractured || a.isLocked || a.locked) ? 'yes' : 'no']
      ]) { const values = choices(f[field]); if (values.length) { const allowed = new Set(values); checks.push(item => allowed.has(String(get(item)))); } }
      if (choices(f.type).length) {
        const masks = choices(f.type).map(t => { try { return BigInt(normalizeType(t)); } catch { return null; } });
        checks.push(item => { try { const type = BigInt(item.equipmentType); for (const mask of masks) { if (mask === null) return false; if (type & mask) return true; } return false; } catch { return false; } });
      }
      const influences = choices(f.influence);
      if (influences.length) checks.push(item => influences.some(v => v === 'none' ? !(item.influences || []).length : (item.influences || []).includes(v)));
      if (f.levelMin !== '' && f.levelMin != null) checks.push(item => Number(item.itemLevel) >= Number(f.levelMin));
      if (f.qualityMin !== '' && f.qualityMin != null) checks.push(item => Number(item.quality || 0) >= Number(f.qualityMin));
      if (f.links) checks.push(item => Math.max(0, ...sockets(item).map(g => g.length || 0)) >= Number(f.links));
      if (f.sockets) checks.push(item => sockets(item).reduce((n, g) => n + (g.length || 0), 0) >= Number(f.sockets));
      const jc=jewelCheck(f); if (jc) checks.push(jc);
      if (base) checks.push(item => String(item.baseName || '').includes(base));
      if (keyword) checks.push(item => text(item).includes(keyword));
      const groups = (f.groups || []).map(compileGroup);
      if (groups.length) checks.push(item => {
        const entries = affixes(item);
        return groups.every(match => match(item, entries));
      });
      return item => { if (!checks.length) return true; const value = materializeItem(item); return checks.every(check => check(value)); };
    }
    const workbenchModes = [['all','全部满足'],['not','排除任一'],['count','命中数量'],['if','如果…则…'],['weight','加权求和']];
    const workbenchSources = [['','不限来源'],['prefix','前缀'],['suffix','后缀'],['fixed','基底 / 固有'],['corrupted','腐化'],['enchant','附魔'],['crafted','工艺'],['fractured','破裂']];
    const workbenchFields = {
      itemLevel: ['物品等级', item => item.itemLevel],
      quality: ['品质 %', item => item.quality ?? 0],
      armour: ['护甲', item => item.armour],
      evasion: ['闪避', item => item.evasion],
      energyShield: ['能量护盾', item => item.energyShield],
      physical: ['物理 DPS', item => dps(item)?.physical],
      elemental: ['元素 DPS', item => dps(item)?.elemental],
      totalDps: ['总 DPS', item => { const value = dps(item); return value && value.physical + value.elemental + value.chaos; }],
      attackSpeed: ['每秒攻击次数', item => item.attackSpeed],
      criticalStrikeChance: ['暴击率 %', item => item.criticalStrikeChance],
      sockets: ['孔数', item => sockets(item).reduce((total, group) => total + (group.length || 0), 0)],
      links: ['最大连孔数', item => Math.max(0, ...sockets(item).map(group => group.length || 0))]
    };
    const workbenchElements = [
      ['弓附加闪电伤害 · T1～T3', ['100301','100300','100299']],
      ['弓附加冰霜伤害 · T1～T3', ['100291','100290','100289']],
      ['弓附加火焰伤害 · T1～T3', ['100281','100280','100279']]
    ];
    function elementalBowRule() {
      return { scope:'all', type:'512', corrupted:'no', copied:'no', groups:[{
        mode:'count', minimum:1, maximum:2, rows:workbenchElements.map(([label, ids]) => ({ label, ids:[...ids], source:'prefix' }))
      }] };
    }
    function readWorkbenchRule(rule) {
      if (!rule || typeof rule !== 'object' || Array.isArray(rule)) throw Error('筛选方案无效');
      const result = {};
      for (const field of ['scope','type','rarity','corrupted','copied','fractured','influence','keyword','base','jewelName','ruler','seedMin','seedMax','seedList']) {
        if (!hasValue(rule[field])) continue;
        if (typeof rule[field] !== 'string' || (field !== 'seedList' && rule[field].length > 160)) throw Error('装备过滤条件无效');
        result[field] = rule[field];
      }
      jewelCheck(result);
      if (result.scope && !['all','bag','stash'].includes(result.scope)) throw Error('装备来源无效');
      if (result.type && !types.some(([id]) => id === result.type)) throw Error('装备类型无效');
      const numeric = value => hasValue(value) ? (['string','number'].includes(typeof value) && Number.isFinite(Number(value)) ? Number(value) : NaN) : undefined;
      const bounds = (min, max) => {
        const lower = numeric(min), upper = numeric(max);
        if (Number.isNaN(lower) || Number.isNaN(upper) || (lower !== undefined && upper !== undefined && lower > upper)) throw Error('数值范围无效');
        return [lower, upper];
      };
      result.ranges = {};
      for (const key of Object.keys(workbenchFields)) {
        if (rule.ranges?.[key] == null) continue;
        if (!Array.isArray(rule.ranges[key]) || rule.ranges[key].length !== 2) throw Error('装备数值范围无效');
        const values = bounds(...rule.ranges[key]);
        if (values.some(value => value !== undefined)) result.ranges[key] = values.map(value => value ?? null);
      }
      if (rule.groups != null && (!Array.isArray(rule.groups) || rule.groups.length > 40)) throw Error('词缀条件组无效');
      result.groups = (rule.groups || []).map(group => {
        if (!group || !workbenchModes.some(([mode]) => mode === group.mode) || !Array.isArray(group.rows) || group.rows.length > 60) throw Error('词缀条件组无效');
        const rows = group.rows.map(row => {
          if (!row || typeof row !== 'object') throw Error('词缀条件无效');
          const clean = { disabled:row.disabled === true };
          if (typeof row.label === 'string') clean.label = row.label.slice(0, 240);
          if (hasValue(row.magic)) {
            if (!/^[1-9]\d{0,15}$/.test(String(row.magic))) throw Error('词缀属性编号无效');
            clean.magic = String(row.magic);
          }
          if (row.ids != null) {
            if (!Array.isArray(row.ids) || row.ids.length > 100 || row.ids.some(id => !/^[1-9]\d{0,15}$/.test(String(id)))) throw Error('词缀编号无效');
            clean.ids = [...new Set(row.ids.map(String))];
          }
          if (typeof row.affix === 'string' && row.affix.trim()) clean.affix = row.affix.trim().slice(0,160);
          if (hasValue(row.source) && !workbenchSources.some(([id]) => id === row.source)) throw Error('词缀来源无效');
          if (row.source) clean.source = row.source;
          if (hasValue(row.tier)) {
            clean.tier = numeric(row.tier);
            if (!Number.isInteger(clean.tier) || clean.tier < 1) throw Error('最高 T 须为正整数');
          }
          if (row.parameter && !['1','2','3','avg'].includes(String(row.parameter))) throw Error('属性数值取法无效');
          if (row.parameter) clean.parameter = String(row.parameter);
          [clean.min, clean.max] = bounds(row.min, row.max);
          clean.weight = numeric(row.weight);
          if (Number.isNaN(clean.weight)) throw Error('权重必须为数字');
          return clean;
        });
        const active = rows.filter(row => !row.disabled);
        const [minimum, maximum] = ['count','weight'].includes(group.mode) ? bounds(group.minimum, group.maximum) : [];
        if (group.disabled !== true) {
          if (active.some(row => !(row.magic || row.affix || row.ids?.length))) throw Error('请为每条启用的条件选择属性，或填写词缀名称');
          if (group.mode === 'if' && active.length && active.length < 2) throw Error('条件式至少需要一条触发条件和一条后续条件');
          if (group.mode === 'weight' && active.some(row => !row.magic)) throw Error('加权项须选择带数值的属性');
          if (group.mode === 'count' && [minimum,maximum].some(n => n !== undefined && (!Number.isInteger(n) || n < 0 || n > active.length))) throw Error('命中数量须在 0 到启用条件数之间');
        }
        return { mode:group.mode, disabled:group.disabled === true, minimum, maximum, rows };
      });
      return result;
    }
    function workbenchRow(entries, row) {
      const values = [];
      const wantsValue = hasValue(row.min) || hasValue(row.max);
      for (const affix of entries) {
        if (row.source === 'crafted' ? !affix.isCrafted
          : row.source === 'fractured' ? !(affix.isLocked || affix.fractured || affix.isFractured || affix.locked)
          : row.source && affix.source !== row.source) continue;
        if (row.ids?.length && !row.ids.includes(String(affix.id))) continue;
        if (row.affix && ![affix.id, affix.name].some(value => String(value ?? '').toLowerCase().includes(row.affix.toLowerCase()))) continue;
        if (row.tier && (!Number.isInteger(Number(affix.tier)) || Number(affix.tier) < 1 || Number(affix.tier) > row.tier)) continue;
        if (!row.magic) { if (!wantsValue) values.push(null); continue; }
        if (!affix.magics || !Object.hasOwn(affix.magics, row.magic)) continue;
        const raw = [].concat(affix.magics[row.magic]);
        const take = v => hasValue(v) && Number.isFinite(Number(v)) ? Number(v) : null;
        let value = take(raw[Number(row.parameter || 1) - 1]);
        if (row.parameter === 'avg') {
          const low = take(raw[0]), high = take(raw[1]);
          value = low !== null && high !== null ? (low + high) / 2 : null;
        }
        if (!wantsValue || (value !== null && range(value, row.min, row.max))) values.push(value);
      }
      return values;
    }
    function createWorkbenchMatcher(input) {
      const rule = readWorkbenchRule(input);
      const { scope, groups, ranges, ...basic } = rule;
      const matchBase = createMatcher(basic);
      const active = groups.filter(group => !group.disabled).map(group => ({ ...group, rows:group.rows.filter(row => !row.disabled) })).filter(group => group.rows.length);
      const checks = Object.entries(ranges);
      return (item, source) => {
        if (scope && scope !== 'all' && scope !== source) return false;
        if (item.localSnapshotMissing || !matchBase(item)) return false;
        for (const [key, [min,max]] of checks) {
          const value = workbenchFields[key][1](item);
          if (!hasValue(value) || !Number.isFinite(Number(value)) || !range(value, min, max)) return false;
        }
        if (!active.length) return true;
        const entries = affixes(item);
        return active.every(group => {
          const hits = group.rows.map(row => workbenchRow(entries, row));
          switch (group.mode) {
            case 'all': return hits.every(values => values.length);
            case 'not': return !hits.some(values => values.length);
            case 'if': return !hits[0].length || hits.slice(1).every(values => values.length);
            case 'count': return range(hits.filter(values => values.length).length, group.minimum ?? 1, group.maximum);
            case 'weight': return range(hits.reduce((sum, values, index) => sum + values.reduce((total, value) => total + (value ?? 0), 0)
              * (group.rows[index].weight ?? 1), 0), group.minimum, group.maximum);
          }
        });
      };
    }

    function defaultTabRule(tabs, parent, name = '') {
      const inherited = tabs.find(t => t.id === parent)?.rule;
      return inherited ? JSON.parse(JSON.stringify(inherited)) : { keyword: name.trim() };
    }
    function createRouter(tabs, root = null, within = false, skipRootRule = false) {
      const ordered = [...tabs].filter(t => t.enabled && t.rule).sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
      const matchers = new Map(ordered.map(t => [t.id, createMatcher(t.rule)]));
      const byId = new Map(tabs.map(t => [t.id, t])), children = new Map();
      for (const tab of ordered) { if (!children.has(tab.parent)) children.set(tab.parent, []); children.get(tab.parent).push(tab); }
      const branch = within && root != null ? new Set(descendants(tabs, root)) : null;
      const candidates = branch ? ordered.filter(t => branch.has(t.id) && (!skipRootRule || t.id !== root)) : ordered;
      return item => {
      const eligibility = new Map(), checking = new Set();
      const eligible = tab => {
        // Scoped reclassification starts inside this group; only descendants need admission.
        if (skipRootRule && within && tab.id === root) return true;
        if (eligibility.has(tab.id)) return eligibility.get(tab.id);
        if (checking.has(tab.id)) return false;
        checking.add(tab.id);
        const parent = tab.parent && byId.get(tab.parent);
        const result = (tab.rule && tab.enabled && matchers.get(tab.id)?.(item)) && (!tab.parent || (!!parent && eligible(parent)));
        checking.delete(tab.id); eligibility.set(tab.id, !!result); return !!result;
      };
      // A manual drop fixes the branch; only its descendants may receive it.
      let target = within ? candidates.find(eligible) : root == null ? ordered.find(eligible) : byId.get(root);
      if (root != null && item.localSnapshotMissing) return target?.id;
      const visited = new Set();
      while (target && !visited.has(target.id)) {
        visited.add(target.id);
        const child = (children.get(target.id) || []).find(t => !visited.has(t.id) && eligible(t));
        if (!child) break;
        target = child;
      }
      return target?.id;
      };
    }
    function destination(item, tabs, root = null, within = false) { return createRouter(tabs, root, within)(item); }
    function tabMatcher(tab, state) {
      if (tab === 'all') return () => true;
      if (tab === 'other') return item => !state.assignments[id(item)] || state.assignments[id(item)] === 'other';
      if (tab.startsWith('other:')) return item => state.assignments[id(item)] === tab.slice(6);
      const branch = new Set(descendants(state.tabs, tab)); branch.add(tab);
      return item => branch.has(state.assignments[id(item)]);
    }
    function installDefaultPreset(state) {
      const groups = [
        ['武器', '所有武器', ['单手剑','单手斧','法杖','爪','匕首','细剑','单手锤','短杖','符文匕首','弓','长杖','双手剑','双手斧','双手锤','战杖','鱼竿']],
        ['防具', '所有防具', ['头部','胸甲','手套','鞋子','盾牌','箭袋']],
        ['饰品', '所有饰品', ['项链','戒指','腰带']],
        ['珠宝', '珠宝', []], ['药水', null, []]
      ];
      const jewels = ['好战的信仰','致命的骄傲','优雅的狂妄','再造恶意','溃烂复仇','熄灭之握','英勇悲剧','残酷的约束','毁灭渴望','噩兆统御','光彩夺目','意义的光辉','禁断','崇高愿景'];
      const type = name => types.find(t => t[1] === name)[0];
      let order = Math.max(0, ...state.tabs.map(t => Number(t.createdOrder) || 0)), serial = 0;
      const ensure = (name, parent, rule) => {
        let tab = state.tabs.find(t => t.name === name && (t.parent || null) === parent);
        if (!tab) {
          let id; do { id = 'default-unique-' + (++serial); } while (state.tabs.some(t => t.id === id));
          tab = { id, name, parent, color: '#b89b62', enabled: true, rule, priority: 0, createdOrder: ++order };
          state.tabs.push(tab);
        }
        return tab;
      };
      const root = ensure('其他暗金', null, { rarity: ['4'] });
      root.preset = 'other-uniques';
      for (const [name, category, children] of groups) {
        const mask = name === '饰品' ? ['项链','戒指','腰带'].map(type) : category ? [type(category)] : ['药剂','生命药剂','魔力药剂','复合药剂','功能药剂','酊剂'].map(type);
        const parent = ensure(name, root.id, { rarity: ['4'], type: mask });
        for (const child of children) ensure(child, parent.id, { rarity: ['4'], type: [type(child)] });
        if (name === '珠宝') for (const child of jewels) ensure(child, parent.id, { rarity: ['4'], type: mask, keyword: child });
      }
      const branch = new Set(descendants(state.tabs, root.id));
      const outside = state.tabs.filter(t => !branch.has(t.id)).map(t => Number(t.priority));
      const base = Math.max(10000, (Math.floor(Math.max(0, ...outside) / 1000) + 1) * 1000);
      if (!Number.isFinite(base)) throw Error('优先级过大，无法加入默认配置');
      root.priority = base;
      let index = 0;
      const assign = parent => {
        for (const child of state.tabs.filter(t => t.parent === parent.id).sort((a,b) => (a.createdOrder || 0) - (b.createdOrder || 0))) {
          child.priority = base + (++index) * 10;
          assign(child);
        }
      };
      assign(root);
      validateTabs(state.tabs);
      for (const tab of state.tabs) validatePriority(state.tabs, tab.id, tab.priority);
      return root.id;
    }
    function sampleEquipment(items, now = Date.now(), random = Math.random) {
      const groups = new Map();
      for (const item of items) {
        const age = now - Number(item._smFetchedAt || 0);
        const stride = !item._smFetchedAt || age < 0 ? 1 : age < 60000 ? 9 : age < 3600000 ? 5 : age < 86400000 ? 3 : age < 2592000000 ? 2 : 1;
        if (!groups.has(stride)) groups.set(stride, []);
        groups.get(stride).push(item);
      }
      const selected = [];
      for (const [stride, group] of groups) {
        const sorted = [...group].sort((a, b) => (a._smFetchedAt || 0) - (b._smFetchedAt || 0));
        const count = Math.ceil(sorted.length / stride), oldest = Math.ceil(count / 2);
        selected.push(...sorted.splice(0, oldest));
        for (let n = oldest; n < count; n++) selected.push(...sorted.splice(Math.min(sorted.length - 1, Math.floor(random() * sorted.length)), 1));
      }
      return selected.map(id);
    }
    function equipmentFingerprint(item) {
      const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
        ? Object.fromEntries(Object.keys(value).filter(k => !['_smFetchedAt', '_smRequestAt'].includes(k)).sort().map(k => [k, canonical(value[k])])) : value;
      return JSON.stringify(canonical(item));
    }
    function fetchedEquipment(item, startedAt, now = Date.now()) { return { ...item, _smFetchedAt: now, _smRequestAt: startedAt }; }
    function reconcile(previous, items) {
      const route = createRouter(previous.tabs);
      const latest = new Map(previous.items.map(item => [id(item), item]));
      items = items.map(item => (latest.get(id(item))?._smRequestAt || 0) > (item._smRequestAt || 0) ? latest.get(id(item)) : item);
      const known = new Set(previous.items.map(id)), live = new Set(items.map(id)), tabs = new Set(previous.tabs.map(t => t.id));
      const assignments = Object.fromEntries(Object.entries(previous.assignments).filter(([key, value]) => live.has(key) && (value === 'other' || tabs.has(value))));
      for (const item of items) if (!known.has(id(item)) && !Object.hasOwn(assignments, id(item))) {
        const target = route(item); if (target) assignments[id(item)] = target;
      }
      return { ...previous, items, assignments, syncedAt: Date.now(), fullSyncedAt: Date.now(), serverTotal: items.length };
    }
    function supplement(previous, incoming, total) {
      const route = createRouter(previous.tabs);
      const known = new Set(previous.items.filter(item => !item.localSnapshotMissing).map(id));
      const additions = incoming.filter(item => !known.has(id(item)));
      const addedIds = new Set(additions.map(id));
      const assignments = { ...previous.assignments };
      for (const item of additions) if (!Object.hasOwn(assignments, id(item))) {
        const target = route(item); if (target) assignments[id(item)] = target;
      }
      // Supplementation never removes or overwrites old items, even when the server total shrinks.
      return { ...previous, items: [...additions, ...previous.items.filter(item => !addedIds.has(id(item)))], assignments, syncedAt: Date.now(), serverTotal: total };
    }
    function equipmentSnapshots(data, depth = 0) {
      if (!data || typeof data !== 'object' || depth > 5 || data.success === false) return [];
      if (typeof data.id === 'string' && data.id && typeof data.name === 'string' && data.equipmentType != null) return [data];
      if (Array.isArray(data)) return data.flatMap(value => equipmentSnapshots(value, depth + 1));
      return Object.entries(data).filter(([key, value]) => key !== 'preview' && value && typeof value === 'object').flatMap(([, value]) => equipmentSnapshots(value, depth + 1));
    }
    function storeManyLocally(previous, equipments, alreadyRouted = false) {
      if (!equipments.length) return previous;
      const incoming = new Map(), route = alreadyRouted ? null : createRouter(previous.tabs);
      let assignments = previous.assignments;
      let added = 0;
      for (const equipment of equipments) {
        const key = id(equipment), existing = incoming.get(key) || findItem(previous.items, key);
        const item = existing && equipment.localSnapshotMissing ? existing : equipment;
        if (!existing) {
          added++;
          if (!alreadyRouted && !item.localSnapshotMissing && !Object.hasOwn(assignments, key)) { const target = route(item); if (target) { if (assignments === previous.assignments) assignments = { ...assignments }; assignments[key] = target; } }
        }
        incoming.delete(key); incoming.set(key, item);
      }
      return { ...previous, items: [...incoming.values()].reverse().concat(previous.items.filter(item => !incoming.has(id(item)))), assignments,
        serverTotal: Number.isFinite(previous.serverTotal) ? previous.serverTotal + added : previous.serverTotal,
        locallyUpdatedAt: Date.now() };
    }
    function storeLocally(previous, equipment) { return storeManyLocally(previous, [equipment]); }
    const nativeBackpackSize = 30;
    async function collectBackpackDisplayPage(read, requestedPage, size) {
      const firstIndex = (requestedPage - 1) * size;
      const requestedServerPage = Math.floor(firstIndex / nativeBackpackSize) + 1;
      const requested = await read(requestedServerPage);
      const total = requested?.data?.total;
      const readPage = index => index === requestedServerPage ? requested : read(index);
      if (!Number.isSafeInteger(total) || total < 0) throw Error('背包总数异常');

      const page = Math.min(requestedPage, Math.max(1, Math.ceil(total / size)));
      const start = (page - 1) * size;
      const end = Math.min(start + size, total);
      const firstPage = Math.floor(start / nativeBackpackSize) + 1;
      const lastPage = Math.max(firstPage, Math.ceil(end / nativeBackpackSize));
      const head = await readPage(firstPage);
      const verify = (payload, index) => {
        const data = payload?.data;
        const expected = Math.min(nativeBackpackSize, Math.max(0, total - (index - 1) * nativeBackpackSize));
        if (payload?.success !== true || data?.total !== total || !Array.isArray(data.items)
          || data.items.length !== expected || data.items.some(item => typeof item?.id !== 'string' || !item.id)) {
          throw Error('背包内容已变化，或读取的页数不完整');
        }
        return data.items;
      };
      const combined = [...verify(head, firstPage)];
      for (let index = firstPage + 1; index <= lastPage; index += 2) {
        const pages = index < lastPage ? [index, index + 1] : [index];
        const blocks = await Promise.all(pages.map(async p => verify(await readPage(p), p)));
        for (const block of blocks) combined.push(...block);
      }
      if (new Set(combined.map(item => item.id)).size !== combined.length) throw Error('背包装备在翻页期间变化');
      const offset = start % nativeBackpackSize;
      const items = combined.slice(offset, offset + end - start);
      return { page, payload: { ...head, data: { ...head.data, items,
        ...(Object.hasOwn(head.data, 'page') ? { page } : {}),
        ...(Object.hasOwn(head.data, 'pageSize') ? { pageSize: size } : {})
      } } };
    }
    const pageSize = value => Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 1000 ? Number(value) : 30;
    function validatePage(p) {
      if (!p || !Array.isArray(p.items) || !Number.isSafeInteger(p.total) || p.total < 0 || p.total > 1000000 || p.items.length > p.total) throw Error('库存响应格式异常');
      if (p.items.some(i => typeof i.id !== 'string' || !i.id)) throw Error('库存缺少真实装备 ID');
    }
    async function scanIncremental(request, known, signal, progress = () => {}) {
      const items = [], seen = new Set(); let total, size;
      for (let page = 1; ; page++) {
        if (signal?.aborted) throw Error('同步已取消');
        const data = await request(page, signal); validatePage(data);
        if (signal?.aborted) throw Error('同步已取消');
        if (page === 1) { total = data.total; size = data.items.length; }
        if (data.total !== total) throw Error('同步期间库存数量变化，请重新同步');
        if ((!size && total) || data.items.length !== Math.min(size, total - (page - 1) * size)) throw Error('库存分页不完整');
        for (const item of data.items) {
          if (known.has(id(item))) { progress(items.length, total, page, size ? Math.ceil(total / size) : 0); return { items, total, boundary: id(item) }; }
          if (seen.has(id(item))) throw Error('库存翻页发生重复，请重新同步');
          seen.add(id(item)); items.push(item);
        }
        progress(items.length, total, total ? page : 0, size ? Math.ceil(total / size) : 0);
        if (items.length >= total) return { items, total, boundary: null };
      }
    }
    function tabIndex(tabs) {
      const byId = new Map(tabs.map(tab => [tab.id, tab])), children = new Map(), paths = new Map();
      for (const tab of tabs) { const parent = tab.parent || null; if (!children.has(parent)) children.set(parent, []); children.get(parent).push(tab); }
      const path = id => {
        if (!id) return [];
        if (paths.has(id)) return paths.get(id);
        const trail = [], seen = new Set(); let cursor = id;
        while (cursor && !paths.has(cursor)) {
          if (seen.has(cursor)) throw Error('Tab 分组不能循环');
          seen.add(cursor); const tab = byId.get(cursor);
          if (!tab) throw Error('Tab 分组不存在');
          trail.push(tab); cursor = tab.parent;
        }
        let prefix = paths.get(cursor) || [];
        for (let i = trail.length - 1; i >= 0; i--) { prefix = [...prefix, trail[i]]; paths.set(trail[i].id, prefix); }
        return paths.get(id);
      };
      return { byId, children, path };
    }
    function tabPath(tabs, id) { return tabIndex(tabs).path(id); }
    function descendants(tabs, id) {
      const tree = tabIndex(tabs);
      // Validate once and preserve original tab order in the returned branch.
      return tabs.filter(tab => tree.path(tab.id).some(parent => parent.id === id)).map(tab => tab.id);
    }
    function validateTabs(tabs) { const tree = tabIndex(tabs); for (const t of tabs) if (tree.path(t.id).length > 5) throw Error('Tab 最多五级'); }
    function validatePriority(tabs, id, priority) {
      if (!Number.isFinite(priority)) throw Error('优先级需要有效数字，可使用负数和小数');
      const conflict = tabs.find(t => t.id !== id && Number(t.priority) === priority);
      if (conflict) {
        const error = Error(`优先级 ${priority} 已被“${tabPath(tabs, conflict.id).map(t => t.name || t.id).join(' / ')}”使用，请设置不同的优先级。未保存本次修改。`);
        error.code = 'PRIORITY_CONFLICT'; throw error;
      }
    }
    function nextPriority(tabs, parent = null) {
      const values = tabs.map(t => Number(t.priority)).filter(Number.isFinite), used = new Set(values);
      if (!values.length) return 1;
      const append = () => {
        const max = Math.max(...values), candidate = (Math.floor(max / 10) + 1) * 10;
        if (!Number.isFinite(candidate) || candidate <= max) throw Error('无法生成默认优先级，请调整已有极大数值');
        return candidate;
      };
      if (!parent) {
        const fallback = tabs.find(t => !t.parent && t.preset === 'other-uniques');
        if (fallback) {
          const branch = new Set(descendants(tabs, fallback.id));
          const last = Math.max(0, ...tabs.filter(t => !branch.has(t.id)).map(t => Number(t.priority)));
          if (last < fallback.priority) {
            const candidate = (Math.floor(last / 10) + 1) * 10;
            const result = candidate < fallback.priority ? candidate : (last + fallback.priority) / 2;
            if (result > last && result < fallback.priority && !used.has(result)) return result;
          }
        }
        return append();
      }
      const path = tabPath(tabs, parent), base = Number(path.at(-1).priority);
      const branch = new Set(descendants(tabs, parent));
      const upper = Math.min(Infinity, ...tabs.filter(t => !branch.has(t.id) && Number(t.priority) > base).map(t => Number(t.priority)));
      const peers = tabs.filter(t => t.parent === parent && Number(t.priority) > base && Number(t.priority) < upper).map(t => Number(t.priority));
      let last = Math.max(base, ...peers);
      const step = 10 ** (-2 * (path.length - 1));
      for (let attempt = 0; attempt <= tabs.length; attempt++) {
        let candidate = Number((last + step).toFixed(12));
        if (candidate >= upper) candidate = last / 2 + upper / 2;
        if (!Number.isFinite(candidate) || candidate <= last || candidate >= upper) return append();
        if (!used.has(candidate)) return candidate;
        last = candidate;
      }
      return append();
    }
    function inTab(item, tab, state) {
      if (tab === 'all') return true;
      const assigned = state.assignments[id(item)];
      if (tab === 'other') return !assigned || assigned === 'other';
      if (tab.startsWith('other:')) return assigned === tab.slice(6);
      return assigned === tab || (state.tabs.some(t => t.id === assigned) && tabPath(state.tabs, assigned).some(t => t.id === tab));
    }
    async function scan(request, signal, progress = () => {}) {
      const first = await request(1, signal);
      const validate = validatePage;
      validate(first);
      const size = first.items.length;
      if (!size && first.total) throw Error('库存第一页不完整');
      const pages = size ? Math.ceil(first.total / size) : 1, results = [first.items];
      let next = 2, done = 1;
      progress(first.items.length, first.total, first.total ? 1 : 0, first.total ? pages : 0);
      await Promise.all(Array.from({ length: Math.min(3, pages - 1) }, async () => {
        while (next <= pages) {
          if (signal?.aborted) throw Error('同步已取消');
          const page = next++, data = await request(page, signal);
          validate(data);
          if (data.total !== first.total || data.items.length !== (page === pages ? first.total - (pages - 1) * size : size)) throw Error('同步期间库存数量变化，请重新同步');
          results[page - 1] = data.items; done++;
          progress(Math.min(done * size, first.total), first.total, done, pages);
        }
      }));
      const items = results.flat();
      if (signal?.aborted) throw Error('同步已取消');
      if (items.length !== first.total || new Set(items.map(id)).size !== first.total) throw Error('库存翻页发生重复或遗漏，请重新同步');
      // Detect common insertion/removal/reordering races before committing a complete snapshot.
      const check = await request(1, signal); validate(check);
      if (check.total !== first.total || equipmentFingerprint(check.items) !== equipmentFingerprint(first.items)) throw Error('同步期间库存发生变化，请重新同步');
      return items;
    }
    function moveTab(state, id, parent = null, anchor = null, after = false) {
      const tab = state.tabs.find(t => t.id === id);
      if (!tab || ['all', 'other'].includes(id)) throw Error('固定页不能移动');
      if (parent) {
        const target = state.tabs.find(t => t.id === parent);
        if (!target || parent === id || ['all', 'other'].includes(parent)) throw Error('请选择有效分组');
      }
      if (anchor === id) return;
      if (anchor && !state.tabs.some(t => t.id === anchor && (t.parent || null) === parent)) throw Error('目标分页已变化');
      validateTabs(state.tabs.map(t => t.id === id ? { ...t, parent } : t));
      tab.parent = parent;
      state.tabs = state.tabs.filter(t => t.id !== id);
      const at = anchor ? state.tabs.findIndex(t => t.id === anchor) + (after ? 1 : 0) : state.tabs.length;
      state.tabs.splice(at, 0, tab);
    }
    function* rerouteSteps(state, { onlyUnclassified = false, scope = 'all' } = {}) {
      if (!['all', 'other'].includes(scope) && !state.tabs.some(t => t.id === scope)) throw Error('入库范围 Tab 已删除');
      const branch = !['all', 'other'].includes(scope), contains = tabMatcher(scope, state), route = createRouter(state.tabs, branch ? scope : null, branch, branch);
      let matched = 0, moved = 0, processed = 0;
      for (const item of state.items) {
        if (++processed % 200 === 0) yield { processed, total: state.items.length };
        if (!contains(item)) continue;
        if (item.localSnapshotMissing || (onlyUnclassified && (branch ? state.assignments[id(item)] !== scope : !inTab(item, 'other', state)))) continue;
        const match = route(item), target = match || (branch ? scope : 'other');
        if (match) matched++;
        if ((state.assignments[id(item)] || 'other') !== target) { state.assignments[id(item)] = target; moved++; }
      }
      return { matched, moved };
    }
    function reroute(state, options) { const steps = rerouteSteps(state, options); let step; do { step = steps.next(); } while (!step.done); return step.value; }
    async function rerouteAsync(state, options, yieldTask = () => globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0))) {
      const steps = rerouteSteps(state, options); let step;
      while (!(step = steps.next()).done) await yieldTask(step.value);
      return step.value;
    }
    function routeNewTab(state, tabId) {
      const tab = state.tabs.find(t => t.id === tabId);
      if (!tab?.enabled || !tab.rule) return;
      const route = createRouter(state.tabs, tabId, true);
      for (const item of state.items) {
        if (item.localSnapshotMissing || (tab.parent ? state.assignments[id(item)] !== tab.parent : !inTab(item, 'other', state))) continue;
        const target = route(item);
        if (target) state.assignments[id(item)] = target;
      }
    }
    function ensureCreationOrder(tabs) {
      let last = Math.max(0, ...tabs.map(t => Number.isSafeInteger(t.createdOrder) && t.createdOrder > 0 ? t.createdOrder : 0));
      for (const tab of tabs) if (!Number.isSafeInteger(tab.createdOrder) || tab.createdOrder <= 0) tab.createdOrder = ++last;
    }
    function sortTabs(tabs, mode) {
      const order = (a, b) => (a.createdOrder || 0) - (b.createdOrder || 0) || a.id.localeCompare(b.id);
      const tree = mode === 'level' ? tabIndex(tabs) : null;
      const depth = tree ? new Map(tabs.map(t => [t.id, tree.path(t.id).length])) : null;
      return [...tabs].sort((a, b) => (mode === 'priority' ? a.priority - b.priority : mode === 'level' ? depth.get(a.id) - depth.get(b.id) : 0) || order(a, b));
    }
    return { seedSet, dynasties, timeless, jewelLabel, nativeBackpackSize, collectBackpackDisplayPage, workbenchModes, workbenchSources, workbenchFields, workbenchElements, elementalBowRule, readWorkbenchRule, workbenchRow, createWorkbenchMatcher, extendItemCodec, createBatchGate, itemCount, inheritItemPages, setItemPageSize, warmItemPage, materializeItem, pagedItems, pageCacheInfo, uniqueCompressionMinimum, shareItemStrings, prepareItemCodec, itemCodecFromTemplates, encodeItems, decodeItems, packItems, itemsPacked, createMatcher, storeManyLocally, itemIndex, findItem, replaceItem, itemsRevision, tabIndex, createRouter, tabMatcher, rerouteAsync, installDefaultPreset, sampleEquipment, equipmentFingerprint, fetchedEquipment, routeNewTab, defaultTabRule, affixLabel, displayAffixes, passiveLine, ensureCreationOrder, sortTabs, tabPath, descendants, validateTabs, validatePriority, nextPriority, types, validateFilter, id, empty, affixes, sockets, influenceName, socketText, damageRanges, dps, moveTab, reroute, matches, condition, destination, reconcile, supplement, equipmentSnapshots, storeLocally, pageSize, scanIncremental, inTab, scan };
  })();
  let gemNameCollator;
  Core.gems = {
    color: item => [0, 1, 2, 3].includes(Number(item.category)) ? Number(item.category) : -1,
    support: item => Array.isArray(item.tags) ? item.tags.includes('辅助') : /_Support$/.test(item.skillId || '') || /[（(]辅[）)]$/.test(item.name || ''),
    select(items, filter = {}) {
      const selected = items.filter(item => (filter.color == null || filter.color === 'all' || this.color(item) === Number(filter.color))
        && (!filter.kind || (filter.kind === 'support') === this.support(item))
        && (!filter.keyword || String(item.name || '').toLocaleLowerCase().includes(filter.keyword.toLocaleLowerCase()))
        && (filter.minLevel === '' || filter.minLevel == null || Number(item.level || 0) >= Number(filter.minLevel))
        && (filter.minQuality === '' || filter.minQuality == null || Number(item.quality || 0) >= Number(filter.minQuality)));
      const compare = (gemNameCollator ||= new Intl.Collator('zh-CN')).compare;
      const compareName = (a, b) => compare(String(a.name || ''), String(b.name || '')) || String(a.id).localeCompare(String(b.id));
      return selected.sort((a, b) => filter.sort === 'quality' ? (b.quality || 0) - (a.quality || 0) || (b.level || 0) - (a.level || 0) || compareName(a, b)
        : filter.sort === 'name' ? compareName(a, b) : (b.level || 0) - (a.level || 0) || compareName(a, b));
    },
    async scan(read, signal, progress = () => {}) {
      const first = await read(1, signal);
      if (!Array.isArray(first?.items) || !Number.isSafeInteger(first.total) || first.total < 0) throw Error('技能石列表格式无效');
      const pages = Math.ceil(first.total / 30), results = [first.items]; let cursor = 2, done = 1;
      progress(Math.min(1, pages), pages);
      await Promise.all(Array.from({ length: Math.min(3, Math.max(0, pages - 1)) }, async () => {
        while (cursor <= pages) {
          if (signal?.aborted) throw new DOMException('取消', 'AbortError');
          const page = cursor++, data = await read(page, signal);
          if (data?.total !== first.total || !Array.isArray(data.items)) throw Error('技能石数量发生变化，请重新刷新');
          results[page - 1] = data.items; progress(++done, pages);
        }
      }));
      const items = [...new Map(results.flat().map(item => [String(item.id), item])).values()];
      if (items.length !== first.total || items.some(item => !item.id || !item.skillId)) throw Error('技能石列表在查询期间发生变化，请重新刷新');
      return items;
    }
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = Core; return; }
  function scheduleStorageStartup(initialize) {
    let queued = false, started = false;
    const attempt = () => {
      if (started || queued || document.readyState !== 'complete' || document.hidden) return;
      queued = true;
      // Let the native application mount and paint before installing observers,
      // opening caches, mounting our UI, or sending inventory queries.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const idle = () => {
          queued = false;
          if (started || document.hidden) return;
          const app = document.querySelector('#app');
          if (!app?.childNodes.length || app.querySelector('[aria-busy="true"],.ant-spin-spinning')) {
            setTimeout(attempt, 200); return;
          }
          started = true;
          document.removeEventListener('visibilitychange', attempt);
          initialize();
        };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(idle);
        else setTimeout(idle, 200);
      }));
    };
    document.addEventListener('visibilitychange', attempt);
    if (document.readyState === 'complete') attempt();
    else window.addEventListener('load', attempt, { once: true });
  }
  function initializeStorageManager() {
  if (window.__fpoeStashInstalled) return;
  window.__fpoeStashInstalled = true;

  let state = Core.empty(), account = '', initialized = false, panel, host, nativeView = false;
  let multiSelectTab = null;
  let current = 'all', page = 1, filter = {}, selected = new Set(), controller, syncing = false, dirty = 0;
  let notice = '等待登录', formatter = null, timer, loadingAccount = false, dbPromise;
  let syncKind = 'full', pendingSync = null, syncError = false, deferredSync = false;
  let syncProgress = '';
  let inventoryCheck = null, lastInventoryCheck = 0, inventoryMismatch = null;
  let syncWidget = null, syncMinimized = false, syncMeter = null, syncPopup = false;
  function updateSyncWidget() {
    if (!document.body) return;
    const active = syncing && syncPopup;
    if (syncMinimized || (!syncPopup && !inventoryMismatch)) { syncWidget?.remove(); syncWidget = null; return; }
    if (!syncWidget?.isConnected) {
      syncWidget = el('aside', { id: 'sm-sync-widget', 'aria-label': '库存更新' });
      document.body.append(syncWidget);
    }
    // Keep buttons mounted while progress changes: replacing them between
    // pointerdown and click used to swallow hide/cancel clicks.
    const phase = active ? 'active' : syncMeter ? 'result' : 'prompt';
    if (syncWidget.dataset.phase !== phase) {
      syncWidget.dataset.phase = phase;
      syncWidget.replaceChildren(el('div', { role: 'status' }));
      if (active) {
        syncWidget.append(el('button', { onclick: () => { syncMinimized = true; updateSyncWidget(); } }, '最小化'),
          el('button', { onclick: () => { pendingSync = null; controller?.abort(); } }, '取消更新'));
      } else {
        if (!syncMeter) syncWidget.append(el('button', { onclick: () => requestSync('repair') }, '更新库存'));
        syncWidget.append(el('button', { onclick: () => { inventoryMismatch = null; syncMeter = null; syncPopup = false; syncMinimized = false; updateSyncWidget(); } }, '关闭'));
      }
    }
    syncWidget.querySelector('[role="status"]').textContent = active ? notice || syncProgress : syncMeter ? syncMeter.message : `库存数量不同：服务器 ${inventoryMismatch.total} 件，本地 ${inventoryMismatch.local} 件`;
  }
  async function checkInventoryTotal() {
    if (!initialized || document.hidden || identity() !== account) return;
    if (syncing) { if (!pendingSync) pendingSync = 'check'; return; }
    if (inventoryCheck || inventoryMismatch || Date.now() - lastInventoryCheck < 1500) return;
    lastInventoryCheck = Date.now();
    const key = account, revision = dirty, control = new AbortController();
    inventoryCheck = control;
    try {
      const data = await request('/api/character/backpack/1?storage=true&pageSize=30', control.signal, true);
      if (control.signal.aborted || key !== account || key !== identity() || revision !== dirty || syncing) return;
      if (!Number.isSafeInteger(data.total) || data.total < 0) throw Error('库存总数格式异常');
      // Read only the count, including while the inventory is packed. No ID
      // index, decompression, IndexedDB write, classification or list render.
      const local = Core.itemCount(state);
      inventoryMismatch = data.total === local ? null : { total: data.total, local };
      syncPopup = false; syncMeter = null; syncMinimized = false;
      notice = inventoryMismatch ? `库存数量不同：服务器 ${data.total} 件，本地 ${local} 件` : `库存数量一致 · ${local.toLocaleString()} 件`;
      updateStatus();
    } catch (error) {
      if (key === account && !control.signal.aborted && !syncing) { notice = '库存数量检查失败：' + error.message; updateStatus(); }
    } finally { if (inventoryCheck === control) inventoryCheck = null; }
  }

  const observedEquipment = new Map();
  const clone = value => JSON.parse(JSON.stringify(value));
  const token = () => (localStorage.getItem('token') || sessionStorage.getItem('token') || '').replace(/^Bearer\s+/i, '').trim();
  let identityToken, identityValue = '';
  function identity() {
    const value = token(); if (value === identityToken) return identityValue;
    identityToken = value; identityValue = '';
    try { const p = JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); identityValue = p.id && p.characterId ? `${p.id}:${p.characterId}` : ''; } catch {}
    return identityValue;
  }
  function database() {
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('fpoe-stash-manager', 3);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('accounts')) req.result.createObjectStore('accounts');
        if (!req.result.objectStoreNames.contains('equipment')) req.result.createObjectStore('equipment');
      };
      req.onblocked = () => { notice = '本地缓存升级等待旧游戏页面关闭，请刷新其他游戏标签页'; updateStatus(); };
      req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); dbPromise = null; }; resolve(req.result); };
      req.onerror = () => reject(Error('无法打开本地装备数据库'));
    }).catch(e => { dbPromise = null; throw e; });
    return dbPromise;
  }
  const recordContexts = new WeakMap();
  const recordCodecs = new Map();
  function rememberRecordCodec(key, revision, codec) {
    if (!revision) return;
    recordCodecs.delete(key); recordCodecs.set(key, { revision, codec });
    while (recordCodecs.size > 2) recordCodecs.delete(recordCodecs.keys().next().value);
  }
  const equipmentChunkSize = 128;
  // Physical chunk positions stay stable across deposits; a separate order vector
  // keeps newest arrivals first without shifting every equipment record.
  // Both stores commit atomically, including deletion of obsolete chunks.
  // Legacy account records migrate atomically on their next successful write.
  async function record(key, value, ids, depositOrder, removalIds) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['accounts', 'equipment'], value === undefined ? 'readonly' : 'readwrite');
      const accounts = tx.objectStore('accounts'), equipment = tx.objectStore('equipment');
      const range = IDBKeyRange.bound([key], [key, []]);
      let result, committedItems, committedRevision, committedCodec;
      tx.oncomplete = () => {
        if (committedRevision) value._smMetaRevision = committedRevision;
        if (committedCodec) { value._smCodecRef = committedCodec.revision; const context = recordContexts.get(value); if (context) { context.codec = committedCodec.codec; context.codecRef = committedCodec.revision; } rememberRecordCodec(key, committedCodec.revision, committedCodec.codec); }
        if (committedItems) value.items = Core.pagedItems(committedItems.chunks, committedItems.codec.templates, committedItems.codec.values, committedItems.order);
        if (value === undefined && result?.tabs) Core.ensureCreationOrder(result.tabs);
        if (result) recordContexts.get(result)?.strings.clear();
        resolve(result);
      };
      tx.onerror = tx.onabort = () => reject(Error('本地缓存读写失败，请检查浏览器存储空间'));
      try { if (value === undefined) {
        const req = accounts.get(key);
        req.onsuccess = () => {
          result = req.result;
          if (!result?._smItemOrder) return;
          const metadata = result;
          result = { ...metadata, items: [] }; delete result._smItemOrder; delete result._smStorageOrder; delete result._smUniqueTemplates; delete result._smUniqueValues;
          const withCodec = codec => {
          const context = { order: metadata._smItemOrder, storageOrder: metadata._smStorageOrder || metadata._smItemOrder, assignments: new Map((ids || []).map(id => [id, metadata.assignments[id]])), chunks: new Map(), codec, codecRef: metadata._smCodecRef, strings: new Map() };
          recordContexts.set(result, context);
          if (ids) {
            // No membership changes are allowed through this path. Missing IDs
            // stay missing and cannot be resurrected by late responses.
            const wanted = new Set(ids), chunks = new Set();
            context.storageOrder.forEach((id, index) => { if (wanted.has(id)) chunks.add(Math.floor(index / equipmentChunkSize)); });
            if (depositOrder && context.storageOrder.length % equipmentChunkSize) chunks.add(Math.floor(context.storageOrder.length / equipmentChunkSize));
            for (const chunk of chunks) {
              const read = equipment.get([key, chunk]);
              read.onsuccess = () => {
                if (!read.result) return;
                const decoded = Core.decodeItems(read.result, context.codec.templates, context.strings, context.codec.values);
                context.chunks.set(chunk, decoded);
                result.items.push(...decoded.filter(item => wanted.has(item.id) && !item._smDeleted));
              };
            }
          } else {
            // Each response clones at most 2,048 items, so a large cold cache
            // does not deserialize the entire warehouse in one main-thread task.
            const chunks = [];
            const readBatch = offset => {
              const read = equipment.getAll(IDBKeyRange.bound([key, offset], [key, offset + 16], false, true));
              read.onsuccess = () => {
                chunks.push(...read.result);
                if ((offset + 16) * equipmentChunkSize < context.storageOrder.length) readBatch(offset + 16);
                else result.items = Core.pagedItems(chunks, context.codec.templates, context.codec.values, context.storageOrder, context.order);
              };
            };
            readBatch(0);
          }
          };
          const cached = recordCodecs.get(key);
          if (!metadata._smCodecRef) withCodec(Core.itemCodecFromTemplates(metadata._smUniqueTemplates, metadata._smUniqueValues));
          else if (cached?.revision === metadata._smCodecRef) withCodec(cached.codec);
          else {
            const codecRead = accounts.get(key + ':codec:v1');
            codecRead.onsuccess = () => {
              if (codecRead.result?.revision !== metadata._smCodecRef) { tx.abort(); reject(Error('装备缓存压缩字典版本不匹配')); return; }
              const codec = Core.itemCodecFromTemplates(codecRead.result.templates, codecRead.result.values);
              rememberRecordCodec(key, metadata._smCodecRef, codec); withCodec(codec);
            };
          }
        };
      } else if (Array.isArray(value.tabs) && Array.isArray(value.items)) {
        const previous = ids && recordContexts.get(value);
        const { items, ...metadata } = value;
        if (!previous) Core.shareItemStrings(items);
        const codec = previous ? Core.extendItemCodec(previous.codec, items) : Core.prepareItemCodec(items);
        const codecChanged = previous && codec !== previous.codec;
        const codecRef = (!codecChanged && previous?.codecRef) || Date.now().toString(36) + Math.random().toString(36).slice(2);
        if (!previous?.codecRef || codecChanged) accounts.put({ revision: codecRef, templates: codec.templates, values: codec.values || [] }, key + ':codec:v1');
        committedCodec = { revision: codecRef, codec };
        delete metadata._smUniqueTemplates; delete metadata._smUniqueValues;
        if (!previous) {
          committedItems = { chunks: [], codec, order: items.map(item => item.id) };
          equipment.delete(range);
          const writeBatch = offset => {
            try {
              const end = Math.min(items.length, offset + equipmentChunkSize * 16); let last;
              for (let index = offset; index < end; index += equipmentChunkSize) {
                const chunk = Core.encodeItems(items.slice(index, index + equipmentChunkSize), codec);
                committedItems.chunks.push(chunk); last = equipment.put(chunk, [key, index / equipmentChunkSize]);
              }
              if (end < items.length) last.onsuccess = () => writeBatch(end);
            } catch (error) { tx.abort(); reject(error); }
          };
          writeBatch(0);
        } else {
          const updates = new Map(items.map(item => [item.id, item]));
          const removed = new Set(removalIds || []);
          if (removed.size) previous.order = previous.order.filter(id => !removed.has(id));
          if (depositOrder) {
            // Append physical slots; changing visible order must not shift every chunk.
            const physical = previous.storageOrder.slice(), known = new Set(physical);
            for (const id of depositOrder) if (!known.has(id) && updates.has(id)) {
              const chunk = Math.floor(physical.length / equipmentChunkSize);
              if (!previous.chunks.has(chunk)) previous.chunks.set(chunk, []);
              previous.chunks.get(chunk).push(updates.get(id)); physical.push(id); known.add(id);
            }
            const front = [...new Set([...depositOrder].reverse())], moved = new Set(front);
            previous.order = front.concat(previous.order.filter(id => !moved.has(id)));
            previous.storageOrder = physical;
          }
          for (const [chunk, saved] of previous.chunks) if (saved.some(item => updates.has(item.id) || removed.has(item.id)))
            equipment.put(Core.encodeItems(saved.map(item => removed.has(item.id) ? { id: item.id, _smDeleted: true } : updates.get(item.id) || item), codec), [key, chunk]);
        }
        // The order vector and assignments need no rewrite for value-only changes.
        if (!previous || codecChanged || !previous.codecRef || !metadata._smMetaRevision || depositOrder || removalIds?.length || ids.length === 0 || ids.some(id => previous.assignments.get(id) !== metadata.assignments[id])) {
          committedRevision = Date.now().toString(36) + Math.random().toString(36).slice(2);
          accounts.put({ ...metadata, _smMetaRevision: committedRevision, ...(previous && previous.storageOrder !== previous.order ? { _smStorageOrder: previous.storageOrder } : {}), _smCodecRef: codecRef, _smItemOrder: previous?.order || items.map(item => item.id) }, key);
        }
      } else accounts.put(value, key); // Skill stone cache keeps its independent format.
      } catch (error) { tx.abort(); reject(error); }
    });
  }
  async function lock(fn) {
    // Serialize separate browser tabs as well as local UI edits.
    if (!navigator.locks) throw Error('浏览器不支持安全的本地仓库锁，请升级浏览器');
    return navigator.locks.request('fpoe-stash:' + account, fn);
  }
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('fpoe-stash') : null;
  const outgoingStorage = new Map(), incomingStorage = new Map();
  function mergeStorageNotice(pending, data) {
    const key = typeof data === 'string' ? data : data?.account;
    if (!key) return;
    let notice = pending.get(key);
    if (!notice) { notice = { account: key, ids: new Set(), full: false }; pending.set(key, notice); }
    if (typeof data === 'string' || !Array.isArray(data.ids)) { notice.full = true; notice.ids.clear(); }
    else if (!notice.full) for (const id of data.ids) notice.ids.add(id);
    return key;
  }
  function takeStorageNotice(pending, key) {
    const notice = pending.get(key); pending.delete(key);
    return notice.full ? key : { account: key, ids: [...notice.ids] };
  }
  const outgoingGate = Core.createBatchGate(key => {
    broadcastStorage(takeStorageNotice(outgoingStorage, key));
  }, 200, { hasWork: key => outgoingStorage.has(key) });
  const incomingGate = Core.createBatchGate(async key => {
    const data = takeStorageNotice(incomingStorage, key);
    try { await receiveStorageBroadcast(data); }
    catch (error) { notice = error.message; syncError = true; updateStatus(); }
  }, 200, { hasWork: key => incomingStorage.has(key) });
  const broadcastStorage = channel?.postMessage.bind(channel);
  if (channel) channel.postMessage = data => { const key = mergeStorageNotice(outgoingStorage, data); if (key) outgoingGate.request(key); };
  function queueStorageBroadcast(data) {
    const key = typeof data === 'string' ? data : data?.account;
    if (!key || key !== account || key !== identity()) return;
    mergeStorageNotice(incomingStorage, data); incomingGate.request(key);
  }
  async function change(mutator, preservePageRefresh = false, automatic = false) {
    const key = account;
    if (!key || identity() !== key) throw Error('角色已变化，请等待重新加载');
    await lock(async () => {
      const next = await record(key) || Core.empty(); await mutator(next); Core.ensureCreationOrder(next.tabs);
      if (identity() !== key) throw Error('角色已变化');
      await record(key, next); if (key === account && key === identity()) state = next;
    });
    channel?.postMessage(key); render(preservePageRefresh, automatic);
  }
  // Tab edits change metadata/assignments, never equipment values or order.
  // Empty ids read no equipment chunks; rule-based creation still reads items
  // for routing, but commits only the account metadata under the same lock.
  async function changeMetadata(mutator, { readItems = false } = {}) {
    const key = account;
    if (!key || identity() !== key) throw Error('角色已变化，请等待重新加载');
    await lock(async () => {
      const next = await record(key, undefined, readItems ? undefined : []) || Core.empty();
      const context = recordContexts.get(next);
      await mutator(next); Core.ensureCreationOrder(next.tabs);
      if (identity() !== key) throw Error('角色已变化');
      await record(key, next, []);
      if (key !== account || identity() !== key) return;
      if (!readItems && context) {
        // Another tab may have changed membership since our last broadcast.
        // Reuse live equipment only when it still matches persisted order.
        const items = state.items;
        next.items = items.length === context.order.length && context.order.every((id, index) => items[index]?.id === id)
          ? items : (await record(key)).items;
      }
      state = next;
    });
    channel?.postMessage(key); render(true);
  }
  async function receiveStorageBroadcast(data) {
    const key = typeof data === 'string' ? data : data?.account;
    if (!key || key !== account || key !== identity()) return;
    if (globalThis.document?.hidden) { backgroundBroadcastAccount = key; return; }
    await navigator.locks.request('fpoe-stash:' + key, async () => {
      if (key !== account || key !== identity()) return;
      const ids = Array.isArray(data?.ids) ? data.ids : undefined;
      const partial = ids && ids.every(id => Core.findItem(state.items, id));
      const next = await record(key, undefined, partial ? ids : undefined);
      if (key !== account || key !== identity() || !next) return;
      // Main-warehouse UI/settings/classification broadcasts are independent of
      // recombinator page content. Invalidate only when equipment actually changed.
      if ((recombinatorSession?.queries.size || recombinatorMemory?.queries.size) && ((!partial && next.items.length !== state.items.length)
        || next.items.some(item => Core.equipmentFingerprint(Core.findItem(state.items, item.id)) !== Core.equipmentFingerprint(item)))) resetRecombinatorCache();
      if (!partial) { state = next; render(true, true); return; }
      const changed = []; let assignmentsChanged = false;
      for (const item of next.items) {
        if (Core.equipmentFingerprint(Core.findItem(state.items, item.id)) !== Core.equipmentFingerprint(item)) changed.push(item);
        Core.replaceItem(state.items, item);
        if (state.assignments[item.id] !== next.assignments[item.id]) assignmentsChanged = true;
      }
      if (assignmentsChanged) { state.assignments = next.assignments; render(true, true); }
      else for (const item of changed) if (panel?.isConnected && !nativeView) replaceEquipmentCard(item);
    });
  }
  channel?.addEventListener('message', e => queueStorageBroadcast(e.data));
  let retryAfterUntil = 0, activeQueries = 0;
  const queryQueue = [];
  function withQuerySlot(task, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(new DOMException('取消', 'AbortError')); return; }
      const job = { task, resolve, reject, signal, abort: () => {
        const index = queryQueue.indexOf(job);
        if (index >= 0) queryQueue.splice(index, 1);
        reject(new DOMException('取消', 'AbortError'));
      } };
      signal?.addEventListener('abort', job.abort, { once: true });
      queryQueue.push(job); drainQueryQueue();
    });
  }
  function drainQueryQueue() {
    while (activeQueries < 3 && queryQueue.length) {
      const job = queryQueue.shift();
      job.signal?.removeEventListener('abort', job.abort);
      activeQueries++;
      Promise.resolve().then(job.task).then(job.resolve, job.reject).finally(() => {
        activeQueries--; drainQueryQueue();
      });
    }
  }
  async function pause(ms, signal) {
    if (signal?.aborted) throw new DOMException('取消', 'AbortError');
    await new Promise((resolve, reject) => {
      const abort = () => { clearTimeout(t); reject(new DOMException('取消', 'AbortError')); };
      const t = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
  async function request(path, signal, immediate = false, onRetry = () => {}) {
    const requestAccount = account;
    return withQuerySlot(() => readInventory(path, signal, onRetry, requestAccount), signal);
  }
  async function readInventory(path, signal, onRetry, requestAccount) {
    let failures = 0, throttles = 0;
    for (;;) {
      while (Date.now() < retryAfterUntil) await pause(retryAfterUntil - Date.now(), signal);
      if (signal?.aborted) throw new DOMException('取消', 'AbortError');
      if (!account || account !== requestAccount || identity() !== account) throw Error('请先登录当前角色');
      const r = await fetch(path, { fpoeStashSync: true, headers: { authorization: 'Bearer ' + token() }, cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000) });
      const text = await r.text();
      let j;
      try { j = JSON.parse(text); } catch {}
      const message = j?.message || text;
      const tryAfter = String(message).match(/\b(?:re)?try\s+(?:again\s+)?after\b\s*[:：]?\s*(?:(\d+(?:\.\d+)?)\s*(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|毫秒|秒|分钟)?)?/i);
      const throttled = r.status === 429 || (j?.success !== true && Boolean(tryAfter));
      if (throttled || r.status >= 500) {
        const header = r.headers.get('Retry-After');
        const headerDelay = header ? (Number.isFinite(Number(header)) ? Number(header) * 1000 : Date.parse(header) - Date.now()) : 0;
        const unit = tryAfter?.[2] || 's';
        const messageDelay = Number(tryAfter?.[1] || 0) * (/^(?:ms|msec|millisecond|毫秒)/i.test(unit) ? 1 : /^(?:m|min|分钟)/i.test(unit) ? 60000 : 1000);
        const retry = Math.max(Number.isFinite(headerDelay) ? headerDelay : 0, messageDelay);
        const backoff = 2000 * 2 ** Math.min(throttled ? throttles++ : failures, 4);
        retryAfterUntil = Math.max(retryAfterUntil, Date.now() + (retry > 0 ? retry : backoff));
        // Rate limits are temporary: keep this page pending until allowed or cancelled.
        // Unrelated server failures retain the existing five-attempt bound.
        if (throttled || ++failures < 5) {
          onRetry(Math.max(0, retryAfterUntil - Date.now()));
          continue;
        }
      }
      if (/^\/api\/equipment\/[^/?]+$/.test(path) && j?.success === false && j.message === '装备不存在') {
        const error = Error(j.message); error.equipmentMissing = true; throw error;
      }
      if (!r.ok) throw Error('库存读取失败 HTTP ' + r.status);
      if (j?.success !== true || !j.data) throw Error(j?.message || '库存读取失败');
      return j.data;
    }
  }
  async function sync(kind = 'incremental', keepMinimized = false) {
    if (kind === 'check') return checkInventoryTotal();
    if (document.hidden && !keepMinimized) { deferBackgroundSync(kind); return; }
    if (syncing || !initialized) return;
    const repair = kind === 'repair';
    if (repair) kind = 'full';
    syncPopup = repair || keepMinimized;
    if (!syncPopup) inventoryMismatch = null;
    if (!state.syncedAt) kind = 'full';
    let changed = false;
    const key = account, revision = dirty;
    syncing = true; syncKind = repair ? 'repair' : kind; syncError = false; controller = new AbortController();
    syncProgress = `${kind === 'full' ? '全量同步' : '增量查询'} 0 / … 页`;
    {
      inventoryCheck?.abort(); syncMeter = { done: 0, total: null }; if (!keepMinimized) syncMinimized = false; updateSyncWidget();
      pendingSync = null; backgroundSyncKind = null; deferredSync = false;
      cancelPageRefresh();
    }
    notice = syncProgress; updateStatus();
    try {
      const read = async (p, signal) => {
        // The server caps each page at 30 regardless of pageSize.
        const startedAt = Date.now();
        const data = await request('/api/character/backpack/' + p + '?storage=true&pageSize=30', signal, false, ms => {
          notice = `${syncProgress} · 请求暂缓，等待 ${Math.ceil(ms / 1000)} 秒后重试第 ${p} 页`;
          updateStatus();
        });
        return { ...data, items: data.items.map(item => Core.fetchedEquipment(item, startedAt)) };
      };
      const progress = (n, total, done, pages) => {
        syncMeter = { done, total: Math.max(1, pages) };
        syncProgress = `${kind === 'full' ? '全量同步' : '增量查询'} 已查询 ${done} / ${pages} 页`;
        notice = `${syncProgress} · ${n.toLocaleString()} / ${total.toLocaleString()} 件`; updateStatus();
      };
      const result = kind === 'full' ? { items: await Core.scan(read, controller.signal, progress) }
        : await Core.scanIncremental(read, new Set(state.items.filter(i => !i.localSnapshotMissing).map(Core.id)), controller.signal, progress);
      if (key !== account || key !== identity() || revision !== dirty) throw Error('同步期间库存有操作，等待下一次同步');
      let removed = [];
      if (kind === 'full' || result.items.length) { await change(next => {
        if (key !== account || revision !== dirty || controller.signal.aborted) throw Error('同步已取消');
        if (kind === 'full') {
          const live = new Set(result.items.map(Core.id));
          removed = next.items.filter(item => !live.has(Core.id(item))).map(Core.id);
        }
        Object.assign(next, kind === 'full' ? Core.reconcile(next, result.items) : Core.supplement(next, result.items, result.total));
      }, true); changed = true; }
      if (kind === 'full') {
        const live = new Set(state.items.map(Core.id));
        for (const id of removed) {
          const operationKey = key + ':' + id;
          operationRevisions.set(operationKey, Math.max(state.fullSyncedAt, operationRevisions.get(operationKey) || 0));
        }
        for (const id of selected) if (!live.has(id)) selected.delete(id);
        for (const id of observedEquipment.keys()) if (!live.has(id)) observedEquipment.delete(id);
        for (const [queryKey, job] of operationQueries) if (job.account === key && !live.has(job.id)) operationQueries.delete(queryKey);
        cancelPageRefresh();
      }
      if (kind === 'full') { inventoryMismatch = null; syncMeter = { done: 1, total: 1 }; }
      notice = kind === 'full' ? `全量完成 · ${state.items.length.toLocaleString()} 件 · 已移除 ${removed.length.toLocaleString()} 件不在库存的装备` : `补充 ${result.items.length} 件 · 缓存 ${state.items.length.toLocaleString()} 件`;
      if (kind === 'incremental' && result.total !== state.items.length) notice += '；数量不同，可全量刷新校准';

    } catch (e) {
      controller.abort();
      notice = (e.name === 'AbortError' ? '同步已取消' : e.message) + '；保留上次完整缓存';
      syncError = e.name !== 'AbortError' && !/取消/.test(e.message);
    } finally {
      if (syncMeter) syncMeter.message = notice;
      syncing = false; controller = null; updateStatus(); if (changed) render(true);
      const queued = pendingSync; pendingSync = null;
      if (initialized && queued === 'check' && key === account && key === identity()) return requestSync('check');
      if (initialized && kind === 'incremental' && (queued === 'full' || queued === 'repair')) requestSync(queued);
      else if (initialized && key !== account) scheduleSync();
    }
  }
  function requestSync(kind) {
    clearTimeout(timer);
    if (!initialized) return;
    if (syncing) {
      if (kind === 'repair' && syncKind === 'incremental' && pendingSync !== 'full') pendingSync = 'repair';
      if (kind === 'full' && syncKind !== 'full') { pendingSync = 'full'; controller.abort(); }
      return;
    }
    return sync(kind);
  }
  function refreshClick() { requestSync('incremental'); }
  function scheduleSync(kind = 'incremental') { clearTimeout(timer); timer = setTimeout(() => requestSync(kind), 900); }
  function observeSnapshot(item, stamp) {
    const cached = observedEquipment.get(item.id);
    if (cached && cached.stamp > stamp) return;
    observedEquipment.delete(item.id); observedEquipment.set(item.id, { item: clone(item), stamp });
    // Only recent already-delivered data, not another inventory/network cache.
    const limit = globalThis.document?.hidden ? 64 : 300;
    while (observedEquipment.size > limit) observedEquipment.delete(observedEquipment.keys().next().value);
  }
  function equipmentFromPage(id) {
    for (const node of document.querySelectorAll('.equipment-container')) {
      let component = node.__vueParentComponent;
      for (let i = 0; component && i < 8; i++, component = component.parent) {
        const value = component.props?.equipment;
        if (value?.id === id) { try { return clone(value); } catch {} }
      }
    }
    return null;
  }
  function readBody(body) {
    try {
      if (typeof body === 'string') return JSON.parse(body);
      if (body instanceof URLSearchParams || body instanceof FormData) return Object.fromEntries(body);
      return body && typeof body === 'object' ? body : {};
    } catch { return {}; }
  }
  function observationMeta(url, method, body, key = identity(), stamp = Date.now()) {
    try {
      const parsed = new URL(url, location.href);
      if (parsed.origin !== location.origin || !/^\/api\/(equipment(?:\/|$)|skillstone(?:\/|$)|shop\/buy$|craft(?:\/|$)|market\/(?:sell|remove)$|mail\/(?:send$|[^/]+\/claim$)|character\/(?:backpack|skillstones)\/)/.test(parsed.pathname)) return null;
      const data = readBody(body), equipmentId = typeof data.equipmentId === 'string' ? data.equipmentId : parsed.pathname === '/api/market/sell' && [2, 3].includes(Number(data.type)) && typeof data.itemId === 'string' ? data.itemId : '';
      return { path: parsed.pathname, storageRead: parsed.searchParams.get('storage') === 'true', method: String(method).toUpperCase(), account: key, stamp, equipmentId, readRevision: dirty,
        storageOrigins: [equipmentId, data.equipmentIdA, data.equipmentIdB, ...(Array.isArray(data.equipmentIds) ? data.equipmentIds : [])]
          .filter(id => nativeStorageLocations.get(key + ':' + id)?.stored === true)
          .map(id => ({ id, confirmedAt: nativeStorageLocations.get(key + ':' + id).stamp })),
        gemOnly: false, stoneIds: [...new Set([data.stoneId, data.skillStoneId, ...(Array.isArray(data.stoneIds) ? data.stoneIds : []), ...(Array.isArray(data.skillStoneIds) ? data.skillStoneIds : []), ...(parsed.pathname === '/api/market/sell' && Number(data.type) === 1 ? [data.itemId] : [])].filter(id => typeof id === 'string'))],
        preview: data.preview === true,
        modifyType: Number(data.type), sourceEquipmentId: typeof data.sourceEquipmentId === 'string' ? data.sourceEquipmentId : '',
        recombinationIds: [data.equipmentIdA, data.equipmentIdB].filter(id => typeof id === 'string' && id),
        recombinationSnapshots: [data.equipmentIdA, data.equipmentIdB].filter(id => typeof id === 'string' && id).map(id => observedEquipment.get(id)?.item || Core.findItem(state.items, id)).filter(Boolean),
        equipmentIds: [...new Set([equipmentId, ...(Array.isArray(data.equipmentIds) ? data.equipmentIds : [])].filter(id => typeof id === 'string' && id))],
        snapshot: equipmentId ? observedEquipment.get(equipmentId)?.item || equipmentFromPage(equipmentId) || Core.findItem(state.items, equipmentId) : null };
    } catch { return null; }
  }
  // Native fetch/XHR need the same explicit location evidence as assistant events.
  const nativeStorageLocations = new Map();
  function rememberNativeStorage(key, id, stored, stamp) {
    if (!id) return;
    const mapKey = key + ':' + id;
    if ((nativeStorageLocations.get(mapKey)?.stamp ?? -Infinity) > stamp) return;
    nativeStorageLocations.delete(mapKey); nativeStorageLocations.set(mapKey, { stored, stamp });
    if (nativeStorageLocations.size > 10000) nativeStorageLocations.delete(nativeStorageLocations.keys().next().value);
  }
  const operationRevisions = new Map(), operationQueries = new Map(), operationControllers = new Set();
  const depositWrites = new Map(), equipmentWrites = new Map(), removalWrites = new Map();
  const storageWriteWindow = 200;
  const storageWriteGate = Core.createBatchGate(async key => {
    if (removalWrites.has(key)) await flushStorageRemovals(key, removalWrites.get(key));
    if (depositWrites.has(key)) await flushDeposits(key, depositWrites.get(key));
    if (equipmentWrites.has(key)) await flushEquipmentWrites(key, equipmentWrites.get(key));
  }, storageWriteWindow, { hasWork: key => removalWrites.has(key) || depositWrites.has(key) || equipmentWrites.has(key),
    now: () => globalThis.performance?.now() ?? Date.now(), schedule: (fn, delay) => setTimeout(fn, delay), cancel: id => clearTimeout(id) });
  function queueStorageRemoval(meta, ids, checks = {}) {
    return new Promise((resolve, reject) => {
      let batch = removalWrites.get(meta.account);
      if (!batch) { batch = []; removalWrites.set(meta.account, batch); }
      batch.push({ ids, stamp: meta.stamp, resolve, reject, ...checks }); storageWriteGate.request(meta.account);
    });
  }
  async function flushStorageRemovals(key, batch) {
    removalWrites.delete(key);
    let removedIDs = new Set();
    try {
      if (key === account && key === identity()) await navigator.locks.request('fpoe-stash:' + key, async () => {
        const requested = [...new Set(batch.flatMap(job => job.ids))];
        let next = await record(key, undefined, requested);
        if (next && !recordContexts.has(next)) next = await record(key);
        if (!next || key !== account || key !== identity()) return;
        const active = new Set();
        for (const job of batch) for (const id of job.ids) {
          if (operationRevisions.get(key + ':' + id) !== job.stamp || (job.valid && !job.valid())) continue;
          if (job.before && (JSON.stringify(Core.findItem(next.items, id)) !== job.before || JSON.stringify(Core.findItem(state.items, id)) !== job.before)) continue;
          active.add(id);
        }
        const context = recordContexts.get(next), oldOrder = context?.order;
        const sameMetadata = next._smMetaRevision && next._smMetaRevision === state._smMetaRevision;
        removedIDs = new Set(next.items.filter(item => active.has(item.id)).map(item => item.id));
        const removed = removedIDs.size;
        if (!removed) return;
        next.items = next.items.filter(item => !active.has(item.id));
        for (const id of active) delete next.assignments[id];
        if (batch.some(job => job.confirmedMissing && job.ids.some(id => removedIDs.has(id)))) { dirty++; controller?.abort(); }
        if (Number.isFinite(next.serverTotal)) next.serverTotal = Math.max(0, next.serverTotal - removed);
        if (context) await record(key, next, requested, undefined, [...active]);
        else {
          // Legacy inline account records contain the full array already.
          await record(key, next);
        }
        if (key !== account || key !== identity()) return;
        if (!context || sameMetadata || (oldOrder.length === state.items.length && oldOrder.every((id, i) => state.items[i]?.id === id))) {
          const items = Core.inheritItemPages(state.items, state.items.filter(item => !active.has(item.id)));
          state = { ...next, items };
        } else state = await record(key);
        channel?.postMessage(key); render(true, true);
      });
      for (const job of batch) job.resolve(job.ids.some(id => removedIDs.has(id)));
    } catch (error) { for (const job of batch) job.reject(error); }
  }
  function queueDeposit(key, equipment, revision) {
    return new Promise((resolve, reject) => {
      let batch = depositWrites.get(key);
      if (!batch) {
        batch = []; depositWrites.set(key, batch);

      }
      batch.push({ equipment, revision, resolve, reject }); storageWriteGate.request(key);
    });
  }
  async function flushDeposits(key, batch) {
    try {
      await navigator.locks.request('fpoe-stash:' + key, async () => {
        // Keep accepting nearby notifications while waiting for another writer.
        depositWrites.delete(key);
        const valid = job => key === account && identity() === key
          && operationRevisions.get(key + ':' + job.equipment.id) === job.revision;
        const pending = batch.filter(valid);
        if (!pending.length) return;
        const ids = [...new Set(pending.map(job => job.equipment.id))];
        const saved = await record(key, undefined, ids, []) || Core.empty();
        const active = pending.filter(valid);
        if (!active.length) return;
        const incoming = active.map(job => job.equipment), context = recordContexts.get(saved);
        const oldOrder = context?.order;
        const sameMetadata = saved._smMetaRevision && saved._smMetaRevision === state._smMetaRevision;
        const next = Core.storeManyLocally(saved, incoming);
        if (context) recordContexts.set(next, context);
        await record(key, next, context ? ids : undefined, context ? incoming.map(item => item.id) : undefined);
        if (key !== account || identity() !== key) return;
        if (oldOrder && (sameMetadata || (state.items.length === oldOrder.length && oldOrder.every((id, i) => state.items[i]?.id === id)))) {
          // Reuse compressed records already held by the view, without reading
          // or rewriting unrelated equipment. Metadata comes from the locked read.
          const local = Core.storeManyLocally(state, incoming, true);
          const updated = { ...next, items: Core.inheritItemPages(state.items, local.items) };
          updateDepositFilter(state, updated, incoming, sameMetadata);
          state = updated;
        } else state = context ? await record(key) : next;
        channel?.postMessage(key); render(true, true);
      });
      for (const job of batch) job.resolve();
    } catch (error) { if (depositWrites.get(key) === batch) depositWrites.delete(key); for (const job of batch) job.reject(error); }
  }
  // Existing items retain sparse chunk writes. Discoveries expand to a full
  // membership transaction under the same cross-tab lock, once per reply batch.
  function queueEquipmentWrite(key, update, ids, allowInsert = false) {
    return new Promise((resolve, reject) => {
      let batch = equipmentWrites.get(key);
      if (!batch) {
        batch = []; equipmentWrites.set(key, batch);

      }
      batch.push({ update, resolve, reject, ids, allowInsert }); storageWriteGate.request(key);
    });
  }
  async function flushEquipmentWrites(key, batch) {
    try {
      await navigator.locks.request('fpoe-stash:' + key, async () => {
        equipmentWrites.delete(key);
        let ids = batch.every(job => job.ids) ? [...new Set(batch.flatMap(job => job.ids))] : undefined;
        const allowsInsert = batch.some(job => job.allowInsert);
        let next = await record(key, undefined, ids, allowsInsert ? [] : undefined);
        let context = next && recordContexts.get(next);
        let indexes = new Map((next?.items || []).map((item, index) => [item.id, index]));
        if (!context && batch.some(job => job.allowInsert && job.ids.some(id => !indexes.has(id) || !Core.findItem(state.items, id)))) {
          if (ids) { ids = undefined; next = await record(key); }
          next ||= Core.empty(); context = recordContexts.get(next);
          indexes = new Map(next.items.map((item, index) => [item.id, index]));
        }
        const oldOrder = context?.order;
        const sameMetadata = next?._smMetaRevision && next._smMetaRevision === state._smMetaRevision;
        const previousLength = next?.items.length || 0;
        const commits = batch.map(job => job.update(next, indexes));
        if (commits.some(Boolean)) {
          const added = next.items.length > previousLength;
          const inserted = added ? next.items.slice(previousLength) : [];
          if (added) {
            if (!context) next.items = next.items.slice(previousLength).reverse().concat(next.items.slice(0, previousLength));
            // Stop a pre-discovery warehouse scan without invalidating other
            // independent GET replies that are discovering equipment too.
            controller?.abort();
          }
          await record(key, next, ids, context && inserted.length ? inserted.map(item => item.id) : undefined);
          const reload = !ids && batch.some(job => job.allowInsert);
          if (reload && key === account && key === identity()) state = next;
          const previousView = state, previousRevision = context ? Core.itemsRevision(state.items) : 0;
          const previousFilter = context ? filteredViewCache : null;
          const assignmentsChanged = context && next.items.some(item => state.assignments[item.id] !== next.assignments[item.id]);
          const orderCurrent = context && (sameMetadata || (oldOrder.length === state.items.length && oldOrder.every((id, i) => state.items[i]?.id === id)));
          let reloaded = false;
          if (context && key === account && key === identity()) {
            if (!orderCurrent) { state = await record(key); reloaded = true; }
            else if (!sameMetadata || assignmentsChanged) state = { ...next, items: state.items };
          }
          for (const commit of commits) if (commit) commit();
          if (context && allowsInsert && key === account && key === identity()) {
            const missing = next.items.filter(item => !Core.findItem(state.items, item.id));
            if (missing.length) {
              if (sameMetadata || (oldOrder.length === state.items.length && oldOrder.every((id, i) => state.items[i]?.id === id))) {
                const local = Core.storeManyLocally(state, missing, true);
                const updated = { ...next, items: Core.inheritItemPages(state.items, local.items) };
                updateSparseFilter(previousFilter, previousView, updated, next.items, missing, previousRevision, sameMetadata); state = updated;
              } else state = await record(key);
              render(true, true);
            }
          }
          if (context && state.items === previousView.items) updateSparseFilter(previousFilter, previousView, state, next.items, [], previousRevision, sameMetadata);
          if (!reloaded && key === account && next?._smMetaRevision) { state._smMetaRevision = next._smMetaRevision; state._smCodecRef = next._smCodecRef; }
          if (context && (reloaded || !sameMetadata || assignmentsChanged)) render(true, true);
          channel?.postMessage(ids ? { account: key, ids } : key);
          if (reload && key === account && key === identity()) render(true, true);
        }
      });
      for (const job of batch) job.resolve();
    } catch (error) { if (equipmentWrites.get(key) === batch) equipmentWrites.delete(key); for (const job of batch) job.reject(error); }
  }
  async function removeMissingEquipment(key, id, before, valid) {
    if (key !== account || identity() !== key || !valid() || JSON.stringify(Core.findItem(state.items, id)) !== before) return false;
    const revision = operationRevisions.get(key + ':' + id);
    const removed = await queueStorageRemoval({ account: key, stamp: revision }, [id], { before, valid, confirmedMissing: true });
    if (removed && key === account && key === identity()) {
      selected.delete(id); observedEquipment.delete(id); operationQueries.delete(key + ':' + id);
    }
    return removed;
  }
  let operationWorkers = 0;
  function repairMissingSnapshots() {
    if (!account || identity() !== account) return;
    for (const item of state.items) {
      if (!item.localSnapshotMissing) continue;
      const key = account + ':' + item.id;
      if (nativeStorageLocations.get(key)?.stored === false || operationQueries.has(key)) continue;
      const revision = operationRevisions.get(key) ?? Date.now();
      operationRevisions.set(key, revision);
      operationQueries.set(key, { account, id: item.id, revision });
    }
    if (operationQueries.size) setTimeout(drainOperationQueries, 0);
  }
  function queueObservedSnapshot(key, item, stamp, valid, operation = false, allowInsert = false, membershipStamp = stamp) {
    return queueEquipmentWrite(key, (next, indexes) => {
      if (!valid() || !next) return;
      const location = nativeStorageLocations.get(key + ':' + item.id);
      if (location?.stored === false && location.stamp >= membershipStamp) return;
      const index = indexes.get(item.id) ?? -1;
      // A bare detail/craft result does not establish storage membership.
      // Explicit storage-origin evidence may repair missing cached membership.
      // Check persisted membership inside the cross-tab write lock.
      if (index < 0 && !allowInsert) return;
      const previous = next.items[index];
      // A completed full scan is authoritative for membership. Reads and craft
      // replies started before that snapshot must not resurrect absent items.
      if (index < 0 && Math.min(stamp, membershipStamp) <= (next.fullSyncedAt || 0)) return;
      // A successful mutation wins over reads started while it was in flight.
      if (!operation && (previous?._smRequestAt || 0) > stamp) return;
      const changed = !previous || Core.equipmentFingerprint(previous) !== Core.equipmentFingerprint(item);
      const fresh = Core.fetchedEquipment(item, stamp);
      if ((!previous || previous.localSnapshotMissing) && !Object.hasOwn(next.assignments, item.id)) {
        const target = Core.destination(fresh, next.tabs); if (target) next.assignments[item.id] = target;
      }
      if (index < 0) {
        indexes.set(item.id, next.items.length); next.items.push(clone(fresh));
        if (Number.isFinite(next.serverTotal)) next.serverTotal++;
        next.locallyUpdatedAt = Date.now();
      } else {
        next.items[index] = clone(fresh);
      }
      return () => {
        if (!valid()) return;
        Core.replaceItem(state.items, clone(fresh));
        observeSnapshot(fresh, stamp);
        if (state.assignments[item.id] !== next.assignments[item.id]) state.assignments = { ...state.assignments, [item.id]: next.assignments[item.id] };
        if (index >= 0 && changed && panel?.isConnected && !nativeView) replaceEquipmentCard(fresh);
      };
    }, [item.id], allowInsert);
  }
  async function applyOperationSnapshot(key, item, revision, confirmedAt = 0) {
    await queueObservedSnapshot(key, item, revision,
      () => account === key && identity() === key && operationRevisions.get(key + ':' + item.id) === revision, true, confirmedAt > 0, confirmedAt || revision);
  }
  async function drainOperationQueries() {
    if (operationWorkers >= 3) return;
    operationWorkers++;
    try {
      while (operationQueries.size) {
        const [key, job] = operationQueries.entries().next().value; operationQueries.delete(key);
        const valid = () => job.account === account && identity() === job.account && operationRevisions.get(key) === job.revision;
        if (!valid()) continue;
        const before = JSON.stringify(Core.findItem(state.items, job.id));
        const abort = new AbortController(); operationControllers.add(abort);
        try {
          const data = await request('/api/equipment/' + encodeURIComponent(job.id), abort.signal, true);
          if (!valid()) continue;
          const item = Core.equipmentSnapshots(data).find(i => i.id === job.id);
          if (!item) throw Error('未收到完整装备资料');
          await applyOperationSnapshot(job.account, item, job.revision, job.confirmedAt);
        } catch (error) {
          if (valid()) {
            if (error.equipmentMissing) await removeMissingEquipment(job.account, job.id, before, valid);
            else { notice = '操作已成功，装备资料同步失败：' + error.message; syncError = true; updateStatus(); }
          }
        }
        finally { operationControllers.delete(abort); }
      }
    } finally { operationWorkers--; }
  }
  let mailArrivalTimer = null;
  function queueMailStorageArrivals(meta) {
    // Native "claim all" calls the single-mail endpoint repeatedly. Coalesce
    // nearby successes and invalidate reads taken before the attachments arrived.
    dirty++; controller?.abort();
    clearTimeout(mailArrivalTimer);
    mailArrivalTimer = setTimeout(() => {
      mailArrivalTimer = null;
      if (meta.account !== account || meta.account !== identity()) return;
      return refreshStorageArrivals(meta);
    }, 250);
  }
  async function refreshStorageArrivals(meta) {
    const revision = ++dirty; controller?.abort();
    const abort = new AbortController(); operationControllers.add(abort);
    const valid = () => meta.account === account && meta.account === identity() && revision === dirty;
    try {
      let head = [];
      const result = await Core.scanIncremental(async (page, signal) => {
        const startedAt = Date.now();
        const data = await request('/api/character/backpack/' + page + '?storage=true&pageSize=30', signal, true);
        if (!valid()) throw Error('库存已变化');
        const items = data.items.map(item => Core.fetchedEquipment(item, startedAt));
        if (page === 1) head = items;
        return { ...data, items };
      }, new Set(state.items.filter(i => !i.localSnapshotMissing).map(Core.id)), abort.signal);
      if (!valid()) return;
      await change(next => {
        if (!valid()) return;
        Object.assign(next, Core.supplement(next, result.items, result.total));
        // Returned items are first even if a stale local cache already knew them.
        Object.assign(next, Core.storeManyLocally(next, [...head].reverse()));
        next.serverTotal = result.total;
      }, true, true);
    } catch (e) {
      if (meta.account === account && identity() === meta.account && !abort.signal.aborted) {
        if (revision !== dirty) scheduleSync('incremental');
        else { notice = '操作已成功，储藏同步失败：' + e.message; syncError = true; updateStatus(); }
      }
    } finally { operationControllers.delete(abort); }
  }
  async function applyObservedRead(meta, payload) {
    // Location observations remain useful when another item's mutation changes
    // dirty during this read. Per-item timestamps reject stale location evidence.
    if (meta.account === account && meta.account === identity()
      && payload?.success === true && meta.path.startsWith('/api/character/backpack/')) {
      for (const item of payload.data?.items || []) {
        if (typeof item?.id === 'string') rememberNativeStorage(meta.account, item.id, meta.storageRead, meta.stamp);
      }
      if (!meta.storageRead) rememberBackpackPage(meta, payload.data?.items);
    }
    const valid = () => meta.account === account && meta.account === identity() && meta.readRevision === dirty;
    if (!valid()) return;
    const detail = meta.path.match(/^\/api\/equipment\/([^/]+)$/);
    if (detail && payload?.success === false && payload.message === '装备不存在') {
      const id = decodeURIComponent(detail[1]), before = JSON.stringify(Core.findItem(state.items, id));
      await removeMissingEquipment(meta.account, id, before, valid);
      return;
    }
    if (payload?.success !== true || (!detail && (!meta.path.startsWith('/api/character/backpack/') || !meta.storageRead))) return;
    const writes = [];
    for (const item of Core.equipmentSnapshots(payload.data)) {
      if (detail && item.id !== decodeURIComponent(detail[1])) continue;
      if (detail) observeSnapshot(item, meta.stamp);
      writes.push(queueObservedSnapshot(meta.account, item, meta.stamp,
        () => valid() && (operationRevisions.get(meta.account + ':' + item.id) || 0) <= meta.stamp, false, !detail && meta.storageRead));
    }
    await Promise.all(writes);
  }
  function acceptObservation(meta, payload) {
    if (!meta || !meta.account || meta.account !== identity() || meta.account !== account) return;
    gemObserve(meta, payload);
    if (meta.gemOnly || /^\/api\/(skillstone\/|character\/skillstones\/|shop\/)/.test(meta.path)) return;
    if (meta.method === 'GET') {
      applyObservedRead(meta, payload).catch(e => { notice = '装备查询同步失败：' + e.message; syncError = true; updateStatus(); });
      return;
    }
    if (payload?.success !== true) return;
    if (meta.method === 'POST' && /^\/api\/mail\/[^/]+\/claim$/.test(meta.path)) {
      resetRecombinatorCache();
      // A mail id is not an equipment id. Read the actual storage arrivals,
      // including when the claim response has no equipment snapshots.
      queueMailStorageArrivals(meta);
      return;
    }
    if (meta.method === 'POST' && meta.path === '/api/equipment/destroyAll') {
      // This endpoint identifies a filter, not the deleted equipment IDs.
      // Incremental arrival scans cannot remove old records, including when
      // bound equipment survives. Reconcile against an authoritative snapshot.
      if (payload.data?.deletedCount === 0) return;
      resetRecombinatorCache(); dirty++; controller?.abort();
      scheduleSync('full');
      return;
    }
    if (meta.method === 'POST' && ['/api/equipment/destroy', '/api/equipment/destroyBatch'].includes(meta.path)
      && payload.data?.deletedCount === 0) return;
    // The recombinator result screen is a real result, not a Hinekora preview.
    // Its explicit preview:true request only calculates predictable-mode odds.
    const recombinationResponse = meta.path === '/api/equipment/recombinate';
    // Native normal crafting sends preview:true even without Hinekora.
    // Only the response preview object indicates a simulated craft result.
    if ((recombinationResponse && meta.preview) || (!recombinationResponse && payload.data?.preview?.equipment)) return;
    workbenchMutationListener?.(meta, payload);
    if (!recombinationResponse) resetRecombinatorCache();
    // Volatile Vaal can return the old equipment together with destroyed:true.
    // That snapshot is no longer inventory; response previews were excluded above.
    const volatileDestroyed = meta.method === 'POST' && meta.path === '/api/equipment/modify'
      && meta.modifyType === 61 && payload.data?.destroyed === true;
    const snapshots = Core.equipmentSnapshots(payload.data).filter(item => !volatileDestroyed || item.id !== meta.equipmentId), snapshotsById = new Map(snapshots.map(item => [item.id, item]));
    if (meta.method === 'POST' && ['/api/market/remove', '/api/equipment/storageAll'].includes(meta.path)) {
      if (meta.path.endsWith('/storageAll') && payload.data?.movedCount === 0) return;
      // Market id identifies a listing, never an equipment record. Read storage order.
      refreshStorageArrivals(meta);
      return;
    }
    const recombination = meta.method === 'POST' && meta.path === '/api/equipment/recombinate';
    const awakening = meta.method === 'POST' && meta.path === '/api/equipment/modify' && meta.modifyType === 84 && meta.sourceEquipmentId;
    const creates = meta.method === 'POST' && (recombination || meta.path === '/api/equipment/batchUseReflectingMist' || (meta.path === '/api/equipment/modify' && [15, 40].includes(meta.modifyType)));
    if (awakening) {
      const id = meta.sourceEquipmentId;
      if (id !== meta.equipmentId) {
        rememberNativeStorage(meta.account, id, false, meta.stamp);
        operationRevisions.set(meta.account + ':' + id, Math.max(meta.stamp, operationRevisions.get(meta.account + ':' + id) || 0));
        operationQueries.delete(meta.account + ':' + id); observedEquipment.delete(id); selected.delete(id);
        dirty++; controller?.abort();
        queueStorageRemoval(meta, [id]).catch(e => { notice = e.message; syncError = true; updateStatus(); });
      }
    }
    if (meta.method === 'POST' && meta.path === '/api/equipment/recombinate') {
      const ids = [...new Set(meta.recombinationIds || [])];
      if (ids.length !== 2) return;
      // Recombination stays in storage only when BOTH inputs were stored.
      // Capture provenance before consuming the inputs below.
      const storedProduct = ids.every(id => {
        const origin = meta.storageOrigins?.find(value => value.id === id);
        const latest = nativeStorageLocations.get(meta.account + ':' + id);
        return origin?.confirmedAt > 0
          && !(latest?.stored === false && latest.stamp >= origin.confirmedAt);
      });
      const products = storedProduct && payload.data?.recombinationSucceeded !== false
        ? snapshots.filter(item => !ids.includes(item.id)) : [];
      updateRecombinatorAfterRecombination(meta, ids,
        payload.data?.recombinationSucceeded === false ? null : snapshots.find(item => !ids.includes(item.id)));
      for (const item of products) rememberNativeStorage(meta.account, item.id, true, meta.stamp);
      // success means the operation was executed. A failed combination may
      // still consume BOTH inputs; never use recombinationSucceeded as a guard.
      for (const id of ids) {
        rememberNativeStorage(meta.account, id, false, meta.stamp);
        operationRevisions.set(meta.account + ':' + id, Math.max(meta.stamp, operationRevisions.get(meta.account + ':' + id) || 0));
        operationQueries.delete(meta.account + ':' + id); observedEquipment.delete(id); selected.delete(id);
      }
      dirty++; controller?.abort();
      queueStorageRemoval(meta, ids).then(async () => {
        if (!storedProduct || payload.data?.recombinationSucceeded === false || account !== meta.account) return;
        if (!products.length) { scheduleSync('incremental'); return; }
        for (const item of products) {
          const key = meta.account + ':' + item.id;
          // A later craft/consumption wins even if this persistence callback runs late.
          if ((operationRevisions.get(key) ?? -Infinity) >= meta.stamp) continue;
          rememberNativeStorage(meta.account, item.id, true, meta.stamp);
          operationRevisions.set(key, meta.stamp);
          await applyOperationSnapshot(meta.account, item, meta.stamp, meta.stamp);
        }
      })
        .catch(e => { notice = e.message; syncError = true; updateStatus(); });
      return;
    }
    if (creates) scheduleSync('incremental');
    for (const item of snapshots) observeSnapshot(item, meta.stamp);
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(meta.method) && meta.path !== '/api/equipment/storage') {
      // A batch can retain bound equipment. Without per-id deletion evidence,
      // a partial count requires detail reads, never removal of every input.
      const partialDestroy = meta.path === '/api/equipment/destroyBatch'
        && (!Number.isFinite(payload.data?.deletedCount) || payload.data.deletedCount < (meta.equipmentIds || []).length);
      const leaves = volatileDestroyed || (!partialDestroy && ['/api/equipment/equip', '/api/equipment/takeoff', '/api/equipment/destroy', '/api/equipment/destroyBatch', '/api/equipment/sell', '/api/market/sell', '/api/mail/send'].includes(meta.path));
      const removals = [];
      const ids = [...new Set([...(meta.equipmentIds || [meta.equipmentId]), ...(leaves ? [] : snapshots.map(i => i.id))])].filter(id => id && (!awakening || id !== meta.sourceEquipmentId));
      for (const id of ids) {
        const key = meta.account + ':' + id, previous = operationRevisions.get(key);
        if (previous != null && previous > meta.stamp) continue;
        const updated = snapshotsById.get(id);
        if (previous === meta.stamp) continue;
        operationRevisions.set(key, meta.stamp);
        operationQueries.delete(key);
        dirty++; controller?.abort();
        if (leaves) { rememberNativeStorage(meta.account, id, false, meta.stamp); selected.delete(id); observedEquipment.delete(id); }
        if (leaves) removals.push(id);
        else if (updated) applyOperationSnapshot(meta.account, updated, meta.stamp, meta.storageOrigins?.find(origin => origin.id === id)?.confirmedAt).catch(e => { notice = e.message; syncError = true; updateStatus(); });
        else {
          operationQueries.set(key, { account: meta.account, id, revision: meta.stamp, confirmedAt: meta.storageOrigins?.find(origin => origin.id === id)?.confirmedAt });
          setTimeout(drainOperationQueries, 100);
        }
      }
      if (removals.length) queueStorageRemoval(meta, removals).catch(e => { notice = e.message; syncError = true; updateStatus(); });
    }
    if (meta.method === 'POST' && ['/api/equipment/equip', '/api/equipment/takeoff'].includes(meta.path)) queueMailStorageArrivals(meta);
    if (meta.method !== 'POST' || meta.path !== '/api/equipment/storage' || !meta.equipmentId) return;
    const storageKey = meta.account + ':' + meta.equipmentId;
    if ((operationRevisions.get(storageKey) ?? -1) >= meta.stamp) return;
    rememberNativeStorage(meta.account, meta.equipmentId, true, meta.stamp);
    operationRevisions.set(storageKey, meta.stamp);
    operationQueries.delete(storageKey);
    let equipment = observedEquipment.get(meta.equipmentId)?.item || meta.snapshot || Core.findItem(state.items, meta.equipmentId)
      || { id: meta.equipmentId, name: '装备资料待补全', localSnapshotMissing: true };
    const delivered = snapshotsById.get(meta.equipmentId) || (meta.assistantSnapshot ? meta.snapshot : null);
    if (delivered) equipment = Core.fetchedEquipment(delivered, meta.stamp);
    dirty++; // A running scan must never overwrite an acknowledged local deposit.
    controller?.abort(); // Stop the now-stale scan without scheduling another one.
    return queueDeposit(meta.account, equipment, meta.stamp).then(() => {
      if (meta.account !== account || operationRevisions.get(storageKey) !== meta.stamp) return;
      if (!delivered && meta.account === account && operationRevisions.get(storageKey) === meta.stamp) {
        operationQueries.set(storageKey, { account: meta.account, id: meta.equipmentId, revision: meta.stamp });
        setTimeout(drainOperationQueries, 0);
      }
      notice = equipment.localSnapshotMissing ? '已入库；正在补查装备资料' : '已本地入库 · ' + equipment.name;
      updateStatus();
    }).catch(e => { notice = '本地入库失败：' + e.message; syncError = true; updateStatus(); });
  }
  // Reuse complete operation responses; read only affected IDs when omitted.
  function prepareFetchObservation(args) {
    const source = args[0], options = args[1] || {};
    if (options.fpoeStashSync === true) return { meta: null, bodyPromise: null };
    let meta = null, bodyPromise = null;
    try {
      const url = typeof source === 'string' || source instanceof URL ? source : source.url;
      // The helper forwards equipment responses, but not mail mutations.
      // Observe send/claim here too; retain the other gem-only exceptions.
      const mailClaim = /^\/api\/mail\/(?:send$|[^/]+\/claim$)/.test(new URL(url, location.href).pathname);
      if (options.fpoeAssistantSync === true && !mailClaim && !/^\/api\/(skillstone\/|character\/skillstones\/|shop\/buy$|market\/(sell|remove)$|equipment\/(garden\/apply|insertStone|removeStone)$)/.test(new URL(url, location.href).pathname)) return { meta: null, bodyPromise: null };
      meta = observationMeta(url, options.method || source?.method || 'GET', options.body);
      if (meta && options.fpoeAssistantSync === true && !mailClaim) meta.gemOnly = true;
      if (meta && options.body === undefined && typeof source?.clone === 'function') bodyPromise = source.clone().text().catch(() => '');
    } catch {}
    return { meta, bodyPromise };
  }
  async function observeFetchResponse({ meta, bodyPromise }, response) {
    if (meta) try {
      if (bodyPromise) meta = { ...observationMeta(meta.path, meta.method, await bodyPromise, meta.account, meta.stamp), readRevision: meta.readRevision, gemOnly: meta.gemOnly, storageRead: meta.storageRead };
      const payload = await response.clone().json();
      if (response.ok || (meta.method === 'GET' && payload?.success === false && payload.message === '装备不存在')) acceptObservation(meta, payload);
    } catch {}
  }
  const xhrMeta = new WeakMap();
  function prepareXhrObservation(xhr, args) {
    const request = xhrMeta.get(xhr), meta = request && observationMeta(request.url, request.method, args[0]);
    if (!meta) return;
    xhr.addEventListener('load', () => { try {
      const payload = xhr.responseType === 'json' ? xhr.response : JSON.parse(xhr.responseText);
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status > 0 && meta.method === 'GET' && payload?.success === false && payload.message === '装备不存在')) acceptObservation(meta, payload);
    } catch {} }, { once: true });
  }
  // Keep passive forwarding frames separate from the userscript URL. Otherwise
  // stack-based request monitors attribute EVERY caller to this userscript.
  // Own requests still retain request() and its userscript frame underneath.
  const installResponseObserver = new Function('target', 'prepare', 'observe', 'rememberXhr', 'prepareXhr', 'routeCandidates', 'routeBackpack', `
    const fetchBefore = target.fetch;
    target.fetch = function (...args) {
      const routed = routeBackpack(args, fetchBefore, this) || routeCandidates?.(args, fetchBefore, this);
      if (routed) return routed;
      let context;
      try { context = prepare(args); } catch {}
      const result = Reflect.apply(fetchBefore, this, args);
      if (context?.meta) result.then(response => observe(context, response)).catch(() => {});
      return result;
    };
    const prototype = target.XMLHttpRequest.prototype;
    const openBefore = prototype.open, sendBefore = prototype.send;
    prototype.open = function (...args) {
      const result = Reflect.apply(openBefore, this, args);
      try { rememberXhr(this, args); } catch {}
      return result;
    };
    prototype.send = function (...args) {
      try { prepareXhr(this, args); } catch {}
      return Reflect.apply(sendBefore, this, args);
    };
    //# sourceURL=fpoe-response-observer.js
  `);
  installResponseObserver(window, prepareFetchObservation, observeFetchResponse,
    (xhr, args) => xhrMeta.set(xhr, { method: args[0], url: args[1] }), prepareXhrObservation, routeStoragePickerCandidates, routeBackpackDisplayPage);
  // JSON strings also cross userscript sandbox boundaries in Firefox/Tampermonkey.
  window.addEventListener('fpoe:equipment-response:v1', e => {
    try {
      const data = JSON.parse(e.detail);
      if (!Number.isFinite(data.startedAt)) return;
      const meta = observationMeta(data.path, data.method, data.body, data.account, data.startedAt);
      if (!meta) return;
      if (meta.path === '/api/equipment/storage' && meta.method === 'POST'
        && data.snapshot?.id === meta.equipmentId && typeof data.snapshot.name === 'string'
        && data.snapshot.equipmentType != null && !data.snapshot.localSnapshotMissing) {
        meta.snapshot = data.snapshot; meta.assistantSnapshot = true;
      }
      // Only the assistant bridge carries confirmed source-location evidence.
      // Native detail/craft snapshots remain insufficient to establish location.
      meta.storageOrigins = Array.isArray(data.storageOrigins) ? data.storageOrigins.filter(origin =>
        [...meta.equipmentIds, ...meta.recombinationIds].includes(origin?.id) && Number.isFinite(origin.confirmedAt)
        && origin.confirmedAt > 0 && origin.confirmedAt <= meta.stamp) : [];
      acceptObservation(meta, data.payload);
    } catch {}
  });
  function el(tag, props = {}, ...children) {
    const e = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('on')) e.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key === 'className') e.className = value;
      else if (key === 'style') Object.assign(e.style, value);
      else if (key in e) e[key] = value;
      else e.setAttribute(key, value);
    }
    for (const child of children.flat()) if (child != null) e.append(child.nodeType ? child : document.createTextNode(String(child)));
    return e;
  }
  const safe = fn => async (...args) => { try { await fn(...args); } catch (e) { notice = e.message; updateStatus(); const error = [...document.querySelectorAll('.sm-dialog-error')].at(-1); if (error) error.textContent = e.message; if (e.code === 'PRIORITY_CONFLICT') alert(e.message); } };
  const button = (label, fn, props = {}) => el('button', { type: 'button', onclick: safe(fn), ...props }, label);
  const icon = (glyph, label, fn, props = {}) => button(glyph, fn, { title: label, 'aria-label': label, className: 'sm-icon', ...props });
  const input = (value = '', props = {}) => el('input', { value, ...props });
  function priorityInput(value, props = {}) {
    let decimals = 0;
    const updateStep = () => {
      const match = field.value.match(/^[+-]?\d*(?:\.(\d*))?(?:e([+-]?\d+))?$/i);
      decimals = Math.min(100, Math.max(0, (match?.[1]?.length || 0) - Number(match?.[2] || 0)));
      field.step = String(10 ** -decimals);
    };
    const field = input(value, { ...props, type: 'number', oninput: event => {
      // Native spinner/ArrowUp/ArrowDown input has no inputType. Keep trailing
      // zeros so crossing 111.49 -> 111.50 does not change the next step to 0.1.
      if (!event.inputType && field.value !== '' && Number.isFinite(field.valueAsNumber)) {
        field.value = field.valueAsNumber.toFixed(decimals);
      }
      updateStep(); props.oninput?.(event);
    } });
    field.addEventListener('focus', updateStep);
    field.addEventListener('pointerdown', updateStep);
    updateStep(); return field;
  }
  function select(options, value = '') {
    const e = el('select', {}, options.map(([v, name]) => el('option', { value: v }, name))); e.value = value; return e;
  }
  function plain(value) { const d = new DOMParser().parseFromString(String(value), 'text/html'); return d.body.textContent || ''; }
  function magicLine(key, values, item) {
    if (['7502', '7503'].includes(String(key))) return Core.passiveLine(values, item, key);
    try { if (typeof formatter?.[key] === 'function') return plain(formatter[key](values)); } catch {}
    return `属性 #${key}：${Array.isArray(values) ? values.join(' / ') : values}`;
  }
  let nativeEquipmentFormatter = null;
  function magicContent(key, values, item) {
    if ([6931, 6129, 6831].includes(Number(key)) && nativeEquipmentFormatter) {
      try {
        const html = nativeEquipmentFormatter(Number(key), values);
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const images = [...doc.querySelectorAll('img')];
        const content = el('span', { className: 'sm-veiled-affix' });
        for (const img of images) {
          const url = new URL(img.getAttribute('src'), location.origin);
          if (url.origin !== location.origin || !url.pathname.startsWith('/assets/')) throw Error('隐匿图案路径无效');
          content.append(el('img', { src: url.href, alt: img.alt, title: img.title, loading: 'lazy', decoding: 'async' }));
        }
        if (images.length) return content;
      } catch {}
    }
    return magicLine(key, values, item);
  }
  function affixTier(a) { return Core.affixLabel(a); }
  function lines(item) { return Core.displayAffixes(item).flatMap(a => Object.entries(a.magics || {}).map(([k, v], index) => ({ group: ['prefix', 'suffix', 'explicit'].includes(a.source) ? 'explicit' : a.source, label: index > 0 && ['prefix', 'suffix'].includes(a.source) ? '' : affixTier(a), text: magicContent(k, v, item), fractured: !!a.isLocked, crafted: !!a.isCrafted, corrupted: a.source === 'corrupted' }))); }
  function requirementText(item) {
    const requirements = item.requirements || {};
    const parts = [['level', '等级'], ['strength', '力量'], ['dexterity', '敏捷'], ['intelligence', '智慧']]
      .filter(([key]) => Number(requirements[key]) > 0)
      .map(([key, label]) => `${label} ${requirements[key]}`);
    return parts.length ? '需求 ' + parts.join(' · ') : '';
  }
  function baseLines(item) {
    const rows = [];
    const seconds = value => Number(Number(value).toFixed(2));
    const flask = item.flask;
    if (flask) {
      if (flask.chargesPerUse != null && flask.chargesMax != null) rows.push(`单次使用/充能上限 ${flask.chargesPerUse}/${flask.chargesMax}`);
      if (flask.durationSeconds != null) rows.push(`持续 ${seconds(flask.durationSeconds)} 秒`);
      if (flask.lifeRecovery) rows.push(`回复生命 ${flask.lifeRecovery}`);
      if (flask.manaRecovery) rows.push(`回复魔力 ${flask.manaRecovery}`);
    }
    if (item.tincture) {
      // Same no-periodic-mana-burn magic checked by native Equipment.
      const noManaBurn = Core.affixes(item).some(a => Object.hasOwn(a.magics || {}, '6312'));
      if (noManaBurn) rows.push('不会随时间施加魔力燃烧');
      else if (item.tincture.manaBurnIntervalSeconds != null) rows.push(`魔力燃烧间隔 ${seconds(item.tincture.manaBurnIntervalSeconds)} 秒`);
      if (item.tincture.cooldownSeconds != null) rows.push(`冷却 ${seconds(item.tincture.cooldownSeconds)} 秒`);
    }
    const ranges = Core.damageRanges(item);
    for (const [key, label] of [['physicalDamage', '物理伤害'], ['fireDamage', '火焰伤害'], ['coldDamage', '冰霜伤害'], ['lightningDamage', '闪电伤害'], ['chaosDamage', '混沌伤害']]) {
      if (ranges[key]?.min != null && ranges[key]?.max != null) rows.push(`${label} ${ranges[key].min}～${ranges[key].max}`);
    }
    for (const [key, label] of [['attackSpeed', '攻速'], ['criticalStrikeChance', '暴击率'], ['armour', '护甲'], ['evasion', '闪避'], ['energyShield', '能量护盾']]) if (item[key] != null) rows.push(label + ' ' + item[key] + (key === 'criticalStrikeChance' ? '%' : ''));
    const damage = Core.dps(item);
    if (damage) for (const [key, label] of [['physical', '物理'], ['elemental', '元素'], ['chaos', '混沌']]) {
      const value = Number(damage[key].toFixed(2));
      if (value > 0) rows.push(`${label} DPS ${value}`);
    }
    return rows;
  }
  let formatterLoadPromise = null, formatterRetryTimer = null, formatterRetryCount = 0;
  const formatterModulesLoaded = new Set();
  function isMagicFormatter(value) {
    // Magic 1 was removed from the current game catalog; do not require retired IDs.
    return value && typeof value === 'object'
      && [25, 87, 438].every(key => typeof value[key] === 'function')
      && Object.keys(value).filter(key => /^\d+$/.test(key) && typeof value[key] === 'function').length > 200;
  }
  function loadFormatters() {
    if (formatter && nativeEquipmentFormatter) return Promise.resolve();
    if (formatterLoadPromise) return formatterLoadPromise;
    formatterLoadPromise = loadFormatterModules().finally(() => {
      formatterLoadPromise = null;
      if ((!formatter || !nativeEquipmentFormatter) && !formatterRetryTimer && formatterRetryCount < 3) {
        formatterRetryTimer = setTimeout(() => {
          formatterRetryTimer = null;
          loadFormatters();
        }, [1000, 3000, 10000][formatterRetryCount++]);
      }
    });
    return formatterLoadPromise;
  }
  async function loadFormatterModules() {
    const resources = performance.getEntriesByType('resource').map(r => r.name);
    const elements = [...document.querySelectorAll('script[src], link[rel="modulepreload"][href]')].map(e => e.src || e.href);
    const urls = [...new Set([...elements, ...resources])].filter(value => {
      try { const url = new URL(value, location.href); return url.origin === location.origin && /\/(?:game-core|battle|shared)[^/]*\.js$/i.test(url.pathname); } catch { return false; }
    });
    for (const url of urls.slice(0, 64)) {
      if (formatterModulesLoaded.has(url)) continue;
      try {
        const mod = await import(url);
        const found = Object.values(mod).find(isMagicFormatter);
        if (found) formatter = found;
        if (Object.values(mod).some(v => v && typeof v === 'object' && (v.__name === 'Equipment' || v.__vccOpts?.__name === 'Equipment'))) {
          const candidate = Object.values(mod).find(v => typeof v === 'function' && /=>\w+\(\w+,\w+\)\?\?\w+\(/.test(Function.prototype.toString.call(v)));
          if (candidate && /<img\b/.test(candidate(6129, [1]))) nativeEquipmentFormatter = candidate;
        }
        formatterModulesLoaded.add(url);
        if (formatter && nativeEquipmentFormatter) break;
      } catch {}
    }
    render();
    if (jewelPickerSession) decoratePickerRows(jewelPickerSession.root, jewelPickerSession, true);
    if (recombinatorPicker && recombinatorSession) decoratePickerRows(recombinatorPicker.root, recombinatorSession, false);
  }
  function applyTheme() {
    const theme = localStorage.getItem('theme') === 'light' ? 'light' : 'dark';
    const nodes = [panel, ...document.querySelectorAll('.sm-dialog')];
    for (const node of nodes) if (node && node.dataset.smTheme !== theme) node.dataset.smTheme = theme;
    const layout = { cardWidth: 0, cardHeight: 0, ...state.layout };
    for (const node of nodes) if (node && node.style.zoom !== String((layout.scale || 100) / 100)) node.style.zoom = (layout.scale || 100) / 100;
    if (panel) {
      const values = { 'card-width': layout.cardWidth ? layout.cardWidth + 'px' : null, 'card-height': layout.cardHeight ? layout.cardHeight + 'px' : null, 'card-font': (layout.cardFont || 14) + 'px', 'tab-width': layout.tabWidth ? layout.tabWidth + 'px' : 'auto', 'tab-height': layout.tabHeight ? layout.tabHeight + 'px' : 'auto', 'tab-font': (layout.tabFont || 14) + 'px' };
      for (const [key, value] of Object.entries(values)) { const name = '--sm-' + key; if (panel.style.getPropertyValue(name) !== (value || '')) { if (value) panel.style.setProperty(name, value); else panel.style.removeProperty(name); } }
      panel.classList.add('sm-fixed-card-height');
      panel.classList.toggle('sm-auto-card-width', !layout.cardWidth);
    }
  }
  const storageRelease = {
    version: '1.15',
    features: [
      ['装备查看与原生操作', '支持完整卡片、简洁卡片和原版风格，可切回原生页面。点击名称查看详情，悬停查看原生信息，按住 Alt 比较装备；装备、镶嵌、改造、重组、腐化、上架等入口沿用原生操作。'],
      ['多级分类与自动入库', '最多五级分类，支持拖动、多选移动、名称、颜色、优先级和入库规则。自动入库整理未分类装备，重新入库重新判断所选范围；分类与拖动只改变本地归属。'],
      ['搜索与高级筛选', '支持名称、基底、稀有度、类型、物等、品质、腐化、复制、破裂、势力、孔数和连孔。词缀可按来源、名称、等阶、数量及具体数值筛选，支持排除条件与多条件组。'],
      ['批量操作', '开启多选后，可对勾选装备使用瓦尔宝珠、倒映薄雾、提升品质或丢弃；提交前确认，完成后显示成功、跳过和失败结果。此类按钮会执行真实游戏操作。'],
      ['库存同步与进度', '原生页面加载完成并空闲后启动，优先使用本地缓存，支持增量同步、当前页刷新和全量更新。加载完成或恢复焦点时只查询第一页 total，与本地数量比较，不遍历装备、不写缓存、不重绘列表；不一致才弹出更新库存提示；点击差异提示的更新库存直接全量校准；手动刷新仅在刷新缓存菜单显示状态；以已查询页数/总页数显示进度，可最小化或取消；最小化后继续更新，刷新缓存菜单可查看进度。'],
      ['按页缓存', '暗金按通用规则共享重复数据，同类不足 10 件或不适合压缩的装备保留完整记录。查看时按需展开，默认缓存当前每页数量的两倍，预加载下一页，末页预加载上一页；支持 30、60、120、240 及自定义数量。'],
      ['天赋珠宝与重组器', '珠宝选择保留原生列表和详情交互，选择储藏箱时增加分类和高级筛选；重组器保留管理卡片，关闭重开后恢复上次储藏分类路径并复用有效候选缓存；两者均可切回原生页面。保留珠宝孔兼容性、已用珠宝排除、重组候选范围等原生限制，选择动作仍走原生流程。'],
      ['技能石管理', '提供技能石分类、筛选和详情查看，支持原生操作及结果同步；装备和技能石缓存独立管理。'],
      ['外观与移动端', '支持卡片尺寸、字号、比例、显示内容和每页数量调整。手机采用单列卡片、触摸菜单和窄屏弹窗布局，保留桌面设置。'],
      ['分类备份与后台运行', '可导入、导出当前角色的分类配置。后台减少界面刷新并释放可重建缓存；切回保留页码、筛选和选择，原生操作结果及其他标签页更新继续同步。']
    ],
    history: [
      ['1.15', ['永恒珠宝可粘贴种子列表，精确匹配任一数值。']],
      ['1.14', ['装备筛选台和高级筛选支持永恒珠宝名称、统治人和种子。']],
      ['1.13', ['筛选台双选改为确认后直接随机重组并展示结果，单选仍打开原生重组器。']],
      ['1.12', ['修复筛选台双选重组时底材 B 入口尚未就绪的情况，等待原生 B 槽和候选列表，按装备 ID 填入。']],
      ['1.11', [
        '装备筛选台支持单件与批量储藏。仅储藏仍在背包中的已选装备，混选时跳过仓库装备。'
      ]],
      ['1.10', [
        '原生装备背包可切换每页显示数量。查询条件、原生卡片和每件装备的操作入口继续沿用游戏页面。'
      ]],
      ['1.9', [
        '筛选结果可逐件装备、改造和上架，支持批量腐化、丢弃，以及向原生重组器填入一至两件底材。'
      ]],
      ['1.8', [
        '新增装备筛选台：全背包和储藏缓存、IdlePOE 属性目录、词缀组、数值范围、方案保存及导入导出。'
      ]],
      ['1.7', [
        '装备背包和储藏装备共用高级筛选。背包保留原生查询、翻页和逐件操作，高级筛选按当前页显示结果，翻页后继续应用。'
      ]],
      ['1.6', [
        '高级筛选增加可搜索的库存属性、数值上下限，以及全部满足、命中数量、排除三类词缀组。旧入库规则可继续使用。'
      ]],
      ['1.5', [
        '重组器连续操作：关闭重开恢复储藏 Tab、子 Tab、高级筛选及候选数据；实际重组增量移除消耗材料，产物继续作为 A 时衔接原完整候选池，仅校验一页原生数据并更新数量、来源与新增候选，其余分页继续复用；执行后无产物时可换选已知材料继续。异常或不完整数据只补查受影响查询，重复/预览/失败及迟到响应不误改缓存。按来源与搜索条件隔离，最多16组、5万条，闲置5分钟淘汰；切换角色清空，已删除分类回退全部。',
        '原生库存同步：覆盖单件/批量存储、单件/批量丢弃、装备/卸下、发送/领取邮件、市集上架/下架；按条件批量丢弃通过全量校准清理，部分丢弃保留未删除装备，删除数为零不误删。装备替换、邮件领取和下架以实际储藏列表确认回库，邮件技能石同步刷新。',
        '批量数据同步：新增发现、单件/批量移除及缺失确认只读写相关装备块，避免退回整库解压、压缩与重写；压缩字典独立保存并按版本复用，新暗金类别增量追加共享模板且保留旧索引，缓存版本检查不建立整库索引，分类元数据每批合并一次，普通列表直接复用库存数组。按时间戳以200ms窗口合批新增、更新和移除，同一装备以最新有效响应为准；跨标签页通知同样合并，数据排队不逐件重绘。自动界面更新最多每500ms一次，仅绘制可见卡片、每帧8ms预算；手动操作即时响应并保留搜索草稿与焦点。使用浏览器帧调度，仅数据队列保留单次尾部唤醒，不做循环定时扫描。筛选结果增量维护，规则或无关分类变化时回退完整校验。'
      ]],
      ['1.4', [
        '修复双储藏材料重组结果同步：完整产物直接入库并继承储藏来源，无完整快照才补查；重复通知不重复计数，后续已消耗产物不被迟到回写恢复。',
        '词缀显示：适配游戏当前词缀字典，修复普通词缀全部显示“属性 #编号”；从资源记录与预加载标签发现格式化模块，合并并发加载，延迟或短暂失败时最多重试三次，加载成功后刷新显示。',
        '珠宝选择加载：移除等待整库候选扫描，只请求当前打开的原生页；未切换的页不查询、不预加载，最多复用最近两页已读取候选。',
        '珠宝筛选：列表保留原生样式、悬停详情与选择交互，不替换管理卡片；分类与高级筛选明确作用于当前页，保留原生查询参数、插槽兼容性与已用珠宝排除；页头显示本页数量，不将接口分页总数当作已核实的珠宝总数。',
        '加载中断：切换筛选、来源或原生页面时取消旧请求；单次加载超过 20 秒停止并提示重试，避免持续转圈。'
      ]],
      ['1.3', [
        '助手入库同步：接收成功存储时附带的完整资料；连续通知合并保存，只更新相关装备块，避免每件重写整库。保留逐件打造、存储、丢弃的操作顺序，较早的入库通知不会复活已丢弃装备；旧资料待补全记录在重新加载时定向补查。',
        '库存检查与全量更新：启动和恢复焦点只请求一次第一页比较 total，不遍历或解压库存、不写库、不重绘。仅数量不一致时弹出提示，数量保持本次检查快照；点击更新库存直接全量校准。完成结果不阻止再次检查，繁忙时结束后补查。显示已查询页数/总页数，最小化后继续后台更新，刷新缓存菜单保留进度、取消和结果；手动刷新不弹浮窗，无新增时跳过保存和重绘。进度更新保留按钮节点和固定面板宽度，避免点击丢失。',
        '暗金缓存：通用差异压缩，无全量暗金目录；同类不足 10 件或异常装备回退完整保存。完整对象按页展开，按每页数量缓存两页，预加载相邻页，缩小时释放多余缓存。',
        '装备选择：修复生产版原生 Alt 对比和天赋珠宝储藏分类、高级筛选，保留原生候选限制及珠宝响应字段；珠宝与重组器操作按钮同一行显示。',
        '后台与重组器：等待原生页面加载、首屏渲染和浏览器空闲后才安装监听、加载缓存和启动查询，后台标签等可见后初始化。后台释放可重建缓存，进行中的库存更新继续完成；重组器内部切换复用候选缓存，装备变化时失效。',
        '设置：新增插件名称与版本号两个入口，分别查看功能说明和更新日志。'
      ]],
      ['1.2', [
        '选择页面：天赋珠宝和重组器储藏候选接入管理卡片、分类、高级筛选及原生视图切换，保留原生默认限制。',
        '分类管理：完善组内入库、父子规则和库存来源校验；分类保存只更新相关元数据，显示保存进度和错误；优先级按末位精度步进，导航按优先级排列，空的其他/未分类页自动隐藏。',
        '移动端与展示：窄屏卡片、触摸菜单、筛选弹窗和技能石详情适配；词缀分组增加细分割线。'
      ]],
      ['1.1', [
        '优化首次加载、分块保存、局部更新、跨标签页同步与组件缓存。',
        '新增多选瓦尔、倒映薄雾、提升品质及丢弃，显示原生批量结果。',
        '修复元素伤害与 DPS 展示，统一腐化、镜像、发辫状态的显示开关。'
      ]]
    ]
  };
  function showStorageRelease(kind) {
    const { body } = dialog(kind === 'features' ? '储藏装备管理 · 功能说明' : '储藏装备管理 · 更新日志');
    if (kind === 'features') {
      for (const [title, text] of storageRelease.features) body.append(el('section', {}, el('h3', {}, title), el('p', {}, text)));
    } else {
      for (const [version, changes] of storageRelease.history) body.append(el('details', { open: version === storageRelease.version },
        el('summary', {}, 'v' + version + (version === storageRelease.version ? ' · 当前版本' : '')),
        el('ul', {}, changes.map(text => el('li', { style: { marginBottom: '8px' } }, text)))));
    }
  }
  function editLayout() {
    const { d, body } = dialog('设置'), fields = {}, saved = state.layout || {};
    const specs = [['scale', '整体比例 %', 50, 150, 100], ['cardWidth', '卡片宽度 px', 0, 1000, 0], ['cardHeight', '卡片最大高度 px', 0, 1200, 0], ['cardFont', '卡片字号 px', 10, 28, 14], ['tabWidth', 'Tab 宽度 px', 0, 600, 0], ['tabHeight', 'Tab 高度 px', 0, 160, 0], ['tabFont', 'Tab 字号 px', 10, 28, 14]];
    const grid = el('div', { className: 'sm-fields' });
    for (const [key, label, min, max, fallback] of specs) {
      const field = input(saved[key] ?? fallback, { type: 'number', min, max, step: 1, 'aria-label': label }); fields[key] = field;
      grid.append(el('label', {}, label, field));
    }
    const slider = input(saved.scale || 100, { type: 'range', min: 50, max: 150, step: 1, 'aria-label': '整体比例滑块', oninput: e => fields.scale.value = e.target.value });
    fields.scale.oninput = () => slider.value = fields.scale.value;
    body.append(slider, grid, el('small', { className: 'sm-meta' }, '宽度 0：桌面一行五张，窄屏自动减少列数，手机一行一张。最大高度 0：桌面为卡片宽度的 1.2 倍，手机至少 360px；同排按内容等高，达到上限才滚动词缀。手机使用适合触摸的尺寸，不修改已保存的桌面设置。'), el('div', { className: 'sm-tools' },
      button('恢复默认', async () => { await change(next => { delete next.layout; }); applyTheme(); d.close(); }),
      button('保存', async () => {
        const layout = {};
        for (const [key, label, min, max] of specs) { const n = Number(fields[key].value); if (!Number.isInteger(n) || n < min || n > max) throw Error(label + '需为 ' + min + '～' + max + ' 的整数'); layout[key] = n; }
        if (layout.cardWidth && layout.cardWidth < 120) throw Error('卡片宽度至少 120 px，或填 0 自动');
        if (layout.cardHeight && layout.cardHeight < 60) throw Error('卡片高度至少 60 px，或填 0 自动');
        if (layout.tabWidth && layout.tabWidth < 50) throw Error('Tab 宽度至少 50 px，或填 0 自动');
        if (layout.tabHeight && layout.tabHeight < 24) throw Error('Tab 高度至少 24 px，或填 0 自动');
        await change(next => { next.layout = layout; }); d.close();
      }),
      el('span', { style: { marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center' } },
      button('储藏装备管理', () => showStorageRelease('features'), { title: '查看功能说明' }),
      button('v' + storageRelease.version, () => showStorageRelease('history'), { title: '查看更新日志', 'aria-label': '版本 v' + storageRelease.version + '：更新日志' }))));
  }
  function updateStatus(immediate = false) {
    if (!immediate) { scheduleStorageView(false, true); return; }
    updateSyncWidget();
    for (const b of panel?.querySelectorAll('[data-sync-kind]') || []) b.disabled = syncing;
    const cancel = panel?.querySelector('[data-sync-cancel]'); if (cancel) cancel.hidden = !syncing;
    const clear = panel?.querySelector('[data-sync-clear]'); if (clear) clear.hidden = syncing || !syncMeter;
    const e = panel?.querySelector('.sm-status'); if (e) { e.textContent = notice; e.hidden = !notice; }
    const empty = panel?.querySelector('.sm-empty');
    if (empty && !state.syncedAt) empty.textContent = syncing ? syncProgress : notice;
    const refresh = panel?.querySelector('.sm-refresh');
    if (refresh) { refresh.title = syncing || syncError ? notice : '刷新缓存'; refresh.dataset.state = syncError ? 'error' : syncing ? 'busy' : 'idle'; }
  }
  function closeTouchMenus(except = null) {
    for (const wrapper of panel?.querySelectorAll('.sm-menu-open') || []) {
      if (wrapper === except) continue;
      wrapper.classList.remove('sm-menu-open');
      wrapper.firstElementChild?.setAttribute('aria-expanded', 'false');
    }
  }
  function hoverControl(trigger, menu) {
    const wrapper = el('div', { className: 'sm-hover' }, trigger, menu);
    if (matchMedia('(hover: none)').matches) trigger.setAttribute('aria-expanded', 'false');
    trigger.addEventListener('click', e => {
      if (e.pointerType !== 'touch' && !matchMedia('(hover: none)').matches) return;
      // On touch, the trigger only opens the menu: it must not also refresh
      // inventory or cycle the display style before the user chooses an item.
      e.preventDefault(); e.stopImmediatePropagation();
      const open = !wrapper.classList.contains('sm-menu-open');
      closeTouchMenus();
      wrapper.classList.toggle('sm-menu-open', open);
      trigger.setAttribute('aria-expanded', String(open));
    }, true);
    return wrapper;
  }
  function refreshControl() {
    const menu = el('div', { className: 'sm-popover', role: 'group', 'aria-label': '同步操作' },
      button('增量查询', () => requestSync('incremental'), { 'data-sync-kind': 'incremental', title: '从第一页开始，遇到已缓存装备即停止；只补充新装备', disabled: syncing }),
      button('全量刷新', () => requestSync('full'), { 'data-sync-kind': 'full', title: '重新读取全部库存，校准多端变动与已离库装备', disabled: syncing }),
      el('span', { className: 'sm-status', role: 'status', hidden: !notice }, notice));
    menu.append(button('取消同步', () => { pendingSync = null; controller?.abort(); }, { 'data-sync-cancel': '', hidden: !syncing, title: '停止当前查询，保留缓存' }));
    menu.append(button('关闭更新提示', () => { inventoryMismatch = null; syncMeter = null; syncPopup = false; syncMinimized = false; updateStatus(); }, { 'data-sync-clear': '', hidden: syncing || !syncMeter }));
    return hoverControl(icon('↻', '刷新缓存', refreshClick, { className: 'sm-icon sm-refresh', disabled: !initialized, 'data-state': syncError ? 'error' : syncing ? 'busy' : 'idle' }), menu);
  }
  function viewStyle() { return ['list', 'compact', 'cards'].includes(state.viewStyle) ? state.viewStyle : 'cards'; }
  function rowVisible(key) {
    const hidden = state.hiddenRows || {};
    if (key === 'statuses') {
      // Keep the group visible if any of the three legacy switches was visible.
      const legacyHidden = [hidden.corrupted ?? hidden.tags, hidden.copied, hidden.hinekora].every(value => value === true);
      return (hidden.statuses ?? legacyHidden) !== true;
    }
    return (hidden[key] ?? (['influence', 'sockets'].includes(key) ? hidden.tags : false)) !== true;
  }
  function rowControl() {
    return hoverControl(icon('☰', '显示内容', () => {}),
      el('div', { className: 'sm-popover', role: 'group', 'aria-label': '显示内容' },
        [['identity', '基底 / 物等 / 品质'], ['influence', '势力'], ['sockets', '孔位 / 连接'], ['statuses', '腐化 / 镜像 / 发辫状态'], ['base', '基础属性 / DPS'], ['requirements', '需求'], ['affixes', '词缀']].map(([key, label]) =>
          el('label', { style: { display: 'flex', gap: '6px', padding: '5px', whiteSpace: 'nowrap' } }, input('', { type: 'checkbox', checked: rowVisible(key), 'aria-label': label, onchange: safe(e => { const hidden = !e.target.checked; return change(next => { next.hiddenRows = { ...next.hiddenRows, [key]: hidden }; }); }) }), label))));
  }
  function styleControl() {
    const styles = [['list', '☷', '原版风格'], ['cards', '▦', '完整卡片'], ['compact', '▤', '简洁卡片']];
    const currentStyle = styles.find(([id]) => id === viewStyle());
    const choose = id => { nativeView = false; return change(next => { next.viewStyle = id; }); };
    return hoverControl(icon(currentStyle[1], '显示风格', () => choose(styles[(styles.indexOf(currentStyle) + 1) % styles.length][0])),
      el('div', { className: 'sm-popover', role: 'group', 'aria-label': '显示风格' }, styles.map(([id, symbol, label]) => button(symbol + ' ' + label, () => choose(id), { 'aria-pressed': !nativeView && viewStyle() === id, 'data-style': id })), button('原生页面', () => { nativeView = true; render(); }, { title: '临时返回游戏页面，使用装备、丢弃等原生操作' })));
  }
  function sizeControl() {
    const value = Core.pageSize(state.pageSize), custom = input(value, { type: 'number', min: 1, max: 1000, step: 1, 'aria-label': '自定义每页数量' });
    const save = async n => {
      if (!Number.isInteger(Number(n)) || Number(n) < 1 || Number(n) > 1000) throw Error('每页数量需为 1～1000 的整数');
      page = 1; selected.clear(); await change(next => { next.pageSize = Number(n); });
    };
    custom.addEventListener('keydown', safe(async e => { if (e.key === 'Enter') await save(custom.value); }));
    return hoverControl(icon(value + ' ▾', '每页数量', () => {}),
      el('div', { className: 'sm-popover sm-size-menu', role: 'group', 'aria-label': '分页设置' },
        el('div', { className: 'sm-tools' }, [30, 60, 120, 240].map(n => button(String(n), () => save(n)))),
        el('div', { className: 'sm-tools' }, custom, icon('✓', '保存每页数量', () => save(custom.value)))));
  }
  let tabTreeCache;
  function tabTree() { if (tabTreeCache?.tabs !== state.tabs) tabTreeCache = { tabs: state.tabs, ...Core.tabIndex(state.tabs) }; return tabTreeCache; }
  function tabName(id) { return tabTree().byId.has(id) ? tabTree().path(id).map(t => t.name).join(' / ') : '未分类'; }
  const pendingMoves = new Map();
  async function move(ids, target, routeChildren = false, immediate = false) {
    if (target === 'all') return;
    if (target.startsWith('other:')) { target = target.slice(6); routeChildren = false; }
    const key = account, operation = {}, moving = new Set(ids.map(String));
    if (!key || key !== identity()) throw Error('角色已变化，请等待重新加载');
    if (target !== 'other' && !state.tabs.some(t => t.id === target)) throw Error('目标分页已删除');
    if (immediate) {
      for (const id of moving) pendingMoves.set(key + ':' + id, operation);
      for (const card of panel.querySelectorAll('.sm-card[data-item]')) if (moving.has(card.dataset.item)) card.remove();
    }
    try {
      // Give the browser a paint before cloning/routing the inventory or waiting
      // for another tab's database lock. The persisted state remains authoritative.
      if (immediate) await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      if (key !== account || key !== identity()) throw Error('角色已变化');
      await change(next => {
        if (target !== 'other' && !next.tabs.some(t => t.id === target)) throw Error('目标分页已删除');
        const live = new Map(next.items.map(item => [Core.id(item), item]));
        for (const id of moving) if (live.has(id)) next.assignments[id] = routeChildren && target !== 'other' ? Core.destination(live.get(id), next.tabs, target) || target : target;
      });
      if (key === account) for (const id of moving) selected.delete(id);
    } finally {
      for (const id of moving) if (pendingMoves.get(key + ':' + id) === operation) pendingMoves.delete(key + ':' + id);
      if (key === account) render();
    }
  }
  const tabDragType = 'application/x-fpoe-stash-tab';
  const isTabDrag = e => [...(e.dataTransfer?.types || [])].includes(tabDragType);
  async function dropTab(e, parent, anchor = null, after = false) {
    const data = JSON.parse(e.dataTransfer.getData(tabDragType));
    if (data.account !== account) return;
    await change(next => Core.moveTab(next, data.id, parent, anchor, after));
  }
  function tabDropRow(row, parent) {
    row.addEventListener('dragover', e => { if (isTabDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } });
    row.addEventListener('drop', safe(async e => { if (isTabDrag(e)) { e.preventDefault(); e.stopPropagation(); await dropTab(e, parent); } }));
    return row;
  }
  let lastTabClick = { id: '', at: 0 };
  function tabButton(id, name, color, count, parentHighlight = false, summary = false) {
    let hoverTimer;
    const b = button(name + ' · ' + count, e => {
      const now = Date.now(), doubleClick = e.detail > 0 && lastTabClick.id === id && now - lastTabClick.at < 450;
      lastTabClick = e.detail > 0 ? { id, at: now } : { id: '', at: 0 };
      current = id; page = 1; selected.clear(); render();
      if (doubleClick && !['all', 'other'].includes(id) && !id.startsWith('other:')) { lastTabClick = { id: '', at: 0 }; manage(id); }
    }, { className: 'sm-tab' + (current === id || parentHighlight ? ' active' : ''), style: { borderTopColor: color }, 'data-tab': id });
    const custom = !['all', 'other'].includes(id) && !id.startsWith('other:');
    b.draggable = custom && !summary;
    if (b.draggable) b.title = '双击管理此 Tab；显示顺序按优先级排列；拖动可调整所属分组';
    b.addEventListener('dragstart', () => { lastTabClick = { id: '', at: 0 }; });
    b.addEventListener('dragstart', e => { if (!b.draggable) return; e.stopPropagation(); e.dataTransfer.setData(tabDragType, JSON.stringify({ account, id })); e.dataTransfer.effectAllowed = 'move'; });
    const target = e => {
      const tab = state.tabs.find(t => t.id === id), rect = b.getBoundingClientRect(), fraction = (e.clientX - rect.left) / rect.width;
      if (summary || (tabTree().path(id).length < 5 && fraction > .25 && fraction < .75)) return { parent: id, anchor: null, after: false, hint: 'inside' };
      return { parent: tab?.parent || null, anchor: id, after: fraction >= .5, hint: fraction >= .5 ? 'after' : 'before' };
    };
    b.addEventListener('dragover', e => { if (!isTabDrag(e)) return; e.stopImmediatePropagation(); if (custom) { e.preventDefault(); b.dataset.drop = target(e).hint; } });
    b.addEventListener('dragend', () => { panel.querySelectorAll('[data-drop]').forEach(n => delete n.dataset.drop); });
    b.addEventListener('dragover', e => { if (id !== 'all') { e.preventDefault(); b.classList.add('over'); } });
    b.addEventListener('dragenter', e => { if (isTabDrag(e)) return; if (custom && !summary && tabTree().path(id).length < 5 && state.tabs.some(t => t.parent === id)) hoverTimer = setTimeout(() => {
      // Do not replace the dragged card: removing the source node cancels native HTML drag.
      const depth = tabTree().path(id).length;
      panel.querySelectorAll('.sm-subtabs').forEach(row => { if (Number(row.dataset.depth || 2) > depth) row.remove(); });
      const row = el('nav', { className: 'sm-tabs sm-subtabs', 'data-depth': depth + 1, 'aria-label': ['一', '二', '三', '四', '五'][depth] + '级仓库页' });
      if (state.tabs.some(t => t.parent === id)) {
        row.append(tabButton(id, '全部', color, inventoryView().totals.get(id) || 0, false, true));
      }
      for (const t of Core.sortTabs(state.tabs.filter(t => t.parent === id), 'priority')) row.append(tabButton(t.id, t.name, t.color, inventoryView().counts.get(t.id) || 0));
      if ((inventoryView().counts.get(id) || 0) > 0) row.append(tabButton('other:' + id, '其他', color, inventoryView().counts.get(id)));
      (depth === 1 ? panel.querySelector('.sm-head') : panel.querySelector('.sm-subtabs[data-depth="' + depth + '"]'))?.after(row);
    }, 550); });
    b.addEventListener('dragleave', () => { clearTimeout(hoverTimer); b.classList.remove('over'); delete b.dataset.drop; });
    b.addEventListener('drop', safe(async e => { e.preventDefault(); e.stopPropagation(); clearTimeout(hoverTimer); delete b.dataset.drop; if (isTabDrag(e)) { if (custom) { const t = target(e); await dropTab(e, t.parent, t.anchor, t.after); } return; } const raw = e.dataTransfer.getData('application/x-fpoe-stash'); if (!raw) return; const data = JSON.parse(raw); if (data.account !== account || !Array.isArray(data.ids)) return; await move(data.ids, id, true, true); }));
    return b;
  }
  let nativeBridgePromise = null;
  let nativeNamePromise = null;
  async function nativeNameComponent() {
    if (nativeNamePromise) return nativeNamePromise;
    nativeNamePromise = (async () => {
      const urls = [...new Set([...performance.getEntriesByType('resource').map(r => r.name), ...[...document.querySelectorAll('link[rel=modulepreload]')].map(n => n.href)])];
      for (const url of urls.filter(u => new URL(u).origin === location.origin && /\/game-core[^/]*\.js(?:\?|$)/.test(u))) {
        const mod = await import(url);
        const component = Object.values(mod).find(v => v && typeof v === 'object' && (v.__name === 'EquipmentName' || v.__vccOpts?.__name === 'EquipmentName'));
        if (component) return component;
      }
      throw Error('原生比较组件尚未加载');
    })().catch(e => { nativeNamePromise = null; throw e; });
    return nativeNamePromise;
  }
  function equipmentTitle(item) {
    const title = el('span', { className: 'sm-item-name sm-native-name' }, button(item.name || item.baseName || item.id, () => detail(item), { className: 'sm-item-name' }));
    title.addEventListener('pointerdown', e => {
      if (!e.target.closest('.popover-content')) return;
      const card = title.closest('.sm-card'); if (!card) return;
      nativePointerCleanups.get(title)?.();
      card.draggable = false;
      const restore = () => { card.draggable = true; document.removeEventListener('pointerup', restore, true); document.removeEventListener('pointercancel', restore, true); window.removeEventListener('blur', restore); nativePointerCleanups.delete(title); };
      nativePointerCleanups.set(title, restore);
      document.addEventListener('pointerup', restore, true); document.addEventListener('pointercancel', restore, true);
      window.addEventListener('blur', restore);
    }, true);
    title.addEventListener('dragstart', e => { if (e.target.closest('.popover-content')) { e.preventDefault(); e.stopPropagation(); } }, true);
    title.addEventListener('click', e => { if (e.target.closest('.popover-content') && !e.target.closest('button,a,input,select,textarea')) e.stopPropagation(); }, true);
    title.addEventListener('click', e => { if (e.target.closest('.popover-content,.equipment-passive-bindings')) return; e.preventDefault(); e.stopPropagation(); detail(item); }, true);
    title.addEventListener('keydown', e => { if (e.target.closest('.popover-content')) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detail(item); } });
    title.tabIndex = 0; title.setAttribute('role', 'button');
    const key = account;
    queueMicrotask(async () => {
      try {
        const context = nativeContext();
        if (!context) return;
        const [{ createApp }, EquipmentName] = await Promise.all([nativeBridge(), nativeNameComponent()]);
        if (!title.isConnected || key !== account || key !== identity()) return;
        const app = createApp(EquipmentName, { equipment: clone(item), characterId: context.props.characterId, readonly: true });
        Object.assign(app._context.components, context.appContext.components);
        Object.assign(app._context.directives, context.appContext.directives);
        Object.assign(app.config.globalProperties, context.appContext.config.globalProperties);
        app._context.provides = Object.create(context.provides || context.appContext.provides);
        app.provide('character', { __v_isRef: true, get value() { return nativeCharacterRef()?.value; } });
        title.replaceChildren(); nativeApps.set(app, title);
        try { app.mount(title); } catch (e) { nativeApps.delete(app); app.unmount(); throw e; }
        const observer = new MutationObserver(() => {
          if (!title._smPopover?.isConnected) title._smPopover = null;
          if (!title.matches(':hover')) return;
          const popover = title.querySelector(':scope > .popover-container');
          if (popover && popover !== title._smPopover) {
            title._smPopover = popover;
            popover.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
          }
        });
        observer.observe(title, { childList: true }); nativeObservers.set(observer, title);
      } catch { title.replaceChildren(button(item.name || item.id, () => detail(item), { className: 'sm-item-name' })); }
    });
    return title;
  }
  const nativeApps = new Map();
  const nativeObservers = new Map();
  const nativePointerCleanups = new Map();
  function disposeDetachedNative() {
    for (const [root, cleanup] of nativePointerCleanups) if (!root.isConnected) cleanup();
    for (const [observer, root] of nativeObservers) if (!root.isConnected) { observer.disconnect(); nativeObservers.delete(observer); }
    for (const [app, root] of nativeApps) if (!root.isConnected) { nativeApps.delete(app); app.unmount(); }
  }
  // Production Vue omits __vueParentComponent and app._instance. The mounted
  // container's _vnode is retained by its renderer, including Teleport subtrees.
  function walkNativeTree(visit) {
    const seen = new Set();
    const walk = (vnode, owner) => {
      if (!vnode || typeof vnode !== 'object' || seen.has(vnode)) return;
      seen.add(vnode);
      if (Array.isArray(vnode)) { for (const child of vnode) { const found = walk(child, owner); if (found) return found; } return; }
      const instance = vnode.component || owner;
      const found = visit(vnode, instance); if (found) return found;
      return walk(vnode.component?.subTree, instance) || walk(vnode.suspense?.activeBranch, instance) || walk(vnode.children, instance);
    };
    const root = document.querySelector('#app');
    return walk(root?._vnode || root?.__vue_app__?._instance?.vnode, null);
  }
  const nativeOwners = new WeakMap();
  function nativeOwner(node) {
    if (!node) return null;
    const cached = nativeOwners.get(node);
    if (cached && !cached.isUnmounted) return cached;
    const owner = node.__vueParentComponent || walkNativeTree((vnode, instance) => vnode.el === node && instance);
    if (owner) nativeOwners.set(node, owner);
    return owner;
  }
  let characterProvider = null, characterProviderAccount = '';
  function nativeCharacterRef() {
    if (characterProviderAccount === account && characterProvider && !characterProvider.isUnmounted && characterProvider.provides?.character?.value) return characterProvider.provides.character;
    characterProvider = walkNativeTree((vnode, instance) => instance?.provides?.character?.__v_isRef && instance.provides.character.value && instance);
    characterProviderAccount = account;
    if (characterProvider) return characterProvider.provides.character;
    const nodes = [host, ...document.querySelectorAll('.main,.character,.equipment-container')];
    for (const node of nodes) {
      if (!node || node.closest?.('#fpoe-stash-manager')) continue;
      for (let instance = nativeOwner(node); instance; instance = instance.parent) {
        const ref = instance.provides?.character;
        if (ref?.__v_isRef && ref.value) return ref;
      }
    }
    return document.querySelector('#app')?.__vue_app__?._context?.provides?.character;
  }
  function nativeContext() {
    let characterId;
    try { characterId = JSON.parse(atob(token().split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).characterId; } catch { return null; }
    if (!characterId) return null;
    const normalize = instance => ({ appContext: instance.appContext, provides: instance.provides,
      props: { ...instance.props, characterId, showEquip: instance.props?.showEquip ?? true } });
    // EquipmentNameLazy has equipmentId, not equipment; use the storage pane only.
    for (const node of (host || document).querySelectorAll('.equipment-container')) {
      if (node.closest('#fpoe-stash-manager')) continue;
      for (let instance = nativeOwner(node), depth = 0; instance && depth < 10; instance = instance.parent, depth++) {
        if ((instance.props?.equipment || instance.props?.equipmentId) && instance.appContext && (!instance.props.characterId || instance.props.characterId === characterId)) return normalize(instance);
      }
    }
    // The game may not render inventory rows until its own query finishes.
    // Its Vue application context already contains the registered controls/providers.
    for (let node = host; node; node = node.parentElement) {
      const instance = nativeOwner(node);
      if (instance?.appContext) return { appContext: instance.appContext, provides: instance.provides, props: { characterId, showEquip: true, readonly: false } };
    }
    const app = document.querySelector('#app')?.__vue_app__;
    if (app?._context) return { appContext: app._context, provides: app._instance?.provides || app._context.provides, props: { characterId, showEquip: true, readonly: false } };
    return null;
  }
  async function nativeBridge() {
    if (nativeBridgePromise) return nativeBridgePromise;
    nativeBridgePromise = (async () => {
      const urls = [...new Set([...performance.getEntriesByType('resource').map(r => r.name), ...document.querySelectorAll('link[rel=modulepreload]')].map(v => typeof v === 'string' ? v : v.href))].filter(url => { try { return new URL(url).origin === location.origin; } catch { return false; } });
      let createApp, Equipment;
      for (const url of urls.filter(u => /\/vue-core[^/]*\.js(?:\?|$)/.test(u))) {
        const mod = await import(url);
        createApp = Object.values(mod).find(v => typeof v === 'function' && /\.createApp\(/.test(Function.prototype.toString.call(v)));
        if (createApp) break;
      }
      for (const url of urls.filter(u => /\/game-core[^/]*\.js(?:\?|$)/.test(u))) {
        const mod = await import(url);
        Equipment = Object.values(mod).find(v => v && typeof v === 'object' && (v.__name === 'Equipment' || v.__vccOpts?.__name === 'Equipment'));
        if (Equipment) break;
      }
      if (!createApp || !Equipment) throw Error('原生操作组件未加载，请刷新游戏页面');
      const original = Equipment.__vccOpts || Equipment;
      const actionTree = vnode => {
        if (!vnode || typeof vnode !== 'object') return null;
        if (Array.isArray(vnode)) { for (const child of vnode) { const found = actionTree(child); if (found) return found; } return null; }
        if (typeof vnode.props?.class === 'string' && vnode.props.class.split(/\s+/).includes('action-bar')) return vnode;
        return Array.isArray(vnode.children) ? actionTree(vnode.children) : null;
      };
      // Equipment's mounted hook loads skill-name mappings for its detail text.
      // This adapter renders only its action VNodes, so detail-only mounted hooks
      // must not run. Native action child components retain their own lifecycle.
      const ActionsOnly = { ...original, __name: 'StashNativeActionsOnly',
        beforeMount() { if (Array.isArray(this.$.m)) this.$.m.length = 0; },
        setup(props, context) {
          const renderNative = original.setup(props, context);
          if (typeof renderNative !== 'function') throw Error('原生操作组件结构已变化');
          return (...args) => actionTree(renderNative(...args));
        }
      };
      return { createApp, Equipment: ActionsOnly };
    })().catch(error => { nativeBridgePromise = null; throw error; });
    return nativeBridgePromise;
  }
  let sellButtonPromise;
  function nativeSellButton() {
    if (sellButtonPromise) return sellButtonPromise;
    sellButtonPromise = (async () => {
      const urls = [...new Set([...performance.getEntriesByType('resource').map(r => r.name), ...[...document.querySelectorAll('link[rel=modulepreload]')].map(n => n.href)])];
      for (const url of urls.filter(u => new URL(u).origin === location.origin && /\/game-core[^/]*\.js(?:\?|$)/.test(u))) {
        const mod = await import(url);
        const component = Object.values(mod).find(v => v && typeof v === 'object' && (v.__name === 'SellButton' || v.__vccOpts?.__name === 'SellButton'));
        if (component) return component;
      }
      throw Error('原生上架组件尚未加载，请打开一次原生集市后重试');
    })().catch(e => { sellButtonPromise = null; throw e; });
    return sellButtonPromise;
  }
  function nativeMenuAction(item, kind) {
    const container = el('div', { className: 'sm-native-menu-action' }), bridge = el('div', { className: 'sm-native-bridge', 'aria-hidden': 'true' }), visible = el('div', { className: 'sm-item-actions' });
    container.append(bridge, visible);
    const key = account;
    queueMicrotask(async () => {
      try {
        const context = nativeContext();
        if (!context || item.localSnapshotMissing) throw Error('装备或原生页面资料尚未就绪');
        const { createApp } = await nativeBridge();
        let component, props;
        if (kind === 'sell') { component = await nativeSellButton(); props = { itemId: item.id, itemType: 2 }; }
        else {
          const Name = await nativeNameComponent(), original = Name.__vccOpts || Name;
          const findActions = vnode => {
            if (!vnode || typeof vnode !== 'object') return null;
            if (Array.isArray(vnode)) { for (const child of vnode) { const found = findActions(child); if (found) return found; } return null; }
            if (vnode.props?.class === 'action-bar') return vnode;
            if (typeof vnode.children?.reference === 'function') return findActions(vnode.children.reference());
            return Array.isArray(vnode.children) ? findActions(vnode.children) : null;
          };
          component = { ...original, setup(props, ctx) { const render = original.setup(props, ctx); return (...args) => findActions(render(...args)); } };
          props = { equipment: clone(item), characterId: context.props.characterId, showDestroy: true, readonly: !!context.props.readonly };
        }
        if (!container.isConnected || key !== account || key !== identity()) return;
        const app = createApp(component, props);
        Object.assign(app._context.components, context.appContext.components);
        Object.assign(app._context.directives, context.appContext.directives);
        Object.assign(app.config.globalProperties, context.appContext.config.globalProperties);
        app._context.provides = Object.create(context.provides || context.appContext.provides);
        nativeApps.set(app, bridge);
        try { app.mount(bridge); } catch (e) { app.unmount(); nativeApps.delete(app); throw e; }
        const refresh = () => {
          visible.replaceChildren();
          for (const target of bridge.querySelectorAll('button,a-button')) {
            const label = target.textContent.trim(); if (!label) continue;
            visible.append(button(label, () => {
              if (key === account && key === identity() && target.isConnected && !target.disabled && !target.classList.contains('ant-btn-loading')) target.click();
            }, { className: 'sm-item-action', disabled: target.disabled || target.hasAttribute('disabled') || target.classList.contains('ant-btn-loading'), title: label }));
          }
        };
        const observer = new MutationObserver(refresh); observer.observe(bridge, { childList: true, subtree: true, attributes: true, characterData: true }); nativeObservers.set(observer, bridge); refresh();
      } catch (e) { if (container.isConnected) visible.replaceChildren(button('重试' + (kind === 'sell' ? '上架' : '丢弃'), () => container.replaceWith(nativeMenuAction(item, kind)), { title: e.message })); }
    });
    return container;
  }
  function equipmentActionMenu(item, includeMain = false) {
    const menu = el('details', { className: 'sm-equipment-menu' },
      el('summary', { className: 'sm-icon', title: '装备操作', 'aria-label': '装备操作' }, '⋯'),
      el('div', { className: 'sm-equipment-menu-body' }, includeMain ? nativeActions(item) : null));
    let loaded = false;
    menu.addEventListener('toggle', () => { if (menu.open && !loaded) { loaded = true; menu.lastElementChild.append(nativeMenuAction(item, 'destroy'), nativeMenuAction(item, 'sell')); } });
    menu.addEventListener('toggle', () => { if (menu.open) panel.querySelectorAll('.sm-equipment-menu[open]').forEach(other => { if (other !== menu) other.open = false; }); });
    menu.addEventListener('click', e => { if (e.target.closest('button')) menu.open = false; });
    return menu;
  }
  function nativeActions(item) {
    const container = el('div', { className: 'sm-native-actions', 'data-native-item': item.id });
    const bridge = el('div', { className: 'sm-native-bridge', 'aria-hidden': 'true' });
    const actions = el('div', { className: 'sm-item-actions' });
    container.append(bridge, actions);
    if (item.localSnapshotMissing) { container.append(el('small', { title: '装备资料补全后显示原生操作' }, '资料待补全')); return container; }
    const key = account;
    container.addEventListener('click', e => { if (key !== account || key !== identity()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    container.addEventListener('dragstart', e => { e.preventDefault(); e.stopPropagation(); });
    queueMicrotask(async () => {
      try {
        const context = nativeContext();
        if (!context) throw Error('原生装备列表未就绪');
        const { createApp, Equipment } = await nativeBridge();
        if (!container.isConnected || key !== account || key !== identity()) return;
        const props = { equipment: clone(item), characterId: context.props.characterId, showEquip: !!context.props.showEquip, readonly: !!context.props.readonly, onRequestClose: () => {} };
        for (const name of ['manageBindings', 'showBindEquipment', 'showSellGilded']) if (name in context.props) props[name] = context.props[name];
        const app = createApp(Equipment, props);
        Object.assign(app._context.components, context.appContext.components);
        Object.assign(app._context.directives, context.appContext.directives);
        Object.assign(app.config.globalProperties, context.appContext.config.globalProperties);
        app._context.provides = Object.create(context.provides || context.appContext.provides);
        nativeApps.set(app, bridge);
        try {
          app.mount(bridge);
          const refreshActions = () => {
            actions.replaceChildren();
            for (const target of bridge.querySelectorAll('.action-bar button, .action-bar a-button')) {
              // The native component owns eligibility, busy state, confirmations and routing.
              if (target.hidden || target.closest('[hidden]') || target.style.display === 'none') continue;
              const text = target.textContent.trim().replace(/\s+/g, ' ');
              if (!text) continue;
              const label = ({ '使用瓦尔宝珠': '腐化', '通货改造': '改造' })[text] || text;
              const disabled = target.disabled === true || target.getAttribute('disabled') === '' || target.getAttribute('disabled') === 'true' || target.getAttribute('aria-disabled') === 'true' || target.classList.contains('ant-btn-loading');
              actions.append(button(label, () => {
                if (!target.isConnected || key !== account || key !== identity()) return;
                if (target.disabled || target.getAttribute('aria-disabled') === 'true' || target.classList.contains('ant-btn-loading')) return;
                target.click();
              }, { className: 'sm-item-action', title: text, disabled }));
            }
          };
          const observer = new MutationObserver(refreshActions);
          observer.observe(bridge, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'class', 'style', 'hidden'] });
          nativeObservers.set(observer, bridge); refreshActions();
        } catch (error) { app.unmount(); nativeApps.delete(app); throw error; }
      } catch (error) {
        if (container.isConnected) container.replaceChildren(icon('↻', error.message + '，点击重试', () => render()));
      }
    });
    return container;
  }
  function equipmentCard(item) {
      item = Core.materializeItem(item);
      const check = input('', { type: 'checkbox', hidden: multiSelectTab !== current, checked: selected.has(item.id), 'aria-label': '选择 ' + item.name, onchange: e => { if (e.target.checked) selected.add(item.id); else selected.delete(item.id); updateSelection(); } });
      const title = equipmentTitle(item);
      const card = el('article', { className: 'sm-card r' + item.rarity + (selected.has(item.id) ? ' selected' : ''), draggable: true, 'data-item': item.id },
        el('div', { className: 'sm-card-title' }, check, title),
        rowVisible('identity') ? el('div', { className: 'sm-meta sm-identity' }, `${Core.jewelLabel(item) ? Core.jewelLabel(item)+' · ' : ''}${item.baseName || ''} · 物等 ${item.itemLevel ?? '?'}${item.quality ? ' · 品质 ' + item.quality + '%' : ''}`) : null,
        el('div', { className: 'sm-tags sm-tagline' },
          rowVisible('influence') && item.influences?.length ? el('span', { className: 'sm-influences' }, item.influences.map(Core.influenceName).join(' · ')) : null,
          rowVisible('sockets') && Core.socketText(item) ? el('span', { className: 'sm-sockets', style: { whiteSpace: 'pre-wrap', fontFamily: 'monospace' } }, Core.socketText(item)) : null,
          rowVisible('statuses') && item.corrupted ? el('span', { className: 'sm-corrupted' }, '已腐化') : null,
          rowVisible('statuses') && item.isCopy ? el('span', { className: 'sm-copied' }, '镜像') : null,
          rowVisible('statuses') && item.previewActive ? el('span', { className: 'sm-hinekora' }, '辛格拉的发辫') : null),
        rowVisible('base') ? el('div', { className: 'sm-meta sm-base' }, baseLines(item).join(' · ')) : null,
        rowVisible('requirements') && requirementText(item) ? el('div', { className: 'sm-meta sm-requirements' }, requirementText(item)) : null,
        viewStyle() === 'cards' && rowVisible('affixes') ? el('div', { className: 'sm-affixes' }, lines(item).map((line, index, rows) => el('div', { className: 'sm-affix-line' + (index > 0 && rows[index - 1].group !== line.group ? ' sm-affix-section-start' : '') + (line.fractured ? ' sm-fractured-affix' : '') + (line.crafted ? ' sm-crafted-affix' : '') + (line.corrupted ? ' sm-corrupted-affix' : '') }, el('span', { className: 'sm-affix-label' }, line.label), el('span', { className: 'sm-affix-text' }, line.text)))) : null,
        el('div', { className: 'sm-card-foot' }, viewStyle() === 'list' ? equipmentActionMenu(item, true) : [nativeActions(item), equipmentActionMenu(item)]));
      card.addEventListener('dragstart', e => { const ids = selected.has(item.id) ? [...selected] : [item.id]; e.dataTransfer.setData('application/x-fpoe-stash', JSON.stringify({ account, ids })); e.dataTransfer.effectAllowed = 'move'; });
      card._smSignature = cardSignature(item);
      return card;
    }

  let pageRefresh = null;
  function cancelPageRefresh() { pageRefresh?.controller.abort(); pageRefresh = null; }
  function pageRefreshActive(job) {
    const tab = document.querySelector('[role="tab"][aria-controls="' + host?.id + '"]');
    return pageRefresh === job && !job.controller.signal.aborted && account === job.account && identity() === job.account
      && panel?.isConnected && !nativeView && current === job.tab && page === job.page && tab?.getAttribute('aria-selected') === 'true';
  }
  const pendingCardUpdates = new Map();
  let cardUpdateFrame = null;
  function replaceEquipmentCard(item) {
    if (globalThis.document?.hidden) { renderDeferred = true; return; }
    scheduleStorageView();
    pendingCardUpdates.set(item.id, { account });
  }
  function replaceEquipmentCardNow(item, existingCard) {
    const tab = [...document.querySelectorAll('[role="tab"]')].find(node => node.getAttribute('aria-controls') === host?.id);
    if (tab?.getAttribute('aria-selected') === 'false') { renderDeferred = true; return; }
    if (Object.values(filter).some(value => value != null && value !== '')) { render(true, true); return; }
    const card = existingCard || [...panel.querySelectorAll('.sm-card')].find(node => node.dataset.item === item.id);
    if (!card || pendingMoves.has(account + ':' + item.id)) return;
    if (card._smSignature === cardSignature(item)) return;
    const scroll = card.querySelector('.sm-affixes')?.scrollTop || 0;
    for (const [observer, root] of nativeObservers) if (card.contains(root)) { observer.disconnect(); nativeObservers.delete(observer); }
    for (const [app, root] of nativeApps) if (card.contains(root)) { app.unmount(); nativeApps.delete(app); }
    const next = equipmentCard(item); card.replaceWith(next);
    if (next.querySelector('.sm-affixes')) next.querySelector('.sm-affixes').scrollTop = scroll;
    disposeDetachedNative();
  }
  function refreshPage(shown, force = false) {
    if (globalThis.document?.hidden) { cancelPageRefresh(); return; }
    if (syncing) { cancelPageRefresh(); return; }
    const signature = JSON.stringify([account, current, page, state.pageSize, filter, shown.map(i => i.id)]);
    if (!force && pageRefresh?.signature === signature && !pageRefresh.controller.signal.aborted) return;
    cancelPageRefresh();
    if (!account || !shown.length) return;
    const job = pageRefresh = { signature, account, tab: current, page, controller: new AbortController() };
    // Let cached cards paint before any detail request starts.
    requestAnimationFrame(() => setTimeout(async () => {
      const queue = force ? shown.map(i => i.id) : Core.sampleEquipment(shown), scheduled = new Set(queue);
      let expanded = false;
      const expand = () => {
        if (expanded) return;
        expanded = true;
        for (const item of shown) if (!scheduled.has(item.id)) { scheduled.add(item.id); queue.push(item.id); }
      };
      const worker = async () => {
      while (queue.length) {
        const id = queue.shift();
        if (!pageRefreshActive(job)) break;
        const cached = Core.findItem(state.items, id), before = JSON.stringify(cached), startedAt = Date.now();
        const operationRevision = operationRevisions.get(job.account + ':' + id);
        try {
          const data = await request('/api/equipment/' + encodeURIComponent(id), job.controller.signal, true);
          if (!pageRefreshActive(job)) break;
          if (operationRevision !== operationRevisions.get(job.account + ':' + id)) continue;
          let fresh = Core.equipmentSnapshots(data).find(i => i.id === id);
          if (!fresh) throw Error('未收到完整装备资料');
          const changed = Core.equipmentFingerprint(fresh) !== Core.equipmentFingerprint(cached);
          fresh = Core.fetchedEquipment(fresh, startedAt);
          await queueEquipmentWrite(job.account, (next, indexes) => {
            if (!pageRefreshActive(job) || operationRevision !== operationRevisions.get(job.account + ':' + id) || JSON.stringify(Core.findItem(state.items, id)) !== before) return;
            const index = indexes.get(id) ?? -1;
            if (index < 0 || !pageRefreshActive(job) || operationRevision !== operationRevisions.get(job.account + ':' + id) || JSON.stringify(next.items[index]) !== before) return;
            next.items[index] = clone(fresh);
            return () => {
            if (!pageRefreshActive(job) || JSON.stringify(Core.findItem(state.items, id)) !== before) return;
            Core.replaceItem(state.items, clone(fresh));
            if (changed) { replaceEquipmentCard(fresh); expand(); }
            };
          }, [id]);
        } catch (error) {
          if (!pageRefreshActive(job)) break;
          if (error.equipmentMissing) {
            const valid = () => pageRefreshActive(job) && operationRevision === operationRevisions.get(job.account + ':' + id);
            if (await removeMissingEquipment(job.account, id, before, valid)) expand();
            continue;
          }
          const card = [...panel.querySelectorAll('.sm-card')].find(node => node.dataset.item === id);
          if (card) card.title = '最新资料查询失败，保留缓存：' + error.message;
        }
      }
      };
      await Promise.all(Array.from({ length: Math.min(3, queue.length) }, () => worker()));
    }, 0));
  }
  function cardSignature(item) { return JSON.stringify([account, viewStyle(), state.hiddenRows, !!formatter, !!nativeEquipmentFormatter, Core.equipmentFingerprint(item)]); }
  let inventoryViewCache, filteredViewCache;
  function inventoryView() {
    if (inventoryViewCache?.items === state.items && inventoryViewCache.assignments === state.assignments && inventoryViewCache.tabs === state.tabs) return inventoryViewCache;
    const counts = new Map([['all', state.items.length], ['other', 0]]);
    for (const item of state.items) { const id = state.assignments[item.id] || 'other'; counts.set(id, (counts.get(id) || 0) + 1); }
    const byId = new Map(state.tabs.map(t => [t.id, t])), children = new Map(), totals = new Map(counts);
    for (const tab of Core.sortTabs(state.tabs, 'priority')) {
      const key = tab.parent || null; if (!children.has(key)) children.set(key, []); children.get(key).push(tab);
      let parent = tab.parent; const seen = new Set();
      while (parent && byId.has(parent) && !seen.has(parent)) { seen.add(parent); totals.set(parent, (totals.get(parent) || 0) + (counts.get(tab.id) || 0)); parent = byId.get(parent).parent; }
    }
    return inventoryViewCache = { items: state.items, assignments: state.assignments, tabs: state.tabs, counts, totals, children };
  }
  function filteredInventory() {
    const key = JSON.stringify([account, current, filter, [...pendingMoves.keys()]]);
    if (filteredViewCache?.revision === Core.itemsRevision(state.items) && filteredViewCache?.items === state.items && filteredViewCache.assignments === state.assignments && filteredViewCache.tabs === state.tabs && filteredViewCache.key === key) return filteredViewCache.found;
    const contains = Core.tabMatcher(current, state);
    const matches = Core.createMatcher(filter);
    const found = current === 'all' && !Object.keys(filter).length && !pendingMoves.size ? state.items
      : state.items.filter(i => !pendingMoves.has(account + ':' + i.id) && contains(i) && matches(i));
    filteredViewCache = { key, revision: Core.itemsRevision(state.items), items: state.items, assignments: state.assignments, tabs: state.tabs, found }; return found;
  }
  // Keep the materialized query result as an ordered ID view. A deposit changes
  // only its incoming IDs; evaluating old compressed rows again thrashes the
  // two-page decoder cache on every server reply.
  function updateDepositFilter(previous, next, incoming, sameMetadata = false) {
    const cache = filteredViewCache;
    const key = JSON.stringify([account, current, filter, [...pendingMoves.keys()]]);
    if (!cache || cache.items !== previous.items || cache.assignments !== previous.assignments
      || cache.tabs !== previous.tabs || cache.revision !== Core.itemsRevision(previous.items) || cache.key !== key) return;
    // A different tab may have edited rules or moved unrelated equipment.
    // In that case leave normal full invalidation in charge.
    if (!sameMetadata && JSON.stringify(previous.tabs) !== JSON.stringify(next.tabs)) return;
    const changed = new Set(incoming.map(item => item.id));
    if (!sameMetadata) for (const id of new Set([...Object.keys(previous.assignments), ...Object.keys(next.assignments)]))
      if (!changed.has(id) && previous.assignments[id] !== next.assignments[id]) return;
    if (cache.found === previous.items) {
      filteredViewCache = { ...cache, revision: Core.itemsRevision(next.items), items: next.items, assignments: next.assignments, tabs: next.tabs, found: next.items }; return;
    }
    const contains = Core.tabMatcher(current, next), matches = Core.createMatcher(filter);
    const front = [...changed].reverse().map(id => Core.findItem(next.items, id))
      .filter(item => item && !pendingMoves.has(account + ':' + item.id) && contains(item) && matches(item));
    // storeManyLocally uses the LAST occurrence's order for duplicate IDs.
    const order = new Map(incoming.map((item, index) => [item.id, index]));
    front.sort((a, b) => order.get(b.id) - order.get(a.id));
    filteredViewCache = { key, revision: Core.itemsRevision(next.items), items: next.items,
      assignments: next.assignments, tabs: next.tabs,
      found: front.concat(cache.found.filter(item => !changed.has(item.id))) };
  }
  function updateSparseFilter(cache, previous, next, changed, incoming, previousRevision, sameMetadata) {
    const key = JSON.stringify([account, current, filter, [...pendingMoves.keys()]]);
    if (!sameMetadata || !cache || cache.key !== key || cache.items !== previous.items
      || cache.assignments !== previous.assignments || cache.tabs !== previous.tabs || cache.revision !== previousRevision) return;
    if (cache.found === previous.items) {
      filteredViewCache = { ...cache, items: next.items, assignments: next.assignments, tabs: next.tabs,
        revision: Core.itemsRevision(next.items), found: next.items }; return;
    }
    const contains = Core.tabMatcher(current, next), match = Core.createMatcher(filter);
    const updates = new Map(changed.map(item => [item.id, item])), front = new Set(incoming.map(item => item.id));
    const allowed = item => !pendingMoves.has(account + ':' + item.id) && contains(item) && match(item);
    const found = incoming.filter(allowed).reverse();
    for (const old of cache.found) {
      if (front.has(old.id)) continue;
      const item = updates.get(old.id);
      if (!item || allowed(item)) found.push(item || old);
      updates.delete(old.id);
    }
    // A changed existing row can newly enter the result. Use inventory order
    // only for this uncommon transition; normal patches never scan old fields.
    const newlyMatched = [...updates.values()].filter(item => !front.has(item.id) && allowed(item));
    if (newlyMatched.length) {
      const ids = new Set([...found, ...newlyMatched].map(item => item.id));
      filteredViewCache = { key, revision: Core.itemsRevision(next.items), items: next.items,
        assignments: next.assignments, tabs: next.tabs, found: next.items.filter(item => ids.has(item.id)) };
    } else filteredViewCache = { key, revision: Core.itemsRevision(next.items), items: next.items,
      assignments: next.assignments, tabs: next.tabs, found };
  }
  const storageBatchActions = {
    vaal: { label: '瓦尔宝珠', path: '/api/equipment/batchUseVaalOrbs', confirm: '每件装备使用一次瓦尔宝珠，适用条件由游戏判定。腐化结果不可逆。' },
    mist: { label: '倒映薄雾', path: '/api/equipment/batchUseReflectingMist', confirm: '每件符合条件的装备消耗 1 个倒映薄雾，得到两件镜像装备，另一件存入储藏。不符合条件会跳过且不扣费，通货用尽时停止。此操作不可逆。' },
    quality: { label: '提升品质', path: '/api/equipment/batchMaxQuality', confirm: '按实际需要消耗对应通货，将品质提升至上限。饰品使用已有品质类型对应的催化剂；已满品质或无法提升的装备不消耗通货。' },
    destroy: { label: '丢弃', path: '/api/equipment/destroyBatch', confirm: '已绑定装备会保留。丢弃不可撤销，镶嵌物品也可能一并丢失。' },
  };
  let storageBatchBusy = false;
  function storageBatchPlan(action, ids) {
    const unique = [...new Set(ids)];
    const items = unique.map(id => Core.findItem(state.items, id));
    return equipmentBatchPlan(action, items);
  }
  function equipmentBatchPlan(action, items) {
    const config = storageBatchActions[action];
    if (!config) throw Error('未知批量操作');
    if (items.some(item => !item?.id || item.localSnapshotMissing)) throw Error('所选装备资料不完整，请刷新后重新选择');
    const eligible = action === 'destroy' ? items.filter(item => {
      const bindings = item.passivePageBindings;
      return bindings == null || (typeof bindings === 'object' && [null, Object.prototype].includes(Object.getPrototypeOf(bindings)) && Object.keys(bindings).length === 0);
    }) : items;
    if (!eligible.length) throw Error(items.length ? '所选装备均已绑定，无法丢弃' : '请先勾选装备');
    return { action, ...config, items: eligible.map(item => ({ id: item.id, name: item.name || item.baseName || item.id })),
      skipped: items.length - eligible.length, body: { equipmentIds: eligible.map(item => item.id), ...(action === 'mist' ? { storage: true } : {}) } };
  }
  function storageBatchSummary(plan, data) {
    if (plan.action === 'mist') return `已倒映 ${data?.success ?? '—'} 件 · 消耗 ${data?.consumed ?? '—'} 个 · 跳过 ${data?.skipped ?? 0} 件 · 失败 ${data?.failed ?? 0} 件 · 未处理 ${data?.notProcessed ?? 0} 件`;
    if (plan.action === 'quality') return `已完成 ${data?.successCount ?? '—'} 件 · 未完成 ${data?.failCount ?? '—'} 件`;
    if (plan.action === 'destroy') return `已丢弃 ${data?.deletedCount ?? '—'} 件${plan.items.length > data?.deletedCount ? ` · 未删除 ${plan.items.length - data.deletedCount} 件` : ''}${plan.skipped ? ` · 保留绑定装备 ${plan.skipped} 件` : ''}`;
    return `已收到 ${Array.isArray(data) ? data.length : 0} 件装备的瓦尔结果`;
  }
  function showStorageBatchResult(plan, data) {
    const { body } = dialog(plan.label + '结果');
    body.append(el('p', {}, storageBatchSummary(plan, data)));
    if (data?.stoppedReason) body.append(el('p', {}, data.stoppedReason));
    const names = new Map(plan.items.map(item => [item.id, item.name]));
    const rows = Array.isArray(data) ? data : Array.isArray(data?.details) ? data.details : [];
    const statuses = { success: '已倒映', skipped: '已跳过', failed: '失败', notProcessed: '未处理' };
    for (const row of rows) {
      // Native Vaal resultText contains markup. Convert to plain text without
      // attaching server HTML, so result dialogs never execute remote markup.
      const text = document.createElement('template'); text.innerHTML = String(row.resultText || '');
      const result = row.resultText ? text.content.textContent : [...new Set([statuses[row.status] || (typeof row.success === 'boolean' ? row.success ? '已完成' : '未完成' : ''), row.reason || row.message].filter(Boolean))].join(' · ');
      body.append(el('p', {}, `${names.get(row.equipmentId || row.id) || row.name || '装备'}：${result || '已返回结果'}`));
    }
  }
  function refreshUncertainStorageBatch(meta, action) {
    // Refresh selected records without claiming that an uncertain deletion succeeded.
    acceptObservation({ ...meta, path: '/api/equipment/batchMaxQuality' }, { success: true, data: {} });
    if (action === 'mist') scheduleSync('incremental');
    notifyStorageBatchGame();
  }
  function notifyStorageBatchGame(currencies) {
    // The native vendor PubSub module installs this shared bus on window.
    try {
      window.PubSub?.publish('currencyChanged', currencies);
      window.PubSub?.publish('backpackChanged');
    } catch {}
  }
  async function submitEquipmentBatch(plan, key, meta) {
    let response, payload;
    try {
      // Native batch writes are sent once. Retrying a timeout could consume
      // currency twice; fpoeStashSync prevents duplicate passive observation.
      response = await fetch(plan.path, { method: 'POST', fpoeStashSync: true,
        headers: { authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' },
        body: JSON.stringify(plan.body), signal: AbortSignal.timeout(120000) });
      payload = await response.json();
    } catch {
      if (key !== account || key !== identity()) return;
      refreshUncertainStorageBatch(meta, plan.action);
      throw Error(`${plan.label}结果暂时无法确认，已安排查询；请核对装备和剩余通货后再操作`);
    }
    if (key !== account || key !== identity()) return;
    if (!response.ok || payload?.success !== true) {
      if (response.status >= 500 || payload?.temporary || payload?.success !== false) {
        refreshUncertainStorageBatch(meta, plan.action);
        throw Error(`${plan.label}结果暂时无法确认，已安排查询；请核对装备和剩余通货后再操作`);
      }
      throw Error(payload.message || `${plan.label}失败（HTTP ${response.status}）`);
    }
    const validResult = plan.action === 'vaal' ? Array.isArray(payload.data)
      : (plan.action === 'mist' ? ['success', 'consumed'] : plan.action === 'quality' ? ['successCount', 'failCount'] : ['deletedCount'])
        .every(field => Number.isInteger(payload.data?.[field]) && payload.data[field] >= 0);
    if (!validResult) {
      refreshUncertainStorageBatch(meta, plan.action);
      throw Error(`${plan.label}结果不完整，已安排查询；请核对装备和剩余通货后再操作`);
    }
    acceptObservation(meta, payload);
    notifyStorageBatchGame(payload.data?.currencies);
    return payload.data;
  }
  async function runStorageBatch(action) {
    if (storageBatchBusy) return;
    const key = account;
    if (!initialized || !key || key !== identity()) throw Error('请先登录当前角色');
    const plan = storageBatchPlan(action, [...selected]);
    if (!window.confirm(`对选中的 ${plan.items.length} 件装备执行“${plan.label}”？\n${plan.confirm}${plan.skipped ? `\n已排除 ${plan.skipped} 件绑定装备。` : ''}`)) return;
    storageBatchBusy = true; updateSelection();
    try {
      await navigator.locks.request('fpoe-stash-batch:' + key, { ifAvailable: true }, async lease => {
        if (!lease) throw Error('其他游戏标签页正在执行批量操作，请等待完成');
        if (key !== account || key !== identity()) throw Error('角色已变化，批量操作已取消');
        const latest = storageBatchPlan(action, plan.body.equipmentIds);
        if (latest.items.length !== plan.items.length) throw Error('所选装备的绑定状态已变化，请重新选择');
        const meta = observationMeta(plan.path, 'POST', plan.body, key);
        notice = `正在批量${plan.label} · ${plan.items.length} 件`; syncError = false; updateStatus();
        const data = await submitEquipmentBatch(plan, key, meta);
        if (data === undefined) return;
        for (const id of plan.body.equipmentIds) selected.delete(id);
        notice = storageBatchSummary(plan, data); updateStatus(); updateSelection();
        showStorageBatchResult(plan, data);
      });
    } catch (error) { if (key === account) syncError = true; throw error; }
    finally { storageBatchBusy = false; updateSelection(); }
  }
  function storageBatchButtons() {
    return Object.entries(storageBatchActions).map(([action, config]) => button(config.label, () => runStorageBatch(action),
      { 'data-sm-batch': action, 'aria-label': '批量' + config.label, disabled: storageBatchBusy || !selected.size }));
  }
  let renderFrame = null, renderPreserve = true, renderDeferred = false;
  let storageViewAccount = '', storageRenderPending = false, storageStatusPending = false;
  let lastStoragePaint = -Infinity, storageCardSlice = false;
  // Use browser frame timestamps for presentation. No interval or UI timer:
  // queued data coalesces until eligible, then painting yields every 8 ms.
  function scheduleStorageView(full = false, status = false) {
    if (storageViewAccount !== account) {
      storageViewAccount = account; storageRenderPending = storageStatusPending = storageCardSlice = false;
      pendingCardUpdates.clear(); lastStoragePaint = -Infinity;
    }
    storageRenderPending ||= full; storageStatusPending ||= status;
    if (document.hidden) { renderDeferred = true; return; }
    if (cardUpdateFrame !== null) return;
    cardUpdateFrame = requestAnimationFrame(flushStorageView);
  }
  function flushStorageView(timestamp) {
    cardUpdateFrame = null;
    if (document.hidden) { renderDeferred = true; return; }
    if (storageViewAccount !== account) { pendingCardUpdates.clear(); storageRenderPending = storageStatusPending = storageCardSlice = false; return; }
    const ready = timestamp - lastStoragePaint >= 500;
    if (!ready && !storageCardSlice) { scheduleStorageView(); return; }
    if (ready) lastStoragePaint = timestamp;
    const needsFull = storageRenderPending || (pendingCardUpdates.size && Object.values(filter).some(value => value != null && value !== ''));
    if (ready && storageStatusPending) { storageStatusPending = false; if (!needsFull) updateStatus(true); }
    if (ready && needsFull) {
      storageRenderPending = false; storageCardSlice = false; pendingCardUpdates.clear(); render(true);
    } else {
      storageCardSlice = false;
      const visible = new Map([...panel?.querySelectorAll('.sm-card') || []].map(card => [card.dataset.item, card]));
      const started = performance.now();
      for (const [id, update] of pendingCardUpdates) {
        pendingCardUpdates.delete(id);
        if (update.account === account && panel?.isConnected && visible.has(id)) {
          const item = Core.findItem(state.items, id);
          if (item) replaceEquipmentCardNow(item, visible.get(id));
        }
        if (performance.now() - started >= 8 && pendingCardUpdates.size) { storageCardSlice = true; break; }
      }
    }
    if (storageRenderPending || storageStatusPending || pendingCardUpdates.size) scheduleStorageView();
  }
  function updateSelection() {
    if (!panel) return;
    for (const card of panel.querySelectorAll('.sm-card')) {
      const chosen = selected.has(card.dataset.item);
      card.classList.toggle('selected', chosen);
      const checkbox = card.querySelector('input[type=checkbox]');
      if (checkbox) { checkbox.checked = chosen; checkbox.hidden = multiSelectTab !== current; }
    }
    const tools = panel.querySelector('.sm-query-tools');
    const target = tools?.querySelector('[aria-label="移动目标"]'); if (target) target.hidden = !selected.size;
    const actions = tools?.querySelector('.sm-selection-actions'); if (actions) actions.hidden = multiSelectTab !== current;
    const enable = tools?.querySelector('[aria-label="开启多选"]'); if (enable) enable.hidden = multiSelectTab === current;
    for (const button of tools?.querySelectorAll('[data-sm-batch]') || []) button.disabled = storageBatchBusy || !selected.size;
    const count = tools?.querySelector('.sm-count'); if (count) count.textContent = Number(count.dataset.total).toLocaleString() + (selected.size ? ` · ✓ ${selected.size}` : '');
  }
  function render(preservePageRefresh = false, automatic = false) {
    if (automatic) { scheduleStorageView(true); return; }
    if (document.hidden) { renderDeferred = true; scheduleBackgroundCleanup(); return; }
    renderPreserve = renderPreserve && preservePageRefresh;
    if (renderFrame !== null) return;
    renderFrame = requestAnimationFrame(() => { const preserve = renderPreserve; renderFrame = null; renderPreserve = true; renderNow(preserve); });
  }
  let pagePrefetchTimer;
  function renderNow(preservePageRefresh = false) {
    clearTimeout(pagePrefetchTimer); pagePrefetchTimer = null;
    if (document.hidden) { renderDeferred = true; return; }
    if (multiSelectTab !== null && multiSelectTab !== current) { multiSelectTab = null; selected.clear(); }
    if (!panel) { cancelPageRefresh(); return; }
    const activeTab = [...document.querySelectorAll('[role="tab"]')].find(tab => tab.getAttribute('aria-controls') === host?.id);
    if (activeTab?.getAttribute('aria-selected') === 'false') { renderDeferred = true; cancelPageRefresh(); return; }
    renderDeferred = false;
    storageRenderPending = storageStatusPending = storageCardSlice = false; pendingCardUpdates.clear();
    storageViewAccount = account; lastStoragePaint = performance.now();
    const previousSearch = panel.querySelector('[aria-label="搜索库存"]');
    const searchContext = JSON.stringify([account, current, filter.keyword || '']);
    const searchDraft = previousSearch?.dataset.queryContext === searchContext
      ? { value: previousSearch.value, focused: document.activeElement === previousSearch,
        start: previousSearch.selectionStart, end: previousSearch.selectionEnd } : null;
    const tabScroll = new Map([...panel.querySelectorAll('.sm-tabs')].map(row => [row.getAttribute('aria-label'), row.scrollLeft]));
    const reusable = new Map([...panel.querySelectorAll('.sm-card')].map(card => [card.dataset.item, card]));
    const disposeUnused = disposeDetachedNative;
    panel.replaceChildren();
    panel.classList.toggle('sm-native', nativeView);
    const head = el('div', { className: 'sm-head' });
    head.append(el('div', { className: 'sm-head-space' }), sizeControl(), icon('⚙', '设置', editLayout), rowControl(), styleControl(), refreshControl());
    const navigation = el('div', { className: 'sm-sticky-navigation' }, head);
    panel.append(navigation);
    applyTheme(); updateStatus(true); mountRecombinatorTabs();
    host?.classList.toggle('sm-replaced', !nativeView);
    if (nativeView) { cancelPageRefresh(); disposeUnused(); restoreSleepingPanel(panel); return; }
    const { counts, children, totals } = inventoryView();
    const count = id => totals.get(id) || 0;
    if ((current === 'other' && !count('other')) || (current.startsWith('other:') && !(counts.get(current.slice(6)) || 0))) {
      current = current === 'other' ? 'all' : current.slice(6); page = 1; selected.clear(); multiSelectTab = null;
    }
    const activeId = current.startsWith('other:') ? current.slice(6) : current;
    const path = state.tabs.some(t => t.id === activeId) ? tabTree().path(activeId) : [];
    const top = el('nav', { className: 'sm-tabs', 'aria-label': '一级仓库页' }, tabButton('all', '所有', '#a98d5b', state.items.length));
    tabDropRow(top, null);
    (children.get(null) || []).forEach(t => top.append(tabButton(t.id, t.name, t.color, count(t.id), path.some(p => p.id === t.id))));
    if (count('other') > 0) top.append(tabButton('other', '未分类', '#666', count('other')));
    top.append(icon('+', '新建一级页', () => editTab()), icon('⚙', '管理分页 / 入库规则', manage)); head.firstElementChild.replaceWith(top);
    for (const [level, parentTab] of path.entries()) {
      const childTabs = children.get(parentTab.id);
      if (!childTabs?.length || level >= 4) break;
      const parent = parentTab.id, label = ['二级', '三级', '四级', '五级'][level];
      const row = el('nav', { className: 'sm-tabs sm-subtabs', 'data-depth': level + 2, 'aria-label': label + '仓库页' });
      tabDropRow(row, parent);
      if (state.tabs.some(t => t.parent === parent)) {
        row.append(tabButton(parent, '全部', parentTab.color, count(parent), false, true));
      }
      childTabs.forEach(t => row.append(tabButton(t.id, t.name, t.color, count(t.id), path.some(p => p.id === t.id))));
      if ((counts.get(parent) || 0) > 0) row.append(tabButton('other:' + parent, '其他', '#666', counts.get(parent)));
      row.append(icon('+', '新建' + label + '页', () => editTab(null, parent))); navigation.append(row);
    }
    if (matchMedia('(max-width:700px)').matches) {
      for (const row of navigation.querySelectorAll('.sm-tabs')) {
        row.scrollLeft = tabScroll.get(row.getAttribute('aria-label')) || 0;
        const active = [...row.children].find(node => node.dataset.tab === current) || row.querySelector('.sm-tab.active');
        if (!active) continue;
        const bounds = row.getBoundingClientRect(), itemBounds = active.getBoundingClientRect();
        if (itemBounds.left < bounds.left) row.scrollLeft += itemBounds.left - bounds.left;
        else if (itemBounds.right > bounds.right) row.scrollLeft += itemBounds.right - bounds.right;
      }
    }
    const keyword = input(filter.keyword, { placeholder: '搜索…', title: '名称、基底或词缀', 'aria-label': '搜索库存', type: 'search' });
    keyword.dataset.queryContext = searchContext;
    if (searchDraft) keyword.value = searchDraft.value;
    const submit = () => { filter.keyword = keyword.value; page = 1; selected.clear(); render(); };
    keyword.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    const moveTo = select([['', '移至…'], ['other', '未分类'], ...state.tabs.map(t => [t.id, tabName(t.id)])]);
    moveTo.hidden = !selected.size; moveTo.setAttribute('aria-label', '移动目标'); moveTo.addEventListener('change', safe(() => moveTo.value && move([...selected], moveTo.value)));
    navigation.append(el('div', { className: 'sm-tools sm-query-tools' }, keyword, icon('⌕', '查询', submit), button('装备筛选台', openEquipmentWorkbench, { className:'sm-advanced-filter' }), button('高级筛选', () => editFilter(filter, f => { filter = f; page = 1; selected.clear(); render(); }), { className: 'sm-advanced-filter' + (Object.keys(filter).some(k => k !== 'keyword') ? ' active' : '') }), icon('×', '清空筛选', () => { filter = {}; page = 1; render(); }), moveTo, el('span', { className: 'sm-selection-actions', hidden: multiSelectTab !== current }, icon('☑', '全选本页', () => { shown.forEach(i => selected.add(i.id)); updateSelection(); }), icon('□', '全不选', () => { selected.clear(); updateSelection(); }), ...storageBatchButtons()), icon('☑', '开启多选', () => { multiSelectTab = current; updateSelection(); }, { hidden: multiSelectTab === current }), icon('↻', '全量重新查询当前页装备（不抽查）', () => refreshPage(shown, true))));
    const found = filteredInventory();
    const size = Core.pageSize(state.pageSize), pages = Math.max(1, Math.ceil(found.length / size)); page = Math.min(page, pages);
    Core.setItemPageSize(state.items, size);
    const shown = found.slice((page - 1) * size, page * size);
    panel.querySelector('.sm-query-tools').append(el('span', { className: 'sm-meta sm-count', 'data-total': found.length, title: '匹配装备数；勾选后可批量移动、使用通货、提升品质或丢弃' }, found.length.toLocaleString() + (selected.size ? ` · ✓ ${selected.size}` : '')));
    const grid = el('div', { className: 'sm-grid sm-view-' + viewStyle() });
    for (const item of shown) {
      const previous = reusable.get(item.id);
      const card = previous?._smSignature === cardSignature(item) ? previous : equipmentCard(item);
      card.classList.toggle('selected', selected.has(item.id));
      const checkbox = card.querySelector('input[type=checkbox]'); if (checkbox) { checkbox.checked = selected.has(item.id); checkbox.hidden = multiSelectTab !== current; }
      grid.append(card);
    }
    if (!shown.length) grid.append(el('div', { className: 'sm-empty', role: 'status', 'aria-live': 'polite' }, !state.syncedAt ? (syncing ? syncProgress : notice) : '暂无装备'));
    panel.append(grid, el('div', { className: 'sm-pagination' }, icon('‹', '上一页', () => { page--; render(); }, { disabled: page <= 1 }), `${page} / ${pages}`, icon('›', '下一页', () => { page++; render(); }, { disabled: page >= pages })));
    disposeUnused();
    restoreSleepingPanel(panel);
    clearTimeout(pagePrefetchTimer);
    const prefetchState = state, prefetchPage = page, prefetchFilter = filteredViewCache;
    pagePrefetchTimer = setTimeout(() => {
      pagePrefetchTimer = null;
      if (document.hidden || nativeView || state !== prefetchState || page !== prefetchPage || filteredViewCache !== prefetchFilter || !panel?.isConnected) return;
      // Keep the displayed page and its next neighbour; the final page warms its predecessor.
      Core.warmItemPage(found, page < pages ? page * size : Math.max(0, (page - 2) * size), size);
    }, 0);
    if (searchDraft?.focused) { keyword.focus({ preventScroll: true }); keyword.setSelectionRange(searchDraft.start, searchDraft.end); }
    if (!preservePageRefresh) refreshPage(shown);
  }
  function dialog(title, keepAfterClose = () => false) {
    const d = el('dialog', { className: 'sm-dialog' }), body = el('div', { className: 'sm-dialog-body' });
    d.append(el('div', { className: 'sm-head' }, el('strong', {}, title), button('关闭', () => d.close())), el('div', { className: 'sm-dialog-error', role: 'alert', style: { color: '#ef9a89' } }), body);
    d.addEventListener('close', () => { if (!keepAfterClose()) d.remove(); }); document.body.append(d); applyTheme(); d.showModal(); return { d, body };
  }
  let activeWorkbench = null, workbenchMutationListener = null, disposeWorkbenchSession = null;
  const workbenchActionLabels = { equip:'装备', modify:'改造', sell:'上架', store:'储藏', recombine:'重组器', vaal:'腐化', destroy:'丢弃' };
  function workbenchActionAllowed(action, count) {
    if (!Number.isInteger(count) || count < 1) return false;
    if (['vaal','destroy','store'].includes(action)) return true;
    if (action === 'recombine') return count <= 2;
    return ['equip','modify','sell'].includes(action) && count === 1;
  }
  async function waitWorkbenchNative(read, signal, timeout = 5000) {
    const deadline = Date.now() + timeout;
    while (!signal.aborted && Date.now() < deadline) {
      const value = read();
      if (value) return value;
      await pause(65, signal);
    }
    return null;
  }
  // Match the assistant's individual weapon types, armour slots, and accessories.
  const recombinationCategories = Core.types.slice(5, 29).map(([mask, label]) => [BigInt(mask), label]);
  function workbenchRecombinationCategory(item) {
    const flag = value => value === true || value === 1 || value === '1' || value === 'true';
    if (![2,3].includes(Number(item.rarity)) || ['corrupted','isCorrupted','isCopy','copy','mirrored','isMirrored'].some(key => flag(item[key]))) return '';
    try {
      const mask = BigInt(item.equipmentType);
      return recombinationCategories.find(([category]) => (mask & category) !== 0n)?.[1] || '';
    } catch { return ''; }
  }
  function workbenchRecombinationResult(data, inputs) {
    if (data.recombinationSucceeded === false) return { status:'no-product' };
    const product = Core.equipmentSnapshots(data.equipment || data.resultEquipment || data.result || data)
      .find(item => !inputs.includes(item.id));
    if (product) return { status:'product', product };
    const id = data.equipmentId || data.resultEquipmentId || data.newEquipmentId || data.result?.id;
    return { status:'unavailable', id: typeof id === 'string' && !inputs.includes(id) ? id : null };
  }
  async function submitWorkbenchRecombination(body, key) {
    const path = '/api/equipment/recombinate';
    const meta = observationMeta(path,'POST',body,key);
    if (!meta) throw Error('无法核对当前角色的重组请求');
    let response, payload;
    try {
      // Recombination consumes materials; a lost response must never trigger a second POST.
      response = await fetch(path, { method:'POST', fpoeStashSync:true,
        headers:{authorization:'Bearer ' + token(),'Content-Type':'application/json'},
        body:JSON.stringify(body), signal:AbortSignal.timeout(45000) });
      payload = await response.json();
    } catch { return { status:'uncertain' }; }
    if (key !== account || key !== identity()) return { status:'account-changed' };
    if (response.status < 500 && payload?.success === false) {
      return { status:'rejected', message:payload.message || '游戏拒绝了这次重组' };
    }
    if (!response.ok || payload?.success !== true || !payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) return { status:'uncertain' };
    const data = payload.data;
    const result = workbenchRecombinationResult(data, meta.recombinationIds);
    if (result.status === 'unavailable' && !result.id && data.recombinationSucceeded !== true) return { status:'uncertain' };
    acceptObservation(meta,payload);
    if (!meta.recombinationIds.every(id => meta.storageOrigins.some(origin => origin.id === id)) || result.status === 'unavailable') {
      scheduleSync('incremental');
    }
    notifyStorageBatchGame(data.currencies);
    return result;
  }
  function showWorkbenchRecombinationResult(result) {
    const { body } = dialog('重组结果');
    if (result.status === 'rejected') { body.append(el('p',{},result.message)); return; }
    if (result.status === 'uncertain') {
      body.append(el('p',{},'游戏未返回可确认的结果。请核对背包、储藏和底材状态，再决定是否重组。'));
      return;
    }
    if (result.status === 'no-product') {
      body.append(el('p',{},'这次重组已执行，未产生装备。'));
      return;
    }
    if (!result.product) {
      body.append(el('p',{},'重组已执行，游戏未返回完整的产物详情。' + (result.id ? ' 产物 ID ' + result.id : '')));
      return;
    }
    const item = result.product;
    body.append(el('h3',{},item.name),el('p',{},[item.baseName,item.itemLevel != null ? '物等 ' + item.itemLevel : ''].filter(Boolean).join(' · ')));
    const stats = baseLines(item);
    if (stats.length) body.append(el('p',{},stats.join(' · ')));
    const affixes = lines(item);
    if (affixes.length) body.append(el('ul',{},...affixes.map(row => el('li',{},[row.label,row.text].filter(Boolean).join(' ')))));
  }

  async function workbenchBagRecord(key, value) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['accounts'], value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('accounts'), id = ['equipment-workbench-bag', key];
      const action = value === undefined ? store.get(id) : store.put(value, id);
      tx.oncomplete = () => resolve(value === undefined ? action.result : value);
      tx.onabort = tx.onerror = () => reject(Error('无法读写背包快照'));
    });
  }
  const workbenchYield = () => new Promise(resolve => setTimeout(resolve, 0));

  async function workbenchCatalog(bag, signal) {
    const known = new Map();
    for (const [label, ids] of Core.workbenchElements) known.set('affix:' + ids[0], { label, ids, words:label + ' 元素点伤 攻击附加' });
    await loadFormatters();
    const nativeCatalog = formatter ? Object.entries(formatter) : [];
    const examples = [12731, 23873, 34981, 45491, 55721, 65731];
    const tokens = new RegExp(examples.join('|'), 'g');
    for (let i = 0; i < nativeCatalog.length && !signal.aborted; i++) {
      const [id, format] = nativeCatalog[i];
      if (/^[1-9]\d*$/.test(id) && typeof format === 'function') {
        try {
          const raw = format(examples);
          if (typeof raw === 'string') {
            const label = (raw.includes('<') || raw.includes('&') ? plain(raw) : raw).replace(tokens, '#').trim();
            if (label && !/NaN|undefined|\[object Object\]/.test(label)) known.set(id, { magic:id, label, words:label + ' ' + id });
          }
        } catch {}
      }
      if (i % 180 === 179) await workbenchYield();
    }
    const stats = await inventoryStats(bag || [], signal);
    await inventoryStats(state.items, signal, stats);
    for (const { id, name, values } of stats.values()) {
      const sample = magicLine(id, values);
      const entry = known.get(id);
      if (entry) entry.words += ' ' + name + ' ' + sample;
      else known.set(id, { magic:id, label:name ? name + ' · ' + sample : sample, words:name + ' ' + sample + ' ' + id });
    }
    return [...known.values()].map(entry => ({ ...entry, words:entry.words.toLowerCase() }));
  }

  function pickWorkbenchStat(load, choose) {
    const { d, body } = dialog('从属性目录选取');
    d.classList.add('sm-wb-picker');
    const field = input('', { type:'search', placeholder:'输入属性名、词缀关键词或 IdlePOE 属性编号', 'aria-label':'搜索属性目录' });
    const stateLine = el('p', { className:'sm-wb-note', role:'status' }, '正在准备 IdlePOE 属性目录…');
    const list = el('div', { className:'sm-wb-statlist' });
    let entries = null;
    const apply = value => { d.close(); choose(value); };
    const update = () => {
      const query = field.value.toLowerCase().trim(), terms = query.split(/\s+/).filter(Boolean);
      const matches = (entries || []).filter(entry => terms.every(term => entry.words.includes(term)));
      matches.sort((a,b) => Number(b.magic === query) - Number(a.magic === query)
        || Number(b.label.includes(query)) - Number(a.label.includes(query)));
      list.replaceChildren(...matches.slice(0,60).map(entry => button(entry.label + (entry.magic ? '  #' + entry.magic : ''), () => apply(entry))));
      if (/^[1-9]\d{0,15}$/.test(query) && !matches.some(entry => entry.magic === query)) {
        list.prepend(button('使用属性 #' + query, () => apply({ magic:query, label:'属性 #' + query })));
      }
      if (entries) stateLine.textContent = '匹配 ' + matches.length + ' 项' + (matches.length > 60 ? ' · 显示前 60 项' : '');
    };
    field.addEventListener('input', update); body.append(field, stateLine, list); field.focus();
    load().then(data => { if (d.open) { entries = data; update(); } }).catch(() => {
      if (d.open) stateLine.textContent = '读取目录失败，可输入已知属性编号';
    });
  }

  function openEquipmentWorkbench() {
    if (activeWorkbench?.isConnected) { if (activeWorkbench.open) activeWorkbench.focus(); return; }
    const key = account;
    if (!key || identity() !== key) throw Error('请先登录当前角色');
    let pausedWorkbench = false;
    const { d, body } = dialog('装备筛选台', () => pausedWorkbench);
    d.classList.add('sm-wb');
    activeWorkbench = d;
    const life = new AbortController();
    const alive = () => d.open && !life.signal.aborted && key === account && key === identity();
    const assertAlive = () => { if (!alive()) throw Error('当前角色已变化，请重新打开筛选台'); };
    const presetsKey = 'fpoe-equipment-workbench-plans:' + key;
    let presets = [];
    try {
      const stored = JSON.parse(localStorage.getItem(presetsKey) || '[]');
      if (Array.isArray(stored)) presets = stored.filter(row => typeof row?.name === 'string' && row.rule);
    } catch {}
    let draft = { scope:'all', groups:[], ranges:{} }, bag = null, catalog = null, bagRun = null, stashBusy = false;
    let searchVersion = 0, resultRows = [], resultPage = 1, renderedSearch = false, searchedRule = null;
    const errorLine = d.querySelector('.sm-dialog-error');
    const info = el('div', { className:'sm-wb-inventory', role:'status' });
    const editor = el('div', { className:'sm-wb-edit' });
    const results = el('section', { className:'sm-wb-results', 'aria-label':'筛选结果' });
    const resultTitle = el('h2', {}, '筛选结果');
    const resultNote = el('p', { className:'sm-wb-note', role:'status' });
    const resultList = el('div', { className:'sm-wb-resultlist' });
    const pager = el('div', { className:'sm-wb-actions' });
    const sort = select([['source','按来源排列'],['level','物等从高到低'],['elemental','元素 DPS 从高到低'],['physical','物理 DPS 从高到低']]);
    sort.setAttribute('aria-label','结果排序');
    sort.addEventListener('change', () => { resultPage = 1; drawResults(); });
    const picked = select([]);
    picked.setAttribute('aria-label','已保存方案');
    const saveName = input('', { placeholder:'输入方案名称', maxLength:60, 'aria-label':'方案名称' });
    const chooseFile = input('', { type:'file', accept:'.json,application/json', hidden:true });
    const initial = workbenchBagRecord(key).then(value => { if (alive() && value) bag = value; }).catch(e => {
      if (alive()) errorLine.textContent = e.message;
    }).finally(() => { if (alive()) paintInventory(); });
    function disposeWorkbench() {
      life.abort(); bagRun?.abort(); stopWorkbenchNative();
      if (activeWorkbench === d) {
        activeWorkbench = null; workbenchMutationListener = null; disposeWorkbenchSession = null;
      }
      if (d.open) d.close();
      d.remove();
    }
    disposeWorkbenchSession = disposeWorkbench;
    d.addEventListener('close', () => { if (!pausedWorkbench) disposeWorkbench(); });
    let nativeActionActive = false, needsBagRefresh = false;
    const checkedResults = new Map(), affectedResults = new Set();
    const actionBar = el('div', {className:'sm-wb-actions sm-wb-selection'});
    const actionStatus = el('p', {className:'sm-wb-note',role:'status'});
    const resultKey = row => row.item.id;
    function updateResultActions() {
      const count = checkedResults.size;
      actionBar.replaceChildren(el('strong',{},'已选 ' + count + ' 件'),
        button('全选本页', () => {
          resultList.querySelectorAll('input[type=checkbox]').forEach(check => {
            if (!check.checked) { check.checked = true; check.dispatchEvent(new Event('change')); }
          });
        }, {disabled:!renderedSearch || nativeActionActive}),
        button('清除选择', () => {checkedResults.clear(); drawResults();}, {disabled:!count || nativeActionActive}));
      for (const [id,label] of Object.entries(workbenchActionLabels)) {
        const storing = id === 'store';
        const hasBagItem = storing && [...checkedResults.values()].some(row => row.source === 'bag');
        actionBar.append(button(storing ? '批量储藏' : label, () => runResultAction(id, [...checkedResults.values()]), {
          disabled:nativeActionActive || !workbenchActionAllowed(id,count) || (storing && !hasBagItem),
          title:storing ? '仅储藏已选的背包装备' : id === 'recombine' ? '单选打开原生重组器；双选确认后直接随机重组' : ['vaal','destroy'].includes(id) ? '作用于所有已勾选结果' : '请单选一件'
        }));
      }
    }
    function stopWorkbenchNative() {
      workbenchNativeHost?.remove(); workbenchNativeHost = null;
      disposeDetachedNative();
    }
    let workbenchNativeHost = null;
    const sessionValid = () => !life.signal.aborted && key === account && key === identity();
    async function refreshWorkbenchActionResults() {
      if (!alive()) return;
      checkedResults.clear();
      discardResults();
      if (needsBagRefresh && bag?.at) {
        needsBagRefresh = false;
        const oldBag = bag;
        await syncBag();
        if (alive() && bag === oldBag) {
          bag = { ...oldBag, stale:true, items:oldBag.items.filter(item => !affectedResults.has(item.id)) };
          await workbenchBagRecord(key, bag);
          paintInventory();
        }
      }
      if (alive() && affectedResults.size) {
        try {
          await waitWorkbenchNative(() => !equipmentWrites.has(key) && !removalWrites.has(key), life.signal, 1500);
        } catch (error) { if (error.name !== 'AbortError') throw error; }
      }
      affectedResults.clear();
      if (alive()) await performSearch();
    }
    async function readActionItems(rows) {
      const fresh = [];
      for (let i = 0; i < rows.length; i += 4) {
        assertAlive();
        const stage = await Promise.all(rows.slice(i,i+4).map(async ({item,source}) => {
          const signal = AbortSignal.any([life.signal, AbortSignal.timeout(15000)]);
          const data = await request('/api/equipment/' + encodeURIComponent(item.id), signal, true);
          const found = Core.equipmentSnapshots(data).find(entry => entry.id === item.id);
          if (!found) throw Error('无法核对「' + item.name + '」，请同步库存后重试');
          return { item:found, source };
        }));
        fresh.push(...stage);
      }
      assertAlive();
      return fresh;
    }
    async function storeWorkbenchResults(rows) {
      if (bagRun) throw Error('背包正在同步，请稍候');
      storageBatchBusy = true; updateSelection();
      try {
        await navigator.locks.request('fpoe-stash-batch:' + key, { ifAvailable:true }, async lease => {
          if (!lease) throw Error('其他游戏标签页有批量操作正在进行');
          assertAlive();
          actionStatus.textContent = '正在核对背包…';
          const currentBag = new Map((await readWorkbenchBackpack(life.signal)).map(item => [item.id,item]));
          assertAlive();
          const items = rows.filter(row => row.source === 'bag' && currentBag.has(row.item.id))
            .map(row => currentBag.get(row.item.id));
          const storedCount = rows.filter(row => row.source === 'stash').length;
          const movedCount = rows.length - items.length - storedCount;
          const skipped = (storedCount ? ' · 跳过已在仓库 ' + storedCount + ' 件' : '')
            + (movedCount ? ' · 已离开背包 ' + movedCount + ' 件' : '');
          if (!items.length) {
            if (movedCount) { needsBagRefresh = true; await refreshWorkbenchActionResults(); }
            if (alive()) actionStatus.textContent = '没有可储藏的装备' + skipped;
            return;
          }
          if (items.length > 1 && !window.confirm('储藏 ' + items.length + ' 件背包装备？' + skipped)) {
            actionStatus.textContent = '';
            return;
          }
          const path = '/api/equipment/storage';
          const writes = [], failures = [];
          let uncertain = '', attempted = 0;
          try {
            for (const item of items) {
              if (!alive()) break;
              actionStatus.textContent = '正在储藏 ' + (attempted + 1) + ' / ' + items.length + ' 件…';
              const body = { equipmentId:item.id };
              const meta = observationMeta(path,'POST',body,key);
              meta.snapshot = item;
              meta.assistantSnapshot = true;
              attempted++;
              let response, payload;
              try {
                response = await fetch(path, {method:'POST', fpoeStashSync:true,
                  headers:{authorization:'Bearer ' + token(), 'Content-Type':'application/json'},
                  body:JSON.stringify(body), signal:AbortSignal.timeout(30000)});
                payload = await response.json();
              } catch {
                uncertain = item.name;
                break;
              }
              if (key !== account || key !== identity()) break;
              if (response.ok && payload?.success === true) {
                writes.push(acceptObservation(meta,payload));
              } else if (response.status < 500 && payload?.success === false) {
                failures.push(item.name + '（' + (payload.message || 'HTTP ' + response.status) + '）');
                if (response.status === 429) break;
              } else {
                uncertain = item.name;
                break;
              }
            }
          } finally {
            await Promise.all(writes);
            if (key === account && key === identity()) {
              if (uncertain) scheduleSync('incremental');
              if (writes.length || uncertain) notifyStorageBatchGame();
            }
          }
          if (!alive()) return;
          if (writes.length || movedCount || uncertain) {
            needsBagRefresh = true;
            await refreshWorkbenchActionResults();
          }
          if (alive()) {
            actionStatus.textContent = '已储藏 ' + writes.length + ' 件' + skipped
              + (failures.length ? ' · 失败 ' + failures.length + ' 件' : '')
              + (uncertain ? ' · 结果待确认 1 件' : '')
              + (attempted < items.length ? ' · 未处理 ' + (items.length - attempted) + ' 件' : '');
            errorLine.textContent = [errorLine.textContent, ...failures, ...(uncertain ? ['请核对「' + uncertain + '」的库存位置'] : [])].filter(Boolean).join('；');
          }
        });
      } finally {
        if (actionStatus.textContent.startsWith('正在')) actionStatus.textContent = '';
        storageBatchBusy = false; updateSelection();
      }
    }
    async function recombineWorkbenchResults(primary, donor) {
      const category = workbenchRecombinationCategory(primary);
      if (!category || category !== workbenchRecombinationCategory(donor)) {
        throw Error('请选择两件同类、未腐化且未镜像的魔法或稀有装备');
      }
      if (!window.confirm('随机重组以下两件装备？底材会被消耗。\nA：' + primary.name + '\nB：' + donor.name)) return;
      assertAlive();
      storageBatchBusy = true; updateSelection();
      try {
        const result = await navigator.locks.request('fpoe-stash-batch:' + key, { ifAvailable:true }, async lease => {
          if (!lease) throw Error('其他游戏标签页有装备操作正在进行');
          assertAlive();
          actionStatus.textContent = '正在重组…';
          return submitWorkbenchRecombination({ equipmentIdA:primary.id, equipmentIdB:donor.id, mode:'unpredictable' }, key);
        });
        if (!alive() || result.status === 'account-changed') return;
        actionStatus.textContent = result.status === 'product' ? '重组产物：' + result.product.name
          : ({ 'no-product':'本次重组未产生装备', unavailable:'重组已执行，产物详情待确认',
            uncertain:'重组结果待确认', rejected:'游戏拒绝了本次重组' })[result.status];
        showWorkbenchRecombinationResult(result);
        if (result.status === 'rejected') return;
        if (result.status === 'uncertain') {
          scheduleSync('full'); notifyStorageBatchGame();
          if (bag?.at) {
            bag = await workbenchBagRecord(key,{ ...bag, stale:true });
            if (alive()) paintInventory();
          }
          checkedResults.clear(); discardResults();
          return;
        }
        nativeMutated = false;
        await refreshWorkbenchActionResults();
      } finally { storageBatchBusy = false; updateSelection(); }
    }
    async function runResultAction(action, rows) {
      assertAlive();
      if (nativeActionActive || storageBatchBusy) return;
      if (!workbenchActionAllowed(action, rows.length) || new Set(rows.map(row => row.item.id)).size !== rows.length) throw Error('请核对选中的装备数量');
      nativeActionActive = true; updateResultActions(); errorLine.textContent = '';
      const label = workbenchActionLabels[action];
      actionStatus.textContent = '正在核对 ' + rows.length + ' 件装备…';
      let isPaused = false;
      try {
        if (action === 'store') { await storeWorkbenchResults(rows); return; }
        const currentRows = await readActionItems(rows);
        const [primary, donor] = currentRows.map(row => row.item);
        if (action === 'recombine' && donor) { await recombineWorkbenchResults(primary, donor); return; }
        if (action === 'vaal' || action === 'destroy') {
          const plan = equipmentBatchPlan(action, currentRows.map(row => row.item));
          const names = plan.items.slice(0,8).map(item => item.name).join('、');
          if (!window.confirm('对已选的 ' + plan.items.length + ' 件执行「' + label + '」？\n' + names
            + (plan.items.length > 8 ? ' 等' : '') + '\n' + plan.confirm + (plan.skipped ? '\n跳过 ' + plan.skipped + ' 件绑定装备。' : ''))) return;
          assertAlive();
          storageBatchBusy = true; updateSelection();
          try {
            const data = await navigator.locks.request('fpoe-stash-batch:' + key, { ifAvailable:true }, async lease => {
              if (!lease) throw Error('其他游戏标签页有批量操作正在进行');
              assertAlive();
              const meta = observationMeta(plan.path,'POST',plan.body,key);
              return submitEquipmentBatch(plan,key,meta);
            });
            if (!alive() || data === undefined) return;
            const summary = storageBatchSummary(plan,data);
            nativeMutated = false;
            await refreshWorkbenchActionResults();
            if (alive()) { actionStatus.textContent = summary; showStorageBatchResult(plan,data); }
          } finally { storageBatchBusy = false; updateSelection(); }
          return;
        }

        const bridge = action === 'sell' ? nativeMenuAction(primary,'sell') : nativeActions(primary);
        workbenchNativeHost = el('div',{className:'sm-wb-native-host'},bridge);
        document.body.append(workbenchNativeHost);
        const lookup = () => [...bridge.querySelectorAll('.sm-item-action')].find(node => {
          const name = node.textContent.replace(/\s+/g,'');
          return name === label || (action === 'sell' && ['出售','上架市集','上架集市','上架交易'].includes(name));
        }) || bridge.querySelector('button[title]:not(.sm-item-action)');
        const target = await waitWorkbenchNative(lookup,life.signal,5500);
        assertAlive();
        if (!target || !target.matches('.sm-item-action')) throw Error(target?.title || '当前装备没有可用的原生「' + label + '」入口');
        if (target.disabled) throw Error('游戏暂时禁用此装备的「' + label + '」');
        const returnButton = button('返回装备筛选台',async () => {
          if (!sessionValid()) {stopWorkbenchNative(); return;}
          if ([...document.querySelectorAll('.ant-modal-wrap,.recombinator-shell')].some(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden' && recombinatorVisible(node))) return;
          stopWorkbenchNative();
          pausedWorkbench = false; nativeActionActive = false;
          d.showModal(); updateResultActions();
          if (needsBagRefresh || nativeMutated) {nativeMutated = false; await refreshWorkbenchActionResults();}
        },{className:'sm-wb-return'});
        workbenchNativeHost.append(returnButton);
        pausedWorkbench = isPaused = true; d.close();
        target.click();
        actionStatus.textContent = '已打开「' + label + '」';
      } catch (error) {
        if (isPaused && sessionValid()) {
          actionStatus.textContent = error.message;
          const shell = [...document.querySelectorAll('.recombinator-shell')].find(recombinatorVisible);
          shell?.prepend(el('p',{className:'sm-wb-native-note',role:'status'},error.message));
          return;
        }
        if (alive()) throw error;
      } finally {
        if (!isPaused) {
          nativeActionActive = false; stopWorkbenchNative();
          if (alive()) {
            if (actionStatus.textContent.startsWith('正在核对')) actionStatus.textContent = '';
            updateResultActions();
          }
        }
      }
    }
    let nativeMutated = false;
    workbenchMutationListener = (meta, payload) => {
      if (!sessionValid() || meta.account !== key || payload?.success !== true || (!nativeActionActive && !pausedWorkbench)) return;
      if (!/^\/api\/(equipment\/|market\/sell)/.test(meta.path)) return;
      nativeMutated = true;
      const touched = [...(meta.equipmentIds || []),...(meta.recombinationIds || [])];
      for (const id of touched) affectedResults.add(id);
      needsBagRefresh ||= !!bag?.at && (meta.path === '/api/equipment/equip' || meta.path === '/api/equipment/recombinate'
        || touched.some(id => bag.items.some(item => item.id === id)));
    };

    function writePresets(next) {
      assertAlive();
      if (next.length > 80) throw Error('最多保存 80 个方案');
      localStorage.setItem(presetsKey, JSON.stringify(next));
      presets = next; drawPresets();
    }
    function drawPresets(value = picked.value) {
      picked.replaceChildren(el('option', { value:'' }, '选择已保存方案'),
        ...presets.map((entry,i) => el('option', { value:String(i) }, entry.name)));
      picked.value = value;
    }
    function discardResults() {
      ++searchVersion; resultRows = []; resultPage = 1; renderedSearch = false; checkedResults.clear();
      resultNote.textContent = '点击筛选查看装备。'; drawResults();
    }
    function loadRule(next) {
      draft = Core.readWorkbenchRule(next);
      errorLine.textContent = ''; paintEditor(); discardResults();
    }
    function paintInventory(progress = '') {
      const fmt = time => new Date(time).toLocaleString('zh-CN', { hour12:false });
      info.textContent = (bag?.at ? '背包 ' + bag.items.length + ' 件 · ' + fmt(bag.at) + (bag.stale ? ' · 待重新同步' : '') : '背包未同步')
        + '　｜　' + (state.syncedAt ? '储藏 ' + state.items.length + ' 件 · ' + fmt(state.syncedAt) : '储藏缓存未就绪')
        + (progress ? '　｜　' + progress : '');
    }
    function readWorkbenchBackpack(signal, progress) {
      return Core.scan((page, abortSignal) => request('/api/character/backpack/' + page + '?pageSize=30', abortSignal),
        signal, progress);
    }
    async function syncBag() {
      await initial;
      assertAlive(); if (bagRun) return;
      const controller = bagRun = new AbortController();
      syncBagButton.disabled = true; cancelBagButton.hidden = false; errorLine.textContent = '';
      try {
        const items = await readWorkbenchBackpack(controller.signal, (_, total, done, pages) => { if (alive()) paintInventory('背包同步 ' + done + '/' + pages + ' 页 · ' + total + ' 件'); });
        assertAlive(); if (controller.signal.aborted) return;
        bag = await workbenchBagRecord(key, { at:Date.now(), items });
        if (alive()) { catalog = null; discardResults(); }
      } catch (e) {
        if (alive() && !controller.signal.aborted) errorLine.textContent = e.message;
      } finally {
        if (bagRun === controller) bagRun = null;
        if (alive()) { syncBagButton.disabled = false; cancelBagButton.hidden = true; paintInventory(); }
      }
    }
    const syncBagButton = button('同步背包', syncBag);
    const cancelBagButton = button('停止同步', () => bagRun?.abort(), {hidden:true});
    const syncStashButton = button('更新储藏缓存', async () => {
      assertAlive(); if (stashBusy) return;
      if (!initialized || syncing) throw Error('储藏缓存正在准备或同步，请稍候');
      stashBusy = true; syncStashButton.disabled = true; paintInventory('正在更新储藏缓存…'); errorLine.textContent = '';
      try {
        await sync('full');
        if (alive() && syncError) errorLine.textContent = notice;
        if (alive()) { catalog = null; discardResults(); }
      } finally {
        stashBusy = false; if (alive()) { syncStashButton.disabled = false; paintInventory(); }
      }
    });
    function bindNumber(label, value, update, extra = {}) {
      return input(value ?? '', { type:'number', step:'any', placeholder:label, 'aria-label':label, ...extra,
        oninput:e => { update(e.target.value); markEdited(); } });
    }
    function markEdited() {
      if (renderedSearch || resultNote.textContent === '正在筛选…') {
        ++searchVersion;
        resultNote.textContent = '条件已修改，点击筛选更新结果。';
      }
    }
    function selector(options, value, label, update) {
      const node = select(options, String(value ?? ''));
      node.setAttribute('aria-label',label);
      node.addEventListener('change', () => { update(node.value); markEdited(); });
      return node;
    }
    const yn = [['','不限'],['yes','是'],['no','否']];
    function paintEditor() {
      const textField = (key, label) => input(draft[key] || '', { placeholder:label, maxLength:160, 'aria-label':label,
        oninput:e => { draft[key] = e.target.value; markEdited(); } });
      const field = (key, label, options) => el('label', {}, el('span', {}, label),
        options ? selector(options,draft[key],label,value => draft[key]=value) : textField(key,label));
      const attributes = el('details', { className:'sm-wb-properties', open:Object.keys(draft.ranges || {}).length > 0 },
        el('summary', {}, '装备数值范围'));
      const rangeGrid = el('div', { className:'sm-wb-ranges' });
      for (const [key,[label]] of Object.entries(Core.workbenchFields)) {
        const values = draft.ranges?.[key] || [];
        const update = (i,value) => { const entry = (draft.ranges ||= {})[key] ||= ['','']; entry[i] = value; };
        rangeGrid.append(el('div', {}, el('span', {}, label), bindNumber(label + '最小', values[0], value => update(0,value), {placeholder:'最小'}),
          bindNumber(label + '最大', values[1], value => update(1,value), {placeholder:'最大'})));
      }
      attributes.append(rangeGrid);
      const conditions = el('div', {className:'sm-wb-groups'});
      (draft.groups || []).forEach((group,index) => conditions.append(drawGroup(group,index)));
      editor.replaceChildren(el('h2', {}, '装备条件'),
        el('div', { className:'sm-wb-fields' },
          field('scope','来源',[['all','背包和储藏'],['bag','仅背包'],['stash','仅储藏']]),
          field('type','装备类型',[['','所有类型'],...Core.types]),
          field('rarity','稀有度',[['','不限'],['1','普通'],['2','魔法'],['3','稀有'],['4','暗金']]),
          field('keyword','装备名称或关键词'), field('base','基底名称'),
          field('corrupted','已腐化',yn), field('copied','已镜像',yn), field('fractured','已破裂',yn),
          field('influence','势力',[['','不限'],['none','无势力'],...['Shaper','Elder','Crusader','Redeemer','Hunter','Warlord','SearingExarch','EaterOfWorlds'].map(id => [id,Core.influenceName(id)])])),
        el('details',{className:'sm-wb-properties',open:!!(draft.seedList||draft.jewelName||draft.ruler||draft.seedMin||draft.seedMax||draft.type==='72057594037927936')},
          el('summary',{},'永恒珠宝 · 名称、统治人、种子'),
          el('div',{className:'sm-wb-fields'},
            el('label',{},'珠宝名称',selector(jewelNames(),draft.jewelName,'珠宝名称',v=>{
              draft.jewelName=v;
              if (!rulersFor(v).some(([id])=>id===draft.ruler)) draft.ruler='';
              paintEditor();
            })),
            field('ruler','统治人',rulersFor(draft.jewelName)),
            field('seedMin','种子下限'),field('seedMax','种子上限')),
          seedEditor(draft.seedList,v=>{draft.seedList=v; markEdited();})), 
        attributes, el('div', {className:'sm-wb-sectionhead'}, el('h2',{},'词缀条件'),
          button('＋ 添加条件组', () => { (draft.groups ||= []).push({mode:'all',rows:[]}); paintEditor(); markEdited(); })),
        conditions);
    }
    function enabledToggle(label, obj, repaint = null) {
      const toggle = input('', { type:'checkbox', checked:!obj.disabled, 'aria-label':label,
        onchange:e => { obj.disabled = !e.target.checked; repaint?.(); markEdited(); } });
      return el('label', {className:'sm-wb-toggle'}, toggle, el('span', {}, label));
    }
    function drawGroup(group,index) {
      const rows = group.rows ||= [];
      const heading = el('div', {className:'sm-wb-actions sm-wb-grouphead'},
        enabledToggle('启用组', group),
        selector(Core.workbenchModes,group.mode,'条件组类型',mode => { group.mode = mode; delete group.minimum; delete group.maximum; paintEditor(); }),
        button('删除组', () => { draft.groups.splice(index,1); paintEditor(); markEdited(); }));
      if (['count','weight'].includes(group.mode)) {
        heading.append(bindNumber('组最小',group.minimum,value => group.minimum = value),
          bindNumber('组最大',group.maximum,value => group.maximum = value));
      }
      const box = el('section', {className:'sm-wb-group'}, heading);
      if (group.mode === 'if') box.append(el('p',{className:'sm-wb-note'},'第一条启用条件是触发项，触发后须同时满足其余启用条件。'));
      if (group.mode === 'weight') box.append(el('p',{className:'sm-wb-note'},'符合各行限制的属性数值乘权重后求和，缺失项计 0。'));
      rows.forEach((row,i) => {
        const redraw = () => { paintEditor(); markEdited(); };
        const label = row.label || (row.magic ? '属性 #' + row.magic : '搜索并选择属性');
        const option = button(label, () => pickWorkbenchStat(() => {
          catalog ||= initial.then(() => workbenchCatalog(bag?.items, life.signal)).catch(error => { catalog = null; throw error; });
          return catalog;
        }, entry => {
          for (const field of ['magic','ids','label','affix','min','max','parameter','tier','weight']) delete row[field];
          row.label = entry.label;
          if (entry.magic) row.magic = entry.magic;
          if (entry.ids) { row.ids = [...entry.ids]; row.source = 'prefix'; }
          redraw();
        }), {className:'sm-wb-stat', title:label});
        const source = selector(Core.workbenchSources,row.source,'词缀来源',value => row.source = value);
        const affixName = input(row.affix || '', { placeholder:'词缀名或 ID', maxLength:160, 'aria-label':'词缀名或 ID',
          oninput:e => { row.affix = e.target.value; markEdited(); } });
        const rowTop = el('div', { className:'sm-wb-rowtop' }, enabledToggle('启用',row), option, source,
          bindNumber('最高 T',row.tier,value => row.tier = value,{min:1,step:1,disabled:!!row.ids?.length}),
          button('移除',() => { rows.splice(i,1); redraw(); }));
        const extra = el('div', {className:'sm-wb-actions sm-wb-rowextra'}, affixName);
        if (row.magic) extra.append(
          selector([['1','第 1 个数值'],['2','第 2 个数值'],['3','第 3 个数值'],['avg','前两数值平均']],row.parameter || '1','取值位置',value => row.parameter = value),
          bindNumber('属性最小',row.min,value => row.min = value), bindNumber('属性最大',row.max,value => row.max = value));
        if (group.mode === 'weight') extra.append(bindNumber('权重',row.weight,value => row.weight = value,{placeholder:'权重（默认 1）'}));
        box.append(el('div',{className:'sm-wb-row'},rowTop,extra));
      });
      box.append(button('＋ 添加词缀', () => { rows.push({}); paintEditor(); markEdited(); }));
      return box;
    }

    function drawResults() {
      updateResultActions();
      if (!renderedSearch) { resultList.replaceChildren(); pager.replaceChildren(); return; }
      const order = sort.value;
      const metric = item => order === 'level' ? Number(item.itemLevel || 0) : Core.dps(item)?.[order] || 0;
      const rows = order === 'source' ? resultRows : resultRows.slice().sort((a,b) => metric(b.item)-metric(a.item));
      const size = 25, pages = Math.max(1,Math.ceil(rows.length/size));
      resultList.replaceChildren(...rows.slice((resultPage-1)*size,resultPage*size).map(row => {
        const {item,source} = row;
        const stats = Core.dps(item);
        const description = [source === 'bag' ? '背包' : '储藏', Core.jewelLabel(item), item.baseName, '物等 ' + (item.itemLevel ?? '—'),
          stats?.elemental > 0 ? '元素 DPS ' + stats.elemental.toFixed(1) : ''].filter(Boolean).join(' · ');
        const entries = Core.affixes(item);
        const hits = [...new Set((searchedRule?.groups || []).filter(group => !group.disabled && group.mode !== 'not')
          .flatMap(group => group.rows.filter(row => !row.disabled && Core.workbenchRow(entries,row).length))
          .map(row => row.label || row.affix || '属性 #' + row.magic))];
        const mods = Core.displayAffixes(item).flatMap(affix => Object.entries(affix.magics).map(([id,values]) =>
          el('li', {}, [Core.affixLabel(affix),magicLine(id,values,item)].filter(Boolean).join(' '))));
        const check = input('', {type:'checkbox',checked:checkedResults.has(resultKey(row)), 'aria-label':'选择 ' + item.name,
          onchange:event => {
            if (event.target.checked) checkedResults.set(resultKey(row),row); else checkedResults.delete(resultKey(row));
            updateResultActions();
          }});
        const rowActions = el('div',{className:'sm-wb-actions sm-wb-rowactions'},...Object.entries(workbenchActionLabels)
          .filter(([id]) => id !== 'store' || source === 'bag')
          .map(([id,label]) => button(label, () => runResultAction(id,[row]), {title:'仅操作这件装备'})));
        return el('div',{className:'sm-wb-selectrow'},check,
          el('details', {className:'sm-wb-item'}, el('summary',{},el('strong',{className:'sm-wb-rarity-' + item.rarity},item.name || item.baseName || '装备'),el('small',{},description)),
            el('div',{className:'sm-wb-itemdetail'},rowActions,hits.length ? el('p',{className:'sm-wb-note'},'命中 ' + hits.join('、')) : null, el('ul',{},mods), el('small',{},'装备 ID ' + item.id))));
      }));
      pager.replaceChildren(button('上一页',() => {resultPage--;drawResults();},{disabled:resultPage<=1}),
        String(resultPage) + ' / ' + pages, button('下一页',() => {resultPage++;drawResults();},{disabled:resultPage>=pages}));
    }
    async function performSearch() {
      assertAlive(); await initial; assertAlive();
      const rule = Core.readWorkbenchRule(draft), matches = Core.createWorkbenchMatcher(rule), run = ++searchVersion;
      checkedResults.clear(); renderedSearch = false; drawResults(); errorLine.textContent = ''; resultNote.textContent = '正在筛选…';
      const bagItems = bag?.items || [], stashItems = state.items;
      const bagIds = new Set(bagItems.map(item => item.id)), stashRevision = Core.itemsRevision(stashItems);
      const bagNewer = (bag?.at || 0) >= (state.syncedAt || 0);
      const both = rule.scope !== 'stash' && rule.scope !== 'bag';
      const selectedSources = [];
      if (rule.scope !== 'stash') selectedSources.push(['bag',bagItems]);
      if (rule.scope !== 'bag') selectedSources.push(['stash',stashItems]);
      const rows = [];
      for (const [source,items] of selectedSources) {
        for (let i=0;i<items.length;i++) {
          if (!alive() || run !== searchVersion) return;
          const item = items[i];
          const duplicate = both && (source === 'stash' ? bagNewer && bagIds.has(item.id)
            : !bagNewer && Core.findItem(stashItems,item.id));
          if (!duplicate && matches(item,source)) rows.push({ item,source });
          if (i % 320 === 319) await workbenchYield();
        }
      }
      if (!alive() || run !== searchVersion) return;
      if (rule.scope !== 'bag' && (state.items !== stashItems || Core.itemsRevision(stashItems) !== stashRevision)) {
        resultNote.textContent = '筛选期间储藏缓存已更新，请重新筛选。'; return;
      }
      const count = rows.filter(row => row.source === 'bag').length;
      const missing = [];
      if (rule.scope !== 'stash' && (!bag?.at || bag.stale)) missing.push(bag?.stale ? '背包缓存待重新同步' : '背包未同步');
      if (rule.scope !== 'bag' && !state.syncedAt) missing.push('储藏缓存未就绪');
      if (rule.scope !== 'bag' && stashItems.some(item => item.localSnapshotMissing)) missing.push('储藏部分装备资料待补全');
      resultRows = rows; resultPage = 1; renderedSearch = true; searchedRule = rule;
      resultNote.textContent = rows.length + ' 件命中 · 背包 ' + count + ' · 储藏 ' + (rows.length-count)
        + (missing.length ? ' ｜ ' + missing.join('、') : '');
      drawResults();
    }

    function importPresets(payload) {
      assertAlive();
      if (payload?.format !== 'idlepoe-equipment-workbench' || payload.version !== 1 || !Array.isArray(payload.plans) || !payload.plans.length || payload.plans.length > 80) throw Error('请选择筛选台导出的方案文件');
      const incoming = payload.plans.map(entry => {
        const name = typeof entry?.name === 'string' ? entry.name.trim() : '';
        if (!name || name.length > 60) throw Error('方案名称无效');
        return {name,rule:Core.readWorkbenchRule(entry.rule)};
      });
      const next = new Map(presets.map(entry => [entry.name,entry]));
      for (const entry of incoming) {
        let name = entry.name;
        for (let n=2;next.has(name);n++) name = entry.name.slice(0,50) + ' (' + n + ')';
        next.set(name,{...entry,name});
      }
      writePresets([...next.values()]);
      errorLine.textContent = ''; loadRule(incoming[0].rule); saveName.value = incoming[0].name;
    }
    chooseFile.addEventListener('change',safe(async () => {
      const file = chooseFile.files?.[0]; chooseFile.value = '';
      if (!file) return;
      if (file.size > 2_000_000) throw Error('方案文件过大');
      importPresets(JSON.parse(await file.text()));
    }));
    const toolbar = el('div',{className:'sm-wb-actions sm-wb-setup'},picked,
      button('套用方案',() => { if (picked.value !== '') {const entry = presets[Number(picked.value)]; loadRule(entry.rule); saveName.value = entry.name;} }),
      button('元素弓 T3 示例',() => {saveName.value = '元素弓 T3 · 命中 1～2 项'; loadRule(Core.elementalBowRule());}),
      button('导入',() => chooseFile.click()),
      button('导出方案',() => {
        const plans = presets.length ? presets : [{ name:saveName.value.trim() || '未命名方案', rule:Core.readWorkbenchRule(draft) }];
        const url = URL.createObjectURL(new Blob([JSON.stringify({ format:'idlepoe-equipment-workbench', version:1, plans },null,2)],{type:'application/json'}));
        const link = el('a',{href:url,download:'IdlePOE-filter-plans.json'}); link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
      }),
      chooseFile);
    const footer = el('div',{className:'sm-wb-actions sm-wb-footer'},
      button('筛选装备',performSearch,{className:'sm-wb-primary'}),
      button('清空条件',() => {saveName.value='';loadRule({scope:'all'});}),
      saveName, button('保存方案',() => {
        const name = saveName.value.trim();
        if (!name) throw Error('请填写方案名称');
        const next = [...presets], entry = {name,rule:Core.readWorkbenchRule(draft)};
        const index = next.findIndex(plan => plan.name === name);
        if (index < 0) next.push(entry); else next[index] = entry;
        writePresets(next); picked.value = String(index < 0 ? next.length-1 : index); errorLine.textContent = '';
      }),
      button('删除所选方案',() => {
        if (picked.value === '') return;
        const index = Number(picked.value);
        if (confirm('删除方案「' + presets[index].name + '」？')) {writePresets(presets.filter((_,i) => i !== index)); picked.value='';}
      }));
    results.append(el('div',{className:'sm-wb-sectionhead'},resultTitle,sort),resultNote,actionBar,actionStatus,resultList,pager);
    body.append(el('div',{className:'sm-wb-actions'},syncBagButton,cancelBagButton,syncStashButton),info,toolbar,
      el('div',{className:'sm-wb-layout'},el('section',{className:'sm-wb-form'},editor,footer),results));
    drawPresets(); paintInventory(); paintEditor(); discardResults();
    loadFormatters().then(() => { if (alive() && renderedSearch) drawResults(); }).catch(() => {});
  }

  function detail(item) {
    const { body } = dialog(item.name || '装备详情');
    body.append(el('p', {}, `基底：${item.baseName || '—'}　物等：${item.itemLevel ?? '—'}　品质：${item.quality || 0}%`), el('p', {}, baseLines(item).join(' · ')), el('p', {}, '装备 ID：' + item.id));
    for (const a of Core.displayAffixes(item)) body.append(el('section', { className: 'sm-detail-affix' + (a.isLocked ? ' sm-fractured-affix' : '') + (a.isCrafted ? ' sm-crafted-affix' : '') + (a.source === 'corrupted' ? ' sm-corrupted-affix' : '') }, el('strong', {}, `${{ explicit: '外延', fixed: '基底 / 固有', corrupted: '腐化', enchant: '附魔', prefix: '前缀', suffix: '后缀' }[a.source]} ${a.name || ''}${['prefix', 'suffix'].includes(a.source) && affixTier(a) ? ' · ' + affixTier(a) : ''}`), Object.entries(a.magics || {}).map(([k, v]) => el('div', {}, magicContent(k, v, item)))));
    const raw = el('details', {}, el('summary', {}, '完整缓存数据'), el('pre', {}, JSON.stringify(item, null, 2))); body.append(raw);
    const target = select([['other', '未分类'], ...state.tabs.map(t => [t.id, tabName(t.id)])], state.assignments[item.id] || 'other');
    body.append(el('div', { className: 'sm-tools' }, target, button('移动到此页', () => move([item.id], target.value))));
  }
  function editTab(tab, parent = null) {
    if (['all', 'other'].includes(tab?.id) || ['all', 'other'].includes(parent)) return;
    const { d, body } = dialog(tab ? '修改分页' : '新建分页');
    let newRule = null;
    const name = input(tab?.name || '', { maxLength: 32, required: true }), color = input(tab?.color || '#b89b62', { type: 'color' });
    let priorityEdited = false;
    const priority = priorityInput(Core.nextPriority(state.tabs, parent), { type: 'number', step: 'any', required: true, 'aria-label': '新分页优先级', title: '按所属分组建议，数字越小越先匹配；可手动修改', oninput: () => { priorityEdited = true; } });
    body.append(el('label', {}, '名称', name), el('label', {}, '颜色', color));
    if (!tab) {
      const parents = select([['', '无（一级分页）'], ...state.tabs.filter(t => !['all', 'other'].includes(t.id) && tabTree().path(t.id).length < 5).map(t => [t.id, tabName(t.id)])], parent || '');
      parents.setAttribute('aria-label', '新分页所属分组');
      const level = el('span', { className: 'sm-meta', role: 'status', 'aria-label': '新分页层级' });
      const updateLevel = () => { parent = parents.value || null; level.textContent = '第 ' + (parent ? tabTree().path(parent).length + 1 : 1) + ' 级'; if (!priorityEdited) priority.value = Core.nextPriority(state.tabs, parent); };
      parents.onchange = updateLevel; updateLevel();
      body.append(el('label', {}, '所属分组', parents), el('label', {}, '优先级', priority), level);
      const updateRule = rule => {
        newRule = clone(rule);
        ruleButton.classList.toggle('active', !!newRule);
        ruleButton.title = newRule ? '编辑入库规则（已设置，创建后自动入库）' : '设置入库规则';
        ruleButton.setAttribute('aria-pressed', String(!!newRule));
      };
      const ruleButton = icon('⚑', '设置入库规则', () => editFilter(newRule || Core.defaultTabRule(state.tabs, parent, name.value), updateRule, newRule ? () => updateRule(null) : null), { 'aria-label': '新分页入库规则', 'aria-pressed': 'false' });
      body.append(ruleButton);
    }
    const feedback = el('div', { className: 'sm-tab-save-status', role: 'status', 'aria-live': 'polite' });
    const report = (message, failed = false) => {
      feedback.textContent = message; feedback.style.color = failed ? '#ef9a89' : '';
      feedback.setAttribute('role', failed ? 'alert' : 'status');
    };
    const save = button('保存', async () => {
      if (save.disabled) return;
      if (!name.value.trim()) { report('未保存：请填写分页名称。', true); name.focus(); return; }
      save.disabled = true; save.textContent = '正在保存…'; report('正在保存分页，请稍候…');
      const pending = setTimeout(() => report('保存尚未完成，正在等待本地仓库读写，请勿重复提交。'), 3000);
      try {
        await changeMetadata(next => {
          if (tab) { const found = next.tabs.find(t => t.id === tab.id); if (!found) throw Error('分页已删除'); Object.assign(found, { name: name.value.trim(), color: color.value }); }
          else {
            if (parent && !next.tabs.some(t => t.id === parent)) throw Error('所属分组已删除，请重新选择');
            if (parent && Core.tabPath(next.tabs, parent).length >= 5) throw Error('Tab 最多五级');
            const id = crypto.randomUUID();
            const chosenPriority = priority.value === '' ? NaN : Number(priority.value);
            Core.validatePriority(next.tabs, id, chosenPriority);
            next.tabs.push({ id, name: name.value.trim(), color: color.value, parent, priority: chosenPriority, enabled: !!newRule, rule: clone(newRule) });
            Core.routeNewTab(next, id);
            current = id; page = 1; selected.clear();
          }
        }, { readItems: !tab && !!newRule });
        d.close();
      } catch (error) {
        report('未保存：' + (error?.message || String(error)), true);
        feedback.scrollIntoView?.({ block: 'nearest' });
      } finally {
        clearTimeout(pending); save.disabled = false; save.textContent = '保存';
      }
    });
    body.append(save, feedback);
  }
  function manage(focusId = null) {
    if (typeof focusId !== 'string') focusId = null;
    const { d, body } = dialog('Tab 管理');
    let index = 1, size = 10, query = '', locate = !!focusId;
    let sortMode = ['priority', 'level', 'created'].includes(state.manageSort) ? state.manageSort : 'priority';
    const drafts = new Map();
    const pending = new Set(), failures = new Map();
    const persistField = (id, key, value) => {
      const fieldKey = id + ':' + key;
      if (state.tabs.find(t => t.id === id)?.[key] === value && !failures.has(fieldKey)) return Promise.resolve();
      const task = change(next => {
        const tab = next.tabs.find(t => t.id === id); if (!tab) throw Error('Tab 已删除');
        if (key === 'name' && !value.trim()) throw Error('名称不能为空');
        if (key === 'priority') Core.validatePriority(next.tabs, id, value);
        if (key === 'parent') Core.moveTab(next, id, value);
        else tab[key] = key === 'name' ? value.trim() : value;
      });
      pending.add(task);
      task.then(() => { pending.delete(task); failures.delete(fieldKey); const error = d.querySelector('.sm-dialog-error'); if (error && !failures.size) error.textContent = ''; }, e => { pending.delete(task); failures.set(fieldKey, e.message); });
      return task;
    };
    d.querySelector('.sm-head button').addEventListener('click', async e => {
      e.preventDefault(); e.stopImmediatePropagation();
      if (d.contains(document.activeElement)) document.activeElement.blur();
      try { await Promise.all([...pending]); } catch { return; }
      if (failures.size) { d.querySelector('.sm-dialog-error').textContent = [...failures.values()].join('；'); return; }
      d.close();
    }, true);
    d.addEventListener('cancel', e => { e.preventDefault(); d.querySelector('.sm-head button').click(); });
    const draft = tab => { if (!drafts.has(tab.id)) drafts.set(tab.id, clone(tab)); return drafts.get(tab.id); };
    const search = input('', { type: 'search', placeholder: '搜索 Tab…', 'aria-label': '搜索 Tab' });
    const capacity = select([[10, '10 / 页'], [20, '20 / 页'], [50, '50 / 页']], 10);
    capacity.setAttribute('aria-label', '管理每页数量');
    const ordering = select([['priority', '按优先级'], ['level', '按 Tab 等级'], ['created', '按创建顺序']], sortMode);
    ordering.setAttribute('aria-label', '管理排序');
    ordering.onchange = safe(async () => { sortMode = ordering.value; index = 1; locate = false; await change(next => { next.manageSort = sortMode; }); draw(); });
    search.oninput = () => { query = search.value.trim().toLowerCase(); index = 1; draw(); };
    capacity.onchange = () => { size = Number(capacity.value); index = 1; draw(); };
    const list = el('div'), pager = el('div', { className: 'sm-pagination' });
    body.append(el('div', { className: 'sm-tools' }, search, capacity, ordering, icon('+', '新建 Tab', () => { editTab(); const child = [...document.querySelectorAll('.sm-dialog')].at(-1); child.addEventListener('close', draw, { once: true }); }), icon('?', '优先级越小越先入库；所有自定义 Tab 的优先级必须唯一，冲突时提示且不能保存。排序独立于入库优先级。输入框失焦保存，下拉框、颜色和开关选择后保存。所有、未分类为固定页。', () => {})), list, pager);
    function draw() {
      list.replaceChildren(); pager.replaceChildren();
      const tabs = Core.sortTabs(state.tabs, sortMode).filter(t => !['all', 'other'].includes(t.id) && (!query || tabName(t.id).toLowerCase().includes(query)));
      if (locate) { index = Math.floor(Math.max(0, tabs.findIndex(t => t.id === focusId)) / size) + 1; locate = false; }
      const pages = Math.max(1, Math.ceil(tabs.length / size)); index = Math.min(index, pages);
      for (const tab of tabs.slice((index - 1) * size, index * size)) {
        const value = draft(tab);
        const saveRule = async rule => {
          await change(next => {
            const target = next.tabs.find(t => t.id === tab.id);
            if (!target) throw Error('Tab 已删除');
            target.rule = clone(rule); target.enabled = !!rule;
          });
          value.rule = clone(rule); value.enabled = !!rule; draw();
        };
        const name = input(value.name, { maxLength: 32, 'aria-label': 'Tab 名称', oninput: e => value.name = e.target.value, onblur: safe(() => persistField(tab.id, 'name', value.name)) });
        const color = input(value.color, { type: 'color', 'aria-label': 'Tab 颜色', onchange: safe(e => { value.color = e.target.value; return persistField(tab.id, 'color', value.color); }) });
        const parent = select([['', '一级 Tab'], ...state.tabs.filter(t => { try { Core.validateTabs(state.tabs.map(p => p.id === tab.id ? { ...p, parent: t.id } : p)); return t.id !== tab.id; } catch { return false; } }).map(t => [t.id, tabName(t.id)])], value.parent || '');
        parent.setAttribute('aria-label', '所属分组'); parent.onchange = safe(() => { value.parent = parent.value || null; return persistField(tab.id, 'parent', value.parent); });
        const priority = priorityInput(value.priority, { type: 'number', step: 'any', 'aria-label': '入库优先级', oninput: e => value.priority = e.target.value === '' ? NaN : Number(e.target.value), onblur: safe(() => persistField(tab.id, 'priority', value.priority)) });
        const enabled = input('', { type: 'checkbox', checked: !!value.rule && value.enabled, 'aria-label': '自动入库', title: '选择后立即保存；无规则时打开规则设置', onchange: safe(e => {
          if (!e.target.checked || value.rule) { value.enabled = e.target.checked; return persistField(tab.id, 'enabled', value.enabled); }
          e.target.checked = false;
          editFilter(Core.defaultTabRule(state.tabs, value.parent, value.name), saveRule);
        }) });
        list.append(el('div', { className: 'sm-rule-row sm-manage-row', 'data-manage-tab': tab.id, style: tab.id === focusId ? { outline: '1px solid var(--sm-accent)' } : {} },
          icon('+', '新建子 Tab', () => { editTab(null, tab.id); const child = [...document.querySelectorAll('.sm-dialog')].at(-1); child.addEventListener('close', draw, { once: true }); }, { disabled: tabTree().path(tab.id).length >= 5 }),
          color, name, parent, el('label', {}, '优先级', priority), el('label', {}, '自动', enabled),
          icon('⚑', value.rule ? '编辑入库规则' : '设置入库规则', () => editFilter(value.rule || Core.defaultTabRule(state.tabs, value.parent, value.name), saveRule, value.rule ? () => saveRule(null) : null)),
          icon('×', '删除 Tab 及子页', async () => { if (!confirm('删除“' + tab.name + '”及其子页？装备会归入未分类。')) return; await change(next => { const ids = new Set(Core.descendants(next.tabs, tab.id)); next.tabs = next.tabs.filter(t => !ids.has(t.id)); for (const [id, target] of Object.entries(next.assignments)) if (ids.has(target)) next.assignments[id] = 'other'; if (ids.has(current.startsWith('other:') ? current.slice(6) : current)) current = 'other'; }); drafts.delete(tab.id); draw(); })
        ));
      }
      if (!tabs.length) list.append(el('div', { className: 'sm-meta' }, '暂无 Tab'));
      pager.append(icon('‹', '上一页', () => { index--; draw(); }, { disabled: index <= 1 }), index + ' / ' + pages + ' · ' + tabs.length, icon('›', '下一页', () => { index++; draw(); }, { disabled: index >= pages }));
    }
    draw();
    if (focusId) {
      const focused = list.querySelector('[data-manage-tab="' + CSS.escape(focusId) + '"]');
      focused?.querySelector('input[aria-label="Tab 名称"]')?.focus();
      focused?.scrollIntoView({ block: 'nearest' });
    }
    const routingStatus = el('span', { className: 'sm-meta', role: 'status' });
    const initialScope = current.startsWith('other:') ? current.slice(6) : current;
    const routingScope = select([['all', '全部库存'], ['other', '未分类'], ...state.tabs.map(t => [t.id, tabName(t.id)])], ['all', 'other'].includes(initialScope) || state.tabs.some(t => t.id === initialScope) ? initialScope : 'all');
    routingScope.setAttribute('aria-label', '入库作用范围');
    routingScope.title = '仅处理所选 Tab 分支内装备，不跨其他分支；跳过所选组及祖先规则，从子组逐层判断。自动入库只处理该层其他，重新入库包含子 Tab。';
    let routingBusy = false;
    const routeItems = async (onlyUnclassified = false) => {
      if (routingBusy) return;
      routingBusy = true; routingScope.disabled = true;
      try {
      let result;
      const scope = routingScope.value;
      routingStatus.textContent = '正在入库…';
      await change(async next => { result = await Core.rerouteAsync(next, { onlyUnclassified, scope }, async progress => { routingStatus.textContent = `正在入库 ${progress.processed} / ${progress.total}`; await (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0))); }); });
      routingStatus.textContent = `匹配 ${result.matched} · 移动 ${result.moved}`;
      draw();
      } finally { routingBusy = false; routingScope.disabled = false; }
    };
    const rerouteTitle = '按已保存且启用的规则、优先级重新分配所选范围内的装备（含子 Tab、已入库和手动分组）；指定组时跳过该组及祖先规则，仅逐层匹配子组，未匹配留在该组；全部范围仍校验完整父子规则，未匹配退回未分类。数据不完整的装备保留原位。修改自动保存。不会查询服务器。';
    body.prepend(el('div', { className: 'sm-tools' }, el('label', {}, '作用范围 ', routingScope), button('↻ 自动入库', () => routeItems(true), { title: '全部范围仅归类未分类；指定 Tab 时仅归类该层其他中的装备，保留已进入子 Tab 的位置。' }), button('重新入库', () => routeItems(false), { title: rerouteTitle }), button('归类未分类', () => routeItems(true)), button('默认配置', () => {
      const picker = dialog('默认配置');
      picker.body.append(el('p', {}, '其他暗金：按武器、防具、饰品、珠宝和药水分类。添加缺少的分类，并将整棵其他暗金分类排在已有规则之后；保留现有条件及装备位置。'), button('添加其他暗金', async () => {
        let root;
        await change(next => { root = Core.installDefaultPreset(next); });
        picker.d.close(); d.close(); manage(root);
      }));
    }), button('导出备份', backup), button('导入备份', () => { restore(); }), routingStatus));
  }
  function multiSelect(options, value, label, onChange) {
    const selected = new Set((Array.isArray(value) ? value : value === '' || value == null ? [] : [value]).map(String));
    const available = options.filter(([v]) => v !== '').map(([v, text]) => [String(v), text]);
    if (!selected.size) available.forEach(([v]) => selected.add(v));
    for (const v of selected) if (!available.some(([id]) => id === v)) available.push([v, v]);
    const summary = el('summary', { 'aria-label': label }), menu = el('div', { className: 'sm-multi-options' });
    const control = el('details', { className: 'sm-multi' }, summary, menu);
    const toggleAll = button('全选', () => {
      if (selected.size === available.length) selected.clear(); else available.forEach(([v]) => selected.add(v));
      menu.querySelectorAll('input[type=checkbox]').forEach((checkbox, index) => { checkbox.checked = selected.has(available[index][0]); });
      update(); onChange?.([...selected]);
    }, { className: 'sm-multi-toggle', title: '点击全选；已全选时点击全不选' });
    menu.append(toggleAll);
    const update = () => { summary.textContent = selected.size === available.length ? '已全选' : available.filter(([v]) => selected.has(v)).map(([, text]) => text).join('、') || '请选择'; toggleAll.textContent = selected.size === available.length ? '全不选' : '全选'; toggleAll.setAttribute('aria-pressed', String(selected.size === available.length)); };
    for (const [v, text] of available) menu.append(el('label', {}, input('', { type: 'checkbox', checked: selected.has(v), onchange: e => { if (e.target.checked) selected.add(v); else selected.delete(v); update(); onChange?.([...selected]); } }), text));
    Object.defineProperty(control, 'value', { get: () => [...selected] }); update(); return control;
  }
  async function inventoryStats(items, signal, stats = new Map()) {
    for (let i = 0; i < items.length && !signal.aborted; i++) {
      for (const affix of Core.affixes(items[i])) {
        for (const [id, value] of Object.entries(affix.magics || {})) {
          if (!/^[1-9]\d*$/.test(id) || stats.has(id)) continue;
          stats.set(id, { id, values: [].concat(value), name: affix.name || '' });
        }
      }
      if (i % 200 === 199) await new Promise(resolve => setTimeout(resolve, 0));
    }
    return stats;
  }
  function chooseFilterStat(lookup, onChoose, includeBackpack) {
    const { d, body } = dialog('选择词缀属性');
    const search = input('', { type: 'search', placeholder: '例如：闪电伤害、最大生命', 'aria-label': '搜索词缀属性' });
    const results = el('div', { className: 'sm-stat-results' });
    const status = el('p', { role: 'status', className: 'sm-meta' }, '正在读取库存属性…');
    let entries = [];
    const choose = stat => { d.close(); onChoose(stat); };
    function draw() {
      const terms = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const validId = /^[1-9]\d*$/.test(search.value.trim());
      const matches = entries.filter(({ text }) => terms.every(term => text.includes(term)));
      results.replaceChildren(...matches.slice(0, 35).map(stat => button(stat.label + ' · #' + stat.id, () => choose(stat))));
      if (validId && !matches.some(stat => stat.id === search.value.trim())) {
        results.prepend(button('使用属性 #' + search.value.trim(), () => choose({ id: search.value.trim() })));
      }
      if (entries.length) status.textContent = matches.length > 35 ? '匹配 ' + matches.length + ' 项，继续输入可缩小范围。' : '匹配 ' + matches.length + ' 项';
    }
    search.addEventListener('input', draw);
    body.append(search, el('p', { className: 'sm-meta' }, (includeBackpack ? '属性来自当前背包页和已同步的储藏装备。' : '属性来自已同步的储藏装备。') + '列表里的数值是装备示例，可直接输入已知的 IdlePOE 属性编号。'), status, results);
    search.focus();
    lookup().then(stats => {
      if (!d.isConnected || !d.open) return;
      entries = Array.from(stats.values(), stat => {
        const rendered = magicLine(stat.id, stat.values);
        const label = stat.name && rendered.startsWith('属性 #') ? stat.name + ' · ' + rendered : rendered;
        return { ...stat, label, text: (label + ' ' + stat.name + ' ' + stat.id).toLowerCase() };
      }).sort((a, b) => a.label.localeCompare(b.label, 'zh'));
      if (!entries.length) status.textContent = '当前没有缓存到属性。';
      draw();
    }).catch(() => { if (d.isConnected) status.textContent = '未能读取库存属性，可输入已知属性编号。'; });
  }
  function seedEditor(value, change, fields) {
    const note=el('small',{'aria-live':'polite'});
    const area=el('textarea',{value:value || '',rows:3,'aria-label':'种子列表（任一匹配）',
      placeholder:'粘贴整列数字，或用空格、逗号分隔',
      style:{width:'100%',boxSizing:'border-box',background:'#151914',color:'#eee',resize:'vertical'}});
    if (fields) fields.seedList=area;
    function refresh(){
      try { const count=Core.seedSet(area.value)?.size;
        note.textContent=count ? '去重后 '+count+' 个种子，匹配任一。已填的上下限也会生效。' : '留空不限。';
      } catch(e){note.textContent=e.message;}
    }
    area.addEventListener('input',()=>{refresh(); change?.(area.value);});
    refresh();
    return el('label',{style:{display:'block',gridColumn:'1 / -1'}},'种子列表（任一匹配）',area,note);
  }
  function jewelNames() { return [['','不限'],['*','全部永恒珠宝'],...Object.keys(Core.dynasties).map(n=>[n,n])]; }
  function rulersFor(name) { return [['','不限'],...(Core.dynasties[name] || Object.values(Core.dynasties).flat()).map(n=>[n,n])]; }
  function editFilter(original, save, removeRule = null, readBackpackItems = null) {
    const f = clone(original), { d, body } = dialog('高级筛选 / 入库条件');
    const scan = new AbortController();
    let statLookup;
    const lookup = () => statLookup ||= Promise.all([
      (async () => {
        const extra = readBackpackItems ? await readBackpackItems() : [];
        const stats = await inventoryStats(extra, scan.signal);
        return inventoryStats(state.items, scan.signal, stats);
      })(), loadFormatters()
    ]).then(([stats]) => stats);
    d.addEventListener('close', () => scan.abort(), { once: true });
    if (f.type != null && f.type !== '') f.type = (Array.isArray(f.type) ? f.type : [f.type]).map(v => String(v) === '2017823749294482432' ? Core.types.find(t => t[1] === '所有防具')[0] : v);
    const fields = {}, form = el('div', { className: 'sm-fields' });
    function field(key, label, options, props = {}) { const e = ['jewelName','ruler'].includes(key) ? select(options,f[key] || '') : options ? multiSelect(options, f[key], label) : input(f[key] ?? '', props); e.setAttribute('aria-label', label); fields[key] = e; form.append(el('div', { className: 'sm-field' }, el('span', {}, label), e)); }
    field('keyword', '关键词'); field('base', '基底名称');
    field('jewelName','永恒珠宝',jewelNames()); field('ruler','统治人',rulersFor());
    field('seedMin','种子下限'); field('seedMax','种子上限');
    form.append(seedEditor(f.seedList,null,fields));
    field('rarity', '稀有度', [['', '全部'], ['1', '普通'], ['2', '魔法'], ['3', '稀有'], ['4', '暗金']]);
    field('type', '装备类型', [['', '全部'], ...Core.types]);
    field('corrupted', '腐化状态', [['', '全部'], ['yes', '已腐化'], ['no', '未腐化']]);
    field('fractured', '破裂状态', [['', '全部'], ['yes', '已破裂'], ['no', '未破裂']]);
    field('copied', '复制状态', [['', '全部'], ['yes', '已复制'], ['no', '未复制']]);
    field('influence', '势力', [['none', '无势力'], ...[...new Set(['Shaper', 'Elder', 'Crusader', 'Redeemer', 'Hunter', 'Warlord', ...state.items.flatMap(i => i.influences || [])])].map(v => [v, Core.influenceName(v)])]);
    for (const [key, label] of [['levelMin', '最低物等'], ['qualityMin', '最低品质'], ['sockets', '最少孔数'], ['links', '最少连孔']]) field(key, label, null, { type: 'number', min: 0 });
    body.append(form, el('p', {}, '各组同时生效。最高 T 填 3 表示 T1～T3。属性有两段数值时，第 1 个是前面的数值，第 2 个是后面的数值。'));
    const groups = clone(f.groups || []), groupsBox = el('div');
    const modes = [['all', '全部满足'], ['count', '命中数量'], ['not', '排除任一']];
    body.append(groupsBox);
    function numberField(model, key, label, props = {}) {
      return input(model[key] ?? '', { type: 'number', step: 'any', placeholder: label, 'aria-label': label, ...props,
        oninput: e => model[key] = e.target.value });
    }
    function drawGroups() {
      groupsBox.replaceChildren();
      groups.forEach((group, gi) => {
        const legacy = !group.mode || group.mode === 'legacy';
        const options = legacy ? [...modes, ['legacy', '旧式包含 / 排除']] : modes;
        const mode = select(options, group.mode || 'legacy');
        mode.setAttribute('aria-label', '词缀条件组类型');
        mode.addEventListener('change', () => {
          group.mode = mode.value;
          group.minimum = 1;
          delete group.maximum;
          for (const c of group.conditions) delete c.exclude;
          drawGroups();
        });
        const tools = el('div', { className: 'sm-tools' }, mode);
        const count = group.conditions.filter(c => !legacy || !c.exclude).length;
        if (legacy || group.mode === 'count') {
          const minimum = numberField(group, 'minimum', '最少命中', { min: legacy && count ? 1 : 0, max: count, step: 1, disabled: legacy && !count });
          tools.append(el('label', {}, '最少', minimum));
          if (!legacy) tools.append(el('label', {}, '最多', numberField(group, 'maximum', '最多命中', { placeholder: '不限', min: 0, max: count, step: 1 })));
        }
        tools.append(button('删除组', () => { groups.splice(gi, 1); drawGroups(); }));
        const box = el('section', { className: 'sm-filter-group' }, tools);
        group.conditions.forEach((c, ci) => {
          const source = multiSelect([['prefix', '前缀'], ['suffix', '后缀'], ['fixed', '基底 / 固有'], ['corrupted', '腐化'], ['enchant', '附魔']], c.source, '词缀位置', value => c.source = value);
          const row = el('div', { className: 'sm-condition' });
          if (legacy) {
            const polarity = select([['include', '包含'], ['exclude', '排除']], c.exclude ? 'exclude' : 'include');
            polarity.setAttribute('aria-label', '包含或排除');
            polarity.addEventListener('change', () => {
              c.exclude = polarity.value === 'exclude';
              fitGroup(group); drawGroups();
            });
            row.append(polarity);
          }
          const label = c.magicLabel || (c.magic ? '属性 #' + c.magic : '选属性');
          row.append(
            button(label, () => chooseFilterStat(lookup, stat => {
              if (String(c.magic) !== stat.id) {
                delete c.parameter; delete c.min; delete c.max;
              }
              c.magicLabel = stat.label || (String(c.magic) === stat.id ? c.magicLabel || '' : '');
              c.magic = stat.id;
              drawGroups();
            }, !!readBackpackItems), { className: 'sm-stat-button', title: label }),
            source,
            input(c.affix ?? '', { placeholder: '词缀名称或 ID', 'aria-label': '词缀名称或 ID', oninput: e => c.affix = e.target.value }),
            numberField(c, 'tier', '最高 T', { min: 1, step: 1 }),
            numberField(c, 'count', '词缀数量', { min: 0, step: 1 }),
            button('移除条件', () => { group.conditions.splice(ci, 1); fitGroup(group); drawGroups(); })
          );
          box.append(row);
          if (c.magic) {
            box.append(el('div', { className: 'sm-tools sm-stat-values' },
              el('label', {}, '第几个数值', numberField(c, 'parameter', '第几个数值', { placeholder: '默认第 1 个', min: 1, step: 1 })),
              el('label', {}, '最小值', numberField(c, 'min', '最小值', { placeholder: '不限' })),
              el('label', {}, '最大值', numberField(c, 'max', '最大值', { placeholder: '不限' })),
              button('清除属性', () => {
                for (const key of ['magic', 'magicLabel', 'parameter', 'min', 'max']) delete c[key];
                drawGroups();
              })
            ));
          }
        });
        box.append(button('+ 添加条件', () => { group.conditions.push({}); fitGroup(group); drawGroups(); })); groupsBox.append(box);
      });
    }
    function fitGroup(group) {
      if (group.mode === 'all' || group.mode === 'not') return;
      const count = group.conditions.filter(c => group.mode === 'count' || !c.exclude).length;
      group.minimum = count ? Math.min(count, Math.max(group.mode === 'count' ? 0 : 1, Number(group.minimum))) : 0;
      if (group.maximum != null && group.maximum !== '') group.maximum = Math.min(count, Number(group.maximum));
    }
    drawGroups();
    body.append(button('+ 添加词缀组', () => { groups.push({ mode: 'all', minimum: 1, conditions: [{}] }); drawGroups(); }), button('应用', async () => {
      const next = Object.fromEntries(Object.entries(fields).map(([k, e]) => [k, e.value]));
      if (Object.values(next).some(value => Array.isArray(value) && !value.length)) throw Error('每个选择器请至少勾选一项');
      for (const group of groups) {
        if (group.mode === 'count' || !group.mode || group.mode === 'legacy') {
          if (group.minimum === '') throw Error('请填写最少命中数量');
          group.minimum = Number(group.minimum);
        }
        for (const c of group.conditions) {
          if (Array.isArray(c.source) && !c.source.length) throw Error('词缀位置请至少勾选一项');
          if (!c.magic && !c.affix?.trim() && !c.tier && (c.count === '' || c.count == null) && !c.source?.length) {
            throw Error('请填写词缀条件，或移除空条件');
          }
          if (c.affix) c.affix = c.affix.trim();
        }
      }
      next.groups = groups; Core.validateFilter(next);
      const key = account;
      d.close();
      // Paint the dismissed editor before routing, rendering or waiting for storage.
      await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
      try {
        if (key !== account || key !== identity()) throw Error('角色已变化，请重新打开当前角色的规则');
        await save(next);
      } catch (error) {
        const failure = dialog('应用规则失败');
        failure.body.append(el('p', {}, error.message || '规则未能保存，请重试。'));
        if (key === account && key === identity()) failure.body.append(button('重新编辑', () => {
          failure.d.close(); editFilter(next, save, removeRule, readBackpackItems);
        }));
      }
    }));
    if (removeRule) body.append(button('删除入库规则', async () => { await removeRule(); d.close(); }, { title: '删除规则并关闭自动入库，保留 Tab 和已有装备分类' }));
  }
  function backup() {
    const data = { version: 1, account, tabs: state.tabs, assignments: state.assignments };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = el('a', { href: url, download: '储藏装备分类.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function restore() {
    const file = input('', { type: 'file', accept: '.json' });
    file.onchange = safe(async () => {
      if (!file.files[0]) return;
      if (file.files[0].size > 20000000) throw Error('分类备份过大');
      const data = JSON.parse(await file.files[0].text());
      if (data.version !== 1 || data.account !== account || !Array.isArray(data.tabs) || !data.assignments || typeof data.assignments !== 'object') throw Error('备份格式错误或不属于当前角色');
      const ids = new Set(data.tabs.map(t => t.id));
      if (ids.size !== data.tabs.length || data.tabs.some(t => typeof t.id !== 'string' || ['all', 'other', '__proto__'].includes(t.id) || typeof t.name !== 'string' || !/^#[0-9a-f]{6}$/i.test(t.color) || !Number.isFinite(t.priority) || (t.parent && !data.tabs.some(p => p.id === t.parent)))) throw Error('备份分页结构无效');
      Core.validateTabs(data.tabs);
      for (const tab of data.tabs) Core.validatePriority(data.tabs, tab.id, tab.priority);
      for (const tab of data.tabs) if (tab.rule) Core.validateFilter(tab.rule);
      if (!confirm('用备份替换当前角色的本地分类？')) return;
      await change(next => { next.tabs = data.tabs; next.assignments = Object.fromEntries(Object.entries(data.assignments).filter(([id, t]) => id !== '__proto__' && (t === 'other' || ids.has(t)))); });
    }); file.click();
  }
  async function checkAccount() {
    if (loadingAccount) return;
    const key = identity(); if (key === account) return;
    inventoryCheck?.abort(); inventoryCheck = null; lastInventoryCheck = 0; inventoryMismatch = null; syncMeter = null; syncPopup = false; syncWidget?.remove(); syncWidget = null;
    backgroundBroadcastAccount = ''; backgroundSyncKind = null; backgroundGemSync = false;
    resetRecombinatorCache(true, true);
    resetBackpackView();
    disposeWorkbenchSession?.();
    cancelPageRefresh();
    loadingAccount = true; pendingSync = null; deferredSync = false; controller?.abort(); clearTimeout(timer); initialized = false;
    clearTimeout(mailArrivalTimer); mailArrivalTimer = null;
    for (const abort of operationControllers) abort.abort();
    operationQueries.clear(); operationRevisions.clear();
    inventoryViewCache = filteredViewCache = tabTreeCache = null; pendingCardUpdates.clear();
    if (gems.account && gems.account !== key) { gemStop(); gems.account = ''; gems.loaded = false; gems.items = []; gems.details.clear(); gems.selected = ''; gemViewCache = null; gemRender(); }
    state = Core.empty(); account = key; multiSelectTab = null; current = 'all'; selected.clear(); observedEquipment.clear(); filter = {};
    document.querySelectorAll('.sm-dialog').forEach(d => d.close());
    mountBackpack();
    try {
      if (!key) { notice = '请先登录角色'; render(); return; }
      const saved = await record(key);
      if (identity() !== key) { account = ''; return; }
      state = saved || Core.empty();
      if (!saved) { Core.installDefaultPreset(state); await record(key, state); }
      if (identity() !== key) { account = ''; return; }
      initialized = true; notice = state.syncedAt ? '已载入本地缓存，准备同步…' : '首次使用，准备读取全部储藏装备…'; render();
      repairMissingSnapshots();
      await checkInventoryTotal();

    } catch (e) { notice = e.message; account = ''; render(); }
    finally { loadingAccount = false; }
  }
  // Read native component VNodes without modifying Vue state or bypassing its handlers.
  function pickerVNodes(root) {
    let instance = nativeOwner(root);
    if (!instance) for (let node = root?.parentElement; node && !instance; node = node.parentElement) instance = nativeOwner(node);
    const nodes = [], seen = new Set();
    const visit = vnode => {
      if (!vnode || typeof vnode !== 'object' || seen.has(vnode)) return;
      seen.add(vnode);
      if (Array.isArray(vnode)) { vnode.forEach(visit); return; }
      nodes.push(vnode); visit(vnode.component?.subTree); visit(vnode.children);
    };
    visit(instance?.subTree);
    return nodes;
  }
  function pickerControls(nav, session, reload) {
    const actions = el('div', { className: 'sm-picker-actions' });
    nav.append(actions);
    actions.append(button(session.native ? '储藏管理页面' : '原生页面', () => { session.native = !session.native; reload(); }));
    if (session.native) return;
    actions.append(button('高级筛选', () => editFilter(session.filter || {}, value => { session.filter = value; reload(); })),
      button('清空筛选', () => { session.filter = {}; session.selected = 'all'; reload(); }));
    nav.append(el('small', {}, '先满足原生可选条件，再叠加分类与高级筛选'));
  }
  function decoratePickerRows(root, session, jewel) {
    const rows = [...root.querySelectorAll(jewel ? '.jewel-list > .equipment-container' : '.candidate-grid > .candidate-item')];
    const vnodes = jewel ? [] : pickerVNodes(root);
    for (const row of rows) {
      const existing = row.querySelector(':scope > .sm-picker-card');
      if (session.native || jewel) {
        if (!existing && !row.classList.contains('sm-picker-row')) continue;
        existing?.remove(); row.classList.remove('sm-picker-row');
        for (const child of row.children) child.classList.remove('sm-picker-original');
        continue;
      }
      const item = vnodes.find(v => v.props?.equipment?.id && v.el && row.contains(v.el))?.props.equipment;
      if (!item) continue; // Unknown native structure keeps the original UI usable.
      const nativeButton = jewel ? row : row.querySelector('.candidate-select');
      if (!nativeButton) continue;
      const disabled = row.getAttribute('aria-disabled') === 'true' || nativeButton.disabled;
      const signature = JSON.stringify([item, disabled, row.getAttribute('aria-pressed'), row.classList.contains('selected'), !!formatter, !!nativeEquipmentFormatter]);
      if (existing?._smSignature === signature) continue;
      existing?.remove();
      const card = el('article', { className: 'sm-picker-card sm-card r' + item.rarity, 'data-item': item.id },
        el('strong', {}, item.name),
        el('div', { className: 'sm-meta' }, `${Core.jewelLabel(item) ? Core.jewelLabel(item)+' · ' : ''}${item.baseName || ''} · 物等 ${item.itemLevel ?? '?'}`),
        el('div', { className: 'sm-tags' }, [item.corrupted && '已腐化', item.previewActive && '辛格拉的发辫', item.isCopy && '镜像'].filter(Boolean).join(' · ')),
        el('div', { className: 'sm-affixes' }, lines(item).map(line => el('div', {}, `${line.label} ${line.text}`))),
        button(disabled ? '当前不可选择' : '选择此' + (jewel ? '珠宝' : '装备'), event => {
          event.stopPropagation();
          if (row.getAttribute('aria-disabled') !== 'true' && !nativeButton.disabled && row.isConnected && session.account === identity()) nativeButton.click();
        }, { disabled: !!disabled }));
      card.addEventListener('click', event => event.stopPropagation());
      card.addEventListener('keydown', event => event.stopPropagation());
      card._smSignature = signature;
      for (const child of row.children) child.classList.add('sm-picker-original');
      row.classList.add('sm-picker-row'); row.append(card);
    }
  }
  function currentJewelPicker() {
    const root = [...document.querySelectorAll('.jewel-workbench')].find(recombinatorVisible);
    let instance = nativeOwner(root);
    while (instance && (instance.type?.__name || instance.type?.__vccOpts?.__name) !== 'SkillTreeJewelModal') instance = instance.parent;
    const props = instance?.props;
    if (!root || !props?.open || !props.allocated || !account || identity() !== account) {
      jewelPickerSession?.abort.abort(); jewelPickerSession?.nav?.remove(); jewelPickerSession = null; return null;
    }
    const context = JSON.stringify([props.node?.skill, props.node?.jewelSocketKind, [...(props.usedJewelIds || [])].sort()]);
    if (jewelPickerSession && (jewelPickerSession.root !== root || jewelPickerSession.account !== account || jewelPickerSession.context !== context)) {
      jewelPickerSession.abort.abort(); jewelPickerSession.nav?.remove(); jewelPickerSession = null;
    }
    const session = jewelPickerSession ||= { root, shell: root, account, context, selected: 'all', filter: {}, native: false, queries: new Map(), abort: new AbortController() };
    if (!session.refreshListener) {
      session.refreshListener = true;
      root.addEventListener('click', event => {
        if (event.target.closest?.('.inventory-heading button')) { session.readAbort?.abort(); session.pageResult = null; session.queries.clear(); }
      }, { capture: true, signal: session.abort.signal });
    }
    session.props = props;
    session.sourceNode = pickerVNodes(root).find(v => Array.isArray(v.props?.options) && v.props.options.some(o => o.value === 'storage') && v.props.options.some(o => o.value === 'backpack') && typeof v.props.onChange === 'function');
    return session;
  }
  function mountJewelPicker() {
    const session = currentJewelPicker();
    if (!session) return;
    if (session.sourceNode?.props.value !== 'storage') {
      session.readAbort?.abort(); session.pageResult = null;
      session.nav?.remove(); session.nav = null;
      decoratePickerRows(session.root, { ...session, native: true }, true); return;
    }
    const inventory = inventoryView();
    if (!session.nav?.isConnected || session.inventory !== inventory) {
      session.nav?.remove(); session.inventory = inventory;
      const nav = session.nav = el('div', { className: 'sm-jewel-tools', 'aria-label': '珠宝储藏管理' });
      session.root.querySelector('.inventory-heading')?.after(nav);
      const draw = () => {
        nav.replaceChildren();
        const reload = () => { session.readAbort?.abort(); session.pageResult = null; session.sourceNode.props.onChange('storage'); draw(); decoratePickerRows(session.root, session, true); };
        pickerControls(nav, session, reload);
        if (!session.native) nav.append(el('small', {}, '分类与高级筛选仅作用于当前页；翻页时才查询对应页，不预加载。'));
        if (!session.native) {
          const tabs = select([['all', '全部分类'], ['other', '未分类'], ...state.tabs.map(t => [t.id, Core.tabPath(state.tabs, t.id).map(t => t.name).join(' / ') || t.name])], session.selected);
          tabs.setAttribute('aria-label', '珠宝库存分类');
          tabs.addEventListener('change', () => { session.selected = tabs.value; reload(); }); nav.append(tabs);
        }
      };
      draw(); loadFormatters();
    }
    const count = session.root.querySelector('.inventory-count');
    if (!session.native && session.pageResult && count) count.textContent = `本页 ${session.pageResult.count} 件珠宝 / ${session.pageResult.candidates} 件候选 · 按服务端页码翻页`;
    decoratePickerRows(session.root, session, true);
  }
  function nativeJewelAllowed(item, props) {
    if (!props.allocated || props.usedJewelIds?.has(item.id) || String(item.equipmentType) !== '72057594037927936') return false;
    const regular = ['jewel_crimson', 'jewel_viridian', 'jewel_cobalt', 'jewel_prismatic', 'jewel_abyss_murderous', 'jewel_abyss_searching', 'jewel_abyss_hypnotic', 'jewel_abyss_ghastly', 'jewel_abyss_assembled', 'jewel_timeless'];
    const limits = { basic: 0, clusterSmall: 1, clusterMedium: 2, clusterLarge: 3 };
    const limit = limits[props.node?.jewelSocketKind];
    if (limit === undefined) return false;
    return regular.includes(item.baseId) || ['jewel_small_cluster', 'jewel_medium_cluster', 'jewel_large_cluster'].slice(0, limit).includes(item.baseId);
  }
  function routeStoragePickerCandidates(args, fetchBefore, receiver) {
    if (args[1]?.fpoeStashSync) return;
    let url;
    try { url = new URL(typeof args[0] === 'string' || args[0] instanceof URL ? args[0] : args[0].url, location.href); } catch { return; }
    if (url.origin !== location.origin || String(args[1]?.method || args[0]?.method || 'GET').toUpperCase() !== 'GET') return;
    if (url.pathname === '/api/equipment/recombinator-candidates') return routeRecombinatorCandidates(args, fetchBefore, receiver);
    if (!/^\/api\/character\/backpack\/\d+$/.test(url.pathname) || url.searchParams.get('storage') !== 'true' || url.searchParams.get('type') !== '72057594037927936') return;
    const session = currentJewelPicker();
    if (!session || session.native) return;
    const props = session.props, selected = session.selected, matcher = Core.createMatcher(session.filter || {});
    const page = Math.max(1, Number(url.pathname.split('/').pop()) || 1);
    session.readAbort?.abort();
    const control = session.readAbort = new AbortController();
    const signal = AbortSignal.any([session.abort.signal, control.signal, AbortSignal.timeout(20000), ...(args[1]?.signal ? [args[1].signal] : [])]);
    const valid = () => !signal.aborted && currentJewelPicker() === session && !session.native && session.account === identity();
    return (async () => {
      const queryUrl = new URL(url); queryUrl.searchParams.sort();
      const queryKey = queryUrl.href;
      let data = session.queries.get(queryKey);
      if (!data) {
        data = await request(queryUrl.href, signal, true);
        if (!valid()) throw new DOMException('取消', 'AbortError');
        if (!Array.isArray(data.items) || !Number.isSafeInteger(data.total) || data.total < 0) throw Error('珠宝候选响应格式异常');
        session.queries.set(queryKey, data);
        if (session.queries.size > 2) session.queries.delete(session.queries.keys().next().value);
      }
      if (!valid()) throw new DOMException('取消', 'AbortError');
      const inTab = Core.tabMatcher(selected, state);
      const matching = data.items.filter(item => nativeJewelAllowed(item, props) && inTab(item) && matcher(item));
      session.pageResult = { count: matching.length, candidates: data.items.length, page };
      // Preserve native pagination metadata; local filters only narrow this page.
      // Never reinterpret the server's total as a verified jewel count.
      return new Response(JSON.stringify({ success: true, data: { ...data, items: matching } }), { status: 200, headers: { 'Content-Type': 'application/json' } });

    })().catch(error => {
      if (signal.aborted && !control.signal.aborted && !session.abort.signal.aborted) {
        return new Response(JSON.stringify({ success: false, message: '本次筛选查询已达 20 秒，已停止加载。请点击查询重试当前页，或切回原生页面。' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      throw error;
    });
  }

  let recombinatorPicker = null, recombinatorSession = null, jewelPickerSession = null;
  let recombinatorMemory = null;
  let recombinatorConsumedAccount = '', recombinatorConsumed = new Map();
  // Native eligibility snapshots are reusable after a recombination. Keep the
  // remaining pool, remove consumed IDs immediately, and validate one native
  // head page before serving the next primary item instead of rescanning it.
  function updateRecombinatorAfterRecombination(meta, ids, product) {
    if (meta.account !== account || meta.account !== identity()) return;
    if (recombinatorConsumedAccount !== account) { recombinatorConsumedAccount = account; recombinatorConsumed.clear(); }
    if (ids.every(id => (recombinatorConsumed.get(id) ?? -Infinity) >= meta.stamp)) return;
    for (const id of ids) recombinatorConsumed.set(id, Math.max(meta.stamp, recombinatorConsumed.get(id) ?? -Infinity));
    while (recombinatorConsumed.size > 10000) recombinatorConsumed.delete(recombinatorConsumed.keys().next().value);
    const maps = new Set([recombinatorSession?.queries, recombinatorMemory?.queries].filter(Boolean));
    const inputTypes = new Set((meta.recombinationSnapshots || []).filter(item => item.equipmentType != null).map(item => String(item.equipmentType)));
    for (const queries of maps) for (const query of queries.values()) for (const item of query.snapshot?.items || [])
      if (ids.includes(item.id) && item.equipmentType != null) inputTypes.add(String(item.equipmentType));
    const canContinue = product && product.equipmentType != null && !ids.includes(product.id) && [2, 3].includes(Number(product.rarity))
      && !product.isCopy && !product.corrupted && inputTypes.has(String(product.equipmentType));
    for (const queries of maps) for (const [key, query] of [...queries]) {
      query.revision = (query.revision || 0) + 1;
      query.pages.clear(); query.pendingPages.clear(); query.verification = null;
      if (query.snapshot) {
        const remaining = query.snapshot.items.filter(item => !ids.includes(item.id));
        query.snapshot = { ...query.snapshot, items: remaining };
        query.all = Promise.resolve(query.snapshot); query.allReady = true; query.rowCount = remaining.length;
        query.verify = true;
      } else { query.all = null; query.allReady = false; query.rowCount = 0; }
      if (canContinue && ids.includes(query.primaryId) && query.snapshot) {
        const nextUrl = new URL(key); nextUrl.searchParams.set('equipmentIdA', product.id); nextUrl.searchParams.sort();
        queries.delete(key); query.primaryId = product.id;
        if (!queries.has(nextUrl.href)) queries.set(nextUrl.href, query);
      }
    }
    // Inventory persistence follows its own batching cadence; no cache reset,
    // abort-all or UI rebuild is needed for the native result/continue screen.
  }
  function recombinatorVisible(shell) {
    if (!shell?.isConnected) return false;
    for (let node = shell; node; node = node.parentElement) {
      if (node.hidden || node.style?.display === 'none' || node.getAttribute?.('aria-hidden') === 'true') return false;
    }
    return true;
  }
  // Closing a native modal releases its DOM and in-flight requests, while a
  // small account-scoped data cache keeps completed eligible candidate pages.
  function trimRecombinatorMemory(memory) {
    let rows = 0;
    for (const [key, query] of [...memory.queries].reverse()) {
      const count = query.rowCount || 0;
      if (query.snapshot && query.pendingPages.size) {
        // Cancel only the unfinished validation; keep the completed base pool.
        query.revision++; query.pages.clear(); query.pendingPages.clear(); query.verification = null;
        query.all = Promise.resolve(query.snapshot); query.allReady = true;
      }
      if ((!query.snapshot && (query.pendingPages.size || (query.all && !query.allReady)))
        || Date.now() - query.lastUsed > 300000 || rows + count > 50000) memory.queries.delete(key);
      else rows += count;
    }
  }
  function resetRecombinatorCache(close = false, forget = false) {
    jewelPickerSession?.readAbort?.abort();
    jewelPickerSession?.queries.clear();
    const session = recombinatorSession;
    if (close && session) {
      recombinatorMemory = { account: session.account, selected: session.selected,
        filter: session.filter || {}, native: !!session.native, queries: session.queries };
      trimRecombinatorMemory(recombinatorMemory);
    } else if (!close) {
      // Mutations invalidate retained data even while the modal is closed.
      recombinatorMemory?.queries.clear();
    }
    if (forget) { recombinatorMemory?.queries.clear(); recombinatorMemory = null; recombinatorConsumed.clear(); recombinatorConsumedAccount = ''; }
    if (!session) return;
    session.abort.abort();
    if (close) {
      recombinatorPicker?.abort.abort(); recombinatorPicker?.nav.remove();
      recombinatorPicker = recombinatorSession = null;
    } else { session.queries.clear(); session.abort = new AbortController(); }
  }
  function currentRecombinatorSession() {
    const shell = [...document.querySelectorAll('.recombinator-shell')].find(recombinatorVisible);
    if (recombinatorSession && (recombinatorSession.shell !== shell || recombinatorSession.account !== account || identity() !== account))
      resetRecombinatorCache(true, recombinatorSession.account !== account || identity() !== account);
    if (recombinatorMemory && (recombinatorMemory.account !== account || identity() !== account)) {
      recombinatorMemory.queries.clear(); recombinatorMemory = null;
    }
    if (!shell || !account || identity() !== account) return null;
    if (!recombinatorSession) {
      if (recombinatorMemory) trimRecombinatorMemory(recombinatorMemory);
      const saved = recombinatorMemory;
      let selected = saved?.selected || 'all';
      const tabId = selected.startsWith('other:') ? selected.slice(6) : selected;
      if (!['all', 'other'].includes(selected) && !state.tabs.some(tab => tab.id === tabId)) selected = 'all';
      recombinatorSession = { shell, account, selected, filter: saved?.filter || {}, native: !!saved?.native,
        queries: saved?.queries || new Map(), abort: new AbortController() };
    }
    return recombinatorSession;
  }
  // A picker can close while a shared read is in flight. Cancel only its waiter;
  // keep that read until the whole modal closes; retain completed pages afterward.
  function waitRecombinatorRead(promise, signal) {
    if (signal.aborted) return Promise.reject(new DOMException('取消', 'AbortError'));
    return new Promise((resolve, reject) => {
      const cancel = () => { cleanup(); reject(new DOMException('取消', 'AbortError')); };
      const cleanup = () => signal.removeEventListener('abort', cancel);
      signal.addEventListener('abort', cancel, { once: true });
      promise.then(value => { cleanup(); resolve(value); }, error => { cleanup(); reject(error); });
    });
  }
  function routeRecombinatorCandidates(args, fetchBefore, receiver) {
    let url;
    try { url = new URL(typeof args[0] === 'string' || args[0] instanceof URL ? args[0] : args[0].url, location.href); } catch { return; }
    if (url.origin !== location.origin || url.pathname !== '/api/equipment/recombinator-candidates'
      || String(args[1]?.method || args[0]?.method || 'GET').toUpperCase() !== 'GET') return;
    const session = currentRecombinatorSession();
    if (!session) return;
    const picker = recombinatorPicker?.root.isConnected ? recombinatorPicker : null;
    const enhanced = url.searchParams.get('source') === 'storage' && !session.native;
    const selectedTab = enhanced ? session.selected : 'all';
    const advanced = enhanced ? session.filter || {} : {};
    const matcher = Core.createMatcher(advanced);
    const signal = session.abort.signal, nativeSignal = args[1]?.signal || args[0]?.signal;
    const waiter = AbortSignal.any([signal, ...(picker && selectedTab !== 'all' ? [picker.abort.signal] : []), ...(nativeSignal ? [nativeSignal] : [])]);
    if (waiter.aborted) return Promise.reject(new DOMException('取消', 'AbortError'));
    const requestedPage = Math.max(1, Number(url.searchParams.get('page')) || 1), pageSize = Math.max(1, Number(url.searchParams.get('pageSize')) || 20);
    url.searchParams.delete('page'); url.searchParams.set('pageSize', String(pageSize)); url.searchParams.sort();
    const queryKey = url.href;
    let query = session.queries.get(queryKey);
    if (!query) {
      // After a no-product outcome, a user can choose another already-known
      // candidate as A. Its native family was confirmed by the old complete set.
      for (const [oldKey, old] of session.queries) {
        if (!old.snapshot || !recombinatorConsumed.has(old.primaryId)
          || !old.snapshot.items.some(item => item.id === url.searchParams.get('equipmentIdA'))) continue;
        const oldUrl = new URL(oldKey); oldUrl.searchParams.set('equipmentIdA', url.searchParams.get('equipmentIdA')); oldUrl.searchParams.sort();
        if (oldUrl.href !== queryKey) continue;
        const snapshot = { ...old.snapshot, items: old.snapshot.items.filter(item => item.id !== url.searchParams.get('equipmentIdA')) };
        query = { pages: new Map(), all: Promise.resolve(snapshot), snapshot, allReady: true, verify: true,
          pendingPages: new Set(), rowCount: snapshot.items.length, lastUsed: Date.now(), primaryId: url.searchParams.get('equipmentIdA'), revision: 0 };
        session.queries.set(queryKey, query); break;
      }
    }
    if (!query) {
      query = { pages: new Map(), all: null, pendingPages: new Set(), rowCount: 0, lastUsed: Date.now(), primaryId: url.searchParams.get('equipmentIdA'), revision: 0 };
      session.queries.set(queryKey, query);
      // Bound repeated searches/primary-item changes for long-lived dialogs.
      if (session.queries.size > 16) session.queries.delete(session.queries.keys().next().value);
    } else { session.queries.delete(queryKey); session.queries.set(queryKey, query); }
    query.lastUsed = Date.now();
    const queryRevision = query.revision;
    const valid = () => !signal.aborted && query.revision === queryRevision && query.primaryId === url.searchParams.get('equipmentIdA')
      && session === recombinatorSession && recombinatorVisible(session.shell)
      && session.account === account && account === identity();
    const check = () => { if (!valid()) throw new DOMException('取消', 'AbortError'); };
    const readPage = p => {
      if (query.pages.has(p)) return query.pages.get(p);
      query.pendingPages.add(p);
      const pending = withQuerySlot(async () => {
        const pageUrl = new URL(url); pageUrl.searchParams.set('page', String(p));
        for (let attempt = 0; attempt < 5; attempt++) {
          while (Date.now() < retryAfterUntil) await pause(retryAfterUntil - Date.now(), signal);
          check();
          const options = { ...(args[1] || {}), signal };
          const source = typeof args[0] === 'object' && typeof args[0].clone === 'function' ? new Request(pageUrl, args[0]) : pageUrl.href;
          const response = await Reflect.apply(fetchBefore, receiver, [source, options]);
          check();
          if (response.status === 429 || response.status >= 500) {
            const header = response.headers.get('Retry-After'), delay = header && Number.isFinite(Number(header)) ? Number(header) * 1000 : Date.parse(header) - Date.now();
            retryAfterUntil = Math.max(retryAfterUntil, Date.now() + (delay > 0 ? delay : 2000 * 2 ** attempt));
            if (attempt < 4) continue;
          }
          if (!response.ok) throw Error('读取重组候选失败 HTTP ' + response.status);
          const payload = await response.json(); check();
          if (!payload?.success || !Array.isArray(payload.data?.items) || !Number.isSafeInteger(Number(payload.data.total)) || Number(payload.data.total) < 0) throw Error(payload?.message || '重组候选资料不完整');
          return payload;
        }
      }, signal);
      query.pages.set(p, pending);
      pending.then(payload => { if (query.revision === queryRevision && query.pages.get(p) === pending) { query.pendingPages.delete(p); query.rowCount += payload.data.items.length; } },
        () => { if (query.pages.get(p) === pending) { query.pendingPages.delete(p); query.pages.delete(p); } });
      return pending;
    };
    const readAll = () => {
      if (query.all) return query.all;
      const pending = (async () => {
        // Read native eligibility once; local tabs only filter that exact set.
        const first = await readPage(1), total = Number(first.data.total);
        const size = Number(first.data.pageSize) || pageSize, pages = Math.max(1, Math.ceil(total / size));
        if (pages > 2000) throw Error('重组候选分页过多，请缩小搜索范围');
        const results = [first]; let next = 2;
        await Promise.all(Array.from({ length: Math.min(3, pages - 1) }, async () => {
          while (next <= pages) { const p = next++; results[p - 1] = await readPage(p); }
        }));
        check();
        const items = results.flatMap(payload => payload.data.items);
        if (results.some(payload => Number(payload.data.total) !== total) || items.length !== total
          || items.some(item => !item.id) || new Set(items.map(item => item.id)).size !== total) throw Error('重组候选列表发生变化，请重新选择分类');
        query.allReady = true;
        return query.snapshot = { first, items };
      })();
      query.all = pending;
      pending.catch(() => { if (query.revision === queryRevision && session.queries.get(queryKey) === query) session.queries.delete(queryKey); });
      return pending;
    };
    const verifySnapshot = () => {
      if (!query.verify || !query.snapshot) return Promise.resolve();
      if (query.verification) return query.verification;
      const pending = (async () => {
        // Native head data confirms keyword/source eligibility, new equipment,
        // source counts and the new primary's exclusion. Never guess filters.
        const first = await readPage(1); check();
        const head = first.data.items;
        const known = new Set(head.map(item => item.id));
        const remaining = query.snapshot.items.filter(item => !known.has(item.id)
          && !recombinatorConsumed.has(item.id) && item.id !== query.primaryId);
        const items = head.filter(item => !recombinatorConsumed.has(item.id) && item.id !== query.primaryId).concat(remaining);
        if (items.length === Number(first.data.total)) {
          query.snapshot = { first, items }; query.all = Promise.resolve(query.snapshot);
          query.allReady = true; query.rowCount = items.length;
        } else {
          // An unobserved inventory change or incompatible primary affects this
          // query only. Retain the already checked head and fetch missing pages.
          query.snapshot = null; query.all = null; query.allReady = false;
        }
        query.verify = false;
      })();
      query.verification = pending;
      pending.catch(() => { if (query.verification === pending) { query.verification = null; query.pages.delete(1); } });
      return pending;
    };
    const load = async () => {
      let payload;
      await verifySnapshot();
      if (selectedTab === 'all' && !Object.keys(advanced).length && !query.snapshot) payload = await readPage(requestedPage);
      else {
        const { first, items } = query.snapshot || await readAll();
        const inTab = Core.tabMatcher(selectedTab, state);
        const matching = items.filter(item => inTab(item) && matcher(item));
        const pageNumber = Math.min(requestedPage, Math.max(1, Math.ceil(matching.length / pageSize)));
        payload = { ...first, data: { ...first.data, items: matching.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), total: matching.length, page: pageNumber, pageSize } };
      }
      check();
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    return waitRecombinatorRead(load(), waiter);
  }
  function mountRecombinatorTabs() {
    mountJewelPicker();
    const session = currentRecombinatorSession();
    const root = session?.shell.querySelector('.equipment-picker-screen');
    const selected = root?.querySelector('.candidate-source-tabs [aria-selected="true"]');
    const storage = selected?.textContent.trim().startsWith('储藏箱');
    if (!root || !storage || !account || !initialized) {
      if (root && session) decoratePickerRows(root, { ...session, native: true }, false);
      if (recombinatorPicker) { recombinatorPicker.abort.abort(); recombinatorPicker.nav.remove(); recombinatorPicker = null; }
      return;
    }
    const inventory = inventoryView();
    if (recombinatorPicker?.inventory === inventory && recombinatorPicker?.root === root && recombinatorPicker.account === account && recombinatorPicker.tabs === state.tabs && recombinatorPicker.nav.isConnected) { decoratePickerRows(root, session, false); return; }
    let chosen = session.selected;
    const emptyOther = chosen === 'other' ? !(inventory.counts.get('other') || 0)
      : chosen.startsWith('other:') && !(inventory.counts.get(chosen.slice(6)) || 0);
    if (emptyOther) chosen = chosen === 'other' ? 'all' : chosen.slice(6);
    const selectionChanged = chosen !== session.selected;
    session.selected = chosen;
    const tabId = chosen.startsWith('other:') ? chosen.slice(6) : chosen;
    if (!['all', 'other'].includes(chosen) && !state.tabs.some(t => t.id === tabId)) chosen = session.selected = 'all';
    recombinatorPicker?.abort.abort(); recombinatorPicker?.nav.remove();
    const nav = el('div', { className: 'sm-recombinator-tabs', 'aria-label': '重组储藏分类', style: { padding: '8px 0', display: 'grid', gap: '6px', flexShrink: '0' } });
    const picker = recombinatorPicker = { root, nav, selected: chosen, account, inventory, tabs: state.tabs, abort: new AbortController() };
    root.querySelector('.candidate-toolbar').after(nav);
    const draw = () => {
      nav.replaceChildren();
      pickerControls(nav, session, () => {
        const buttons = [...root.querySelectorAll('.candidate-source-tabs [role="tab"]')];
        buttons.find(b => b.textContent.trim().startsWith('全部'))?.click();
        buttons.find(b => b.textContent.trim().startsWith('储藏箱'))?.click();
        draw(); decoratePickerRows(root, session, false);
      });
      const addRow = (tabs, parent = null) => {
        const row = el('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '6px' } });
        const add = (id, label) => row.append(button(label, () => {
          picker.abort.abort(); picker.abort = new AbortController(); picker.selected = session.selected = id; draw();
          // Use native source handlers to reset native pagination and reload.
          const buttons = [...root.querySelectorAll('.candidate-source-tabs [role="tab"]')];
          buttons.find(b => b.textContent.trim().startsWith('全部'))?.click();
          buttons.find(b => b.textContent.trim().startsWith('储藏箱'))?.click();
        }, { 'aria-pressed': picker.selected === id, style: { color: '#b89b62', background: picker.selected === id ? '#463b24' : '#1b1b19', border: '1px solid #665638', padding: '4px 10px', borderRadius: '4px', cursor: 'pointer' } }));
        add(parent || 'all', '全部');
        Core.sortTabs(tabs, 'priority').forEach(tab => add(tab.id, tab.name));
        if ((inventory.counts.get(parent || 'other') || 0) > 0) add(parent ? 'other:' + parent : 'other', parent ? '其他' : '未分类');
        nav.append(row);
      };
      if (session.native) return;
      addRow(state.tabs.filter(t => !t.parent));
      const active = picker.selected.startsWith('other:') ? picker.selected.slice(6) : picker.selected;
      for (const parent of tabTree().byId.has(active) ? tabTree().path(active) : []) {
        const children = state.tabs.filter(t => t.parent === parent.id); if (children.length) addRow(children, parent.id);
      }
    };
    draw(); decoratePickerRows(root, session, false); loadFormatters();
    if (selectionChanged) nav.querySelector('[aria-pressed="true"]')?.click();
  }
  // Skill stones have their own native inventory and cache; never mix equipment IDs/rules.
  const gems = { account: '', items: [], loaded: false, busy: false, page: 1, filter: { color: 'all', kind: '', sort: 'level' }, native: false, status: '', revision: 0, apps: new Set(), details: new Map() };
  let gemPanel, gemHost, gemController, gemTimer, gemDetailController, gemDetailApp, gemActive = false, gemComponentPromise;
  const gemCacheKey = key => key + ':skillstones';
  function gemError(error) { if (error.name !== 'AbortError') { gems.status = error.message; gemStatus(); } }
  function gemStatus() { const node = gemPanel?.querySelector('.sm-gem-status'); if (node) node.textContent = gems.status; }
  function gemDisposeDetails() { gemDetailController?.abort(); gemDetailApp?.unmount(); gemDetailApp = null; for (const app of gems.apps) app.unmount(); gems.apps.clear(); }
  function gemStop() { gemController?.abort(); gemDisposeDetails(); clearTimeout(gemTimer); gems.busy = false; gems.renderedRevision = -1; }
  async function gemSave(key, items, revision) {
    await navigator.locks.request('fpoe-stash:' + gemCacheKey(key), async () => {
      if (identity() !== key || gems.account !== key || gems.revision !== revision) return;
      await record(gemCacheKey(key), { items, syncedAt: Date.now() });
    });
  }
  async function gemSync() {
    if (document.hidden) { backgroundGemSync = true; return; }
    if (!gemActive || gems.native || !gems.loaded || gems.busy || !gems.account || gems.account !== account) return;
    const key = gems.account, revision = gems.revision, control = new AbortController(); gemController = control; gems.busy = true;
    gems.status = '正在读取技能石…'; gemStatus();
    try {
      const items = await Core.gems.scan((p, signal) => request('/api/character/skillstones/' + p, signal, true), control.signal,
        (done, pages) => { gems.status = `正在读取技能石 ${done} / ${pages} 页`; gemStatus(); });
      if (control.signal.aborted || key !== identity() || gems.account !== key || revision !== gems.revision) return;
      const listKey = list => JSON.stringify(list.map(i => [i.id, i.skillId, i.name, i.category, i.level, i.quality || 0, i.exp, i.levelUpExp, !!i.damaged]));
      const unchanged = listKey(items) === listKey(gems.items) && gems.renderedRevision === revision;
      gems.status = `${items.length} 颗技能石`;
      if (unchanged) { gemStatus(); return; }
      gems.items = items;
      await gemSave(key, items, revision); gems.renderedRevision = revision; gemRender(true);
    } catch (error) { control.abort(); gemError(error); }
    finally { if (gemController === control) { gemController = null; gems.busy = false; } }
  }
  function gemScheduleSync() { clearTimeout(gemTimer); gemTimer = setTimeout(() => gemSync(), 200); }
  function gemObserve(meta, payload) {
    if (payload?.success !== true || gems.account !== meta.account || !gems.loaded) return;
    if (meta.method === 'GET') {
      if (!/^\/api\/skillstone\/[^/]+$/.test(meta.path) || !payload.data?.skillId) return;
      const item = payload.data, previous = gems.details.get(item.id);
      if (previous?.stamp > meta.stamp || gems.lastWrite > meta.stamp) return;
      gems.details.set(item.id, { item, stamp: meta.stamp });
      if (gems.details.size > 256) gems.details.delete(gems.details.keys().next().value);
      const index = gems.items.findIndex(g => g.id === item.id);
      if (index >= 0) { gems.items[index] = { ...gems.items[index], ...item }; gems.viewRevision = (gems.viewRevision || 0) + 1; gemUpdateTile(item); }
      return;
    }
    const affects = /^\/api\/skillstone\//.test(meta.path) || meta.stoneIds?.length
      || /^\/api\/mail\/[^/]+\/claim$/.test(meta.path)
      || ['/api/equipment/insertStone', '/api/equipment/removeStone', '/api/market/remove', '/api/shop/buy'].includes(meta.path);
    if (!affects) return;
    gems.lastWrite = Date.now(); gems.revision++; gemController?.abort(); gems.busy = false; gems.details.clear();
    if (meta.path === '/api/skillstone/destroy' || meta.path === '/api/market/sell' || meta.path === '/api/mail/send') {
      gems.items = gems.items.filter(item => !meta.stoneIds.includes(item.id));
      gemSave(meta.account, gems.items, gems.revision).catch(gemError); gemRender();
    }
    gemScheduleSync();
  }
  async function gemComponents() {
    if (gemComponentPromise) return gemComponentPromise;
    gemComponentPromise = (async () => {
      const urls = [...new Set([...performance.getEntriesByType('resource').map(r => r.name), ...[...document.querySelectorAll('link[rel=modulepreload]')].map(n => n.href)])]
        .filter(url => { try { return new URL(url).origin === location.origin; } catch { return false; } });
      let createApp, Skill;
      for (const url of urls.filter(u => /\/vue-core[^/]*\.js(?:\?|$)/.test(u))) {
        const mod = await import(url); createApp = Object.values(mod).find(v => typeof v === 'function' && /\.createApp\(/.test(Function.prototype.toString.call(v)));
        if (createApp) break;
      }
      for (const url of urls.filter(u => /\/game-core[^/]*\.js(?:\?|$)/.test(u) && /SocketInlay|Skill|Main/.test(u))) {
        const mod = await import(url); Skill = Object.values(mod).find(v => v && typeof v === 'object' && (v.__name === 'Skill' || v.__vccOpts?.__name === 'Skill'));
        if (Skill) break;
      }
      if (!createApp || !Skill) throw Error('原生技能石组件尚未就绪，请切换原生页面加载后重试');
      return { createApp, Skill };
    })().catch(e => { gemComponentPromise = null; throw e; });
    return gemComponentPromise;
  }
  function gemUpdateTile(item) {
    if (globalThis.document?.hidden) { gemRenderDeferred = true; return; }
    const old = [...gemPanel?.querySelectorAll('.sm-gem-slot') || []].find(node => node.dataset.id === item.id);
    if (old) old.replaceWith(gemTile(item));
  }
  function gemBackToList() {
    return button('返回技能石列表', () => {
      const tile = [...gemPanel?.querySelectorAll('.sm-gem-slot') || []].find(node => node.dataset.id === gems.selected);
      if (tile) { tile.scrollIntoView({ block: 'center' }); tile.focus({ preventScroll: true }); }
    }, { className: 'sm-gem-back' });
  }
  async function gemDetail(item, reveal = false) {
    gemDisposeDetails(); gems.selected = item.id;
    const target = gemPanel?.querySelector('.sm-gem-detail'); if (!target) return;
    target.replaceChildren(gemBackToList(), el('p', {}, '正在加载技能石详情…'));
    if (reveal && matchMedia('(max-width:700px)').matches) target.scrollIntoView({ block: 'start' });
    for (const tile of gemPanel.querySelectorAll('.sm-gem-slot')) tile.classList.toggle('selected', tile.dataset.id === item.id);
    const key = gems.account, control = new AbortController(), startedAt = Date.now(); gemDetailController = control;
    try {
      const [data, bridge] = await Promise.all([request('/api/skillstone/' + encodeURIComponent(item.id), control.signal, true), gemComponents()]);
      if (control.signal.aborted || key !== identity() || !target.isConnected || gems.selected !== item.id) return;
      if (gems.lastWrite > startedAt) { gemDetail(item, reveal).catch(gemError); return; }
      gems.details.set(item.id, { item: data, stamp: startedAt });
      if (gems.details.size > 256) gems.details.delete(gems.details.keys().next().value);
      const index = gems.items.findIndex(g => g.id === item.id); if (index >= 0) { gems.items[index] = { ...gems.items[index], ...data }; gems.viewRevision = (gems.viewRevision || 0) + 1; }
      gemUpdateTile(data); target.replaceChildren(gemBackToList());
      const mountPoint = el('div', { className: 'sm-gem-native-detail' }); target.append(mountPoint);
      const context = nativeContext(); if (!context) throw Error('原生页面尚未就绪');
      const app = bridge.createApp(bridge.Skill, { info: clone(data), showToolBox: true, refreshDetail: () => gemDetail(gems.items.find(g => g.id === item.id) || item) });
      Object.assign(app._context.components, context.appContext.components); Object.assign(app._context.directives, context.appContext.directives);
      Object.assign(app.config.globalProperties, context.appContext.config.globalProperties); app._context.provides = Object.create(context.provides || context.appContext.provides);
      gemDetailApp = app; app.mount(mountPoint);
      const actions = el('div', { className: 'sm-gem-filters', style: { marginTop: '12px' } }); target.append(actions);
      actions.append(button('丢弃', async () => {
        if (key !== identity() || !confirm(`确定丢弃「${data.name}」等级 ${data.level}、品质 ${data.quality || 0}%？此操作无法撤销。`)) return;
        try {
          const response = await fetch('/api/skillstone/destroy', { method: 'POST', headers: { authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ stoneIds: [data.id] }) });
          const result = await response.json(); if (!response.ok || result.success !== true) throw Error(result.message || '丢弃失败');
        } catch (error) { gems.status = error.message; gemStatus(); }
      }));
      if (!data.damaged) {
        const sellHost = el('span'); actions.append(sellHost);
        nativeSellButton().then(SellButton => {
          if (control.signal.aborted || !sellHost.isConnected || key !== identity()) return;
          const sellApp = bridge.createApp(SellButton, { itemId: data.id, itemType: 1 });
          Object.assign(sellApp._context.components, context.appContext.components); Object.assign(sellApp._context.directives, context.appContext.directives);
          Object.assign(sellApp.config.globalProperties, context.appContext.config.globalProperties); sellApp._context.provides = Object.create(context.provides || context.appContext.provides);
          gems.apps.add(sellApp); sellApp.mount(sellHost);
        }).catch(error => { if (sellHost.isConnected) sellHost.append(el('span', { title: error.message }, '上架组件未就绪')); });
      }
      if (reveal && matchMedia('(max-width:700px)').matches) requestAnimationFrame(() => {
        if (!control.signal.aborted && target.isConnected && gems.selected === item.id) target.scrollIntoView({ block: 'start' });
      });
    } catch (error) {
      if (control.signal.aborted || !target.isConnected) return;
      target.replaceChildren(gemBackToList(), el('p', {}, error.message), button('重试', () => gemDetail(item)), button('原生页面', gemToggleNative));
    }
  }
  function gemTile(item) {
    const support = Core.gems.support(item), color = Core.gems.color(item), title = `${item.name} · 等级 ${item.level} · 品质 ${item.quality || 0}%${item.corrupted ? ' · 已腐化' : ''}${item.damaged ? ' · 已损坏' : ''}`;
    return el('button', { type: 'button', className: 'sm-gem-slot' + (gems.selected === item.id ? ' selected' : '') + (item.damaged ? ' damaged' : ''), 'data-id': item.id, 'data-color': color, title, 'aria-label': title, onclick: () => gemDetail(item, true).catch(gemError) },
      el('span', { className: 'sm-gem-shape' + (support ? ' support' : ''), 'aria-hidden': 'true' }),
      el('span', { className: 'sm-gem-level' }, String(item.level)), el('span', { className: 'sm-gem-quality' }, item.quality ? `+${item.quality}%` : ''),
      el('span', { className: 'sm-gem-name' }, item.name), item.corrupted ? el('span', { className: 'sm-gem-corrupted', title: '已腐化' }, '腐') : null);
  }
  function gemToggleNative() { gems.native = !gems.native; gemStop(); gemRender(); if (!gems.native) gemSync(); }
  let gemViewCache;
  function gemView() {
    const key = JSON.stringify(gems.filter);
    if (gemViewCache?.items === gems.items && gemViewCache.revision === gems.viewRevision && gemViewCache.key === key) return gemViewCache;
    const counts = new Map([['all', gems.items.length]]);
    for (const item of gems.items) { const color = Core.gems.color(item); counts.set(color, (counts.get(color) || 0) + 1); }
    return gemViewCache = { items: gems.items, revision: gems.viewRevision, key, counts, filtered: Core.gems.select(gems.items, gems.filter) };
  }
  function gemRender(keepSelected = false) {
    if (document.hidden) { if (!keepSelected) gems.selected = ''; gemRenderDeferred = true; scheduleBackgroundCleanup(); return; }
    gemRenderDeferred = false;
    if (!gemPanel?.isConnected) return;
    if (!keepSelected) gems.selected = '';
    gemDisposeDetails(); gemHost.classList.toggle('sm-gem-replaced', !gems.native); gemPanel.replaceChildren();
    const action = (label, fn, props = {}) => button(label, async () => { try { await fn(); } catch (e) { gemError(e); } }, props);
    const head = el('div', { className: 'sm-gem-head' }, el('strong', {}, '技能石仓库'), el('span', { className: 'sm-gem-status', role: 'status' }, gems.status),
      action('刷新', gemSync), action(gems.native ? '宝石仓库视图' : '原生页面', gemToggleNative)); gemPanel.append(head);
    if (gems.native) { restoreSleepingPanel(gemPanel); return; }
    const view = gemView();
    const content = el('div', { className: 'sm-gem-layout' }), sidebar = el('nav', { className: 'sm-gem-colors', 'aria-label': '技能石颜色' });
    for (const [value, label] of [['all', '全部'], [1, '力量 · 红'], [2, '敏捷 · 绿'], [3, '智慧 · 蓝'], [0, '白色'], [-1, '其他']]) {
      const count = view.counts.get(value) || 0;
      if (value === -1 && !count) continue;
      sidebar.append(action(`${label} · ${count}`, () => { gems.filter.color = value; gems.page = 1; gemRender(); }, { 'data-color': value, 'aria-pressed': String(gems.filter.color) === String(value) }));
    }
    const main = el('div', { className: 'sm-gem-main' }), tools = el('div', { className: 'sm-gem-filters' });
    const choose = (label, options, field) => {
      const node = select(options, gems.filter[field] || '');
      node.addEventListener('change', () => { gems.filter[field] = node.value; gems.page = 1; gemRender(); });
      node.setAttribute('aria-label', label); return node;
    };
    const keyword = el('input', { type: 'search', placeholder: '搜索技能石', value: gems.filter.keyword || '', 'aria-label': '搜索技能石' });
    keyword.addEventListener('change', () => { gems.filter.keyword = keyword.value; gems.page = 1; gemRender(); });
    keyword.addEventListener('keydown', e => { if (e.key === 'Enter') { gems.filter.keyword = keyword.value; gems.page = 1; gemRender(); } });
    tools.append(keyword, choose('技能类型', [['', '主动与辅助'], ['active', '主动技能'], ['support', '辅助技能']], 'kind'), choose('排序', [['level', '等级排序'], ['quality', '品质排序'], ['name', '名称排序']], 'sort'));
    for (const [field, label] of [['minLevel', '最低等级'], ['minQuality', '最低品质']]) {
      const node = el('input', { type: 'number', min: 0, placeholder: label, 'aria-label': label, value: gems.filter[field] ?? '' });
      node.addEventListener('change', () => { gems.filter[field] = node.value; gems.page = 1; gemRender(); }); tools.append(node);
    }
    tools.append(action('清空筛选', () => { gems.filter = { color: 'all', kind: '', sort: 'level' }; gems.page = 1; gemRender(); }));
    main.append(tools); const filtered = view.filtered, pages = Math.max(1, Math.ceil(filtered.length / 120)); gems.page = Math.min(gems.page, pages);
    const grid = el('div', { className: 'sm-gem-grid', 'aria-label': '技能石格子' });
    grid.append(...filtered.slice((gems.page - 1) * 120, gems.page * 120).map(gemTile));
    if (!filtered.length) grid.append(el('p', { className: 'sm-gem-empty' }, gems.loaded ? '没有符合条件的技能石' : '正在载入缓存…'));
    main.append(el('div', { className: 'sm-gem-count' }, `${filtered.length} 颗 · ${gems.filter.kind === 'support' ? '辅助技能' : gems.filter.kind === 'active' ? '主动技能' : '主动与辅助'}`), grid,
      el('div', { className: 'sm-gem-pagination' }, action('上一页', () => { gems.page--; gemRender(); }, { disabled: gems.page <= 1 }), el('span', {}, `${gems.page} / ${pages}`), action('下一页', () => { gems.page++; gemRender(); }, { disabled: gems.page >= pages })));
    const details = el('aside', { className: 'sm-gem-detail', 'aria-label': '技能石详情' }, el('p', {}, '选择一颗技能石查看详情和原生操作'));
    content.append(sidebar, main, details); gemPanel.append(content);
    restoreSleepingPanel(gemPanel);
    const chosen = keepSelected && gems.items.find(item => item.id === gems.selected);
    if (chosen && !chosen.damaged) gemDetail(chosen).catch(gemError);
  }
  async function gemLoad(key) {
    gemViewCache = null;
    gemStop(); gems.account = key; gems.loaded = false; gems.items = []; gems.details.clear(); gems.selected = ''; gems.page = 1; gems.revision++; gems.status = key ? '正在读取缓存…' : '等待登录'; gemRender();
    if (!key) return;
    try { const saved = await record(gemCacheKey(key)); if (key !== identity() || key !== gems.account) return; gems.items = saved?.items || []; gems.loaded = true; gems.status = `${gems.items.length} 颗技能石`; gemRender(); gemSync(); }
    catch (e) { gemError(e); }
  }
  function mountGems() {
    if (document.hidden) return;
    const tab = [...document.querySelectorAll('[role="tab"]')].find(t => t.textContent.trim() === '技能石');
    const pane = tab && document.getElementById(tab.getAttribute('aria-controls'));
    const active = !!pane && tab.getAttribute('aria-selected') === 'true', entered = active && !gemActive;
    if (!active) { if (gemActive) gemStop(); gemActive = false; return; }
    gemActive = true;
    if (!gemPanel?.isConnected || gemHost !== pane) { gemHost?.classList.remove('sm-gem-replaced'); gemPanel?.remove(); gemHost = pane; gemPanel = el('section', { id: 'fpoe-gem-manager' }); pane.prepend(gemPanel); gemRender(); }
    const key = identity(); if (key !== gems.account) gemLoad(key); else if (entered && gems.loaded) gemSync();
    if (gemRenderDeferred) gemRender(true);
    if (backgroundGemSync && gems.loaded) { backgroundGemSync = false; gemSync(); }
  }

  let backpackView = null;
  const backpackRowSelector = '.backpack > .equipment-container';
  const backpackSizeKey = 'fpoeBackpackDisplaySize';
  const backpackSizeOptions = [30, 60, 90, 120, 150, 180];
  const isBackpackDisplaySize = n => Number.isInteger(n) && n >= 30 && n <= 180;

  function nativeBackpackPager(pane) {
    return walkNativeTree(vnode => {
      const props = vnode.props;
      if (vnode.component && vnode.el?.nodeType && pane.contains(vnode.el)
        && Number(props?.['default-page-size']) === Core.nativeBackpackSize
        && typeof props.onChange === 'function' && typeof props['onUpdate:current'] === 'function'
        && Object.hasOwn(vnode.component.props, 'pageSize')) return vnode.component;
    });
  }

  function paintBackpackSize(view, message = '') {
    view.sizeSelect.value = backpackSizeOptions.includes(view.displaySize) ? String(view.displaySize) : 'custom';
    view.customSize.hidden = view.sizeSelect.value !== 'custom';
    if (!view.customSize.hidden) view.sizeInput.value = view.displaySize;
    view.sizeStatus.textContent = message;
  }

  function changeBackpackSize(view, size) {
    const pager = view.pager = nativeBackpackPager(view.pane);
    if (!isBackpackDisplaySize(size) || !pager) {
      paintBackpackSize(view, '当前页面无法调整每页数量');
      return;
    }
    clearTimeout(view.sizeTimer);
    view.displaySize = size;
    view.sizeRequest++;
    view.mergedPage = null;
    view.pageRows.clear();
    view.pageLoads.clear();
    pager.props.pageSize = size;
    paintBackpackSize(view);
    pager.vnode.props['onUpdate:current'](1);
    if (size === Core.nativeBackpackSize) localStorage.setItem(backpackSizeKey, String(size));
    else {
      const expected = view.sizeRequest;
      view.sizeTimer = setTimeout(() => {
        if (backpackView !== view || view.sizeRequest !== expected) return;
        view.displaySize = Core.nativeBackpackSize;
        pager.props.pageSize = Core.nativeBackpackSize;
        paintBackpackSize(view, '未能接入原生背包查询，请刷新后再试');
      }, 2000);
    }
    pager.vnode.props.onChange();
  }

  function routeBackpackDisplayPage(args, baseFetch, receiver) {
    const view = backpackView;
    if (!view || view.displaySize === Core.nativeBackpackSize || view.account !== account
      || !view.pane.isConnected || view.pane.getAttribute('aria-hidden') === 'true') return;
    const [source, options] = args;
    if (options?.fpoeAssistantSync || options?.fpoeStashSync
      || (options?.method || source?.method || 'GET').toUpperCase() !== 'GET') return;
    let url;
    try { url = new URL(source?.url ?? source, location.href); } catch { return; }
    const requestedPage = Number(url.pathname.match(/^\/api\/character\/backpack\/([1-9]\d*)$/)?.[1]);
    if (url.origin !== location.origin || !Number.isSafeInteger(requestedPage)
      || url.searchParams.get('storage') !== 'false' || url.searchParams.has('pageSize')) return;
    // Only the native backpack component calls this with storage=false. Other
    // inventory readers, including this manager's own scans, keep server pages.
    if (!/\/game-core~Mercenaries~Market~Main~Kingsmarch~Expedition~Delve~AnimateGuardian-[\w-]+\.js:/.test(new Error().stack || '')) return;

    clearTimeout(view.sizeTimer);
    const generation = ++view.sizeRequest;
    const size = view.displaySize, stamp = Date.now();
    const auth = token();
    const current = () => backpackView === view && view.sizeRequest === generation && token() === auth;
    const timeout = AbortSignal.timeout(15000);
    const originalSignal = options?.signal ?? source?.signal;
    const signal = originalSignal ? AbortSignal.any([timeout, originalSignal]) : timeout;
    const responseFor = async serverPage => {
      if (!current()) throw Error('已切换背包查询');
      const serverUrl = new URL(url);
      serverUrl.pathname = '/api/character/backpack/' + serverPage;
      const request = source instanceof Request ? new Request(serverUrl, source) : serverUrl.href;
      const response = await Reflect.apply(baseFetch, receiver, [request, { ...options, signal }]);
      const payload = await response.json();
      if (!response.ok || payload?.success !== true) throw Error('原生背包读取失败');
      return payload;
    };
    return Core.collectBackpackDisplayPage(responseFor, requestedPage, size).then(({ page, payload }) => {
      if (current()) {
        if (page !== requestedPage) view.pager?.vnode.props['onUpdate:current'](page);
        view.mergedPage = { page, items: payload.data.items };
        for (const item of payload.data.items) rememberNativeStorage(view.account, item.id, false, stamp);
        rememberBackpackPage({ account: view.account, stamp }, payload.data.items);
        localStorage.setItem(backpackSizeKey, String(size));
        paintBackpackSize(view);
      }
      return Response.json(payload);
    }).catch(() => {
      if (!current()) return Response.json({ success: false, message: '已切换背包查询' });
      view.displaySize = Core.nativeBackpackSize;
      view.mergedPage = null;
      if (view.pager && !view.pager.isUnmounted) view.pager.props.pageSize = Core.nativeBackpackSize;
      localStorage.setItem(backpackSizeKey, String(Core.nativeBackpackSize));
      paintBackpackSize(view, '合并读取失败，已恢复每页 30 件');
      return Reflect.apply(baseFetch, receiver, args);
    });
  }

  function addBackpackSizeControl(view) {
    const label = '背包每页数量';
    view.sizeSelect = select([...backpackSizeOptions.map(size => [String(size), size + ' 件']), ['custom', '自定义']], '30');
    view.sizeSelect.setAttribute('aria-label', label);
    view.sizeSelect.addEventListener('change', () => {
      if (view.sizeSelect.value === 'custom') {
        view.customSize.hidden = false;
        view.sizeInput.value = view.displaySize;
        view.sizeInput.focus();
      } else changeBackpackSize(view, Number(view.sizeSelect.value));
    });
    view.sizeInput = input(30, { type: 'number', min: 30, max: 180, step: 1, required: true, 'aria-label': '自定义背包每页数量' });
    view.customSize = el('form', { className: 'sm-backpack-custom-size', hidden: true, onsubmit: event => {
      event.preventDefault();
      if (view.sizeInput.reportValidity()) changeBackpackSize(view, view.sizeInput.valueAsNumber);
    } }, view.sizeInput, el('button', { type: 'submit', className: 'ant-btn ant-btn-default ant-btn-sm' }, '应用'));
    view.sizeStatus = el('span', { className: 'sm-backpack-status', role: 'status' });
    view.nav.append(el('label', { className: 'sm-backpack-size' }, '每页', view.sizeSelect), view.customSize, view.sizeStatus);
  }

  function resetBackpackView() {
    const view = backpackView;
    if (!view) return;
    backpackView = null;
    clearTimeout(view.sizeTimer);
    if (view.pager && !view.pager.isUnmounted && view.displaySize !== Core.nativeBackpackSize) {
      view.pager.props.pageSize = Core.nativeBackpackSize;
    }
    view.controller.abort();
    if (view.frame !== null) cancelAnimationFrame(view.frame);
    view.nav.remove();
    view.pane.querySelectorAll('.sm-backpack-filtered,.sm-backpack-batch').forEach(node => {
      node.classList.remove('sm-backpack-filtered', 'sm-backpack-batch');
    });
  }
  function backpackRows(view) {
    const rows = new Map([...view.pane.querySelectorAll(backpackRowSelector)].map(row => [row, {}]));
    if (!rows.size) return rows;
    walkNativeTree(vnode => {
      const node = vnode.el;
      const row = node?.nodeType === 1 && node.closest(backpackRowSelector);
      const entry = rows.get(row);
      if (!entry) return;
      const props = vnode.component?.props || vnode.props;
      const item = props?.equipment;
      const id = item?.id || props?.equipmentId || (view.snapshots.has(vnode.key) ? vnode.key : null);
      if (typeof id !== 'string' || !id) return;
      if (entry.id && entry.id !== id) return;
      entry.id = id;
      if (item?.equipmentType != null && typeof item.name === 'string') entry.item = item;
    });
    const key = backpackPageKey(view, rows);
    const page = view.pageRows.get(key);
    if (page && [...rows.keys()].some((row, index) => page.rows[index] !== row)) {
      view.pageRows.delete(key); view.pageLoads.delete(key);
      return rows;
    }
    if (page) {
      const names = new Map();
      for (const item of page.items) names.set(item.name.trim(), (names.get(item.name.trim()) || 0) + 1);
      [...rows].forEach(([, entry], index) => {
        const item = page.items[index];
        if (!entry.id && names.get(item.name.trim()) === 1) Object.assign(entry, { id: item.id, item });
      });
    }
    return rows;
  }
  function backpackPageKey(view, rows) {
    const page = view.pane.querySelector('.ant-pagination-item-active')?.textContent.trim() || '1';
    const names = [...rows.keys()].map(row => row.querySelector('.equip-name')?.textContent.trim() || '');
    return JSON.stringify([page, names]);
  }
  function loadVisibleBackpackPage(view, rows) {
    const key = backpackPageKey(view, rows);
    if (view.pageLoads.has(key)) return view.pageLoads.get(key);
    const [page, names] = JSON.parse(key);
    if (!names.length || names.some(name => !name) || !/^\d+$/.test(page)) return;
    const merged = view.mergedPage;
    if (view.displaySize !== Core.nativeBackpackSize) {
      if (!view.pageRows.has(key) && merged?.page === Number(page) && merged.items.length === names.length
        && merged.items.every((item, index) => item?.name?.trim() === names[index])) {
        view.pageRows.set(key, { rows: [...rows.keys()], items: merged.items });
        if (view.pageRows.size > 4) view.pageRows.delete(view.pageRows.keys().next().value);
        if (view.matcher) queueBackpackRefresh(view);
      }
      return;
    }
    // Replay only a same-origin read already made by the page, for this page number.
    const path = '/api/character/backpack/' + page;
    const url = [...performance.getEntriesByType('resource')].reverse().map(entry => {
      try { return new URL(entry.name, location.href); } catch { return null; }
    }).find(candidate => candidate?.origin === location.origin && candidate.pathname === path && candidate.searchParams.get('storage') !== 'true');
    if (!url) return;
    const stamp = Date.now(), signal = AbortSignal.any([view.controller.signal, AbortSignal.timeout(12000)]);
    const result = request(url.pathname + url.search, signal, true).then(data => {
      if (backpackView !== view || signal.aborted || !Array.isArray(data?.items)) return;
      if (data.items.length === names.length && data.items.every((item, i) => item?.id && item.equipmentType != null && item?.name?.trim() === names[i])) {
        view.pageRows.set(key, { rows: [...rows.keys()], items: data.items });
        if (view.pageRows.size > 4) view.pageRows.delete(view.pageRows.keys().next().value);
        rememberBackpackPage({ account: view.account, stamp }, data.items);
      }
    }).catch(() => {}).finally(() => {
      view.pageLoads.set(key, null);
      if (view.pageLoads.size > 12) view.pageLoads.delete(view.pageLoads.keys().next().value);
      if (backpackView === view && view.matcher) queueBackpackRefresh(view);
    });
    view.pageLoads.set(key, result);
    return result;
  }
  function rememberBackpackPage(meta, items) {
    const view = backpackView;
    if (!view || view.account !== meta.account || !Array.isArray(items)) return;
    for (const item of items) {
      if (typeof item?.id !== 'string' || item.equipmentType == null || (view.snapshots.get(item.id)?.stamp ?? 0) > meta.stamp) continue;
      view.snapshots.delete(item.id);
      view.snapshots.set(item.id, { item, stamp: meta.stamp });
    }
    while (view.snapshots.size > Math.max(120, view.displaySize * 2)) view.snapshots.delete(view.snapshots.keys().next().value);
    if (view.matcher) queueBackpackRefresh(view);
  }
  function queueBackpackRefresh(view) {
    if (view.frame !== null || document.hidden) return;
    view.frame = requestAnimationFrame(() => {
      view.frame = null;
      if (backpackView === view) refreshBackpackFilter(view);
    });
  }
  function backpackItem(view, entry) {
    return entry.item || view.snapshots.get(entry.id)?.item;
  }
  function readBackpackDetail(view, id) {
    if (!id || view.controller.signal.aborted) return;
    if (view.pending.has(id) || view.failed.has(id)) return view.pending.get(id);
    const stamp = Date.now(), signal = AbortSignal.any([view.controller.signal, AbortSignal.timeout(12000)]);
    const pending = request('/api/equipment/' + encodeURIComponent(id), signal, true).then(data => {
      const item = Core.equipmentSnapshots(data).find(candidate => candidate.id === id);
      if (item && backpackView === view && !signal.aborted) rememberBackpackPage({ account: view.account, stamp }, [item]);
      else view.failed.add(id);
    }).catch(() => { view.failed.add(id); }).finally(() => {
      view.pending.delete(id);
      if (backpackView === view && view.matcher && !view.controller.signal.aborted) queueBackpackRefresh(view);
    });
    view.pending.set(id, pending);
    return pending;
  }
  async function itemsForBackpackEditor(view) {
    if (backpackView !== view) return [];
    let rows = backpackRows(view);
    if ([...rows.values()].some(entry => !entry.id)) await loadVisibleBackpackPage(view, rows);
    rows = backpackRows(view);
    const entries = [...rows.values()];
    await Promise.all(entries.map(entry => backpackItem(view, entry) ? null : readBackpackDetail(view, entry.id)));
    if (backpackView !== view) return [];
    return entries.map(entry => backpackItem(view, entry)).filter(Boolean);
  }
  function refreshBackpackFilter(view) {
    if (!view.pane.isConnected || view.account !== identity()) { resetBackpackView(); return; }
    if (view.rule !== filter) {
      view.rule = filter;
      view.matcher = Object.keys(filter).length ? Core.createMatcher(filter) : null;
      view.failed.clear(); view.pageLoads.clear();
    }
    const { matcher, status, clear, edit } = view;
    const batch = [...view.pane.querySelectorAll('.toolbox button')].find(node => node.textContent.replace(/\s+/g, '') === '批量');
    batch?.classList.toggle('sm-backpack-batch', !!matcher);
    clear.hidden = !matcher;
    edit.setAttribute('aria-pressed', String(!!matcher));
    if (!matcher) {
      view.pane.querySelectorAll('.sm-backpack-filtered').forEach(row => row.classList.remove('sm-backpack-filtered'));
      if (status.textContent) status.textContent = '';
      return;
    }
    let matches = 0, unread = 0, loading = 0;
    const rows = backpackRows(view);
    const pageLoading = [...rows.values()].some(entry => !entry.id) && loadVisibleBackpackPage(view, rows);
    for (const [row, entry] of rows) {
      const item = backpackItem(view, entry);
      const matched = item && matcher(item);
      row.classList.toggle('sm-backpack-filtered', !!item && !matched);
      if (matched) matches++;
      if (!item) {
        unread++;
        if (readBackpackDetail(view, entry.id)) loading++;
      }
    }
    const message = '当前页命中 ' + matches + ' / ' + rows.size
      + (loading || pageLoading ? ' · 正在读取装备资料' : unread ? ' · ' + unread + ' 件资料未读到，仍显示' : '');
    if (status.textContent !== message) status.textContent = message;
  }
  function setSharedEquipmentFilter(value) {
    if (value === filter) return;
    filter = value; page = 1; selected.clear(); render();
    if (backpackView) refreshBackpackFilter(backpackView);
  }
  function mountBackpack() {
    const tab = [...document.querySelectorAll('[role="tab"][aria-selected="true"]')].find(node => node.textContent.trim() === '装备背包');
    const pane = tab && document.getElementById(tab.getAttribute('aria-controls'));
    const toolbox = pane?.querySelector('.toolbox'), key = identity();
    if (backpackView && (backpackView.pane !== pane || backpackView.account !== key || !backpackView.nav.isConnected)) resetBackpackView();
    if (!toolbox || !key || key !== account) return;
    if (!backpackView) {
      const nav = el('div', { className: 'sm-backpack-tools' });
      const view = backpackView = { account: key, pane, nav, controller: new AbortController(),
        displaySize: Core.nativeBackpackSize, sizeRequest: 0, mergedPage: null,
        snapshots: new Map(), pending: new Map(), failed: new Set(), pageRows: new Map(), pageLoads: new Map(), frame: null };
      view.edit = button('高级筛选', () => {
        view.failed.clear();
        for (const [key, request] of view.pageLoads) if (!request) view.pageLoads.delete(key);
        editFilter(filter, setSharedEquipmentFilter, null, () => itemsForBackpackEditor(view));
      }, { className: 'ant-btn ant-btn-default ant-btn-sm' });
      view.clear = button('清空高级筛选', () => setSharedEquipmentFilter({}),
        { className: 'ant-btn ant-btn-default ant-btn-sm', hidden: true });
      view.status = el('span', { role: 'status', className: 'sm-backpack-status', title: '清空高级筛选后可使用原生批量操作' });
      nav.append(button('装备筛选台', openEquipmentWorkbench, { className:'ant-btn ant-btn-default ant-btn-sm' }), view.edit, view.clear, view.status);
      addBackpackSizeControl(view);
      toolbox.after(nav);
      const saved = Number(localStorage.getItem(backpackSizeKey));
      if (isBackpackDisplaySize(saved) && saved > Core.nativeBackpackSize) changeBackpackSize(view, saved);
    }
    refreshBackpackFilter(backpackView);
  }

  function mount() {
    if (document.hidden) return;
    disposeDetachedNative();
    if (panel && !panel.isConnected) { panel = null; inventoryViewCache = filteredViewCache = tabTreeCache = null; pendingCardUpdates.clear(); }
    mountBackpack();
    mountGems();
    mountRecombinatorTabs();
    const tab = [...document.querySelectorAll('[role="tab"]')].find(t => t.textContent.trim() === '储藏装备');
    const pane = tab && document.getElementById(tab.getAttribute('aria-controls'));
    if (!pane || tab.getAttribute('aria-selected') !== 'true') { cancelPageRefresh(); return; }
    if (!panel?.isConnected || host !== pane) {
      host?.classList.remove('sm-replaced'); panel?.remove(); host = pane;
      panel = el('section', { id: 'fpoe-stash-manager' }); host.prepend(panel); render(); loadFormatters();
    } else if (renderDeferred) render();
    if (initialized && !syncing && (deferredSync || backgroundSyncKind)) {
      const kind = backgroundSyncKind || 'incremental'; deferredSync = false; backgroundSyncKind = null; sync(kind);
    }
  }
  function affectsMount(record) {
    const target = record.target;
    if (panel?.contains(target) || gemPanel?.contains(target) || target.closest?.('.sm-dialog,.sm-recombinator-tabs,.sm-picker-card,.sm-jewel-tools,.sm-backpack-tools')) return false;
    if (record.type === 'attributes') return record.attributeName === 'aria-selected' || !!target.closest?.('.jewel-workbench,.equipment-picker-screen')
      || target.matches?.('.recombinator-shell,.ant-modal,.ant-modal-wrap,.jewel-workbench')
      || !!(recombinatorSession && target.contains(recombinatorSession.shell));
    const selector = '[role="tab"],[role="tabpanel"],.recombinator-shell,.equipment-picker-screen,.candidate-toolbar,.candidate-source-tabs,.candidate-grid,.candidate-item,.jewel-workbench,.jewel-list,.inventory-panel,.ant-segmented-item,.sm-dialog,.backpack-container,.backpack';
    if (target.matches?.(selector)) return true;
    return [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 && (node.matches(selector) || node.querySelector(selector)
      || node === panel || node === gemPanel || node.contains(panel) || node.contains(gemPanel)));
  }
  // Only the manager's read/render work sleeps. Mutation replies and their
  // IndexedDB transactions continue normally, including while items are packed.
  let backgroundTimer, backgroundPoll, mountObserver, mountFrame = null, shellObserver;
  let backgroundBroadcastAccount = '', backgroundSyncKind = null, backgroundGemSync = false, gemRenderDeferred = false;
  const sleepingPanels = new WeakMap();
  const mountObserverOptions = { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed', 'aria-disabled', 'class', 'style', 'hidden', 'aria-hidden'] };
  function deferBackgroundSync(kind) {
    if (backgroundSyncKind !== 'full') backgroundSyncKind = kind;
  }
  function scheduleBackgroundCleanup() {
    if (!document.hidden || backgroundTimer) return;
    backgroundTimer = setTimeout(() => { backgroundTimer = null; releaseInactiveMemory(); }, 30000);
  }
  function sleepPanel(node) {
    if (!node?.isConnected || sleepingPanels.has(node)) return;
    sleepingPanels.set(node, {
      account, minHeight: node.style.minHeight, scrollTop: node.scrollTop,
      inputs: [...node.querySelectorAll('input:not([type=checkbox])')].map(input => [input.getAttribute('aria-label'), input.value]),
      rows: [...node.querySelectorAll('.sm-tabs')].map(row => [row.getAttribute('aria-label'), row.scrollLeft])
    });
    node.style.minHeight = node.getBoundingClientRect().height + 'px';
    node.replaceChildren();
  }
  function restoreSleepingPanel(node) {
    const saved = sleepingPanels.get(node);
    if (!saved) return;
    sleepingPanels.delete(node); node.style.minHeight = saved.minHeight;
    if (saved.account !== account) return;
    for (const input of node.querySelectorAll('input:not([type=checkbox])')) {
      const value = saved.inputs.find(([label]) => label === input.getAttribute('aria-label'));
      if (value) input.value = value[1];
    }
    for (const row of node.querySelectorAll('.sm-tabs')) row.scrollLeft = saved.rows.find(([label]) => label === row.getAttribute('aria-label'))?.[1] || 0;
    node.scrollTop = saved.scrollTop;
  }
  function releaseInactiveMemory() {
    clearTimeout(pagePrefetchTimer); pagePrefetchTimer = null;
    if (!document.hidden) return;
    if (loadingAccount || syncing || gems.busy || storageBatchBusy || pendingMoves.size || equipmentWrites.size || operationControllers.size) {
      scheduleBackgroundCleanup(); return;
    }
    inventoryViewCache = filteredViewCache = tabTreeCache = gemViewCache = null;
    observedEquipment.clear(); gems.details.clear(); pendingCardUpdates.clear();
    // Native card apps may own a teleported crafting modal. Preserve its owner
    // until the user closes it; backgrounding must never close that workflow.
    const openDialog = [...document.querySelectorAll('.ant-modal,.ant-modal-wrap,.recombinator-shell,.sm-dialog[open],dialog[open]')].some(recombinatorVisible);
    if (!openDialog) {
      sleepPanel(panel); sleepPanel(gemPanel);
      gemDisposeDetails(); disposeDetachedNative();
      renderDeferred = gemRenderDeferred = true;
    } else scheduleBackgroundCleanup();
    Core.packItems(state, scheduleBackgroundCleanup);
    Core.packItems(gems, scheduleBackgroundCleanup);
  }
  function pollForeground() {
    clearTimeout(backgroundPoll);
    if (document.hidden) return;
    backgroundPoll = setTimeout(() => {
      if (document.hidden) return;
      checkAccount(); mountGems(); applyTheme(); pollForeground();
    }, document.hasFocus() ? 1000 : 5000);
  }
  function watchSleepingRecombinator() {
    shellObserver?.disconnect();
    if (!recombinatorSession) return;
    shellObserver ||= new MutationObserver(() => {
      if (recombinatorSession && !recombinatorVisible(recombinatorSession.shell)) {
        resetRecombinatorCache(true); shellObserver.disconnect(); scheduleBackgroundCleanup();
      }
    });
    for (let node = recombinatorSession.shell; node; node = node.parentElement) shellObserver.observe(node,
      { childList: true, attributes: true, attributeFilter: ['style', 'hidden', 'aria-hidden'] });
  }
  async function resumeForeground() {
    clearTimeout(backgroundTimer); backgroundTimer = null;
    shellObserver?.disconnect();
    if (document.hidden) return;
    mountObserver?.observe(document.body, mountObserverOptions);
    pollForeground();
    await checkAccount();
    if (document.hidden) return;
    const key = backgroundBroadcastAccount; backgroundBroadcastAccount = '';
    if (key === account) await receiveStorageBroadcast(key);
    if (document.hidden) return;
    if (recombinatorSession && !recombinatorVisible(recombinatorSession.shell)) resetRecombinatorCache(true);
    mount(); applyTheme(); checkInventoryTotal();
  }
  function suspendBackground() {
    if (!document.hidden) return;
    clearTimeout(backgroundPoll); mountObserver?.disconnect();
    if (mountFrame !== null) { cancelAnimationFrame(mountFrame); mountFrame = null; }
    if (renderFrame !== null) { cancelAnimationFrame(renderFrame); renderFrame = null; renderPreserve = true; renderDeferred = true; }
    if (cardUpdateFrame !== null) { cancelAnimationFrame(cardUpdateFrame); cardUpdateFrame = null; renderDeferred = true; }
    pendingCardUpdates.clear(); cancelPageRefresh();
    // A full scan can take minutes. Backgrounding must not discard its pages
    // and queue another scan from page one; let the existing read finish.
    if (syncing && syncKind !== 'full' && !syncMeter) { deferBackgroundSync(syncKind); controller?.abort(); }
    if (gems.busy) { backgroundGemSync = true; gemController?.abort(); }
    watchSleepingRecombinator(); scheduleBackgroundCleanup();
  }
  function updateVisibility() {
    if (document.hidden) suspendBackground();
    else resumeForeground().catch(error => { notice = error.message; syncError = true; updateStatus(); });
  }
  function start() {
    document.documentElement.dataset.fpoeStashObserver = '1';
    document.head.append(el('style', {}, `
      .sm-wb-native-host{position:fixed;bottom:14px;left:14px;z-index:850}.sm-wb-native-host>.sm-native-actions,.sm-wb-native-host>.sm-native-menu-action{position:absolute;left:-10000px;pointer-events:none}
      .sm-wb-return{padding:7px 12px;background:#273622;border:1px solid #86ac71;border-radius:5px;color:#fff;cursor:pointer}
      .sm-wb-native-note{padding:6px 12px;background:#362a14;color:#ffeab3;font-size:.88em;margin:0}
      .sm-wb-selectrow{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:start}.sm-wb-selectrow>input{margin-top:13px}
      .sm-wb .sm-wb-selection{padding:7px 0;border-block:1px solid var(--wb-border)}.sm-wb .sm-wb-selection button,.sm-wb .sm-wb-rowactions button{font-size:.88em;min-height:29px;padding:3px 7px}
      .sm-dialog.sm-wb{width:min(1450px,96vw);max-width:none;max-height:92dvh;padding:22px;box-sizing:border-box;--wb-surface:#202520;--wb-border:#434b40;--wb-text:#e9ece3;--wb-muted:#a8b2a0;--wb-active:#b7d993;--wb-on:#172115;background:#151a16;color:var(--wb-text);border-color:var(--wb-border)}
      .sm-dialog.sm-wb[data-sm-theme=light]{--wb-surface:#fff;--wb-border:#cdd9ca;--wb-text:#273125;--wb-muted:#596951;--wb-active:#385a2a;--wb-on:#fff;background:#f1f6ef}
      .sm-wb .sm-head{background:inherit}.sm-wb .sm-head strong{font-size:22px;letter-spacing:.04em}.sm-wb h2{margin:0;font-size:15px;letter-spacing:.04em}
      .sm-wb input,.sm-wb select,.sm-wb button{border:1px solid var(--wb-border);border-radius:5px;background:var(--wb-surface);color:var(--wb-text);padding:6px 9px;min-height:34px;box-sizing:border-box;font:inherit}
      .sm-wb button{cursor:pointer}.sm-wb button:disabled{cursor:default;opacity:.45}.sm-wb button:hover:not(:disabled){border-color:var(--wb-active)}
      .sm-wb :is(button,input,select):focus-visible{outline:2px solid var(--wb-active);outline-offset:2px}
      .sm-wb button.sm-wb-primary{background:var(--wb-active);color:var(--wb-on);border-color:var(--wb-active);font-weight:700}
      .sm-wb [hidden]{display:none!important}.sm-wb label{margin:0}.sm-wb input[type=checkbox]{min-height:0;accent-color:var(--wb-active)}
      .sm-wb-inventory,.sm-wb-note,.sm-wb-item small{color:var(--wb-muted);font-size:.87em}
      .sm-wb-inventory{padding:8px 0 12px}.sm-wb-setup{border-block:1px solid var(--wb-border);padding:9px 0;margin-bottom:14px}
      .sm-wb-layout{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);align-items:start;gap:14px}
      .sm-wb-form,.sm-wb-results{background:var(--wb-surface);border:1px solid var(--wb-border);border-radius:8px;padding:13px;min-width:0}
      .sm-wb-results{position:sticky;top:4px}.sm-wb-actions,.sm-wb-sectionhead{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
      .sm-wb-sectionhead{justify-content:space-between}.sm-wb-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:10px 0}
      .sm-wb-fields label{display:grid;gap:4px;align-items:stretch;color:var(--wb-muted);font-size:.88em}
      .sm-wb-fields :is(input,select){width:100%;min-width:0}.sm-wb-properties{margin:9px 0 14px;padding:8px;border-block:1px solid var(--wb-border)}
      .sm-wb-properties summary,.sm-wb-item summary{cursor:pointer}.sm-wb-ranges{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin-top:8px}
      .sm-wb-ranges>div{display:grid;grid-template-columns:minmax(75px,1fr) 70px 70px;gap:4px;align-items:center;font-size:.88em}.sm-wb-ranges input{width:100%;min-width:0}
      .sm-wb-group{border:1px solid var(--wb-border);border-radius:7px;margin-top:9px;padding:9px}.sm-wb-grouphead{border-bottom:1px solid var(--wb-border);padding-bottom:8px}
      .sm-wb-actions input[type=number]{width:105px}.sm-wb-toggle{white-space:nowrap}.sm-wb-row{padding:8px 0;border-bottom:1px solid var(--wb-border);margin-bottom:7px}
      .sm-wb-rowtop{display:grid;grid-template-columns:auto minmax(110px,1fr) minmax(85px,.42fr) 72px auto;gap:5px;align-items:center}
      .sm-wb-rowtop>*{min-width:0}.sm-wb-stat{text-align:left;white-space:normal;overflow-wrap:anywhere}.sm-wb-rowextra{padding-top:6px}.sm-wb-footer{margin-top:14px;padding-top:9px;border-top:1px solid var(--wb-border)}
      .sm-wb-item{border-top:1px solid var(--wb-border);padding:8px 0}.sm-wb-item summary small{display:block;margin:4px 0 0 15px}.sm-wb-itemdetail{padding:2px 0 0 15px}
      .sm-wb-itemdetail ul{padding-left:18px}.sm-wb-item .sm-wb-rarity-2{color:#8da4ef}.sm-wb-item .sm-wb-rarity-3{color:#dbc46d}.sm-wb-item .sm-wb-rarity-4{color:#d4a17a}
      .sm-wb[data-sm-theme=light] .sm-wb-item :is(.sm-wb-rarity-2,.sm-wb-rarity-3,.sm-wb-rarity-4){color:var(--wb-text)}
      .sm-wb-results>.sm-wb-actions{justify-content:center;margin-top:10px}.sm-wb .sm-wb-resultlist{max-height:56dvh;overflow:auto}
      .sm-wb-picker input[type=search]{width:min(100%,560px);box-sizing:border-box}.sm-wb-statlist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      .sm-wb-statlist button{text-align:left;white-space:normal;overflow-wrap:anywhere}
      @media(max-width:980px){.sm-wb-layout{grid-template-columns:1fr}.sm-wb-results{position:static}.sm-wb .sm-wb-resultlist{max-height:none}}
      @media(max-width:650px){.sm-dialog.sm-wb{width:calc(100vw - 14px);padding:10px}.sm-wb-fields,.sm-wb-rowtop{grid-template-columns:repeat(2,minmax(0,1fr))}.sm-wb-ranges,.sm-wb-statlist{grid-template-columns:1fr}}

      .sm-backpack-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:6px 0 8px}
      .sm-backpack-size,.sm-backpack-custom-size{display:inline-flex;align-items:center;gap:5px;margin:0}
      .sm-backpack-size select,.sm-backpack-custom-size input{font:inherit;color:inherit;background:var(--ant-color-bg-container,Canvas);border:1px solid var(--ant-color-border,GrayText);border-radius:4px;padding:3px 5px}
      .sm-backpack-custom-size input{width:72px}
      .sm-backpack-status{font-size:.88em;opacity:.8}
      .sm-backpack-filtered,.sm-backpack-batch,.sm-backpack-tools [hidden]{display:none!important}
      .sm-picker-actions{display:flex;flex-flow:row nowrap;align-items:center;gap:6px;min-width:0;overflow-x:auto}.sm-picker-actions>button{flex:0 0 auto;width:auto;white-space:nowrap}.sm-picker-original{display:none!important}.sm-picker-row{min-width:0}.sm-picker-row>.sm-picker-card{box-sizing:border-box;width:100%;margin:0;padding:12px;border:1px solid #665638;border-radius:5px;background:#20201d;color:#ddd;display:flex;flex-direction:column;gap:8px;text-align:left;font:14px/1.5 system-ui}.sm-picker-card .sm-affixes{max-height:270px;overflow:auto}.sm-picker-card .sm-meta{color:#aaa}.sm-picker-card button,.sm-jewel-tools button,.sm-jewel-tools select{padding:5px 9px;cursor:pointer}.sm-picker-card button:disabled{cursor:default;opacity:.5}.sm-jewel-tools,.sm-recombinator-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:8px 0}.sm-picker-row[aria-pressed=true]>.sm-picker-card,.sm-picker-row.selected>.sm-picker-card{border-color:#dfb85a}.sm-picker-row .r4>strong{color:#af6025}.sm-picker-row .r3>strong{color:#eeee77}.sm-picker-row .r2>strong{color:#8888ff}.sm-picker-card:focus-within{outline:1px solid #dfb85a}
      #sm-sync-widget{position:fixed;right:16px;bottom:16px;z-index:2147483000;width:min(420px,calc(100vw - 48px));box-sizing:border-box;padding:12px;background:#202020;color:#eee;border:1px solid #aa8540;border-radius:8px;font:14px/1.5 system-ui;box-shadow:0 4px 20px #0008}#sm-sync-widget button{margin:6px 6px 0 0;padding:6px 10px;cursor:pointer}#sm-sync-widget progress{display:block;width:100%;margin-top:8px}
      .sm-gem-replaced>:not(#fpoe-gem-manager){display:none!important}
      #fpoe-gem-manager{--gem-border:#494132;--gem-gold:#c1a46c;--gem-bg:#181816;--gem-text:#c8c3b6;background:var(--gem-bg);color:var(--gem-text);padding:14px;border:1px solid var(--gem-border);border-radius:5px;font:14px/1.5 system-ui,sans-serif;text-align:left;color-scheme:dark}
      #fpoe-gem-manager *{box-sizing:border-box}
      #fpoe-gem-manager button,#fpoe-gem-manager input,#fpoe-gem-manager select{font:inherit;border:1px solid var(--gem-border);border-radius:3px;padding:6px 9px;background:#111210;color:var(--gem-gold);min-width:0}
      #fpoe-gem-manager button{cursor:pointer}#fpoe-gem-manager button:disabled{opacity:.4;cursor:default}
      #fpoe-gem-manager button:hover,#fpoe-gem-manager button[aria-pressed=true]{border-color:var(--gem-gold);background:#30291e}
      #fpoe-gem-manager .sm-gem-head{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--gem-border)}
      #fpoe-gem-manager .sm-gem-head strong{font-size:19px;color:var(--gem-gold)}
      #fpoe-gem-manager .sm-gem-status{flex:1;color:#a49a87;font-size:12px}
      #fpoe-gem-manager .sm-gem-layout{display:grid;grid-template-columns:128px minmax(240px,1fr) minmax(250px,330px);gap:14px;margin-top:14px;align-items:start}
      #fpoe-gem-manager .sm-gem-colors{display:flex;flex-direction:column;gap:8px}
      #fpoe-gem-manager .sm-gem-colors button{padding:12px 8px;text-align:left;border-left:3px solid var(--gem-color,var(--gem-gold))}
      #fpoe-gem-manager [data-color="1"]{--gem-color:#d75a58}#fpoe-gem-manager [data-color="2"]{--gem-color:#64b57a}#fpoe-gem-manager [data-color="3"]{--gem-color:#608fdf}#fpoe-gem-manager [data-color="0"]{--gem-color:#dbdad1}#fpoe-gem-manager [data-color="-1"]{--gem-color:#999}
      #fpoe-gem-manager .sm-gem-filters{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}#fpoe-gem-manager .sm-gem-filters input[type=number]{width:90px}#fpoe-gem-manager .sm-gem-filters input[type=search]{width:170px;flex:1}
      #fpoe-gem-manager .sm-gem-count{color:#a49a87;margin-bottom:8px;font-size:12px}
      #fpoe-gem-manager .sm-gem-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(66px,1fr));gap:3px;padding:7px;background:#0c0d0b;border:2px ridge #675633;min-height:100px;align-content:start}
      #fpoe-gem-manager .sm-gem-slot{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:86px;padding:5px 2px;border-color:#322f27;border-radius:0;background:radial-gradient(ellipse at 50% 40%,#292b24 0%,#11120f 70%);color:#c3bda9;overflow:hidden}
      #fpoe-gem-manager .sm-gem-slot.selected{outline:2px solid var(--gem-gold);outline-offset:-2px;background:#322b1d}
      #fpoe-gem-manager .sm-gem-slot.damaged{opacity:.5}#fpoe-gem-manager .sm-gem-slot:focus-visible{outline:2px solid white}
      #fpoe-gem-manager .sm-gem-shape{position:absolute;top:13px;width:27px;height:38px;clip-path:polygon(50% 0,91% 27%,85% 75%,50% 100%,15% 75%,9% 27%);background:conic-gradient(from 30deg,#fff8,var(--gem-color),#0007,var(--gem-color),#fff8,var(--gem-color));filter:drop-shadow(0 0 4px var(--gem-color));transform:rotate(18deg)}
      #fpoe-gem-manager .sm-gem-shape.support{clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);width:28px;height:28px;top:17px;transform:rotate(-15deg)}
      #fpoe-gem-manager .sm-gem-name{font-size:10px;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;line-height:16px}
      #fpoe-gem-manager .sm-gem-level{position:absolute;left:4px;top:1px;font-size:11px;color:#d5d2c8}#fpoe-gem-manager .sm-gem-quality{font-size:10px;line-height:14px;color:#b8a071}
      #fpoe-gem-manager .sm-gem-corrupted{position:absolute;right:3px;top:1px;color:#dc5959;font-size:10px}
      #fpoe-gem-manager .sm-gem-pagination{display:flex;gap:12px;justify-content:center;align-items:center;margin-top:12px}
      #fpoe-gem-manager .sm-gem-detail{position:sticky;top:10px;min-height:180px;padding:12px;border:1px solid var(--gem-border);background:#11120f;overflow-wrap:anywhere;max-height:85vh;overflow:auto;scrollbar-width:thin;user-select:text}
      #fpoe-gem-manager .sm-gem-detail .skill{max-width:100%;min-width:0}#fpoe-gem-manager .sm-gem-empty{grid-column:1/-1;text-align:center;padding:20px}
      #fpoe-gem-manager .sm-gem-back{display:none}
      @media(max-width:1000px){#fpoe-gem-manager .sm-gem-layout{grid-template-columns:110px minmax(220px,1fr)}#fpoe-gem-manager .sm-gem-detail{grid-column:1/-1;position:static}}
      @media(max-width:600px){#fpoe-gem-manager .sm-gem-layout{display:block}#fpoe-gem-manager .sm-gem-colors{flex-direction:row;flex-wrap:wrap;margin-bottom:12px}#fpoe-gem-manager .sm-gem-detail{margin-top:12px}}

      .sm-replaced > :not(#fpoe-stash-manager){display:none!important}
      #fpoe-stash-manager,.sm-dialog{--sm-bg:#141414;--sm-card:#1d1d1b;--sm-input:#101110;--sm-fg:#d1cdc3;--sm-muted:#9b917e;--sm-accent:#b29a69;--sm-border:#403b30;--sm-hover:#302a20;--sm-active:#423721;--sm-magic:#acaee0;--sm-rare:#ded379;--sm-unique:#c98c50;--sm-tags:#b89a6c;font:14px/1.5 system-ui,sans-serif;color:var(--sm-fg);background:var(--sm-bg);text-align:left;color-scheme:dark}
      #fpoe-stash-manager[data-sm-theme=light],.sm-dialog[data-sm-theme=light]{--sm-bg:#fff;--sm-card:#faf9f6;--sm-input:#fff;--sm-fg:#35332e;--sm-muted:#7b7467;--sm-accent:#8a6b35;--sm-border:#dfd8ca;--sm-hover:#f4efe5;--sm-active:#eee3cd;--sm-magic:#535ba5;--sm-rare:#827000;--sm-unique:#a35221;--sm-tags:#876936;color-scheme:light}
      #fpoe-stash-manager{padding:12px;border:1px solid var(--sm-border);border-radius:5px;min-height:240px}
      #fpoe-stash-manager.sm-native{min-height:0;padding:0;margin:0 0 8px;border:0;background:transparent}
      #fpoe-stash-manager.sm-native .sm-head{margin:0;justify-content:flex-end}
      #fpoe-stash-manager.sm-native .sm-head-space{display:none}
      #fpoe-stash-manager .sm-native-actions{flex:1 0 auto;min-width:0;font-size:12px}
      #fpoe-stash-manager .sm-native-bridge{display:none!important}
      #fpoe-stash-manager .sm-item-actions{display:flex;flex-wrap:nowrap;gap:3px;align-items:center}
      #fpoe-stash-manager .sm-item-action{flex-shrink:0;white-space:nowrap;font-size:12px;line-height:18px;padding:2px 4px;height:24px;min-height:24px;box-sizing:border-box;border-color:var(--sm-border);background:transparent;color:var(--sm-accent);border-radius:3px}
      .sm-dialog .sm-multi-toggle{position:sticky;top:0;z-index:1;display:block;width:100%;background:var(--sm-input);margin-bottom:6px}
      .sm-tagline{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px}.sm-tagline:empty{display:none}
      #fpoe-stash-manager .sm-affix-line{display:grid;grid-template-columns:2.5em minmax(0,1fr);column-gap:.4em;align-items:baseline}
      #fpoe-stash-manager .sm-affix-line.sm-affix-section-start{border-top:1px solid var(--sm-border);margin-top:0;padding-top:0}
      #fpoe-stash-manager .sm-affix-label{white-space:nowrap}
      #fpoe-stash-manager .sm-affix-line:has(.sm-veiled-affix){align-items:center}
      #fpoe-stash-manager .sm-native-name{min-width:0;cursor:pointer}
      #fpoe-stash-manager .sm-native-name .popover-content,#fpoe-stash-manager .sm-native-name .popover-content *{user-select:text!important;-webkit-user-select:text!important;-webkit-user-drag:none!important;cursor:text;font-weight:normal}
      #fpoe-stash-manager .sm-native-name .equip-name>*:not(.equip-name-text):not(.equipment-influences):not(.equipment-passive-bindings){display:none}
      #fpoe-stash-manager .sm-native-name .equip-name{display:flex;align-items:center;gap:.3em;min-width:0;white-space:normal;font:inherit;color:inherit}
      #fpoe-stash-manager .sm-native-name .equip-name>.equipment-influences{display:contents}
      #fpoe-stash-manager .sm-native-name .equip-name>.equipment-influences>.influence-icon{order:2;flex:0 0 1.25em;width:1.25em;height:1.25em;max-width:1.25em;object-fit:contain;margin:0;vertical-align:middle}
      #fpoe-stash-manager .sm-native-name .equip-name>.equipment-influences>.influence-icon:first-child,
      #fpoe-stash-manager .sm-native-name .equip-name>.equipment-influences>.influence-icon:nth-child(2):nth-last-child(n+2),
      #fpoe-stash-manager .sm-native-name .equip-name>.equipment-influences>.influence-icon:nth-child(3):nth-last-child(n+3){order:0}
      #fpoe-stash-manager .sm-native-name .equip-name>.equip-name-text{order:1;flex:1;min-width:0;overflow-wrap:anywhere}
      #fpoe-stash-manager .sm-view-list .sm-native-name .equip-name>.equip-name-text{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #fpoe-stash-manager .sm-native-name .equipment-container{display:block}
      #fpoe-stash-manager .sm-native-name .equip-name>.equipment-passive-bindings{display:inline-flex;align-items:center;gap:.15em;order:3;flex:none;font-size:.8em;line-height:1.25;padding:.1em .25em;border:1px solid var(--sm-accent);border-radius:3px;color:var(--sm-accent);background:var(--sm-active)}
      #fpoe-stash-manager .sm-native-name .equipment-passive-bindings svg{width:1em;height:1em}
      #fpoe-stash-manager .sm-card-foot:has(.sm-equipment-menu){overflow:visible}
      #fpoe-stash-manager .sm-equipment-menu{flex:none}
      #fpoe-stash-manager .sm-equipment-menu>summary{width:24px;height:24px;min-height:24px;box-sizing:border-box;line-height:18px;padding:2px 4px;font-size:12px}
      .sm-veiled-affix{display:flex;flex-direction:column;align-items:flex-start;max-width:100%}.sm-veiled-affix img{content-visibility:auto;contain-intrinsic-size:auto 220px auto 20px;display:block;height:20px;width:auto;max-width:100%;object-fit:contain}
      #fpoe-stash-manager .sm-fractured-affix,.sm-dialog .sm-fractured-affix{color:var(--fractured-color,#a29162)}
      #fpoe-stash-manager .sm-crafted-affix,.sm-dialog .sm-crafted-affix{color:var(--crafted-color,#00a8b5)}
      #fpoe-stash-manager .sm-corrupted,.sm-dialog .sm-corrupted{color:#f00}
      #fpoe-stash-manager .sm-copied{color:#189000}
      #fpoe-stash-manager .sm-hinekora{color:#d580e8}
      #fpoe-stash-manager[data-sm-theme=light] .sm-copied{color:#187000}
      #fpoe-stash-manager[data-sm-theme=light] .sm-hinekora{color:#8b329e}
      #fpoe-stash-manager .sm-corrupted-affix,.sm-dialog .sm-corrupted-affix{color:#ff0}
      #fpoe-stash-manager[data-sm-theme=light] .sm-corrupted,.sm-dialog[data-sm-theme=light] .sm-corrupted{color:#c00}
      #fpoe-stash-manager[data-sm-theme=light] .sm-corrupted-affix,.sm-dialog[data-sm-theme=light] .sm-corrupted-affix{color:#8a6900}
      #fpoe-stash-manager .sm-affix-text{min-width:0;overflow-wrap:anywhere;white-space:pre-line}
      .sm-field{display:flex;flex-direction:column;gap:6px;min-width:0;margin:8px 0}.sm-multi{position:relative;min-width:0;border:1px solid var(--sm-border);border-radius:4px;background:var(--sm-input)}.sm-multi summary{padding:6px;cursor:pointer;overflow-wrap:anywhere}.sm-multi[open]{z-index:5}.sm-multi-options{position:absolute;top:100%;left:0;min-width:100%;width:max-content;max-width:300px;max-height:240px;overflow:auto;padding:6px 10px;border:1px solid var(--sm-border);background:var(--sm-input);box-shadow:0 4px 12px #0005}.sm-dialog .sm-multi-options label{flex-direction:row;align-items:center;white-space:nowrap;margin:5px 0}
      .sm-manage-row{gap:7px;padding:8px;margin:6px 0}.sm-manage-row>input:not([type=color]){width:150px;min-width:80px;flex:1}.sm-manage-row>input[type=color]{width:34px;height:32px;padding:2px}.sm-manage-row>select{max-width:160px}.sm-manage-row label{margin:0}.sm-manage-row .sm-icon{padding:4px 8px}
      .sm-tab[data-drop=before]{box-shadow:-3px 0 var(--sm-accent)}.sm-tab[data-drop=after]{box-shadow:3px 0 var(--sm-accent)}.sm-tab[data-drop=inside]{outline:2px solid var(--sm-accent)}
      #fpoe-stash-manager *,.sm-dialog *{box-sizing:border-box}
      #fpoe-stash-manager button,.sm-dialog button{cursor:pointer;border:1px solid var(--sm-border);border-radius:4px;background:transparent;color:var(--sm-accent);padding:5px 10px;font:inherit}
      #fpoe-stash-manager button:hover,.sm-dialog button:hover{background:var(--sm-hover);border-color:var(--sm-accent)}
      #fpoe-stash-manager button:disabled{opacity:.4;cursor:default}
      #fpoe-stash-manager input,#fpoe-stash-manager select,.sm-dialog input,.sm-dialog select{background:var(--sm-input);color:var(--sm-fg);border:1px solid var(--sm-border);border-radius:4px;padding:6px;min-width:0;font:inherit}
      .sm-head,.sm-tools,.sm-tabs,.sm-pagination,.sm-card-title,.sm-card-foot{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      #fpoe-stash-manager>.sm-sticky-navigation{position:sticky;top:0;z-index:120;background:var(--sm-bg);padding:8px 0 1px;border-bottom:1px solid var(--sm-border)}
      .sm-head{margin-bottom:8px}.sm-head strong{color:var(--sm-accent);font-size:17px}.sm-head>.sm-tabs,.sm-head-space{flex:1}.sm-status[hidden]{display:none}.sm-status{display:block;color:var(--sm-muted);font-size:12px;overflow-wrap:anywhere}
      #fpoe-stash-manager .sm-icon{min-width:30px;padding:4px 8px;line-height:22px}.sm-refresh{font-size:22px!important}.sm-refresh[data-state=busy]{box-shadow:inset 0 -2px var(--sm-accent)}.sm-refresh[data-state=error]{color:#cf5947!important}
      .sm-hover{position:relative;flex:none}.sm-popover{display:none;position:absolute;right:0;top:100%;min-width:205px;padding:8px;border:1px solid var(--sm-border);border-radius:5px;background:var(--sm-bg);box-shadow:0 5px 20px #0003;z-index:100}.sm-hover:hover>.sm-popover,.sm-hover:focus-within>.sm-popover{display:flex;flex-direction:column;gap:6px}.sm-popover>button{text-align:left}.sm-popover small{color:var(--sm-muted);font-size:11px}.sm-size-menu input{width:110px}.sm-size-menu .sm-tools{margin:0;flex-wrap:nowrap}
      #fpoe-stash-manager .sm-card-foot{flex-wrap:nowrap;gap:3px;overflow-x:auto}
      #fpoe-stash-manager .sm-card-foot>.sm-icon{flex:0 0 24px;min-width:24px;width:24px;height:24px;min-height:24px;padding:2px 4px;line-height:18px;font-size:12px;box-sizing:border-box;border-radius:3px}
      .sm-tabs{margin:0}.sm-tab{border-top:3px solid!important}.sm-tab.active,#fpoe-stash-manager :is(.sm-icon,.sm-advanced-filter).active{background:var(--sm-active)!important;color:var(--sm-accent)!important}.sm-tab.over{outline:2px solid var(--sm-accent)}
      .sm-subtabs{padding:8px 0 8px 14px;border-left:2px solid var(--sm-border);border-bottom:1px solid var(--sm-border);margin:8px 0}.sm-subtabs .sm-tab{font-size:13px}.sm-tools{margin:10px 0}.sm-tools input[type=search]{width:240px;max-width:100%}.sm-count{margin-left:auto}
      .sm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:10px}
      .sm-card{background:var(--sm-card);border:1px solid var(--sm-border);border-top:2px solid var(--sm-muted);border-radius:5px;padding:10px;min-height:150px;display:flex;flex-direction:column;gap:5px;cursor:grab}
      .sm-card.selected{outline:2px solid var(--sm-accent)}.sm-card.r2{border-top-color:var(--sm-magic)}.sm-card.r3{border-top-color:var(--sm-rare)}.sm-card.r4{border-top-color:var(--sm-unique)}
      #fpoe-stash-manager .sm-item-name{padding:0;border:0;background:none;text-align:left;font-weight:normal;color:var(--sm-fg);flex:1;overflow-wrap:anywhere}
      #fpoe-stash-manager .r2 .sm-item-name{color:var(--sm-magic)}#fpoe-stash-manager .r3 .sm-item-name{color:var(--sm-rare)}#fpoe-stash-manager .r4 .sm-item-name{color:var(--sm-unique)}
      .sm-meta{font-size:12px;color:var(--sm-muted)}.sm-tags{color:var(--sm-tags);font-size:12px}.sm-affixes{font-size:12px;color:var(--sm-magic);flex:1;max-height:none;overflow:visible}.sm-card-foot{justify-content:space-between;color:var(--sm-muted);font-size:12px;margin-top:5px}
      #fpoe-stash-manager .sm-native-name .equip-name-text{font-weight:600}
      #fpoe-stash-manager .sm-view-list .sm-native-name{overflow:visible}
      #fpoe-stash-manager .sm-view-list .sm-card{min-width:0;max-width:100%;box-sizing:border-box}
      #fpoe-stash-manager .sm-view-list .sm-card-title{flex:1 1 0;max-width:100%}
      #fpoe-stash-manager .sm-view-list .sm-native-name{display:block;flex:1 1 0;width:0;min-width:0}
      #fpoe-stash-manager .sm-view-list .sm-native-name>.popover-container,
      #fpoe-stash-manager .sm-view-list .sm-native-name>.popover-container>div:first-child,
      #fpoe-stash-manager .sm-view-list .sm-native-name .equipment-container{display:block;width:100%;min-width:0;max-width:100%}
      #fpoe-stash-manager .sm-view-list .sm-native-name .equip-name{width:100%;max-width:100%;overflow:hidden}
      #fpoe-stash-manager .sm-view-list .sm-native-name>button{display:block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      #fpoe-stash-manager .sm-view-list .sm-card-foot{flex:0 0 auto}
      #fpoe-stash-manager .sm-view-list .sm-card-foot{overflow:visible}
      .sm-equipment-menu{position:relative}.sm-equipment-menu>summary{list-style:none;cursor:pointer}.sm-equipment-menu>summary::-webkit-details-marker{display:none}
      .sm-equipment-menu-body{position:absolute;right:0;top:100%;z-index:110;min-width:180px;padding:8px;border:1px solid var(--sm-border);border-radius:5px;background:var(--sm-bg);box-shadow:0 5px 20px #0005}
      #fpoe-stash-manager .sm-equipment-menu .sm-item-actions{flex-direction:column;align-items:stretch;overflow:visible}
      .sm-pagination{justify-content:center;margin-top:16px}.sm-empty{padding:48px;color:var(--sm-muted);grid-column:1/-1;text-align:center}
      .sm-dialog{border:1px solid var(--sm-border);border-radius:7px;padding:20px;width:min(1050px,94vw);max-height:88vh;overflow:auto}.sm-dialog::backdrop{background:#0008}.sm-dialog .sm-head{justify-content:space-between}.sm-dialog label{display:flex;gap:7px;align-items:center;margin:8px 0}.sm-dialog pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}
      .sm-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sm-fields label{flex-direction:column;align-items:stretch}.sm-filter-group,.sm-rule-row,.sm-detail-affix{border:1px solid var(--sm-border);border-radius:5px;padding:12px;margin:10px 0}.sm-rule-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.sm-rule-row input[type=number]{width:75px}
      .sm-manage-row input[aria-label="入库优先级"]{width:140px;min-width:140px;min-height:36px;box-sizing:border-box}
      .sm-condition{display:grid;grid-template-columns:repeat(auto-fit,minmax(108px,1fr));gap:8px;margin:10px 0}
      .sm-condition .sm-stat-button{min-width:0;white-space:normal;overflow-wrap:anywhere}
      .sm-filter-group .sm-tools input{width:85px}.sm-stat-values{padding-bottom:8px;border-bottom:1px solid var(--sm-border)}
      .sm-stat-results{display:grid;gap:6px}.sm-stat-results button{text-align:left;white-space:normal;overflow-wrap:anywhere}
      .sm-view-compact .sm-card{min-height:0}.sm-view-list .sm-card{min-height:0;background:transparent;border:0;padding:6px 0;flex-direction:row;align-items:center;gap:6px}.sm-view-list .sm-card>.sm-meta,.sm-view-list .sm-card>.sm-tags{display:none}.sm-view-list .sm-card-title{flex:1;min-width:0;flex-wrap:nowrap}.sm-view-list .sm-item-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sm-view-list .sm-card-foot{font-size:0;margin:0;padding:0}.sm-view-list .sm-card-foot .sm-icon{font-size:14px}.sm-view-list .sm-card.selected{outline:1px solid var(--sm-accent)}
      @media(max-width:700px){.sm-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.sm-condition{grid-template-columns:repeat(2,minmax(0,1fr))}.sm-grid{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}}
      #fpoe-stash-manager .sm-grid:not(.sm-view-list){container-type:inline-size;grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--sm-card-width,230px)),var(--sm-card-width,1fr)))}
      #fpoe-stash-manager .sm-grid:not(.sm-view-list) .sm-card{font-size:var(--sm-card-font,14px);height:auto;max-height:var(--sm-card-height,calc(min(100cqw,var(--sm-card-width,calc((100cqw - 40px) / 5))) * 1.2));box-sizing:border-box;min-width:0}
      #fpoe-stash-manager.sm-auto-card-width .sm-grid:not(.sm-view-list){grid-template-columns:repeat(5,minmax(0,1fr))}
      #fpoe-stash-manager .sm-card>.sm-affixes{min-height:0;max-height:none;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;scrollbar-color:var(--sm-border) transparent;overscroll-behavior:auto}
      #fpoe-stash-manager .sm-affixes::-webkit-scrollbar{width:4px}
      #fpoe-stash-manager .sm-affixes::-webkit-scrollbar-thumb{background:var(--sm-border);border-radius:4px}
      #fpoe-stash-manager .sm-card>:not(.sm-affixes){flex-shrink:0}
      #fpoe-stash-manager.sm-fixed-card-height .sm-grid:not(.sm-view-list) .sm-card{min-height:0;overflow:visible}
      #fpoe-stash-manager.sm-fixed-card-height .sm-card>.sm-affixes{flex:1 1 auto;max-height:none}
      #fpoe-stash-manager .sm-grid:not(.sm-view-list) .sm-meta,#fpoe-stash-manager .sm-grid:not(.sm-view-list) .sm-tags,#fpoe-stash-manager .sm-grid:not(.sm-view-list) .sm-affixes,#fpoe-stash-manager .sm-grid:not(.sm-view-list) .sm-card-foot{font-size:calc(var(--sm-card-font,14px) * .857143)}
      #fpoe-stash-manager .sm-tab{width:var(--sm-tab-width,auto);height:var(--sm-tab-height,auto);font-size:var(--sm-tab-font,14px);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex-shrink:0}
      .sm-hover.sm-menu-open>.sm-popover{display:flex;flex-direction:column;gap:6px}
      @media(hover:none){.sm-hover:not(.sm-menu-open)>.sm-popover{display:none}}
      @media(min-width:701px) and (max-width:1100px){
        #fpoe-stash-manager.sm-auto-card-width .sm-grid:not(.sm-view-list){grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}
        #fpoe-stash-manager.sm-auto-card-width .sm-grid:not(.sm-view-list) .sm-card{max-height:var(--sm-card-height,420px)}
      }
      @media(max-width:700px){
        #fpoe-stash-manager,#fpoe-gem-manager{min-width:0;max-width:100%;padding:8px;box-sizing:border-box}
        #fpoe-stash-manager,.sm-dialog{zoom:1!important}
        #fpoe-stash-manager>.sm-sticky-navigation{position:static;padding-top:0}
        #fpoe-stash-manager .sm-head{position:relative;gap:6px;justify-content:flex-end}
        #fpoe-stash-manager .sm-head>.sm-tabs{flex:1 0 100%;width:100%}
        #fpoe-stash-manager .sm-tabs{min-width:0;max-width:100%;flex-wrap:nowrap;overflow-x:auto;gap:6px;padding-bottom:4px;scrollbar-width:thin}
        #fpoe-stash-manager .sm-tabs>*{flex-shrink:0}
        #fpoe-stash-manager .sm-tab{width:auto;height:auto;max-width:75vw;font-size:14px}
        #fpoe-stash-manager .sm-subtabs{margin:4px 0;padding:4px 0 4px 6px}
        #fpoe-stash-manager .sm-head>.sm-hover{position:static}
        #fpoe-stash-manager .sm-head .sm-popover{left:0;right:0;min-width:0;max-width:100%;max-height:60vh;max-height:60dvh;overflow:auto}
        #fpoe-stash-manager .sm-popover label{min-height:40px;white-space:normal!important;align-items:center}
        #fpoe-stash-manager .sm-query-tools{gap:6px}
        #fpoe-stash-manager .sm-query-tools>input[type=search]{width:calc(100% - 50px);flex:1 1 calc(100% - 50px)}
        #fpoe-stash-manager .sm-query-tools>select{flex:1 1 100%;width:100%;max-width:100%}
        #fpoe-stash-manager .sm-selection-actions:not([hidden]){display:flex;flex:1 1 100%;flex-wrap:wrap;gap:6px}
        #fpoe-stash-manager .sm-grid,#fpoe-stash-manager.sm-auto-card-width .sm-grid:not(.sm-view-list){grid-template-columns:minmax(0,1fr)}
        #fpoe-stash-manager .sm-grid:not(.sm-view-list) .sm-card{width:100%;font-size:max(14px,var(--sm-card-font,14px));max-height:max(360px,var(--sm-card-height,calc(100cqw * 1.2)))}
        #fpoe-stash-manager .sm-grid:not(.sm-view-list) :is(.sm-meta,.sm-tags,.sm-affixes,.sm-card-foot){font-size:max(12px,calc(var(--sm-card-font,14px) * .857143))}
        #fpoe-stash-manager .sm-card-foot{flex-wrap:wrap;overflow:visible;gap:6px}
        #fpoe-stash-manager .sm-native-actions{flex:1 1 0;width:auto}
        #fpoe-stash-manager .sm-item-actions{flex-wrap:wrap;gap:6px}
        #fpoe-stash-manager .sm-view-list .sm-card-foot{flex:0 0 auto}
        #fpoe-stash-manager .sm-view-list .sm-native-actions{flex:0 0 auto;width:auto}
        #fpoe-stash-manager .sm-view-list .sm-card-title{min-height:44px}
        #fpoe-stash-manager button,#fpoe-stash-manager .sm-icon,#fpoe-stash-manager .sm-card-foot>.sm-icon,#fpoe-stash-manager .sm-equipment-menu>summary,.sm-dialog button,#fpoe-gem-manager button{min-height:44px;min-width:44px;height:auto;width:auto;touch-action:manipulation}
        #fpoe-stash-manager .sm-item-action{min-height:36px;line-height:22px;padding:6px 8px}
        #fpoe-stash-manager .sm-equipment-menu>summary{display:flex;align-items:center;justify-content:center}
        #fpoe-stash-manager input:not([type=checkbox]),#fpoe-stash-manager select,.sm-dialog input:not([type=checkbox]):not([type=color]),.sm-dialog select,#fpoe-gem-manager input,#fpoe-gem-manager select{font-size:16px;min-height:44px;max-width:100%}
        #fpoe-stash-manager input[type=checkbox],.sm-dialog input[type=checkbox]{width:22px;height:22px;flex-shrink:0}
        .sm-dialog{box-sizing:border-box;width:calc(100vw - 16px);max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);max-height:calc(100dvh - 16px);padding:12px;overflow-wrap:anywhere}
        .sm-dialog>.sm-head{position:sticky;top:-12px;z-index:10;background:var(--sm-bg);padding:8px 0;flex-wrap:nowrap}
        .sm-dialog>.sm-head>strong{min-width:0;font-size:16px}
        .sm-dialog>.sm-head>button{flex-shrink:0}
        .sm-dialog :is(.sm-dialog-body,.sm-fields,.sm-filter-group,.sm-condition){min-width:0}
        .sm-dialog label{flex-wrap:wrap}
        .sm-dialog input:not([type=checkbox]):not([type=color]),.sm-dialog select{max-width:100%}
        .sm-dialog .sm-multi-options{width:100%;min-width:0;max-width:100%}
        .sm-dialog .sm-multi-options label{white-space:normal;flex-wrap:nowrap;min-height:40px;overflow-wrap:anywhere}
        .sm-dialog .sm-manage-row>select{flex:1 1 100%;max-width:100%;width:100%}
        .sm-dialog .sm-filter-group,.sm-dialog .sm-rule-row{padding:8px}
        #fpoe-gem-manager .sm-gem-layout{display:block}
        #fpoe-gem-manager .sm-gem-colors{flex-direction:row;flex-wrap:wrap;gap:6px;margin-bottom:12px}
        #fpoe-gem-manager .sm-gem-colors button{padding:8px}
        #fpoe-gem-manager .sm-gem-filters>input[type=search]{flex:1 1 100%;width:100%}
        #fpoe-gem-manager .sm-gem-detail{position:static;margin-top:12px;max-height:70vh;max-height:70dvh;min-width:0}
        #fpoe-gem-manager .sm-gem-back{display:block;margin-bottom:10px}
      }
      @media(max-width:420px){.sm-dialog .sm-fields,.sm-dialog .sm-condition{grid-template-columns:minmax(0,1fr)}}
      @media(hover:none) and (max-height:500px){#fpoe-stash-manager>.sm-sticky-navigation{position:static}}
    `));
    mountObserver = new MutationObserver(records => {
      if (recombinatorSession && !recombinatorVisible(recombinatorSession.shell)) resetRecombinatorCache(true);
      if (document.hidden || mountFrame !== null || !records.some(affectsMount)) return;
      mountFrame = requestAnimationFrame(() => { mountFrame = null; mount(); });
    });
    document.addEventListener('visibilitychange', updateVisibility);
    window.addEventListener('pagehide', suspendBackground);
    window.addEventListener('pageshow', updateVisibility);
    window.addEventListener('focus', () => { pollForeground(); checkAccount().then(checkInventoryTotal); });
    window.addEventListener('blur', pollForeground);
    mount(); checkAccount(); updateVisibility();
    // Native EquipmentName replaces its popover on Alt changes. A stationary
    // pointer does not enter the new node, so reopen it after Vue has patched.
    const refreshHoveredEquipment = e => {
      if (e.repeat || !(e.key === 'Alt' || e.code === 'AltLeft' || e.code === 'AltRight')) return;
      const title = panel?.querySelector('.sm-native-name:hover');
      if (!title) return;
      requestAnimationFrame(() => {
        if (title.isConnected && title.matches(':hover')) title.querySelector(':scope > .popover-container')?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      });
    };
    document.addEventListener('keydown', refreshHoveredEquipment, true);
    document.addEventListener('keyup', refreshHoveredEquipment, true);
    document.addEventListener('pointerdown', e => {
      panel?.querySelectorAll('.sm-equipment-menu[open]').forEach(menu => { if (!menu.contains(e.target)) menu.open = false; });
      closeTouchMenus(e.target.closest?.('.sm-hover'));
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTouchMenus(); });
    window.addEventListener('storage', e => {
      if (e.key === 'theme' && !document.hidden) applyTheme();
      if (e.key === 'token' || e.key === null) checkAccount();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  }
  scheduleStorageStartup(initializeStorageManager);
})();
