import fs from 'node:fs';
import path from 'node:path';

const base = 'F:/laravel-penerima manfaat/storage/wilayah/db';

function findRow(dir, name) {
  const files = fs.readdirSync(path.join(base, dir)).filter((f) => f.endsWith('.sql'));
  for (const file of files) {
    const full = path.join(base, dir, file);
    const text = fs.readFileSync(full, 'utf8');
    // rows look like: ('32.05.07','Samarang',-7.1,107.8,'[[[...]]]')
    const re = /\('([^']*)','([^']*)',([\-\d.]+),([\d.]+),'(\[[\s\S]*?)'\)/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[2].toLowerCase().includes(name.toLowerCase())) {
        return { code: m[1], name: m[2], lat: Number(m[3]), lng: Number(m[4]), geometry: JSON.parse(m[5]) };
      }
    }
  }
  return null;
}

const kec = findRow('kec', 'Samarang');
const kab = findRow('kab', 'Garut');
const prov = findRow('prov', 'Jawa Barat');

console.log('kec', kec?.code, kec?.name, 'rings', kec?.geometry?.length);
console.log('kab', kab?.code, kab?.name, 'rings', kab?.geometry?.length);
console.log('prov', prov?.code, prov?.name, 'rings', prov?.geometry?.length);

const out = {
  kecamatan: kec?.geometry ?? [],
  kabupaten: kab?.geometry ?? [],
  provinsi: prov?.geometry ?? [],
  meta: {
    kecamatan: kec ? { code: kec.code, name: kec.name } : null,
    kabupaten: kab ? { code: kab.code, name: kab.name } : null,
    provinsi: prov ? { code: prov.code, name: prov.name } : null,
  },
};

const dir = path.resolve('public/geo');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'boundaries.json'), JSON.stringify(out));
console.log('written', path.join(dir, 'boundaries.json'), fs.statSync(path.join(dir, 'boundaries.json')).size, 'bytes');
