import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

const approvedAssets = {
  "apps/web/public/images/resilience-nav-logo.jpg": "9fcce71c4667fcdb1c0dcd71e7ca7aae51b44a459b0ca43765746b1eb9802d43",
  "apps/web/public/images/nav-bar-red.png": "926a8fd0561ee05a5c9c2d470505a24501a9b630028207c405942274ef2d18ac",
  "apps/web/public/images/resilience-hero-king.jpg": "7976837ea0e55369e38b607fe45bdd63436aafd89a883f7ce57ddf3cfb476c1d",
  "apps/web/public/images/resilience-hero-king-portrait.jpg": "97a83ba8bc3124ecd3ddc312e3487add510803b25b60836a0b77ac9077cebcca",
  "apps/web/public/images/resilience-hero-king-landscape.jpg": "60e5164d6259dfe3a7ca7ed5891f84cb64478c91f40a042d64eed302a51c9b97",
  "apps/web/public/images/resilience-coin-individual.jpg": "8442da4e93bf0b2f5d3c59b1c7d5edb9f1d7fb68a4c80ff63d97a13ef7acc9fb",
  "apps/web/public/images/resilience-coin-family.jpg": "9187637ba6f903ad7b7ec41526eba2740756d198d6a8393e133fe0012f138b94",
  "apps/web/public/images/resilience-coin-organisation.jpg": "c21f8701bc1624dbdf4ad9710ffeeac143c6c9c695be9b4884815bd5157c9951",
  "apps/web/public/images/resilience-coin-ministry.jpg": "725b8b58368d5569952dd679ec776b9b408fce41987594600db4173214686f91",
  "apps/web/public/images/category-individual.png": "49aee4ec49fe2efdf09385e6b739035c7d458898c0d950e26c3fa63108eb067f",
  "apps/web/public/images/category-family.png": "aa5553b9b16f57dd0dd09422991449804fcf4e32b88a1fdc78f98bd7390cf872",
  "apps/web/public/images/category-organisation.png": "4aa050ef209466a026d370cb47c863d5791d9381bed8f279d3db423af37104e6",
  "apps/web/public/images/category-ministry.png": "6a9e90ac32c98e143a7d17d453262a20d7afd42ed91ed4192b662968ea3da44a"
};

const failures = [];

for (const [relativePath, expectedHash] of Object.entries(approvedAssets)) {
  try {
    const bytes = await readFile(new URL(relativePath.replaceAll("\\", "/"), `file:///${root.replaceAll("\\", "/")}/`));
    const actualHash = createHash("sha256").update(bytes).digest("hex");

    if (actualHash !== expectedHash) {
      failures.push(`${relativePath}: expected ${expectedHash}, received ${actualHash}`);
    }
  } catch (error) {
    failures.push(`${relativePath}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failures.length > 0) {
  console.error("Version 117 design asset check failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Version 117 design asset check passed (${Object.keys(approvedAssets).length} assets).`);
}
