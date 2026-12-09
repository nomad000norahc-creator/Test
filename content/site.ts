/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  SITE CONTENT — replace every placeholder in this file.
 *  All copy lives here (EN + FA) so the components stay purely presentational.
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** The studio name. It is printed live in 3D in the hero, so keep it short-ish. */
export const BRAND_NAME = "[BRAND NAME]";

/** Contact / commercial placeholders. */
export const CONTACT = {
  email: "hello@example.com",
  phone: "+00 000 000 0000",
  address: "Unit 00, Placeholder Street, Your City",
  instagram: "https://instagram.com/",
  linkedin: "https://linkedin.com/",
};

export type Lang = "en" | "fa";

/** Service cards. `shape` picks a procedural 3D object from components/three/objects.ts */
export type ServiceShape = "gear" | "vase" | "figurine" | "bracket" | "batch";
export interface Service {
  id: string;
  shape: ServiceShape;
  infill: "honeycomb" | "gyroid";
  stats: { infill: number; walls: number; time: string };
  title: Record<Lang, string>;
  body: Record<Lang, string>;
}

export const SERVICES: Service[] = [
  {
    id: "fdm",
    shape: "gear",
    infill: "gyroid",
    stats: { infill: 18, walls: 4, time: "3h 12m" },
    title: { en: "FDM Printing", fa: "چاپ FDM" },
    body: {
      en: "Engineering-grade thermoplastics, printed fast and strong. Ideal for functional parts and jigs.",
      fa: "ترموپلاستیک‌های مهندسی، سریع و مقاوم. ایده‌آل برای قطعات کاربردی و فیکسچرها.",
    },
  },
  {
    id: "sla",
    shape: "vase",
    infill: "honeycomb",
    stats: { infill: 0, walls: 2, time: "5h 40m" },
    title: { en: "Resin / SLA", fa: "رزین / SLA" },
    body: {
      en: "25-micron layers and glass-smooth surfaces for jewellery, dental and display pieces.",
      fa: "لایه‌های ۲۵ میکرونی و سطوحی صاف مثل شیشه برای جواهر، دندانپزشکی و نمونه‌های نمایشی.",
    },
  },
  {
    id: "modeling",
    shape: "figurine",
    infill: "gyroid",
    stats: { infill: 12, walls: 3, time: "2h 05m" },
    title: { en: "3D Modeling", fa: "مدل‌سازی سه‌بعدی" },
    body: {
      en: "From napkin sketch to watertight CAD. We design for the printer, not against it.",
      fa: "از طرح روی دستمال تا مدل CAD بی‌نقص. برای چاپگر طراحی می‌کنیم، نه علیه آن.",
    },
  },
  {
    id: "prototyping",
    shape: "bracket",
    infill: "honeycomb",
    stats: { infill: 40, walls: 5, time: "1h 48m" },
    title: { en: "Rapid Prototyping", fa: "نمونه‌سازی سریع" },
    body: {
      en: "Iterate in days, not months. Fit-test, break, refine, repeat — overnight.",
      fa: "در چند روز تکرار کنید، نه چند ماه. تست، شکست، اصلاح و تکرار — یک‌شبه.",
    },
  },
  {
    id: "batch",
    shape: "batch",
    infill: "gyroid",
    stats: { infill: 22, walls: 3, time: "26h 30m" },
    title: { en: "Batch Production", fa: "تولید انبوه" },
    body: {
      en: "Print farms tuned for repeatability. 10 to 10,000 parts with tracked QA on every plate.",
      fa: "مزرعه‌های چاپ تنظیم‌شده برای تکرارپذیری. از ۱۰ تا ۱۰٬۰۰۰ قطعه با کنترل کیفیت هر صفحه.",
    },
  },
];

/** Filament / material spools for the "Liquid Filament" section. */
export type MaterialId = "pla" | "petg" | "abs" | "tpu" | "resin" | "carbon";
export interface Material {
  id: MaterialId;
  name: string;
  color: string; // strand + section accent colour
  /** Verlet rope physics tuning. */
  physics: { stiffness: number; damping: number; gravity: number; segLen: number };
  render: "standard" | "glossy" | "matte" | "translucent" | "woven";
  temp: string;
  blurb: Record<Lang, string>;
}

