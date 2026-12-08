import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const workspaceRoot = process.cwd();
const outputRoot = path.join(workspaceRoot, "assets", "organisation-logos");
const organisationsRoot = "C:/Users/mohamed.yusuf/Downloads/Organisations";
const importedMediaRoot = path.join(workspaceRoot, "var", "media", "originals", "archive", "source-batch-2026");
const canvas = { width: 1200, height: 720 };

const logoSources = [
  {
    key: "2264",
    name: "Derasat",
    source: "https://www.derasat.org.bh/wp-content/uploads/2024/01/Logo-dersat.png",
    treatment: "mark",
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 1040,
    maxHeight: 500,
    removeLightBackground: false,
    provenance: "Official Bahrain Center for Strategic, International and Energy Studies (Derasat) website"
  },
  {
    key: "1603",
    name: "Carlton Real Estate Company",
    source: "https://icarlton.com/wp-content/uploads/2024/02/Full-logo-255.png",
    treatment: "mark",
    background: "#4f5144",
    border: "#d3b56f",
    maxWidth: 970,
    maxHeight: 390,
    removeLightBackground: false,
    provenance: "Official Carlton Real Estate website"
  },
  {
    key: "1605",
    name: "Monerti, Level Z and Skiplino",
    source: path.join(organisationsRoot, "1605", "Board", "Edit Photo", "MRC02458.jpg"),
    treatment: "brandGroup",
    marks: [
      {
        source: "https://monerti.com/wp-content/uploads/2024/08/site-logo.svg",
        density: 1200,
        width: 650,
        height: 150,
        top: 62
      },
      {
        source: "https://levelz.com/img/logo-horizontal.svg",
        density: 1200,
        width: 430,
        height: 150,
        top: 275
      },
      {
        source: "https://skiplino.com/assets/imgs/Skiplino-Logo.webp",
        width: 560,
        height: 150,
        top: 500
      }
    ],
    background: "#e7e3da",
    border: "#b6a77e",
    provenance: "Official Monerti, Level Z and Skiplino website assets"
  },
  {
    key: "1608",
    name: "Al Malaki Football Team",
    source: path.join(organisationsRoot, "1608", "Book", "1608- 1.jpg"),
    treatment: "panel",
    crop: { left: 0.24, top: 0.73, width: 0.52, height: 0.155 },
    provenance: "Approved edited loyalty book cover containing the submitted team mark"
  },
  {
    key: "1610",
    name: "Elledor Beauty Lounge",
    source: path.join(organisationsRoot, "1610", "Book", "1610- 1.jpg"),
    treatment: "panel",
    crop: { left: 0.19, top: 0.69, width: 0.62, height: 0.205 },
    provenance: "Approved edited loyalty book cover containing the submitted brand mark"
  },
  {
    key: "1612",
    name: "Happy Hearts Kindergarten",
    source: "https://www.weteachbah.com/image/uploads/logo_1591179067.png",
    treatment: "mark",
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 690,
    maxHeight: 520,
    removeLightBackground: true,
    provenance: "Published Happy Hearts Bahrain logo, cross-checked against the approved edited archive document"
  },
  {
    key: "1616",
    name: "Bongo Sanskriti",
    source: path.join(organisationsRoot, "1616", "Book", "1616- 1.jpg"),
    treatment: "panel",
    crop: { left: 0.12, top: 0.72, width: 0.76, height: 0.23 },
    provenance: "Approved edited loyalty book cover containing the submitted organisation mark"
  },
  {
    key: "1623",
    name: "Serene Psychiatry Hospital",
    source: "https://cdn.prod.website-files.com/69dd747e2e457df4dd95eacc/69e19e5f65a983c7495e3a59_serene_logo_transparentd.png",
    treatment: "mark",
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 940,
    maxHeight: 500,
    removeLightBackground: true,
    provenance: "Official Serene Psychiatry Hospital website"
  },
  {
    key: "1624",
    name: "Tumooh Sports Management",
    source: "https://tumoohsport.com/wp-content/uploads/2024/05/tumooh-logo-with-white-eclipse-3.png",
    treatment: "mark",
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 820,
    maxHeight: 510,
    removeLightBackground: true,
    provenance: "Official Tumooh Sports Management website"
  },
  {
    key: "1625",
    name: "Bahrain Athletics Association",
    source: "https://static.wixstatic.com/media/e27e60_4f3514f7b4674e6a82313c2db34d059e~mv2.jpg/v1/fit/w_2500,h_1330,al_c/e27e60_4f3514f7b4674e6a82313c2db34d059e~mv2.jpg",
    treatment: "mark",
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 650,
    maxHeight: 540,
    removeLightBackground: true,
    provenance: "Official Bahrain Athletics Association website"
  },
  {
    key: "1637",
    name: "Al Thawawda Hajj and Umrah Campaign",
    treatment: "identity",
    nameAr: "حملة الذواودة للحج والعمرة",
    shortNameEn: "AL THAWAWDA",
    descriptorEn: "HAJJ & UMRAH CAMPAIGN",
    provenance: "Identity plate used because no clean, verifiable public logo could be located; organisation name verified against the approved archive and Bahrain's licensed Hajj campaign list"
  },
  {
    key: "1897",
    name: "The Discovery Real Estate Development Company",
    source: path.join(importedMediaRoot, "1897", "document-board.jpg"),
    treatment: "mark",
    crop: { left: 0.29, top: 0.89, width: 0.42, height: 0.1 },
    background: "#eef2f3",
    border: "#aab4b7",
    maxWidth: 1050,
    maxHeight: 390,
    removeLightBackground: false,
    provenance: "Approved edited loyalty document containing the submitted company mark"
  },
  {
    key: "1968",
    name: "One World Kindergarten",
    source: "https://www.oneowrldkindergarten.com/assets/img/logo.svg",
    treatment: "mark",
    density: 1200,
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 610,
    maxHeight: 550,
    removeLightBackground: true,
    provenance: "Official One World Kindergarten website"
  },
  {
    key: "1970",
    name: "Al Shaya Group",
    source: "https://dynl.mktgcdn.com/p/skJty9K6XmKr1ZrLqLmXDe2U8_Q-Ib3yeFOKpcRjNdo/855x622.png",
    treatment: "mark",
    background: "#ebe6da",
    border: "#c0b48f",
    maxWidth: 790,
    maxHeight: 500,
    removeLightBackground: true,
    provenance: "Published on the official Alshaya locations website and cross-checked against the approved edited archive document"
  }
];

