import { writeFile, mkdir } from 'node:fs/promises';

const BASE  ='https://www.trade-tariff.service.gov.uk/api/v2';
const OUT = 'tests/fixtures';

const targets = [
  ['commodity-declarable-10digit', `${BASE}/commodities/4202929110`],
  ['commodity-notfound-8digit',    `${BASE}/commodities/8421230000`],
  ['heading-8421',                 `${BASE}/headings/8421`],
  ['heading-7318',                 `${BASE}/headings/7318`],
];

await mkdir(OUT, {recursive: true});

for (const [name, url] of targets) {
    const res = await fetch(url);
    const body = await res.text();

  console.log(`${name}`);
  console.log(`  status: ${res.status}`);
  console.log(`  content-type: ${res.headers.get('content-type')}`);
  console.log(`  cache-control: ${res.headers.get('cache-control') ?? 'none'}`);
  console.log(`  etag: ${res.headers.get('etag') ?? 'none'}`);
  console.log('');

  let out = body;
  try { out = JSON.stringify(JSON.parse(body), null, 2); } catch {}

  await writeFile(`${OUT}/${name}.json`, out);
}