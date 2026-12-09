/**
 * Binlint — item catalogue and material ontology
 *
 * The catalogue is deliberately *material-first*. What decides a bin is not
 * what an object is called, it is what it is made of (plus a few conditions:
 * how clean it is, whether it carries a deposit, whether it is layered).
 * Object names are only an interface for people and for the vision model.
 *
 * Weights are typical masses for the item at the size people actually discard.
 * They are estimates used for the impact figures, not measurements.
 */

export const MATERIALS = {
  pet: { name: { en: 'PET (#1) plastic', ko: 'PET(#1) 플라스틱' }, family: 'plastic-rigid', weight: 25 },
  hdpe: { name: { en: 'HDPE (#2) plastic', ko: 'HDPE(#2) 플라스틱' }, family: 'plastic-rigid', weight: 55 },
  pp: { name: { en: 'PP (#5) plastic', ko: 'PP(#5) 플라스틱' }, family: 'plastic-rigid', weight: 18 },
  ps: { name: { en: 'PS (#6) plastic', ko: 'PS(#6) 플라스틱' }, family: 'plastic-rigid', weight: 14 },
  eps: { name: { en: 'Expanded polystyrene foam', ko: '스티로폼' }, family: 'foam', weight: 8 },
  other_plastic: { name: { en: 'Other rigid plastic', ko: '기타 경질 플라스틱' }, family: 'plastic-rigid', weight: 30 },
  plastic_film: { name: { en: 'Plastic film / bag', ko: '비닐류' }, family: 'plastic-film', weight: 6 },
  composite_carton: { name: { en: 'Layered carton (drink box)', ko: '복합재질 종이팩' }, family: 'composite', weight: 30 },
  bioplastic: { name: { en: 'Compostable plastic (PLA)', ko: '생분해 플라스틱' }, family: 'plastic-rigid', weight: 12 },
  paper: { name: { en: 'Paper', ko: '종이' }, family: 'fiber', weight: 60 },
  cardboard: { name: { en: 'Cardboard', ko: '골판지' }, family: 'fiber', weight: 280 },
  soiled_paper: { name: { en: 'Food-soiled paper', ko: '음식물 묻은 종이' }, family: 'fiber', weight: 90 },
  paper_cup: { name: { en: 'Lined paper cup', ko: '코팅 종이컵' }, family: 'composite', weight: 14 },
  tissue: { name: { en: 'Tissue / napkin', ko: '휴지·냅킨' }, family: 'fiber', weight: 4 },
  glass_clear: { name: { en: 'Clear glass', ko: '투명 유리' }, family: 'glass', weight: 320 },
  glass_colored: { name: { en: 'Coloured glass', ko: '유색 유리' }, family: 'glass', weight: 380 },
  ceramic: { name: { en: 'Ceramic / porcelain', ko: '도자기' }, family: 'glass', weight: 300 },
  aluminum: { name: { en: 'Aluminium', ko: '알루미늄' }, family: 'metal', weight: 15 },
  steel: { name: { en: 'Steel / tin', ko: '철·주석' }, family: 'metal', weight: 60 },
  aerosol: { name: { en: 'Pressurised aerosol can', ko: '에어로졸 캔' }, family: 'metal', weight: 90 },
  organic: { name: { en: 'Food scraps', ko: '음식물 쓰레기' }, family: 'organic', weight: 300 },
  yard: { name: { en: 'Yard waste', ko: '정원 쓰레기' }, family: 'organic', weight: 400 },
  textile: { name: { en: 'Textile', ko: '의류·섬유' }, family: 'textile', weight: 350 },
  ewaste: { name: { en: 'Electronics', ko: '전자제품' }, family: 'ewaste', weight: 180 },
  battery: { name: { en: 'Battery', ko: '건전지' }, family: 'hazardous', weight: 23 },
  bulb: { name: { en: 'Lamp / bulb', ko: '전구·조명' }, family: 'hazardous', weight: 90 },
  hazardous: { name: { en: 'Household hazardous waste', ko: '유해폐기물' }, family: 'hazardous', weight: 250 },
};

/**
 * Every item the vision model can name. `prompts` are the zero-shot labels;
 * they are written as visual descriptions because that is what CLIP compares
 * against the photo.
 */