await mkdir(outputRoot, { recursive: true });

const keyIndex = process.argv.indexOf("--key");
const selectedKey = keyIndex >= 0 ? process.argv[keyIndex + 1] : undefined;
if (keyIndex >= 0 && !logoSources.some((logo) => logo.key === selectedKey)) {
  throw new Error("--key must identify a known organisation.");
}
const selectedLogos = selectedKey ? logoSources.filter((logo) => logo.key === selectedKey) : logoSources;

for (const logo of selectedLogos) {
  const outputPath = path.join(outputRoot, `${logo.key}.jpg`);

  if (logo.treatment === "identity") {
    await renderIdentityPlate(logo, outputPath);
  } else {
    const input = await loadInput(logo.source);
    const pipeline = await prepareSource(input, logo);

    if (logo.treatment === "panel") {
      await renderPanelCover(pipeline, outputPath);
    } else if (logo.treatment === "brandGroup") {
      await renderBrandGroup(input, logo, outputPath);
    } else {
      await renderMarkCover(pipeline, logo, outputPath);
    }
  }

  process.stdout.write(`Prepared ${logo.key}: ${logo.name}\n`);
}

await writeFile(
  path.join(outputRoot, "sources.json"),
  `${JSON.stringify(
    logoSources.map(({ key, name, source, provenance, treatment }) => ({ key, name, source, provenance, treatment })),
    null,
    2
  )}\n`,
  "utf8"
);

