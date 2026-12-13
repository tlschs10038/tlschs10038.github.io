/* Time-card long-tail pages — one per job whose hours break the weekly rule in
 * a particular way. The preset is the federal 40-hour week unless a job is
 * normally covered by something else, and the article says which state rules
 * change the picture. */

const moreTitle = 'Other states and jobs';
const moreLede = 'The same card with the rule set that applies somewhere else.';
const parentLabel = 'The full time card calculator';

export const jobPages = [
  {
    slug: 'nurse-shift-pay',
    label: 'Nurse shifts',
    hint: 'Twelve-hour shifts, nights, four in a week',
    crumb: 'Nurse shift pay calculator',
    appName: 'Nurse Shift Pay Calculator',
    title: 'Nurse Shift Pay Calculator — 12-Hour Shifts, Nights and Overtime',
    ogTitle: 'Nurse Shift Pay Calculator',
    ogDescription: 'Four twelve-hour shifts, a night shift that ends after midnight, and the overtime they produce, calculated hour by hour.',
    description: 'Free nurse shift pay calculator: four 12-hour shifts with a night shift that crosses midnight, overtime after 40 hours, gross pay before differentials.',
    eyebrow: 'Time cards · Nursing',
    h1: 'Four twelves, and the overtime they carry',
    lede: 'A nurse’s week is built from twelve-hour shifts, so the hours arrive in blocks that cross midnight and push past forty faster than a five-day week. This card is preset for a four-shift week, with the overnight shift read the way payroll reads it.',
    presetLabel: '1.5× after 40 h a week, on four 12-hour night shifts.',
    presetNote: 'Each shift runs 19:00 to 07:30 with a 30-minute break, and is credited to the day it started.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '42.00',
    days: [
      ['19:00', '07:30', '30'],
      ['19:00', '07:30', '30'],
      ['19:00', '07:30', '30'],
      ['19:00', '07:30', '30'],
      ['', '', ''],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'The fourth shift is where the week passes forty: its last eight hours are overtime.',
    features: [
      'Night shifts that end after midnight, credited to the start day',
      'Four 12-hour shifts and the 48 hours they make',
      'Overtime after 40 h a week, at 1.5×',
      '30-minute unpaid break per shift',
      'California 12-hour daily rules noted',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Hours per shift', v: '12' }
    ],
    sections: [
      {
        id: 'four-twelves',
        h2: 'Why four twelves is 48 hours, not 40',
        paras: [
          'The shift on this card runs 19:00 to 07:30 — twelve and a half hours on the clock, less the half-hour meal, so twelve paid — and four of them come to {{totalHours}}, exactly forty-eight. The fourth shift passes the forty-hour line before it ends, so {{otHours}} of the week is overtime and {{regularHours}} is straight.',
          'At {{rate}} an hour the week is {{gross}} before any differential, and {{premium}} of that is the premium. A night differential, a weekend rate or a charge-nurse supplement is not in the card; those go into the regular rate first, which raises the value of every overtime hour as well.'
        ]
      },
      {
        id: 'night',
        h2: 'The shift that ends tomorrow',
        paras: [
          'A shift entered as 19:00 to 07:30 is read as running past midnight, so it counts as 11½ hours on the day it started rather than a negative figure. That is how payroll records it and how the card treats it, and it matters for a pay period that starts at midnight on Sunday: a Saturday night shift belongs to Saturday, even though most of it is worked on Sunday.',
          'If your unit uses 8-hour shifts, enter them as they come and the card behaves like any weekly time card. The 12-hour pattern only changes the arithmetic because it puts more hours into fewer days, which is what pushes the fourth shift over forty.'
        ]
      },
      {
        id: 'state-rules',
        h2: 'Where the state changes the answer',
        paras: [
          'In California, a 12-hour shift triggers daily overtime: 1.5× after eight hours and 2× after twelve, so a 12-hour shift with a meal is eight regular hours and 3½ at time and a half. Hospitals there often use an alternative workweek of three twelves, adopted by a staff vote, which moves the daily threshold to the scheduled shift length.',
          'Colorado pays daily overtime after twelve hours rather than eight, and twelve consecutive hours count even when no single workday reaches twelve. Nevada adds a daily threshold only for staff paid under $18.00 an hour. Most other states test the week alone, which is the preset here.'
        ],
        callout: {
          b: 'Meal-break waivers are real, and narrower than they look.',
          text: 'A 12-hour shift in California requires two meal periods, and the second one can be waived only by written agreement in limited circumstances. A missed meal is paid as an extra hour at the regular rate, not as overtime.'
        }
      },
      {
        id: 'differentials',
        h2: 'Differentials, call shifts and bonuses',
        paras: [
          'Night and weekend differentials, shift bonuses, and non-discretionary attendance or retention bonuses all belong in the regular rate for the week. That means a $3 night differential on a 48-hour week raises the overtime rate, not just the base hours. A discretionary bonus paid at the employer’s sole option is the exception.',
          'Call-in pay and on-call pay are different again: time actually worked on a call is hours worked, while being available without being called may be paid under a policy without counting as hours. The card can only record the hours you worked, so keep the call log beside it.'
        ]
      },
      {
        id: 'mandatory',
        h2: 'Mandatory overtime and the shift you cannot refuse',
        paras: [
          'Several states restrict mandatory overtime for nurses and other hospital staff, generally by allowing a refusal after a scheduled shift when the employer cannot show an emergency. The restriction does not reduce pay for hours actually worked — it limits what the employer can require — so the card stays the same either way.',
          'What the card does not do is track licence renewal, continuing education or the unpaid handover that runs past the clock. If the handover is required, it is working time; if it is a courtesy, it is not. That judgement is worth making consistently, because it is the one managers dispute most often.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does four 12-hour shifts always mean eight hours of overtime?',
        a: 'In a state that tests only the workweek, yes: four twelve-hour shifts are 48 paid hours, which is eight over forty. In California, where the daily rule applies, the same shifts produce much more overtime because each shift past eight hours carries a premium of its own.'
      },
      {
        q: 'Is a night shift credited to the day it started?',
        a: 'On this card, yes. A 19:00 to 07:30 shift is 11½ hours on the start date. That matches how most payroll systems assign the hours, and it keeps a Sunday-start pay period from splitting one shift across two weeks.'
      },
      {
        q: 'Do shift differentials increase overtime pay?',
        a: 'They increase the regular rate, so they increase the overtime rate with it. Put the base rate in the card to see the hours, then remember that overtime on a differential is paid at 1.5× the higher regular rate.'
      },
      {
        q: 'Is the unpaid meal break on a 12-hour shift legal?',
        a: 'That depends on the state. California requires a second meal period on a shift over ten hours and allows only limited waivers; many other states have no meal requirement at all. A break that was not taken should not be deducted.'
      },
      {
        q: 'Can my employer require a fifth shift?',
        a: 'Some states restrict mandatory overtime for hospital staff, but most allow it with a premium. The hour limits in those statutes are worth knowing before refusing a shift; the pay for hours worked is owed regardless.'
      }
    ],
    assumptions: [
      'The federal 40-hour workweek is applied; no state daily threshold is used.',
      'A shift ending earlier than it started is credited to the following day and counted on the start date.',
      'The 30-minute meal break is deducted from each shift.',
      'Differentials, bonuses, charge pay and on-call pay are not added to the rate.',
      'Licence time, education and unpaid handover are outside the card.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Fair Labor Standards Act, 29 U.S.C. § 207 (overtime); California Labor Code § 510 and § 512 and the wage orders on meal periods and alternative workweeks; Colorado COMPS Order #40 rule 4; Nevada NRS 608.018. The example is a schedule, not a pay scale. Read 13 December 2026.',
    legalSubject: 'overtime law where you work'
  },
  {
    slug: 'warehouse-overtime',
    label: 'Warehouse',
    hint: 'Ten-hour shifts, peak season, five or six days',
    crumb: 'Warehouse overtime calculator',
    appName: 'Warehouse Overtime Calculator',
    title: 'Warehouse Overtime Calculator — Ten-Hour Shifts and Peak Season',
    ogTitle: 'Warehouse Overtime Calculator',
    ogDescription: 'Five ten-hour shifts, the ten hours of overtime they produce, and what peak-season mandatory overtime really costs.',
    description: 'Free warehouse overtime calculator: five 10-hour shifts, overtime after 40 hours, and the peak-season week calculated hour by hour.',
    eyebrow: 'Time cards · Warehouse',
    h1: 'Warehouse weeks: ten hours a day, and the fifth day',
    lede: 'A warehouse week is often four tens with a fifth day added in peak season. The premium is not in the long days — it is in the hours past forty, which is why the extra day costs an employer half again as much per hour as the schedule suggests.',
    presetLabel: '1.5× after 40 h a week, on five 10-hour shifts.',
    presetNote: 'The fifth shift is almost entirely overtime: only the first hours of Friday bring the week to forty.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '21.00',
    days: [
      ['07:00', '17:30', '30'],
      ['07:00', '17:30', '30'],
      ['07:00', '17:30', '30'],
      ['07:00', '17:30', '30'],
      ['07:00', '17:30', '30'],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'Under a weekly rule the ten-hour days are straight time until Friday afternoon crosses forty.',
    features: [
      'Five 10-hour shifts, overtime after 40 h a week',
      'The peak-season fifth day shown as overtime',
      'Unpaid break per shift, editable hourly rate',
      'Overtime premiums and productivity pay explained',
      'Night and weekend shifts recorded the same way',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Cost of the fifth day', v: '{{premium}}' }
    ],
    sections: [
      {
        id: 'five-tens',
        h2: 'Where the ten hours of overtime come from',
        paras: [
          'Five days from seven to half past five, with half an hour off, are ten hours each. That is {{totalHours}} in the week, and because the federal rule tests only the week, the first four days are straight time and Friday carries the premium: {{regularHours}} at the regular rate and {{otHours}} at 1.5×. At {{rate}} an hour the week is {{gross}}, of which {{premium}} is the premium.',
          'The number worth remembering is that last one. Adding the fifth day does not cost ten hours of pay; it costs fifteen hours of pay at the base rate. That is why peak-season schedules are expensive in a way the roster does not always show.'
        ]
      },
      {
        id: 'four-tens',
        h2: 'Four tens against five eights',
        paras: [
          'A four-day week of ten-hour shifts is 40 hours, no overtime, and three days off. The same 40 hours as five eights is also straight time. Neither schedule costs an employer a premium, which is why the four-ten pattern spread through distribution work: it gives the employee a longer weekend without adding to the wage bill.',
          'The pattern only becomes expensive when a fifth day is added, or when the shifts stretch past ten. A 4×10 schedule with a ten-and-a-half-hour day is 42 hours: two of those hours are overtime, and they are the ones at the end of the week.'
        ]
      },
      {
        id: 'state',
        h2: 'The states that change the fifth day',
        paras: [
          'California pays a daily premium after eight hours and double time after twelve, so a ten-hour day there is eight regular hours and two at 1.5× before the week is considered. Nevada does the same for staff paid under $18.00 an hour. Colorado and Alaska use a daily threshold of eight or twelve depending on the test applied, and Oregon adds a ten-hour daily rule only in manufacturing.',
          'In those states the fifth day is not where the overtime starts — it starts on Monday afternoon. The card’s preset is the weekly rule that covers most warehouses; if you are in California or Nevada, the time-card page for that state has the right preset.'
        ]
      },
      {
        id: 'productivity',
        h2: 'Productivity pay and off-the-clock work',
        paras: [
          'Some warehouses pay a base rate plus a productivity bonus per unit or per task. The bonus is part of the regular rate when it is not discretionary, which means overtime is calculated on the total divided by hours worked, not on the base rate alone. A picker on a $19 base with a $2 productivity average has a regular rate of $21 for overtime purposes.',
          'The more common problem is work that never reaches the clock: pre-shift stretching that the employer requires, a queue that keeps the crew after clock-out, or a supervisor who asks for five more minutes without recording them. Required work is hours worked. A card built from the real times is the record that makes the difference visible.'
        ],
        callout: {
          b: 'Attendance policies do not change hours.',
          text: 'A no-overtime policy, an attendance point system or a warning for unauthorised hours does not remove the obligation to pay for hours the employer knew about and accepted.'
        }
      },
      {
        id: 'breaks',
        h2: 'Breaks on a ten-hour shift',
        paras: [
          'Federal law does not require a meal break, but short breaks of five to twenty minutes must be paid, and a meal period of thirty minutes or more can be unpaid only if the employee is completely relieved of duty. Many warehouses run two paid rest breaks and one unpaid meal on a ten-hour shift; the card should deduct the meal and nothing else.',
          'State rules sometimes add more: California requires a second meal period after ten hours, and Washington requires a paid rest break for every four hours worked. Where a break is required and missed, the remedy is usually a premium payment, not an adjustment to the overtime calculation.'
        ]
      }
    ],
    faq: [
      {
        q: 'Is a ten-hour day overtime in a warehouse?',
        a: 'Not under federal law or in most states. The premium starts after forty hours in the week, so four tens are straight time and a fifth day is where the overtime appears. California, Nevada and a few other states add a daily test.'
      },
      {
        q: 'How much does an extra shift cost?',
        a: 'Ten hours at 1.5× is fifteen hours of base pay. In the example, the fifth day adds {{premium}} of premium on top of the ten hours it would cost at straight time.'
      },
      {
        q: 'Does a productivity bonus change overtime pay?',
        a: 'If the bonus is non-discretionary, it is part of the regular rate. Overtime is then calculated on total weekly earnings divided by hours worked, which is higher than the base rate.'
      },
      {
        q: 'Can my employer require overtime in peak season?',
        a: 'Most states allow mandatory overtime with the premium paid, subject to shift-length limits in a few. A policy against unauthorised overtime does not remove the obligation to pay for hours that were worked and accepted.'
      },
      {
        q: 'Is pre-shift stretching paid?',
        a: 'If it is required, it is working time and must be paid. A voluntary warm-up before clocking in is not, but a mandatory one is, and it counts toward the forty.'
      }
    ],
    assumptions: [
      'The federal 40-hour workweek is applied; no daily threshold is used.',
      'Hours are counted in the order worked, so Friday holds the overtime.',
      'The unpaid meal break is deducted per shift in whole minutes.',
      'Productivity bonuses and shift differentials are not added to the rate; the rate you type is used.',
      'State daily overtime rules are described, not applied.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Fair Labor Standards Act, 29 U.S.C. § 207 and the Department of Labor’s rules on hours worked and the regular rate (29 C.F.R. part 778); state daily rules from California Labor Code § 510 and Nevada NRS 608.018. Read 13 December 2026.',
    legalSubject: 'overtime law where you work'
  },
  {
    slug: 'restaurant-server-pay',
    label: 'Restaurant server',
    hint: 'Tipped wage, split shifts, side work',
    crumb: 'Server pay calculator',
    appName: 'Restaurant Server Pay Calculator',
    title: 'Server Pay Calculator — Tipped Hours, Overtime and Side Work',
    ogTitle: 'Server Pay Calculator',
    ogDescription: 'Six dinner shifts, the hours past forty, and how overtime works on a tipped wage before the tip credit is taken.',
    description: 'Free server pay calculator: tipped dinner shifts, hours past forty at 1.5× of the full rate, and the side work that counts as hours. Nothing uploaded.',
    eyebrow: 'Time cards · Restaurants',
    h1: 'Server hours: what the tip credit does to overtime',
    lede: 'A tipped wage makes overtime harder to check, not easier. The premium is calculated on the full regular rate before the tip credit is subtracted, so a server on a $12 cash wage can be owed overtime at a rate that looks nothing like $18.',
    presetLabel: '1.5× after 40 h a week, on six dinner shifts and one longer Saturday.',
    presetNote: 'The rate here is the cash wage, before tips; the article explains how the credit changes the overtime figure.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '12.00',
    days: [
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['11:00', '19:30', '30'],
      ['', '', '']
    ],
    tableNote: 'The week passes forty on Saturday; the last three hours are overtime.',
    features: [
      'Six dinner shifts with a 30-minute unpaid break',
      'Overtime after 40 h a week at 1.5× of the cash wage',
      'The tip credit and the full regular rate explained',
      'Side work and closing time counted as hours',
      'Split-shift and spread-of-hours pay noted',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Cash wages', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Tips', v: 'separate' }
    ],
    sections: [
      {
        id: 'hours',
        h2: 'The hours, before the tips',
        paras: [
          'Five shifts of seven hours and one of eight come to {{totalHours}} in the week. At the {{rate}} cash wage that is {{gross}} in wages, with {{regularHours}} straight and {{otHours}} at 1.5×. Tips are not in that figure and are not part of the overtime calculation when the employer takes a tip credit.',
          'The reason to keep the two apart is that they answer different questions. The card answers what the employer owes for the hours; the tips answer what the week was worth. A server who mixes them ends up comparing a good tip night with a bad overtime calculation.'
        ]
      },
      {
        id: 'tip-credit',
        h2: 'The tip credit and the overtime rate',
        paras: [
          'Under the federal act an employer may count up to $3.02 an hour of tips toward the minimum wage, and many states set their own credit or none at all. The overtime rate, though, is calculated on the regular rate before the credit is subtracted, and then the credit comes off. A server with a $12 cash wage whose tips bring the regular rate to $17 has overtime at 1.5 × $17, minus the credit — not 1.5 × $12.',
          'If the tips in a week do not bring the total to the minimum wage for every hour worked, the employer has to make up the difference. That top-up is wages, and it belongs in the week’s regular rate like any other pay.'
        ],
        callout: {
          b: 'Sub-minimum is not the overtime rate.',
          text: 'The tipped wage is a floor for cash wages, not a cap on the overtime calculation. Using it as the base understates the premium on every overtime hour.'
        }
      },
      {
        id: 'sidework',
        h2: 'Side work, closing and the clock',
        paras: [
          'Rolling cutlery, restocking, polishing glassware and the closing clean-down are hours worked when the employer requires them. So is the time spent waiting for a last table when the server is not free to leave. Many restaurants clock servers out at the last order and finish the side work off the clock; that is unpaid work, and it is the single most common underpayment in the industry.',
          'A short break is paid. A meal period of thirty minutes or more can be unpaid only if the server is fully relieved of duty; eating at the pass between tables is not a break. Where the employer deducts a meal that never happened, the card will show fewer hours than were worked, and the deduction is the thing to challenge.'
        ]
      },
      {
        id: 'state',
        h2: 'Where the state changes the figures',
        paras: [
          'New York adds spread-of-hours pay: in restaurants and all-year hotels, a workday whose spread — start to finish, including breaks — is longer than ten hours earns one extra hour at the minimum wage, whatever the server’s rate. A split shift triggers the same hour. It is not overtime and does not go into the regular rate.',
          'California and Nevada add daily overtime for lower-paid workers, and California also requires a second meal period on a shift over ten hours. Illinois and Minnesota set their own tipped-wage percentages and their own meal rules. The card’s weekly preset is the federal baseline; the state page for your state has the rest.'
        ]
      },
      {
        id: 'pools',
        h2: 'Tip pools and the manager who takes a share',
        paras: [
          'A tip pool may include employees who customarily receive tips; it may not include managers or supervisors, and an employer may not keep any part of the tips. Where the pool is invalid, the tip credit can fall away for the whole period, which changes the wages owed and the overtime rate with them.',
          'The card cannot see a pool. If you are in one, record your hours and your share separately: the hours are what the overtime is based on, and the share is what the employer must be able to account for.'
        ]
      }
    ],
    faq: [
      {
        q: 'Is overtime calculated on the tipped wage or the full wage?',
        a: 'On the full regular rate before the tip credit, then the credit is subtracted. At a $12 cash wage with tips that bring the total to $17, overtime is 1.5 × $17 minus the credit.'
      },
      {
        q: 'Do tips count toward the forty hours?',
        a: 'No. Hours are hours worked, not money earned. A 30-hour week with excellent tips has no overtime; a 45-hour week with poor tips has five hours of it.'
      },
      {
        q: 'Is side work after clock-out paid?',
        a: 'Yes, if the employer requires it. Required work is hours worked, whether or not the till is closed. Clocking out before finishing the side work is a common way for hours to disappear.'
      },
      {
        q: 'What is spread-of-hours pay?',
        a: 'In New York restaurants and all-year hotels, a day whose spread from start to finish exceeds ten hours earns one extra hour of pay at the minimum wage. It is separate from overtime and is owed regardless of the hourly rate.'
      },
      {
        q: 'Can a manager take a share of the tip pool?',
        a: 'No. Managers and supervisors may not share in a tip pool, and an employer may not keep tips. An invalid pool can remove the tip credit for the period, which changes the wage and the overtime rate.'
      }
    ],
    assumptions: [
      'The federal 40-hour week at 1.5× is applied; state daily rules are described but not applied.',
      'The rate entered is the cash wage before tips, not the tipped total.',
      'The 30-minute break is deducted from each shift and is assumed to have been taken.',
      'Tips, tip pools and tip credits are not calculated; the article explains how they change the overtime rate.',
      'Spread-of-hours and split-shift premiums are not included.',
      'The result is gross cash wages before tax and deductions.'
    ],
    sources: 'Fair Labor Standards Act, 29 U.S.C. § 203(m) (tip credit) and § 207 (overtime); Department of Labor tip rules; New York hospitality wage order, 12 NYCRR 146-1.6 (spread of hours); California Labor Code § 512 and § 226.7 on meal periods. Read 13 December 2026.',
    legalSubject: 'overtime and tip law where you work'
  },
  {
    slug: 'truck-driver-pay',
    label: 'Local truck driver',
    hint: 'Hourly local runs, DOT hour limits',
    crumb: 'Truck driver pay calculator',
    appName: 'Truck Driver Pay Calculator',
    title: 'Truck Driver Pay Calculator — Hourly Local Runs and Overtime',
    ogTitle: 'Truck Driver Pay Calculator',
    ogDescription: 'Hourly local driving, the fifty-hour week it produces, and the federal exemption that can take overtime away from interstate drivers.',
    description: 'Free truck driver pay calculator for hourly local and intrastate drivers: 50-hour weeks, overtime after 40, and the interstate exemption explained.',
    eyebrow: 'Time cards · Driving',
    h1: 'Truck driver hours: hourly, local, and the exemption',
    lede: 'A driver paid by the hour has a straightforward overtime question, unless the runs cross state lines under federal motor-carrier rules, where the exemption can remove the premium entirely. This card is for the local and intrastate driver whose week is paid by the hour.',
    presetLabel: '1.5× after 40 h a week, on five 9-hour runs and a Saturday morning.',
    presetNote: 'Duty time is not the same as driving time: the card records the paid hours, and the article explains which hours count.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '27.00',
    days: [
      ['05:00', '14:30', '30'],
      ['05:00', '14:30', '30'],
      ['05:00', '14:30', '30'],
      ['05:00', '14:30', '30'],
      ['05:00', '14:30', '30'],
      ['06:00', '11:30', '30'],
      ['', '', '']
    ],
    tableNote: 'The week passes forty on Friday; Saturday’s five hours are all overtime.',
    features: [
      'Five 9-hour runs plus a Saturday half day',
      'Overtime after 40 h a week at 1.5×',
      'Unpaid break per shift, editable hourly rate',
      'The motor-carrier exemption explained',
      'Duty time against driving time, briefly',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'DOT driving limit', v: '11 h a day' }
    ],
    sections: [
      {
        id: 'hourly',
        h2: 'An hourly driver is an hourly worker',
        paras: [
          'Five runs from five to half past two, with half an hour off, are nine hours each. Saturday morning adds five, so the week is {{totalHours}}: {{regularHours}} straight and {{otHours}} at 1.5×. At {{rate}} an hour the gross is {{gross}}, with {{premium}} of the total coming from the premium.',
          'Where the exemption does not apply, that is the whole calculation. It applies to drivers paid by the hour on local or intrastate runs, and to drivers whose pay system already provides an overtime equivalent even when the federal exemption does cover them.'
        ]
      },
      {
        id: 'exemption',
        h2: 'The exemption that can remove the premium',
        paras: [
          'Section 13(b)(1) of the federal act exempts employees whose hours are regulated by the Secretary of Transportation — in practice, drivers, driver’s helpers and loaders operating in interstate commerce. For those workers the federal overtime requirement does not apply, and the weekly premium in this card may not be owed at all.',
          'The exemption turns on the work, not the employer’s name: a driver who crosses a state line on a regular route is likely covered by it, while a driver who delivers only within one state may not be. Some states have their own overtime rules that reach further than the federal act, and some do not. If your runs are interstate, the card is a record of hours, not a claim.'
        ],
        callout: {
          b: 'Per-mile pay is a different system.',
          text: 'A driver paid per mile has no hourly figure for the card to multiply. Hours still matter for hours-of-service compliance, but the overtime question does not arise in the same form.'
        }
      },
      {
        id: 'duty',
        h2: 'Duty time, driving time and the paid hour',
        paras: [
          'A local driver’s paid day usually includes loading, waiting at a dock, fueling and the drive itself. Federal hours-of-service rules count all of that as on-duty time within a fourteen-hour window, with no more than eleven hours of driving after ten consecutive hours off. Those limits are safety rules; they are not the same as the paid hours on the card.',
          'The gap matters when a driver is paid for driving time only. Waiting at a dock for three hours is on-duty under the safety rules and may be unpaid under the pay scheme, which is lawful only if the arrangement meets minimum wage and overtime requirements on the hours actually worked. A record of both figures is the only way to see whether it does.'
        ]
      },
      {
        id: 'state',
        h2: 'State overtime rules worth checking',
        paras: [
          'California pays daily overtime for non-exempt drivers not covered by the federal exemption, and its meal and rest rules apply to drivers as they do to other employees. Alaska has a daily rule and a specific exemption for line-haul drivers on trips over a hundred road miles. Nevada exempts drivers for motor carriers and local delivery drivers paid on a trip-rate basis, which is narrower than it sounds.',
          'Where a state rule is more generous than the federal act, the driver gets the state rule when the state law reaches the employer. That is a question about coverage, not arithmetic, and it is worth asking before accepting a settlement of unpaid overtime.'
        ]
      },
      {
        id: 'record',
        h2: 'What a driver’s record should hold',
        paras: [
          'Electronic logging devices record duty status for safety compliance, not for pay. A driver paid hourly should keep a separate record of paid hours — start, finish, break — because the ELD’s on-duty time and the payroll’s paid time are not the same measure and are rarely reconciled.',
          'When the two disagree, the payroll record is the one that decides a wage claim, and the card is a way to build that record week by week rather than reconstructing it a year later. That is its real value here, more than the gross figure.'
        ]
      }
    ],
    faq: [
      {
        q: 'Do truck drivers get overtime?',
        a: 'An hourly driver on local or intrastate runs generally does. Drivers whose hours are regulated by the Department of Transportation in interstate commerce are exempt from the federal overtime requirement, though some state laws and some pay systems provide a premium anyway.'
      },
      {
        q: 'Does waiting at a dock count as hours worked?',
        a: 'Under hours-of-service rules it is on-duty time. For pay, it depends on the arrangement: if you are required to be there and cannot use the time freely, it is working time and must be paid at least the minimum wage, with overtime where the week passes the threshold.'
      },
      {
        q: 'How is per-mile pay different?',
        a: 'There is no hourly rate to multiply, so the overtime calculation in this card does not apply. Per-mile pay has to satisfy minimum wage for the hours worked, which is a separate calculation.'
      },
      {
        q: 'How many hours can I drive in a day?',
        a: 'Eleven hours of driving after ten consecutive hours off duty, within a fourteen-hour on-duty window, with a thirty-minute break required after eight hours of driving. Those are federal safety limits, not pay rules.'
      },
      {
        q: 'Can an employer average my hours over two weeks?',
        a: 'Not under the federal overtime rule, where each workweek stands alone. Hours-of-service rules do use a 60- or 70-hour limit over seven or eight days, but that is a safety limit, not an averaging of overtime.'
      }
    ],
    assumptions: [
      'The federal 40-hour week is applied and tested on its own.',
      'The driver is assumed to be paid by the hour on local or intrastate work.',
      'The 30-minute break is deducted per shift and is assumed unpaid.',
      'The motor-carrier exemption is described, not decided: coverage depends on the work performed.',
      'Duty time beyond the paid hours is not recorded by the card.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Fair Labor Standards Act, 29 U.S.C. § 213(b)(1) (motor-carrier exemption) and § 207 (overtime); Federal Motor Carrier Safety Administration hours-of-service rules, 49 C.F.R. part 395 (eleven-hour driving limit, fourteen-hour window, thirty-minute break); state provisions from California Labor Code § 510, Alaska Statutes 23.10.060(d)(15) and Nevada NRS 608.018. Read 13 December 2026.',
    legalSubject: 'overtime law where you drive'
  }
];
