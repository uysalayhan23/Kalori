/* Deterministic export of shipped public OFF records only. Never reads personal storage. */
const fs=require('node:fs');
const path=require('node:path');
require('../packaged-foods.js');require('../food-quality.js');require('../food-catalog.js');
const search=require('../food-search.js');
function snapshot(){
  const raw=globalThis.KaloriPackagedFoods;
  const q=globalThis.KaloriFoodQuality;
  const active=q.activePackaged(raw);
  // Use the same catalogue selection as the app, with label records kept distinct.
  const daily=search.dailyFoods([...globalThis.KaloriFoodCatalog.foods,...active]).filter(f=>f.source==='Open Food Facts').map(record=>({record,label:search.dailyLabel(record),category:search.dailyCategory(record),portions:search.dailyPortions(record)}));
  return {schema:1,source:'Open Food Facts',sourceUrl:'https://world.openfoodfacts.org/',license:{database:'https://opendatacommons.org/licenses/odbl/1-0/',contents:'https://opendatacommons.org/licenses/dbcl/1-0/'},scope:'Bundled OFF records and OFF-derived public catalogue views; no personal data, no images, no separate producer-only records.',changes:['Imported subset and normalized fields','Quarantine and warning decisions','Reviewed nutrient corrections with original source references','Turkish display aliases, category and evidence-based measures'],raw,active,daily};
}
module.exports={snapshot};
if(require.main===module)fs.writeFileSync(path.join(__dirname,'../docs/off-reuse.json'),JSON.stringify(snapshot(),null,2)+'\n');
