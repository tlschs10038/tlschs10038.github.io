/* ==========================================================================
   copy-summary.js — 결과 요약을 클립보드로 복사하는 버튼
   페이지마다 결과를 그리는 방식이 달라서, 복사할 영역만 좁혀서 설정한다.
   복사하는 값은 화면에 이미 보이는 글자뿐이고 서버로 나가는 것은 없다.
   ========================================================================== */
(function () {
  'use strict';

  function clip(text, done, fail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
      return;
    }
    fail();
  }

  function legacy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* 무시 */ }
    document.body.removeChild(ta);
  }

  function clean(text) {
    return String(text || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .split('\n')
      .map(function (line) { return line.trim(); })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function build(targets, extraLines) {
    var h1 = document.querySelector('h1');
    var title = h1 ? clean(h1.innerText || h1.textContent).replace(/\n+/g, ' ') : document.title;
    var parts = [title, ''];
    targets.forEach(function (t) {
      if (!t) return;
      var text = clean(t.innerText || t.textContent);
      if (text) parts.push(text);
    });
    (extraLines || []).forEach(function (line) { if (line !== undefined) parts.push(line); });
    parts.push('');
    parts.push('tlschs10038 · ' + location.href.split('#')[0]);
    parts.push('공개 자료와 2026년 기준으로 계산한 참고용 결과입니다.');
    return parts.join('\n');
  }

  function buttonFor(getTargets, getExtra) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm copy-summary';
    btn.textContent = '결과 복사';
    btn.addEventListener('click', function () {
      var text = build(getTargets(), getExtra ? getExtra() : null);
      if (!text) return;
      var ok = function () {
        btn.textContent = '복사했어요';
        btn.classList.add('is-done');
        setTimeout(function () {
          btn.textContent = '결과 복사';
          btn.classList.remove('is-done');
        }, 1800);
      };
      clip(text, ok, function () { legacy(text, ok); });
    });
    return btn;
  }

  function placeBefore(el, btn) {
    if (!el || !el.parentNode) return false;
    el.parentNode.insertBefore(btn, el);
    return true;
  }

  var path = location.pathname;

  /* 문자 위험도·건강검진 판독은 결과 영역이 둘이라 각각 따로 붙인다 */
  if (path.indexOf('/safe-check') === 0) {
    [['sm-result', '스미싱 문자'], ['hp-result', '건강검진 수치']].forEach(function (pair) {
      var box = document.getElementById(pair[0]);
      if (!box) return;
      var btn = buttonFor(function () { return [box]; });
      btn.setAttribute('aria-label', pair[1] + ' 판독 결과 복사');
      btn.style.marginTop = '14px';
      box.appendChild(btn);
    });
    return;
  }

  var cfg = null;
  if (path.indexOf('/grad-pay') === 0) {
    cfg = { at: document.getElementById('print-btn'), targets: function () { return [document.querySelector('.result-card')]; } };
  } else if (path.indexOf('/medical-refund') === 0) {
    cfg = { at: document.getElementById('reset-form'), targets: function () { return [document.getElementById('refund-result')]; } };
  } else if (path.indexOf('/lease-check') === 0) {
    cfg = {
      at: document.getElementById('reset-form'),
      targets: function () { return [document.getElementById('safety-result'), document.getElementById('cost-result')]; }
    };
  } else if (path.indexOf('/support') === 0) {
    cfg = {
      at: document.getElementById('reset-conditions'),
      targets: function () { return [document.getElementById('summary')]; },
      /* 카드 전체는 너무 길어서 제도 이름과 지원액만 줄줄이 적는다 */
      extra: function () {
        var out = [];
        [['#open-list', '지금 신청 가능'], ['#wait-list', '다음 모집']].forEach(function (pair) {
          var nodes = document.querySelectorAll(pair[0] + ' .policy');
          if (!nodes.length) return;
          out.push('', pair[1]);
          Array.prototype.forEach.call(nodes, function (node) {
            var name = node.querySelector('.policy-name');
            var amount = node.querySelector('.policy-amount');
            if (name) out.push('- ' + name.textContent.trim() + (amount ? ' — ' + amount.textContent.trim() : ''));
          });
        });
        return out;
      }
    };
  } else if (path.indexOf('/tax-refund') === 0) {
    cfg = {
      at: document.getElementById('reset-form'),
      targets: function () { return [document.querySelector('#result .result') || document.querySelector('.result')]; }
    };
  }
  if (!cfg) return;

  var btn = buttonFor(cfg.targets, cfg.extra);
  if (placeBefore(cfg.at, btn)) return;

  var first = cfg.targets()[0];
  if (first) {
    btn.style.marginTop = '14px';
    first.appendChild(btn);
  }
})();
