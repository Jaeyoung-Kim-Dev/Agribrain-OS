import fs from 'node:fs';
import path from 'node:path';

const OUTPUT_PATH = path.resolve(process.cwd(), 'data/field_telemetry.csv');
const TOTAL_ROWS = 100_000;

const FIELDS = [
  { code: 'FLD-01', baseMoisture: 31.0, baseNitrogen: 42.0, baseNdvi: 0.76 },
  // Intentional anomaly: drought stress on FLD-02
  { code: 'FLD-02', baseMoisture: 14.2, baseNitrogen: 38.0, baseNdvi: 0.49 },
  { code: 'FLD-03', baseMoisture: 28.5, baseNitrogen: 45.0, baseNdvi: 0.72 },
  // Intentional anomaly: excess nitrogen & weed pressure (low NDVI) on FLD-04
  { code: 'FLD-04', baseMoisture: 34.0, baseNitrogen: 78.5, baseNdvi: 0.54 },
  { code: 'FLD-05', baseMoisture: 29.8, baseNitrogen: 40.0, baseNdvi: 0.74 },
];

function randomJitter(range: number): number {
  return (Math.random() - 0.5) * 2 * range;
}

async function generate() {
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  const stream = fs.createWriteStream(OUTPUT_PATH, { encoding: 'utf-8' });

  // Write CSV header
  stream.write(
    'reading_id,field_code,zone_id,recorded_at,soil_moisture_pct,nitrogen_ppm,spray_volume_l_ha,ndvi_score,temp_c\n',
  );

  const now = Date.now();
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  for (let i = 1; i <= TOTAL_ROWS; i++) {
    const field = FIELDS[i % FIELDS.length]!;
    const zoneId = `Z-${(i % 12) + 1}`;
    const timestamp = new Date(
      now - Math.floor((i / TOTAL_ROWS) * thirtyDaysMs),
    ).toISOString();

    const moisture = Math.max(
      5,
      field.baseMoisture + randomJitter(3.5),
    ).toFixed(2);
    const nitrogen = Math.max(
      10,
      field.baseNitrogen + randomJitter(6.0),
    ).toFixed(2);
    const sprayVol = Math.max(0, 45 + randomJitter(12)).toFixed(2);
    const ndvi = Math.min(
      0.95,
      Math.max(0.2, field.baseNdvi + randomJitter(0.06)),
    ).toFixed(3);
    const tempC = (19.5 + randomJitter(6.5)).toFixed(1);

    const line = `${i},${field.code},${zoneId},${timestamp},${moisture},${nitrogen},${sprayVol},${ndvi},${tempC}\n`;

    if (!stream.write(line)) {
      await new Promise<void>((resolve) => stream.once('drain', resolve));
    }
  }

  stream.end();
  await new Promise<void>((resolve) => stream.on('finish', resolve));
  console.log(
    `Generated ${TOTAL_ROWS.toLocaleString()} telemetry rows at ${OUTPUT_PATH}`,
  );
}

generate().catch((err) => {
  console.error('Failed to generate telemetry dataset:', err);
  process.exit(1);
});
