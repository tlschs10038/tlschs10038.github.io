/* 100억을 5분 안에 써라 — 게임 데이터
 * 가격은 2026년 한국 시세를 기준으로 어림한 값입니다. (실제 거래가와 다를 수 있음)
 * 상표·브랜드 이름은 쓰지 않았습니다.
 */

export const CATS = [
  { id: 'small',  label: '소소한 사치', short: '소소한 사치', icon: 'cup' },
  { id: 'estate', label: '부동산',      short: '부동산',    icon: 'building' },
  { id: 'flex',   label: '광기 플렉스', short: '광기 플렉스', icon: 'fireworks' },
  { id: 'give',   label: '기부·기행',   short: '기부·기행',  icon: 'paw' }
];

export const ITEMS = [
  /* ── 소소한 사치 ───────────────────────────── */
  { id: 'bungeoppang', cat: 'small', name: '붕어빵 한 마리', desc: '슈크림 반, 팥 반. 갓 나온 걸로.', price: 1000, icon: 'fish' },
  { id: 'triangle',    cat: 'small', name: '삼각김밥', desc: '참치마요. 편의점 3+1 행사 중.', price: 1800, icon: 'triangle' },
  { id: 'gunbam',      cat: 'small', name: '군밤 한 봉지', desc: '길거리 군밤 기계 앞에서 갓 까서. 손이 뜨겁습니다.', price: 3000, icon: 'pot' },
  { id: 'americano',   cat: 'small', name: '아메리카노', desc: '톨 사이즈, 얼음은 적게.', price: 4500, icon: 'cup' },
  { id: 'popcorn',     cat: 'small', name: '팝콘 세트', desc: '카라멜 L에 콜라 M. 영화는 안 봅니다.', price: 12000, icon: 'popcorn' },
  { id: 'chicken',     cat: 'small', name: '치킨 한 마리', desc: '후라이드 반, 양념 반. 배달비 포함.', price: 23000, icon: 'chicken' },
  { id: 'karaoke',     cat: 'small', name: '노래방 4시간', desc: '마지막 곡은 늘 같은 노래입니다.', price: 60000, icon: 'mic' },
  { id: 'hanwoo',      cat: 'small', name: '한우 등심 300g', desc: '마트 정육 코너에서 바로. 구움값 별도.', price: 89000, icon: 'meat' },
  { id: 'perfume',     cat: 'small', name: '향수 100ml', desc: '백화점 1층에서 바로 사는 가격.', price: 320000, icon: 'bottle' },
  { id: 'xmas-tree',   cat: 'small', name: '크리스마스 트리 2m', desc: '장식까지 다 달았습니다. 1월 2일이 걱정됩니다.', price: 350000, icon: 'tree' },
  { id: 'sneakers',    cat: 'small', name: '운동화 한 켤레', desc: '응모 다섯 번 만에 당첨. 리셀가 그대로.', price: 480000, icon: 'shoe' },
  { id: 'deliverypass',cat: 'small', name: '배달비 평생 면제권', desc: '한 달 다섯 번, 영원히. 발급은 한 장뿐.', price: 1200000, icon: 'scooter' },
  { id: 'ski-pass',    cat: 'small', name: '스키장 시즌권', desc: '주말마다 리프트 줄 40분. 그래도 다시 갑니다.', price: 1800000, icon: 'mountain' },
  { id: 'phone',       cat: 'small', name: '프리미엄 폰 1TB', desc: '이번 달 출고가. 케이스는 별도.', price: 2400000, icon: 'phone' },
  { id: 'cleaner',     cat: 'small', name: '집청소 1년 계약', desc: '매주 한 번, 화장실까지.', price: 2880000, icon: 'broom' },
  { id: 'bag',         cat: 'small', name: '하이엔드 숄더백', desc: '웨이팅 6개월 끝. 명동 매장 계산대.', price: 12800000, icon: 'bag' },
  { id: 'goldbar',     cat: 'small', name: '골드바 1kg', desc: '장롱 속이 가장 안전한 금고입니다.', price: 148000000, icon: 'bar' },

  /* ── 부동산 ──────────────────────────────── */
  { id: 'parking',     cat: 'estate', name: '지하주차장 1면', desc: '이 단지에서 가장 비싼 네모.', price: 45000000, icon: 'parking' },
  { id: 'gangnam-py',  cat: 'estate', name: '강남 아파트 1평', desc: '평당 가격. 열 평이면 2억 8천.', price: 28000000, icon: 'grid' },
  { id: 'villa',       cat: 'estate', name: '경매 낙찰 빌라', desc: '권리 분석은 이미 끝났습니다.', price: 180000000, icon: 'home' },
  { id: 'nj-lease',    cat: 'estate', name: '남양주 아파트 전세', desc: '24평, 경춘선 도보 12분.', price: 280000000, icon: 'key' },
  { id: 'warehouse',   cat: 'estate', name: '창고 100평', desc: '지게차 한 대분은 덤.', price: 250000000, icon: 'warehouse' },
  { id: 'jeju',        cat: 'estate', name: '제주 바닷가 땅 100평', desc: '뷰는 좋고, 건축은 마음대로.', price: 300000000, icon: 'islet' },
  { id: 'mountain',    cat: 'estate', name: '강원도 산 1만 평', desc: '등산로는 없습니다. 조용함 보장.', price: 300000000, icon: 'mountain' },
  { id: 'officetel',   cat: 'estate', name: '오피스텔 한 채', desc: '역세권, 풀옵션. 오늘 바로 입주.', price: 350000000, icon: 'tower' },
  { id: 'jeju-house',  cat: 'estate', name: '제주 돌집 한 채', desc: '돌담과 귤나무 두 그루 포함.', price: 480000000, icon: 'islet' },
  { id: 'nj-buy',      cat: 'estate', name: '남양주 아파트 매매', desc: '같은 단지 같은 평수. 이제 내 이름으로.', price: 550000000, icon: 'building' },
  { id: 'seongsu',     cat: 'estate', name: '성수동 꼬마빌딩 1층 상가', desc: '임대 중. 월세는 알아서 들어옵니다.', price: 950000000, icon: 'store' },

  /* ── 광기 플렉스 ──────────────────────────── */
  { id: 'busstop',     cat: 'flex', name: '버스 정류장 광고 1주', desc: '내 동네 정류장 여섯 곳.', price: 350000, icon: 'bus' },
  { id: 'billboard',   cat: 'flex', name: '야구장 전광판 1경기', desc: '3회 말, 내 이름 15초.', price: 5000000, icon: 'screen' },
  { id: 'jet',         cat: 'flex', name: '개인 제트기 1시간', desc: '김포에서 제주까지, 대기 없이.', price: 8000000, icon: 'plane' },
  { id: 'plate',       cat: 'flex', name: '번호판 경매', desc: '숫자 세 개. 이니셜은 못 넣습니다.', price: 30000000, icon: 'plate' },
  { id: 'figures',     cat: 'flex', name: '내 얼굴 3D 피규어 1,000개', desc: '친척집마다 한 개씩.', price: 30000000, icon: 'figure' },
  { id: 'yacht',       cat: 'flex', name: '요트 1주일 대절', desc: '제주 앞바다. 선장과 조타수 포함.', price: 35000000, icon: 'yacht' },
  { id: 'party',       cat: 'flex', name: '호텔 연회장 파티', desc: '지인 100명, 뷔페와 4중주.', price: 120000000, icon: 'glass' },
  { id: 'guard',       cat: 'flex', name: '개인 경호팀 1년', desc: '세 명이 교대. 문 앞에 서 있습니다.', price: 240000000, icon: 'shield' },
  { id: 'drone',       cat: 'flex', name: '드론 1,000대 쇼', desc: '하늘에 내 얼굴을 그립니다.', price: 250000000, icon: 'drone' },
  { id: 'fireworks',   cat: 'flex', name: '불꽃놀이 30분', desc: '축제급. 소방서 신고 포함.', price: 400000000, icon: 'fireworks' },
  { id: 'stadium',     cat: 'flex', name: '야구장 전 좌석 무료 개방', desc: '3만 석. 오늘 경기는 제가 쐈습니다.', price: 480000000, icon: 'stadium' },
  { id: 'space',       cat: 'flex', name: '우주여행 예약금', desc: '6분간 무중력. 환불은 없습니다.', price: 500000000, icon: 'rocket' },
  { id: 'supercar',    cat: 'flex', name: '슈퍼카 한 대', desc: '이탈리아산. 배기음 포함.', price: 520000000, icon: 'car' },
  { id: 'drama',       cat: 'flex', name: '드라마 1회 제작비', desc: '엔딩 크레딧에 내 이름이 올라갑니다.', price: 700000000, icon: 'film' },
  { id: 'subwayads',   cat: 'flex', name: '지하철 전 역 내 얼굴 광고', desc: '한 달 내내, 모든 역, 모든 스크린.', price: 1500000000, icon: 'train' },
  { id: 'taxiads',     cat: 'flex', name: '전국 택시 1만 대 랩핑 1년', desc: '출근길마다 당신이 지나갑니다.', price: 2000000000, icon: 'car' },
  { id: 'lotto',       cat: 'flex', name: '로또 전량 매수', desc: '1등부터 5등까지 모든 조합 814만 장.', price: 8145060000, icon: 'ticket' },

  /* ── 기부·기행 ────────────────────────────── */
  { id: 'schoolmeal',  cat: 'give', name: '초등학교 급식 하루', desc: '오늘 급식은 제가 쐈습니다.', price: 3000000, icon: 'bowl' },
  { id: 'coffee1000',  cat: 'give', name: '커피 1,000잔 쏘기', desc: '성수 골목. 아무나 한 잔씩.', price: 4500000, icon: 'cup' },
  { id: 'uniform',     cat: 'give', name: '동네 축구팀 유니폼 100벌', desc: '등번호는 제가 정합니다.', price: 8000000, icon: 'shirt' },
  { id: 'dolls',       cat: 'give', name: '소아과 인형 1,000개', desc: '울다가 웃는 아이가 더 많아집니다.', price: 15000000, icon: 'figure' },
  { id: 'ac',          cat: 'give', name: '경로당 에어컨 10대', desc: '설치비 포함. 여름 전에.', price: 20000000, icon: 'snow' },
  { id: 'kimchi',      cat: 'give', name: '독거노인 김장 1,000포기', desc: '배추값이 제일 무섭습니다.', price: 25000000, icon: 'pot' },
  { id: 'trees',       cat: 'give', name: '산불 피해지 나무 1만 그루', desc: '10년 뒤의 숲.', price: 30000000, icon: 'tree' },
  { id: 'well',        cat: 'give', name: '물 부족 지역 우물 10개', desc: '마을마다 하나씩.', price: 30000000, icon: 'water' },
  { id: 'shelter',     cat: 'give', name: '유기견 보호소 사료 1년', desc: '대형견 80마리 분량.', price: 50000000, icon: 'paw' },
  { id: 'van',         cat: 'give', name: '장애인 이동 차량 3대', desc: '병원 가는 길이 짧아집니다.', price: 90000000, icon: 'car' },
  { id: 'firedep',     cat: 'give', name: '소방서 장비 후원', desc: '방화복 20벌과 구조 장비.', price: 100000000, icon: 'flame' },
  { id: 'library',     cat: 'give', name: '도서관 장서 1만 권', desc: '책등에 내 이름 스티커.', price: 150000000, icon: 'books' },
  { id: 'soupkitchen', cat: 'give', name: '무료급식소 1년 운영', desc: '하루 200끼, 365일.', price: 200000000, icon: 'pot' },
  { id: 'scholarship', cat: 'give', name: '학생 100명 장학금', desc: '1인 300만 원, 1년치.', price: 300000000, icon: 'cap' },
  { id: 'hall',        cat: 'give', name: '내 이름 딴 마을회관', desc: '동네 어른들이 오래 기억합니다.', price: 500000000, icon: 'home' }
];

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map(it => [it.id, it]));