export const MATERIALS: Material[] = [
  { id: "pla", name: "PLA", color: "#FF5A1F", physics: { stiffness: 1, damping: 0.985, gravity: 0.5, segLen: 12 }, render: "standard", temp: "215°C",
    blurb: { en: "The everyday hero. Crisp detail, plant-based, easy to print.", fa: "قهرمان روزمره. جزئیات دقیق، گیاهی و آسان برای چاپ." } },
  { id: "petg", name: "PETG", color: "#3EE6D1", physics: { stiffness: 0.9, damping: 0.985, gravity: 0.55, segLen: 12 }, render: "glossy", temp: "240°C",
    blurb: { en: "Tough, glossy and food-safe. Shrugs off impact and moisture.", fa: "مقاوم، براق و ایمن برای غذا. در برابر ضربه و رطوبت مقاوم." } },
  { id: "abs", name: "ABS", color: "#F2C14E", physics: { stiffness: 1, damping: 0.98, gravity: 0.6, segLen: 12 }, render: "matte", temp: "250°C",
    blurb: { en: "Heat-resistant workhorse with a satin, machinable finish.", fa: "مقاوم در برابر حرارت با سطحی مات و قابل ماشین‌کاری." } },
  { id: "tpu", name: "TPU", color: "#B46CFF", physics: { stiffness: 0.35, damping: 0.995, gravity: 0.45, segLen: 12 }, render: "glossy", temp: "225°C",
    blurb: { en: "Flexible, bouncy, nearly indestructible. Gaskets, grips, soles.", fa: "انعطاف‌پذیر، فنری و تقریباً نابودنشدنی. واشر، دستگیره، کفی." } },
  { id: "resin", name: "Resin", color: "#9FD8FF", physics: { stiffness: 1, damping: 0.97, gravity: 0.35, segLen: 12 }, render: "translucent", temp: "UV 405nm",
    blurb: { en: "Liquid light. Translucent, micro-detailed, optically clear.", fa: "نورِ مایع. شفاف، با جزئیات میکرونی و کاملاً روشن." } },
  { id: "carbon", name: "Carbon-fiber", color: "#5A5D63", physics: { stiffness: 1, damping: 0.975, gravity: 0.7, segLen: 12 }, render: "woven", temp: "260°C",
    blurb: { en: "Nylon reinforced with chopped carbon. Stiff, light, matte.", fa: "نایلون تقویت‌شده با الیاف کربن. سفت، سبک و مات." } },
];

/** Gallery prints sitting on the rotating build plate. */
export type PrintShape = "gear" | "vase" | "figurine" | "bracket" | "knot" | "lattice" | "dome" | "twist" | "heart" | "drone";
export interface GalleryPrint {
  id: string;
  shape: PrintShape;
  color: string;
  client: string;
  title: Record<Lang, string>;
  summary: Record<Lang, string>;
  specs: { material: string; time: string; layers: number; layerHeight: string };
}

