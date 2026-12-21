/**
 * date-calc.test.js — 날짜 계산기(/tools/date-calc/) 코어 테스트
 *   node tests/date-calc.test.js
 * 외부 패키지 없이 node:assert 만 쓴다.
 */
const assert = require('node:assert');
const D = require('../date-calc/core.js');

let pass = 0;
const ok = (name, cond, detail) => {
  if (!cond) { console.error(`✗ ${name}${detail ? ' — ' + detail : ''}`); assert.fail(name); }
  pass++;
};
const eq = (name, actual, expected) => ok(name, actual === expected, `got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);

/* ---------- 날짜 파싱 · 기본 ---------- */
eq('parseISO 정상', D.iso(D.parseISO('2026-12-21')), '2026-12-21');
ok('parseISO 없는 날짜(2/30) → null', D.parseISO('2026-02-30') === null);
ok('parseISO 13월 → null', D.parseISO('2026-13-01') === null);
ok('parseISO 형식 오류 → null', D.parseISO('2026-1-1') === null && D.parseISO('') === null && D.parseISO(null) === null);
ok('isLeap 2024/2100/2000', D.isLeap(2024) === true && D.isLeap(2100) === false && D.isLeap(2000) === true);
eq('diffDays 12/21→12/31 = 10일', D.diffDays(D.parseISO('2026-12-21'), D.parseISO('2026-12-31')), 10);
ok('주말 판정 (토·일)', D.isWeekend(D.parseISO('2026-12-26')) && D.isWeekend(D.parseISO('2026-12-27')) && !D.isWeekend(D.parseISO('2026-12-28')));
eq('평일 공휴일: 2026-12-25 기독탄신일', D.holidayName(D.parseISO('2026-12-25')), '기독탄신일');
ok('토요일 공휴일: 2026-06-06 현충일', D.isHoliday(D.parseISO('2026-06-06')) && D.isWeekend(D.parseISO('2026-06-06')));

/* ---------- 공휴일 목록 (2026·2027) ---------- */
eq('2026년 관공서 공휴일 22일', D.holidayCount(2026), 22);
eq('2027년 관공서 공휴일 24일', D.holidayCount(2027), 24);
ok('2026년 5월 1일 노동절·7월 17일 제헌절 포함', D.holidayName(D.parseISO('2026-05-01')) === '노동절' && D.holidayName(D.parseISO('2026-07-17')) === '제헌절');
ok('2026년 6월 3일 지방선거일 포함', D.holidayName(D.parseISO('2026-06-03')) === '제9회 전국동시지방선거일');
ok('2026년 대체공휴일 4일 (3/2, 5/25, 8/17, 10/5)',
  D.isHoliday(D.parseISO('2026-03-02')) && D.isHoliday(D.parseISO('2026-05-25')) && D.isHoliday(D.parseISO('2026-08-17')) && D.isHoliday(D.parseISO('2026-10-05')));
ok('2026년 설날 연휴 2/16~18, 추석 연휴 9/24~26',
  D.isHoliday(D.parseISO('2026-02-16')) && D.isHoliday(D.parseISO('2026-02-17')) && D.isHoliday(D.parseISO('2026-02-18')) &&
  D.isHoliday(D.parseISO('2026-09-24')) && D.isHoliday(D.parseISO('2026-09-25')) && D.isHoliday(D.parseISO('2026-09-26')));
ok('2027년 설날 연휴 2/6~9 (2/9 대체)', D.isHoliday(D.parseISO('2027-02-09')) && D.holidayName(D.parseISO('2027-02-09')).includes('대체'));
ok('2027년 대체공휴일 5/3, 7/19, 8/16, 10/4, 10/11, 12/27',
  ['2027-05-03', '2027-07-19', '2027-08-16', '2027-10-04', '2027-10-11', '2027-12-27'].every(d => D.isHoliday(D.parseISO(d))));
ok('2027년 11월·4월에는 공휴일 없음', D.holidaysForYear(2027).every(h => !h.date.startsWith('2027-04') && !h.date.startsWith('2027-11')));
ok('holidaysForYear 날짜 오름차순', D.holidaysForYear(2026).every((h, i, a) => i === 0 || a[i - 1].date < h.date));
ok('2026-12-31 영업일·2027-01-01 공휴일', D.isBusinessDay(D.parseISO('2026-12-31')) && !D.isBusinessDay(D.parseISO('2027-01-01')));

/* ---------- 만 나이 ---------- */
{
  const a = D.manAge('2000-10-11', '2026-12-21');
  eq('만 나이 2000-10-11 → 2026-12-21: 26세', a.years, 26);
  eq('연 나이 26세', a.yearAge, 26);
  ok('올해 생일 지남', a.hadBirthday === true && a.isBirthdayToday === false);
  eq('다음 생일 2027-10-11', a.nextBirthday, '2027-10-11');
  eq('다음 생일까지 D-294', a.daysToNextBirthday, 294);
  eq('띠: 용', a.zodiac, '용');
  eq('태어난 요일: 수요일', a.weekday, '수요일');
  ok('태어난 지 9,500일 이상', a.daysLived > 9500 && a.daysLived < 9600, String(a.daysLived));

  const b = D.manAge('2000-12-25', '2026-12-21');
  ok('생일 전: 남은 생일 D-4 → 만 25세', b.years === 25 && b.daysToNextBirthday === 4, JSON.stringify(b));
  ok('생일 전 hadBirthday=false', b.hadBirthday === false && b.isBirthdayToday === false);
  eq('생일 전 연 나이 26세', b.yearAge, 26);

  const c = D.manAge('2000-12-25', '2026-12-25');
  ok('생일 당일: 만 26세·isBirthdayToday', c.years === 26 && c.isBirthdayToday === true && c.daysToNextBirthday === 365, JSON.stringify(c));
  eq('생일 다음 해 생일 2027-12-25', c.nextBirthday, '2027-12-25');

  /* 2월 29일생: 평년에는 2월 28일을 생일로 본다 */
  eq('윤년생 2026-02-27: 만 25세', D.manAge('2000-02-29', '2026-02-27').years, 25);
  eq('윤년생 2026-02-28: 만 26세', D.manAge('2000-02-29', '2026-02-28').years, 26);
  eq('윤년생 2028-02-29 생일: 만 28세', D.manAge('2000-02-29', '2028-02-29').years, 28);
  eq('윤년생 2028-02-28: 아직 27세', D.manAge('2000-02-29', '2028-02-28').years, 27);

  ok('기준일이 생일보다 빠르면 valid=false', D.manAge('2026-12-25', '2026-12-21').valid === false);
  ok('잘못된 날짜 → valid=false', D.manAge('2026-02-30', '2026-12-21').valid === false && D.manAge('', '2026-12-21').valid === false);
  eq('갓 태어난 날: 0세·D-DAY 생일', D.manAge('2026-12-21', '2026-12-21').years, 0);
}

/* ---------- D-day · 날짜 차이 ---------- */
{
  const a = D.ddayInfo('2026-12-21', '2026-12-31');
  eq('D-10', a.label, 'D-10');
  eq('차이 10일', a.diffDays, 10);
  eq('양끝 포함 11일', a.inclusiveDays, 11);
  eq('주말 2일(12/26·27)', a.weekendDays, 2);
  ok('공휴일 1일(12/25)·평일 공휴일 1일', a.holidayDays === 1 && a.weekdayHolidays === 1);
  eq('영업일 8일', a.businessDays, 8);
  eq('대상일 요일 목요일', a.targetWeekday, '목요일');
  eq('범위 전부 커버(2026)', a.covered, true);

  const today = D.ddayInfo('2026-12-21', '2026-12-21');
  ok('같은 날: D-DAY·포함 1일·영업일 1일', today.label === 'D-DAY' && today.inclusiveDays === 1 && today.businessDays === 1);

  const past = D.ddayInfo('2026-12-21', '2026-12-18');
  ok('지난 날: D+3·isPast·포함 4일(금~월)', past.label === 'D+3' && past.isPast === true && past.inclusiveDays === 4, JSON.stringify(past));
  eq('지난 날 영업일 2일(12/18·12/21)', past.businessDays, 2);

  const span = D.ddayInfo('2026-12-24', '2026-12-28');
  ok('12/24~12/28: 포함 5일·주말 2·공휴일 1·영업일 2', span.inclusiveDays === 5 && span.weekendDays === 2 && span.holidayDays === 1 && span.businessDays === 2);
  eq('100일째 = 2026-12-24 + 99일', span.day100, '2027-04-02');
  eq('200일째', span.day200, '2027-07-11');
  eq('1000일째', span.day1000, '2029-09-18');
  eq('1주년 = 2027-12-24', span.firstAnniversary, '2027-12-24');

  const leapAnn = D.ddayInfo('2028-02-29', '2028-03-01');
  eq('2/29 1주년 → 2029-02-28 (평년 보정)', leapAnn.firstAnniversary, '2029-02-28');

  ok('커버 범위 밖(2028) → covered=false', D.ddayInfo('2027-12-20', '2028-01-05').covered === false);
  ok('잘못된 날짜 → valid=false', D.ddayInfo('2026-12-21', 'x').valid === false);
}

/* ---------- 영업일 더하기/빼기 ---------- */
{
  const a = D.addBusinessDays('2026-12-24', 3);
  ok('12/24(목)+3영업일 → 12/30(수): 25일 공휴일·주말 2일 제외', a.valid && a.resultISO === '2026-12-30' && a.weekday === '수요일', JSON.stringify(a));
  ok('달력일 6일·주말 2·공휴일 1', a.calendarDays === 6 && a.weekendsSkipped === 2 && a.holidaysSkipped === 1);

  const b = D.addBusinessDays('2026-02-13', 1);
  ok('설 연휴 직전(2/13)+1영업일 → 2/19: 연휴 3일·주말 2일 제외', b.resultISO === '2026-02-19' && b.calendarDays === 6 && b.weekendsSkipped === 2 && b.holidaysSkipped === 3, JSON.stringify(b));

  const c = D.addBusinessDays('2026-03-03', -1);
  ok('3/3(화)-1영업일 → 2/27(금): 대체공휴일 1·주말 2 제외', c.resultISO === '2026-02-27' && c.weekday === '금요일' && c.calendarDays === 4 && c.weekendsSkipped === 2 && c.holidaysSkipped === 1, JSON.stringify(c));

  const d = D.addBusinessDays('2026-12-31', 1);
  ok('연말 12/31+1영업일 → 2027-01-04: 신정·주말 제외', d.resultISO === '2027-01-04' && d.calendarDays === 4 && d.holidaysSkipped === 1 && d.weekendsSkipped === 2 && d.covered === true, JSON.stringify(d));

  const e = D.addBusinessDays('2026-06-02', 1);
  ok('지방선거일(6/3) 건너뛰고 6/4', e.resultISO === '2026-06-04' && e.holidaysSkipped === 1 && e.calendarDays === 2);

  const z = D.addBusinessDays('2026-12-25', 0);
  ok('0영업일 → 같은 날짜', z.valid && z.resultISO === '2026-12-25' && z.calendarDays === 0);

  const back = D.addBusinessDays('2026-12-30', -3);
  ok('12/30-3영업일 → 12/24', back.resultISO === '2026-12-24' && back.calendarDays === 6, JSON.stringify(back));

  const big = D.addBusinessDays('2026-01-01', 1000);
  ok('1000영업일 → 유효·커버 범위 내', big.valid && big.resultISO > '2029-01-01' && big.calendarDays > 1300, JSON.stringify(big));
  ok('1001영업일 → too_many', D.addBusinessDays('2026-01-01', 1001).valid === false);
  ok('숫자 아님 → invalid', D.addBusinessDays('2026-01-01', 'abc').valid === false && D.addBusinessDays('bad', 1).valid === false);
  ok('커버 범위 밖에서 시작 → covered=false', D.addBusinessDays('2025-12-30', 1).covered === false);
}

console.log(`✓ 날짜 계산기 테스트 ${pass}개 통과`);
