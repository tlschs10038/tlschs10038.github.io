/* PDF 도구 — merge, extract, rotate, images→PDF. All local (pdf-lib). */
(function () {
  'use strict';

  var I18N = {
    ko: {
      meta: {
        title: 'PDF 합치기·페이지 추출·회전·이미지→PDF | PDF Toolkit',
        description: 'PDF 합치기, 페이지 추출, 90도 회전, 이미지→PDF를 브라우저에서 무료로. 파일은 서버로 전송되지 않고 기기 안에서만 처리됩니다.'
      },
      a11y: { skip: '본문으로 건너뛰기' },
      brand: { name: '파일 도구' },
      nav: { image: '이미지 변환', imageShort: '이미지', pdf: 'PDF 도구', pdfShort: 'PDF', all: '도구 전체' },
      hero: {
        eyebrow: 'PDF 도구',
        title1: 'PDF, 합치고 나누고 돌리고,',
        title2: '올리지는 않고.',
        lede: '여러 PDF를 순서대로 합치고, 필요한 페이지만 뽑고, 방향을 돌리고, 사진을 PDF로 묶습니다. 모든 처리는 이 브라우저 안에서 일어납니다.',
        privacy: '새로고침하면 목록과 결과가 모두 사라집니다.',
        badge: '100% 브라우저 처리 · 서버 전송·저장 없음',
        trust1: '서버 업로드 없음 · 가입 없음',
        trust2: '페이지 수·파일 크기 제한 없음',
        trust3: '워터마크 없음 · 원본 그대로'
      },
      tab: { merge: '합치기', extract: '페이지 추출', rotate: '회전', image: '이미지→PDF' },
      drop: { browse: '파일 선택' },
      dropPdf: {
        title: 'PDF를 끌어다 놓거나 ',
        hint: 'PDF 여러 개 · 놓은 순서대로 합쳐집니다'
      },
      dropPdfOne: {
        title: 'PDF를 끌어다 놓거나 ',
        hint: 'PDF 한 개 · 페이지를 골라 새 PDF로 저장'
      },
      dropImg: {
        title: '사진을 끌어다 놓거나 ',
        hint: 'JPG · PNG · WebP · 장마다 한 페이지'
      },
      list: { add: '파일 추가', clear: '모두 지우기' },
      row: { remove: '목록에서 빼기' },
      file: { pages: '{n}페이지', change: '다른 파일' },
      merge: {
        count: '{n}개 파일',
        note: '위아래 화살표나 끌기로 순서를 바꿀 수 있습니다.',
        need: '합치려면 PDF를 2개 이상 추가하세요.',
        go: 'PDF 합치기',
        merging: '{done}/{total} 합치는 중…',
        reading: 'PDF를 읽는 중…',
        done: '합친 PDF를 저장했습니다.'
      },
      page: {
        all: '전체 선택',
        none: '선택 해제',
        apply: '적용',
        rangePh: '1-3, 5',
        chip: '{n}페이지',
        selected: '{total}페이지 중 {n}페이지 선택',
        pick: '페이지를 선택하세요.',
        invalid: '페이지 범위를 확인해 주세요. 예: 1-3, 5',
        moveUp: '위로 옮기기',
        moveDown: '아래로 옮기기'
      },
      extract: {
        go: '선택한 페이지 저장',
        done: '선택한 페이지를 저장했습니다.',
        working: '페이지를 뽑는 중…'
      },
      rot: {
        hint: '한 페이지씩 또는 전체를 90° 단위로 회전',
        cw: '오른쪽 90°',
        half: '180°',
        ccw: '왼쪽 90°',
        go: '회전해서 저장',
        done: '회전한 PDF를 저장했습니다.',
        working: '회전하는 중…'
      },
      img: {
        pageSize: '용지 크기',
        sizeFit: '이미지에 맞춤',
        sizeA4: 'A4',
        sizeLetter: 'Letter',
        margin: '여백',
        marginNone: '없음',
        marginSmall: '10 mm',
        marginBig: '20 mm',
        count: '{n}장',
        note: '사진 비율은 유지되고, 남는 공간은 가운데 정렬됩니다.',
        go: 'PDF 만들기',
        working: '{done}/{total} 만드는 중…',
        done: '이미지를 PDF로 저장했습니다.'
      },
      err: {
        notPdf: '{name} — PDF 파일이 아닙니다.',
        encrypted: '암호가 걸린 PDF는 열 수 없습니다. 암호를 먼저 풀어 주세요.',
        pdf: '{name} 파일을 읽지 못했습니다.',
        image: '{name} — JPG, PNG, WebP만 지원합니다.',
        noLib: 'PDF 엔진을 불러오지 못했습니다. 새로 고침해 주세요.',
        decodeImage: '{name} 파일을 읽지 못해 건너뛰었습니다.'
      },
      info: {
        a: '합치기',
        ad: 'PDF를 여러 개 놓고 순서를 정한 뒤 한 번에 합칩니다. 페이지 번호와 서식은 그대로 남습니다.',
        b: '추출·회전',
        bd: '필요한 페이지만 골라 새 PDF로 만들거나, 스캔본 방향을 90° 단위로 돌립니다.',
        c: '이미지→PDF',
        cd: '사진을 모아 한 개의 PDF로 묶습니다. A4·Letter 또는 사진에 딱 맞는 크기를 고르세요.'
      },
      faq: {
        title: '자주 묻는 질문',
        q1: '파일이 서버로 전송되나요?',
        a1: '아니요. PDF를 읽고 쓰는 일은 자바스크립트 라이브러리(pdf-lib)가 이 브라우저 안에서 처리합니다. 업로드도, 저장도 없습니다.',
        q2: '암호가 걸린 PDF도 되나요?',
        a2: '지원하지 않습니다. 암호를 먼저 푼 뒤에 사용해 주세요. 손상된 파일은 읽는 단계에서 걸러집니다.',
        q3: '페이지 순서는 어떻게 정하나요?',
        a3: '합치기 목록에서 파일을 끌어다 놓거나 화살표 버튼으로 위아래를 바꿀 수 있습니다. 목록의 순서가 그대로 PDF 순서가 됩니다.',
        q4: '큰 파일도 처리되나요?',
        a4: '기기 메모리가 허용하는 만큼 처리됩니다. 수백 페이지 문서는 데스크톱에서, 아주 큰 스캔본은 나눠서 처리하는 편이 안전합니다.'
      },
      foot: { note: '모든 처리는 브라우저에서. 쿠키로 파일을 추적하지 않습니다.' }
    },
    en: {
      meta: {
        title: 'PDF Toolkit — merge, extract, rotate and images to PDF',
        description: 'Merge PDFs, extract pages, rotate 90 degrees and turn images into a PDF, free in your browser. Nothing is uploaded — every file is processed on your device.'
      },
      a11y: { skip: 'Skip to content' },
      brand: { name: 'File tools' },
      nav: { image: 'Image converter', imageShort: 'Images', pdf: 'PDF tools', pdfShort: 'PDF', all: 'All tools' },
      hero: {
        eyebrow: 'PDF tools',
        title1: 'Merge, split, rotate',
        title2: 'PDFs without an upload.',
        lede: 'Combine PDFs in the order you choose, pull out the pages you need, turn scanned pages around, or wrap a set of photos into one PDF. All of it runs in this browser.',
        privacy: 'Refreshing the page clears the list and every result.',
        badge: '100% in your browser · nothing sent or stored',
        trust1: 'No upload, no account',
        trust2: 'No page or size limit',
        trust3: 'No watermark, original quality'
      },
      tab: { merge: 'Merge', extract: 'Extract pages', rotate: 'Rotate', image: 'Images to PDF' },
      drop: { browse: 'browse files' },
      dropPdf: {
        title: 'Drop PDFs here or ',
        hint: 'Several PDFs · joined in the order you drop them'
      },
      dropPdfOne: {
        title: 'Drop a PDF here or ',
        hint: 'One PDF · pick pages and save a new file'
      },
      dropImg: {
        title: 'Drop images here or ',
        hint: 'JPG · PNG · WebP · one page per image'
      },
      list: { add: 'Add files', clear: 'Clear all' },
      row: { remove: 'Remove from list' },
      file: { pages: '{n} pages', change: 'Another file' },
      merge: {
        count: '{n} files',
        note: 'Drag a row or use the arrows to change the order.',
        need: 'Add at least two PDFs to merge.',
        go: 'Merge PDFs',
        merging: 'Merging {done}/{total}…',
        reading: 'Reading PDFs…',
        done: 'Merged PDF saved.'
      },
      page: {
        all: 'Select all',
        none: 'Clear selection',
        apply: 'Apply',
        rangePh: '1-3, 5',
        chip: 'Page {n}',
        selected: '{n} of {total} pages selected',
        pick: 'Select the pages you need.',
        invalid: 'Check the page range. Example: 1-3, 5',
        moveUp: 'Move up',
        moveDown: 'Move down'
      },
      extract: {
        go: 'Save selected pages',
        done: 'Selected pages saved.',
        working: 'Extracting pages…'
      },
      rot: {
        hint: 'Rotate one page or all of them in 90° steps',
        cw: '90° right',
        half: '180°',
        ccw: '90° left',
        go: 'Save rotated PDF',
        done: 'Rotated PDF saved.',
        working: 'Rotating…'
      },
      img: {
        pageSize: 'Page size',
        sizeFit: 'Fit to image',
        sizeA4: 'A4',
        sizeLetter: 'Letter',
        margin: 'Margin',
        marginNone: 'None',
        marginSmall: '10 mm',
        marginBig: '20 mm',
        count: '{n} images',
        note: 'Image proportions are kept and each page is centred.',
        go: 'Create PDF',
        working: 'Building {done}/{total}…',
        done: 'Image PDF saved.'
      },
      err: {
        notPdf: '{name} — not a PDF file.',
        encrypted: 'This PDF is password-protected. Remove the password first.',
        pdf: 'Could not read {name}.',
        image: '{name} — only JPG, PNG and WebP are supported.',
        noLib: 'The PDF engine did not load. Please refresh the page.',
        decodeImage: 'Skipped {name} — the image could not be read.'
      },
      info: {
        a: 'Merge',
        ad: 'Drop several PDFs, set the order, and join them in one pass. Page numbering and layout stay intact.',
        b: 'Extract and rotate',
        bd: 'Keep only the pages you need in a new file, or turn scanned pages in 90° steps.',
        c: 'Images to PDF',
        cd: 'Collect photos into a single PDF on A4, Letter, or pages that match each image.'
      },
      faq: {
        title: 'Questions',
        q1: 'Are my files uploaded?',
        a1: 'No. Reading and writing PDFs is done by a JavaScript library (pdf-lib) inside this browser. Nothing is uploaded or stored.',
        q2: 'Do password-protected PDFs work?',
        a2: 'No. Remove the password first. Damaged files are rejected when they are read.',
        q3: 'How do I set the page order?',
        a3: 'Drag a row in the merge list or use the arrow buttons. The list order becomes the PDF order.',
        q4: 'Can it handle large files?',
        a4: 'As large as your device memory allows. For documents with hundreds of pages, a desktop browser is safer; very large scans are best split up.'
      },
      foot: { note: 'All processing happens in the browser. No cookies track your files.' }
    }
  };

  var PDFLib = window.PDFLib;
  var SIZE = { a4: [595.28, 841.89], letter: [612, 792] };

  var mergeState = { items: [], loading: false, busy: false, seq: 0 };
  var extractState = { name: '', size: 0, bytes: null, pages: 0, selected: {}, busy: false };
  var rotateState = { name: '', size: 0, bytes: null, pages: 0, selected: {}, angle: 90, busy: false };
  var imageState = { items: [], busy: false, seq: 0 };
  var ui = {};

  function t(key, vars) { return I18n.t(key, vars); }
  function locale() { return I18n.lang === 'ko' ? 'ko-KR' : 'en-US'; }

  function formatBytes(bytes) {
    if (!isFinite(bytes) || bytes <= 0) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    var kb = bytes / 1024;
    if (kb < 100) return (kb < 10 ? Math.round(kb * 10) / 10 : Math.round(kb)).toLocaleString(locale()) + ' KB';
    if (kb < 1024) return Math.round(kb).toLocaleString(locale()) + ' KB';
    var mb = kb / 1024;
    return (mb < 10 ? (Math.round(mb * 10) / 10).toLocaleString(locale()) : Math.round(mb).toLocaleString(locale())) + ' MB';
  }

  function toast(message, good) {
    var el = document.createElement('div');
    el.className = 'toast' + (good ? ' good' : '');
    el.textContent = message;
    ui.toastHost.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .2s'; el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 220);
    }, 3600);
  }

  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }

  function isEncrypted(error) {
    return /encrypt/i.test(String(error && error.message || error));
  }

  async function readPdf(file) {
    var bytes = new Uint8Array(await file.arrayBuffer());
    var doc = await PDFLib.PDFDocument.load(bytes);
    return { bytes: bytes, doc: doc, pages: doc.getPageCount() };
  }

  function wireDropzone(zone, input, onFiles) {
    zone.addEventListener('click', function () { input.click(); });
    zone.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.click(); }
    });
    input.addEventListener('change', function () {
      if (input.files && input.files.length) onFiles(input.files);
      input.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (type) {
      zone.addEventListener(type, function (event) { event.preventDefault(); zone.classList.add('is-over'); });
    });
    ['dragleave', 'dragend'].forEach(function (type) {
      zone.addEventListener(type, function () { zone.classList.remove('is-over'); });
    });
    zone.addEventListener('drop', function (event) {
      event.preventDefault();
      zone.classList.remove('is-over');
      if (event.dataTransfer && event.dataTransfer.files.length) onFiles(event.dataTransfer.files);
    });
  }

  /* ---------------- merge ---------------- */

  function mergeMetaText() {
    var pages = mergeState.items.reduce(function (s, i) { return s + i.pages; }, 0);
    var bytes = mergeState.items.reduce(function (s, i) { return s + i.size; }, 0);
    return t('file.pages', { n: pages }) + ' · ' + formatBytes(bytes);
  }

  async function addMergeFiles(fileList) {
    var files = Array.prototype.slice.call(fileList);
    mergeState.loading = true;
    updateMergeHeader(t('merge.reading'));
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        toast(t('err.notPdf', { name: file.name }));
        continue;
      }
      try {
        var loaded = await readPdf(file);
        mergeState.items.push({
          id: ++mergeState.seq,
          name: file.name,
          size: file.size,
          bytes: loaded.bytes,
          pages: loaded.pages
        });
      } catch (error) {
        toast(isEncrypted(error) ? t('err.encrypted') : t('err.pdf', { name: file.name }));
      }
    }
    mergeState.loading = false;
    renderMerge();
  }

  function updateMergeHeader(override) {
    ui.mergeCount.textContent = t('merge.count', { n: mergeState.items.length });
    ui.mergeMeta.textContent = '· ' + (override || mergeMetaText());
  }

  function renderMerge() {
    var has = mergeState.items.length > 0;
    ui.mergeArea.hidden = !has;
    ui.dzMerge.classList.toggle('compact', has);
    ui.dzMerge.querySelector('.dz-title').innerHTML = has
      ? '<span>' + t('list.add') + '</span>'
      : '<span>' + t('dropPdf.title') + '</span><u>' + t('drop.browse') + '</u>';
    ui.dzMerge.querySelector('.dz-hint').textContent = t('dropPdf.hint');
    ui.dropHolderMerge.hidden = false;
    updateMergeHeader();

    var list = ui.mergeList;
    list.innerHTML = '';
    mergeState.items.forEach(function (item, index) {
      var li = document.createElement('li');
      li.draggable = true;
      li.dataset.index = String(index);
      li.innerHTML =
        '<span class="order-num">' + (index + 1) + '</span>' +
        '<span class="thumb"><span class="file-glyph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h8l4 4V20.5H6z"/><path d="M14 3.5v4h4"/></svg></span></span>' +
        '<div class="f-info"><div class="f-name"></div><div class="f-meta"></div></div>' +
        '<div class="f-actions">' +
        '<button type="button" class="icon-btn move-up" aria-label="' + t('page.moveUp') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V6"/><path d="m6.5 11.5 5.5-5.5 5.5 5.5"/></svg></button>' +
        '<button type="button" class="icon-btn move-down" aria-label="' + t('page.moveDown') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v13"/><path d="m6.5 12.5 5.5 5.5 5.5-5.5"/></svg></button>' +
        '<button type="button" class="icon-btn remove" aria-label="' + t('row.remove') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
        '</div>';
      li.querySelector('.f-name').textContent = item.name;
      li.querySelector('.f-name').title = item.name;
      li.querySelector('.f-meta').textContent = t('file.pages', { n: item.pages }) + ' · ' + formatBytes(item.size);
      li.querySelector('.move-up').disabled = index === 0;
      li.querySelector('.move-down').disabled = index === mergeState.items.length - 1;
      li.querySelector('.move-up').addEventListener('click', function () { moveMerge(index, -1); });
      li.querySelector('.move-down').addEventListener('click', function () { moveMerge(index, 1); });
      li.querySelector('.remove').addEventListener('click', function () {
        mergeState.items.splice(index, 1);
        renderMerge();
      });
      li.addEventListener('dragstart', function (event) {
        mergeState.dragIndex = index;
        li.classList.add('dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', String(index));
        }
      });
      li.addEventListener('dragend', function () {
        li.classList.remove('dragging');
        clearDropMarks();
      });
      li.addEventListener('dragover', function (event) {
        if (mergeState.dragIndex === undefined || mergeState.dragIndex === null) return;
        event.preventDefault();
        var rect = li.getBoundingClientRect();
        var after = event.clientY > rect.top + rect.height / 2;
        clearDropMarks();
        li.classList.add(after ? 'drop-after' : 'drop-before');
      });
      li.addEventListener('drop', function (event) {
        event.preventDefault();
        var from = mergeState.dragIndex;
        if (from === undefined || from === null) return;
        var rect = li.getBoundingClientRect();
        var after = event.clientY > rect.top + rect.height / 2;
        var target = index + (after ? 1 : 0);
        if (from < target) target--;
        var moved = mergeState.items.splice(from, 1)[0];
        mergeState.items.splice(target, 0, moved);
        mergeState.dragIndex = null;
        clearDropMarks();
        renderMerge();
      });
      list.appendChild(li);
    });

    ui.mergeGo.disabled = mergeState.items.length < 2 || mergeState.busy || mergeState.loading;
    ui.mergeNote = document.querySelector('#panel-merge .action-note');
    ui.mergeNote.textContent = mergeState.items.length < 2 ? t('merge.need') : t('merge.note');
  }

  function clearDropMarks() {
    var rows = ui.mergeList.querySelectorAll('li');
    for (var i = 0; i < rows.length; i++) rows[i].classList.remove('drop-before', 'drop-after');
  }

  function moveMerge(index, delta) {
    var to = index + delta;
    if (to < 0 || to >= mergeState.items.length) return;
    var item = mergeState.items.splice(index, 1)[0];
    mergeState.items.splice(to, 0, item);
    renderMerge();
  }

  async function doMerge() {
    if (mergeState.items.length < 2 || mergeState.busy) return;
    mergeState.busy = true;
    ui.mergeGo.disabled = true;
    try {
      var out = await PDFLib.PDFDocument.create();
      for (var i = 0; i < mergeState.items.length; i++) {
        updateMergeHeader(t('merge.merging', { done: i + 1, total: mergeState.items.length }));
        var item = mergeState.items[i];
        var src = await PDFLib.PDFDocument.load(item.bytes);
        var pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach(function (page) { out.addPage(page); });
      }
      var bytes = await out.save();
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'merged.pdf');
      toast(t('merge.done'), true);
    } catch (error) {
      toast(isEncrypted(error) ? t('err.encrypted') : t('err.pdf', { name: 'PDF' }));
    } finally {
      mergeState.busy = false;
      renderMerge();
    }
  }

  /* ---------------- page grids ---------------- */

  function parseRange(text, max) {
    var set = {};
    text.split(/[,\s]+/).forEach(function (token) {
      if (!token) return;
      var range = token.match(/^(\d+)\s*[-~]\s*(\d+)$/);
      if (range) {
        var a = Number(range[1]);
        var b = Number(range[2]);
        if (a > b) { var tmp = a; a = b; b = tmp; }
        for (var i = Math.max(1, a); i <= Math.min(max, b); i++) set[i - 1] = true;
      } else if (/^\d+$/.test(token)) {
        var n = Number(token);
        if (n >= 1 && n <= max) set[n - 1] = true;
      }
    });
    return set;
  }

  function countKeys(obj) { return Object.keys(obj).length; }

  function buildGrid(grid, pages, getSelected, options) {
    grid.innerHTML = '';
    var current = getSelected();
    var fragment = document.createDocumentFragment();
    for (var i = 0; i < pages; i++) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'page-chip';
      chip.dataset.page = String(i);
      chip.setAttribute('aria-pressed', current[i] ? 'true' : 'false');
      chip.setAttribute('aria-label', t('page.chip', { n: i + 1 }));
      var inner = '<span>' + (i + 1) + '</span>';
      if (options && options.rotations && options.rotations[i]) {
        inner = '<span class="rot">' + options.rotations[i] + '°</span>' + inner;
      }
      chip.innerHTML = inner;
      chip.addEventListener('click', function () {
        var idx = Number(this.dataset.page);
        var selected = getSelected();
        if (selected[idx]) delete selected[idx];
        else selected[idx] = true;
        this.setAttribute('aria-pressed', selected[idx] ? 'true' : 'false');
        options.onChange();
      });
      fragment.appendChild(chip);
    }
    grid.appendChild(fragment);
  }

  /* ---------------- extract ---------------- */

  async function loadExtract(file) {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast(t('err.notPdf', { name: file.name }));
      return;
    }
    try {
      var loaded = await readPdf(file);
      extractState = {
        name: file.name, size: file.size, bytes: loaded.bytes,
        pages: loaded.pages, selected: {}, busy: false
      };
      ui.holderExtract.hidden = true;
      ui.extractArea.hidden = false;
      renderExtract();
    } catch (error) {
      toast(isEncrypted(error) ? t('err.encrypted') : t('err.pdf', { name: file.name }));
    }
  }

  function renderExtract() {
    ui.extractName.textContent = extractState.name;
    ui.extractName.title = extractState.name;
    ui.extractMeta.textContent = t('file.pages', { n: extractState.pages }) + ' · ' + formatBytes(extractState.size);
    ui.extractArea.hidden = false;
    ui.holderExtract.hidden = true;
    ui.extractRange.placeholder = t('page.rangePh');
    buildGrid(ui.extractGrid, extractState.pages, function () { return extractState.selected; }, { onChange: updateExtractStatus });
    ui.extractGrid.querySelectorAll('.page-chip').forEach(function (chip) {
      chip.setAttribute('aria-pressed', extractState.selected[Number(chip.dataset.page)] ? 'true' : 'false');
    });
    updateExtractStatus();
  }

  function updateExtractStatus() {
    var n = countKeys(extractState.selected);
    ui.extractNote.textContent = n
      ? t('page.selected', { total: extractState.pages, n: n })
      : t('page.pick');
    ui.extractGo.disabled = n === 0 || extractState.busy;
  }

  function setExtractSelection(next) {
    extractState.selected = next;
    var chips = ui.extractGrid.querySelectorAll('.page-chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', next[i] ? 'true' : 'false');
    }
    updateExtractStatus();
  }

  async function doExtract() {
    var indices = Object.keys(extractState.selected).map(Number).sort(function (a, b) { return a - b; });
    if (!indices.length || extractState.busy) return;
    extractState.busy = true;
    ui.extractGo.disabled = true;
    ui.extractNote.textContent = t('extract.working');
    try {
      var src = await PDFLib.PDFDocument.load(extractState.bytes);
      var out = await PDFLib.PDFDocument.create();
      var pages = await out.copyPages(src, indices);
      pages.forEach(function (page) { out.addPage(page); });
      var bytes = await out.save();
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'pages.pdf');
      toast(t('extract.done'), true);
    } catch (error) {
      toast(t('err.pdf', { name: extractState.name }));
    } finally {
      extractState.busy = false;
      updateExtractStatus();
    }
  }

  /* ---------------- rotate ---------------- */

  async function loadRotate(file) {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast(t('err.notPdf', { name: file.name }));
      return;
    }
    try {
      var loaded = await readPdf(file);
      var selected = {};
      for (var i = 0; i < loaded.pages; i++) selected[i] = true;
      rotateState = {
        name: file.name, size: file.size, bytes: loaded.bytes,
        pages: loaded.pages, selected: selected, angle: rotateState.angle || 90, busy: false,
        rotations: loaded.doc.getPages().map(function (p) { return p.getRotation().angle || 0; })
      };
      ui.holderRotate.hidden = true;
      ui.rotateArea.hidden = false;
      renderRotate();
    } catch (error) {
      toast(isEncrypted(error) ? t('err.encrypted') : t('err.pdf', { name: file.name }));
    }
  }

  function renderRotate() {
    ui.rotateName.textContent = rotateState.name;
    ui.rotateName.title = rotateState.name;
    ui.rotateMeta.textContent = t('file.pages', { n: rotateState.pages }) + ' · ' + formatBytes(rotateState.size);
    ui.rotateArea.hidden = false;
    ui.holderRotate.hidden = true;
    var rotations = rotateState.rotations || [];
    buildGrid(ui.rotateGrid, rotateState.pages, function () { return rotateState.selected; }, {
      rotations: rotations,
      onChange: updateRotateStatus
    });
    updateRotateStatus();
  }

  function updateRotateStatus() {
    var n = countKeys(rotateState.selected);
    ui.rotateNote.textContent = n
      ? t('page.selected', { total: rotateState.pages, n: n })
      : t('page.pick');
    ui.rotateGo.disabled = n === 0 || rotateState.busy;
  }

  function setRotateSelection(next) {
    rotateState.selected = next;
    var chips = ui.rotateGrid.querySelectorAll('.page-chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', next[i] ? 'true' : 'false');
    }
    updateRotateStatus();
  }

  async function doRotate() {
    var indices = Object.keys(rotateState.selected).map(Number);
    if (!indices.length || rotateState.busy) return;
    rotateState.busy = true;
    ui.rotateGo.disabled = true;
    ui.rotateNote.textContent = t('rot.working');
    try {
      var doc = await PDFLib.PDFDocument.load(rotateState.bytes);
      indices.forEach(function (index) {
        var page = doc.getPage(index);
        var current = page.getRotation().angle || 0;
        page.setRotation(PDFLib.degrees((current + rotateState.angle) % 360));
      });
      var bytes = await doc.save();
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'rotated.pdf');
      toast(t('rot.done'), true);
    } catch (error) {
      toast(t('err.pdf', { name: rotateState.name }));
    } finally {
      rotateState.busy = false;
      updateRotateStatus();
    }
  }

  /* ---------------- images to PDF ---------------- */

  async function addImages(fileList) {
    var files = Array.prototype.slice.call(fileList);
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        toast(t('err.image', { name: file.name }));
        continue;
      }
      imageState.items.push({
        id: ++imageState.seq,
        file: file,
        name: file.name,
        size: file.size,
        thumbUrl: URL.createObjectURL(file)
      });
    }
    renderImages();
  }

  function renderImages() {
    var has = imageState.items.length > 0;
    ui.imageArea.hidden = !has;
    ui.dzImage.classList.toggle('compact', has);
    ui.dzImage.querySelector('.dz-title').innerHTML = has
      ? '<span>' + t('list.add') + '</span>'
      : '<span>' + t('dropImg.title') + '</span><u>' + t('drop.browse') + '</u>';
    ui.dzImage.querySelector('.dz-hint').textContent = t('dropImg.hint');

    ui.imageCount.textContent = t('img.count', { n: imageState.items.length });
    ui.imageMeta.textContent = '· ' + formatBytes(imageState.items.reduce(function (s, i) { return s + i.size; }, 0));

    var list = ui.imageList;
    list.innerHTML = '';
    imageState.items.forEach(function (item, index) {
      var li = document.createElement('li');
      li.draggable = true;
      li.dataset.index = String(index);
      var img = document.createElement('img');
      img.alt = ''; img.src = item.thumbUrl;
      li.innerHTML =
        '<span class="order-num">' + (index + 1) + '</span>' +
        '<span class="thumb"></span>' +
        '<div class="f-info"><div class="f-name"></div><div class="f-meta"></div></div>' +
        '<div class="f-actions">' +
        '<button type="button" class="icon-btn move-up" aria-label="' + t('page.moveUp') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V6"/><path d="m6.5 11.5 5.5-5.5 5.5 5.5"/></svg></button>' +
        '<button type="button" class="icon-btn move-down" aria-label="' + t('page.moveDown') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v13"/><path d="m6.5 12.5 5.5 5.5 5.5-5.5"/></svg></button>' +
        '<button type="button" class="icon-btn remove" aria-label="' + t('row.remove') + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
        '</div>';
      li.querySelector('.thumb').appendChild(img);
      li.querySelector('.f-name').textContent = item.name;
      li.querySelector('.f-name').title = item.name;
      li.querySelector('.f-meta').textContent = formatBytes(item.size);
      li.querySelector('.move-up').disabled = index === 0;
      li.querySelector('.move-down').disabled = index === imageState.items.length - 1;
      li.querySelector('.move-up').addEventListener('click', function () { moveImage(index, -1); });
      li.querySelector('.move-down').addEventListener('click', function () { moveImage(index, 1); });
      li.querySelector('.remove').addEventListener('click', function () {
        URL.revokeObjectURL(item.thumbUrl);
        imageState.items.splice(index, 1);
        renderImages();
      });
      li.addEventListener('dragstart', function (event) {
        imageState.dragIndex = index;
        li.classList.add('dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', String(index));
        }
      });
      li.addEventListener('dragend', function () { li.classList.remove('dragging'); });
      li.addEventListener('drop', function (event) {
        event.preventDefault();
        var from = imageState.dragIndex;
        if (from === undefined || from === null) return;
        var rect = li.getBoundingClientRect();
        var after = event.clientY > rect.top + rect.height / 2;
        var target = index + (after ? 1 : 0);
        if (from < target) target--;
        var moved = imageState.items.splice(from, 1)[0];
        imageState.items.splice(target, 0, moved);
        imageState.dragIndex = null;
        renderImages();
      });
      li.addEventListener('dragover', function (event) {
        if (imageState.dragIndex === undefined || imageState.dragIndex === null) return;
        event.preventDefault();
      });
      list.appendChild(li);
    });

    ui.imageGo.disabled = imageState.items.length === 0 || imageState.busy;
  }

  function moveImage(index, delta) {
    var to = index + delta;
    if (to < 0 || to >= imageState.items.length) return;
    var item = imageState.items.splice(index, 1)[0];
    imageState.items.splice(to, 0, item);
    renderImages();
  }

  function imageToJpeg(file) {
    return new Promise(function (resolve, reject) {
      createImageBitmap(file).then(function (bitmap) {
        var canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0);
        if (bitmap.close) bitmap.close();
        canvas.toBlob(function (blob) {
          canvas.width = 0; canvas.height = 0;
          if (blob) resolve(blob); else reject(new Error('encode'));
        }, 'image/jpeg', 0.9);
      }).catch(reject);
    });
  }

  async function doImagesToPdf() {
    if (!imageState.items.length || imageState.busy) return;
    imageState.busy = true;
    ui.imageGo.disabled = true;
    var size = ui.pageSize.value;
    var marginMm = Number(ui.imgMargin.value);
    try {
      var out = await PDFLib.PDFDocument.create();
      var added = 0;
      for (var i = 0; i < imageState.items.length; i++) {
        ui.imageMeta.textContent = '· ' + t('img.working', { done: i + 1, total: imageState.items.length });
        var item = imageState.items[i];
        try {
          var bitmap = await createImageBitmap(item.file);
          var iw = bitmap.width;
          var ih = bitmap.height;
          var embed;
          if (item.file.type === 'image/png') {
            embed = await out.embedPng(await item.file.arrayBuffer());
          } else {
            var jpeg = await imageToJpeg(item.file);
            embed = await out.embedJpg(await jpeg.arrayBuffer());
          }
          if (bitmap.close) bitmap.close();

          var pw, ph, margin = marginMm * 72 / 25.4;
          if (size === 'fit') {
            var longSide = 842;
            if (iw >= ih) { pw = longSide; ph = longSide * ih / iw; }
            else { ph = longSide; pw = longSide * iw / ih; }
            margin = 0;
          } else {
            var pair = SIZE[size] || SIZE.a4;
            pw = pair[0]; ph = pair[1];
            if (iw > ih) { var swap = pw; pw = ph; ph = swap; }
          }
          var availW = pw - margin * 2;
          var availH = ph - margin * 2;
          var scale = Math.min(availW / iw, availH / ih);
          var w = iw * scale;
          var h = ih * scale;
          var page = out.addPage([pw, ph]);
          page.drawImage(embed, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
          added++;
        } catch (imageError) {
          toast(t('err.decodeImage', { name: item.name }));
        }
      }
      if (!added) throw new Error('no pages');
      var bytes = await out.save();
      saveBlob(new Blob([bytes], { type: 'application/pdf' }), 'images.pdf');
      toast(t('img.done'), true);
    } catch (error) {
      toast(t('err.pdf', { name: 'PDF' }));
    } finally {
      imageState.busy = false;
      renderImages();
    }
  }

  /* ---------------- tabs ---------------- */

  function selectTab(name) {
    var tabs = document.querySelectorAll('[role="tab"]');
    for (var i = 0; i < tabs.length; i++) {
      var active = tabs[i].dataset.tab === name;
      tabs[i].setAttribute('aria-selected', active ? 'true' : 'false');
      tabs[i].tabIndex = active ? 0 : -1;
      var panel = document.getElementById('panel-' + tabs[i].dataset.tab);
      if (panel) panel.hidden = !active;
    }
  }

  function bindTabs() {
    var tabs = document.querySelectorAll('[role="tab"]');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { selectTab(this.dataset.tab); });
      tabs[i].addEventListener('keydown', function (event) {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
        event.preventDefault();
        var list = Array.prototype.slice.call(tabs);
        var idx = list.indexOf(this);
        var next = list[(idx + (event.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length];
        next.focus();
        selectTab(next.dataset.tab);
      });
    }
  }

  /* ---------------- boot ---------------- */

  function bind() {
    ui.toastHost = document.getElementById('toastHost');

    ui.dzMerge = document.getElementById('dzMerge');
    ui.inMerge = document.getElementById('inMerge');
    ui.mergeArea = document.getElementById('mergeArea');
    ui.mergeList = document.getElementById('mergeList');
    ui.mergeCount = document.getElementById('mergeCount');
    ui.mergeMeta = document.getElementById('mergeMeta');
    ui.mergeAdd = document.getElementById('mergeAdd');
    ui.mergeClear = document.getElementById('mergeClear');
    ui.mergeGo = document.getElementById('mergeGo');
    ui.dropHolderMerge = document.getElementById('dzMerge').closest('.drop-holder');

    ui.dzExtract = document.getElementById('dzExtract');
    ui.inExtract = document.getElementById('inExtract');
    ui.holderExtract = ui.dzExtract.closest('.drop-holder');
    ui.extractArea = document.getElementById('extractArea');
    ui.extractName = document.getElementById('extractName');
    ui.extractMeta = document.getElementById('extractMeta');
    ui.extractGrid = document.getElementById('extractGrid');
    ui.extractRange = document.getElementById('extractRange');
    ui.extractAll = document.getElementById('extractAll');
    ui.extractNone = document.getElementById('extractNone');
    ui.extractNote = document.getElementById('extractNote');
    ui.extractGo = document.getElementById('extractGo');

    ui.dzRotate = document.getElementById('dzRotate');
    ui.inRotate = document.getElementById('inRotate');
    ui.holderRotate = ui.dzRotate.closest('.drop-holder');
    ui.rotateArea = document.getElementById('rotateArea');
    ui.rotateName = document.getElementById('rotateName');
    ui.rotateMeta = document.getElementById('rotateMeta');
    ui.rotateGrid = document.getElementById('rotateGrid');
    ui.rotateNote = document.getElementById('rotateNote');
    ui.rotateGo = document.getElementById('rotateGo');

    ui.dzImage = document.getElementById('dzImage');
    ui.inImage = document.getElementById('inImage');
    ui.imageArea = document.getElementById('imageArea');
    ui.imageList = document.getElementById('imageList');
    ui.imageCount = document.getElementById('imageCount');
    ui.imageMeta = document.getElementById('imageMeta');
    ui.imageGo = document.getElementById('imageGo');
    ui.pageSize = document.getElementById('pageSize');
    ui.imgMargin = document.getElementById('imgMargin');

    wireDropzone(ui.dzMerge, ui.inMerge, addMergeFiles);
    ui.mergeAdd.addEventListener('click', function () { ui.inMerge.click(); });
    ui.mergeClear.addEventListener('click', function () { mergeState.items = []; renderMerge(); });
    ui.mergeGo.addEventListener('click', doMerge);

    wireDropzone(ui.dzExtract, ui.inExtract, function (files) { loadExtract(files[0]); });
    wireDropzone(ui.dzRotate, ui.inRotate, function (files) { loadRotate(files[0]); });
    wireDropzone(ui.dzImage, ui.inImage, addImages);

    document.getElementById('extractChange').addEventListener('click', function () {
      extractState = { name: '', size: 0, bytes: null, pages: 0, selected: {}, busy: false };
      ui.extractArea.hidden = true;
      ui.holderExtract.hidden = false;
    });
    document.getElementById('rotateChange').addEventListener('click', function () {
      rotateState = { name: '', size: 0, bytes: null, pages: 0, selected: {}, angle: rotateState.angle, busy: false };
      ui.rotateArea.hidden = true;
      ui.holderRotate.hidden = false;
    });

    ui.extractAll.addEventListener('click', function () {
      var all = {};
      for (var i = 0; i < extractState.pages; i++) all[i] = true;
      setExtractSelection(all);
    });
    ui.extractNone.addEventListener('click', function () { setExtractSelection({}); });
    document.getElementById('extractApply').addEventListener('click', function () {
      var next = parseRange(ui.extractRange.value, extractState.pages);
      if (!countKeys(next)) { toast(t('page.invalid')); return; }
      setExtractSelection(next);
    });
    ui.extractGo.addEventListener('click', doExtract);

    document.getElementById('rotateAll').addEventListener('click', function () {
      var all = {};
      for (var i = 0; i < rotateState.pages; i++) all[i] = true;
      setRotateSelection(all);
    });
    document.getElementById('rotateNone').addEventListener('click', function () { setRotateSelection({}); });
    document.getElementById('angleGroup').addEventListener('click', function (event) {
      var button = event.target.closest('button[data-angle]');
      if (!button) return;
      rotateState.angle = Number(button.dataset.angle);
      var buttons = this.querySelectorAll('button');
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute('aria-pressed', buttons[i] === button ? 'true' : 'false');
      }
    });
    ui.rotateGo.addEventListener('click', doRotate);

    ui.imageAdd = document.getElementById('imageAdd');
    ui.imageAdd.addEventListener('click', function () { ui.inImage.click(); });
    document.getElementById('imageClear').addEventListener('click', function () {
      imageState.items.forEach(function (item) { URL.revokeObjectURL(item.thumbUrl); });
      imageState.items = [];
      renderImages();
    });
    ui.imageGo.addEventListener('click', doImagesToPdf);

    bindTabs();

    if (!PDFLib) {
      toast(t('err.noLib'));
      ui.mergeGo.disabled = true;
    }

    I18n.onChange(function () {
      renderMerge();
      if (extractState.pages) renderExtract();
      if (rotateState.pages) renderRotate();
      renderImages();
    });

    renderMerge();
    renderImages();
    updateMergeHeader();
  }

  I18n.init(I18N);
  document.addEventListener('DOMContentLoaded', bind);
})();
