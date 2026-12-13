/* Time-card long-tail pages — the rest of the states. */

const moreTitle = 'Other states and jobs';
const moreLede = 'The same card with the rule set that applies somewhere else.';
const parentLabel = 'The full time card calculator';

export const statePagesB = [
  {
    slug: 'illinois-overtime',
    label: 'Illinois',
    hint: 'Weekly 40 h, a day of rest, 20-minute meals',
    crumb: 'Illinois overtime calculator',
    appName: 'Illinois Overtime Calculator',
    title: 'Illinois Overtime Calculator — 40-Hour Week and One Day of Rest',
    ogTitle: 'Illinois Overtime Calculator',
    ogDescription: 'Time and a half after 40 hours a week, the One Day Rest in Seven Act, and the 20-minute meal rule.',
    description: 'Illinois overtime calculator: 1.5× after 40 hours a week, with the One Day Rest in Seven Act and meal-break rules explained. Free, nothing uploaded.',
    eyebrow: 'Time cards · Illinois',
    h1: 'Illinois overtime: a weekly test, and a day off',
    lede: 'Illinois pays time and a half after forty hours in a workweek and says nothing about a long day, except on public works. The state’s more distinctive rule is the one about the calendar: twenty-four consecutive hours of rest in every seven, and twenty minutes to eat on a long shift.',
    presetLabel: '1.5× after 40 h a week, on a 49-hour week of five nine-hour days and a short Saturday.',
    presetNote: 'No daily tier: Friday’s ninth hour is straight time and Saturday is where the premium starts.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '19.00',
    days: [
      ['08:00', '17:30', '30'],
      ['08:00', '17:30', '30'],
      ['08:00', '17:30', '30'],
      ['08:00', '17:30', '30'],
      ['08:00', '17:30', '30'],
      ['08:00', '12:00', ''],
      ['', '', '']
    ],
    tableNote: 'The week passes forty on Friday; Saturday’s four hours are all overtime.',
    features: [
      'Overtime after 40 hours in a workweek, at 1.5×',
      'Nine-hour days shown as straight time, as Illinois treats them',
      'Unpaid break per shift, editable hourly rate',
      'One Day Rest in Seven Act explained',
      'The 20-minute meal rule and its second break',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Days worked', v: '{{daysWorked}}' }
    ],
    sections: [
      {
        id: 'statute',
        h2: 'Forty hours, tested weekly',
        paras: [
          'The Illinois Minimum Wage Law requires one and a half times the regular rate for hours worked beyond forty in a workweek. There is no daily overtime for private employers: a ten-hour Tuesday is straight time as long as the week stays under forty. Public works contracts are the exception — on those, eight hours in a day is the line.',
          'The workweek is a fixed, recurring period of seven consecutive days chosen by the employer, and each week is tested separately. Illinois also does not let an employer pay compensatory time instead of the premium: hours over forty have to be paid in money at the time they are earned.'
        ]
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Five days from eight to half past five, with half an hour for lunch, are nine hours each: forty-five by Friday evening. Saturday morning adds four, so the week is {{totalHours}}, of which {{regularHours}} is straight time and {{otHours}} is overtime. At {{rate}} an hour the gross is {{gross}}, and {{premium}} of it comes from the premium alone.',
          'Friday’s ninth hour is worth checking on a payslip. An employer that pays daily overtime is paying more than Illinois requires — a contract or union term — and the card cannot know about it unless you switch to the daily rule. If the payslip shows a daily premium, the weekly figure here will look low by exactly those hours.'
        ]
      },
      {
        id: 'odrisa',
        h2: 'One day of rest, and twenty minutes to eat',
        paras: [
          'The One Day Rest in Seven Act gives most employees at least twenty-four consecutive hours of rest in every consecutive seven-day period, in addition to the daily rest between shifts. Work on a seventh day is possible under a permit from the Department of Labor, with the employee’s agreement and the overtime rate where the week passes forty hours.',
          'The same act sets meal periods: twenty minutes for a shift of seven and a half continuous hours or more, beginning no later than five hours into the shift, and another twenty minutes for every additional four and a half continuous hours. Reasonable restroom breaks are on top of that and do not count as the meal period. A union agreement that covers meal periods replaces the statutory rule.'
        ],
        callout: {
          b: 'The penalty is per day, per employee.',
          text: 'A missed meal period or a missing day of rest is a separate violation for each day it happens, which is why employers tend to police the break schedule more closely than the clock.'
        }
      },
      {
        id: 'rate',
        h2: 'What goes into the regular rate',
        paras: [
          'Commissions, production bonuses and shift differentials are part of the regular rate, so overtime is calculated on more than the hourly wage when those exist. For a salaried employee who is not exempt, the regular rate is the salary divided by the hours the salary is meant to cover, usually forty, and the premium is owed on top of the salary.',
          'Illinois reached a $15.00 minimum wage on 1 January 2025, with a lower cash wage permitted for tipped employees when the employer takes a tip credit and the tips make up the difference. Chicago and Cook County set higher figures of their own, so a wage that is compliant downstate can be short in the city.'
        ]
      },
      {
        id: 'exempt',
        h2: 'Exemptions and the salaried question',
        paras: [
          'Executive, administrative and professional employees who meet the salary and duties tests are exempt, as are outside salespeople and certain agricultural workers. A salary on its own proves nothing: the duties test decides, and Illinois has produced a steady stream of claims from assistant managers who were paid a salary and spent their days on the floor.',
          'If you are unsure, the card still tells you what the hours are worth at the rate you enter. It cannot decide the exemption, and no calculator can.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Illinois require overtime after eight hours in a day?',
        a: 'Not for private employers. The test is forty hours in a workweek. Daily overtime applies on public works contracts and where a union agreement or an employer policy provides it.'
      },
      {
        q: 'What is the One Day Rest in Seven Act?',
        a: 'It requires at least twenty-four consecutive hours of rest in every consecutive seven-day period for most employees, plus meal periods on long shifts. Work on a seventh day needs a departmental permit and the employee’s agreement.'
      },
      {
        q: 'How long a meal break does Illinois require?',
        a: 'Twenty minutes for a shift of seven and a half continuous hours, beginning no later than five hours in, and a second twenty minutes for every additional four and a half continuous hours. Restroom breaks are additional.'
      },
      {
        q: 'Can my employer give me time off instead of overtime pay?',
        a: 'No. Illinois does not allow compensatory time in lieu of the overtime premium for private employers. The hours over forty must be paid at 1.5× in the pay period they were worked.'
      },
      {
        q: 'Is a salaried assistant manager exempt?',
        a: 'Only if the duties test is met as well as the salary test. A salary alone does not make a job exempt, and floor work, scheduling and serving customers usually point the other way.'
      }
    ],
    assumptions: [
      'A 40-hour workweek is applied and tested on its own; no daily threshold is used.',
      'Hours are counted in the order worked, so Saturday is overtime rather than a slice of each day.',
      'The break is deducted per shift in whole minutes and is assumed to be the meal period.',
      'The One Day Rest in Seven Act and the meal-period rules are described, not enforced by the page.',
      'Bonuses, commissions and differentials are not folded into the regular rate.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Illinois Minimum Wage Law, 820 ILCS 105/4a (overtime) and 56 Ill. Adm. Code 210; One Day Rest in Seven Act, 820 ILCS 140/1–9, as amended by Public Acts 102-828 and 102-1012, with the Illinois Department of Labor’s ODRISA page. Read 13 December 2026 at labor.illinois.gov.',
    legalSubject: 'Illinois law'
  },
  {
    slug: 'nevada-overtime',
    label: 'Nevada',
    hint: 'Daily 8 h below $18 an hour, 4×10 allowed',
    crumb: 'Nevada overtime calculator',
    appName: 'Nevada Overtime Calculator',
    title: 'Nevada Overtime Calculator — The $18 Line and the 4×10 Day',
    ogTitle: 'Nevada Overtime Calculator',
    ogDescription: 'Nevada pays daily and weekly overtime to workers under $18 an hour, and weekly only above it. A 4×10 schedule is allowed by agreement.',
    description: 'Free Nevada overtime calculator: daily 8-hour and weekly 40-hour overtime for workers under $18 an hour, weekly only above it. 4×10 schedules explained.',
    eyebrow: 'Time cards · Nevada',
    h1: 'Nevada overtime: the $18 line',
    lede: 'Nevada is the rare state where the overtime rule depends on the wage. Below one and a half times the minimum wage — $18.00 an hour from July 2026 — a worker earns overtime for hours past eight in a day as well as past forty in a week. Above it, only the week counts.',
    presetLabel: '1.5× after 8 h a day or 40 h a week, on a week with a 10-hour Friday and a short Saturday.',
    presetNote: 'This is the rule for a worker paid under $18.00 an hour; above that line the daily tier drops away.',
    rule: { otRule: 'both', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '16.00',
    days: [
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '18:30', '30'],
      ['08:00', '12:00', ''],
      ['', '', '']
    ],
    tableNote: 'After 8 h in a day, and after 40 h in a week: the two tests overlap and no hour is counted twice.',
    features: [
      'Daily overtime after 8 h for workers under $18.00 an hour',
      'Weekly overtime after 40 h for everyone',
      'The 4×10 schedule and how it changes the daily test',
      'A floating workday, as Nevada defines it',
      'Unpaid break per shift, editable rate',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Minimum wage', v: '$12.00 from 1 Jul 2026' }
    ],
    sections: [
      {
        id: 'two-tiers',
        h2: 'One statute, two thresholds',
        paras: [
          'NRS 608.018 pays one and a half times the regular rate to an employee paid less than one and a half times the minimum wage for hours past forty in a scheduled week or past eight in a workday. Once the wage reaches that line, only the forty-hour week earns a premium. With the state minimum at $12.00 from 1 July 2026, the dividing wage is $18.00 an hour.',
          'That makes a Nevada card depend on something a payslip shows plainly and a wage calculator often ignores: the rate. The preset here is the under-$18 version. If your rate is at or above $18.00, the daily tier does not apply to you, and a day of ten hours is straight time until the week passes forty.'
        ]
      },
      {
        id: 'workday',
        h2: 'A workday that starts when you do',
        paras: [
          'Nevada defines the workday as a period of twenty-four consecutive hours beginning when the employee begins work — not at a fixed hour chosen by the employer, as California and Colorado do. A shift that starts at 6 a.m. on Monday therefore has a workday that runs to 6 a.m. on Tuesday, and a late-night shift can be counted differently from the same hours a day earlier.',
          'The scheduled week of work is seven consecutive 24-hour periods, and it can begin on any day and hour. If an employer has a genuine 4×10 schedule, four ten-hour days by mutual agreement, the daily test is met by those four days and the deviations from them are where overtime accrues.'
        ],
        callout: {
          b: '4×10 is in the statute.',
          text: 'Nevada is one of the few states that writes the four-ten schedule into the overtime section: a scheduled ten-hour day over four calendar days of a week is allowed by mutual agreement, and hours beyond the scheduled day or beyond forty in the week are paid at 1.5×.'
        }
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Four eight-hour days and a ten-hour Friday come to 42 hours by Friday, and Saturday morning adds four more: {{totalHours}} in all. The daily test turns Friday’s last two hours into overtime; the weekly test then turns Saturday’s four hours into overtime as well, because the week has passed forty. The result is {{regularHours}} straight, {{otHours}} at 1.5×, and {{gross}} at {{rate}} an hour, with {{premium}} of premium.',
          'On a mutual 4×10 schedule the same 42 hours would be arranged as four tens and a two-hour Friday, and the daily premium would disappear — the schedule, not the total, decides that part.'
        ]
      },
      {
        id: 'exemptions',
        h2: 'Who is outside the section',
        paras: [
          'The statute exempts executive, administrative and professional employees, employees of businesses with gross sales under $250,000 a year, agricultural workers, outside buyers, taxicab and limousine drivers, railroad and air carrier employees, and drivers and mechanics for motor carriers subject to federal law. Commission-paid retail and service employees above one and a half times the minimum wage, earning most of their pay from commission, are also outside it.',
          'An employer cannot solve a wage problem by labelling a worker exempt. The Office of the Labor Commissioner enforces the section, and a claim that a rate was misstated — a worker really paid $17.50 described as salaried — is the kind of thing it hears regularly.'
        ]
      },
      {
        id: 'daily-record',
        h2: 'Keeping a daily record',
        paras: [
          'Because the daily test depends on when the workday began and on the rate, a Nevada card is worth more than most: it shows each day’s start and end, not just a weekly total. If a dispute arises about whether Tuesday was eight hours or nine, only a record made at the time settles it.',
          'Nevada also requires overtime to be paid at the time wages are due for the period, and an employer may not substitute time off for the premium without the employee’s agreement in the cases the statute allows. Paid time off does not count toward the forty.'
        ]
      }
    ],
    faq: [
      {
        q: 'Who gets daily overtime in Nevada?',
        a: 'Employees paid less than one and a half times the state minimum wage — below $18.00 an hour from 1 July 2026 — earn 1.5× for hours past eight in a workday as well as past forty in a week. At or above that rate only the weekly test applies.'
      },
      {
        q: 'Is a four-day, ten-hour schedule allowed?',
        a: 'Yes, by mutual agreement. NRS 608.018 allows a scheduled ten-hour day over four days of a week, with overtime for hours beyond the scheduled day or beyond forty in the week.'
      },
      {
        q: 'When does a Nevada workday begin?',
        a: 'When the employee begins work, for a period of twenty-four consecutive hours. Unlike states with a fixed workday, Nevada’s moves with the shift start.'
      },
      {
        q: 'Can my employer average two weeks?',
        a: 'No. Overtime is calculated on the scheduled week of work, which is a fixed recurring period of seven consecutive days.'
      },
      {
        q: 'Do tips count toward the $18.00 line?',
        a: 'The test is the regular wage rate paid by the employer. Tips are not part of it, so a tipped worker on a low cash wage can be under the line and owed daily overtime even when total earnings are higher.'
      }
    ],
    assumptions: [
      'The under-$18.00 rule is applied: daily 8 h and weekly 40 h, with no hour counted twice.',
      'If your rate is $18.00 or more, only the weekly test applies; the daily column would then be straight time.',
      'The workday is assumed to begin at the clock-in time each day.',
      'A mutual 4×10 schedule is described but not modelled; the card uses the eight-hour daily threshold.',
      'The break is deducted per shift in whole minutes.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Nevada Revised Statutes 608.0123 (week of work), 608.0126 (workday) and 608.018 (overtime), with the Office of the Labor Commissioner’s 2026 daily overtime bulletin ($12.00 minimum wage and $18.00 threshold from 1 July 2026). Read 13 December 2026 at labor.nv.gov.',
    legalSubject: 'Nevada law'
  },
  {
    slug: 'alaska-overtime',
    label: 'Alaska',
    hint: 'Eight a day and forty a week, without double counting',
    crumb: 'Alaska overtime calculator',
    appName: 'Alaska Overtime Calculator',
    title: 'Alaska Overtime Calculator — Eight a Day and Forty a Week',
    ogTitle: 'Alaska Overtime Calculator',
    ogDescription: 'Alaska pays 1.5× after eight hours a day and after forty a week, with daily overtime kept out of the weekly count.',
    description: 'Free Alaska overtime calculator: 1.5× after 8 hours a day and 40 a week, with the offset that keeps a long day from counting twice. Enter clock times for pay.',
    eyebrow: 'Time cards · Alaska',
    h1: 'Alaska overtime: eight a day, forty a week',
    lede: 'Alaska pays time and a half for hours past eight in a day and for hours past forty in a week — and it is careful about the overlap. Hours already paid at the daily rate are taken out of the weekly count, so a long day is never paid twice.',
    presetLabel: '1.5× after 8 h a day and after 40 h a week, with daily overtime excluded from the weekly count.',
    presetNote: 'Four ten-hour days put eight hours into overtime; Saturday’s six hours then stay straight, because the week is only at 38.',
    rule: { otRule: 'both', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '28.00',
    days: [
      ['07:00', '18:00', '60'],
      ['07:00', '18:00', '60'],
      ['07:00', '18:00', '60'],
      ['07:00', '18:00', '60'],
      ['', '', ''],
      ['08:00', '14:00', ''],
      ['', '', '']
    ],
    tableNote: 'Straight time is what remains after the daily premium: 46 hours worked, 38 of them at the regular rate.',
    features: [
      'Overtime after 8 h a day and after 40 h a week, at 1.5×',
      'Daily overtime excluded from the weekly count, so no hour is paid twice',
      'Four ten-hour days and a short Saturday shown day by day',
      'Unpaid break per shift, editable rate',
      'The small-employer and hospital exemptions noted',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Same hours straight', v: '{{straight}}' }
    ],
    sections: [
      {
        id: 'statute',
        h2: 'The offset is the whole rule',
        paras: [
          'Alaska Statute 23.10.060 prohibits employment beyond forty hours in a workweek or eight hours in a day without overtime at one and a half times the regular rate. The section then says something that most states leave ambiguous: in deciding whether forty hours were worked, the hours already paid at the daily overtime rate are not counted.',
          'In practice that means a ten-hour Monday is eight straight hours and two at 1.5×, and the week’s straight-time count is eight, not ten. A worker who does four tens and a six-hour Saturday has worked 46 hours but is owed overtime only for the eight hours past eight in the four long days. The Saturday hours are straight time because the straight count is still at 38.'
        ],
        callout: {
          b: 'Not double, and not added either.',
          text: 'The offset cuts both ways: it prevents the same hour being paid twice, and it means a Saturday shift can be straight time in a week that already contains daily overtime.'
        }
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Four shifts from seven to six with an hour off are ten hours each; Saturday adds six. The card reads {{totalHours}} worked, {{regularHours}} of straight time and {{otHours}} of overtime at 1.5×. At {{rate}} an hour the week is {{gross}}, against {{straight}} for the same hours at straight time, so the premium is {{premium}}.',
          'A payroll system that counts the ten-hour days toward forty would pay Saturday at 1.5× and overstate the week; one that pays the daily premium and forgets the offset for the four extra hours would double-pay them. Both mistakes appear on real payslips, which is why the two columns on this card are worth reading separately.'
        ]
      },
      {
        id: 'who',
        h2: 'Small employers, hospitals and flexible plans',
        paras: [
          'The overtime section does not apply to an employer with fewer than four employees in the regular course of business, to hospital employees providing medical services, to seamen, agricultural workers, or to a set of small seasonal and newspaper employers the statute names. A voluntary flexible work hour plan, filed with the department, can set a forty-hour week with ten-hour days; hours beyond that plan are still overtime.',
          'Alaska does not allow compensatory time in place of overtime pay for private employers: the premium has to appear on the paystub. Salaried status is not an exemption either, unless the duties test for executive, administrative or professional work is met.',
          'The state minimum wage rose to $13.00 in July 2025 and is scheduled to reach $15.00 by 2027, adjusted annually in between. The overtime premium is 1.5× the regular rate, whatever the minimum is.'
        ]
      },
      {
        id: 'record',
        h2: 'A record that separates the two counts',
        paras: [
          'Because Alaska’s weekly count excludes daily overtime hours, a Nevada-style total of hours worked is not enough to check a payslip. What you need is each day’s hours and the split between the first eight and the rest. That is exactly what the card shows, and it is why the daily row and the summary can differ in a way that looks wrong at first glance.',
          'Keep the record for the period a claim would cover. Alaska’s wage and hour section is enforced by the Department of Labor and Workforce Development, and an employee who cannot show which hours were worked has little to take to it.'
        ]
      },
      {
        id: 'breaks',
        h2: 'Breaks and the eight-hour count',
        paras: [
          'Alaska requires a thirty-minute meal break for a shift of six hours or more, and short breaks count as hours worked. The meal break is what turns a seven-to-six shift into ten hours rather than eleven, and on a card it is the difference between two hours of overtime and three.',
          'A break the employee was not actually relieved of is working time. In Alaska, as everywhere, an unpaid break that did not happen should not be deducted — the card takes what you tell it, and a wrong figure there is the most common source of a short payslip.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Alaska pay overtime after eight hours in a day?',
        a: 'Yes, and also after forty hours in a week. Hours paid at the daily rate are then left out of the weekly count, so the same hour is not paid twice.'
      },
      {
        q: 'Why is my Saturday straight time in a week with a ten-hour Monday?',
        a: 'Because the weekly count in Alaska excludes the hours already paid as daily overtime. Four ten-hour days put eight hours into overtime and leave the straight count at 32, so six hours on Saturday bring it to 38, under the forty-hour line.'
      },
      {
        q: 'Does a small employer have to pay overtime?',
        a: 'An employer with fewer than four employees in the regular course of business is outside the overtime section. Other exemptions cover hospitals providing medical services, agriculture, seamen and a few named seasonal employers.'
      },
      {
        q: 'Can I take time off instead of overtime pay?',
        a: 'Not for a private employer in Alaska. Overtime must be paid as wages and shown on the paystub; compensatory time is not a lawful substitute.'
      },
      {
        q: 'How long a break does Alaska require?',
        a: 'Thirty minutes for a shift of six hours or more, which may be unpaid, plus short paid breaks. The meal break is deducted from the shift, so it changes the daily total and therefore the overtime.'
      }
    ],
    assumptions: [
      'The daily 8-hour and weekly 40-hour tests are applied, with daily overtime hours excluded from the weekly count.',
      'A workweek begins on Monday in the card; the statute lets the employer choose, so check the payslip if the boundary matters.',
      'The unpaid meal break is deducted per shift in whole minutes.',
      'The fewer-than-four-employees exemption and the hospital exemption are described, not applied.',
      'No double-time tier exists in Alaska, and none is applied.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Alaska Statutes 23.10.050–23.10.150, in particular 23.10.060 (payment for overtime and the weekly offset), with the Alaska Department of Labor and Workforce Development wage and hour pages and overtime FAQ. Read 13 December 2026 at labor.alaska.gov.',
    legalSubject: 'Alaska law'
  },
  {
    slug: 'oregon-overtime',
    label: 'Oregon',
    hint: 'Weekly 40 h, ten a day in manufacturing',
    crumb: 'Oregon overtime calculator',
    appName: 'Oregon Overtime Calculator',
    title: 'Oregon Overtime Calculator — 40-Hour Week and Manufacturing',
    ogTitle: 'Oregon Overtime Calculator',
    ogDescription: 'Oregon pays 1.5× after 40 hours a week, and after 10 hours a day in manufacturing. The daily rule and its limits explained.',
    description: 'Oregon overtime calculator: 1.5× after 40 hours a week, with the manufacturing 10-hour daily rule and hour limits explained. Free, nothing uploaded.',
    eyebrow: 'Time cards · Oregon',
    h1: 'Oregon overtime: the week, and manufacturing’s day',
    lede: 'Most Oregon workers earn overtime only after forty hours in a week. Inside a mill, factory or cannery there is a second test — ten hours in a day — and a cap on how long a shift can run at all.',
    presetLabel: '1.5× after 40 h a week, the general Oregon rule, on a 45-hour week of five nine-hour days.',
    presetNote: 'In manufacturing, switch the daily threshold to 10 and use both tests; the difference is described below.',
    rule: { otRule: 'weekly', dailyThreshold: 10, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '22.00',
    days: [
      ['07:00', '16:30', '30'],
      ['07:00', '16:30', '30'],
      ['07:00', '16:30', '30'],
      ['07:00', '16:30', '30'],
      ['07:00', '16:30', '30'],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'Under the general rule the week passes forty on Friday morning; the last five hours are overtime.',
    features: [
      'Overtime after 40 hours a week, at 1.5×',
      'Nine-hour days shown as straight time under the general rule',
      'The manufacturing 10-hour daily rule explained',
      'Thirteen-hour and fifty-five-hour limits for manufacturing',
      'Unpaid break per shift, editable rate',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Manufacturing daily line', v: '10 hours' }
    ],
    sections: [
      {
        id: 'general',
        h2: 'The general rule is weekly',
        paras: [
          'ORS 653.261 and the rules under it require one and a half times the regular rate for hours worked beyond forty in a workweek. There is no daily overtime outside a list of industries, and BOLI says so plainly: a worker who puts in twenty-four hours in one day is owed no daily premium if the week stays at forty.',
          'The workweek is a fixed period of 168 hours, seven consecutive 24-hour periods, and it can begin on any day and hour. Each week is tested separately. Oregon also requires a meal period of at least thirty minutes for a shift of six hours or more in most industries, and rest breaks of ten minutes for every four hours, both of which matter because they change the hours on the card.'
        ]
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Five days from seven to half past four, with half an hour off, are nine hours each: {{totalHours}} by Friday. Under the general rule {{regularHours}} is straight and {{otHours}} is overtime, worth {{gross}} at {{rate}} an hour, with {{premium}} of premium.',
          'Had those hours been worked in a manufacturing establishment, the tenth hour of each day would not have been reached, so the daily test would add nothing and the answer would be identical. A ten-and-a-half-hour day would change it: the half hour past ten becomes overtime the moment it happens, whatever the weekly total.'
        ]
      },
      {
        id: 'manufacturing',
        h2: 'Manufacturing: ten a day, and a ceiling',
        paras: [
          'Employees of mills, factories and manufacturing establishments earn overtime after ten hours in a day as well as after forty in a week, and the employer must pay the greater of the two calculations rather than both. Canneries, driers and packing plants work the same way. It is the only broad daily overtime rule in the state.',
          'The same rules cap the day at thirteen hours in a manufacturing establishment and the week at fifty-five, or sixty with the employee’s written consent. Perishable-product processors can apply for an undue-hardship period with higher limits and written consent. A bakery or tortilla factory cannot impose mandatory overtime without five days’ notice of the shift.'
        ],
        callout: {
          b: 'Two calculations, not two payments.',
          text: 'When a manufacturing week has both daily and weekly overtime, the employer works out both figures and pays the larger. The card’s daily-rule preset does the same thing, which is why the overtime hours do not simply add up.'
        }
      },
      {
        id: 'rate',
        h2: 'The regular rate and the industries outside',
        paras: [
          'Overtime is based on the regular rate, which includes commissions, production bonuses and shift differentials, divided by the hours worked. A piece-rate worker’s regular rate is total piece earnings in the week divided by hours, and overtime is the premium on that figure.',
          'Government agencies, public works projects, hospitals and some agricultural employers have their own schedules under the statute and the bureau’s rules. Nurses in acute care hospitals under a collective agreement that sets meal and rest periods are outside the rule on breaks, though not on overtime.'
        ]
      },
      {
        id: 'closing',
        h2: 'What to do with a payslip that disagrees',
        paras: [
          'Check three things in order: the workweek boundary, the hours recorded against your own, and the rate the premium was applied to. Oregon’s weekly test means a single missed clock-out can move five hours in or out of overtime, so the hours matter more than the arithmetic.',
          'If the employer is in manufacturing and the payslip shows no daily overtime on a day over ten hours, the daily rule is the likely gap. The card can be switched to the daily threshold by entering it as the daily rule in the full calculator, and the two figures compared side by side.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Oregon require daily overtime?',
        a: 'Only in manufacturing establishments, canneries, driers and packing plants, and on some public works and hospital schedules. For most employers the test is forty hours in the workweek.'
      },
      {
        q: 'How long can a manufacturing shift be in Oregon?',
        a: 'Thirteen hours in a twenty-four-hour period, with at least ten hours of rest after a shift of eight hours or more. The week is capped at fifty-five hours, or sixty with the employee’s written consent, subject to the perishable-product provisions.'
      },
      {
        q: 'Is a ten-hour day overtime in an office?',
        a: 'No. A ten-hour day in an office is straight time unless the week passes forty hours. The daily threshold is specific to manufacturing and the other listed industries.'
      },
      {
        q: 'How are daily and weekly overtime combined in manufacturing?',
        a: 'The employer calculates both and pays the greater. The same hour is not paid twice, which is why a fifty-hour manufacturing week with two ten-and-a-half-hour days does not simply add the daily premium on top of ten weekly hours.'
      },
      {
        q: 'Are breaks paid in Oregon?',
        a: 'Rest breaks of ten minutes for every four hours are paid. A meal period of at least thirty minutes, required on shifts of six hours or more in most industries, may be unpaid when the employee is relieved of all duty.'
      }
    ],
    assumptions: [
      'The general weekly 40-hour rule is applied; the manufacturing daily rule is described and can be reached by changing the threshold.',
      'Hours are counted in the order worked, so Friday is where the week crosses forty.',
      'The unpaid meal break is deducted per shift in whole minutes.',
      'Daily and weekly overtime are not added together; only one rule is active in the card at a time.',
      'Public works, hospital and agricultural schedules are not modelled.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'ORS 653.261 (minimum employment conditions and overtime), ORS 652.020 and OAR 839-001-0100 to -0160 (manufacturing hours and daily overtime), ORS 653.265 (canneries), with the Bureau of Labor and Industries pages on overtime and on manufacturing and canneries. Read 13 December 2026 at oregon.gov/boli.',
    legalSubject: 'Oregon law'
  },
  {
    slug: 'minnesota-overtime',
    label: 'Minnesota',
    hint: '48 hours by state law, 40 by federal',
    crumb: 'Minnesota overtime calculator',
    appName: 'Minnesota Overtime Calculator',
    title: 'Minnesota Overtime Calculator — 48 Hours State, 40 Federal',
    ogTitle: 'Minnesota Overtime Calculator',
    ogDescription: 'Minnesota state law says 48 hours, federal law says 40, and most employers are covered by federal. Work out which applies to you.',
    description: 'Free Minnesota overtime calculator: state law pays 1.5× after 48 hours, federal law after 40. Work out the hours both ways and see the difference.',
    eyebrow: 'Time cards · Minnesota',
    h1: 'Minnesota overtime: which forty-eight?',
    lede: 'Minnesota’s own statute sets the overtime line at forty-eight hours in a week. Federal law sets it at forty, and most employers are covered by federal law. The gap between the two is the most useful thing to know about overtime in this state.',
    presetLabel: '1.5× after 40 h a week — the federal line that covers most Minnesota employers — on a 50-hour week.',
    presetNote: 'Switch the threshold to 48 in the full calculator to see the state-law figure: two hours of overtime instead of ten.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '26.00',
    days: [
      ['06:00', '17:00', '60'],
      ['06:00', '17:00', '60'],
      ['06:00', '17:00', '60'],
      ['06:00', '17:00', '60'],
      ['06:00', '17:00', '60'],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'Five ten-hour days: the last two hours of Friday are overtime under the federal line, and none would be under the state’s 48.',
    features: [
      'Overtime after 40 hours a week, at 1.5×',
      'The state’s 48-hour line explained alongside it',
      'Five ten-hour days shown day by day',
      'The health care 14-day option described',
      'Unpaid break per shift, editable rate',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'At the state line', v: '2 h, not 10 h' },
      { k: 'Premium', v: '{{premium}}' }
    ],
    sections: [
      {
        id: 'two-lines',
        h2: 'Two statutes, two numbers',
        paras: [
          'Minnesota Statutes 177.25 requires one and a half times the regular rate for hours worked beyond forty-eight in a workweek. The federal Fair Labor Standards Act requires the same premium beyond forty, and it covers employers with gross sales over $500,000, employers producing goods for interstate commerce, hospitals, nursing homes, care agencies and schools. In practice that is most of the state’s workforce.',
          'Where both apply, the employee gets the federal answer, because the more generous rule governs. The state’s forty-eight-hour line still matters for a genuinely local employer under the federal sales threshold — a small shop, a farm supplier, a local service business — and it is the figure on the state’s own poster.'
        ],
        callout: {
          b: 'One number to remember.',
          text: 'Unless you work for a small, purely local employer, assume forty. The card is preset at forty for that reason; change the threshold to 48 only when you know the employer is outside federal coverage.'
        }
      },
      {
        id: 'example',
        h2: 'The example week, both ways',
        paras: [
          'Five ten-hour days make {{totalHours}}. At the federal line, {{regularHours}} is straight and {{otHours}} is overtime, worth {{gross}} at {{rate}} an hour, with {{premium}} of premium. At the state’s forty-eight-hour line the same week has two hours of overtime instead of ten, and the gross falls by eight hours of premium.',
          'A single clock time moves that boundary. The card counts the hours in the order worked, so Friday afternoon holds whatever overtime exists — which is exactly where an argument about a missed punch usually starts.'
        ]
      },
      {
        id: 'healthcare',
        h2: 'The health care fourteen-day option',
        paras: [
          'A health care facility may agree with an employee, before the work is done, to use a fourteen-day work period instead of a seven-day week for overtime. In that arrangement overtime is owed for hours beyond eight in a workday and beyond eighty in the fourteen days. It is a genuine alternative for hospital and nursing-home schedules, and it changes the arithmetic completely.',
          'Minnesota’s rule also excludes holiday pay, vacation pay and sick leave from the hours counted toward overtime. A week of forty hours plus eight hours of holiday pay is forty hours, not forty-eight, and that remains true whether the threshold is forty or forty-eight.'
        ]
      },
      {
        id: 'salary',
        h2: 'Salary, comp time and the exemptions',
        paras: [
          'Executive, administrative and professional employees who meet the salary and duties tests are exempt, as are some agricultural workers, certain commissioned vehicle salespeople, and air carrier employees trading shifts under an agreement. A salary is not an exemption by itself: overtime is owed unless the duties test is met.',
          'Minnesota allows public employers to grant time off at time and a half in place of the premium. Private employers do not have that option; the premium has to be paid, and it cannot be averaged away across a fortnight.'
        ]
      },
      {
        id: 'breaks',
        h2: 'Breaks on a ten-hour day',
        paras: [
          'Minnesota requires a meal period of at least thirty minutes for a shift of eight hours or more, and it may be unpaid if the employee is free from duty. Short rest breaks are counted as hours worked. On a ten-hour shift that means the card should deduct the meal and nothing else.',
          'The state’s nursing-mothers statute and the break rules for certain occupations add requirements in specific workplaces, but none of them change the overtime arithmetic: the hours on the card, at the regular rate, above the line that applies.'
        ]
      }
    ],
    faq: [
      {
        q: 'Is overtime after 40 or 48 hours in Minnesota?',
        a: 'State law says 48, federal law says 40, and federal coverage reaches most employers with more than $500,000 in sales, hospitals, schools and anyone producing goods for interstate commerce. Where both apply the federal forty governs.'
      },
      {
        q: 'Can a hospital use a fourteen-day period?',
        a: 'Yes. A health care facility and an employee can agree, before the work, to a fourteen-day period for overtime, with the premium owed after eight hours in a day and eighty hours in the fourteen days.'
      },
      {
        q: 'Do holiday and vacation hours count toward the threshold?',
        a: 'No. Overtime in Minnesota is based on hours actually worked, so paid leave does not push a week over the line.'
      },
      {
        q: 'Can my employer give comp time instead of overtime?',
        a: 'Public employers may grant time off at time and a half in place of the premium. Private employers must pay the premium; time off is not a substitute.'
      },
      {
        q: 'How long a break is required on a long shift?',
        a: 'A thirty-minute meal period for a shift of eight hours or more, which may be unpaid when the employee is relieved of all duty, plus short paid rest breaks.'
      }
    ],
    assumptions: [
      'The federal 40-hour line is applied, as it covers most Minnesota employers.',
      'The state 48-hour line and the health care fourteen-day period are described but not automated.',
      'Hours are counted in the order worked; each week is tested separately.',
      'The unpaid meal break is deducted per shift in whole minutes.',
      'Paid leave, holidays and sick time are not counted as hours worked.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Minnesota Statutes 177.25 (overtime, including the 48-hour line and the health care fourteen-day provision) and the Minnesota Department of Labor and Industry pages on overtime and on wages and overtime FAQs. Federal coverage from the Fair Labor Standards Act, 29 U.S.C. § 207. Read 13 December 2026 at dli.mn.gov.',
    legalSubject: 'Minnesota or federal law'
  },
  {
    slug: 'pennsylvania-overtime',
    label: 'Pennsylvania',
    hint: 'Weekly 40 h, no daily tier, salaried at 40',
    crumb: 'Pennsylvania overtime calculator',
    appName: 'Pennsylvania Overtime Calculator',
    title: 'Pennsylvania Overtime Calculator — 40-Hour Week',
    ogTitle: 'Pennsylvania Overtime Calculator',
    ogDescription: 'Pennsylvania pays 1.5× after 40 hours a week and has no daily overtime. Salaried non-exempt pay and the regular rate explained.',
    description: 'Pennsylvania overtime calculator: 1.5× after 40 hours a week, no daily threshold, with the salaried forty-hour rule explained. Free, nothing uploaded.',
    eyebrow: 'Time cards · Pennsylvania',
    h1: 'Pennsylvania overtime: forty hours, no daily tier',
    lede: 'Pennsylvania’s Minimum Wage Act asks one question about overtime: did the week pass forty hours? A long day earns nothing extra by itself, and a salaried employee who is not exempt is paid the premium on top of the salary.',
    presetLabel: '1.5× after 40 h a week, on a 44-hour week with a four-hour Saturday morning.',
    presetNote: 'No daily tier: the week passes forty on Friday, and Saturday is entirely premium.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '21.00',
    days: [
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '12:00', ''],
      ['', '', '']
    ],
    tableNote: 'The week passes forty on Friday; Saturday’s four hours are overtime.',
    features: [
      'Overtime after 40 hours in a workweek, at 1.5×',
      'No daily threshold, so a nine-hour Friday is straight time',
      'Salaried non-exempt staff calculated on forty hours',
      'Commissions and bonuses in the regular rate explained',
      'Unpaid break per shift, editable rate',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Same hours straight', v: '{{straight}}' }
    ],
    sections: [
      {
        id: 'statute',
        h2: 'One test, on the workweek',
        paras: [
          'The Pennsylvania Minimum Wage Act and its regulations require one and a half times the regular rate for hours worked beyond forty in a workweek. The regulation says it once, without a daily proviso: the workweek is seven consecutive days beginning on whatever day the employer picks, and overtime is compensated on a workweek basis regardless of whether the employee is paid hourly, weekly, monthly or by the piece.',
          'That means a ten-hour Monday is straight time, a twelve-hour Friday is straight time, and a four-hour Saturday can be entirely overtime. The shape of the days is invisible to the calculation, and comp time cannot be used to offset overtime hours in a later week.'
        ]
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Five eight-hour days come to exactly forty hours; Saturday morning adds four more. The week is {{totalHours}}: {{regularHours}} straight and {{otHours}} at 1.5×. At {{rate}} an hour the gross is {{gross}}, with {{premium}} of premium, against {{straight}} for the same hours at straight time.',
          'A long day is not overtime by itself — a nine-hour Friday in a week that ends at thirty-nine hours is all straight time — but the ninth hour of a Friday that carries the week past forty is overtime like any other. The distinction is the week, not the day, and it is why a payslip can show a premium on a short Saturday and none on a long Tuesday.'
        ]
      },
      {
        id: 'salary',
        h2: 'The salaried employee who is not exempt',
        paras: [
          'Pennsylvania regulations set the regular rate for a salaried employee who is not exempt at the salary divided by forty hours. That figure is the rate the overtime premium is paid on, and the premium is added to the salary rather than taken out of it. A salary of $900 a week is a regular rate of $22.50, and a 45-hour week adds five hours at $33.75.',
          'A salary is a way of paying, not an exemption. The executive, administrative, professional and outside sales exemptions still require the duties test, and Pennsylvania has enforced the rule against employers who treated a title as proof.'
        ]
      },
      {
        id: 'rate',
        h2: 'Commissions, bonuses and the regular rate',
        paras: [
          'The regular rate includes commissions, production bonuses, shift differentials and the reasonable value of lodging or meals supplied as pay. It excludes gifts, expense reimbursements, vacation and holiday pay, and premium pay for hours already over eight in a day or over the weekly limit — the regulation lists the exclusions in detail, which matters to anyone paid on commission in a retail or service job.',
          'A retail or service employee earning more than half their pay from commissions, at a regular rate above one and a half times the minimum wage, is outside the forty-hour rule — an exception that is narrower than it sounds and is often claimed more broadly than the regulation supports.'
        ]
      },
      {
        id: 'breaks',
        h2: 'Breaks and the hours that count',
        paras: [
          'Pennsylvania has no general statutory meal-break requirement for adults, though its child labour rules and some industry regulations do. Breaks of five to twenty minutes that the employer allows are working time under federal and state practice; a longer meal period may be unpaid when the employee is relieved of duty.',
          'Short breaks therefore belong in the total, and an unpaid meal that was not taken should not be deducted. On this card, the break column is the only place that judgement enters.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Pennsylvania have daily overtime?',
        a: 'No general daily overtime. The test is forty hours in the workweek. Some public works contracts and union agreements provide daily premiums, and those come from the contract, not the statute.'
      },
      {
        q: 'How is overtime calculated for a salaried employee?',
        a: 'For a non-exempt salaried employee the regular rate is the weekly salary divided by forty, and the premium for hours over forty is added on top of the salary at 1.5× that rate.'
      },
      {
        q: 'Are commissions included in the regular rate?',
        a: 'Yes. Commissions, production bonuses and shift differentials are part of the regular rate, so overtime is calculated on the total, not the base wage. Expense reimbursements and paid leave are not.'
      },
      {
        q: 'Can my employer give me time off instead of overtime pay?',
        a: 'No. Pennsylvania does not allow compensatory time in lieu of the overtime premium for private employers, and overtime in one week cannot be offset by time off in another.'
      },
      {
        q: 'Do I have to be paid for a short break?',
        a: 'Breaks of five to twenty minutes that the employer permits are working time and must be paid. Only a longer meal period during which you are relieved of all duty may be unpaid.'
      }
    ],
    assumptions: [
      'A 40-hour workweek is applied; no daily threshold is used.',
      'Hours are counted in the order worked, so the end of the week carries the premium.',
      'The unpaid meal break is deducted per shift in whole minutes.',
      'The salaried regular rate is described as salary ÷ 40; the card multiplies the rate you type.',
      'Commissions and bonuses are not folded into the regular rate by the page.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Pennsylvania Minimum Wage Act, 43 P.S. § 333.101 et seq., and 34 Pa. Code §§ 231.41–231.43 (overtime rate, workweek and regular rate), with the Department of Labor and Industry’s Minimum Wage Act guidance. Read 13 December 2026 at pa.gov and pacodeandbulletin.gov.',
    legalSubject: 'Pennsylvania law'
  }
];
