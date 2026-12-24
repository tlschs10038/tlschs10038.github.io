/* 지금 여긴 몇 년도? — 장면·지역 데이터
   모든 장면 이미지는 이 사이트를 위해 새로 그린 일러스트입니다. (외부 사진 없음) */
(function (root) {
  'use strict';

  var REGIONS = [
    { id: 'seoul',    name: '서울',           short: '서울',   lat: 37.5665, lng: 126.9780 },
    { id: 'gyeonggi', name: '경기·인천',       short: '경기',   lat: 37.2700, lng: 126.9300 },
    { id: 'gangwon',  name: '강원',           short: '강원',   lat: 37.7600, lng: 128.2500 },
    { id: 'chungbuk', name: '충북',           short: '충북',   lat: 36.7500, lng: 127.7500 },
    { id: 'chungnam', name: '충남·대전·세종',  short: '충남',   lat: 36.4200, lng: 127.1500 },
    { id: 'jeonbuk',  name: '전북',           short: '전북',   lat: 35.7200, lng: 127.1200 },
    { id: 'jeonnam',  name: '전남·광주',       short: '전남',   lat: 34.9500, lng: 126.9000 },
    { id: 'gyeongbuk',name: '경북·대구',       short: '경북',   lat: 36.1200, lng: 128.6000 },
    { id: 'gyeongnam',name: '경남·부산·울산',  short: '경남',   lat: 35.1500, lng: 128.7000 },
    { id: 'jeju',     name: '제주',           short: '제주',   lat: 33.3800, lng: 126.5600 }
  ];

  var SCENES = [
    {
      id: 'myeongdong-1980',
      year: 1980,
      region: 'seoul',
      place: '서울 명동',
      title: '다방 커피 100원',
      img: 'assets/scenes/myeongdong-1980.webp',
      hints: [
        { text: "'컬러TV' 손글씨 표찰 — 흑백 TV 옆에 나란히 놓인 새 물건", x: 86, y: 30, z: 2.6 },
        { text: '다방 커피 100원, 연탄 한 장 30원 — 물가가 연도를 말해 줍니다', x: 12, y: 24, z: 2.6 }
      ],
      note: '1980년 12월 1일 컬러TV 방송이 시작됐다. 명동 다방 커피 한 잔이 100원, 연탄 한 장이 30원이던 해다.'
    },
    {
      id: 'sokcho-1984',
      year: 1984,
      region: 'gangwon',
      place: '강원 속초',
      title: '설악산 아래 산장',
      img: 'assets/scenes/sokcho-1984.webp',
      hints: [
        { text: "빨간 버스 행선지판의 '속초' — 동해안 산간 터미널", x: 82, y: 45, z: 2.6 },
        { text: "'산장' 간판과 연탄 난로 — 아직 전기난로가 없던 시절", x: 17, y: 24, z: 2.4 }
      ],
      note: '1984년 88올림픽고속도로가 뚫리면서 서울에서 속초·강릉으로 가는 길이 크게 짧아졌다.'
    },
    {
      id: 'jagalchi-1986',
      year: 1986,
      region: 'gyeongnam',
      place: '부산 자갈치시장',
      title: '새벽 자갈치',
      img: 'assets/scenes/jagalchi-1986.webp',
      hints: [
        { text: "천막 위 '자갈치시장' 현수막 — 남포동 앞 바다", x: 70, y: 22, z: 2.4 },
        { text: '조선소 크레인과 목선 — 항구도시의 아침', x: 16, y: 18, z: 2.4 }
      ],
      note: '1986년 아시안게임을 앞둔 부산. 자갈치시장은 새벽부터 배와 사람이 뒤엉키는 곳이었다.'
    },
    {
      id: 'seoul-1988',
      year: 1988,
      region: 'seoul',
      place: '서울 시청 앞',
      title: '기념품 배지를 모으던 여름',
      img: 'assets/scenes/seoul-1988.webp',
      hints: [
        { text: "'서울 올림픽' 가로 배너가 내걸린 시청 앞", x: 31, y: 21, z: 2.4 },
        { text: "노점의 '기념품 배지·휘장' — 대회 기간에만 팔리던 것", x: 58, y: 56, z: 2.6 }
      ],
      note: '1988년 서울 올림픽. 대회 내내 기념품 배지를 모으는 사람들로 시청 앞이 붐볐다.'
    },
    {
      id: 'daegu-1991',
      year: 1991,
      region: 'gyeongbuk',
      place: '대구 동성로',
      title: '삐삐 신규 가입',
      img: 'assets/scenes/daegu-1991.webp',
      hints: [
        { text: "'삐삐 신규 가입' — 허리춤 호출기 전성기", x: 63, y: 31, z: 2.6 },
        { text: "'386 컴퓨터' 조립 PC 광고판 — PC가 가정으로 들어오던 때", x: 87, y: 44, z: 2.6 }
      ],
      note: '1991년 무선호출기(삐삐) 가입자가 빠르게 늘고, 386 PC가 사무실과 가정에 들어오던 때다.'
    },
    {
      id: 'daejeon-1993',
      year: 1993,
      region: 'chungnam',
      place: '대전 엑스포장',
      title: '엑스포 매표소',
      img: 'assets/scenes/daejeon-1993.webp',
      hints: [
        { text: "'대전 엑스포' 매표소 앞 줄 — 93일간 이어진 과학 축제", x: 74, y: 40, z: 2.4 },
        { text: '모노레일과 우주탑 — 엑스포 과학공원의 상징', x: 38, y: 16, z: 2.2 }
      ],
      note: '1993년 8월 7일부터 93일간 열린 대전 엑스포. 108개국이 참가했고 1,400만 명이 다녀갔다.'
    },
    {
      id: 'gwangju-1995',
      year: 1995,
      region: 'jeonnam',
      place: '광주 충장로',
      title: '브라운관 TV 진열장',
      img: 'assets/scenes/gwangju-1995.webp',
      hints: [
        { text: '같은 화면을 켜 둔 브라운관 TV 벽 — 케이블TV 개국 초기', x: 26, y: 38, z: 2.4 },
        { text: "허리춤의 호출기, '충장로' 아치, '노래방' 간판", x: 61, y: 30, z: 2.4 }
      ],
      note: '1995년 케이블TV 본방송이 시작되고, 노래방·삐삐·호프집이 20대의 밤을 채우던 시절.'
    },
    {
      id: 'seoul-1997',
      year: 1997,
      region: 'seoul',
      place: '서울 은행 앞',
      title: '금 모으기 운동',
      img: 'assets/scenes/seoul-1997.webp',
      hints: [
        { text: "'금 모으기 운동' 현수막 아래 접수대", x: 45, y: 28, z: 2.4 },
        { text: "신문 초크판 '금값 폭등 · 나라경제 살리자'", x: 88, y: 62, z: 2.6 }
      ],
      note: '1997년 말 외환위기. 이듬해 1월 시작된 금 모으기 운동에 349만 명이 참여해 225톤이 모였다.'
    },
    {
      id: 'incheon-1999',
      year: 1999,
      region: 'gyeonggi',
      place: '인천 월미도',
      title: 'PC방과 MP3',
      img: 'assets/scenes/incheon-1999.webp',
      hints: [
        { text: "'PC방' 간판 — 골목마다 생겨나던 90년대 말", x: 30, y: 33, z: 2.4 },
        { text: '이어폰 하나를 나눠 듣는 MP3 플레이어', x: 58, y: 56, z: 2.8 }
      ],
      note: '1999년 PC방이 골목마다 생겨났고, MP3 플레이어가 카세트를 밀어내기 시작했다.'
    },
    {
      id: 'incheon-2001',
      year: 2001,
      region: 'gyeonggi',
      place: '인천국제공항',
      title: '개항 첫날의 공항',
      img: 'assets/scenes/incheon-2001.webp',
      hints: [
        { text: "개항 현수막 '인천국제공항 개항 2001. 3. 29' — 공항이 문을 연 날", x: 27, y: 38, z: 2.6 },
        { text: "'Departures' 전광판과 '환전·면세점' — 새로 문을 연 국제공항", x: 72, y: 48, z: 2.2 }
      ],
      note: '2001년 3월 29일 인천국제공항이 개항했다. 영종도에 새로 지은 공항은 그해 국제선의 중심이 됐다.'
    },
    {
      id: 'seoul-2002',
      year: 2002,
      region: 'seoul',
      place: '서울 광화문',
      title: '거리응원의 여름',
      img: 'assets/scenes/seoul-2002.webp',
      hints: [
        { text: '붉은 악마 뿔 머리띠 — 6월의 거리응원', x: 49, y: 44, z: 2.4 },
        { text: '비를 맞으며 비닐 우비를 걸친 응원단', x: 71, y: 55, z: 2.4 }
      ],
      note: '2002년 한일 월드컵. 6월의 거리응원은 서울 시청 앞에서 시작해 전국으로 번졌다.'
    },
    {
      id: 'gyeongju-2004',
      year: 2004,
      region: 'gyeongbuk',
      place: '경주 보문단지',
      title: '폴더폰으로 찍은 사진',
      img: 'assets/scenes/gyeongju-2004.webp',
      hints: [
        { text: "'경주 보문단지' 목간판과 관광버스", x: 46, y: 22, z: 2.4 },
        { text: '폴더폰을 반쯤 접어 사진을 찍는 손', x: 57, y: 62, z: 2.8 }
      ],
      note: '2004년 경주 보문단지. 필름 카메라 대신 폴더폰 카메라로 사진을 찍던 때다.'
    },
    {
      id: 'jeju-2007',
      year: 2007,
      region: 'jeju',
      place: '제주 감귤밭',
      title: '감귤 상자와 렌터카',
      img: 'assets/scenes/jeju-2007.webp',
      hints: [
        { text: "'감귤' 상자와 검은 돌담 — 제주 특산물", x: 57, y: 68, z: 2.4 },
        { text: '폴더폰 액정에 방금 찍은 사진을 띄운 여행객', x: 74, y: 56, z: 2.8 }
      ],
      note: '2007년 제주. 감귤 수확철이면 렌터카로 섬을 도는 여행객이 몰렸다.'
    },
    {
      id: 'cheongju-2009',
      year: 2009,
      region: 'chungbuk',
      place: '청주 성안길',
      title: '스마트폰 포스터',
      img: 'assets/scenes/cheongju-2009.webp',
      hints: [
        { text: "'스마트폰' 포스터 — 휴대폰 매장 유리창", x: 11, y: 25, z: 2.6 },
        { text: '흰 넷북과 테이크아웃 커피 — 스마트폰과 공존하던 시기', x: 29, y: 78, z: 2.6 }
      ],
      note: '2009년 11월 말 국내에 아이폰이 들어왔다. 아직 넷북과 스마트폰이 함께 있던 거리.'
    },
    {
      id: 'jeonju-2011',
      year: 2011,
      region: 'jeonbuk',
      place: '전주 한옥마을',
      title: '초록 말풍선 메신저',
      img: 'assets/scenes/jeonju-2011.webp',
      hints: [
        { text: '관광객마다 켜 둔 초록 말풍선 메신저', x: 58, y: 48, z: 2.4 },
        { text: "'한복 대여' 간판 — 한옥마을 체험 붐", x: 36, y: 56, z: 2.6 }
      ],
      note: '2011년 카카오톡이 국민 메신저가 되고, 전주 한옥마을은 한복 대여 체험으로 붐볐다.'
    },
    {
      id: 'yeosu-2012',
      year: 2012,
      region: 'jeonnam',
      place: '전남 여수',
      title: '여수 세계박람회',
      img: 'assets/scenes/yeosu-2012.webp',
      hints: [
        { text: "입구 현수막 '2012 여수세계박람회'와 'EXPO 2012 YEOSU KOREA'", x: 22, y: 40, z: 2.4 },
        { text: "'여수엑스포역' 간판과 스마트폰으로 찍는 관람객", x: 50, y: 55, z: 2.2 }
      ],
      note: '2012년 5월 12일부터 8월 12일까지 93일간 열린 여수 세계박람회. 104개국이 참가했고 800만 명이 다녀갔다.'
    },
    {
      id: 'tongyeong-2013',
      year: 2013,
      region: 'gyeongnam',
      place: '통영 항구',
      title: '케이블카와 벽화마을',
      img: 'assets/scenes/tongyeong-2013.webp',
      hints: [
        { text: '바다를 가로지르는 케이블카와 언덕의 벽화마을', x: 21, y: 39, z: 2.4 },
        { text: "'통영' 간판, 사람 키만 한 커피컵 조형물", x: 56, y: 33, z: 2.4 }
      ],
      note: '2013년 통영. 케이블카와 동피랑 벽화마을이 사진 찍기 좋은 곳으로 알려지던 무렵.'
    },
    {
      id: 'busan-2016',
      year: 2016,
      region: 'gyeongnam',
      place: '부산 해운대',
      title: '셀카봉과 드론',
      img: 'assets/scenes/busan-2016.webp',
      hints: [
        { text: '머리 위로 높이 든 셀카봉', x: 55, y: 52, z: 2.6 },
        { text: '모래사장 위를 나는 드론', x: 34, y: 24, z: 2.6 }
      ],
      note: '2016년 여름 해운대. 셀카봉과 드론이 여행 가방에 들어가던 시절.'
    },
    {
      id: 'pyeongchang-2018',
      year: 2018,
      region: 'gangwon',
      place: '평창 스키점프대',
      title: '투명 비닐봉지',
      img: 'assets/scenes/pyeongchang-2018.webp',
      hints: [
        { text: "'평창 동계올림픽' 배너와 스키점프대", x: 50, y: 38, z: 2.4 },
        { text: '경기장 반입 규정 때문에 든 투명 비닐봉지', x: 64, y: 52, z: 2.6 }
      ],
      note: '2018년 2월 9일부터 17일간 열린 평창 동계올림픽. 보안 규정 때문에 투명 비닐봉지가 필수였다.'
    },
    {
      id: 'seoul-2020',
      year: 2020,
      region: 'seoul',
      place: '서울 연희동',
      title: '거리두기와 QR 체크인',
      img: 'assets/scenes/seoul-2020.webp',
      hints: [
        { text: "'사회적 거리두기' 현수막", x: 32, y: 28, z: 2.4 },
        { text: 'QR 체크인 포스터와 무인 주문 키오스크', x: 65, y: 62, z: 2.4 }
      ],
      note: '2020년 가을, 사회적 거리두기와 QR 체크인. 카페 주문은 키오스크가 맡기 시작했다.'
    },
    {
      id: 'daejeon-2022',
      year: 2022,
      region: 'chungnam',
      place: '대전역 앞',
      title: '킥보드와 아이스 아메리카노',
      img: 'assets/scenes/daejeon-2022.webp',
      hints: [
        { text: '보도에 늘어선 공유 전동킥보드', x: 45, y: 62, z: 2.4 },
        { text: '야외에서 마스크를 벗고 걷는 사람들', x: 60, y: 50, z: 2.2 }
      ],
      note: '2022년 4월 18일 거리두기가 해제되며 야외 마스크가 사라졌고, 공유 킥보드가 거리를 채웠다.'
    },
    {
      id: 'suwon-2024',
      year: 2024,
      region: 'gyeonggi',
      place: '수원 화성',
      title: '성벽 위의 미디어아트',
      img: 'assets/scenes/suwon-2024.webp',
      hints: [
        { text: "성벽에 투사된 미디어아트와 '수원화성' 글자", x: 70, y: 37, z: 2.4 },
        { text: '보도로 달리는 배달 로봇과 전기차 충전기', x: 57, y: 78, z: 2.4 }
      ],
      note: '2024년 수원 화성. 밤이면 성벽에 미디어아트가 흐르고, 거리에는 배달 로봇이 다녔다.'
    }
  ];

  // 연도 슬라이더 범위는 장면 분포(1980~2024)보다 조금 넓게 둡니다.
  var YEAR_MIN = 1980;
  var YEAR_MAX = 2025;

  root.TGData = { REGIONS: REGIONS, SCENES: SCENES, YEAR_MIN: YEAR_MIN, YEAR_MAX: YEAR_MAX };
  if (typeof module === 'object' && module.exports) module.exports = root.TGData;
})(typeof self !== 'undefined' ? self : this);