/* 돌발 경제 이벤트 — delta: 즉시 잔고 변화(원)
 * sale: 일정 시간 할인, tax: 일정 시간 할증 */
export const EVENTS = [
  { id: 'bonus',     kind: 'money', delta: 1800000,   tone: 'good', title: '조교 월급', body: '이번 달은 조교 일이 많았습니다.' },
  { id: 'refund',    kind: 'money', delta: 1290000,   tone: 'good', title: '지난달 결제 취소', body: '반품했던 게 이제야 돌아왔습니다.' },
  { id: 'coupon',    kind: 'money', delta: 1240000,   tone: 'good', title: '카드 포인트 정산', body: '10년치 포인트가 오늘 들어왔습니다.' },
  { id: 'taxrefund', kind: 'money', delta: 8400000,   tone: 'good', title: '국세청 세금 환급', body: '작년에 낸 건, 돌려받을 게 있었습니다.' },
  { id: 'auction',   kind: 'money', delta: 30000000,  tone: 'good', title: '경매 낙찰 차익', body: '사 둔 빌라가 오늘 팔렸습니다.' },
  { id: 'blackout',  kind: 'money', delta: 240000,    tone: 'good', title: '정전 보상금', body: '세 시간 어두웠던 값입니다.' },
  { id: 'lottery5',  kind: 'money', delta: 50000,     tone: 'good', title: '복권 5등', body: '5천 원이 5만 원이 됐습니다.' },
  { id: 'yearbonus', kind: 'money', delta: 3500000,   tone: 'good', title: '연말 상여금', body: '올해도 고생했습니다. 세금 떼고 이만큼 들어왔습니다.' },
  { id: 'fee',       kind: 'money', delta: -80000,    tone: 'bad',  title: '관리비 연체료', body: '자동이체가 잔고 부족으로 실패했습니다.' },
  { id: 'heatingbill', kind: 'money', delta: -480000,  tone: 'bad',  title: '겨울 난방비 폭탄', body: '가스요금 고지서를 열어 보았습니다.' },
  { id: 'fine',      kind: 'money', delta: -120000,   tone: 'bad',  title: '주정차 과태료', body: '딱 10분 세워 뒀습니다.' },
  { id: 'wedding',   kind: 'money', delta: -300000,   tone: 'bad',  title: '축의금', body: '이번 달 세 번째 청첩장입니다.' },
  { id: 'wallet',    kind: 'money', delta: -340000,   tone: 'bad',  title: '지갑 분실', body: '현금은 없었지만, 그래도 아깝습니다.' },
  { id: 'wedding3',  kind: 'money', delta: -900000,   tone: 'bad',  title: '축의금 폭탄', body: '고등학교 동기 셋이 같은 날 결혼합니다.' },
  { id: 'allowance', kind: 'money', delta: -2000000,  tone: 'bad',  title: '부모님 용돈 요구', body: '"요즘 뭐 하냐"로 시작하는 문자였습니다.' },
  { id: 'dentist',   kind: 'money', delta: -3500000,  tone: 'bad',  title: '치과 임플란트', body: '보험 적용이 안 되는 부분입니다.' },
  { id: 'gift',      kind: 'money', delta: -5000000,  tone: 'bad',  title: '어머니 생신 선물', body: '이건 아낄 수 없습니다.' },
  { id: 'audit',     kind: 'money', delta: -35000000, tone: 'bad',  title: '종합소득세 추징', body: '돈을 이렇게 쓰면 안 된다고 합니다.' },
  { id: 'sale',      kind: 'sale',  pct: 30, seconds: 12, tone: 'hot',  title: '반값 세일 찬스', body: '12초 동안 모든 물건이 30% 할인됩니다.' },
  { id: 'vipsale',   kind: 'sale',  pct: 25, seconds: 10, tone: 'hot',  title: 'VIP 초청 세일', body: '초대받은 사람만, 10초간 25% 할인.' },
  { id: 'luxurytax', kind: 'tax',   pct: 20, seconds: 15, tone: 'warn', title: '사치세 경고', body: '15초 동안 20% 할증. 국세청이 지켜봅니다.' },
  { id: 'inflation', kind: 'tax',   pct: 10, seconds: 20, tone: 'warn', title: '물가 급등', body: '20초 동안 10% 더 비쌉니다.' }
];