process.stdout.write(`Prepared ${selectedLogos.length} organisation identity covers in ${outputRoot}\n`);

async function prepareSource(input, logo) {
  let pipeline = sharp(input, { density: logo.density ?? 600 }).rotate();

  if (logo.crop) {
    const metadata = await pipeline.metadata();
    pipeline = pipeline.extract(relativeCrop(metadata, logo.crop));
  }

  return pipeline;
}

async function renderPanelCover(pipeline, outputPath) {
  const source = await pipeline.toBuffer();
  const [backdrop, mark] = await Promise.all([
    sharp(source)
      .resize({ ...canvas, fit: "cover", position: "centre", kernel: sharp.kernel.lanczos3 })
      .blur(28)
      .modulate({ brightness: 0.92, saturation: 0.9 })
      .toBuffer(),
    sharp(source)
      .resize({ width: 1100, height: 620, fit: "inside", withoutEnlargement: false, kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: 0.65 })
      .toBuffer()
  ]);
  const metadata = await sharp(mark).metadata();

  await sharp(backdrop)
    .composite([
      {
        input: mark,
        left: Math.round((canvas.width - (metadata.width ?? 0)) / 2),
        top: Math.round((canvas.height - (metadata.height ?? 0)) / 2)
      }
    ])
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toFile(outputPath);
}

async function renderBrandGroup(input, logo, outputPath) {
  const orientedInput = await sharp(input).rotate().toBuffer();
  const sourceMetadata = await sharp(orientedInput).metadata();
  const composites = [{ input: identityBorder(logo.border), left: 0, top: 0 }];

  for (const item of logo.marks) {
    const markInput = item.source ? await loadInput(item.source) : orientedInput;
    let markPipeline = sharp(markInput, { density: item.density ?? 600 }).rotate();

    if (item.crop) {
      const metadata = item.source ? await markPipeline.metadata() : sourceMetadata;
      markPipeline = markPipeline.extract(relativeCrop(metadata, item.crop));
    }

    const mark = await markPipeline
      .ensureAlpha()
      .trim({ background: "#ffffff", threshold: 24 })
      .resize({ width: item.width, height: item.height, fit: "inside", kernel: sharp.kernel.lanczos3 })
      .sharpen({ sigma: 0.55 })
      .png()
      .toBuffer();
    const cleanedMark = await removeNearWhite(mark, item.removeLightMin ?? 228);
    const metadata = await sharp(cleanedMark).metadata();
    composites.push({
      input: cleanedMark,
      left: item.left === undefined
        ? Math.round((canvas.width - (metadata.width ?? 0)) / 2)
        : item.left + Math.round((item.width - (metadata.width ?? 0)) / 2),
      top: item.top ?? Math.round((canvas.height - (metadata.height ?? 0)) / 2),
      premultiplied: true
    });
  }

  await sharp({ create: { ...canvas, channels: 4, background: logo.background } })
    .composite(composites)
    .flatten({ background: logo.background })
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toFile(outputPath);
}

async function renderMarkCover(pipeline, logo, outputPath) {
  const sourceMetadata = await pipeline.metadata();
  const trimBackground = sourceMetadata.hasAlpha
    ? { r: 0, g: 0, b: 0, alpha: 0 }
    : logo.trimBackground ?? "#ffffff";

  let mark = await pipeline
    .ensureAlpha()
    .trim({ background: trimBackground, threshold: logo.trimThreshold ?? 18 })
    .resize({
      width: logo.maxWidth ?? 930,
      height: logo.maxHeight ?? 500,
      fit: "inside",
      withoutEnlargement: false,
      kernel: sharp.kernel.lanczos3
    })
    .sharpen({ sigma: 0.6 })
    .png()
    .toBuffer();

  if (logo.removeLightBackground) {
    mark = await removeNearWhite(mark);
  }

  const metadata = await sharp(mark).metadata();
  const left = Math.max(0, Math.round((canvas.width - (metadata.width ?? 0)) / 2));
  const top = Math.max(0, Math.round((canvas.height - (metadata.height ?? 0)) / 2));
  const border = identityBorder(logo.border ?? "#b9ad88");

  await sharp({ create: { ...canvas, channels: 4, background: logo.background ?? "#ebe6da" } })
    .composite([
      { input: border, left: 0, top: 0 },
      { input: mark, left, top, premultiplied: true }
    ])
    .flatten({ background: logo.background ?? "#ebe6da" })
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toFile(outputPath);
}

