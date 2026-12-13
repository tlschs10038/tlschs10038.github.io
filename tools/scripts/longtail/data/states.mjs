/* Time-card long-tail pages — one per state with a rule worth explaining.
 *
 * Every figure in the prose is a {{token}} resolved from the same core the page
 * runs, so the text and the calculator cannot disagree. The sample week in each
 * record is chosen to put hours in every tier that state pays.
 */

const moreTitle = 'Other states and jobs';
const moreLede = 'The same card with the rule set that applies somewhere else.';
const parentLabel = 'The full time card calculator';

export const statePages = [
  {
    slug: 'california-overtime',
    label: 'California',
    hint: 'Daily 8 h and 12 h, double time, seventh day',
    crumb: 'California overtime calculator',
    appName: 'California Overtime Calculator',
    title: 'California Overtime Calculator — Daily and Double Time',
    ogTitle: 'California Overtime Calculator',
    ogDescription: 'Time and a half after 8 hours a day or 40 a week, double time after 12, with the seventh-day rule explained.',
    description: 'California overtime calculator: 1.5× after 8 hours a day or 40 a week, 2× after 12 hours, and the seventh-day rule. Free, nothing uploaded.',
    eyebrow: 'Time cards · California',
    h1: 'California overtime, hour by hour',
    lede: 'California pays a premium twice over: 1.5× after eight hours in a day, 2× after twelve, and another scale on the seventh consecutive day. This card arrives with those rules set, so real times show which hours land in which tier.',
    presetLabel: '1.5× after 8 h a day or 40 h a week, 2× after 12 h in a day, on a week with a 13-hour Friday.',
    presetNote: 'The seventh-day scale and the alternative workweek are described below.',
    rule: { otRule: 'both', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5, doubleThreshold: 12, doubleMultiplier: 2 },
    rate: '22.00',
    days: [
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '16:30', '30'],
      ['08:00', '21:30', '30'],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'Regular is up to 8 h a day and 40 h a week; OT is 1.5×, the 2× column is hours past 12 in a day.',
    features: [
      'Overtime after 8 h a day and 40 h a week, at 1.5×',
      'Double time after 12 h in a day, at 2×',
      'Daily split shown per day: regular, 1.5× and 2×',
      'Unpaid break per shift, night shifts that pass midnight',
      'Editable hourly rate and gross pay before tax',
      'Calculated in the browser, nothing stored or uploaded'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Regular', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'At 2×', v: '{{doubleHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium over straight time', v: '{{premium}}' }
    ],
    sections: [
      {
        id: 'what-the-law-says',
        h2: 'What California actually requires',
        paras: [
          'Labor Code section 510 sets three thresholds that run at once. Hours past eight in a workday, and hours past forty in a workweek, are paid at one and a half times the regular rate; hours past twelve in a workday are paid at double. The tests do not replace each other, and an employer may not average a long day against a short one to stay under the weekly line.',
          'A workday is any consecutive 24 hours beginning at the same time each day, and a workweek is a fixed and recurring 168 hours. The employer chooses both. That is why a night shift can cross a workday boundary even when it feels like one stretch of work, and why the same hours can produce a different answer at two employers.'
        ],
        callout: {
          b: 'One rate per hour, not two.',
          text: 'An hour past twelve is paid at double, not double plus time and a half. The card splits each day into regular, 1.5× and 2× hours so that no hour is counted in two tiers.'
        }
      },
      {
        id: 'example-week',
        h2: 'Where the example week lands',
        paras: [
          'The week loaded above is four eight-hour days and one long Friday: {{totalHours}} in total, of which {{regularHours}} is regular, {{otHours}} at time and a half and {{doubleHours}} at double time. At {{rate}} an hour that comes to {{gross}} before tax. The same hours at straight time would be {{straight}}, so the California tiers add {{premium}}.',
          'Friday on its own produces all three tiers: eight regular hours up to the daily threshold, four at 1.5× up to the twelfth, and one at 2×. Add a sixth day and the week passes forty hours, which turns that day into overtime even if none of its hours passes eight. A seventh consecutive day brings in a separate scale — the first eight hours at 1.5× and anything beyond at 2× — which this page explains rather than automates.'
        ]
      },
      {
        id: 'meals-and-rest',
        h2: 'Meals, rest breaks and the hour that is not overtime',
        paras: [
          'A meal period of thirty minutes is required on a shift of more than five hours, beginning before the end of the fifth hour, with a second thirty minutes on a shift of more than ten. It can be waived by mutual consent when the shift is six hours or less. Rest breaks of ten minutes for every four hours worked are paid time and count as hours worked, so they belong inside the daily total.',
          'When a meal or rest break is not provided, the remedy under Labor Code section 226.7 is one additional hour of pay at the regular rate for each workday affected. That is a premium for the missed break, not an hour of overtime; it should not be entered as hours worked, or the card and the payslip will disagree by exactly that hour.'
        ],
        after: [
          'Split shifts carry a separate wage-order obligation in several industries: one extra hour at the minimum wage when a day is broken into separate stretches. It is not overtime either, but it is the other line that makes a hospitality payslip look larger than the clock times suggest.'
        ]
      },
      {
        id: 'payslip',
        h2: 'Checking the card against a payslip',
        paras: [
          'Two things explain most differences. The regular rate is not always the hourly rate: a night-shift differential, a production bonus or a commission is included in the regular rate, so the overtime premium is calculated on a higher figure than the base wage. And some employers use an alternative workweek — four ten-hour days or three twelve-hour days, adopted by a two-thirds secret ballot — where the scheduled hours up to ten are straight time and the daily thresholds move to the scheduled day.',
          'Rounding is permitted only if it does not systematically underpay over a run of shifts. If a card built from your actual clock times is a few minutes short on the payslip every day, in the same direction, the rounding convention is where to look.'
        ]
      },
      {
        id: 'who-is-excluded',
        h2: 'Who these numbers do not cover',
        paras: [
          'Executives, administrative and professional employees who meet both the salary and the duties tests are exempt, and so are outside salespeople and employees under a collective agreement that already provides premium pay for hours over eight and over forty. Agricultural workers have their own schedule, phased in over several years, with different daily and weekly triggers.',
          'If you are unsure which side of an exemption you fall on, the card still adds up the hours correctly. It cannot tell you whether the law owes you a premium for them, and it does not try.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does California pay double time after 12 hours even when I have not reached 40 in the week?',
        a: 'Yes. The daily thresholds stand on their own. A single fourteen-hour Monday is eight regular hours, four at 1.5× and two at 2×, whatever the rest of the week holds.'
      },
      {
        q: 'Is the seventh day always overtime?',
        a: 'The seventh consecutive day worked in a workweek is paid at 1.5× for its first eight hours and 2× beyond that. Where the seventh day also passes forty hours in the week, each hour takes the greater treatment, not both added together.'
      },
      {
        q: 'How is the regular rate found for a salaried employee?',
        a: 'For a non-exempt salaried employee the hourly regular rate is the weekly salary divided by forty, and the overtime premium is added on top of the salary rather than paid out of it. That rule comes from the wage orders, not from the salary itself.'
      },
      {
        q: 'Do paid rest breaks count toward the eight hours?',
        a: 'Yes. Rest breaks of ten minutes or less are hours worked, so they count toward both the daily and the weekly totals. A meal period is unpaid and is deducted, which is why the break field on the card takes minutes rather than counting as time on the clock.'
      },
      {
        q: 'Why does my employer’s workday start at a different time from mine?',
        a: 'The workday is a consecutive 24 hours beginning at the same time every day, chosen by the employer. A shift that runs across that boundary can fall into two workdays for overtime purposes even though it was worked in one go.'
      }
    ],
    assumptions: [
      'An end time earlier than the start time is read as the following day, so 22:00–06:00 is eight hours.',
      'The unpaid break is deducted from the shift it is entered on, in whole minutes.',
      'The daily 8 h and 12 h thresholds and the 40-hour week are automated. The seventh-day scale, the alternative workweek and split-shift premiums are described but not calculated.',
      'Double time applies only to hours past twelve in a single workday. It is never applied to a seventh day by this page.',
      'Shift differentials, bonuses, commissions and tips are not folded into the regular rate; the rate you type is the rate used.',
      'The result is gross pay before tax, social security, insurance and any other deduction.'
    ],
    sources: 'California Labor Code §§ 500–512 (overtime and alternative workweeks), the Industrial Welfare Commission wage orders, and the Division of Labor Standards Enforcement overtime FAQ at <a href="https://dir.ca.gov/dlse/FAQ_Overtime.htm" rel="nofollow noopener">dir.ca.gov/dlse/FAQ_Overtime.htm</a>; meal and rest periods from the wage orders and Labor Code § 226.7. Read 13 December 2026. Rules change, so check the statute or the DLSE before relying on a figure.',
    legalSubject: 'California law'
  },
  {
    slug: 'new-york-overtime',
    label: 'New York',
    hint: 'Weekly 40 h, spread of hours, call-in pay',
    crumb: 'New York overtime calculator',
    appName: 'New York Overtime Calculator',
    title: 'New York Overtime Calculator — 40-Hour Week and Spread of Hours',
    ogTitle: 'New York Overtime Calculator',
    ogDescription: 'Time and a half after 40 hours a week, with the spread-of-hours and call-in rules that make New York payslips look odd.',
    description: 'New York overtime calculator: 1.5× after 40 hours a week, with spread-of-hours and call-in pay explained. Free, nothing uploaded.',
    eyebrow: 'Time cards · New York',
    h1: 'New York overtime: the week is the test',
    lede: 'New York has no daily overtime outside a few industries. What it has instead is a 40-hour week, and a set of add-ons — spread of hours, call-in pay, tip credits — that often explain why a payslip is larger or smaller than the clock times suggest.',
    presetLabel: '1.5× after 40 h a week, on a 45-hour week with a Saturday morning.',
    presetNote: 'Five eight-hour days and five hours on Saturday: five hours at time and a half, and no daily tier to split.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '20.00',
    days: [
      ['09:00', '18:00', '60'],
      ['09:00', '18:00', '60'],
      ['09:00', '18:00', '60'],
      ['09:00', '18:00', '60'],
      ['09:00', '18:00', '60'],
      ['09:00', '14:00', ''],
      ['', '', '']
    ],
    tableNote: 'With a weekly rule the hours are counted in the order worked, so Saturday is the overtime rather than a slice of every day.',
    features: [
      'Overtime after 40 hours in a workweek, at 1.5×',
      'No daily threshold: a long Tuesday stays straight time',
      'Saturday and Sunday hours shown as the overtime they are',
      'Unpaid break per shift, editable hourly rate',
      'Spread of hours and call-in pay explained, not guessed at',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Average per hour', v: '{{averagePay}}' }
    ],
    sections: [
      {
        id: 'the-week',
        h2: 'One threshold, and it is weekly',
        paras: [
          'The Minimum Wage Act and the minimum wage orders require one and a half times the regular rate for hours worked beyond forty in a workweek. A workweek is a fixed, recurring 168 hours chosen by the employer; it does not have to begin on Monday. Because the test is weekly, a twelve-hour Tuesday is straight time if the week stays under forty, and a six-hour Saturday is overtime if it does not.',
          'That single fact changes what a card should look like. The preset here counts the week in the order the hours were worked, so the last hours of the week are the ones that cross forty. An employer that pays daily overtime is paying more than the statute asks, under a contract or a union agreement — enter that arrangement with the daily rule instead.'
        ]
      },
      {
        id: 'example',
        h2: 'The example week, line by line',
        paras: [
          'Five nine-to-six days at an hour’s lunch give 40 straight hours. Saturday morning adds five more, so the week is {{totalHours}}: {{regularHours}} at the regular rate and {{otHours}} at 1.5×. At {{rate}} an hour the gross is {{gross}} before tax, and {{premium}} of it exists only because of the premium.',
          'If the same 45 hours were spread as four ten-hour days and a five-hour Friday, the total and the pay would be identical. That is what a weekly test means, and it is the first thing to check when someone insists their long days should have earned more.'
        ]
      },
      {
        id: 'spread',
        h2: 'Spread of hours: the extra hour that is not overtime',
        paras: [
          'In restaurants and all-year hotels, a workday whose spread — the interval from the start of the day to its end, including meals and time off duty — exceeds ten hours earns one additional hour of pay at the basic minimum wage, whatever the employee’s rate. A split shift triggers the same hour. The payment is not wages for time worked and is left out of the regular rate when overtime is calculated, which is exactly why it can be hard to spot on a payslip.',
          'The general industries order has a similar provision, but it mainly protects people paid at or near the minimum: an employer can satisfy it by paying at least the minimum wage for every hour worked plus one more hour at that rate, so a rate well above the minimum usually absorbs it.'
        ],
        callout: {
          b: 'A long gap is not a long shift.',
          text: 'A day from 7 to 10 and 7 to 10 is six hours of work but a fifteen-hour spread. Enter only the worked time in the card; the extra hour belongs to the spread rule, not to the hours total.'
        }
      },
      {
        id: 'call-in',
        h2: 'Call-in pay and the shift that never happens',
        paras: [
          'An employee who reports for work and is sent home before completing three hours is generally owed at least three hours of call-in pay at the basic minimum wage, with exceptions for a shift cancelled with enough notice and for a few situations the order names. It is a reporting obligation, not an overtime one, and it does not appear in a card built from hours actually worked.',
          'For tipped employees the overtime rate is calculated on the regular rate before the tip credit is subtracted, then the credit is applied to the result. Doing it the other way round — reducing the rate first, then multiplying by 1.5 — underpays, and the hospitality order says so in as many words.'
        ]
      },
      {
        id: 'rate',
        h2: 'What the regular rate includes',
        paras: [
          'The regular rate is total remuneration for the week divided by hours worked, so a shift differential, a production bonus or a commission raises it and raises every overtime hour with it. A flat hourly rate typed into the card gives the right answer only when there is nothing else in the week’s pay.',
          'New York’s minimum wage is set by region and changes on 1 January: $17.00 an hour in New York City, Long Island and Westchester, $16.00 in the rest of the state for 2026. Those figures matter to the spread-of-hours hour and to the tip credit, not to the overtime multiplier, which is always 1.5× the regular rate.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does New York require overtime after eight hours in a day?',
        a: 'Not generally. The 40-hour week is the statutory test. Daily overtime applies to a few occupations under specific wage orders and to work under a union agreement or contract that provides it, which is why some New York workers see daily overtime and most do not.'
      },
      {
        q: 'What is spread of hours pay?',
        a: 'When the interval from the beginning to the end of a workday exceeds ten hours, counting meal breaks and off-duty gaps, the employee earns one additional hour of pay at the minimum wage. In restaurants and all-year hotels it is owed regardless of the hourly rate; in other industries it mainly bites at rates close to the minimum.'
      },
      {
        q: 'Do I get paid for showing up to a shift that is cancelled?',
        a: 'Call-in pay is generally due when an employee reports for work and is sent home before three hours are up, at the basic minimum wage for the hours not worked, subject to the notice exceptions in the wage order. It is separate from overtime.'
      },
      {
        q: 'How is overtime calculated for a tipped employee?',
        a: 'Take the regular rate before the tip credit, multiply by 1.5, then subtract the tip credit from the result. Subtracting the credit first and then multiplying produces a lower, and unlawful, figure.'
      },
      {
        q: 'Can my employer average two weeks to avoid overtime?',
        a: 'No. Each workweek stands alone. Fifty hours one week and thirty the next is ten hours of overtime, not zero across a fortnight.'
      }
    ],
    assumptions: [
      'A workweek of 40 hours is presumed, and it is tested on its own rather than as part of a two-week period.',
      'No daily threshold is applied; hours past eight in one day are straight time unless the week passes forty.',
      'The break is deducted per shift in whole minutes and is assumed unpaid.',
      'Spread-of-hours pay, call-in pay, uniform maintenance pay and tip credits are described in the article and left out of the arithmetic.',
      'The rate you enter is treated as the regular rate; bonuses, differentials and commissions are not spread across the hours.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'New York Labor Law article 19 and the minimum wage orders, including 12 NYCRR Part 142 (miscellaneous industries) and Part 146 (hospitality: overtime, spread of hours, call-in pay), with the 2026 minimum wage rates. Read 13 December 2026 at the Department of Labor’s published wage orders.',
    legalSubject: 'New York law'
  },
  {
    slug: 'texas-overtime',
    label: 'Texas',
    hint: 'Federal 40-hour week only, twice-monthly pay',
    crumb: 'Texas overtime calculator',
    appName: 'Texas Overtime Calculator',
    title: 'Texas Overtime Calculator — Federal 40-Hour Week, Payday Rules',
    ogTitle: 'Texas Overtime Calculator',
    ogDescription: 'Texas has no state overtime statute: the federal 40-hour week applies. Work out hours and pay, and check the payday rules.',
    description: 'Free Texas overtime calculator: no state overtime law, so the federal 40-hour week and 1.5× apply. Enter clock times for hours and gross pay. Nothing uploaded.',
    eyebrow: 'Time cards · Texas',
    h1: 'Texas overtime is federal overtime',
    lede: 'There is no Texas overtime statute. A private employer’s duty to pay time and a half comes from the federal Fair Labor Standards Act, tested week by week at forty hours — while the state’s own payday law governs when the money has to arrive.',
    presetLabel: '1.5× after 40 h a week, on a 51½-hour week of five 9½-hour days and a short Saturday.',
    presetNote: 'No daily tier: the long days are straight time until the week passes forty.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '18.00',
    days: [
      ['07:00', '17:00', '30'],
      ['07:00', '17:00', '30'],
      ['07:00', '17:00', '30'],
      ['07:00', '17:00', '30'],
      ['07:00', '17:00', '30'],
      ['08:00', '12:00', ''],
      ['', '', '']
    ],
    tableNote: 'The 40-hour line is crossed on Friday; Saturday’s four hours are all overtime.',
    features: [
      'Federal 40-hour week at 1.5×, the only overtime test in Texas',
      'Five 9½-hour days shown as straight time until the week passes 40',
      'Unpaid break per shift, night shifts that cross midnight',
      'Editable hourly rate and gross pay before tax',
      'Payday rules and the 180-day claim window explained',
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
        id: 'no-state-law',
        h2: 'No state statute, one federal test',
        paras: [
          'The Texas Minimum Wage Act contains no overtime provision, and it does not apply to an employee covered by the federal act — which in practice is nearly everyone. The Texas Payday Law is a different statute: it governs payment of wages an employer agreed to pay, not a premium for hours over forty. A claim for unpaid overtime in Texas is a federal claim.',
          'The federal rule is one and a half times the regular rate for hours over forty in a workweek, with no daily threshold. A ten-hour Monday costs nothing extra in overtime if the week ends at thirty-eight hours. That is not a loophole; it is simply what a weekly test does.'
        ],
        callout: {
          b: 'Unauthorised is not unpaid.',
          text: 'An employer that says overtime must be approved in advance still owes for hours it knew about and let happen. An agreement not to pay overtime is void, which two Supreme Court decisions settled in the 1940s and nothing has changed since.'
        }
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Five days from seven to five with half an hour off is 9½ hours a day, 47½ by Friday night. Saturday morning adds four, for {{totalHours}} in the week: {{regularHours}} straight and {{otHours}} at 1.5×. At {{rate}} an hour the gross is {{gross}}, and {{premium}} of that is the premium.',
          'Compare that with the same hours arranged as four twelves and a short day. The weekly total decides the pay, not the shape of the days, which is why a Texas card needs no daily threshold at all.'
        ]
      },
      {
        id: 'regular-rate',
        h2: 'The regular rate is not the base rate',
        paras: [
          'Overtime in Texas is calculated on the regular rate, which includes non-discretionary bonuses, shift differentials, production incentives and commissions. A $500 production bonus in a 50-hour week raises the regular rate for that week and every overtime hour in it. Leaving it out understates the premium, and the underpayment is the violation.',
          'For a salaried employee who is not exempt, the regular rate is the salary divided by the hours the salary is understood to cover, and the premium is paid on top. A salary is a way of paying, not an exemption; the duties test decides that.'
        ]
      },
      {
        id: 'paydays',
        h2: 'When the money has to arrive',
        paras: [
          'The Texas Payday Law requires employers to pay non-exempt employees at least twice a month and exempt employees at least once a month, on designated paydays that must be posted. If no payday is designated, the first and fifteenth of the month are the paydays by default. A wage claim must be filed with the Texas Workforce Commission within 180 days of the date the wages were due.',
          'That window is short. A card that records the hours week by week is the evidence a claim needs, which is a better reason to keep one than the arithmetic itself.'
        ]
      },
      {
        id: 'who',
        h2: 'Exemptions worth knowing',
        paras: [
          'Executive, administrative, professional, outside sales and computer employees who meet the salary and duties tests are exempt. So are some employees of motor carriers, seamen, and agricultural workers on small farms. Independent contractors are outside the act entirely, which is a status defined by the work and the control, not by the label on a contract.',
          'Misclassification is the common failure: a worker paid a salary and called a manager but doing the same hourly work as the crew is often owed overtime for the whole period, and the lookback runs two years, or three when the violation was wilful.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Texas have daily overtime?',
        a: 'No. No Texas statute requires daily overtime for a private employer, and the federal act tests the workweek. A twelve-hour day is straight time if the week stays at or under forty hours.'
      },
      {
        q: 'Is a break required in Texas?',
        a: 'Texas law does not require meal or rest breaks for adults. Breaks of five to twenty minutes that the employer allows count as hours worked under federal rules, so they belong in the total; a longer meal break is usually unpaid.'
      },
      {
        q: 'How long do I have to claim unpaid overtime?',
        a: 'Under the federal act, two years back from filing, or three if the violation was wilful. The state payday law has its own, shorter route: a wage claim within 180 days of the date the wages were due, for wages that were promised and not paid.'
      },
      {
        q: 'Can I be paid a salary and still get overtime?',
        a: 'Yes. A salary does not itself create an exemption. If the duties test is not met, the salary is the regular rate and the premium is owed on top of it.'
      },
      {
        q: 'Do holiday and vacation hours count toward the forty?',
        a: 'No. Overtime counts hours actually worked. Paid leave is not work, so a 32-hour week plus eight hours of holiday pay is still a 32-hour week for overtime purposes.'
      }
    ],
    assumptions: [
      'The federal 40-hour workweek at 1.5× is applied; no state daily threshold exists to apply.',
      'Hours are counted in the order worked, so the last hours of the week are the overtime ones.',
      'The break is deducted per shift in whole minutes.',
      'Bonuses, differentials and commissions are not added to the regular rate by the page; the rate you type is used.',
      'Paid leave, holiday pay and jury duty are not hours worked and are not counted.',
      'The result is gross pay before federal and state deductions.'
    ],
    sources: 'Fair Labor Standards Act, 29 U.S.C. § 207 (overtime) and § 216 (remedies); Texas Labor Code chapter 61 (Payday Law, twice-monthly paydays, 180-day wage claims) and chapter 62 (Minimum Wage Act, which contains no overtime provision). Read 13 December 2026, with the Texas Workforce Commission’s published guidance.',
    legalSubject: 'Texas or federal law'
  },
  {
    slug: 'florida-overtime',
    label: 'Florida',
    hint: 'Federal 40 h, tipped wages, $15 minimum',
    crumb: 'Florida overtime calculator',
    appName: 'Florida Overtime Calculator',
    title: 'Florida Overtime Calculator — 40-Hour Week and Tipped Wages',
    ogTitle: 'Florida Overtime Calculator',
    ogDescription: 'Florida has no overtime statute: the federal 40-hour week and 1.5× apply. Work out hours and gross pay, tipped rates included.',
    description: 'Free Florida overtime calculator: the federal 40-hour week at 1.5×, with the state minimum wage and tip credit explained. Enter clock times for hours and pay.',
    eyebrow: 'Time cards · Florida',
    h1: 'Florida overtime: federal rules, state wages',
    lede: 'Florida has no overtime statute of its own, so the federal forty-hour week decides the premium. What the state does set is the minimum wage, which reached $15.00 on 30 September 2026, and the terms on which tips may be counted toward it.',
    presetLabel: '1.5× after 40 h a week, on a 43½-hour week of dinner shifts at the tipped direct wage.',
    presetNote: 'The rate is the $11.98 direct wage a tipped employee must be paid from 30 September 2026, before tips.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '11.98',
    days: [
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['16:00', '23:30', '30'],
      ['16:00', '00:30', '30'],
      ['11:00', '19:00', '30'],
      ['', '', '']
    ],
    tableNote: 'A shift ending after midnight is read as the next day, so Friday’s close at 00:30 counts as eight hours.',
    features: [
      'Federal 40-hour week at 1.5×, the only overtime test in Florida',
      'Shifts that run past midnight counted correctly',
      'Tipped direct wage preset at $11.98, editable',
      'Unpaid break per shift, six shifts in a week shown day by day',
      'Tip credit and the $15.00 minimum explained',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay, before tips', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'State minimum wage', v: '$15.00 from 30 Sep 2026' }
    ],
    sections: [
      {
        id: 'two-laws',
        h2: 'Two laws, one of which is federal',
        paras: [
          'Florida sets a minimum wage in its constitution but has no overtime statute; the Fair Labor Standards Act supplies the premium at one and a half times the regular rate for hours over forty in a workweek. The state adopted the federal definitions of employer, employee and wage, so there is no Florida-specific daily threshold and no state rule that changes the multiplier.',
          'The minimum wage did move. A constitutional amendment passed in 2020 raised it in steps and reached $15.00 an hour on 30 September 2026, after which it is adjusted for inflation each year. That number matters to the card only when the rate you enter is close to it.'
        ]
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Four evening shifts of seven hours, a longer Friday of eight and a seven-and-a-half-hour Saturday come to {{totalHours}}: {{regularHours}} straight and {{otHours}} at 1.5×. At the {{rate}} direct wage that is {{gross}} in wages before tips and before tax. Tips are not in this figure — they are not wages for hours worked in the same sense, and they are not part of the overtime calculation when the employer takes a tip credit.',
          'If Friday’s close looks wrong on the card, check the end time: a shift entered as 16:00 to 00:30 is read as eight hours on the day it started, not as minus fifteen and a half hours.'
        ]
      },
      {
        id: 'tips',
        h2: 'The tip credit and the overtime rate',
        paras: [
          'An employer that qualifies under the federal act may count up to $3.02 an hour of tips toward the minimum wage, which is why a tipped employee’s direct wage is $11.98 rather than $15.00. The employer must tell the employee it is using the credit, must let them keep all tips, and must top up whenever tips plus the direct wage fall short of the minimum for the hours worked.',
          'Overtime is calculated on the full regular rate before the credit is taken, then the credit is subtracted. A server whose direct wage is $11.98 and whose tips bring the regular rate to $18 has overtime at 1.5 × $18, not 1.5 × $11.98. The card asks for the rate you are actually paid, so put the direct wage in it and treat the extra as the separate figure it is.'
        ],
        callout: {
          b: 'Pools and shares.',
          text: 'A tip pool that includes people who are not customarily tipped, or a manager taking a share, can invalidate the credit for the whole period. That is a question for the Wage and Hour Division, not for this page.'
        }
      },
      {
        id: 'hours',
        h2: 'What counts as hours in a restaurant week',
        paras: [
          'Side work, rolling cutlery, restocking and the closing clean-down are hours worked if the employer requires them, whether or not they are tipped work. Waiting to be assigned a table is usually working time; being genuinely free to leave is not. A break of twenty minutes or more during which the employee is relieved of all duty can be unpaid, but a short break must be paid.',
          'Florida has no state meal-break requirement for adults. That means the break column on the card is a record of what actually happened, not a legal minimum, and an unpaid break that was never taken should not be deducted.'
        ]
      },
      {
        id: 'season',
        h2: 'Seasonal swings and the forty-hour line',
        paras: [
          'A Florida hospitality week can run from thirty hours in August to fifty-five in February. The card tests each week separately, which is the only correct way to do it: a quiet week cannot cancel the overtime in a busy one, however neatly the fortnight averages out.',
          'For salaried managers the same warning applies as anywhere else — a salary is not an exemption. Assistant managers in restaurants are a common source of claims because the duties test, not the title, decides.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Florida require overtime after eight hours in a day?',
        a: 'No. Florida has no overtime statute. The federal test is the workweek, so a ten-hour day is straight time while the week stays at or under forty hours.'
      },
      {
        q: 'What is the Florida minimum wage in 2026?',
        a: 'It rose to $15.00 an hour on 30 September 2026. Tipped employees may be paid $11.98 in direct wages when the employer takes the $3.02 federal tip credit, provided tips make up the difference to $15.00.'
      },
      {
        q: 'Are tips included when overtime is calculated?',
        a: 'Not when a tip credit is taken: the regular rate is the cash wage plus the credit, and overtime is 1.5× that rate minus the credit. Tips above the credit are not part of the regular rate. Where no credit is taken, tips are the employee’s and stay outside the calculation.'
      },
      {
        q: 'Do I get paid for side work after the restaurant closes?',
        a: 'Yes. Work the employer requires is hours worked, tipped or not. Closing duties extend the shift, and the card should show the real clock-out time rather than the time the last table left.'
      },
      {
        q: 'Can my employer make me take a break I do not want?',
        a: 'An employer can set schedules and require breaks, and Florida does not mandate meal breaks for adults. What it cannot do is deduct an unpaid break that was not actually given.'
      }
    ],
    assumptions: [
      'The federal 40-hour week at 1.5× is applied; Florida has no daily threshold.',
      'The example rate is the $11.98 direct wage for a tipped employee from 30 September 2026, before tips.',
      'A shift ending after midnight is credited to the day it started.',
      'The unpaid break is deducted per shift in whole minutes and is assumed to have been taken.',
      'Tips and tip pools are not added to the pay figure; only the rate you type is multiplied.',
      'The result is gross wages before tax and deductions.'
    ],
    sources: 'Fair Labor Standards Act, 29 U.S.C. § 207 and the tip-credit provisions of 29 U.S.C. § 203(m); Florida Constitution article X, section 24 and the Florida Department of Commerce minimum wage notice effective 30 September 2026 ($15.00, $11.98 for tipped employees). Read 13 December 2026.',
    legalSubject: 'Florida or federal law'
  },
  {
    slug: 'washington-overtime',
    label: 'Washington',
    hint: 'Weekly 40 h, no daily tier, paid rest breaks',
    crumb: 'Washington overtime calculator',
    appName: 'Washington Overtime Calculator',
    title: 'Washington Overtime Calculator — 40-Hour Week, No Daily Tier',
    ogTitle: 'Washington Overtime Calculator',
    ogDescription: 'Washington pays 1.5× after 40 hours a week and has no daily overtime. Work out hours and pay, with rest breaks counted.',
    description: 'Free Washington overtime calculator: 1.5× after 40 hours a week, no daily threshold, paid rest breaks counted. Enter clock times for hours and gross pay.',
    eyebrow: 'Time cards · Washington',
    h1: 'Washington overtime: forty hours, and only forty',
    lede: 'Washington requires time and a half after forty hours in a workweek and, outside public works, nothing at all for a long day. A four-day week of ten-hour shifts therefore costs an employer no premium — which makes the weekly line the only number worth watching.',
    presetLabel: '1.5× after 40 h a week, on four 10-hour days and a short Friday.',
    presetNote: 'Forty straight hours by Thursday, then four hours at 1.5× on Friday.',
    rule: { otRule: 'weekly', dailyThreshold: 8, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '23.00',
    days: [
      ['06:00', '16:30', '30'],
      ['06:00', '16:30', '30'],
      ['06:00', '16:30', '30'],
      ['06:00', '16:30', '30'],
      ['06:00', '10:00', ''],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'Ten-hour days are straight time in Washington; only Friday, past the fortieth hour, is overtime.',
    features: [
      'Overtime after 40 hours in a workweek, at 1.5×',
      'No daily threshold, so four 10-hour days stay straight time',
      'Paid rest breaks included in the hours',
      'Unpaid meal break per shift, editable hourly rate',
      'Regular rate from weekly pay explained',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Four 10s cost', v: 'no premium' }
    ],
    sections: [
      {
        id: 'the-rule',
        h2: 'The statute, in one sentence',
        paras: [
          'RCW 49.46.130 requires one and a half times the regular rate for hours worked in excess of forty in a seven-day workweek. The statute says nothing about a daily threshold, and the Department of Labor and Industries says so plainly: extra pay for hours over eight in a day is not required, except on certain public works projects where a prevailing wage applies.',
          'The workweek must be a fixed and recurring 168 hours. If the employer never defines one, it defaults to the calendar week, Sunday through Saturday. Overtime is tested week by week, with no averaging across two weeks and no substitution of paid time off for the premium.'
        ]
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Four shifts of ten hours with half an hour off each give exactly 40 straight hours. Friday adds four more, so the week is {{totalHours}}: {{regularHours}} at the regular rate and {{otHours}} at 1.5×. At {{rate}} an hour the gross is {{gross}}, and the premium is {{premium}}.',
          'If the same 44 hours were five days of 8.8 hours, the pay would be identical. The daily shape is invisible to Washington law, which is why an employer can offer a four-ten schedule without paying for it — and why a worker who believes ten-hour days earn overtime has usually been told about a contract term, not a statute.'
        ]
      },
      {
        id: 'breaks',
        h2: 'Breaks: what is paid and what is not',
        paras: [
          'Rest breaks of at least ten minutes for every four hours worked are required and must be paid; they count as hours worked. A meal period of at least thirty minutes is required on a shift of more than five hours and may be unpaid only if the employee is relieved of all duty. On a ten-hour shift that is two rest breaks and a meal, and the card should show the meal as a deduction of thirty minutes.',
          'The distinction matters because it changes the daily total: a shift of ten and a half hours with a paid rest break and an unpaid meal is ten hours, not ten and a half, and not nine and three quarters.'
        ]
      },
      {
        id: 'regular-rate',
        h2: 'The regular rate is a weekly average',
        paras: [
          'Washington computes the regular rate by adding the week’s compensation — excluding overtime premiums — and dividing by the hours worked, including the hours over forty. A production bonus, a commission or a shift differential therefore raises the rate for every overtime hour in that week. A single hourly rate typed into the card matches a payslip only when the week contains nothing but hourly pay.',
          'Paid sick leave is separate: it accrues at one hour for every forty worked and is not hours worked for overtime, so a week of 32 hours plus eight hours of sick leave is a 32-hour week.'
        ]
      },
      {
        id: 'exemptions',
        h2: 'Exemptions and agricultural work',
        paras: [
          'Executive, administrative and professional employees who meet the salary and duties tests are exempt, as are outside salespeople and a list of specific occupations in the statute. Agricultural workers reached the forty-hour threshold on 1 January 2024 after a phase-in that began at fifty-five hours.',
          'Washington allows employers to require overtime in most industries, but not always in health care facilities, where the statute restricts mandatory overtime beyond a scheduled shift. If you are in that position, the card records what you worked; the restriction on being required to work it is a separate question.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Washington pay overtime after eight hours in a day?',
        a: 'Not generally. The required premium is for hours over forty in a workweek. Daily overtime appears in some public works contracts and in a union agreement, not in the Minimum Wage Act.'
      },
      {
        q: 'Is a ten-hour shift paid at time and a half for the last two hours?',
        a: 'No, not under state law. The two hours are straight time unless the week passes forty hours, at which point the hours over forty are paid at 1.5× regardless of which day they fell on.'
      },
      {
        q: 'Are rest breaks paid in Washington?',
        a: 'Yes. A ten-minute rest break for every four hours worked must be paid and counts as hours worked. Meal periods of thirty minutes or more can be unpaid only when the employee is relieved of all duty.'
      },
      {
        q: 'Can my employer give me time off instead of overtime pay?',
        a: 'Not in place of the premium. Washington does not allow compensatory time in lieu of overtime for private employers; the hours over forty must be paid at 1.5×, and an agreement to the contrary is unenforceable.'
      },
      {
        q: 'How is the regular rate calculated with a bonus?',
        a: 'Add the week’s non-overtime pay, including non-discretionary bonuses and commissions, and divide by all hours worked in the week. The result is the rate the overtime hours are paid on.'
      }
    ],
    assumptions: [
      'A 40-hour workweek is applied, tested on its own.',
      'No daily threshold is used: hours over eight in a day are straight time.',
      'Rest breaks are assumed to be inside the clock-in and clock-out times; the meal break is the deduction.',
      'Bonuses, commissions and differentials are not added to the regular rate by the page.',
      'Paid sick leave and other paid leave are not hours worked and are not counted.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'RCW 49.46.130 (overtime), RCW 49.46.020 (minimum wage) and the Department of Labor and Industries policy ES.A.8.1 on overtime, together with the agency’s rest-break and meal-period rules. Read 13 December 2026 at lni.wa.gov.',
    legalSubject: 'Washington law'
  },
  {
    slug: 'colorado-overtime',
    label: 'Colorado',
    hint: '40 a week or 12 a day, whichever pays more',
    crumb: 'Colorado overtime calculator',
    appName: 'Colorado Overtime Calculator',
    title: 'Colorado Overtime Calculator — 40 Hours a Week or 12 a Day',
    ogTitle: 'Colorado Overtime Calculator',
    ogDescription: 'Colorado pays 1.5× after 40 hours a week, 12 hours a day, or 12 consecutive hours — whichever gives the most.',
    description: 'Free Colorado overtime calculator: 1.5× after 40 hours a week, 12 hours a day or 12 consecutive hours, whichever pays more. Enter clock times for hours and pay.',
    eyebrow: 'Time cards · Colorado',
    h1: 'Colorado overtime: three tests, one answer',
    lede: 'Colorado asks three questions about every week — past forty hours, past twelve in a day, past twelve consecutive hours — and pays the answer that produces the most. There is no double time; there are three ways to reach time and a half.',
    presetLabel: '1.5× after 40 h a week or 12 h in a day (whichever is more), on a week with a 14-hour Friday.',
    presetNote: 'Twelve regular hours are straight time in Colorado: the daily trigger is twelve, not eight.',
    rule: { otRule: 'both', dailyThreshold: 12, weeklyThreshold: 40, overtimeMultiplier: 1.5 },
    rate: '24.00',
    days: [
      ['07:00', '15:30', '30'],
      ['07:00', '15:30', '30'],
      ['07:00', '15:30', '30'],
      ['07:00', '15:30', '30'],
      ['07:00', '21:30', '30'],
      ['', '', ''],
      ['', '', '']
    ],
    tableNote: 'The daily threshold is 12 h here, so Friday’s first twelve hours are regular and only the hours past 40 in the week are overtime.',
    features: [
      'Overtime after 40 h a week, 12 h a day or 12 consecutive hours',
      'The greater of the tests, without counting an hour twice',
      'A 14-hour day shown as regular hours plus the overtime above 40',
      'Unpaid meal break per shift, editable hourly rate',
      'Colorado meal and rest rules summarised',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Example week', v: '{{totalHours}}' },
      { k: 'Straight time', v: '{{regularHours}}' },
      { k: 'At 1.5×', v: '{{otHours}}' },
      { k: 'Gross pay', v: '{{gross}}' },
      { k: 'Premium', v: '{{premium}}' },
      { k: 'Daily trigger', v: '12 hours' }
    ],
    sections: [
      {
        id: 'comps',
        h2: 'What the COMPS order requires',
        paras: [
          'The Colorado Overtime and Minimum Pay Standards Order — COMPS Order #40, in force from 1 February 2026 — requires one and a half times the regular rate for hours past forty in a workweek, past twelve in a workday, or past twelve consecutive hours regardless of where the workday begins. Whichever calculation produces the greater payment applies, and an hour is paid once.',
          'Two of those tests are easy to confuse. A workday is a fixed 24-hour period set by the employer. Consecutive hours are counted from when the employee actually starts, so two long shifts with a short gap can trigger the twelve-consecutive-hour rule even when neither day reaches twelve hours worked. The card automates the workday test and the weekly test; the consecutive-hours test is described here because it needs the gap between shifts as an input.'
        ],
        callout: {
          b: 'No double time in Colorado.',
          text: 'The premium is 1.5× however long the day runs. A fourteen-hour day is twelve regular hours and two at 1.5×, not twelve and two at double.'
        }
      },
      {
        id: 'example',
        h2: 'The example week',
        paras: [
          'Four eight-hour days and a fourteen-hour Friday come to {{totalHours}}: {{regularHours}} straight and {{otHours}} at 1.5×. At {{rate}} an hour the gross is {{gross}}, with {{premium}} of it from the premium.',
          'Friday is where the three tests compete. By the weekly test the week passes forty hours on Friday afternoon, which produces six overtime hours in total. By the daily test only the two hours past twelve would qualify. Colorado pays the greater, so six hours are at 1.5× — and the day column shows the split rather than pretending the long day was all premium.'
        ]
      },
      {
        id: 'meals',
        h2: 'Meals, rest breaks and the twelve-hour count',
        paras: [
          'A meal period of at least thirty minutes is required for a shift of five hours or more, and it may be unpaid when the employee is fully relieved of duty. Rest breaks of ten minutes for every four hours worked are paid. Both rules come from the same order as the overtime rules, which is why a missed meal is a wage violation in Colorado rather than a matter of custom.',
          'When the twelve-consecutive-hour test is applied, a compliant meal period can be subtracted from the count; a break the employee had to work through cannot. If a shift is split by a long unpaid gap, the consecutive count breaks at the gap and only the worked stretch is measured.'
        ]
      },
      {
        id: 'regular-rate',
        h2: 'The regular rate includes more than the wage',
        paras: [
          'The regular rate is everything the employee earned in the week divided by the hours worked: hourly pay, salary, piece rates, commissions and non-discretionary bonuses. A shift differential or a production bonus raises every overtime hour. An employer cannot pay a salary for all hours worked unless the arrangement meets four conditions the order sets out, including an extra half rate for the overtime hours.',
          'Because Colorado tests overtime three ways, a rate error multiplies: a bonus left out of the regular rate understates the weekly premium, the daily premium and any consecutive-hours premium at once.'
        ]
      },
      {
        id: 'exemptions',
        h2: 'Where the order does not reach',
        paras: [
          'The order exempts executives, administrative and professional employees who meet its tests, outside salespeople, and a list of specific occupations — car and farm-implement salespeople, commission-paid retail sales staff above a threshold, and ski-industry employees for the forty-hour requirement only, though not for the twelve-hour rule.',
          'Agricultural workers have a separate weekly schedule that steps down over several years, and medical transportation employees on twenty-four-hour shifts are exempt from the daily rules while still owed the weekly premium. If your job appears in one of those lists, the card can still add the hours; the exemption decides what they are worth.'
        ]
      }
    ],
    faq: [
      {
        q: 'Does Colorado pay double time after twelve hours?',
        a: 'No. Colorado pays 1.5× after twelve hours in a day or twelve consecutive hours. Double time appears in California, not in the COMPS order.'
      },
      {
        q: 'Is overtime after eight hours a day in Colorado?',
        a: 'No. The daily trigger is twelve hours. A ten-hour day is straight time unless the week passes forty hours or the twelve-consecutive-hour test is met.'
      },
      {
        q: 'What counts as twelve consecutive hours?',
        a: 'The span from starting work to finishing, measured without regard to the fixed workday. A meal period that complies with the order can be subtracted; work taken through a break cannot.'
      },
      {
        q: 'Can my employer give me time off instead of overtime pay?',
        a: 'No. The order does not allow compensatory time in lieu of the premium for private employers, and it does not allow two weeks to be averaged to avoid it.'
      },
      {
        q: 'Is a salaried employee in Colorado exempt?',
        a: 'Only if the duties test is met. A salary can cover all hours worked, but the employer must still add at least half the regular rate for the overtime hours, and several conditions must be met in writing or by clear practice.'
      }
    ],
    assumptions: [
      'The weekly 40-hour and daily 12-hour tests are applied, and the greater result is used without double counting.',
      'The twelve-consecutive-hour test is not automated: it needs the gap between shifts, which the card does not ask for.',
      'The unpaid meal break is deducted per shift in whole minutes and is assumed to have been given.',
      'No double-time tier is applied; Colorado does not require one.',
      'Bonuses, commissions and differentials are not folded into the regular rate.',
      'The result is gross pay before tax and deductions.'
    ],
    sources: 'Colorado Overtime and Minimum Pay Standards Order (COMPS Order) #40, 7 CCR 1103-1, adopted 8 December 2025 and effective 1 February 2026, rules 4.1 (overtime) and 5 (meal and rest periods), with the Division of Labor Standards and Statistics INFO #1 on the 2026 orders. Read 13 December 2026 at cdle.colorado.gov.',
    legalSubject: 'Colorado law'
  }
];