export const MODES = [
  {
    id: 'sprint', label: '3분 스피드런', seconds: 180, tag: '',
    desc: '3분 안에 100억을 다 써야 합니다. 숨 쉴 틈 없이.',
    firstEvent: 11000, gap: [15000, 24000]
  },
  {
    id: 'classic', label: '5분 클래식', seconds: 300, tag: '추천',
    desc: '제목 그대로 5분. 고민할 틈은 주되, 숨은 모자랍니다.',
    firstEvent: 12000, gap: [17000, 26000]
  },
  {
    id: 'free', label: '여유 모드', seconds: 0, tag: '',
    desc: '시간 제한 없음. 잔고가 0이 되면 끝납니다.',
    firstEvent: 14000, gap: [22000, 32000]
  }
];

/* 성향 이름 */
export const TENDENCY = [
  { cat: 'small',  label: '현실주의', key: 'realist' },
  { cat: 'estate', label: '투기꾼',   key: 'dealer' },
  { cat: 'flex',   label: '플렉스',   key: 'flex' },
  { cat: 'give',   label: '기부왕',   key: 'giver' }
];

/* 등급 — 소진율 기준 */
export const GRADES = [
  { min: 1,    title: '완벽 소진',   sub: '잔액 0원' },
  { min: 0.95, title: '상위 0.01%',  sub: '거의 다 썼습니다' },
  { min: 0.85, title: '상위 0.1%',   sub: '쓸 만큼 썼습니다' },
  { min: 0.7,  title: '상위 1%',     sub: '아깝지만 훌륭합니다' },
  { min: 0.45, title: '상위 10%',    sub: '절반 가까이 썼습니다' },
  { min: 0,    title: '평범한 시민', sub: '돈이 남았습니다' }
];

