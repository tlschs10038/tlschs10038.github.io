/* ==========================================================================
   날짜 계산기 — 계산 코어 (만 나이 · D-day · 영업일)
   외부 의존성 없음. 브라우저: window.DateCalcCore, Node: require().
   날짜는 모두 UTC 자정 기준으로 다뤄 시간대·서머타임 영향을 받지 않는다.
   공휴일: 공휴일에 관한 법률(시행 2026. 5. 11.)과 관공서의 공휴일에 관한
   규정(대통령령 제36290호, 2026. 4. 30. 개정)에 따른 2026~2027년 관공서
   공휴일(대체공휴일·지방선거일 포함). 2027년은 2026-06-29 우주항공청
   「2027년 월력요항」 기준이며, 이후 지정되는 임시공휴일은 반영하지 않는다.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DateCalcCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY = 86400000;
  var WEEKDAY_KO = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  var WEEKDAY_SHORT = ['일', '월', '화', '수', '목', '금', '토'];
  var ZODIAC = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];

  /* 2026년 관공서 공휴일 22일 (우주항공청 「2026년 월력요항」·관공서의 공휴일에 관한 규정) */
  var HOLIDAYS = {
    '2026-01-01': '신정',
    '2026-02-16': '설날 연휴',
    '2026-02-17': '설날',
    '2026-02-18': '설날 연휴',
    '2026-03-01': '삼일절',
    '2026-03-02': '대체공휴일 (삼일절)',
    '2026-05-01': '노동절',
    '2026-05-05': '어린이날',
    '2026-05-24': '부처님오신날',
    '2026-05-25': '대체공휴일 (부처님오신날)',
    '2026-06-03': '제9회 전국동시지방선거일',
    '2026-06-06': '현충일',
    '2026-07-17': '제헌절',
    '2026-08-15': '광복절',
    '2026-08-17': '대체공휴일 (광복절)',
    '2026-09-24': '추석 연휴',
    '2026-09-25': '추석',
    '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절',
    '2026-10-05': '대체공휴일 (개천절)',
    '2026-10-09': '한글날',
    '2026-12-25': '기독탄신일',
    /* 2027년 관공서 공휴일 24일 (2026-06-29 「2027년 월력요항」) */
    '2027-01-01': '신정',
    '2027-02-06': '설날 연휴',
    '2027-02-07': '설날',
    '2027-02-08': '설날 연휴',
    '2027-02-09': '대체공휴일 (설날)',
    '2027-03-01': '삼일절',
    '2027-05-01': '노동절',
    '2027-05-03': '대체공휴일 (노동절)',
    '2027-05-05': '어린이날',
    '2027-05-13': '부처님오신날',
    '2027-06-06': '현충일',
    '2027-07-17': '제헌절',
    '2027-07-19': '대체공휴일 (제헌절)',
    '2027-08-15': '광복절',
    '2027-08-16': '대체공휴일 (광복절)',
    '2027-09-14': '추석 연휴',
    '2027-09-15': '추석',
    '2027-09-16': '추석 연휴',
    '2027-10-03': '개천절',
    '2027-10-04': '대체공휴일 (개천절)',
    '2027-10-09': '한글날',
    '2027-10-11': '대체공휴일 (한글날)',
    '2027-12-25': '기독탄신일',
    '2027-12-27': '대체공휴일 (기독탄신일)'
  };
  var COVERED_YEARS = { 2026: true, 2027: true };
  var MAX_BIZ_DAYS = 1000;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var t = Date.UTC(y, mo - 1, d);
    var dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function iso(date) {
    return date.getUTCFullYear() + '-' + pad2(date.getUTCMonth() + 1) + '-' + pad2(date.getUTCDate());
  }

  function addDays(date, n) { return new Date(date.getTime() + n * DAY); }

  function addYears(date, n) {
    var y = date.getUTCFullYear() + n, m = date.getUTCMonth(), d = date.getUTCDate();
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(d, last)));
  }

  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }

  function diffDays(a, b) { return Math.round((b.getTime() - a.getTime()) / DAY); }

  function weekdayIdx(date) { return date.getUTCDay(); }
  function weekdayName(date) { return WEEKDAY_KO[date.getUTCDay()]; }

  function isWeekend(date) { var w = date.getUTCDay(); return w === 0 || w === 6; }
  function isHoliday(date) { return Object.prototype.hasOwnProperty.call(HOLIDAYS, iso(date)); }
  function holidayName(date) { return HOLIDAYS[iso(date)] || ''; }
  function isBusinessDay(date) { return !isWeekend(date) && !isHoliday(date); }
  function yearCovered(date) { return !!COVERED_YEARS[date.getUTCFullYear()]; }

  /* 생일이 2월 29일이면 평년에는 2월 28일을 생일로 본다(민법 기간 계산 관행). */
  function birthdayInYear(birthDate, y) {
    var m = birthDate.getUTCMonth(), d = birthDate.getUTCDate();
    if (m === 1 && d === 29 && !isLeap(y)) d = 28;
    return new Date(Date.UTC(y, m, d));
  }

  /* ---------- 만 나이 (행정기본법 제7조의2, 2023. 6. 28. 시행) ---------- */
  function manAge(birthISO, refISO) {
    var birth = parseISO(birthISO), ref = parseISO(refISO || iso(new Date()));
    if (!birth || !ref) return { valid: false, reason: 'invalid_date' };
    if (birth.getTime() > ref.getTime()) return { valid: false, reason: 'birth_after_ref' };

    var by = birth.getUTCFullYear(), ry = ref.getUTCFullYear();
    var bdayThisYear = birthdayInYear(birth, ry);
    var hadBirthday = ref.getTime() >= bdayThisYear.getTime();
    var years = ry - by - (hadBirthday ? 0 : 1);           /* 만 나이: 생일마다 한 살 */
    var yearAge = ry - by;                                  /* 연 나이: 해가 바뀌면 한 살 */
    var nextBirthday = birthdayInYear(birth, hadBirthday ? ry + 1 : ry);
    var daysToNext = diffDays(ref, nextBirthday);
    var zi = ((by - 1900) % 12 + 12) % 12;
    var basisYear = ry;                                     /* 다음 생일 연도 표시용 */

    return {
      valid: true,
      birthISO: iso(birth),
      refISO: iso(ref),
      years: years,
      yearAge: yearAge,
      hadBirthday: hadBirthday,
      isBirthdayToday: hadBirthday && diffDays(bdayThisYear, ref) === 0,
      nextBirthday: iso(nextBirthday),
      nextBirthdayYear: hadBirthday ? basisYear + 1 : basisYear,
      daysToNextBirthday: daysToNext,
      daysLived: diffDays(birth, ref),
      zodiac: ZODIAC[zi],
      weekday: weekdayName(birth),
      weekdayIdx: weekdayIdx(birth)
    };
  }

  /* ---------- 날짜 차이 · D-day ---------- */
  function ddayInfo(baseISO, targetISO) {
    var base = parseISO(baseISO), target = parseISO(targetISO);
    if (!base || !target) return { valid: false, reason: 'invalid_date' };
    var diff = diffDays(base, target);
    var label = diff === 0 ? 'D-DAY' : (diff > 0 ? 'D-' + diff : 'D+' + (-diff));
    var start = diff >= 0 ? base : target;
    var end = diff >= 0 ? target : base;
    var inclusiveDays = diffDays(start, end) + 1;

    var weekendDays = 0, holidayDays = 0, weekdayHolidays = 0, businessDays = 0, covered = true;
    for (var cur = start; cur.getTime() <= end.getTime(); cur = addDays(cur, 1)) {
      if (!yearCovered(cur)) covered = false;
      var we = isWeekend(cur), ho = isHoliday(cur);
      if (we) { weekendDays++; }
      if (ho) { holidayDays++; if (!we) weekdayHolidays++; }
      if (!we && !ho) businessDays++;
    }

    return {
      valid: true,
      baseISO: iso(base),
      targetISO: iso(target),
      diffDays: diff,
      label: label,
      isPast: diff < 0,
      inclusiveDays: inclusiveDays,
      startISO: iso(start),
      endISO: iso(end),
      baseWeekday: weekdayName(base),
      targetWeekday: weekdayName(target),
      weekendDays: weekendDays,
      holidayDays: holidayDays,
      weekdayHolidays: weekdayHolidays,
      businessDays: businessDays,
      covered: covered,
      /* 시작일을 1일째로 세는 기념일 */
      day100: iso(addDays(base, 99)),
      day200: iso(addDays(base, 199)),
      day1000: iso(addDays(base, 999)),
      firstAnniversary: iso(addYears(base, 1))
    };
  }

  /* ---------- 영업일 더하기 / 빼기 ---------- */
  function addBusinessDays(dateISO, n) {
    var start = parseISO(dateISO);
    n = Math.round(Number(n));
    if (!start || !isFinite(n)) return { valid: false, reason: 'invalid_input' };
    if (Math.abs(n) > MAX_BIZ_DAYS) return { valid: false, reason: 'too_many' };
    if (n === 0) {
      return {
        valid: true, startISO: iso(start), resultISO: iso(start), n: 0,
        weekday: weekdayName(start), calendarDays: 0,
        weekendsSkipped: 0, holidaysSkipped: 0, covered: yearCovered(start)
      };
    }
    var step = n > 0 ? 1 : -1, need = Math.abs(n);
    var cur = start, count = 0, weekends = 0, holidays = 0, covered = yearCovered(start);
    var guard = 0;
    while (count < need && guard < 5000) {
      cur = addDays(cur, step);
      guard++;
      if (!yearCovered(cur)) covered = false;
      if (isWeekend(cur)) { weekends++; }
      else if (isHoliday(cur)) { holidays++; }
      else { count++; }
    }
    return {
      valid: true,
      startISO: iso(start),
      resultISO: iso(cur),
      n: n,
      weekday: weekdayName(cur),
      calendarDays: Math.abs(diffDays(start, cur)),
      weekendsSkipped: weekends,
      holidaysSkipped: holidays,
      covered: covered
    };
  }

  /* ---------- 공휴일 목록 ---------- */
  function holidaysForYear(year) {
    var out = [];
    Object.keys(HOLIDAYS).forEach(function (k) {
      if (+k.slice(0, 4) === year) out.push({ date: k, name: HOLIDAYS[k], weekday: weekdayName(parseISO(k)) });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return out;
  }
  function holidayCount(year) { return holidaysForYear(year).length; }

  return {
    HOLIDAYS: HOLIDAYS,
    COVERED_YEARS: COVERED_YEARS,
    MAX_BIZ_DAYS: MAX_BIZ_DAYS,
    WEEKDAY_KO: WEEKDAY_KO,
    WEEKDAY_SHORT: WEEKDAY_SHORT,
    parseISO: parseISO,
    iso: iso,
    addDays: addDays,
    addYears: addYears,
    diffDays: diffDays,
    isLeap: isLeap,
    isWeekend: isWeekend,
    isHoliday: isHoliday,
    holidayName: holidayName,
    isBusinessDay: isBusinessDay,
    weekdayName: weekdayName,
    weekdayShort: function (date) { return WEEKDAY_SHORT[date.getUTCDay()]; },
    manAge: manAge,
    ddayInfo: ddayInfo,
    addBusinessDays: addBusinessDays,
    holidaysForYear: holidaysForYear,
    holidayCount: holidayCount
  };
});
