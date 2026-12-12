/* JSON and CSV studio — page behaviour. All parsing happens locally. */
(function () {
  'use strict';

  var S = window.StudioCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var input = $('#input');
  var output = $('#output');
  var status = $('#status');
  var statusText = $('#statusText');
  var issueList = $('#issueList');
  var stats = $('#stats');
  var outHint = $('#outHint');
  var preview = $('#preview');
  var previewEmpty = $('#previewEmpty');
  var previewHead = $('#previewHead');
  var previewBody = $('#previewBody');
  var previewMeta = $('#previewMeta');
  var repairBtn = $('#btnRepair');
  var MINIFY_DEFAULT = false;
  var mode = 'format';
  var lastResult = { text: '', name: 'output.txt', kind: 'text/plain' };
  var timer = null;
  var toastTimer = null;

  var OPTS = {
    format: ['minify'],
    json2csv: ['flatten', 'header', 'bom', 'delimiter'],
    csv2json: ['header', 'infer', 'delimiter', 'minify']
  };

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function setStatus(kind, text) {
    status.className = 'status-line' + (kind ? ' is-' + kind : '');
    statusText.textContent = text;
    input.classList.remove('is-bad', 'is-good');
    if (kind === 'good') input.classList.add('is-good');
    if (kind === 'bad') input.classList.add('is-bad');
    setLive(text);
  }

  function setLive(text) {
    var live = $('#liveResult');
    if (live) live.textContent = text;
  }

  function clearIssues() {
    issueList.hidden = true;
    issueList.textContent = '';
  }

  function showIssues(problems, isBad) {
    issueList.hidden = false;
    issueList.className = 'issues' + (isBad ? ' is-bad' : '');
    issueList.textContent = '';
    problems.slice(0, 8).forEach(function (p) {
      var li = document.createElement('li');
      var ln = document.createElement('span');
      ln.className = 'ln';
      ln.textContent = p.line ? 'Line ' + p.line + ' ·' : '—';
      var msg = document.createElement('span');
      msg.textContent = p.message;
      li.appendChild(ln);
      li.appendChild(msg);
      issueList.appendChild(li);
    });
    if (problems.length > 8) {
      var more = document.createElement('li');
      more.textContent = '…and ' + (problems.length - 8) + ' more of the same kind.';
      issueList.appendChild(more);
    }
  }

  function bytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' kB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function setOutput(text, name, kind) {
    output.textContent = text || '';
    lastResult = { text: text || '', name: name || 'output.txt', kind: kind || 'text/plain' };
    if (!text) outHint.textContent = 'Nothing yet.';
  }

  function paintPreview(columns, rows, note) {
    previewHead.textContent = '';
    previewBody.textContent = '';
    if (!columns || !columns.length || !rows.length) {
      preview.hidden = true;
      previewEmpty.hidden = false;
      previewEmpty.textContent = note || 'Nothing to show yet.';
      previewMeta.textContent = '—';
      return;
    }
    preview.hidden = false;
    previewEmpty.hidden = true;
    columns.forEach(function (col) {
      var th = document.createElement('th');
      th.scope = 'col';
      th.textContent = col;
      previewHead.appendChild(th);
    });

    var shown = Math.min(rows.length, 20);
    for (var r = 0; r < shown; r++) {
      var tr = document.createElement('tr');
      columns.forEach(function (_, idx) {
        var td = document.createElement('td');
        var v = rows[r][idx];
        td.textContent = v === null || v === undefined ? '' : String(v);
        if (td.textContent.length > 120) td.textContent = td.textContent.slice(0, 117) + '…';
        tr.appendChild(td);
      });
      previewBody.appendChild(tr);
    }
    previewMeta.textContent = rows.length + ' rows × ' + columns.length + ' columns' +
      (rows.length > shown ? ' · first ' + shown + ' shown' : '');
  }

  /* ------------------------------------------------------------ the modes */

  function runFormat(text) {
    var check = S.checkJson(text);
    if (!check.ok) {
      setOutput('', '', '');
      stats.textContent = '';
      clearIssues();
      var line = check.error.line ? 'Line ' + check.error.line + (check.error.column ? ', column ' + check.error.column : '') + ': ' : '';
      setStatus('bad', line + check.error.message);
      var cleaned = S.cleanJson(text);
      if (cleaned.problems.length) showIssues(cleaned.problems, true);
      repairBtn.hidden = !cleaned.problems.length;
      preview.hidden = true;
      previewEmpty.hidden = false;
      previewEmpty.textContent = 'Fix the document first, then the rows appear here.';
      previewMeta.textContent = '—';
      return;
    }

    repairBtn.hidden = true;
    clearIssues();
    var min = $('#optMinify').checked;
    var out = min ? JSON.stringify(check.value) : JSON.stringify(check.value, null, 2);
    setOutput(out, 'formatted.json', 'application/json');
    var inBytes = S.byteLength(text);
    var outBytes = S.byteLength(out);
    stats.textContent = 'Valid JSON · ' + bytes(inBytes) + ' in · ' + bytes(outBytes) + ' out';
    outHint.textContent = min ? 'Keys and values on one line.' : 'Two-space indentation, keys in their original order.';
    var shape = '';
    if (Array.isArray(check.value)) shape = check.value.length + (check.value.length === 1 ? ' item' : ' items');
    else if (check.value && typeof check.value === 'object') shape = Object.keys(check.value).length + ' top-level keys';
    else shape = 'a single value';
    setStatus('good', 'Valid JSON: ' + shape + '.');
    setLive('Valid JSON with ' + shape + '.');

    /* preview when the shape allows it */
    if (Array.isArray(check.value) && check.value.length && typeof check.value[0] === 'object') {
      var conv = S.jsonToCsv(check.value, { flatten: $('#optFlatten') ? $('#optFlatten').checked : true });
      if (conv.ok) paintPreview(conv.columns, conv.rows);
      else paintPreview(null, null, 'The array has no object rows to show.');
    } else if (check.value && typeof check.value === 'object' && !Array.isArray(check.value)) {
      var single = S.jsonToCsv(check.value);
      if (single.ok) paintPreview(single.columns, single.rows);
    } else {
      paintPreview(null, null, 'A single value has no rows to show.');
    }
  }

  function runJson2Csv(text) {
    var check = S.checkJson(text);
    if (!check.ok) {
      setOutput('', '', '');
      stats.textContent = '';
      var cleaned = S.cleanJson(text);
      setStatus('bad', (check.error.line ? 'Line ' + check.error.line + ': ' : '') + check.error.message);
      if (cleaned.problems.length) showIssues(cleaned.problems, true);
      repairBtn.hidden = !cleaned.problems.length;
      paintPreview(null, null, 'Fix the document first, then the columns appear here.');
      return;
    }
    repairBtn.hidden = true;
    clearIssues();

    var delim = $('#delimiter').value;
    var res = S.jsonToCsv(check.value, {
      flatten: $('#optFlatten').checked,
      header: $('#optHeader').checked,
      bom: $('#optBom').checked,
      delimiter: delim === 'auto' ? ',' : delim
    });
    if (!res.ok) {
      setOutput('', '', '');
      stats.textContent = '';
      setStatus('bad', res.error || 'That document has no rows.');
      paintPreview(null, null, res.error || 'Nothing to convert.');
      return;
    }
    setOutput(res.csv, 'data.csv', 'text/csv;charset=utf-8');
    stats.textContent = res.rowCount + ' rows × ' + res.columns.length + ' columns · ' + bytes(S.byteLength(res.csv));
    outHint.textContent = res.note || ('Delimiter ' + (delim === 'auto' ? 'comma' : delim === '\t' ? 'tab' : delim) + ' · CRLF line endings.');
    setStatus('good', 'Converted ' + res.rowCount + ' rows and ' + res.columns.length + ' columns.');
    setLive('Converted to CSV: ' + res.rowCount + ' rows, ' + res.columns.length + ' columns.');
    paintPreview(res.columns, res.rows);
  }

  function runCsv2Json(text) {
    if (/^\s*[\[{]/.test(text)) {
      setOutput('', '', '');
      stats.textContent = '';
      clearIssues();
      repairBtn.hidden = true;
      setStatus('bad', 'This looks like JSON. Switch to "Format JSON" or "JSON → CSV" first.');
      paintPreview(null, null, 'Nothing to convert yet.');
      return;
    }
    var delim = $('#delimiter').value;
    var res = S.csvToJson(text, {
      delimiter: delim,
      header: $('#optHeader').checked,
      inferTypes: $('#optInfer').checked,
      minify: $('#optMinify').checked
    });
    if (!res.ok) {
      setOutput('', '', '');
      stats.textContent = '';
      setStatus('bad', res.error ? res.error.message : 'That is not a CSV this can read.');
      clearIssues();
      repairBtn.hidden = true;
      paintPreview(null, null, 'Nothing to convert yet.');
      return;
    }
    repairBtn.hidden = true;
    clearIssues();
    setOutput(res.json, 'data.json', 'application/json');
    stats.textContent = res.rowCount + ' rows × ' + res.columns.length + ' columns · ' + bytes(S.byteLength(res.json));
    outHint.textContent = 'Delimiter ' + (res.delimiter === '\t' ? 'tab' : res.delimiter) +
      ( $('#optInfer').checked ? ' · numbers and true/false detected' : ' · everything kept as text');
    setStatus('good', 'Read ' + res.rowCount + ' rows. The JSON is ready.');
    setLive('Converted to JSON: ' + res.rowCount + ' rows, ' + res.columns.length + ' columns.');
    paintPreview(res.columns, res.rows);
  }

  function run() {
    var text = input.value;
    if (!text.trim()) {
      setOutput('', '', '');
      stats.textContent = '';
      clearIssues();
      repairBtn.hidden = true;
      setStatus('', mode === 'csv2json' ? 'Paste a CSV to convert it.' : 'Paste some JSON to check it.');
      paintPreview(null, null, mode === 'csv2json' ? 'The first rows of the table appear here.' : 'Convert something and the first rows appear here.');
      outHint.textContent = 'Nothing yet.';
      return;
    }
    if (mode === 'format') runFormat(text);
    else if (mode === 'json2csv') runJson2Csv(text);
    else runCsv2Json(text);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(run, 220);
  }

  /* --------------------------------------------------------------- wiring */

  function setMode(next) {
    mode = next;
    $$('[data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === next;
      b.setAttribute('aria-pressed', String(on));
    });
    var show = OPTS[next];
    $$('#optBar [data-opt]').forEach(function (el) {
      el.style.display = show.indexOf(el.getAttribute('data-opt')) >= 0 ? '' : 'none';
    });
    $('#headerLabel').textContent = next === 'json2csv' ? 'Include column names' : 'First row contains column names';
    $('#btnConvert').textContent = next === 'format' ? 'Format' : 'Convert';
    input.placeholder = next === 'csv2json'
      ? 'Paste CSV here, or drop a .csv file.'
      : 'Paste JSON here, or drop a .json file.';
    run();
  }

  input.addEventListener('input', schedule);
  $$('[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
  });
  $('#optBar').addEventListener('change', run);
  $('#btnConvert').addEventListener('click', function () {
    run();
    toast(mode === 'format' ? 'Checked.' : 'Converted.');
  });

  repairBtn.addEventListener('click', function () {
    var cleaned = S.cleanJson(input.value);
    input.value = cleaned.text;
    run();
    toast(cleaned.problems.length ? 'Fixed ' + cleaned.problems.length + ' problems to get there.' : 'Nothing to fix.');
  });

  $('#btnSample').addEventListener('click', function () {
    if (mode === 'csv2json') {
      input.value = S.SAMPLE_CSV;
      $('#delimiter').value = 'auto';
    } else {
      input.value = S.SAMPLE_JSON;
    }
    run();
    toast('Sample loaded.');
  });

  $('#btnClear').addEventListener('click', function () {
    input.value = '';
    run();
    input.focus();
  });

  $('#btnCopy').addEventListener('click', function () {
    var text = lastResult.text;
    if (!text) { toast('There is nothing to copy yet.'); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied.'); }, function () { window.prompt('Copy this', text); });
    } else {
      window.prompt('Copy this', text);
    }
  });

  $('#btnDownload').addEventListener('click', function () {
    var text = lastResult.text;
    if (!text) { toast('There is nothing to download yet.'); return; }
    var blob = new Blob([text], { type: lastResult.kind });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = lastResult.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    toast('Downloaded ' + lastResult.name + '.');
  });

  /* file drop and picker */
  var dropZone = $('#dropZone');
  var fileInput = $('#fileInput');
  $('#btnFile').addEventListener('click', function () { fileInput.click(); });
  fileInput.addEventListener('change', function () {
    if (fileInput.files && fileInput.files[0]) readFile(fileInput.files[0]);
  });
  ['dragenter', 'dragover'].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.add('is-over'); });
  });
  ['dragleave', 'drop'].forEach(function (ev) {
    dropZone.addEventListener(ev, function (e) { e.preventDefault(); dropZone.classList.remove('is-over'); });
  });
  dropZone.addEventListener('drop', function (e) {
    var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) readFile(file);
  });

  function readFile(file) {
    if (file.size > 12 * 1024 * 1024) {
      toast('That file is over 12 MB. Try part of it first.');
      return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      input.value = String(reader.result || '');
      var name = (file.name || '').toLowerCase();
      if (/\.csv$|\.tsv$/.test(name) && mode !== 'csv2json') setMode('csv2json');
      else if (/\.json$/.test(name) && mode === 'csv2json') setMode('format');
      run();
      toast('Loaded ' + file.name + '.');
    };
    reader.onerror = function () { toast('That file could not be read.'); };
    reader.readAsText(file);
  }

  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  setMode('format');
})();
