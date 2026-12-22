import { type LendingRule } from "./incomeBorrowing";

/**
 * How lenders in each country limit a home loan, for the borrowing power tool.
 *
 * Every figure was read at the page linked above its country. When updating
 * one, check the link again, change the country's `lendingNote` in the locale
 * file to match, and move `LENDING_RULES_CHECKED` only once all were checked.
 *
 * Some rules change on known dates or drift with interest rates:
 * - NZ: `lowestTestRate` is the big banks' own test rate, which moves often.
 * - KR: the points added are reset every half year.
 * - ID: the card repayment is a temporary minimum, set until 30 June 2027.
 *
 * Left out because this model would mislead: the Netherlands (a table by
 * income and rate, replaced every January), Switzerland (needs the value of
 * the home), Sweden and Czechia (no limit on income in force), and Mexico (no
 * official or bank source found).
 */
export const LENDING_RULES_CHECKED = "December 2026";

/** Where no card rule was found. An assumption, and shown to the user as one. */
const ASSUMED_CARD = { percent: 5, of: "balance", assumed: true } as const;

const COUNTRY_RULES: LendingRule[] = [
  // https://www.apra.gov.au/news-and-publications/update-apras-macroprudential-settings-november-2026
  // Card: the example in https://www.apra.gov.au/practice-guides/apg-223
  {
    code: "AU",
    currencyCode: "AUD",
    source: "APRA",
    incomeMultiple: { times: 6, of: "gross", counts: "allDebt" },
    addedPoints: 3,
    maxYears: 30,
    card: { percent: 3, of: "limit" },
  },
  // https://www.kiwibank.co.nz/personal-banking/home-loans/guides/debt-to-income-ratios/
  // Test rate: https://www.interest.co.nz/banking/141497/
  {
    code: "NZ",
    currencyCode: "NZD",
    source: "Reserve Bank of New Zealand, interest.co.nz",
    incomeMultiple: { times: 6, of: "gross", counts: "allDebt" },
    addedPoints: 0,
    lowestTestRate: 7.1,
    maxYears: 30,
    card: { percent: 3, of: "limit", assumed: true },
  },
  // https://selling-guide.fanniemae.com/sel/b3-6-02/debt-income-ratios
  // Card: https://selling-guide.fanniemae.com/sel/b3-6-05/monthly-debt-obligations
  {
    code: "US",
    currencyCode: "USD",
    source: "Fannie Mae",
    debtShare: { percent: 45, of: "gross" },
    addedPoints: 0,
    maxYears: 30,
    card: { percent: 5, of: "balance" },
  },
  // https://www.cmhc-schl.gc.ca/professionals/project-funding-and-mortgage-financing/mortgage-loan-insurance/calculating-gds-tds
  // https://www.osfi-bsif.gc.ca/en/supervision/financial-institutions/banks/minimum-qualifying-rate-uninsured-mortgages
  {
    code: "CA",
    currencyCode: "CAD",
    source: "CMHC, OSFI",
    debtShare: { percent: 44, of: "gross" },
    housingShare: { percent: 39, of: "gross" },
    addedPoints: 2,
    lowestTestRate: 5.25,
    maxYears: 30,
    card: { percent: 3, of: "balance" },
  },
  // https://www.fca.org.uk/publication/finalised-guidance/fg26-11.pdf
  // Rate test: https://www.fca.org.uk/publication/discussion/dp25-2.pdf
  // Card and term: https://danskebank.co.uk/intermediaries/england/lending-criteria/affordability
  {
    code: "GB",
    currencyCode: "GBP",
    source: "FCA, Bank of England",
    incomeMultiple: { times: 4.5, of: "gross", counts: "newLoan" },
    addedPoints: 1,
    maxYears: 40,
    card: { percent: 3, of: "balance" },
  },
  // https://www.centralbank.ie/consumer-hub/explainers/what-are-the-mortgage-measures
  {
    code: "IE",
    currencyCode: "EUR",
    source: "Central Bank of Ireland",
    incomeMultiple: { times: 3.5, of: "gross", counts: "newLoan" },
    addedPoints: 2,
    maxYears: 35,
    card: ASSUMED_CARD,
  },
  {
    code: "IE_FIRST",
    currencyCode: "EUR",
    source: "Central Bank of Ireland",
    incomeMultiple: { times: 4, of: "gross", counts: "newLoan" },
    addedPoints: 2,
    maxYears: 35,
    card: ASSUMED_CARD,
  },

  // MAS Notice 645 (August 2025) and Financial Stability Review 2026
  // https://www.mas.gov.sg/regulation/explainers/new-housing-loans/loan-tenure-and-loan-to-value-limits
  {
    code: "SG",
    currencyCode: "SGD",
    source: "MAS",
    debtShare: { percent: 55, of: "gross" },
    addedPoints: 0,
    lowestTestRate: 4,
    maxYears: 35,
    card: { percent: 3, of: "balance" },
  },
  // https://www.hkma.gov.hk/eng/smart-consumers/mortgages/
  // HKMA says only "income"; take-home pay is the more cautious reading.
  {
    code: "HK",
    currencyCode: "HKD",
    source: "HKMA",
    debtShare: { percent: 50, of: "net" },
    addedPoints: 0,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.cimb.com.my/en/personal/life-goals/credit-and-debt/how-much-debt-is-too-much-understanding-dsr-debt-service-ratio-in-malaysia.html
  // Card: https://www.bnm.gov.my/documents/20124/938039/credit_card_and_credit_card-i_PD.pdf
  {
    code: "MY",
    currencyCode: "MYR",
    source: "CIMB, Bank Negara Malaysia",
    typical: true,
    debtShare: { percent: 60, of: "net" },
    addedPoints: 0,
    maxYears: 35,
    card: { percent: 5, of: "balance" },
  },
  // https://www.korea.kr/news/policyNewsView.do?newsId=148970085
  // Added points: https://www.heraldk.com/article/2026062923213382321
  {
    code: "KR",
    currencyCode: "KRW",
    source: "Financial Services Commission",
    debtShare: { percent: 40, of: "gross" },
    addedPoints: 3,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://bankofbaroda.bank.in/loans/home-loan/baroda-home-loan
  {
    code: "IN",
    currencyCode: "INR",
    source: "Bank of Baroda",
    typical: true,
    debtShare: {
      percent: 75,
      of: "net",
      bands: [
        { below: 25_000, percent: 40 },
        { below: 50_000, percent: 60 },
        { below: 100_000, percent: 65 },
        { below: 200_000, percent: 70 },
      ],
    },
    addedPoints: 0,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.krungsri.com/th/krungsri-the-coach/loan/mortgages/calculate-salary-for-home-loan
  // Card: https://www.bot.or.th/content/dam/bot/documents/th/statistics/dms/financial-institutions/lpc_20190625.pdf
  // The bank mixes net and total income; take-home pay is the cautious reading.
  {
    code: "TH",
    currencyCode: "THB",
    source: "Krungsri, Bank of Thailand",
    typical: true,
    debtShare: { percent: 40, of: "net" },
    addedPoints: 0,
    maxYears: 30,
    card: { percent: 10, of: "balance" },
  },
  // https://www.rumah123.com/kpr/kemampuan-kpr/
  // https://www.ocbc.id/id/article/2024/04/23/ajukan-kpr-tapi-masih-punya-pinjaman
  {
    code: "ID",
    currencyCode: "IDR",
    source: "OCBC Indonesia, Rumah123",
    typical: true,
    debtShare: { percent: 30, of: "net" },
    addedPoints: 0,
    card: { percent: 5, of: "balance" },
  },
  // https://www.metrobank.com.ph/articles/learn/beginners-guide-home-loan-application-process
  // https://www.chinabank.ph/the-5cs-of-credit
  {
    code: "PH",
    currencyCode: "PHP",
    source: "Metrobank, Chinabank",
    typical: true,
    debtShare: { percent: 35, of: "gross" },
    addedPoints: 0,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.flat35.com/loan/lineup/flat35/conditions/index.html
  {
    code: "JP",
    currencyCode: "JPY",
    source: "Flat 35 (Japan Housing Finance Agency)",
    debtShare: {
      percent: 35,
      of: "gross",
      bands: [{ below: 4_000_000 / 12, percent: 30 }],
    },
    addedPoints: 0,
    maxYears: 35,
    card: ASSUMED_CARD,
  },

  // https://www.assemblee-nationale.fr/dyn/opendata/RINFANR5L17B2983.html
  {
    code: "FR",
    currencyCode: "EUR",
    source: "HCSF",
    debtShare: { percent: 35, of: "net" },
    addedPoints: 0,
    maxYears: 25,
    card: ASSUMED_CARD,
  },
  // https://www.belfius.be/common/FR/multimedia/MMDownloadableFile/Borrow/MMDF_Prospectus_woonkrediet.pdf
  {
    code: "BE",
    currencyCode: "EUR",
    source: "Belfius",
    typical: true,
    debtShare: { percent: 33, of: "net" },
    addedPoints: 0,
    card: ASSUMED_CARD,
  },
  // https://www.esrb.europa.eu/pub/pdf/other/Esrb.notification260702_Othermacroprudentialmeasures_PT~155a9efa59.en.pdf
  // https://eco.sapo.pt/descodificador/agosto-traz-novas-regras-para-quem-pedir-credito-ao-banco-saiba-o-que-muda/
  {
    code: "PT",
    currencyCode: "EUR",
    source: "Banco de Portugal",
    debtShare: { percent: 45, of: "net" },
    addedPoints: 1.5,
    maxYears: 35,
    card: ASSUMED_CARD,
  },
  // https://www.fmsg.at/en/publications/press-releases/2025/44th-meeting.html
  {
    code: "AT",
    currencyCode: "EUR",
    source: "FMA, Financial Market Stability Board",
    debtShare: { percent: 40, of: "net" },
    addedPoints: 0,
    maxYears: 35,
    card: ASSUMED_CARD,
  },
  // https://www.verbraucherzentrale.de/wissen/geld-versicherungen/bau-und-immobilienfinanzierung/baufinanzierung-wie-viel-haus-kann-ich-mir-leisten-5822
  {
    code: "DE",
    currencyCode: "EUR",
    source: "Verbraucherzentrale",
    typical: true,
    debtShare: { percent: 40, of: "net" },
    addedPoints: 0,
    card: ASSUMED_CARD,
  },
  // https://www.bde.es/f/webbe/Secciones/Publicaciones/InformesBoletinesRevistas/InformesEstabilidadFinancera/26/IEF_2026_1_Rec4_1.pdf
  {
    code: "ES",
    currencyCode: "EUR",
    source: "Banco de España",
    typical: true,
    debtShare: { percent: 35, of: "net" },
    addedPoints: 0,
    card: ASSUMED_CARD,
  },
  // https://lovdata.no/dokument/SF/forskrift/2020-12-09-2648
  {
    code: "NO",
    currencyCode: "NOK",
    source: "Finanstilsynet",
    incomeMultiple: { times: 5, of: "gross", counts: "allDebt" },
    addedPoints: 3,
    lowestTestRate: 7,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.retsinformation.dk/api/pdf/236967
  {
    code: "DK",
    currencyCode: "DKK",
    source: "Finanstilsynet",
    typical: true,
    incomeMultiple: { times: 4, of: "gross", counts: "allDebt" },
    addedPoints: 1,
    lowestTestRate: 4,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://finanssivalvonta.fi/contentassets/3cad52bf3bfd473281cb49c2abca6a2f/mv_28092022/28092022_tarkennettu_maksuvarasuositus_en.pdf
  // Loans may run to 40 years, but the 60% is worked out over at most 25.
  {
    code: "FI",
    currencyCode: "EUR",
    source: "FIN-FSA",
    debtShare: { percent: 60, of: "net" },
    addedPoints: 0,
    lowestTestRate: 6,
    maxYears: 25,
    card: ASSUMED_CARD,
  },

  // https://www.totalmoney.pl/artykuly/rekomendacja-s-od-knf
  // ESRB overview of national measures, June 2026
  // Loans may run to 35 years, but affordability is worked out over at most 25.
  {
    code: "PL",
    currencyCode: "PLN",
    source: "KNF",
    debtShare: { percent: 50, of: "net" },
    addedPoints: 2.5,
    maxYears: 25,
    card: { percent: 5, of: "limit" },
  },
  // https://nbs.sk/en/financial-stability/fs-instruments/dsti/
  // https://nbs.sk/en/financial-stability/fs-instruments/dti/
  {
    code: "SK",
    currencyCode: "EUR",
    source: "Národná banka Slovenska",
    debtShare: { percent: 60, of: "net", after: "livingCosts" },
    incomeMultiple: { times: 8, of: "net", counts: "allDebt" },
    addedPoints: 2,
    addedPointsCeiling: 6,
    maxYears: 30,
    card: { percent: 3, of: "limit" },
  },
  // https://njt.jog.gov.hu/jogszabaly/2014-32-20-2C
  {
    code: "HU",
    currencyCode: "HUF",
    source: "Magyar Nemzeti Bank",
    debtShare: { percent: 60, of: "net", bands: [{ below: 800_000, percent: 50 }] },
    addedPoints: 0,
    maxYears: 30,
    card: { percent: 5, of: "limit" },
  },
  // https://www.esrb.europa.eu/national_policy/shared/pdf/esrb.measures_overview_macroprudential_measures.xlsx
  {
    code: "RO",
    currencyCode: "RON",
    source: "Banca Națională a României",
    debtShare: { percent: 40, of: "net" },
    addedPoints: 0,
    card: { percent: 3, of: "limit" },
  },
  // https://www.esrb.europa.eu/pub/pdf/other/Esrb.notification251024_BBMs_LT~1ed213ffce.en.pdf
  {
    code: "LT",
    currencyCode: "EUR",
    source: "Lietuvos bankas",
    debtShare: { percent: 50, of: "net" },
    addedPoints: 0,
    lowestTestRate: 6,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.eestipank.ee/en/financial-stability/requirements-housing-loans
  {
    code: "EE",
    currencyCode: "EUR",
    source: "Eesti Pank",
    debtShare: { percent: 50, of: "net" },
    addedPoints: 0,
    lowestTestRate: 6,
    maxYears: 30,
    card: ASSUMED_CARD,
  },

  // https://www.centralbank.ae/media/kaqlwo0h/cbuae-fsr-report_2025_en.pdf
  {
    code: "AE",
    currencyCode: "AED",
    source: "Central Bank of the UAE",
    debtShare: { percent: 50, of: "gross" },
    incomeMultiple: { times: 7, of: "gross", counts: "newLoan" },
    addedPoints: 2,
    maxYears: 25,
    card: { percent: 5, of: "limit" },
  },
  // https://rulebook.sama.gov.sa/en/node/1971
  {
    code: "SA",
    currencyCode: "SAR",
    source: "SAMA",
    debtShare: { percent: 65, of: "gross", bands: [{ below: 15_000, percent: 55 }] },
    addedPoints: 0,
    maxYears: 30,
    card: { percent: 5, of: "limit", assumed: true },
  },
  // https://boi.org.il/media/iatpuu4o/329_et.pdf
  {
    code: "IL",
    currencyCode: "ILS",
    source: "Bank of Israel",
    housingShare: { percent: 50, of: "net", after: "debts" },
    addedPoints: 0,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.ooba.co.za/resources/bond-affordability/
  {
    code: "ZA",
    currencyCode: "ZAR",
    source: "ooba, FNB",
    typical: true,
    housingShare: { percent: 30, of: "gross" },
    addedPoints: 0,
    maxYears: 30,
    card: ASSUMED_CARD,
  },
  // https://www.serasa.com.br/credito/blog/emprestimo-imobiliario-como-funciona-e-cuidados-ao-contratar/
  {
    code: "BR",
    currencyCode: "BRL",
    source: "Serasa, CNN Brasil",
    typical: true,
    housingShare: { percent: 30, of: "gross" },
    addedPoints: 0,
    maxYears: 35,
    card: ASSUMED_CARD,
  },
];

/**
 * For everywhere else: a cautious middle of the countries above, with no
 * source because it is nobody's rule.
 */
const OTHER_RULE: LendingRule = {
  code: "OTHER",
  currencyCode: null,
  debtShare: { percent: 40, of: "net" },
  addedPoints: 2,
  card: ASSUMED_CARD,
};

export const LENDING_RULES: LendingRule[] = [...COUNTRY_RULES, OTHER_RULE];

export const lendingRuleFor = (code: string): LendingRule =>
  LENDING_RULES.find((rule) => rule.code === code) ?? OTHER_RULE;

/**
 * The country to open the tool on. A phone's region is often left on another
 * country, so it has to agree with the app's currency before it is trusted
 * over a currency that belongs to only one country here.
 */
export const startingCountry = (region: string | null, currencyCode: string): string => {
  const byRegion = COUNTRY_RULES.find((rule) => rule.code === region);
  if (byRegion?.currencyCode === currencyCode) {
    return byRegion.code;
  }
  const byCurrency = COUNTRY_RULES.filter((rule) => rule.currencyCode === currencyCode);
  return byCurrency.length === 1 ? byCurrency[0].code : OTHER_RULE.code;
};