async function renderIdentityPlate(logo, outputPath) {
  const svg = Buffer.from(`
    <svg width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}" xmlns="http://www.w3.org/2000/svg">
      <rect width="1200" height="720" fill="#4f5144"/>
      <rect x="30" y="30" width="1140" height="660" rx="8" fill="none" stroke="#d3b56f" stroke-width="3"/>
      <path d="M600 150v118M535 268h130M555 268v75M600 268v75M645 268v75M525 343h150" fill="none" stroke="#f0d38c" stroke-width="12" stroke-linecap="round"/>
      <path d="M500 365h200" stroke="#ce1126" stroke-width="8"/>
      <text x="600" y="458" text-anchor="middle" direction="rtl" unicode-bidi="bidi-override" fill="#fff8ea" font-family="Arial, sans-serif" font-size="55" font-weight="700">${escapeXml(logo.nameAr)}</text>
      <text x="600" y="535" text-anchor="middle" fill="#f0d38c" font-family="Georgia, serif" font-size="45" font-weight="700" letter-spacing="2">${escapeXml(logo.shortNameEn)}</text>
      <text x="600" y="581" text-anchor="middle" fill="#fff8ea" font-family="Arial, sans-serif" font-size="22" letter-spacing="5">${escapeXml(logo.descriptorEn)}</text>
    </svg>
  `);

  await sharp(svg, { density: 180 })
    .resize({ ...canvas, fit: "fill" })
    .jpeg({ quality: 94, chromaSubsampling: "4:4:4" })
    .toFile(outputPath);
}

async function removeNearWhite(input, minimumThreshold = 228) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const whitePoint = minimumThreshold < 220 ? minimumThreshold + 40 : 252;

  for (let offset = 0; offset < data.length; offset += info.channels) {
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const alpha = data[offset + 3];
    const minimum = Math.min(red, green, blue);
    const maximum = Math.max(red, green, blue);

    if (minimum >= minimumThreshold && maximum - minimum <= 25) {
      const fadeRange = Math.max(1, whitePoint - minimumThreshold);
      const coverage = Math.max(0, Math.min(1, (whitePoint - minimum) / fadeRange));
      data[offset + 3] = Math.round(alpha * coverage);
    }
  }

  return sharp(data, { raw: info }).png().toBuffer();
}

function identityBorder(color) {
  return Buffer.from(`
    <svg width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="28" y="28" width="1144" height="664" rx="8" fill="none" stroke="${color}" stroke-width="3" opacity="0.75"/>
    </svg>
  `);
}

async function loadInput(source) {
  if (!/^https?:\/\//i.test(source)) return source;
  const response = await fetch(source, { headers: { "user-agent": "Wathiqa archive asset curator/1.0" } });
  if (!response.ok) throw new Error(`Could not download ${source}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function relativeCrop(metadata, crop) {
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (!width || !height) throw new Error("Unable to read source dimensions for logo crop");

  const left = Math.max(0, Math.round(width * crop.left));
  const top = Math.max(0, Math.round(height * crop.top));
  return {
    left,
    top,
    width: Math.min(width - left, Math.max(1, Math.round(width * crop.width))),
    height: Math.min(height - top, Math.max(1, Math.round(height * crop.height)))
  };
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
