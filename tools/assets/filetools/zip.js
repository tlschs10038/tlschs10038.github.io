/* filetools — small ZIP writer (store method, UTF-8 names).
   Used for "download all" without any library. */
(function () {
  'use strict';

  var CRC_TABLE = (function () {
    var table = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosTime(date) {
    return ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() / 2) & 0x1f);
  }

  function dosDate(date) {
    return (((date.getFullYear() - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  }

  function writeU32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }
  function writeU16(view, offset, value) { view.setUint16(offset, value & 0xffff, true); }

  async function toBytes(entry) {
    if (entry.data) return entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    return new Uint8Array(await entry.blob.arrayBuffer());
  }

  async function buildZip(entries) {
    var encoder = new TextEncoder();
    var now = new Date();
    var time = dosTime(now);
    var date = dosDate(now);
    var parts = [];
    var central = [];
    var offset = 0;

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var name = encoder.encode(entry.name);
      var bytes = await toBytes(entry);
      var crc = crc32(bytes);

      var local = new Uint8Array(30 + name.length);
      var lv = new DataView(local.buffer);
      writeU32(lv, 0, 0x04034b50);
      writeU16(lv, 4, 20);
      writeU16(lv, 6, 0x0800);
      writeU16(lv, 8, 0);
      writeU16(lv, 10, time);
      writeU16(lv, 12, date);
      writeU32(lv, 14, crc);
      writeU32(lv, 18, bytes.length);
      writeU32(lv, 22, bytes.length);
      writeU16(lv, 26, name.length);
      writeU16(lv, 28, 0);
      local.set(name, 30);

      parts.push(local, bytes);

      var dir = new Uint8Array(46 + name.length);
      var dv = new DataView(dir.buffer);
      writeU32(dv, 0, 0x02014b50);
      writeU16(dv, 4, 20);
      writeU16(dv, 6, 20);
      writeU16(dv, 8, 0x0800);
      writeU16(dv, 10, 0);
      writeU16(dv, 12, time);
      writeU16(dv, 14, date);
      writeU32(dv, 16, crc);
      writeU32(dv, 20, bytes.length);
      writeU32(dv, 24, bytes.length);
      writeU16(dv, 28, name.length);
      writeU16(dv, 30, 0);
      writeU16(dv, 32, 0);
      writeU16(dv, 34, 0);
      writeU16(dv, 36, 0);
      writeU32(dv, 38, 0);
      writeU32(dv, 42, offset);
      dir.set(name, 46);
      central.push(dir);

      offset += local.length + bytes.length;
    }

    var centralSize = central.reduce(function (sum, part) { return sum + part.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    writeU32(ev, 0, 0x06054b50);
    writeU16(ev, 4, 0);
    writeU16(ev, 6, 0);
    writeU16(ev, 8, entries.length);
    writeU16(ev, 10, entries.length);
    writeU32(ev, 12, centralSize);
    writeU32(ev, 16, offset);
    writeU16(ev, 20, 0);

    return new Blob(parts.concat(central, [end]), { type: 'application/zip' });
  }

  window.buildZip = buildZip;
})();