export const ITEMS = [
  {
    id: 'water-bottle', material: 'pet', weight: 25,
    name: { en: 'Water bottle', ko: '생수 페트병' },
    aliases: ['pet bottle', 'plastic bottle', 'soda bottle', '생수병', '페트병'],
    prompts: ['a clear plastic water bottle', 'an empty PET beverage bottle'],
    depositKR: true,
  },
  {
    id: 'soda-can', material: 'aluminum', weight: 15,
    name: { en: 'Aluminium can', ko: '알루미늄 캔' },
    aliases: ['can', 'soda can', 'beer can', '음료 캔', '맥주 캔'],
    prompts: ['a crushed aluminium soda can', 'a metal beverage can'],
  },
  {
    id: 'tin-can', material: 'steel', weight: 60,
    name: { en: 'Tin can', ko: '통조림 캔' },
    aliases: ['canned food', 'steel can', '통조림', '참치캔'],
    prompts: ['an open tin can of food', 'a steel food can'],
  },
  {
    id: 'pizza-box', material: 'cardboard', weight: 260, condition: 'greasy',
    name: { en: 'Pizza box', ko: '피자 상자' },
    aliases: ['pizza carton', '피자박스'],
    prompts: ['a greasy pizza box with leftover crusts', 'an open cardboard pizza box'],
  },
  {
    id: 'cardboard-box', material: 'cardboard', weight: 300,
    name: { en: 'Shipping box', ko: '택배 상자' },
    aliases: ['cardboard', 'box', 'parcel', '종이박스', '택배박스'],
    prompts: ['a cardboard shipping box', 'a corrugated delivery box'],
  },
  {
    id: 'coffee-cup', material: 'paper_cup', weight: 14, condition: 'soiled',
    name: { en: 'Paper coffee cup', ko: '종이 커피컵' },
    aliases: ['cup', 'takeaway cup', '커피컵', '종이컵'],
    prompts: ['a disposable paper coffee cup with a lid', 'a takeaway coffee cup'],
  },
  {
    id: 'plastic-cup', material: 'pp', weight: 12,
    name: { en: 'Plastic cup', ko: '플라스틱 컵' },
    aliases: ['solo cup', '컵', '일회용 컵'],
    prompts: ['a clear disposable plastic cup', 'a plastic tumbler cup'],
  },
  {
    id: 'glass-jar', material: 'glass_clear', weight: 300,
    name: { en: 'Glass jar', ko: '유리병' },
    aliases: ['jar', 'glass bottle', '유리', '잼병'],
    prompts: ['a clear glass jar', 'an empty glass food jar'],
  },
  {
    id: 'wine-bottle', material: 'glass_colored', weight: 500,
    name: { en: 'Wine bottle', ko: '와인병' },
    aliases: ['bottle', 'wine', '술병', '소주병'],
    prompts: ['a dark green glass wine bottle', 'a coloured glass bottle'],
    depositKR: true,
  },
  {
    id: 'yogurt-cup', material: 'pp', weight: 10, condition: 'soiled',
    name: { en: 'Yogurt tub', ko: '요거트 통' },
    aliases: ['yogurt', 'tub', '요거트', '요구르트'],
    prompts: ['a small plastic yogurt tub', 'an empty yogurt cup'],
  },
  {
    id: 'milk-carton', material: 'composite_carton', weight: 32,
    name: { en: 'Drink carton', ko: '음료 팩' },
    aliases: ['carton', 'juice box', '우유팩', '주스팩'],
    prompts: ['a drink carton with a straw', 'a milk carton package'],
  },
  {
    id: 'plastic-bag', material: 'plastic_film', weight: 6,
    name: { en: 'Plastic bag', ko: '비닐봉지' },
    aliases: ['bag', 'carrier bag', '비닐', '봉투'],
    prompts: ['a crumpled plastic carrier bag', 'a thin plastic shopping bag'],
  },
  {
    id: 'chip-bag', material: 'plastic_film', weight: 8, condition: 'soiled',
    name: { en: 'Snack wrapper', ko: '과자 봉지' },
    aliases: ['wrapper', 'crisp packet', '봉지', '과자봉지'],
    prompts: ['a shiny snack wrapper packet', 'a crumpled foil-lined crisp bag'],
  },
  {
    id: 'foam-container', material: 'eps', weight: 8,
    name: { en: 'Foam container', ko: '스티로폼 용기' },
    aliases: ['styrofoam', 'foam box', '스티로폼', '도시락 용기'],
    prompts: ['a white styrofoam takeaway container', 'an expanded polystyrene food box'],
  },
  {
    id: 'black-tray', material: 'ps', weight: 20,
    name: { en: 'Black plastic tray', ko: '검정 플라스틱 트레이' },
    aliases: ['tray', 'microwave tray', '트레이', '용기'],
    prompts: ['a black plastic food tray', 'a dark plastic takeaway tray'],
  },
  {
    id: 'newspaper', material: 'paper', weight: 200,
    name: { en: 'Newspaper', ko: '신문지' },
    aliases: ['paper', 'news', '신문'],
    prompts: ['a stack of newspapers', 'folded newspaper pages'],
  },
  {
    id: 'office-paper', material: 'paper', weight: 80,
    name: { en: 'Office paper', ko: '사무용지' },
    aliases: ['printout', 'a4', '프린트', '종이'],
    prompts: ['sheets of printed office paper', 'a stack of white paper'],
  },
  {
    id: 'pizza-slice', material: 'organic', weight: 120,
    name: { en: 'Food scraps', ko: '음식물' },
    aliases: ['leftovers', 'food', '음식물', '잔반'],
    prompts: ['leftover food scraps on a plate', 'a plate of discarded food'],
  },
  {
    id: 'banana-peel', material: 'organic', weight: 40,
    name: { en: 'Fruit peel', ko: '과일 껍질' },
    aliases: ['peel', 'banana', '껍질', '바나나'],
    prompts: ['a banana peel', 'fruit peels on a counter'],
  },
  {
    id: 'coffee-grounds', material: 'organic', weight: 30,
    name: { en: 'Coffee grounds', ko: '커피 찌꺼기' },
    aliases: ['grounds', '커피', '찌꺼기'],
    prompts: ['used coffee grounds in a filter', 'wet coffee grounds'],
  },
  {
    id: 'tissue', material: 'tissue', weight: 4,
    name: { en: 'Used tissue', ko: '사용한 휴지' },
    aliases: ['napkin', '휴지', '냅킨'],
    prompts: ['a crumpled used tissue', 'a paper napkin'],
  },
  {
    id: 'battery', material: 'battery', weight: 23,
    name: { en: 'Battery', ko: '건전지' },
    aliases: ['aa', 'alkaline', '건전지', '배터리'],
    prompts: ['a small AA battery', 'household batteries'],
  },
  {
    id: 'phone', material: 'ewaste', weight: 180,
    name: { en: 'Old phone', ko: '폰' },
    aliases: ['smartphone', 'mobile', '휴대폰', '핸드폰'],
    prompts: ['an old smartphone', 'a broken mobile phone'],
  },
  {
    id: 'charger', material: 'ewaste', weight: 60,
    name: { en: 'Charger / cable', ko: '충전기·케이블' },
    aliases: ['cable', 'adapter', '충전기', '케이블'],
    prompts: ['a tangle of charging cables', 'a phone charger adapter'],
  },
  {
    id: 'bulb', material: 'bulb', weight: 90,
    name: { en: 'Light bulb', ko: '전구' },
    aliases: ['lamp', 'cfl', '전구', '조명'],
    prompts: ['a compact fluorescent light bulb', 'a burnt out light bulb'],
  },
  {
    id: 'medicine', material: 'hazardous', weight: 30,
    name: { en: 'Expired medicine', ko: '폐의약품' },
    aliases: ['pills', 'drugs', '의약품', '약'],
    prompts: ['a blister pack of pills', 'expired medicine bottles'],
  },
  {
    id: 'paint', material: 'hazardous', weight: 900,
    name: { en: 'Paint can', ko: '페인트 통' },
    aliases: ['paint', 'solvent', '페인트'],
    prompts: ['a can of leftover paint', 'an open paint tin'],
  },
  {
    id: 'shirt', material: 'textile', weight: 300,
    name: { en: 'Old clothing', ko: '헌 옷' },
    aliases: ['clothes', 'shirt', '의류', '옷'],
    prompts: ['a folded old shirt', 'worn clothing'],
  },
  {
    id: 'shoe', material: 'textile', weight: 400,
    name: { en: 'Old shoes', ko: '헌 신발' },
    aliases: ['sneakers', '신발', '운동화'],
    prompts: ['a pair of worn-out sneakers', 'old shoes'],
  },
  {
    id: 'mug', material: 'ceramic', weight: 350,
    name: { en: 'Ceramic mug', ko: '머그컵' },
    aliases: ['ceramic', 'cup', '도자기', '머그'],
    prompts: ['a ceramic coffee mug', 'a chipped porcelain mug'],
  },
  {
    id: 'broken-glass', material: 'glass_clear', weight: 200, condition: 'broken',
    name: { en: 'Broken glassware', ko: '깨진 유리' },
    aliases: ['broken glass', 'drinking glass', '깨진 유리', '유리컵'],
    prompts: ['shards of broken drinking glass', 'a broken glass cup'],
  },
  {
    id: 'pyrex', material: 'ceramic', weight: 600,
    name: { en: 'Glass cookware', ko: '내열유리' },
    aliases: ['pyrex', 'baking dish', '내열유리', '유리그릇'],
    prompts: ['a glass baking dish', 'a pyrex casserole dish'],
  },
  {
    id: 'aerosol', material: 'aerosol', weight: 90,
    name: { en: 'Spray can', ko: '스프레이 캔' },
    aliases: ['spray', 'deodorant', '스프레이'],
    prompts: ['an empty aerosol spray can', 'a deodorant spray can'],
  },
  {
    id: 'foil', material: 'aluminum', weight: 5,
    name: { en: 'Aluminium foil', ko: '호일' },
    aliases: ['foil', 'tin foil', '호일', '알루미늄 포일'],
    prompts: ['a crumpled sheet of aluminium foil', 'used kitchen foil'],
  },
  {
    id: 'egg-carton', material: 'paper', weight: 35,
    name: { en: 'Egg carton', ko: '계란판' },
    aliases: ['egg box', '계란판', '달걀판'],
    prompts: ['a moulded paper egg carton', 'an empty egg box'],
  },
  {
    id: 'deodorant-stick', material: 'pp', weight: 45,
    name: { en: 'Stick deodorant', ko: '데오도란트' },
    aliases: ['deodorant', '데오도란트'],
    prompts: ['a used stick deodorant container', 'an empty deodorant stick'],
  },
  {
    id: 'toothpaste', material: 'plastic_film', weight: 20,
    name: { en: 'Toothpaste tube', ko: '치약 튜브' },
    aliases: ['tube', '치약'],
    prompts: ['a squeezed toothpaste tube', 'an empty plastic tube'],
  },
];

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

/** Search across names and aliases in both languages. */
export function searchItems(query, limit = 8) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored = [];
  for (const item of ITEMS) {
    const haystack = [item.name.en, item.name.ko, item.id, ...(item.aliases || [])]
      .filter(Boolean)
      .map((s) => s.toLowerCase());
    let score = 0;
    for (const h of haystack) {
      if (h === q) score = Math.max(score, 100);
      else if (h.startsWith(q)) score = Math.max(score, 70);
      else if (h.includes(q)) score = Math.max(score, 40);
    }
    if (score > 0) scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.item);
}

/** The observation an item implies before the user answers any question. */
export function observationForItem(item, overrides = {}) {
  const obs = { itemId: item.id, material: item.material };
  // Only items whose condition is implied by the product itself (a pizza box
  // arrives greasy, a takeaway cup arrives used) carry a default. For everything
  // else the condition stays unknown, so the engine can ask when it matters.
  if (item.condition) obs.condition = item.condition;
  return { ...obs, ...overrides };
}

/** Default material weight, used when the item does not carry its own. */
export function weightFor(item, material) {
  if (item && item.weight) return item.weight;
  return (MATERIALS[material] && MATERIALS[material].weight) || 50;
}