/* 영수증 칭호 — 조건을 만족하면 등급 위에 한 줄로 찍힙니다.
 * test(stats) 는 순수 함수여야 합니다. */
export const TITLES = [
  { id: 'lotto',    label: '814만 분의 1',  hint: '로또 전량을 산다',              test: s => s.qty('lotto') >= 1 },
  { id: 'subway',   label: '지하철의 얼굴', hint: '지하철 전 역 광고를 산다',        test: s => s.qty('subwayads') >= 1 },
  { id: 'taxi',     label: '거리의 이름',   hint: '전국 택시 1만 대 랩핑을 한다',    test: s => s.qty('taxiads') >= 1 },
  { id: 'space',    label: '무중력 시민',   hint: '우주여행 예약금을 낸다',          test: s => s.qty('space') >= 1 },
  { id: 'building', label: '성수동 사장님', hint: '성수동 꼬마빌딩 상가를 산다',      test: s => s.qty('seongsu') >= 1 },
  { id: 'home',     label: '동네 어른',     hint: '내 이름 딴 마을회관을 세운다',    test: s => s.qty('hall') >= 1 },
  { id: 'bungeo',   label: '붕어빵 공화국', hint: '붕어빵을 1,000마리 산다',         test: s => s.qty('bungeoppang') >= 1000 },
  { id: 'gold',     label: '골드바지기',    hint: '골드바를 10개 산다',              test: s => s.qty('goldbar') >= 10 },
  /* 성향 칭호는 전체의 절반 이상 쓴 뒤에야 인정합니다.
     첫 구매 하나로 "절반을 썼다"가 되면 칭호가 가벼워집니다. */
  { id: 'flex50',   label: '플렉스 황제',   hint: '전체의 절반 이상 쓰고, 그 절반을 플렉스에 쏟는다',  test: s => s.ratio >= 0.5 && s.share('flex') >= 0.5 },
  { id: 'give50',   label: '조용한 기부왕', hint: '전체의 절반 이상 쓰고, 그 절반을 기부에 쓴다',      test: s => s.ratio >= 0.5 && s.share('give') >= 0.5 },
  { id: 'estate50', label: '건물주',        hint: '전체의 절반 이상 쓰고, 그 절반을 부동산에 쓴다',    test: s => s.ratio >= 0.5 && s.share('estate') >= 0.5 },
  { id: 'small50',  label: '동네 큰손',     hint: '전체의 절반 이상 쓰고, 그 절반을 소소한 사치에 쓴다', test: s => s.ratio >= 0.5 && s.share('small') >= 0.5 }
];

