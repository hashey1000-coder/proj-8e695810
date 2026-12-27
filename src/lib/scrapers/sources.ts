import type { WaitMetric } from "../wait-metric";

export interface SourceConfig {
  name: string;
  sourceUrl: string;
  sourceType: "json" | "plain-text" | "html-table" | "html-embedded" | "generic";
  /**
   * What the trust's figure measures, in the trust's own words where it says
   * (checked against each page, Dec 2026). Drives the label next to the
   * figure and the thresholds it is scored against (src/lib/wait-metric.ts).
   */
  metric: WaitMetric;
  /** CSS selector for the element holding the figure, when the page shows several (single-site html-embedded only). */
  waitSelector?: string;
  /** CSS selector for the patients-in-department count, when the page shows several numbers. */
  patientsSelector?: string;
  country: string;
  region: string;
  hospitals: HospitalMapping[];
}

export interface HospitalMapping {
  siteKey: string;
  name: string;
  slug: string;
  type?: "AE" | "MIU" | "UTC";
  /**
   * Location details for a department first added by the scraper (rather
   * than the seed), so it appears on town pages and near-me straight away.
   * Applied when the hospital is created, or to fill fields still empty.
   */
  details?: HospitalDetails;
}

export interface HospitalDetails {
  address: string;
  city: string;
  postcode: string;
  lat: number;
  lng: number;
  openingHours?: string;
}

export interface ParsedWaitTime {
  hospitalSlug: string;
  hospitalName: string;
  waitMinutes: number | null;
  patientsWaiting?: number | null;
  totalPatients?: number | null;
  type?: "AE" | "MIU" | "UTC";
  /** Opening hours text published alongside the wait (e.g. Cornwall's "Open: Every day, 8am to 8pm.") */
  openingHours?: string | null;
  /** The trust's band or range when it publishes one instead of an exact time ("Over 6 hr"). */
  waitLabel?: string | null;
}

