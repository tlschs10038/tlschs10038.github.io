/* ==========================================================================
   JSON ↔ CSV studio — parsing, conversion and repair
   No dependencies. Browser: window.StudioCore. Node: require().
   Everything here is pure text in, text out: nothing reads the network.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StudioCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- helpers */

  function byteLength(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }

  function lineOf(src, index) {
    var line = 1, col = 1;
    for (var i = 0; i < index && i < src.length; i++) {
      if (src.charCodeAt(i) === 10) { line++; col = 1; } else col++;
    }
    return { line: line, column: col };
  }

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function stripBom(s) {
    return s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s;
  }

  /* ------------------------------------------------------------- JSON check */

  /* JSON.parse gives a character offset (V8) or a line and column (Fx/Safari).
     Turn either into one line/column pair a person can act on. */
  function locateError(src, err) {
    var msg = String((err && err.message) || 'This is not valid JSON.');
    var m = /position (\d+)/.exec(msg);
    var line = 0, column = 0, index = -1;
    if (m) {
      index = Math.min(parseInt(m[1], 10), src.length);
      var lc = lineOf(src, index);
      line = lc.line; column = lc.column;
    } else {
      var l2 = /line (\d+) column (\d+)/.exec(msg);
      if (l2) { line = parseInt(l2[1], 10); column = parseInt(l2[2], 10); }
    }
    var clean = msg.replace(/ in JSON at position \d+.*$/, '').replace(/^JSON\.parse: /, '');
    return { message: clean, line: line, column: column, index: index };
  }

  /* Browser JSON errors name a character position or a line; Node's engine does
     not, and the wording differs everywhere. So instead of reading the message
     this walks the text itself and reports where the first structural mistake
     is — the same answer in every browser and in node. */
  function findJsonError(src) {
    var i = 0, len = src.length;
    function ws() { while (i < len && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n' || src[i] === '\r')) i++; }
    function fail(message) { return { index: i, message: message }; }

    function parseString() {
      i++; // opening quote
      while (i < len) {
        var ch = src[i];
        if (ch === '\u0022') { i++; return null; }
        if (ch === '\\') {
          var esc = src[i + 1];
          if (esc === undefined) return fail('A backslash ends the document.');
          if ('\u0022\\/bfnrt'.indexOf(esc) >= 0) { i += 2; continue; }
          if (esc === 'u') {
            if (!/^[0-9a-fA-F]{4}$/.test(src.substr(i + 2, 4))) return fail('A \\u escape needs four hex digits.');
            i += 6;
            continue;
          }
          return fail('\\' + esc + ' is not a valid escape in JSON.');
        }
        if (ch === '\n' || ch === '\r') return fail('A string is broken across lines. Use \\n instead of a real line break.');
        if (ch.charCodeAt(0) < 0x20) return fail('A raw control character sits inside a string.');
        i++;
      }
      return fail('A string never closes. Check the quote near here.');
    }

    function parseNumber() {
      var m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?/.exec(src.substr(i, 400));
      if (!m || !m[0]) return fail('That number is not in a form JSON accepts.');
      i += m[0].length;
      if (i < len && /[0-9.eE+\-]/.test(src[i])) return fail('That number is not in a form JSON accepts.');
      return null;
    }

    function parseObject(depth) {
      i++; // {
      ws();
      if (src[i] === '}') { i++; return null; }
      while (true) {
        ws();
        if (src[i] === '}') return fail('A comma sits right before the closing brace.');
        if (src[i] !== '\u0022') {
          if (src[i] === undefined) return fail('The object never closes.');
          return fail('A key here has to be a double-quoted string.');
        }
        var e = parseString();
        if (e) return e;
        ws();
        if (src[i] !== ':') return fail(src[i] === '}' ? 'A key has no value after it.' : 'Expected a colon after the key.');
        i++;
        e = parseValue(depth + 1);
        if (e) return e;
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return null; }
        if (src[i] === undefined) return fail('The object never closes.');
        return fail('Expected a comma or a closing brace.');
      }
    }

    function parseArray(depth) {
      i++; // [
      ws();
      if (src[i] === ']') { i++; return null; }
      while (true) {
        ws();
        if (src[i] === ']') return fail('A comma sits right before the closing bracket.');
        var e = parseValue(depth + 1);
        if (e) return e;
        ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return null; }
        if (src[i] === undefined) return fail('The array never closes.');
        return fail('Expected a comma or a closing bracket.');
      }
    }

    function parseValue(depth) {
      if (depth > 200) return fail('This nests too deeply to read.');
      ws();
      if (i >= len) return fail('The document ends where a value was expected.');
      var ch = src[i];
      if (ch === '{') return parseObject(depth);
      if (ch === '[') return parseArray(depth);
      if (ch === '\u0022') return parseString();
      if (ch === '-' || (ch >= '0' && ch <= '9')) return parseNumber();
      if (src.substr(i, 4) === 'true') { i += 4; return null; }
      if (src.substr(i, 5) === 'false') { i += 5; return null; }
      if (src.substr(i, 4) === 'null') { i += 4; return null; }
      return fail('Unexpected ' + JSON.stringify(ch) + ' where a value belongs.');
    }

    var err = parseValue(0);
    if (err) return err;
    ws();
    if (i < len) {
      return { index: i, message: 'The document ends here but more text follows. Two objects pasted together need an array around them.' };
    }
    return null;
  }

  /* Turn a character offset into the line and column a person can act on. */
  function errorAt(src, index, message) {
    var lc = lineOf(src, Math.max(0, Math.min(index, src.length)));
    return { message: message, line: lc.line, column: lc.column, index: index };
  }

  function checkJson(input) {
    var src = stripBom(String(input == null ? '' : input));
    if (!src.trim()) return { ok: false, empty: true, error: { message: 'Paste some JSON to check it.', line: 0, column: 0 } };
    try {
      return { ok: true, value: JSON.parse(src), text: src };
    } catch (e) {
      var found = findJsonError(src);
      if (found) return { ok: false, error: errorAt(src, found.index, found.message), engine: String(e.message) };
      return { ok: false, error: locateError(src, e) };
    }
  }

  /* A scanner that walks JSON-ish text, reporting what a person usually hits
     when they paste from a console, a Python file or an email. It also emits a
     cleaned copy: comments dropped, single quotes and smart quotes turned into
     double quotes, Python literals renamed, NaN replaced with null. */
  var REPLACEMENTS = { '\u201c': '\u0022', '\u201d': '\u0022', '\u2018': '\u0027', '\u2019': '\u0027' };

  function cleanJson(input) {
    var src = stripBom(String(input == null ? '' : input));
    var out = '';
    var problems = [];
    var i = 0, line = 1;
    var inString = false, quote = '', escaped = false;

    function add(code, message, at) {
      if (problems.length < 40) problems.push({ code: code, message: message, line: at });
    }
    function prevChar() {
      for (var k = out.length - 1; k >= 0; k--) {
        if (!/\s/.test(out[k])) return out[k];
      }
      return '';
    }

    while (i < src.length) {
      var ch = src[i];
      var two = src.substr(i, 2);

      if (inString) {
        if (escaped) { out += ch; escaped = false; if (ch === '\n') line++; i++; continue; }
        if (ch === '\\') { out += ch; escaped = true; i++; continue; }
        if (ch === quote) { out += '\u0022'; inString = false; i++; continue; }
        if (ch === '\u0022' && quote === '\u0027') { out += '\\\u0022'; i++; continue; }
        if (ch === '\n') line++;
        out += ch;
        i++;
        continue;
      }

      if (two === '//') {
        add('comment', 'A // comment is not JSON. The cleaned copy has it removed.', line);
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (two === '/*') {
        add('comment', 'A /* */ comment is not JSON. The cleaned copy has it removed.', line);
        i += 2;
        while (i < src.length && src.substr(i, 2) !== '*/') { if (src[i] === '\n') line++; i++; }
        i += 2;
        continue;
      }
      if (ch === '\u0022') { inString = true; quote = '"'; escaped = false; out += ch; i++; continue; }
      if (ch === '\u0027') {
        add('single-quote', 'Single quotes are not JSON strings. The cleaned copy uses double quotes.', line);
        inString = true; quote = '\u0027'; escaped = false; out += '\u0022'; i++;
        continue;
      }
      if (REPLACEMENTS[ch]) {
        add('smart-quote', 'A curly quote is not a JSON quote. The cleaned copy uses a straight one.', line);
        if (REPLACEMENTS[ch] === '\u0027') { inString = true; quote = '\u0027'; escaped = false; out += '\u0022'; }
        else out += '\u0022';
        i++;
        continue;
      }

      /* a bare word: either an unquoted key, a Python literal, or a mistake */
      if (/[A-Za-z_$]/.test(ch)) {
        var wordMatch = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.substr(i, 64));
        var word = wordMatch[0];
        var j = i + word.length;
        while (j < src.length && /\s/.test(src[j])) j++;
        var prev = prevChar();
        var keyPosition = prev === '' || prev === '{' || prev === ',';
        if (src[j] === ':' && keyPosition) {
          add('unquoted-key', 'The key "' + word + '" needs double quotes. The cleaned copy adds them.', line);
          out += '\u0022' + word + '\u0022';
          i += word.length;
          continue;
        }
        var lower = word;
        if (lower === 'True' || lower === 'False' || lower === 'None') {
          var repl = lower === 'True' ? 'true' : lower === 'False' ? 'false' : 'null';
          add('python', lower + ' is Python, not JSON. The cleaned copy uses ' + repl + '.', line);
          out += repl;
          i += word.length;
          continue;
        }
        if (lower === 'NaN' || lower === 'Infinity') {
          add('nan', lower + ' is not a JSON number. The cleaned copy uses null.', line);
          out += 'null';
          i += word.length;
          continue;
        }
        out += word;
        i += word.length;
        continue;
      }

      if (ch === '\n') line++;
      out += ch;
      i++;
    }
    if (inString) add('unterminated', 'A string is never closed. Check the quote near line ' + line + '.', line);

    var cleaned = removeTrailingCommas(out, function (at) {
      add('trailing-comma', 'A comma sits right before a closing bracket. The cleaned copy drops it.', at);
    });

    return { text: cleaned, problems: problems };
  }

  function removeTrailingCommas(src, onDrop) {
    var out = '';
    var inString = false, escaped = false, line = 1;
    for (var i = 0; i < src.length; i++) {
      var ch = src[i];
      if (inString) {
        out += ch;
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '\u0022') inString = false;
        else if (ch === '\n') line++;
        continue;
      }
      if (ch === '\u0022') { inString = true; out += ch; continue; }
      if (ch === ',') {
        var j = i + 1;
        while (j < src.length && /\s/.test(src[j])) j++;
        if (src[j] === '}' || src[j] === ']') {
          if (typeof onDrop === 'function') onDrop(line);
          continue;
        }
      }
      if (ch === '\n') line++;
      out += ch;
    }
    return out;
  }

  /* --------------------------------------------------------------- JSON→CSV */

  var MAX_FLATTEN_DEPTH = 6;

  function cellText(v, opts) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') return isFinite(v) ? String(v) : '';
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) {
      var primitives = v.every(function (x) { return x === null || typeof x !== 'object'; });
      if (primitives) return v.map(function (x) { return cellText(x, opts); }).join(opts.arrayJoin || ' | ');
      return JSON.stringify(v);
    }
    return JSON.stringify(v);
  }

  function flattenRecord(obj, prefix, out, depth, opts) {
    if (depth > MAX_FLATTEN_DEPTH) { out[prefix] = cellText(obj, opts); return out; }
    Object.keys(obj).forEach(function (key) {
      var val = obj[key];
      var path = prefix ? prefix + '.' + key : key;
      if (opts.flatten && isPlainObject(val) && Object.keys(val).length) {
        flattenRecord(val, path, out, depth + 1, opts);
      } else {
        out[path] = cellText(val, opts);
      }
    });
    return out;
  }

  function csvCell(v, delimiter) {
    var s = v === null || v === undefined ? '' : String(v);
    if (s.indexOf('\u0022') >= 0) s = s.replace(/\u0022/g, '\u0022\u0022');
    if (s.indexOf(delimiter) >= 0 || s.indexOf('\u0022') >= 0 || /[\n\r]/.test(s)) s = '\u0022' + s + '\u0022';
    return s;
  }

  var DEFAULT_OPTS = {
    flatten: true,
    delimiter: ',',
    header: true,
    newline: '\r\n',
    bom: false,
    arrayJoin: ' | '
  };

  function jsonToCsv(value, options) {
    var opts = {};
    for (var k in DEFAULT_OPTS) opts[k] = DEFAULT_OPTS[k];
    for (var k2 in (options || {})) if (Object.prototype.hasOwnProperty.call(options, k2)) opts[k2] = options[k2];

    var items;
    var note = '';
    if (Array.isArray(value)) items = value;
    else if (isPlainObject(value)) { items = [value]; note = 'A single object was wrapped in an array: one row, one column per key.'; }
    else if (value === null || value === undefined) { items = []; note = 'There is nothing to convert.'; }
    else { items = [{ value: value }]; note = 'A single value became one row with a "value" column.'; }

    if (!items.length) {
      return { ok: false, csv: '', columns: [], rows: [], note: note || 'The JSON holds no rows.', error: 'Expected an array of objects.' };
    }

    var records = items.map(function (item) {
      if (isPlainObject(item)) return flattenRecord(item, '', {}, 0, opts);
      if (Array.isArray(item)) return flattenRecord({ value: item }, '', {}, 0, opts);
      return { value: cellText(item, opts) };
    });

    var columns = [];
    var seen = {};
    records.forEach(function (rec) {
      Object.keys(rec).forEach(function (key) {
        if (!seen[key]) { seen[key] = 1; columns.push(key); }
      });
    });

    var lines = [];
    if (opts.header) lines.push(columns.map(function (c) { return csvCell(c, opts.delimiter); }).join(opts.delimiter));
    records.forEach(function (rec) {
      lines.push(columns.map(function (c) {
        return csvCell(Object.prototype.hasOwnProperty.call(rec, c) ? rec[c] : '', opts.delimiter);
      }).join(opts.delimiter));
    });

    var csv = lines.join(opts.newline) + opts.newline;
    if (opts.bom) csv = '\uFEFF' + csv;
    return {
      ok: true,
      csv: csv,
      columns: columns,
      rows: records.map(function (rec) { return columns.map(function (c) { return Object.prototype.hasOwnProperty.call(rec, c) ? String(rec[c]) : ''; }); }),
      rowCount: records.length,
      note: note
    };
  }

  /* --------------------------------------------------------------- CSV parse */

  function detectDelimiter(text) {
    var firstLine = '';
    var inString = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === '\u0022') inString = !inString;
      if (!inString && (ch === '\n' || ch === '\r')) break;
      firstLine += ch;
    }
    var candidates = [',', ';', '\t', '|'];
    var best = ',', bestCount = -1;
    candidates.forEach(function (d) {
      var count = firstLine.split(d).length - 1;
      if (count > bestCount) { bestCount = count; best = d; }
    });
    return bestCount > 0 ? best : ',';
  }

  /* RFC 4180: fields split on the delimiter, may be wrapped in double quotes,
     an escaped quote is two quotes, and a wrapped field may hold line breaks. */
  function parseCsv(text, options) {
    var opts = options || {};
    var src = stripBom(String(text == null ? '' : text));
    if (!src.trim()) return { ok: false, rows: [], error: { message: 'Paste a CSV or drop a .csv file first.', line: 0 } };

    var delimiter = opts.delimiter && opts.delimiter !== 'auto' ? opts.delimiter : detectDelimiter(src);
    var rows = [];
    var row = [];
    var field = '';
    var inQuotes = false;
    var line = 1;
    var startLine = 1;
    var i = 0;

    while (i < src.length) {
      var ch = src[i];
      if (inQuotes) {
        if (ch === '\u0022') {
          if (src[i + 1] === '\u0022') { field += '\u0022'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        if (ch === '\n') line++;
        field += ch;
        i++;
        continue;
      }
      if (ch === '\u0022' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') {
        row.push(field); field = '';
        rows.push({ cells: row, line: startLine });
        row = [];
        line++; startLine = line;
        i++;
        continue;
      }
      field += ch;
      i++;
    }
    if (inQuotes) {
      return { ok: false, rows: [], delimiter: delimiter, error: { message: 'A quoted field never closes. Check the quoting around line ' + line + '.', line: line } };
    }
    if (field !== '' || row.length) {
      row.push(field);
      rows.push({ cells: row, line: startLine });
    }

    /* drop rows that are entirely empty (a trailing newline leaves one) */
    rows = rows.filter(function (r) { return r.cells.some(function (c) { return String(c).trim() !== ''; }); });
    if (!rows.length) return { ok: false, rows: [], delimiter: delimiter, error: { message: 'No rows found.', line: 0 } };

    var width = rows.reduce(function (max, r) { return Math.max(max, r.cells.length); }, 0);
    return { ok: true, rows: rows, width: width, delimiter: delimiter, error: null };
  }

  function inferValue(raw) {
    var s = String(raw);
    var t = s.trim();
    if (t === '') return s;
    if (t === 'true') return true;
    if (t === 'false') return false;
    if (t === 'null') return null;
    if (/^-?(0|[1-9]\d*)$/.test(t)) {
      var n = Number(t);
      if (Math.abs(n) <= Number.MAX_SAFE_INTEGER) return n;
    }
    if (/^-?(0|[1-9]\d*)?\.\d+$/.test(t) || /^-?(0|[1-9]\d*)(\.\d+)?[eE][-+]?\d+$/.test(t)) return Number(t);
    if (/^0\d+$/.test(t)) return s;                     // keep a leading zero: a ZIP code is not 1234
    return s;
  }

  function uniqueNames(names) {
    var used = {}, out = [];
    names.forEach(function (name, idx) {
      var base = String(name).trim() || 'column_' + (idx + 1);
      var candidate = base, n = 2;
      while (used[candidate]) { candidate = base + '_' + n; n++; }
      used[candidate] = 1;
      out.push(candidate);
    });
    return out;
  }

  function csvToJson(text, options) {
    var opts = options || {};
    var parsed = parseCsv(text, opts);
    if (!parsed.ok) return { ok: false, error: parsed.error, rows: [], columns: [] };

    var cells = parsed.rows.map(function (r) { return r.cells; });
    var header = opts.header !== false;
    var columns;
    var dataRows;

    if (header) {
      columns = uniqueNames(cells[0]);
      dataRows = cells.slice(1);
    } else {
      var width = parsed.width;
      columns = [];
      for (var c = 0; c < width; c++) columns.push('column_' + (c + 1));
      dataRows = cells;
    }

    var objects = dataRows.map(function (row) {
      var obj = {};
      columns.forEach(function (col, idx) {
        var raw = row[idx] === undefined ? '' : row[idx];
        obj[col] = opts.inferTypes === false ? raw : inferValue(raw);
      });
      return obj;
    });

    var json = JSON.stringify(objects, null, opts.minify ? 0 : 2);
    return {
      ok: true,
      json: json,
      value: objects,
      columns: columns,
      rows: objects.map(function (o) { return columns.map(function (c) { return cellText(o[c], { arrayJoin: ' | ' }); }); }),
      rowCount: objects.length,
      delimiter: parsed.delimiter,
      error: null
    };
  }

  var SAMPLE_JSON = '[\n  {\n    "order": 1041,\n    "customer": { "name": "Mira Halvorsen", "email": "mira@example.com" },\n    "total": 184.5,\n    "status": "shipped",\n    "tags": ["priority", "gift"]\n  },\n  {\n    "order": 1042,\n    "customer": { "name": "Dan Okafor", "email": "dan@example.com" },\n    "total": 62,\n    "status": "pending",\n    "tags": []\n  }\n]';

  var SAMPLE_CSV = 'name,role,start_date,rate\nMira Halvorsen,Designer,2024-03-04,85\nDan Okafor,"Engineer, backend",2023-11-13,95\nElin Park,"Writer, editor",2025-01-06,72\n';

  return {
    checkJson: checkJson,
    cleanJson: cleanJson,
    removeTrailingCommas: removeTrailingCommas,
    jsonToCsv: jsonToCsv,
    parseCsv: parseCsv,
    csvToJson: csvToJson,
    detectDelimiter: detectDelimiter,
    cellText: cellText,
    csvCell: csvCell,
    byteLength: byteLength,
    inferValue: inferValue,
    SAMPLE_JSON: SAMPLE_JSON,
    SAMPLE_CSV: SAMPLE_CSV
  };
});