/* 지출 마일스톤 — 소진율이 선을 넘을 때 한 번씩 축하합니다. */
export const MILESTONES = [
  { at: 0.1,  title: '소진 10% 돌파', body: '10억이 나갔습니다. 이제 시작입니다.' },
  { at: 0.25, title: '소진 25% 돌파', body: '4분의 1을 썼습니다. 손이 풀렸네요.' },
  { at: 0.5,  title: '절반 돌파 — 50% 소진', body: '50억이 사라졌습니다. 돌아갈 수 없습니다.' },
  { at: 0.75, title: '소진 75% 돌파', body: '남은 건 4분의 1. 슬슬 자투리가 보입니다.' },
  { at: 0.9,  title: '소진 90% 돌파', body: '90억 소진. 마지막 구간입니다.' },
  { at: 0.99, title: '소진 99% 돌파', body: '마지막 1억. 정확히 맞혀 보세요.' }
];

/* 완주 후 한 줄 평 — 대표 성향별 */
export const VERDICTS = {
  realist: [
    '백억을 들고도 결국 동네에서 제일 맛있는 걸 샀습니다.',
    '붕어빵 {n}마리. 슈크림은 하나도 남기지 않았습니다.',
    '부자는 소소한 데서 티가 납니다. 아주 많이.'
  ],
  dealer: [
    '오늘부로 "건물주"라는 단어를 입에 올릴 수 있게 됐습니다.',
    '땅은 배신하지 않습니다. 배신은 등기소에서 합니다.',
    '남양주에 발을 들였습니다. 돌아올 생각은 없습니다.'
  ],
  flex: [
    '아직 아무도 당신 얼굴을 못 봤지만, 예약은 끝났습니다.',
    '기억에 남는 소비는 대개 남에게 하는 소비입니다.',
    '지하철에서 고개를 들지 마세요. 당신 얼굴이 있습니다.'
  ],
  giver: [
    '남은 잔액보다 남은 이름이 많아졌습니다.',
    '돈은 떠났고, 동네에 당신 이름이 남았습니다.',
    '기부금 영수증이 봉투보다 두꺼워졌습니다.'
  ],
  mixed: [
    '이 정도면 취향이 아니라 인생관입니다.',
    '한 사람이 하루에 이렇게 쓸 수 있는 돈이었습니다.',
    '영수증이 길어서 계산대가 멈췄습니다.'
  ]
};