export const GALLERY: GalleryPrint[] = [
  { id: "p1", shape: "vase", color: "#EDE8DF", client: "Client Name 01", title: { en: "Spiral Vase Series", fa: "مجموعه گلدان مارپیچ" },
    summary: { en: "A 40-piece run of single-wall vases for a boutique hotel lobby. Placeholder case-study copy.", fa: "تولید ۴۰ گلدان تک‌دیواره برای لابی یک هتل. متن نمونه." },
    specs: { material: "PLA Silk", time: "4h 10m", layers: 820, layerHeight: "0.24mm" } },
  { id: "p2", shape: "gear", color: "#FF5A1F", client: "Client Name 02", title: { en: "Planetary Gearbox", fa: "گیربکس سیاره‌ای" },
    summary: { en: "Functional prototype gear-train validated at 2,000 rpm before tooling. Placeholder copy.", fa: "نمونه کاربردی چرخ‌دنده‌ها، تست‌شده در ۲۰۰۰ دور. متن نمونه." },
    specs: { material: "Nylon CF", time: "9h 32m", layers: 410, layerHeight: "0.12mm" } },
  { id: "p3", shape: "figurine", color: "#3EE6D1", client: "Client Name 03", title: { en: "Collectible Figure", fa: "فیگور کلکسیونی" },
    summary: { en: "Limited-edition resin collectible, hand-finished. Placeholder copy.", fa: "فیگور رزینی نسخه محدود، با پرداخت دستی. متن نمونه." },
    specs: { material: "Resin 8K", time: "6h 05m", layers: 2400, layerHeight: "0.025mm" } },
  { id: "p4", shape: "bracket", color: "#8A8F98", client: "Client Name 04", title: { en: "Drone Arm Bracket", fa: "براکت بازوی پهپاد" },
    summary: { en: "Topology-optimised bracket, 38% lighter than the machined part. Placeholder copy.", fa: "براکت بهینه‌شده، ۳۸٪ سبک‌تر از نمونه فلزی. متن نمونه." },
    specs: { material: "PETG CF", time: "2h 44m", layers: 260, layerHeight: "0.2mm" } },
  { id: "p5", shape: "knot", color: "#B46CFF", client: "Client Name 05", title: { en: "Knot Sculpture", fa: "مجسمه گره" },
    summary: { en: "Gallery sculpture printed support-free in one piece. Placeholder copy.", fa: "مجسمه گالری، یک‌تکه و بدون ساپورت. متن نمونه." },
    specs: { material: "TPU 95A", time: "11h 20m", layers: 900, layerHeight: "0.16mm" } },
  { id: "p6", shape: "lattice", color: "#F2C14E", client: "Client Name 06", title: { en: "Lattice Insole", fa: "کفی مشبک" },
    summary: { en: "Pressure-mapped lattice midsole tuned per athlete. Placeholder copy.", fa: "کفی مشبک تنظیم‌شده برای هر ورزشکار. متن نمونه." },
    specs: { material: "TPU 85A", time: "7h 15m", layers: 140, layerHeight: "0.2mm" } },
  { id: "p7", shape: "dome", color: "#EDE8DF", client: "Client Name 07", title: { en: "Lamp Diffuser", fa: "دیفیوزر چراغ" },
    summary: { en: "Voronoi lamp shade for a lighting brand. Placeholder copy.", fa: "آباژور ورونوی برای یک برند روشنایی. متن نمونه." },
    specs: { material: "PETG Clear", time: "5h 50m", layers: 600, layerHeight: "0.2mm" } },
  { id: "p8", shape: "twist", color: "#FF5A1F", client: "Client Name 08", title: { en: "Twisted Column", fa: "ستون پیچ‌خورده" },
    summary: { en: "Architectural model column at 1:20 scale. Placeholder copy.", fa: "ستون ماکت معماری در مقیاس ۱:۲۰. متن نمونه." },
    specs: { material: "PLA Matte", time: "3h 30m", layers: 700, layerHeight: "0.16mm" } },
  { id: "p9", shape: "heart", color: "#E0475C", client: "Client Name 09", title: { en: "Anatomical Model", fa: "مدل آناتومیک" },
    summary: { en: "Surgical planning model from CT data. Placeholder copy.", fa: "مدل برنامه‌ریزی جراحی از داده سی‌تی. متن نمونه." },
    specs: { material: "Resin Flex", time: "8h 00m", layers: 3100, layerHeight: "0.05mm" } },
  { id: "p10", shape: "drone", color: "#5A5D63", client: "Client Name 10", title: { en: "Drone Frame", fa: "شاسی پهپاد" },
    summary: { en: "Racing drone frame in carbon-fiber nylon. Placeholder copy.", fa: "شاسی پهپاد مسابقه‌ای از نایلون کربنی. متن نمونه." },
    specs: { material: "PA-CF", time: "4h 25m", layers: 80, layerHeight: "0.25mm" } },
];

