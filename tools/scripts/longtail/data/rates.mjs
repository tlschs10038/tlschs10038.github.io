/* Freelance-rate long-tail pages — one per trade, each with the inputs a person
 * in that trade would plausibly start from and the reasoning that turns them
 * into a rate. Numbers are tokens resolved by the shared engine. */

const moreTitle = 'Other trades';
const moreLede = 'The same calculation with the costs and the billable share a different trade carries.';
const parentLabel = 'The full freelance rate calculator';

export const ratePages = [
  {
    slug: 'web-developer',
    label: 'Web developer',
    hint: 'Project work, retainers, non-billable build time',
    crumb: 'Web developer rate calculator',
    appName: 'Web Developer Rate Calculator',
    title: 'Web Developer Rate Calculator — What an Hour of Code Must Earn',
    ogTitle: 'Web Developer Rate Calculator',
    ogDescription: 'Turn a take-home target into an hourly, day and project rate for web development, with tools, admin and unpaid discovery counted.',
    description: 'Work out the hourly and day rate a web developer needs to keep a target income, with hosting, tools, tax and non-billable time included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Web development',
    h1: 'What an hour of development has to earn',
    lede: 'A developer’s invoice is measured in hours, but the week is not: discovery, code review, deployment, support and the sales calls that produce the next project all come out of the same forty hours. The rate has to cover the hours nobody pays for.',
    presetLabel: '$110,000 to keep, 30% tax, 30% of the week non-billable, $900 a month in costs.',
    presetNote: 'A solo developer with a laptop, a few subscriptions and a client base that needs tending.',
    target: '110,000',
    taxPct: '30',
    nonBillPct: '30',
    fixedMonthly: '900',
    hoursPerDay: '8',
    variablePct: 3,
    nonBillHint: 'Proposals, discovery calls, code review, deployment, support, invoicing, learning. 30% is modest for solo work.',
    costHint: 'Hosting and cloud, editor and tooling, laptop replacement, insurance, accounting, payment fees, a coworking desk if you have one.',
    yearNote: '260 weekdays minus 30 days off; 30% of the desk hours are not billable.',
    features: [
      'Target income before or after tax',
      'Non-billable share of a developer’s week',
      'Fixed monthly tool and hosting costs',
      'Hourly, day, week and month rate',
      'Billable hours a year and a week',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'week',
        h2: 'Where a developer’s week goes',
        paras: [
          'Client work is the part that reaches an invoice. Around it sit the things that make the work possible: a discovery call that may not become a project, a proposal with an estimate attached, code review on someone else’s branch, the deployment that runs at 6 p.m., and the support email three weeks after handover. Most solo developers who think they bill 80% of their time discover, on keeping a log, that 60% to 70% is closer.',
          'At the figures above, a 30% non-billable share leaves {{billableHours}} billable hours in the year — {{billableWeek}} a week. That is the number the rate divides into, and it is the one to argue with first. Ten points more admin takes the hourly rate up by about a sixth for the same income.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'To keep {{target}} after tax, with {{taxPct}} going to tax and {{fixedMonthly}} a month in costs, the business has to invoice about {{revenue}} a year. Spread over {{billableHours}} billable hours, that is {{hourly}} an hour, {{daily}} for a day at the desk, and {{monthly}} a month. Of each hour, {{netHour}} reaches you.',
          'The gap between {{hourly}} and {{netHour}} is not waste. It is tax, tools, the days you do not work and the hours you cannot bill, all of which an employer used to carry. A salaried developer comparing the two numbers is comparing a gross rate with a net one.'
        ]
      },
      {
        id: 'costs',
        h2: 'Costs that belong in the fixed figure',
        paras: [
          'Hosting and cloud bills are the obvious ones, and they are small until a client project leaves a staging environment running. The bigger lines are the dull ones: a laptop every three or four years, insurance, an accountant, bank and card fees, and the software that is now a subscription rather than a licence.',
          'Add a line for the things that only a freelancer pays for — a contract template reviewed by a lawyer once, a professional indemnity policy if a client demands one, a backup drive. None of them is large on its own; together they are why a rate built from salary ÷ 2,000 comes out short.'
        ]
      },
      {
        id: 'pricing',
        h2: 'Hourly, day rate and fixed fee',
        paras: [
          'An hourly rate is honest for maintenance and for work whose scope is genuinely unknown. A day rate is better for clients who book time and dislike granular invoices: {{daily}} a day is the same money with less administration, and it prices the day rather than the productive hour.',
          'Fixed fees are where developers lose money. The estimate is made before the requirements are known, the client adds one integration, and the project runs at half the intended rate. If you quote fixed, quote the scope in writing, put a number on revision rounds, and hold enough back in the price — 20% to 30% on unfamiliar work — that the overrun is paid for by the buffer rather than by your evenings.'
        ],
        callout: {
          b: 'Retainers fund the quiet months.',
          text: 'A maintenance retainer of ten hours a month at the same rate turns a volatile pipeline into a floor. It also makes the annual target easier to hit, because the hours arrive without a proposal attached.'
        }
      },
      {
        id: 'raise',
        h2: 'When to raise the rate',
        paras: [
          'The signal is not the market average, it is your calendar. When you are booked four to six weeks out and turning work away, the rate is below what the demand supports; raising it by 15% costs a client or two and usually leaves you with more income and fewer hours.',
          'Raise it for new clients first, keep existing ones on the old rate for a stated period, and tell them when it ends. A rate that jumps without notice reads as arbitrary; one that is announced three months ahead reads as a business.'
        ]
      }
    ],
    faq: [
      {
        q: 'What percentage of a developer’s week is billable?',
        a: 'Between 55% and 75% for most solo developers, lower while you are building a pipeline or maintaining a large codebase. The preset uses 70% billable, which is a defensible middle; your own time log beats any average.'
      },
      {
        q: 'Should the target be before or after tax?',
        a: 'After tax, if you are thinking about what lands in your account. The calculator adds the tax back on top to find the revenue the business needs. If you know your gross target, use the before-tax mode on the full calculator.'
      },
      {
        q: 'Does the rate include hosting and cloud costs?',
        a: 'They belong in the monthly fixed costs, along with tooling, insurance and accounting. Client hosting that is re-billed should not be in there, because it is a pass-through rather than a cost of your time.'
      },
      {
        q: 'How do I price a project rather than an hour?',
        a: 'Estimate the hours, multiply by the hourly rate, add a buffer for the work you have not seen, and round up. The buffer is not padding: it pays for the discovery, the third revision and the integration that was not in the brief.'
      },
      {
        q: 'Is a day rate just eight hours?',
        a: 'No. A day rate buys a day of your attention, not eight billable hours. If only five of those hours reach an invoice, the day rate has to cover the other three or the week runs at a loss.'
      }
    ],
    assumptions: [
      'A year has 260 weekdays; weekends are never billed.',
      'Fifteen vacation days, ten public holidays and five sick days are subtracted, leaving 230 working days.',
      'The non-billable share is a flat percentage of every working day; real weeks are lumpier.',
      'Tax is a single flat rate on profit, not a progressive calculation.',
      'Fixed costs are the same every month, including months with no client work.',
      'Percentage costs apply to revenue, not profit.'
    ],
    sources: 'Self-employment tax in the United States is 15.3% of net earnings (12.4% Social Security plus 2.9% Medicare, Internal Revenue Service Schedule SE), before federal income tax; the 260-weekday year and the flat non-billable share are planning conventions, not published statistics. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'graphic-designer',
    label: 'Graphic designer',
    hint: 'Revisions, software, file handover',
    crumb: 'Graphic designer rate calculator',
    appName: 'Graphic Designer Rate Calculator',
    title: 'Graphic Designer Rate Calculator — Pricing Revisions',
    ogTitle: 'Graphic Designer Rate Calculator',
    ogDescription: 'Set an hourly and project rate for design work that pays for revisions, software, pitching and the admin around the craft.',
    description: 'Work out the hourly and day rate a graphic designer needs, with software, fonts, pitching and revision rounds included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Design',
    h1: 'What a design hour has to earn',
    lede: 'Design is sold by the project and managed by the revision. The hours that decide whether the year works are the ones a client never sees: the pitch, the two directions that were rejected, the third round nobody budgeted for.',
    presetLabel: '$70,000 to keep, 28% tax, 35% of the week non-billable, $550 a month in costs.',
    presetNote: 'A solo designer with an Adobe subscription and a font library, working from home.',
    target: '70,000',
    taxPct: '28',
    nonBillPct: '35',
    fixedMonthly: '550',
    hoursPerDay: '8',
    variablePct: 3,
    nonBillHint: 'Pitching, proposals, file prep, client email, invoicing, portfolio upkeep. Design work generates a lot of it.',
    costHint: 'Creative software, fonts, stock images, cloud storage, insurance, accounting, a printer that works.',
    yearNote: '230 working days after time off; a third of the desk hours go to work nobody is invoiced for.',
    features: [
      'Rate from a take-home target',
      'A non-billable share that reflects pitching',
      'Software, fonts and stock in the fixed costs',
      'Hourly, day and month figures',
      'Project quote with a risk buffer',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'revisions',
        h2: 'The revision is the unit that hides the cost',
        paras: [
          'A logo project quoted at a fixed fee is a bet on how many rounds it takes. Two rounds is a project; five rounds is a subsidy. The fix is not a higher price but a stated scope: what is included, how many rounds are inside the fee, and what an additional round costs.',
          'Put the revision time in the estimate honestly. A brand identity that takes fifteen hours of design usually takes another ten of file preparation, exports, colour checks and the client’s font question. Those hours either sit inside the price or they come out of your evenings.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'Keeping {{target}} after tax at {{taxPct}}, with {{fixedMonthly}} a month in costs, means invoicing about {{revenue}} a year. Over {{billableHours}} billable hours — {{billableWeek}} a week — that is {{hourly}} an hour and {{daily}} a day, with {{netHour}} of each hour reaching you.',
          'That figure often surprises designers who compare it with the hourly rates agencies publish. An agency rate carries a studio, a creative director and a sales team; yours carries you, but it also carries the pitching, the software and the four weeks a year you do not work.'
        ]
      },
      {
        id: 'costs',
        h2: 'What the trade actually costs',
        paras: [
          'Creative software is the visible line, and it is not the expensive one. Fonts licensed for commercial use, stock images, mockup templates and a stock library that you use twice a year all add up. So does the printer, the colour-calibrated screen and the external drive that keeps three years of client work.',
          'Add professional insurance if you work with larger clients, an accountant at the end of the year, and a small budget for the portfolio maintenance that produces the next project. A designer whose portfolio stopped two years ago is competing on price.'
        ]
      },
      {
        id: 'pricing',
        h2: 'Price the outcome, then check it against the clock',
        paras: [
          'Clients buy a brand, a brochure or a campaign, not an hour. Quote the outcome, then divide by the hours you expect to confirm the quote is not a gift: {{daily}} a day for four days is a different number from a flat fee that sounded generous.',
          'Ask for a deposit — a third or a half — and tie the next payment to a milestone rather than to the client’s mood. Usage rights are a separate line: a design licensed for social media is not the same licence as one printed on packaging in three countries, and pricing them the same is how designers undercharge their best work.'
        ],
        callout: {
          b: 'Files are a deliverable, not a courtesy.',
          text: 'Source files and the licence to use the work are part of the price. Handing over an editable file for the original fee gives away the client’s reason to come back.'
        }
      },
      {
        id: 'raise',
        h2: 'Raising the rate without losing the client',
        paras: [
          'The first raise is the hardest. Announce it with the next project rather than mid-project, give a date, and let existing clients finish what they have started at the old rate. A 10% to 15% step every year or two keeps pace with costs without a confrontation.',
          'If a client cannot accept the new rate, that is information: the project was being won on price, and price is the one thing a solo designer cannot compete on for long.'
        ]
      }
    ],
    faq: [
      {
        q: 'Should I charge hourly or by the project?',
        a: 'Project pricing suits defined work and rewards efficiency; hourly suits ongoing support, retouching and work whose scope keeps moving. Most designers use both, with the hourly rate as the internal check on whether a project quote is viable.'
      },
      {
        q: 'How many revision rounds should be included?',
        a: 'Two is the common answer for identity and layout work, with additional rounds priced per round. What matters is that the number is written down and that the client knows the cost of going past it.'
      },
      {
        q: 'Do software subscriptions belong in the rate?',
        a: 'Yes, as fixed monthly costs. A creative suite, fonts and stock are the tools of the trade, and a rate that ignores them is a rate that quietly pays for them out of your income.'
      },
      {
        q: 'How is the day rate different from eight hours?',
        a: 'The day rate is the hourly rate times the desk hours in a day, including the share that is not billable. It prices a day of your attention, which is what a client booking a shoot or a workshop is buying.'
      },
      {
        q: 'What about usage and licensing fees?',
        a: 'They are separate from design time. A licence for a campaign that runs a year in one market is not the same as a perpetual licence for packaging, and pricing them identically leaves money on the table.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off, gives 230 working days.',
      'A flat non-billable share stands in for pitching, admin and file preparation.',
      'Tax is one flat rate on profit.',
      'Fixed costs are level across the year.',
      'Percentage costs apply to revenue.',
      'Licensing and usage fees are not modelled; the calculator prices time only.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE) is the basis for the tax default; the working-year and non-billable conventions are planning assumptions, not industry statistics. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'copywriter',
    label: 'Copywriter',
    hint: 'Research, revisions, per-word pricing',
    crumb: 'Copywriter rate calculator',
    appName: 'Copywriter Rate Calculator',
    title: 'Copywriter Rate Calculator — Per Word, Per Hour, Per Project',
    ogTitle: 'Copywriter Rate Calculator',
    ogDescription: 'Turn an income target into an hourly and per-project rate that pays for research, revisions and the briefs that go nowhere.',
    description: 'Work out the hourly and project rate a freelance copywriter needs, with research, revisions and non-billable time included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Copywriting',
    h1: 'What a thousand words has to earn',
    lede: 'Per-word pricing hides the two costs that decide a copywriter’s year: the research before the first sentence and the revisions after the last. The hourly rate underneath the word rate is what tells you whether the job is worth taking.',
    presetLabel: '$75,000 to keep, 27% tax, 35% of the week non-billable, $350 a month in costs.',
    presetNote: 'A writer with a laptop, a research subscription and no studio.',
    target: '75,000',
    taxPct: '27',
    nonBillPct: '35',
    fixedMonthly: '350',
    hoursPerDay: '8',
    variablePct: 2,
    nonBillHint: 'Pitching, briefs, research, interviews, editing, invoicing, and the proposals that never become work.',
    costHint: 'Research tools, cloud storage, a website, accounting, professional memberships, the occasional book.',
    yearNote: '230 working days; a third of the desk hours produce no invoice.',
    features: [
      'Rate from a take-home target',
      'Non-billable share for pitching and research',
      'Low fixed costs, as writing has few',
      'Hourly, day and month figures',
      'The hourly rate behind a per-word price',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'word-rate',
        h2: 'The word rate is a price for the finished piece',
        paras: [
          'A 1,000-word article at 20 cents a word is $200. If it takes three hours including the research and one revision, that is about $67 an hour. If the client sends a 40-page source document and asks for two rewrites, it is $40. The word rate did not change; the job did.',
          'That is why the hourly figure at the top of this page matters even to a writer who never bills by the hour. It is the floor under a word rate: divide the fee by the hours you expect, and if the result is below {{hourly}}, the word rate is too low for that brief.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'To keep {{target}} after {{taxPct}} tax and {{fixedMonthly}} a month in costs, the business needs about {{revenue}} of invoiced work. Over {{billableHours}} billable hours — {{billableWeek}} a week — that is {{hourly}} an hour, {{daily}} a day and {{monthly}} a month, with {{netHour}} of each hour reaching you.',
          'A writer who bills 20 hours a week and spends the rest on marketing is not failing at the craft; they are running a business with a 35% non-billable share. The rate is what makes that structure work.'
        ]
      },
      {
        id: 'research',
        h2: 'Research is the invisible half',
        paras: [
          'A feature that reads easily usually rests on interviews, two source documents and a fact-check. None of that appears in a word count. Quote for it explicitly — a research fee, a per-interview line, or a word rate that assumes two hours of reading per thousand words — or it is done for free.',
          'Interviews are worth scheduling in blocks. Three half-hour calls on one afternoon cost less in lost focus than three spread across a week, and the difference shows up in the hours the calculator divides by.'
        ]
      },
      {
        id: 'revisions',
        h2: 'Revisions, kill fees and the brief that changes',
        paras: [
          'Two rounds of revision inside the fee is a fair standard, with the scope of each round defined: line edits within the brief are one thing, a new angle is another. A third round should be priced, and a project cancelled after the research should carry a kill fee — 25% to 50% depending on how far it got.',
          'The most expensive brief is the one that keeps moving. If the audience, the offer or the tone changes after the first draft, that is a new project, not a revision, and saying so on the day is easier than saying it at invoicing.'
        ],
        callout: {
          b: 'Ghostwriting is priced differently.',
          text: 'A byline carries value for the client, and losing it costs you portfolio material. Ghostwritten work usually commands 20% to 30% more than the same piece under your own name.'
        }
      },
      {
        id: 'portfolio',
        h2: 'The work that produces the next job',
        paras: [
          'Portfolio upkeep, pitches and the sample you write for free to win a client all sit in the non-billable share. Keep that share honest: a writer who counts pitching as billable is comparing a rate against hours that were never invoiced, and the year comes up short.',
          'One habit pays for itself: keep a short record of each project’s hours. After ten projects the pattern is obvious, and the next quote is a calculation rather than a guess.'
        ]
      }
    ],
    faq: [
      {
        q: 'How do I set a per-word rate?',
        a: 'Start from the hourly rate on this page, estimate the hours a piece takes including research and revisions, multiply, then divide by the word count. The result is a per-word rate that actually funds the work.'
      },
      {
        q: 'Is 10 cents a word too low?',
        a: 'It depends on the hours behind it. At {{hourly}} an hour, a 1,000-word piece that takes two hours needs a fee of about twice that — far above 10 cents a word. The rate per word only makes sense against the time it takes.'
      },
      {
        q: 'Should I charge for research separately?',
        a: 'Either separately or inside a word rate built to cover it. What you should not do is quote a word rate that assumes the research is free, which is how experienced writers end up earning less per hour than beginners.'
      },
      {
        q: 'What is a fair kill fee?',
        a: 'A quarter of the fee if the project is cancelled before drafting, half if it is cancelled after. The point is to cover the research and the slot you reserved, not to punish the client.'
      },
      {
        q: 'Do I need business insurance as a writer?',
        a: 'Professional indemnity is rarely demanded below the corporate market, but it appears in publishing and financial work. If a client asks, price the policy into the fixed costs rather than absorbing it.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off.',
      'Non-billable time is a flat 35% of every working day.',
      'Tax is one flat rate on profit; deductions and bands are not modelled.',
      'Fixed costs are level through the year.',
      'Percentage costs apply to revenue, not profit.',
      'Kill fees, licensing and royalties are not modelled.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE); the working-year and non-billable conventions are planning assumptions rather than published statistics. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'photographer',
    label: 'Photographer',
    hint: 'Shoot days, edit days, gear and licensing',
    crumb: 'Photographer rate calculator',
    appName: 'Photographer Rate Calculator',
    title: 'Photographer Rate Calculator — Shoot Days, Edit Days and Gear',
    ogTitle: 'Photographer Rate Calculator',
    ogDescription: 'Price a shoot day so it pays for the edit, the gear, the insurance and the days with no bookings.',
    description: 'Work out the day rate a photographer needs, with editing time, gear replacement, insurance and quiet months included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Photography',
    h1: 'What a shoot day has to earn',
    lede: 'A shoot day is one day of work and two more of editing, culling, delivery and admin. The day rate that covers the visible day and not the invisible ones is the reason so many photographers are busy and broke at the same time.',
    presetLabel: '$90,000 to keep, 28% tax, 45% of the week non-billable, $1,200 a month in costs.',
    presetNote: 'Gear, insurance and a studio share make photography’s fixed costs heavier than most trades.',
    target: '90,000',
    taxPct: '28',
    nonBillPct: '45',
    fixedMonthly: '1,200',
    hoursPerDay: '9',
    variablePct: 4,
    nonBillHint: 'Editing, culling, delivery, enquiries, quotes, invoicing, marketing and portfolio work take nearly half the week.',
    costHint: 'Gear replacement, insurance, studio or location fees, editing software, cloud storage, a second body, backups.',
    yearNote: '230 working days at nine hours; 45% of the hours are not billable, which is normal for photography.',
    features: [
      'A non-billable share that covers editing',
      'Gear and insurance in the fixed costs',
      'Day rate from a take-home target',
      'Billable days and hours a year',
      'The shoot-to-edit ratio made explicit',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'edit',
        h2: 'The edit is the second day',
        paras: [
          'A full-day shoot typically produces three to five hours of culling and editing per hour of shooting, and a wedding or event can run longer. If the day rate only pays for the shoot, the edit is done at night for nothing. The preset here assumes 45% of desk time is not billable, a common figure for photography once editing and delivery are counted.',
          'The practical fix is to quote the deliverable, not the day: a package with a stated number of edited images, a delivery date and a fee that reflects both days. Clients compare day rates easily; they compare packages by what they receive.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'Keeping {{target}} at {{taxPct}} tax with {{fixedMonthly}} a month in costs needs about {{revenue}} of invoicing. Over {{billableHours}} billable hours — {{billableWeek}} a week — that is {{hourly}} an hour and {{daily}} for a nine-hour day, with {{netHour}} reaching you after costs and tax.',
          'Read the day rate as the price of a booked day, not of eight billable hours. If a wedding takes a ten-hour shoot and thirty hours of editing, the fee for it should be closer to four or five times the day rate, and the calendar will show why.'
        ]
      },
      {
        id: 'gear',
        h2: 'Gear is a running cost, whether or not you shoot',
        paras: [
          'A camera body has a working life of three to five years, and a professional one is used up sooner. Lenses, lights, stands, cards, batteries and the bag that carries them all have replacement cycles. Dividing the cost of a kit by its life gives a monthly figure that belongs in the fixed costs, next to insurance and cloud storage.',
          'Insurance is not optional in commercial work: equipment cover, public liability and often professional indemnity. A single event cancellation or a dropped lens can cost more than a year of premiums, and a client contract that requires cover will not wait for you to arrange it.'
        ]
      },
      {
        id: 'licensing',
        h2: 'Licensing is where the margin is',
        paras: [
          'A fee for a shoot pays for the day. A licence pays for the use. Commercial clients often need both, and they need them for a stated period, territory and medium. Pricing the licence separately is not aggressive; it is the difference between being paid for the work and being paid for the value of the work.',
          'Print, packaging and out-of-home campaigns are priced higher than social use for obvious reasons. Put the licence terms in the quote, including what happens after the term ends, and a client who wants to renew will come back to you rather than to the file.'
        ],
        callout: {
          b: 'The deposit protects the date.',
          text: 'A 30% to 50% deposit is standard for a booked date because the date is the thing being sold. Without it, a cancellation costs you the day and the enquiries you turned away.'
        }
      },
      {
        id: 'season',
        h2: 'Seasonality and the quiet months',
        paras: [
          'Wedding and event work clusters, and the annual target has to survive the winter. The flat non-billable share in this calculation is an average; the cash flow is not. A retainer with one or two commercial clients, or a portrait day once a month, smooths the trough without changing the rate.',
          'When the calendar is empty, the temptation is to discount. A discount teaches the market what the work is worth. Better to fill the time with the marketing that produces next season’s bookings, and to keep the rate where the year needs it.'
        ]
      }
    ],
    faq: [
      {
        q: 'How much editing time should a day rate cover?',
        a: 'Assume one to two hours of editing for every hour of shooting on commercial work, more for events and weddings. A day rate that covers only the shoot is a shoot rate, and it will not fund the year.'
      },
      {
        q: 'Should gear be in the rate or billed separately?',
        a: 'Either, but it must be somewhere. A monthly gear replacement figure in the fixed costs is the simplest; a separate equipment line on the invoice is clearer to some clients and easier to justify.'
      },
      {
        q: 'What deposit is normal?',
        a: 'Between 30% and 50% for a booked date, with the balance due before or on delivery. The deposit compensates for the date being held and for enquiries turned away.'
      },
      {
        q: 'Can I charge for licensing separately?',
        a: 'Yes, and on commercial work you should. The shoot fee pays for the day; the licence pays for the use — period, territory and medium. Bundling them gives away the more valuable half.'
      },
      {
        q: 'Why is the hourly rate lower than my day rate divided by nine?',
        a: 'Because the day rate includes the non-billable share of the day, while the hourly rate is revenue divided by billable hours. Both are on the page so the difference is visible rather than hidden.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off.',
      'A 45% non-billable share, which covers editing, delivery and enquiries.',
      'Tax is one flat rate on profit.',
      'Gear replacement is spread evenly through the year rather than bought in lumps.',
      'Percentage costs cover payment processing and platform fees.',
      'Licensing, prints and album sales are not modelled.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE); insurance and gear-replacement figures are planning placeholders to be replaced with your own quotes. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'video-editor',
    label: 'Video editor',
    hint: 'Footage ratios, revisions, storage',
    crumb: 'Video editor rate calculator',
    appName: 'Video Editor Rate Calculator',
    title: 'Video Editor Rate Calculator — Footage Ratios and Revision Rounds',
    ogTitle: 'Video Editor Rate Calculator',
    ogDescription: 'Price editing time so it pays for the footage nobody warned you about, the revisions, the storage and the quiet months.',
    description: 'Work out the hourly and project rate a video editor needs, with footage ratios, revisions, storage and software included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Video editing',
    h1: 'What an editing hour has to earn',
    lede: 'Editing is priced by the finished minute and paid by the hour it takes to get there. The ratio between the two — two hours of footage for a one-minute cut, or twenty — is the number that decides whether a project is profitable.',
    presetLabel: '$95,000 to keep, 29% tax, 35% of the week non-billable, $700 a month in costs.',
    presetNote: 'Software, storage and a machine that can keep up, without a studio.',
    target: '95,000',
    taxPct: '29',
    nonBillPct: '35',
    fixedMonthly: '700',
    hoursPerDay: '8',
    variablePct: 3,
    nonBillHint: 'Client calls, review rounds, media management, exports, invoicing and the pitches that go nowhere.',
    costHint: 'Editing software, cloud storage, drives, a workstation on a replacement cycle, music licensing, accounting.',
    yearNote: '230 working days at eight hours; a third of the desk time is not billable.',
    features: [
      'Rate from a take-home target',
      'Non-billable share for calls and media admin',
      'Storage and software in the fixed costs',
      'Hourly, day and month figures',
      'Project quote with a risk buffer',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'ratio',
        h2: 'The footage ratio decides the job',
        paras: [
          'A corporate interview with two cameras might give two hours of footage for a three-minute film. A documentary can give eighty hours for twenty minutes. The hourly rate is the same; the project is not, and a quote made without asking for the footage volume is a guess dressed as a price.',
          'Ask for the ratio before quoting: hours of footage, number of cameras, whether the audio is clean, whether there are graphics, and how many people will comment on the cut. Those five answers move an estimate more than the day rate does.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'To keep {{target}} after {{taxPct}} tax and {{fixedMonthly}} a month in costs, the business needs about {{revenue}} of invoice value. Over {{billableHours}} billable hours — {{billableWeek}} a week — that is {{hourly}} an hour, {{daily}} a day and {{monthly}} a month, with {{netHour}} reaching you.',
          'Editors often quote a day rate and then work the evening to finish. The day rate at {{daily}} is what the day has to be worth; if the cut is not done by then, the problem is the estimate, not the rate.'
        ]
      },
      {
        id: 'storage',
        h2: 'Storage and the machine',
        paras: [
          'Editing is one of the few trades where the tools wear out at a predictable rate and the storage grows every month. A working drive, a backup drive and an off-site copy are the minimum for client footage; losing a wedding is not a service failure, it is a legal one.',
          'Put the replacement cost of the workstation and the drives in the monthly fixed costs, and count the cloud subscription as a cost of doing business rather than a personal expense. The tax treatment differs, but the cash does not.'
        ]
      },
      {
        id: 'revisions',
        h2: 'Review rounds and the version that comes back',
        paras: [
          'One review round inside the fee and a second priced is a workable standard; unlimited revisions is a subscription to someone else’s indecision. Ask for consolidated feedback — comments in one document, from one person — and say so in the quote, because five parallel opinions are five projects.',
          'Music and stock licensing belong in the project price, not in your costs. A client who wants a commercial track needs a licence that covers the use, and the fee for it passes through with a small margin for the administration.'
        ],
        callout: {
          b: 'Delivery is a specification.',
          text: 'Codec, aspect ratio, captions and the number of versions are deliverables. Each extra version for each platform is editing time, and it should be priced as such.'
        }
      },
      {
        id: 'raise',
        h2: 'Getting off the low end',
        paras: [
          'The bottom of the editing market is crowded with per-minute pricing that assumes no revisions and no media management. The way out is not to undercut further but to specialise: a niche — explainer videos, product films, social cutdowns — supports a higher rate because the client is buying a result they cannot easily compare.',
          'Once the calendar is full, raise the rate for new work. {{hourly}} an hour is a planning figure, not a ceiling; it is what the year needs, and a fuller calendar means the market will pay more.'
        ]
      }
    ],
    faq: [
      {
        q: 'Should I charge by the finished minute or by the hour?',
        a: 'By the hour for work whose footage you have not seen, by the minute for a repeatable format with a known ratio. Most editors use a project fee built from hours and a per-minute sanity check.'
      },
      {
        q: 'How many revisions should be included?',
        a: 'One or two rounds inside the fee, with consolidated feedback and a price for further rounds. Unlimited revisions is the fastest way to turn a profitable project into an hourly loss.'
      },
      {
        q: 'How do I handle music licensing?',
        a: 'License per project and pass the cost through, with the licence covering the intended use. A track licensed for a personal video is not licensed for an advert, and the client should be told which one they are paying for.'
      },
      {
        q: 'Do storage and drives count as business costs?',
        a: 'Yes. Client footage needs a working drive, a backup and an off-site copy, and the drives are replaced on a cycle. Spread the cost across the year in the fixed monthly figure.'
      },
      {
        q: 'What is a realistic footage ratio to quote from?',
        a: 'Two to five hours of footage per finished minute for corporate work, far more for documentary. Ask before quoting; the ratio is the largest single uncertainty in the price.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off.',
      'Non-billable time is a flat 35% of the working day.',
      'Tax is one flat rate on profit.',
      'Hardware and storage are spread evenly through the year.',
      'Percentage costs cover payment processing.',
      'Music and stock licensing are passed through, not modelled.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE); footage ratios and revision norms are working conventions, not published standards. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'virtual-assistant',
    label: 'Virtual assistant',
    hint: 'Hour blocks, availability, small costs',
    crumb: 'Virtual assistant rate calculator',
    appName: 'Virtual Assistant Rate Calculator',
    title: 'Virtual Assistant Rate Calculator — Hour Blocks and Availability',
    ogTitle: 'Virtual Assistant Rate Calculator',
    ogDescription: 'Work out the hourly rate a virtual assistant needs when clients buy hour blocks and the week is spent between several of them.',
    description: 'Work out the hourly rate a virtual assistant needs from a take-home target, with admin, tools and unpaid availability included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Virtual assistance',
    h1: 'What a billable hour of support has to earn',
    lede: 'A virtual assistant sells hours in blocks, but the week is not a block: onboarding a new client, keeping three calendars straight and the admin of being a business all come out of the same time. The rate has to cover them.',
    presetLabel: '$48,000 to keep, 25% tax, 20% of the week non-billable, $250 a month in costs.',
    presetNote: 'A low-overhead trade: the cost base is small, and the rate is decided mostly by how many hours can actually be sold.',
    target: '48,000',
    taxPct: '25',
    nonBillPct: '20',
    fixedMonthly: '250',
    hoursPerDay: '8',
    variablePct: 2,
    nonBillHint: 'Onboarding, invoicing, client admin, sales calls and the gaps between blocks. Lower than most trades, but not zero.',
    costHint: 'Scheduling and project tools, cloud storage, a phone line, accounting, payment fees.',
    yearNote: '230 working days; 80% of the desk hours are billable, which is high but achievable when clients buy blocks.',
    features: [
      'Rate from a take-home target',
      'A modest non-billable share for a low-admin trade',
      'Small fixed costs, itemised',
      'Hourly, week and month figures',
      'Billable hours a year, the real constraint',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'hours',
        h2: 'The constraint is sellable hours, not the rate',
        paras: [
          'A virtual assistant’s costs are low and the rate is set by the market within a range. The number that decides the year is how many hours can be sold — {{billableHours}} here, {{billableWeek}} a week. At {{hourly}} an hour the business invoices about {{revenue}} and leaves {{target}} to keep after the {{taxPct}} tax.',
          'That is why packages beat hourly billing in this trade. A retainer of twenty hours a month per client at a slightly lower rate gives a predictable base, and the hours arrive without a new sale each time. Three such clients is a business; thirty one-hour errands is a scramble.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'With {{fixedMonthly}} a month in costs and {{taxPct}} going to tax, the rate that funds {{target}} of take-home is {{hourly}} an hour, {{daily}} for a day at the desk and {{monthly}} a month. Of each hour, {{netHour}} reaches you.',
          'If the market rate in your niche is below that figure, the answer is not to work more cheaply — it is to sell a narrower service at a higher rate, or to add a second client type. The calculator shows the gap; the strategy is how it closes.'
        ]
      },
      {
        id: 'boundaries',
        h2: 'Availability is the hidden cost',
        paras: [
          'Clients buy access as much as tasks. Being on call for a client between 9 and 6 makes the other hours harder to sell, even when they are not billed. A block of hours sold as “within the day, Monday to Thursday” is worth more than the same block sold as “anytime”, because the second one quietly reserves the week.',
          'Written boundaries protect the rate: response times, working hours, the channel to use, and what happens when a request falls outside the block. None of that is unfriendly; it is what makes the hourly figure achievable.'
        ]
      },
      {
        id: 'tools',
        h2: 'Small costs that still matter',
        paras: [
          'Scheduling, project management, cloud storage, a business phone number and an accountant are the whole cost base for most assistants, and they are small. The one that grows is the payment processor: 3% of revenue is a real line when the revenue is {{revenue}}, and it belongs in the fixed or percentage costs rather than in the client’s invoice.',
          'Insurance is worth a look once a client shares credentials or handles their customers’ data. A basic professional liability policy is inexpensive and turns a difficult conversation into a document.'
        ],
        callout: {
          b: 'Scope is the leak.',
          text: 'A task that takes four minutes but was not in the agreement is still four minutes, forty times a month. Say what is included and quote the rest.'
        }
      },
      {
        id: 'growth',
        h2: 'Raising the rate as the calendar fills',
        paras: [
          'The move from {{hourly}} to a higher figure is easiest with new clients, and easiest of all when the service is specific: inbox management, bookkeeping support, executive assistance, a particular industry. A generalist competes with everyone; a specialist competes with a handful.',
          'Raise the rate for new clients first, keep existing ones for a stated period, and let the older clients decide. The ones who stay are the ones who valued the work rather than the price.'
        ]
      }
    ],
    faq: [
      {
        q: 'What is a fair hourly rate for a virtual assistant?',
        a: 'It depends on the service and the market, but the useful starting point is the figure this page produces from your income target. If the market will not pay it, the answer is a narrower service, not a longer week.'
      },
      {
        q: 'Should I sell hours or packages?',
        a: 'Packages with a monthly block, priced at the hourly rate or slightly below it, give a predictable base. Hourly work fills the gaps. Most assistants use both, with the block as the default.'
      },
      {
        q: 'How many hours a week can I really bill?',
        a: 'Twenty-five to thirty billable hours is realistic for a full-time assistant with several clients; the rest goes to onboarding, admin and the gaps between blocks. The preset assumes {{billableWeek}} a week.'
      },
      {
        q: 'Do I need insurance?',
        a: 'It is rarely required, but it is cheap and it answers the question a client asks when they hand over access to their accounts. Professional liability and cyber cover are the two worth pricing.'
      },
      {
        q: 'How do I stop scope creep?',
        a: 'Put the included tasks in writing, name the response times, and quote anything outside the agreement before doing it. The conversation is easier before the work than after the invoice.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off.',
      'A 20% non-billable share, which assumes clients buy blocks rather than single errands.',
      'Tax is one flat rate on profit.',
      'Fixed costs are level through the year.',
      'Percentage costs apply to revenue.',
      'Subcontracting and team costs are not modelled.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE); the non-billable share and cost figures are planning assumptions to be replaced with your own. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'consultant',
    label: 'Consultant',
    hint: 'Day rates, proposals, travel',
    crumb: 'Consultant rate calculator',
    appName: 'Consultant Rate Calculator',
    title: 'Consultant Rate Calculator — Day Rates and Unpaid Proposals',
    ogTitle: 'Consultant Rate Calculator',
    ogDescription: 'Set a day rate that pays for proposals, travel, research and the gaps between engagements.',
    description: 'Work out the day rate an independent consultant needs, with unpaid proposals, travel, research and slow months included. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Consulting',
    h1: 'What a consulting day has to earn',
    lede: 'A consultant’s calendar is sold in days and spent in proposals. The rate has to carry the weeks between engagements, the reading that makes the advice worth paying for, and the travel that is never on an invoice.',
    presetLabel: '$140,000 to keep, 32% tax, 45% of the week non-billable, $800 a month in costs.',
    presetNote: 'A senior independent with a high target and a long sales cycle.',
    target: '140,000',
    taxPct: '32',
    nonBillPct: '45',
    fixedMonthly: '800',
    hoursPerDay: '9',
    variablePct: 0,
    nonBillHint: 'Proposals, discovery, research, writing, travel and business development. Nearly half the week at a senior level.',
    costHint: 'Travel, professional memberships, research subscriptions, insurance, accounting, a coworking desk.',
    yearNote: '230 working days at nine hours; 45% is non-billable, which is normal when proposals are long and unpaid.',
    features: [
      'A non-billable share that includes proposals',
      'Day rate from a take-home target',
      'Travel, insurance and research in the costs',
      'Billable days and hours a year',
      'Hourly rate as the internal check',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Day rate', v: '{{daily}}' },
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'proposals',
        h2: 'The proposal is the product nobody pays for',
        paras: [
          'A senior consultant may write several proposals for every engagement won, each one a day of diagnosis and drafting. At a 45% non-billable share, {{billableHours}} hours a year are billable — {{billableWeek}} a week. That is the capacity the day rate divides into, and it is why a consultant’s day rate looks high next to an employee’s daily pay.',
          'Charging for discovery is the single change that most improves the economics. A paid diagnostic — a fixed fee for a week of interviews and a written recommendation — filters out the enquiries that were never going to become work and pays for the ones that do.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'To keep {{target}} after {{taxPct}} tax with {{fixedMonthly}} a month in costs, the practice needs to invoice about {{revenue}} a year. Over {{billableHours}} billable hours, that is {{hourly}} an hour and {{daily}} for a nine-hour day; {{netHour}} of each hour reaches you.',
          'The day rate is the number to quote, not the hourly rate. Clients buy days and half-days, and a day rate of {{daily}} signals a different kind of engagement from an hourly figure that invites comparison with staff costs.'
        ]
      },
      {
        id: 'gaps',
        h2: 'The gaps between engagements',
        paras: [
          'Independent consulting is not a continuous stream of days. A quarter with two heavy months and one empty one is normal, and the non-billable share is where the empty weeks live. That is also why a retainer — a fixed monthly fee for availability and a set number of days — is worth more than the same revenue in project fees.',
          'Price the retainer so that the reserved days are paid for whether or not they are used. Otherwise the client has bought an option on your calendar and paid for nothing when they do not exercise it.'
        ],
        callout: {
          b: 'Travel is time and money.',
          text: 'A day on site can cost a day of travel each way. Charge for travel days at a reduced rate or build them into the project fee — but do not pretend they are free.'
        }
      },
      {
        id: 'costs',
        h2: 'A light cost base with a few heavy lines',
        paras: [
          'Consulting has few fixed costs and a couple of large ones: travel, insurance and the research and memberships that keep the advice current. A professional indemnity policy is close to mandatory once you advise companies, and it is priced against revenue, so it grows with the practice.',
          'Subcontractors change the arithmetic. If you bring in a specialist, you are paying their rate and charging yours, and the margin has to cover the coordination. Put them in the percentage costs at the share of revenue they represent.'
        ]
      },
      {
        id: 'value',
        h2: 'Day rate or value price',
        paras: [
          'A day rate is easy to defend and easy to compare. Value pricing — a fee tied to the outcome, such as a percentage of the saving — can earn far more on the right engagement and nothing on the wrong one. Most independents use a day rate for work whose outcome is uncertain and a fixed fee for work with a clear deliverable.',
          'Whatever the model, the floor is the same: the fee has to exceed {{daily}} per day spent, or the practice is subsidising the client. The calculator exists to keep that floor visible when a tempting project appears.'
        ]
      }
    ],
    faq: [
      {
        q: 'What day rate should a consultant charge?',
        a: 'Start from the income you need to keep, add tax and costs, divide by the billable days the year actually offers, and check the result against the market. At the preset figures the day rate is {{daily}}, which is a senior independent’s number, not an employee’s.'
      },
      {
        q: 'Should I charge for proposals?',
        a: 'Charge for discovery and diagnostics; keep short proposals free. An unpaid day of diagnosis per proposal is a real cost, and a paid diagnostic converts better because both sides have committed something.'
      },
      {
        q: 'How do I handle travel?',
        a: 'Charge travel days at a reduced day rate or include them in a project fee, and bill expenses at cost. A day in transit is a day not sold, and pretending otherwise means the rate has to cover it silently.'
      },
      {
        q: 'Is a retainer better than project work?',
        a: 'For cash flow, yes. A monthly retainer that reserves days pays for availability, which is what the client is really buying. Price it so unused days are not refunded.'
      },
      {
        q: 'Do I need professional indemnity insurance?',
        a: 'Most corporate clients will ask for it, and some contracts require a minimum cover. It is priced against revenue, so put it in the fixed costs and review it each year.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off.',
      'A 45% non-billable share, reflecting long sales cycles and unpaid proposals.',
      'Tax is one flat rate on profit; progressive bands are not modelled.',
      'Fixed costs are level through the year, including empty months.',
      'Subcontractor costs are not modelled unless entered as a percentage.',
      'Travel days are not separately priced.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE); the proposal ratio and non-billable share are planning assumptions, not published averages. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  },
  {
    slug: 'tutor',
    label: 'Tutor',
    hint: 'Evening sessions, seasonal demand, packages',
    crumb: 'Tutor rate calculator',
    appName: 'Tutor Rate Calculator',
    title: 'Tutor Rate Calculator — Evening Sessions and Seasonal Demand',
    ogTitle: 'Tutor Rate Calculator',
    ogDescription: 'Work out the hourly rate a private tutor needs when sessions happen after school and the summer is quiet.',
    description: 'Work out the hourly rate a private tutor needs from a take-home target, with travel, materials and the hours that cannot be sold. Free, nothing uploaded.',
    eyebrow: 'Freelancing · Tutoring',
    h1: 'What a tutoring hour has to earn',
    lede: 'Tutoring has one of the smallest cost bases of any trade and one of the tightest calendars: sessions happen after school, at weekends and around exam season. The rate is decided less by overheads than by how few hours can actually be sold.',
    presetLabel: '$55,000 to keep, 22% tax, 30% of the week non-billable, $200 a month in costs.',
    presetNote: 'Six desk hours a day and a low cost base: the rate is driven by the hours the calendar allows.',
    target: '55,000',
    taxPct: '22',
    nonBillPct: '30',
    fixedMonthly: '200',
    hoursPerDay: '6',
    variablePct: 3,
    nonBillHint: 'Planning lessons, marking, travel between students, parent messages, scheduling and the no-shows.',
    costHint: 'Materials, practice papers, a scheduling tool, travel, a background check, insurance.',
    yearNote: '230 working days at six hours, because sessions cluster after school and at weekends.',
    features: [
      'Rate from a take-home target',
      'A six-hour day, as tutoring calendars allow',
      'Travel and materials in the fixed costs',
      'Hourly and monthly figures',
      'Package and cancellation pricing',
      'Calculated in the browser, nothing stored'
    ],
    facts: [
      { k: 'Hourly rate', v: '{{hourly}}' },
      { k: 'A three-session day', v: '{{daily}}' },
      { k: 'Billable hours', v: '{{billableHours}} a year' },
      { k: 'Revenue needed', v: '{{revenue}}' },
      { k: 'You keep', v: '{{takeHome}}' },
      { k: 'Per billable hour', v: '{{netHour}}' }
    ],
    sections: [
      {
        id: 'calendar',
        h2: 'The calendar is the constraint',
        paras: [
          'A tutor cannot fill a working day the way a developer can. Sessions run from four in the afternoon, and the school day is when the students are unavailable. That is why the preset assumes six desk hours and {{billableHours}} billable hours a year — and why the rate that funds {{target}} comes out at {{hourly}} an hour, higher than most people expect for tutoring.',
          'The number is not a market claim; it is what the arithmetic needs. If the local market pays less, the route to the target is more sessions per week, group sessions, or a specialised niche — not a lower rate that quietly adds a second job.'
        ]
      },
      {
        id: 'numbers',
        h2: 'The numbers this page carries',
        paras: [
          'At {{taxPct}} tax and {{fixedMonthly}} a month in costs, {{target}} of take-home needs about {{revenue}} of invoiced sessions. Across {{billableHours}} billable hours that is {{hourly}} an hour, {{monthly}} a month, and {{netHour}} per hour after tax and costs.',
          'Six billable hours at that rate is {{daily}}; three one-hour sessions is half of it. Read alongside the calendar, that is the useful sanity check: if a day of three sessions does not cover the target’s daily share, the week is not full enough for the year to work.'
        ]
      },
      {
        id: 'packages',
        h2: 'Packages, cancellations and the no-show',
        paras: [
          'A block of ten sessions paid in advance gives a predictable month and reduces the administrative load. Price the block at the hourly rate, not below it: the benefit is scheduling certainty, not a discount. Where a discount is offered, it should buy a commitment — a term, a fixed weekly slot — not just a larger payment.',
          'A cancellation policy is part of the price. Twenty-four hours’ notice is standard; without it, a student who cancels twice a month costs the tutor the slot and the income. Say it at the first session, in writing.'
        ]
      },
      {
        id: 'travel',
        h2: 'Travel between students',
        paras: [
          'An hour of tutoring that requires forty minutes of driving earns less than one that does not, and the travel sits in the non-billable share rather than in the rate. Two fixes: cluster students geographically, or charge a travel fee for homes beyond a stated radius. Online sessions remove the problem entirely and are usually priced the same.',
          'Materials and practice papers are a small cost that creeps: printing, subscription question banks, past papers. Put them in the monthly figure so they are paid for by the rate rather than out of the month.'
        ],
        callout: {
          b: 'Seasonality is real.',
          text: 'Demand peaks before exams and falls in the summer. Build a reserve in the strong months, or sell a summer programme, rather than discounting in the quiet one.'
        }
      },
      {
        id: 'specialise',
        h2: 'Specialising raises the ceiling',
        paras: [
          'A general tutor competes with every other graduate. A tutor who owns a subject, a level and an exam board — advanced calculus, a particular language qualification, a specific admissions test — can charge for the result rather than the hour.',
          'That specialism also justifies the figure the calculator produces. {{hourly}} an hour is a professional rate for expert tuition; it is not a claim about what any tutor should charge, and the market for a first-year undergraduate helping with homework is a different one.'
        ]
      }
    ],
    faq: [
      {
        q: 'How much should a private tutor charge?',
        a: 'Enough that a realistic number of sessions funds the income you need. At the preset figures the rate is {{hourly}} an hour, which reflects a six-hour day and a 30% non-billable share. Specialists charge more; the arithmetic is the same.'
      },
      {
        q: 'Why is the hourly rate higher than what local tutors charge?',
        a: 'Because it has to fund tax, costs, unpaid planning and a calendar that cannot be filled all day. If the local market pays less, the answer is more sessions, group sessions or a specialism — not a rate that makes the year impossible.'
      },
      {
        q: 'Should I sell packages?',
        a: 'Yes, for the scheduling certainty. Price them at the hourly rate or very close to it; a discount should buy a term’s commitment, not just a larger payment.'
      },
      {
        q: 'What about cancellations?',
        a: 'A twenty-four-hour notice policy, written down and applied consistently, is standard. Without one, cancellations come out of your income rather than the student’s schedule.'
      },
      {
        q: 'Do online sessions cost less?',
        a: 'They cost less to deliver, since there is no travel, but they are usually priced the same. The saving is your time, which is the scarce input, not a reason to discount.'
      }
    ],
    assumptions: [
      'A 260-weekday year, less 30 days off.',
      'A six-hour working day, because sessions cluster after school.',
      'A 30% non-billable share for planning, marking and travel.',
      'Tax is one flat rate on profit.',
      'Fixed costs are level through the year; seasonality is not modelled.',
      'Group sessions and course sales are not modelled.'
    ],
    sources: 'US self-employment tax of 15.3% on net earnings (Internal Revenue Service Schedule SE); the six-hour day and non-billable share are planning assumptions for a tutoring calendar, not published statistics. Read 13 December 2026.',
    legalSubject: 'your own pricing'
  }
];
