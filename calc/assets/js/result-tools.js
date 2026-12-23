/* 결과 복사 · 입력 초기화 (인라인 계산기 공통)
   기존 계산기(app.js buildResultTools)와 같은 사용감을 새 계산기에도 제공한다.
   결과 박스가 여러 개인 페이지(부가세 간편/상세 등)에서는 박스마다
   공유·복사 버튼을 붙이고, 요약은 그 박스의 값을 읽는다.
   서버로 보내는 값은 없다. */
(function () {
  'use strict';
  var form = document.querySelector('form[id$="-form"]');
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.result'));
  if (!form || !boxes.length) return;
  var box = boxes[0];

  function summary(boxEl) {
    var lines = [];
    var h1 = document.querySelector('h1');
    lines.push(h1 ? h1.textContent.trim() : document.title.split('—')[0].trim());
    var label = boxEl.querySelector('.result-label');
    var value = boxEl.querySelector('.result-value');
    if (value) {
      lines.push('- ' + (label ? label.textContent.trim() : '결과') + ': ' +
        value.textContent.replace(/\s+/g, ' ').trim());
    }
    var note = boxEl.querySelector('.simple-result');
    if (note && note.textContent.trim()) lines.push('  ' + note.textContent.trim());
    Array.prototype.forEach.call(boxEl.querySelectorAll('.sub-values > div'), function (row) {
      var k = row.querySelector('.eyebrow');
      var v = row.querySelector('.sub-value');
      if (k && v && v.textContent.trim() && v.textContent.trim() !== '—') {
        lines.push('- ' + k.textContent.trim() + ': ' + v.textContent.trim());
      }
    });
    Array.prototype.forEach.call(boxEl.querySelectorAll('.ledger > div'), function (row) {
      var dt = row.querySelector('dt');
      var dd = row.querySelector('dd');
      if (dt && dd && dd.textContent.trim() && dd.textContent.trim() !== '—') {
        lines.push('- ' + dt.textContent.trim() + ': ' + dd.textContent.trim());
      }
    });
    lines.push('');
    lines.push('생활 계산기 tlschs10038 · ' + location.href.split('#')[0]);
    lines.push('참고용 추정치입니다. 실제 신고·납부 전 공식 안내를 확인하세요.');
    return lines.join('\n');
  }

  function legacyCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* 복사 실패는 조용히 넘어간다 */ }
    document.body.removeChild(ta);
  }

  function copyText(text, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text, done); });
    } else {
      legacyCopy(text, done);
    }
  }

  function flash(btn, label) {
    var orig = btn.textContent;
    btn.textContent = label;
    btn.classList.add('is-done');
    setTimeout(function () { btn.textContent = orig; btn.classList.remove('is-done'); }, 1800);
  }

  var initial = [];
  Array.prototype.forEach.call(form.elements, function (el) {
    if (el.type === 'button' || el.type === 'submit') return;
    if (el.type === 'radio' || el.type === 'checkbox') initial.push({ el: el, checked: el.checked });
    else initial.push({ el: el, value: el.value });
  });

  boxes.forEach(function (boxEl, idx) {
    var head = boxEl.querySelector('.result-head') || boxEl;
    var tools = document.createElement('div');
    tools.className = 'result-tools';

    var share = document.createElement('button');
    share.type = 'button';
    share.className = 'mini-btn';
    share.textContent = '결과 공유';
    share.addEventListener('click', function () {
      var text = summary(boxEl);
      var done = function () { flash(share, '공유했어요'); };
      if (navigator.share) {
        navigator.share({ title: document.title, text: text, url: location.href.split('#')[0] }).then(done, function (e) {
          if (!e || e.name !== 'AbortError') copyText(text, done);
        });
      } else {
        copyText(text, done);
      }
    });

    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'mini-btn';
    copy.textContent = '결과 복사';
    copy.addEventListener('click', function () {
      copyText(summary(boxEl), function () { flash(copy, '복사했어요'); });
    });

    tools.appendChild(share);
    tools.appendChild(copy);

    if (idx === 0) {
      var reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'mini-btn';
      reset.textContent = '초기화';
      reset.setAttribute('aria-label', '입력한 값을 처음 예시 값으로 되돌리기');
      reset.addEventListener('click', function () {
        initial.forEach(function (item) {
          if ('checked' in item) item.el.checked = item.checked;
          else item.el.value = item.value;
          item.el.removeAttribute('aria-invalid');
        });
        hideNegWarn();
        Array.prototype.forEach.call(form.elements, function (el) {
          if (el.type === 'button' || el.type === 'submit') return;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        var exNote = document.getElementById('example-note');
        if (exNote) exNote.hidden = false;
        reset.textContent = '되돌렸어요';
        setTimeout(function () { reset.textContent = '초기화'; }, 1500);
      });
      tools.appendChild(reset);
    }

    head.appendChild(tools);
  });

  /* 음수 오해 방지: -5가 조용히 5로 계산되지 않게 '-'를 지우고 명시 경고.
     값을 고치거나 비우거나 초기화하면 경고 상자를 지운다. */
  var negWarn = document.createElement('p');
  negWarn.className = 'warn-box';
  negWarn.setAttribute('role', 'status');
  negWarn.hidden = true;
  if (box.parentNode) box.parentNode.insertBefore(negWarn, box);
  function hideNegWarn() {
    negWarn.hidden = true;
    negWarn.textContent = '';
    negSource = null;
  }
  var negSource = null;
  Array.prototype.forEach.call(form.querySelectorAll('input[inputmode]'), function (el) {
    var synthetic = false;
    el.addEventListener('input', function () {
      if (/[-\u2212]/.test(el.value)) {
        el.value = el.value.replace(/[-\u2212]/g, '');
        negWarn.textContent = '음수는 입력할 수 없어요. \'-\'를 빼고 양수 ' + (el.value || '0') + '(으)로 계산했으니, 의도한 값이 맞는지 확인해 주세요.';
        negWarn.hidden = false;
        negSource = el;
        synthetic = true;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        synthetic = false;
      } else if (!synthetic && el === negSource) {
        hideNegWarn();
      }
    });
  });

  /* 빈 값 표시: 비운 채 벗어나면 경고 테두리, 다시 입력하면 해제 */
  Array.prototype.forEach.call(form.querySelectorAll('input[inputmode]'), function (el) {
    el.addEventListener('blur', function () {
      if (el.value.trim() === '') el.setAttribute('aria-invalid', 'true');
    });
    el.addEventListener('input', function () { el.removeAttribute('aria-invalid'); });
  });
})();