/** UI strings. */
export const T = {
  en: {
    skip: "Skip to content",
    loaderTitle: "Bed leveling",
    loaderSkip: "Click to skip",
    heating: "Heating nozzle",
    heroGcode: "G1 X120 Y45 E2.4",
    heroHeadline: "We turn ideas into objects.",
    heroSub: "A premium 3D printing studio. Engineering, art and production — layer by layer.",
    ctaQuote: "Get a quote",
    ctaWork: "See the prints",
    servicesKicker: "01 — Services",
    servicesTitle: "Sliced, not stirred.",
    servicesHint: "Hover a part for X-ray slice view",
    servicesHintTouch: "Tap a part for X-ray slice view",
    infill: "Infill",
    walls: "walls",
    materialsKicker: "02 — Materials",
    materialsTitle: "Liquid filament.",
    materialsHint: "Drag a spool to unwind it",
    galleryKicker: "03 — Gallery",
    galleryTitle: "Off the plate.",
    galleryHint: "Scroll to rotate the bed · click a print to lift it",
    caseStudy: "Case study",
    close: "Close",
    material: "Material",
    printTime: "Print time",
    layers: "Layers",
    layerHeight: "Layer height",
    processKicker: "04 — Process",
    processTitle: "From idea to object.",
    steps: [
      { t: "Sketch", d: "We start with your idea — a sketch, a photo, a broken part." },
      { t: "3D model", d: "Engineers build a watertight, print-ready CAD model." },
      { t: "Sliced", d: "The model is sliced into hundreds of toolpath layers." },
      { t: "Finished object", d: "Printed, post-processed, inspected, shipped." },
    ],
    wordKicker: "05 — Print your word",
    wordTitle: "Type anything.",
    wordPlaceholder: "Your name, a word…",
    wordPrint: "Print",
    wordPrinting: "Printing…",
    wordDone: "Want this for real? Get a quote.",
    finalKicker: "06 — Print complete",
    finalTitle: "Upload your STL — get a price in 60 seconds.",
    dropHere: "Drop an .stl file here",
    dropOr: "or",
    browse: "Browse files",
    sample: "Try a sample model",
    slicing: "Slicing",
    estimate: "Estimated price",
    volume: "Volume",
    dims: "Size",
    tris: "Triangles",
    est: "Est. time",
    requestQuote: "Request this quote",
    sound: "Machine sound",
    lang: "فارسی",
    footer: "All prints on this page were generated live in your browser.",
    rights: "All rights reserved.",
    failure: "Failure detected — auto-recovered.",
    complete: "PRINT COMPLETE ✓ 100%",
  },
  fa: {
    skip: "رفتن به محتوا",
    loaderTitle: "تراز کردن صفحه",
    loaderSkip: "برای رد شدن کلیک کنید",
    heating: "گرم شدن نازل",
    heroGcode: "G1 X120 Y45 E2.4",
    heroHeadline: "ما ایده‌ها را به اشیا تبدیل می‌کنیم.",
    heroSub: "استودیوی ممتاز چاپ سه‌بعدی. مهندسی، هنر و تولید — لایه به لایه.",
    ctaQuote: "دریافت قیمت",
    ctaWork: "دیدن نمونه‌ها",
    servicesKicker: "۰۱ — خدمات",
    servicesTitle: "برش‌خورده، دقیق.",
    servicesHint: "برای نمای برش اشعه ایکس، نشانگر را روی قطعه ببرید",
    servicesHintTouch: "برای نمای برش اشعه ایکس روی قطعه بزنید",
    infill: "پرکننده",
    walls: "دیواره",
    materialsKicker: "۰۲ — مواد",
    materialsTitle: "فیلامنت مایع.",
    materialsHint: "یک قرقره را بکشید تا باز شود",
    galleryKicker: "۰۳ — گالری",
    galleryTitle: "از روی صفحه.",
    galleryHint: "برای چرخاندن صفحه اسکرول کنید · روی یک قطعه کلیک کنید",
    caseStudy: "مطالعه موردی",
    close: "بستن",
    material: "ماده",
    printTime: "زمان چاپ",
    layers: "لایه‌ها",
    layerHeight: "ارتفاع لایه",
    processKicker: "۰۴ — فرایند",
    processTitle: "از ایده تا شیء.",
    steps: [
      { t: "طرح", d: "با ایده شما شروع می‌کنیم — یک طرح، یک عکس، یک قطعه شکسته." },
      { t: "مدل سه‌بعدی", d: "مهندسان یک مدل CAD کامل و آماده چاپ می‌سازند." },
      { t: "برش‌خورده", d: "مدل به صدها لایه مسیر ابزار برش می‌خورد." },
      { t: "شیء نهایی", d: "چاپ، پرداخت، بازرسی و ارسال." },
    ],
    wordKicker: "۰۵ — کلمه‌ات را چاپ کن",
    wordTitle: "هر چیزی بنویس.",
    wordPlaceholder: "نامت، یک کلمه…",
    wordPrint: "چاپ",
    wordPrinting: "در حال چاپ…",
    wordDone: "نسخه واقعی‌اش را می‌خواهی؟ قیمت بگیر.",
    finalKicker: "۰۶ — چاپ کامل شد",
    finalTitle: "فایل STL را بارگذاری کنید — قیمت در ۶۰ ثانیه.",
    dropHere: "فایل ‎.stl‎ را اینجا رها کنید",
    dropOr: "یا",
    browse: "انتخاب فایل",
    sample: "امتحان با مدل نمونه",
    slicing: "در حال برش",
    estimate: "قیمت تخمینی",
    volume: "حجم",
    dims: "ابعاد",
    tris: "مثلث‌ها",
    est: "زمان تخمینی",
    requestQuote: "درخواست این قیمت",
    sound: "صدای دستگاه",
    lang: "English",
    footer: "تمام قطعات این صفحه به‌صورت زنده در مرورگر شما تولید شده‌اند.",
    rights: "تمام حقوق محفوظ است.",
    failure: "خطا شناسایی شد — بازیابی خودکار انجام شد.",
    complete: "PRINT COMPLETE ✓ 100%",
  },
} as const;

export type Strings = (typeof T)["en"];
