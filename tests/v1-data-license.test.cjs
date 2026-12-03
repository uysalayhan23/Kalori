const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'foods.html'),'utf8');
for(const url of ['https://world.openfoodfacts.org/','https://opendatacommons.org/licenses/odbl/1-0/','https://opendatacommons.org/licenses/dbcl/1-0/','https://creativecommons.org/publicdomain/zero/1.0/'])assert.ok(html.includes('href="'+url+'"'), 'Missing user-facing licence URI '+url);
const data=JSON.parse(fs.readFileSync(path.join(root,'docs/off-reuse.json'),'utf8'));
const expected=require('../tools/export_off_reuse.cjs').snapshot();
assert.deepEqual(data,expected,'The machine-readable companion must match the current shipped data and transformations');
assert.equal(data.raw.length,85);assert.equal(data.daily.length,52-11); // exact number of OFF-derived daily choices; label records separate
assert.equal(data.raw.every(f=>f.source==='Open Food Facts'),true);
assert.equal(data.daily.every(f=>f.record.id.startsWith('off-')),true);
assert.ok(data.license.database.endsWith('/odbl/1-0/'));
assert.ok(data.license.contents.endsWith('/dbcl/1-0/'));
console.log('PASS data licence notices and machine-readable OFF companion');
