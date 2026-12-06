/**
 * logic.js — 필터 판정 로직(순수 함수).
 * 브라우저와 tests/core.test.js(Node)에서 같이 씁니다.
 */

import { PROGRAMS } from './data.js';

export const INCOME_RANK = { basic: 0, mid100: 1, mid150: 2, any: 3 };

export const STATUS_LABEL = {
  all: '전체',
  student: '대학생',
  grad: '대학원생',
  jobseeker: '취준생',
  worker: '직장인',
  freelancer: '프리랜서·자영업',
};

export const REGION_LABEL = {
  all: '전국',
  seoul: '서울',
  gyeonggi: '경기',
  incheon: '인천',
  metro: '광역시',
  local: '기타 지방',
};

export const HOUSING_LABEL = {
  all: '전체',
  monthly: '월세',
  jeonse: '전세',
  dorm: '기숙사',
  parents: '부모님 댁·자가',
  own: '자가',
};

export const INCOME_LABEL = {
  any: '무관·잘 모름',
  basic: '기초·차상위',
  mid100: '중위 100% 이하',
  mid150: '중위 150% 이하',
};

/** 사용자가 고른 권역을 제도 데이터의 지역 토큰으로 펼칩니다. */
export function expandRegion(region) {
  if (!region || region === 'all') return null;
  if (region === 'seoul') return ['seoul'];
  if (region === 'gyeonggi') return ['gyeonggi', 'incheon'];
  return [region];
}

/**
 * 출생연도만으로 만 나이를 계산하면 생일 전후로 한 살 차이가 납니다.
 * 그래서 [만 나이 하한, 상한] 범위로 보고, 제도 연령과 조금이라도 겹치면
 * 대상으로 남깁니다(놓치는 쪽보다 한 번 더 확인하게 하는 쪽).
 */
export function ageRange(birthYear, year) {
  if (!birthYear) return null;
  const y = Number(birthYear);
  return [year - y - 1, year - y];
}

export function matchAge(program, birthYear, year) {
  if (!birthYear) return true;
  const [min, max] = program.ages;
  if (min == null && max == null) return true;
  const [lo, hi] = ageRange(birthYear, year);
  if (min != null && hi < min) return false;
  if (max != null && lo > max) return false;
  return true;
}

export function matchRegion(program, region) {
  if (program.region === 'all') return true;
  const mine = expandRegion(region);
  if (!mine) return true;
  return program.region.some((r) => mine.includes(r));
}

export function matchHousing(program, housing) {
  if (program.housing === 'all') return true;
  if (!housing || housing === 'all') return true;
  const own = housing === 'parents' ? 'parents' : housing;
  return program.housing.includes(own) || (housing === 'parents' && program.housing.includes('own'));
}

export function matchStatus(program, status) {
  if (program.statuses === 'all') return true;
  if (!status || status === 'all') return true;
  return program.statuses.includes(status);
}

export function matchIncome(program, income) {
  if (program.incomeMax === 'any') return true;
  if (!income || income === 'any') return true;
  return INCOME_RANK[income] <= INCOME_RANK[program.incomeMax];
}

export function matches(program, answers, year) {
  return (
    matchAge(program, answers.birthYear, year) &&
    matchStatus(program, answers.status) &&
    matchRegion(program, answers.region) &&
    matchHousing(program, answers.housing) &&
    matchIncome(program, answers.income)
  );
}

export function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 'open' | 'wait' | 'closed' — 화면에서는 open만 "지금 신청 가능"으로 묶습니다. */
export function windowState(program, today) {
  if (program.rolling) return 'open';
  if (!program.from || !program.to) return 'wait';
  const t = isoDate(today);
  if (t < program.from) return 'wait';
  if (t > program.to) return 'closed';
  return 'open';
}

export function daysLeft(program, today) {
  if (!program.to) return null;
  const [y, m, d] = program.to.split('-').map(Number);
  const end = Date.UTC(y, m - 1, d);
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((end - start) / 86400000);
}

export function filterPrograms(answers, today = new Date(), programs = PROGRAMS) {
  const year = today.getFullYear();
  const matched = programs.filter((p) => matches(p, answers, year));
  const open = [];
  const wait = [];
  for (const p of matched) {
    const state = windowState(p, today);
    if (state === 'open') open.push(p);
    else wait.push(p);
  }
  const byCash = (a, b) => (b.cash ? b.cash[1] : 0) - (a.cash ? a.cash[1] : 0);
  open.sort(byCash);
  wait.sort((a, b) => {
    if (a.from && b.from) return a.from < b.from ? -1 : 1;
    return byCash(a, b);
  });
  return { matched, open, wait };
}

/**
 * 현금·바우처·감면만 단순 합산합니다. 대출 한도와 이용형(훈련·청약)은
 * 합계에서 빼고 따로 셉니다.
 */
export function summarize(list) {
  let min = 0;
  let max = 0;
  let cashCount = 0;
  let otherCount = 0;
  for (const p of list) {
    if (Array.isArray(p.cash)) {
      min += p.cash[0];
      max += p.cash[1];
      cashCount += 1;
    } else {
      otherCount += 1;
    }
  }
  return { min, max, cashCount, otherCount, count: list.length };
}

export function formatWon(v) {
  if (v >= 100000000) {
    const eok = v / 100000000;
    return `${Number.isInteger(eok) ? eok : eok.toFixed(1)}억 원`;
  }
  if (v >= 10000) {
    const man = v / 10000;
    const num = Number.isInteger(man) ? man.toLocaleString('ko-KR') : man.toLocaleString('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    return `${num}만 원`;
  }
  return `${v.toLocaleString('ko-KR')}원`;
}

export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${y}.${Number(m)}.${Number(d)}`;
}
