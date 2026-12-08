/* 이미지 변환·압축 — all work happens in this tab (Canvas API). */
(function () {
  'use strict';

  var I18N = {
    ko: {
      meta: {
        title: '이미지 변환·압축 — JPG PNG WebP 무료 변환기 | Image Converter',
        description: 'JPG·PNG·WebP 이미지를 브라우저에서 바로 변환·압축·크기 조절하세요. 파일은 서버로 전송되지 않습니다. Convert, compress and resize images free — files never leave your device.'
      },
      a11y: { skip: '본문으로 건너뛰기' },
      brand: { name: '파일 도구' },
      nav: { image: '이미지 변환', imageShort: '이미지', pdf: 'PDF 도구', pdfShort: 'PDF', all: '도구 전체' },
      hero: {
        eyebrow: '이미지 도구',
        title1: '이미지, 바꾸고 줄이고,',
        title2: '올리지는 않고.',
        lede: 'JPG·PNG·WebP를 한 번에 변환하고 압축하세요. 사진에 붙은 EXIF와 위치 정보는 결과물에서 지워집니다.',
        privacy: '새로고침하면 목록과 결과가 모두 사라집니다.',
        badge: '100% 브라우저 처리 · 서버 전송·저장 없음',
        trust1: '서버 업로드 없음 · 가입 없음',
        trust2: 'EXIF·촬영 위치 자동 제거',
        trust3: '워터마크 없음 · 무료'
      },
      pick: { heading: '사진 고르기' },
      drop: {
        title: '사진을 끌어다 놓거나 ',
        browse: '파일 선택',
        hint: 'JPG · PNG · WebP · 한 번에 최대 50장',
        aria: '이미지 파일 선택'
      },
      list: {
        count: '{n}장',
        add: '파일 추가',
        clear: '모두 지우기',
        total: '{size}'
      },
      set: {
        title: '변환 설정',
        format: '파일 형식',
        quality: '품질',
        qualityHint: '낮을수록 가볍고, 높을수록 원본에 가깝습니다.',
        width: '최대 가로폭',
        widthOriginal: '원본 크기 유지',
        widthHint: '세로 사진은 비율을 지키며 함께 줄어듭니다.',
        exifNote: '저장할 때 EXIF·GPS 정보가 지워집니다.',
        fmtWebp: 'WebP — 같은 화질에서 가장 작습니다.',
        fmtJpeg: 'JPG — 어디서나 열립니다. 투명 배경은 흰색으로 채워집니다.',
        fmtPng: 'PNG — 무손실, 투명 배경 유지. 사진에는 용량이 큽니다.',
        pngQuality: 'PNG는 무손실이라 품질 설정이 적용되지 않습니다.'
      },
      sum: {
        size: '용량',
        saved: '절감',
        zip: 'ZIP으로 모두 받기',
        zipShort: 'ZIP 다운로드',
        zipHint: '개별 파일은 목록의 받기 버튼으로 저장하세요.',
        busy: '{done}/{total} 변환 중',
        done: '{n}장 완료',
        mixed: '{n}장 완료 · {e}장 실패',
        savedShort: '{pct}% 절감',
        grewShort: '{pct}% 더 큼',
        sameShort: '용량 그대로',
        note: '{n}장 · {format} {q}%',
        mode: '{format} · {q}%',
        empty: '사진을 추가하면 변환 후 용량이 표시됩니다.'
      },
      row: {
        saved: '-{pct}%',
        grew: '+{pct}%',
        same: '0%',
        failed: '변환하지 못했습니다',
        download: '받기',
        remove: '목록에서 빼기',
        converting: '변환 중'
      },
      toast: {
        unsupported: '{name} — JPG, PNG, WebP만 지원합니다.',
        tooMany: '한 번에 50장까지 처리할 수 있습니다.',
        zipDone: 'ZIP 파일을 만들었습니다.',
        decode: '{name} 파일을 읽지 못했습니다.',
        allCleared: '목록을 비웠습니다.'
      },
      info: {
        s1t: '사진을 고릅니다',
        s1d: '여러 장을 한 번에 끌어다 놓아도 됩니다. 원본은 그대로 두고 사본만 바뀝니다.',
        s2t: '형식과 크기를 정합니다',
        s2d: '웹에 올릴 사진은 WebP 82%, 메신저용은 JPG 70% 정도가 무난합니다.',
        s3t: '받아서 쓰면 됩니다',
        s3d: '낱개로 받거나 ZIP 하나로 묶어 받으세요. 결과는 이 브라우저 안에서만 만들어집니다.'
      },
      faq: {
        title: '자주 묻는 질문',
        q1: '사진이 정말 서버로 안 올라가나요?',
        a1: '네. 이 페이지는 이미지를 자바스크립트로 읽어 브라우저 안에서 다시 그립니다. 네트워크 요청을 보내지 않으며, 인터넷을 끊어도 변환이 됩니다.',
        q2: '화질이 얼마나 떨어지나요?',
        a2: '품질 82%는 화면에서 보기에는 원본과 구분하기 어려운 수준입니다. 인쇄용이라면 90% 이상을 권합니다. PNG는 무손실이라 품질 값이 적용되지 않습니다.',
        q3: '투명 배경은 어떻게 되나요?',
        a3: 'PNG와 WebP는 투명도를 유지합니다. JPG는 투명도를 지원하지 않아 배경이 흰색으로 채워집니다.',
        q4: '확장자만 바꾸는 것과 뭐가 다른가요?',
        a4: '확장자만 바꾸면 파일 내용은 그대로라 열리지 않는 경우가 많습니다. 이 도구는 실제로 픽셀을 다시 인코딩해 새 형식의 파일을 만듭니다.'
      },
      foot: { note: '모든 처리는 브라우저에서. 쿠키로 파일을 추적하지 않습니다.' }
    },
    en: {
      meta: {
        title: 'Image Converter — JPG, PNG, WebP compression in your browser',
        description: 'Convert, compress and resize JPG, PNG and WebP images right in your browser. EXIF and GPS data are stripped, files never leave your device, and there is nothing to sign up for.'
      },
      a11y: { skip: 'Skip to content' },
      brand: { name: 'File tools' },
      nav: { image: 'Image converter', imageShort: 'Images', pdf: 'PDF tools', pdfShort: 'PDF', all: 'All tools' },
      hero: {
        eyebrow: 'Image tools',
        title1: 'Convert and compress',
        title2: 'images without an upload.',
        lede: 'Turn JPG, PNG and WebP into the format and size you need, several at a time. EXIF and location data are stripped from everything you download.',
        privacy: 'Refreshing the page clears the list and every result.',
        badge: '100% in your browser · nothing sent or stored',
        trust1: 'No upload, no account',
        trust2: 'EXIF and GPS removed',
        trust3: 'No watermark, free to use'
      },
      pick: { heading: 'Choose photos' },
      drop: {
        title: 'Drop images here or ',
        browse: 'browse files',
        hint: 'JPG · PNG · WebP · up to 50 at a time',
        aria: 'Choose image files'
      },
      list: {
        count: '{n} photos',
        add: 'Add files',
        clear: 'Clear all',
        total: '{size}'
      },
      set: {
        title: 'Settings',
        format: 'Format',
        quality: 'Quality',
        qualityHint: 'Lower is lighter, higher stays closer to the original.',
        width: 'Maximum width',
        widthOriginal: 'Keep original size',
        widthHint: 'Portrait photos scale down with the same ratio.',
        exifNote: 'EXIF and GPS data are stripped on save.',
        fmtWebp: 'WebP — smallest at the same quality.',
        fmtJpeg: 'JPG — opens everywhere. Transparent areas become white.',
        fmtPng: 'PNG — lossless, keeps transparency. Large for photos.',
        pngQuality: 'PNG is lossless, so the quality setting does not apply.'
      },
      sum: {
        size: 'Size',
        saved: 'Saved',
        zip: 'Download all as ZIP',
        zipShort: 'Download ZIP',
        zipHint: 'Or save each file from the list.',
        busy: 'Converting {done}/{total}',
        done: '{n} done',
        mixed: '{n} done · {e} failed',
        savedShort: '{pct}% smaller',
        grewShort: '{pct}% larger',
        sameShort: 'same size',
        note: '{n} photos · {format} {q}%',
        mode: '{format} · {q}%',
        empty: 'Add photos to see the converted size here.'
      },
      row: {
        saved: '-{pct}%',
        grew: '+{pct}%',
        same: '0%',
        failed: 'Could not convert',
        download: 'Download',
        remove: 'Remove from list',
        converting: 'Converting'
      },
      toast: {
        unsupported: '{name} — only JPG, PNG and WebP are supported.',
        tooMany: 'Up to 50 images at a time.',
        zipDone: 'ZIP file is ready.',
        decode: 'Could not read {name}.',
        allCleared: 'List cleared.'
      },
      info: {
        s1t: 'Pick your photos',
        s1d: 'Drop as many as you like. The originals stay untouched; only copies change.',
        s2t: 'Choose a format and size',
        s2d: 'For the web, WebP at 82% is a safe default. For messaging, JPG at 70%.',
        s3t: 'Download and go',
        s3d: 'Save files one by one or as a single ZIP. Everything is built inside this browser.'
      },
      faq: {
        title: 'Questions',
        q1: 'Are my photos really not uploaded?',
        a1: 'Correct. The page reads each image with JavaScript and redraws it inside your browser. It makes no network requests, and conversion still works with the connection off.',
        q2: 'How much quality do I lose?',
        a2: 'At 82% the difference is hard to see on a screen. For print, use 90% or higher. PNG is lossless, so the quality value is ignored.',
        q3: 'What happens to transparency?',
        a3: 'PNG and WebP keep it. JPG does not support transparency, so transparent areas are filled with white.',
        q4: 'How is this different from renaming the extension?',
        a4: 'Renaming leaves the file contents unchanged, so most apps will not open it. This tool re-encodes the pixels into a real file of the new format.'
      },
      foot: { note: 'All processing happens in the browser. No cookies track your files.' }
    }
  };

  var MAX_FILES = 50;
  var MIME = { webp: 'image/webp', jpeg: 'image/jpeg', png: 'image/png' };
  var EXT = { webp: 'webp', jpeg: 'jpg', png: 'png' };
  var LABEL = { webp: 'WebP', jpeg: 'JPG', png: 'PNG' };

  var state = {
    items: [],
    format: 'webp',
    quality: 0.82,
    maxWidth: 0,
    version: 0
  };
  var running = false;
  var dirty = false;
  var seq = 0;
  var ui = {};

  function t(key, vars) { return I18n.t(key, vars); }
  function locale() { return I18n.lang === 'ko' ? 'ko-KR' : 'en-US'; }

  function formatBytes(bytes) {
    if (!isFinite(bytes) || bytes <= 0) return '0 KB';
    if (bytes < 1024) return bytes + ' B';
    var kb = bytes / 1024;
    if (kb < 100) {
      var v = kb < 10 ? Math.round(kb * 10) / 10 : Math.round(kb);
      return v.toLocaleString(locale()) + ' KB';
    }
    if (kb < 1024) return Math.round(kb).toLocaleString(locale()) + ' KB';
    var mb = kb / 1024;
    return (mb < 10 ? (Math.round(mb * 10) / 10).toLocaleString(locale()) : Math.round(mb).toLocaleString(locale())) + ' MB';
  }

  function num(n) { return Number(n).toLocaleString(locale()); }

  function baseName(name) {
    var i = name.lastIndexOf('.');
    return i > 0 ? name.slice(0, i) : name;
  }

  function targetName(item) {
    return baseName(item.file.name) + '.' + EXT[state.format];
  }

  function toast(message, good) {
    var el = document.createElement('div');
    el.className = 'toast' + (good ? ' good' : '');
    el.textContent = message;
    ui.toastHost.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .2s'; el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 220);
    }, 3200);
  }

  function saveBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }

  function supportsType(type) {
    return type === 'image/jpeg' || type === 'image/png' || type === 'image/webp';
  }

  function decodeImage(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file).catch(function () {
        return decodeWithElement(file);
      });
    }
    return decodeWithElement(file);
  }

  function decodeWithElement(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ width: img.naturalWidth, height: img.naturalHeight, source: img, isElement: true });
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode')); };
      img.src = url;
    });
  }

  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList);
    var room = MAX_FILES - state.items.length;
    if (room <= 0) { toast(t('toast.tooMany')); return; }
    var skipped = 0;
    files.slice(0, room).forEach(function (file) {
      if (!supportsType(file.type)) {
        skipped++;
        toast(t('toast.unsupported', { name: file.name }));
        return;
      }
      var item = {
        id: ++seq,
        file: file,
        name: baseName(file.name),
        status: 'queued',
        version: state.version,
        outBlob: null,
        outW: 0,
        outH: 0,
        err: '',
        thumbUrl: URL.createObjectURL(file)
      };
      state.items.push(item);
    });
    if (files.length > room) toast(t('toast.tooMany'));
    renderList();
    if (!skipped) updateAll();
    processAll();
  }

  function removeItem(item) {
    var index = state.items.indexOf(item);
    if (index < 0) return;
    state.items.splice(index, 1);
    if (item.bitmap && item.bitmap.close) item.bitmap.close();
    if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
    if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    if (item.el && item.el.row.parentNode) item.el.row.parentNode.removeChild(item.el.row);
    renderList();
    updateAll();
  }

  function clearAll() {
    state.items.slice().forEach(function (item) {
      if (item.bitmap && item.bitmap.close) item.bitmap.close();
      if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
      if (item.outUrl) URL.revokeObjectURL(item.outUrl);
    });
    state.items = [];
    renderList();
    updateAll();
    toast(t('toast.allCleared'));
  }

  function ensureRow(item) {
    if (item.el) return item.el;
    var li = document.createElement('li');
    li.dataset.id = String(item.id);
    li.innerHTML =
      '<span class="thumb"><span class="file-glyph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.5-4.5 3 3L16 12l3 3.5"/></svg></span></span>' +
      '<div class="f-info"><div class="f-name"></div><div class="f-meta"></div><div class="f-bar" hidden><i></i></div></div>' +
      '<div class="f-actions"><a class="dl" href="#" download><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="m8 10.5 4 4 4-4"/><path d="M5 19h14"/></svg><span></span></a>' +
      '<button type="button" class="icon-btn remove" aria-label=""><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>';

    var thumb = li.querySelector('.thumb');
    thumb.innerHTML = '';
    var img = document.createElement('img');
    img.alt = '';
    img.src = item.thumbUrl;
    thumb.appendChild(img);

    item.el = {
      row: li,
      name: li.querySelector('.f-name'),
      meta: li.querySelector('.f-meta'),
      bar: li.querySelector('.f-bar'),
      barFill: li.querySelector('.f-bar i'),
      dl: li.querySelector('.dl'),
      dlLabel: li.querySelector('.dl span'),
      remove: li.querySelector('.remove')
    };

    item.el.remove.addEventListener('click', function () { removeItem(item); });
    item.el.dl.addEventListener('click', function (event) {
      event.preventDefault();
      if (!item.outBlob) return;
      saveBlob(item.outBlob, targetName(item));
    });
    return item.el;
  }

  function renderList() {
    var hasItems = state.items.length > 0;
    ui.fileArea.hidden = !hasItems;
    ui.dropzone.classList.toggle('compact', hasItems);
    ui.dropzone.querySelector('.dz-title').innerHTML = hasItems
      ? '<span data-i18n="list.add">' + t('list.add') + '</span>'
      : '<span>' + t('drop.title') + '</span><u>' + t('drop.browse') + '</u>';
    ui.dropzone.querySelector('.dz-hint').textContent = t('drop.hint');
    ui.dropzone.setAttribute('aria-label', t('drop.aria'));

    var list = ui.fileList;
    state.items.forEach(function (item, index) {
      var el = ensureRow(item);
      if (el.row.parentNode !== list) list.appendChild(el.row);
      if (list.children[index] !== el.row) list.insertBefore(el.row, list.children[index] || null);
      updateRow(item);
    });
  }

  function updateRow(item) {
    var el = item.el;
    if (!el) return;
    var done = item.status === 'done' && item.outBlob;
    el.name.textContent = item.file.name;
    el.name.title = item.file.name;
    el.row.classList.toggle('is-busy', item.status === 'working');
    el.row.classList.toggle('is-error', item.status === 'error');
    el.bar.hidden = item.status !== 'working';
    el.barFill.style.width = item.status === 'working' ? '45%' : '0%';
    el.barFill.style.background = item.status === 'error' ? 'var(--danger)' : '';

    var meta = '';
    if (item.status === 'error') {
      meta = '<span class="err">' + t('row.failed') + '</span>';
    } else if (done) {
      var pct = item.file.size > 0 ? Math.round((1 - item.outBlob.size / item.file.size) * 100) : 0;
      var change = pct > 0 ? '<span class="saved">' + t('row.saved', { pct: pct }) + '</span>'
        : pct < 0 ? '<span class="grew">' + t('row.grew', { pct: Math.abs(pct) }) + '</span>'
        : '<span>' + t('row.same') + '</span>';
      meta = '<span class="f-dims">' + num(item.outW) + '×' + num(item.outH) + '</span>' +
        '<span class="arrow">·</span><span class="f-in">' + formatBytes(item.file.size) + '</span>' +
        '<span class="f-out"><span class="arrow">→</span><span>' + formatBytes(item.outBlob.size) + '</span>' + change + '</span>';
    } else {
      meta = '<span>' + t('row.converting') + '</span>';
    }
    el.meta.innerHTML = meta;

    el.dl.hidden = !done;
    el.dlLabel.textContent = t('row.download');
    el.remove.setAttribute('aria-label', t('row.remove'));
    el.dl.setAttribute('aria-label', t('row.download') + ' ' + targetName(item));
  }

  function updateAll() {
    var doneItems = state.items.filter(function (i) { return i.status === 'done' && i.outBlob; });
    var failed = state.items.filter(function (i) { return i.status === 'error'; });
    var inBytes = doneItems.reduce(function (s, i) { return s + i.file.size; }, 0);
    var outBytes = doneItems.reduce(function (s, i) { return s + i.outBlob.size; }, 0);
    var totalBytes = state.items.reduce(function (s, i) { return s + i.file.size; }, 0);

    ui.countLabel.textContent = t('list.count', { n: state.items.length });
    ui.sizeLabel.textContent = state.items.length ? '· ' + formatBytes(totalBytes) : '';
    ui.sumIn.textContent = doneItems.length ? formatBytes(inBytes) : '—';
    ui.sumOut.textContent = doneItems.length ? formatBytes(outBytes) : '—';

    var pct = inBytes > 0 ? Math.round((1 - outBytes / inBytes) * 100) : 0;
    var savedEl = ui.sumSaved;
    savedEl.classList.remove('good', 'bad');
    if (!doneItems.length) {
      savedEl.textContent = '—';
      ui.sumBar.style.width = '0%';
    } else if (pct > 0) {
      savedEl.textContent = t('row.saved', { pct: pct });
      savedEl.classList.add('good');
      ui.sumBar.style.width = Math.min(100, pct) + '%';
    } else if (pct < 0) {
      savedEl.textContent = t('row.grew', { pct: Math.abs(pct) });
      savedEl.classList.add('bad');
      ui.sumBar.style.width = '0%';
    } else {
      savedEl.textContent = t('row.same');
      ui.sumBar.style.width = '0%';
    }

    var stateText = '';
    if (running) stateText = t('sum.busy', { done: doneItems.length, total: state.items.length });
    else if (failed.length) stateText = t('sum.mixed', { n: doneItems.length, e: failed.length });
    else if (doneItems.length) stateText = t('sum.done', { n: doneItems.length });
    ui.sumCount.textContent = state.items.length ? t('sum.mode', { format: LABEL[state.format], q: Math.round(state.quality * 100) }) : '';
    ui.sumState.textContent = stateText;

    ui.summaryBlock.hidden = state.items.length === 0;
    ui.summaryEmpty.hidden = state.items.length > 0;
    var canDownload = doneItems.length > 0;
    ui.downloadAll.disabled = !canDownload;
    ui.mbDownload.disabled = !canDownload;
    ui.mobileBar.classList.toggle('is-on', state.items.length > 0);
    document.body.classList.toggle('has-bar', state.items.length > 0);
    ui.mobileBar.removeAttribute('aria-hidden');

    if (doneItems.length) {
      var short = pct > 0 ? t('sum.savedShort', { pct: pct })
        : pct < 0 ? t('sum.grewShort', { pct: Math.abs(pct) }) : t('sum.sameShort');
      ui.mbSaved.textContent = short;
      ui.mbNote.textContent = t('sum.note', { n: doneItems.length, format: LABEL[state.format], q: Math.round(state.quality * 100) });
    } else {
      ui.mbSaved.textContent = running ? t('sum.busy', { done: 0, total: state.items.length }) : '—';
      ui.mbNote.textContent = t('list.count', { n: state.items.length });
    }
  }

  async function convertItem(item) {
    var version = state.version;
    item.status = 'working';
    item.version = version;
    updateRow(item);
    updateAll();
    try {
      if (!item.bitmap) {
        var decoded = await decodeImage(item.file);
        item.bitmap = decoded;
        item.srcW = decoded.width;
        item.srcH = decoded.height;
      }
      if (version !== state.version) {
        item.status = 'queued';
        updateRow(item);
        return;
      }

      var srcW = item.bitmap.width;
      var srcH = item.bitmap.height;
      var scale = state.maxWidth > 0 ? Math.min(1, state.maxWidth / srcW) : 1;
      var w = Math.max(1, Math.round(srcW * scale));
      var h = Math.max(1, Math.round(srcH * scale));

      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (state.format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      if (item.bitmap.isElement) ctx.drawImage(item.bitmap.source, 0, 0, w, h);
      else ctx.drawImage(item.bitmap, 0, 0, w, h);

      var blob = await new Promise(function (resolve) {
        canvas.toBlob(resolve, MIME[state.format], state.format === 'png' ? undefined : state.quality);
      });
      canvas.width = 0;
      canvas.height = 0;
      if (!blob) throw new Error('encode');

      if (item.outUrl) URL.revokeObjectURL(item.outUrl);
      item.outUrl = URL.createObjectURL(blob);
      item.outBlob = blob;
      item.outW = w;
      item.outH = h;
      item.err = '';
      item.status = version === state.version ? 'done' : 'queued';
    } catch (e) {
      item.status = 'error';
      item.err = String(e && e.message || e);
      if (!item.errNotified) {
        item.errNotified = true;
        toast(t('toast.decode', { name: item.file.name }));
      }
    }
    updateRow(item);
  }

  async function processAll() {
    if (running) { dirty = true; return; }
    running = true;
    updateAll();
    try {
      do {
        dirty = false;
        for (var i = 0; i < state.items.length; i++) {
          var item = state.items[i];
          if (item.status !== 'queued') continue;
          await convertItem(item);
        }
      } while (dirty && state.items.some(function (x) { return x.status === 'queued'; }));
    } finally {
      running = false;
      updateAll();
    }
  }

  function applySettings(changed) {
    state.version++;
    state.items.forEach(function (item) {
      if (item.status === 'done' || item.status === 'queued') {
        item.status = 'queued';
        updateRow(item);
      }
    });
    updateAll();
    processAll();
  }

  function setFormat(format) {
    if (!MIME[format] || state.format === format) return;
    state.format = format;
    var buttons = ui.formatGroup.querySelectorAll('button');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute('aria-pressed', buttons[i].dataset.format === format ? 'true' : 'false');
    }
    var hintKey = format === 'webp' ? 'set.fmtWebp' : format === 'jpeg' ? 'set.fmtJpeg' : 'set.fmtPng';
    ui.formatHint.textContent = t(hintKey);
    ui.quality.disabled = format === 'png';
    ui.qualityHint.textContent = format === 'png' ? t('set.pngQuality') : t('set.qualityHint');
    applySettings('format');
  }

  function setQuality(value) {
    state.quality = Math.min(1, Math.max(0.5, value / 100));
    ui.qualityVal.textContent = Math.round(state.quality * 100) + '%';
    ui.quality.style.setProperty('--fill', ((value - 50) / 50 * 100) + '%');
    applySettings('quality');
  }

  function setWidth(value) {
    state.maxWidth = value;
    applySettings('width');
  }

  async function downloadZip() {
    var items = state.items.filter(function (i) { return i.status === 'done' && i.outBlob; });
    if (!items.length) return;
    ui.downloadAll.disabled = true;
    var used = Object.create(null);
    var entries = items.map(function (item) {
      var name = targetName(item);
      if (used[name]) {
        var dot = name.lastIndexOf('.');
        used[name]++;
        name = name.slice(0, dot) + '-' + used[name] + name.slice(dot);
      } else {
        used[name] = 1;
      }
      return { name: name, blob: item.outBlob };
    });
    try {
      var zip = await buildZip(entries);
      saveBlob(zip, 'converted-images.zip');
      toast(t('toast.zipDone'), true);
    } catch (e) {
      toast(String(e.message || e));
    } finally {
      ui.downloadAll.disabled = false;
      updateAll();
    }
  }

  function bind() {
    ui.dropzone = document.getElementById('dropzone');
    ui.fileInput = document.getElementById('fileInput');
    ui.fileArea = document.getElementById('fileArea');
    ui.fileList = document.getElementById('fileList');
    ui.countLabel = document.getElementById('countLabel');
    ui.sizeLabel = document.getElementById('sizeLabel');
    ui.addMore = document.getElementById('addMore');
    ui.clearAll = document.getElementById('clearAll');
    ui.formatGroup = document.getElementById('formatGroup');
    ui.formatHint = document.getElementById('formatHint');
    ui.quality = document.getElementById('quality');
    ui.qualityVal = document.getElementById('qualityVal');
    ui.qualityHint = document.getElementById('qualityHint');
    ui.maxWidth = document.getElementById('maxWidth');
    ui.sumIn = document.getElementById('sumIn');
    ui.sumOut = document.getElementById('sumOut');
    ui.sumSaved = document.getElementById('sumSaved');
    ui.sumBar = document.getElementById('sumBar');
    ui.sumCount = document.getElementById('sumCount');
    ui.sumState = document.getElementById('sumState');
    ui.summaryBlock = document.getElementById('summaryBlock');
    ui.summaryEmpty = document.getElementById('summaryEmpty');
    ui.downloadAll = document.getElementById('downloadAll');
    ui.mobileBar = document.getElementById('mobileBar');
    ui.mbSaved = document.getElementById('mbSaved');
    ui.mbNote = document.getElementById('mbNote');
    ui.mbDownload = document.getElementById('mbDownload');
    ui.toastHost = document.getElementById('toastHost');

    ui.dropzone.addEventListener('click', function () { ui.fileInput.click(); });
    ui.dropzone.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); ui.fileInput.click(); }
    });
    ui.fileInput.addEventListener('change', function () {
      if (ui.fileInput.files && ui.fileInput.files.length) addFiles(ui.fileInput.files);
      ui.fileInput.value = '';
    });
    ui.addMore.addEventListener('click', function () { ui.fileInput.click(); });
    ui.clearAll.addEventListener('click', clearAll);

    ['dragenter', 'dragover'].forEach(function (type) {
      ui.dropzone.addEventListener(type, function (event) {
        event.preventDefault();
        ui.dropzone.classList.add('is-over');
      });
    });
    ['dragleave', 'dragend'].forEach(function (type) {
      ui.dropzone.addEventListener(type, function () { ui.dropzone.classList.remove('is-over'); });
    });
    ui.dropzone.addEventListener('drop', function (event) {
      event.preventDefault();
      ui.dropzone.classList.remove('is-over');
      if (event.dataTransfer && event.dataTransfer.files.length) addFiles(event.dataTransfer.files);
    });
    document.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.addEventListener('drop', function (e) {
      if (ui.dropzone.contains(e.target)) return;
      e.preventDefault();
    });

    ui.formatGroup.addEventListener('click', function (event) {
      var button = event.target.closest('button[data-format]');
      if (button) setFormat(button.dataset.format);
    });

    var qualityTimer = null;
    ui.quality.addEventListener('input', function () {
      var value = Number(ui.quality.value);
      ui.qualityVal.textContent = value + '%';
      ui.quality.style.setProperty('--fill', ((value - 50) / 50 * 100) + '%');
      clearTimeout(qualityTimer);
      qualityTimer = setTimeout(function () { setQuality(value); }, 260);
    });
    ui.quality.addEventListener('change', function () {
      clearTimeout(qualityTimer);
      setQuality(Number(ui.quality.value));
    });

    ui.maxWidth.addEventListener('change', function () { setWidth(Number(ui.maxWidth.value)); });
    ui.downloadAll.addEventListener('click', downloadZip);
    ui.mbDownload.addEventListener('click', downloadZip);

    I18n.onChange(function () {
      ui.formatHint.textContent = t(state.format === 'webp' ? 'set.fmtWebp' : state.format === 'jpeg' ? 'set.fmtJpeg' : 'set.fmtPng');
      ui.qualityHint.textContent = state.format === 'png' ? t('set.pngQuality') : t('set.qualityHint');
      renderList();
      updateAll();
    });

    ui.quality.style.setProperty('--fill', '64%');
    ui.formatHint.textContent = t('set.fmtWebp');
    renderList();
    updateAll();
  }

  I18n.init(I18N);
  document.addEventListener('DOMContentLoaded', bind);
})();