export const SOURCES: SourceConfig[] = [
  // --- JSON API ---
  {
    name: "University Hospitals Birmingham NHS Foundation Trust",
    // Same JSON shape ({Site, WTBS}) the trust's own live-waits page reads
    // (uhb.nhs.uk/scripts/emergency-department-waiting-times.js). Moved here
    // from trustmigration.uhbdev.co.uk/AE_API/api.php in Dec 2026. Solihull
    // drops out of the feed while its UTC is closed (08:00–20:00 daily).
    sourceUrl: "https://api.uhbdev.co.uk/api/ae-waiting-times",
    sourceType: "json",
    metric: "longest", // "Longest wait time to be seen"
    country: "England",
    region: "Birmingham & Solihull",
    hospitals: [
      { siteKey: "Good Hope", name: "Good Hope Hospital", slug: "good-hope-hospital" },
      { siteKey: "Heartlands", name: "Heartlands Hospital", slug: "heartlands-hospital" },
      { siteKey: "Queen Elizabeth", name: "Queen Elizabeth Hospital Birmingham", slug: "queen-elizabeth-hospital-birmingham" },
      { siteKey: "Solihull", name: "Solihull Hospital", slug: "solihull-hospital" },
    ],
  },

  // --- Plain text pages ---
  {
    name: "NHS Forth Valley (ED)",
    sourceUrl: "https://nhsforthvalley.com/waiting-times/edtime.php",
    sourceType: "plain-text",
    metric: "published", // "estimated wait times for treatment" (no longest/average stated)
    country: "Scotland",
    region: "Scotland",
    hospitals: [
      { siteKey: "default", name: "Forth Valley Royal Hospital", slug: "forth-valley-royal-hospital" },
    ],
  },
  {
    name: "NHS Forth Valley (MIU)",
    sourceUrl: "https://nhsforthvalley.com/waiting-times/miutime.php",
    sourceType: "plain-text",
    metric: "published", // "estimated wait times for treatment" (no longest/average stated)
    country: "Scotland",
    region: "Scotland",
    hospitals: [
      { siteKey: "default", name: "Forth Valley Royal Hospital MIU", slug: "forth-valley-royal-hospital-miu", type: "MIU" },
    ],
  },

  // --- HTML table sources ---
  {
    name: "North Cumbria Integrated Care NHS Foundation Trust",
    sourceUrl: "https://www.ncic.nhs.uk/waiting/ncic-live-emergencytimes.html",
    sourceType: "html-table",
    metric: "typical", // "Average waiting to see a clinician (after first assessment)", as a range
    country: "England",
    region: "North West",
    hospitals: [
      { siteKey: "Cumberland Infirmary", name: "Cumberland Infirmary Carlisle", slug: "cumberland-infirmary-carlisle" },
      { siteKey: "West Cumberland Hospital", name: "West Cumberland Hospital", slug: "west-cumberland-hospital" },
      { siteKey: "Penrith Community Hospital", name: "Penrith Community Hospital", slug: "penrith-community-hospital", type: "UTC" },
      { siteKey: "Keswick Community Hospital", name: "Keswick Community Hospital", slug: "keswick-community-hospital", type: "UTC" },
    ],
  },
  {
    name: "Kent & Medway UTCs",
    sourceUrl: "https://www.kmhealthandcare.uk/utc-waiting-times",
    sourceType: "html-table",
    metric: "longest", // "Longest waiting time"
    country: "England",
    region: "Kent",
    hospitals: [
      { siteKey: "Buckland Hospital", name: "Buckland Hospital Dover", slug: "buckland-hospital-dover", type: "UTC" },
      { siteKey: "Maidstone Hospital", name: "Maidstone Hospital", slug: "maidstone-hospital", type: "UTC" },
      { siteKey: "Queen Elizabeth the Queen Mother", name: "QEQM Hospital Margate", slug: "qeqm-hospital-margate", type: "UTC" },
      { siteKey: "Tunbridge Wells Hospital", name: "Tunbridge Wells Hospital", slug: "tunbridge-wells-hospital", type: "UTC" },
      { siteKey: "William Harvey Hospital", name: "William Harvey Hospital", slug: "william-harvey-hospital", type: "UTC" },
      { siteKey: "Estuary View", name: "Estuary View Whitstable", slug: "estuary-view-whitstable", type: "UTC" },
      { siteKey: "Faversham", name: "Faversham UTC", slug: "faversham-utc", type: "UTC" },
      { siteKey: "Herne Bay", name: "Herne Bay UTC", slug: "herne-bay-utc", type: "UTC" },
      { siteKey: "Folkestone UTC", name: "Royal Victoria Hospital Folkestone", slug: "royal-victoria-hospital-folkestone", type: "UTC" },
      { siteKey: "Deal UTC", name: "Victoria Hospital Deal", slug: "victoria-hospital-deal", type: "UTC" },
      { siteKey: "Kent and Canterbury", name: "Kent and Canterbury Hospital", slug: "kent-and-canterbury-hospital", type: "UTC" },
    ],
  },

  // --- HTML embedded sources ---
  {
    name: "Shrewsbury and Telford Hospital NHS Trust",
    sourceUrl: "https://sath.chilli-is.co.uk/times",
    sourceType: "generic",
    metric: "typical", // "average wait times"
    country: "England",
    region: "West Midlands",
    hospitals: [
      { siteKey: "Princess Royal Hospital", name: "Princess Royal Hospital", slug: "princess-royal-hospital" },
      { siteKey: "Royal Shrewsbury Hospital", name: "Royal Shrewsbury Hospital", slug: "royal-shrewsbury-hospital" },
    ],
  },
  {
    name: "Milton Keynes University Hospital NHS Foundation Trust",
    sourceUrl: "https://edwaitingtimes.mkuh.nhs.uk/Home/IndexCorp/",
    sourceType: "html-embedded",
    metric: "time-in-dept", // "Average Time in the Emergency Department"
    // The page shows triage and time in department side by side; we used to
    // read the triage wait (~40 min) as the wait, showing MK as Quiet while
    // patients spent 4.5 hours in the department.
    waitSelector: ".dataAverageWaitTime2",
    patientsSelector: ".dataPatientCount",
    country: "England",
    region: "South East",
    hospitals: [
      { siteKey: "default", name: "Milton Keynes University Hospital", slug: "milton-keynes-university-hospital" },
    ],
  },
  {
    name: "Wye Valley NHS Trust",
    sourceUrl: "https://www.wyevalley.nhs.uk/waiting-times.aspx",
    sourceType: "html-embedded",
    metric: "longest", // "Current longest waiting time to be seen by a doctor in ED"
    country: "England",
    region: "West Midlands",
    hospitals: [
      { siteKey: "default", name: "Hereford County Hospital", slug: "hereford-county-hospital" },
    ],
  },
  // Lewisham/Greenwich WaitSmart returns 403

  // Princess Alexandra Hospital (Harlow) — DISABLED Dec 2026.
  // The trust removed its live ED waits page: the URL below now returns 404
  // to every client, and no published page on pah.nhs.uk carries the figures
  // any more (checked via its WordPress search API). The page rendered the
  // numbers itself — there was no separate feed to switch to. Harlow now
  // shows the NHS England trust estimate instead (RQW in TRUST_ORG_CODES).
  // To restore, uncomment if the trust republishes the page at this address
  // (or update the URL). SDEC stays excluded: the trust publishes no live SDEC
  // wait, and its heading only sat next to the adult-ED figures.
  // {
  //   name: "The Princess Alexandra Hospital NHS Trust",
  //   sourceUrl: "https://www.pah.nhs.uk/patients-visitors/waiting-times/urgent-and-emergency-care-waiting-times/",
  //   sourceType: "generic",
  //   country: "England",
  //   region: "East of England",
  //   hospitals: [
  //     { siteKey: "Emergency Department (Adults)", name: "Princess Alexandra Hospital", slug: "princess-alexandra-hospital" },
  //     { siteKey: "Children's Emergency Department", name: "Princess Alexandra Hospital Children's A&E", slug: "princess-alexandra-hospital-childrens-ae" },
  //   ],
  // },

  // --- Generic (cheerio pattern matching) ---
  // Barts Health removed their wait times page (404 as of Sep 2026)
  {
    name: "Mid Cheshire Hospitals NHS Foundation Trust",
    sourceUrl: "https://www.mcht.nhs.uk/patients-and-visitors/waiting-times-feed",
    sourceType: "generic",
    metric: "published", // "Majors Wait Time" (kind not stated)
    country: "England",
    region: "North West",
    hospitals: [
      { siteKey: "Majors", name: "Leighton Hospital", slug: "leighton-hospital" },
    ],
  },
  {
    name: "Sandwell and West Birmingham NHS Trust",
    sourceUrl: "https://www.swbh.nhs.uk/patients-visitors/live-ae-wait-times/",
    sourceType: "generic",
    metric: "longest", // "the longest length of time a patient will wait for treatment or admission"
    country: "England",
    region: "West Midlands",
    hospitals: [
      { siteKey: "Midland Metropolitan", name: "Midland Metropolitan University Hospital", slug: "midland-metropolitan-university-hospital" },
      // Sandwell General A&E closed in 2024 when Midland Metropolitan University Hospital
      // opened and consolidated the City and Sandwell emergency departments. The trust's
      // live page no longer lists it.
    ],
  },
  {
    name: "University Hospitals Coventry and Warwickshire NHS Trust",
    sourceUrl: "https://www.uhcw.nhs.uk/patients-and-visitors/live-waiting-times/",
    sourceType: "generic",
    metric: "published", // banded "WAIT TIME more than 6 hours" (kind not stated)
    country: "England",
    region: "Midlands",
    hospitals: [
      { siteKey: "University Hospital Coventry Emergency Department", name: "University Hospital Coventry", slug: "university-hospital-coventry" },
      { siteKey: "Children's Emergency Department", name: "University Hospital Coventry Children's A&E", slug: "university-hospital-coventry-childrens-ae" },
      { siteKey: "Emergency Gynaecology", name: "University Hospital Coventry Emergency Gynaecology", slug: "university-hospital-coventry-emergency-gynaecology" },
      { siteKey: "Minor Injuries Unit", name: "University Hospital Coventry MIU", slug: "university-hospital-coventry-miu", type: "MIU" },
      { siteKey: "Rugby Urgent Treatment Centre", name: "Rugby Urgent Treatment Centre", slug: "rugby-urgent-treatment-centre", type: "UTC" },
    ],
  },
  {
    name: "University Hospitals Plymouth NHS Trust",
    sourceUrl: "https://www.plymouthhospitals.nhs.uk/urgent-waiting-times/",
    sourceType: "generic",
    metric: "longest", // "Longest waiting time to see a practitioner"
    country: "England",
    region: "South West",
    hospitals: [
      { siteKey: "Derriford Hospital", name: "Derriford Hospital", slug: "derriford-hospital" },
      { siteKey: "Dartmoor Building", name: "Dartmoor Building UTC", slug: "dartmoor-building-utc", type: "UTC" },
      { siteKey: "Cumberland Centre", name: "Cumberland Centre UTC", slug: "cumberland-centre-utc", type: "UTC" },
      { siteKey: "Tavistock", name: "Tavistock MIU", slug: "tavistock-miu", type: "MIU" },
      { siteKey: "Kingsbridge", name: "Kingsbridge MIU", slug: "kingsbridge-miu", type: "MIU" },
    ],
  },
  {
    name: "Torbay and South Devon NHS Foundation Trust",
    sourceUrl: "https://www.torbayandsouthdevon.nhs.uk/services/urgent-and-emergency-care/ed-miu-waiting-times/",
    sourceType: "generic",
    metric: "longest", // "Longest waiting time to be seen"
    country: "England",
    region: "South West",
    hospitals: [
      { siteKey: "Torbay Hospital", name: "Torbay Hospital", slug: "torbay-hospital" },
      { siteKey: "Newton Abbot", name: "Newton Abbot Community Hospital", slug: "newton-abbot-community-hospital", type: "UTC" },
    ],
  },
  {
    name: "North Cheshire and Mersey NHS Foundation Trust",
    sourceUrl: "https://northcheshireandmersey.nhs.uk/urgent-and-emergency-care-wait-times/",
    sourceType: "html-embedded",
    metric: "longest", // "Wait time to be seen", banded ("Over 4 hours")
    country: "England",
    region: "North West",
    hospitals: [
      { siteKey: "Warrington", name: "Warrington Hospital", slug: "warrington-hospital" },
      { siteKey: "Runcorn", name: "Runcorn Urgent Treatment Centre", slug: "runcorn-urgent-treatment-centre", type: "UTC" },
    ],
  },
  {
    // Added Dec 2026. Server-rendered blocks with "2:00 hrs | Time waiting to
    // see a Clinician"; the page stamps "Last updated: 13:32 | 23/12/26", which
    // the freshness check reads (it had stopped updating when added, so it
    // publishes nothing until the trust's feed resumes). Leigh UTC is listed
    // without figures.
    name: "Wrightington, Wigan and Leigh Teaching Hospitals NHS Foundation Trust",
    sourceUrl: "https://www.wwl.nhs.uk/waiting-times",
    sourceType: "generic",
    metric: "longest", // "the current maximum waiting time to be seen and fully assessed"
    country: "England",
    region: "North West",
    hospitals: [
      {
        siteKey: "Emergency Department, Royal Albert Edward Infirmary",
        name: "Royal Albert Edward Infirmary",
        slug: "royal-albert-edward-infirmary",
        details: {
          address: "Royal Albert Edward Infirmary, Wigan Lane", city: "Wigan", postcode: "WN1 2NN",
          lat: 53.557755, lng: -2.629091, openingHours: "Open: 24 hours, 7 days a week",
        },
      },
      {
        siteKey: "Urgent Treatment Centre, Royal Albert Edward Infirmary",
        name: "Royal Albert Edward Infirmary UTC",
        slug: "royal-albert-edward-infirmary-utc",
        type: "UTC",
        details: {
          address: "Royal Albert Edward Infirmary, Wigan Lane", city: "Wigan", postcode: "WN1 2NN",
          lat: 53.557755, lng: -2.629091,
        },
      },
    ],
  },
  // Morecambe Bay: "Our live A&E waiting times are currently unavailable"
  {
    name: "Cornwall NHS Trusts",
    sourceUrl: "https://doclibrary-rcht.cornwall.nhs.uk/RoyalCornwallHospitalsTrust/Internet/DocumentsLibrary/MinorInjuryUnit/MIUWaits.aspx",
    sourceType: "generic",
    metric: "longest", // "Current longest waiting time to be seen"
    country: "England",
    region: "South West",
    hospitals: [
      { siteKey: "Royal Cornwall", name: "Royal Cornwall Hospital", slug: "royal-cornwall-hospital" },
      { siteKey: "West Cornwall", name: "West Cornwall Hospital Penzance", slug: "west-cornwall-hospital-penzance", type: "UTC" },
      { siteKey: "Bodmin", name: "Bodmin MIU", slug: "bodmin-miu", type: "MIU" },
      { siteKey: "Camborne", name: "Camborne Redruth MIU", slug: "camborne-redruth-miu", type: "MIU" },
      { siteKey: "Falmouth", name: "Falmouth MIU", slug: "falmouth-miu", type: "MIU" },
      { siteKey: "Helston", name: "Helston MIU", slug: "helston-miu", type: "MIU" },
      { siteKey: "Launceston", name: "Launceston MIU", slug: "launceston-miu", type: "MIU" },
      { siteKey: "Liskeard", name: "Liskeard MIU", slug: "liskeard-miu", type: "MIU" },
      { siteKey: "St Austell", name: "St Austell MIU", slug: "st-austell-miu", type: "MIU" },
      { siteKey: "Stratton", name: "Stratton MIU", slug: "stratton-miu", type: "MIU" },
      { siteKey: "Newquay", name: "Newquay MIU", slug: "newquay-miu", type: "MIU" },
      { siteKey: "Isles of Scilly", name: "Isles of Scilly Hospital MIU", slug: "isles-of-scilly-hospital-miu", type: "MIU" },
    ],
  },
];
