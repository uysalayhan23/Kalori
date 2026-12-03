/* Quality flags for community-submitted records; never silently edit nutritional numbers. */
globalThis.KaloriFoodQuality=Object.freeze({
  reviewBarcodes:Object.freeze({
    "8680908020014":"Enerji ve makrolar tutarsız; kuru/pişmiş temelini kontrol edin.",
    "8691641529016":"Enerji ve makrolar arasında belirgin fark var.",
    "18921102":"Ürün adı ve besin bileşimi uyuşmayabilir.",
    "1500144801659":"Paket miktarı alanı para birimi içeriyor.",
    "5000112664478":"Karbonhidrat miktarı paket toplamı olabilir; 100 birimi doğrulanmadı.",
    "80176800":"Ürün adıyla paket miktarı çelişiyor."
  }),
  warning(food){
    if(!food||food.source!=="Open Food Facts")return "";
    const specific=this.reviewBarcodes[food.barcode];
    if(this.isLiquid(food)){
      if(this.zeroEnergyLiquid(food))return "Topluluk verisindeki 0 kcal bilgisini ambalajla doğrula."+(specific?" "+specific:"");
      return "Sıvı üründe değerlerin 100 g / 100 ml temeli doğrulanmadı. Gram hesabı uygulanmamalı."+(specific?" "+specific:"");
    }
    return specific||"";
  },
  // Warnings are review blockers, not proof of a specific corrected value.
  // Snapshot of all 28 reviewed OFF barcodes at the pinned source. Keep
  // blocking these IDs even if a later community import drops its quantity.
  quarantinedBarcodes:Object.freeze(['8690574114528','8692886310711','8691381000486','4000177407608','5000112672039','5000112664478','5000112664881','8695077100092','8695077102010','8691395001059','8680014082111','5000112666076','8680908020014','8690504410911','18921102','8692813005574','8692813005598','8691641529016','80176800','8690574114795','8690574114498','8690525060478','8683130067796','8684458000007','8695077092021','86935241','1500144801659','1500144801765']),
  isQuarantined(food){return Boolean(food&&(food.source==='estimate'||(food.source==='Open Food Facts'&&(this.quarantinedBarcodes.includes(food.barcode)||this.warning(food)))))},
  // Reviewed label correction: preserve the pinned OFF bytes, old IDs and saved entries.
  // Match only the complete original snapshot; no blanket rounding tolerance.
  reviewedFood(food){
    if(food?.id==='off-8690120070148'&&food.barcode==='8690120070148'&&food.name==='Banada'&&food.brand==='Torku'&&food.quantity==='700g'&&food.source==='Open Food Facts'&&food.verification==='community_reported'&&food.basis==='100 g or 100 ml (verify product type/label)'&&food.sourceReference==='https://world.openfoodfacts.org/product/8690120070148'&&food.kcal===537&&food.protein===6.5&&food.fat===31&&food.carbs===55.4&&!this.isQuarantined(food)){
      return {...food,fat:31.1,basis:'per_100g',sourceReference:'https://www.migros.com.tr/torku-banada-kakaolu-findik-kremasi-700-g-p-6d307a',originalSourceReference:food.sourceReference,nutritionCorrection:'OFF: 31 g; tedarikçi etiketi: 31,1 g / 100 g (2026-12-02)'};
    }
    return food;
  },
  activePackaged(records){return Array.isArray(records)?records.filter(food=>food&&!this.isQuarantined(food)).map(food=>this.reviewedFood(food)):[]},
  // A producer-confirmed liquid must not inherit the old community gram fallback.
  isPinarLegacy(food){return food?.source==='Open Food Facts'&&['8690565100530','08690565100530'].includes(food.barcode)},
  // Only suppress the exact pinned community snapshot when its approved successor
  // is present. Other rows (including different snapshots or duplicates) fail closed.
  resolveLocalBarcodeRows(rows){
    if(!Array.isArray(rows)||rows.length!==2)return rows;
    const approved=rows.find(f=>f?.id==='label-8690565100530'&&f.barcode==='8690565100530'&&f.sourceVersion==='pinar-8690565100530-2026-12-03-v1'&&f.supersedesSourceId==='off-8690565100530');
    const raw=rows.find(f=>f!==approved);
    const pinned={id:'off-8690565100530',barcode:'8690565100530',name:'Pinar Süt 1 lt',brand:'Pinar',quantity:'',source:'Open Food Facts',verification:'community_reported',basis:'100 g or 100 ml (verify product type/label)',sourceReference:'https://world.openfoodfacts.org/product/8690565100530',kcal:64,protein:3.3,fat:3.5,carbs:4.8,lastModified:'1787482268',store:'',reportedStores:'',category:'Paketli market ürünleri'};
    return approved&&raw&&Object.keys(pinned).every(k=>raw[k]===pinned[k])&&Array.isArray(raw.reportedMarketTags)&&raw.reportedMarketTags.length===0&&Object.keys(raw).length===Object.keys(pinned).length+1?[approved]:rows;
  },
  isLiquid(food){return this.isPinarLegacy(food)|| food?.basis==='per_100ml'||Boolean(food?.source==="Open Food Facts"&&/(?:^|\s)\d+(?:[.,]\d+)?\s*(?:ml|l|litre|lt)\b/i.test(String(food.quantity||"").trim()))},
  zeroEnergyLiquid(food){return this.isLiquid(food)&&food.kcal===0&&[food.protein,food.carbs,food.fat].every(v=>v==null||v===0)},
  // A source explicitly published per 100 ml is not a per-100-g record.
  amountUnit(food){return this.isLiquid(food)?'ml':'g'},
  blocksGrams(food){return food?.basis==='per_100ml'||(this.isLiquid(food)&&!this.zeroEnergyLiquid(food))},
  isPersonalVolume(food){
    return Boolean(food?.basis==='per_100ml'&&food.source==='user'&&food.verification==='user_declared'&&typeof food.id==='string'&&food.id.startsWith('user-')&&!food.barcode&&!food.sourceReference&&!food.portions&&!food.quantity&&!food.replaces&&!food.deleted);
  },
  blocksAmount(food){
    if(food?.basis==='per_100ml'&&this.isPersonalVolume(food))return false;
    if(food?.basis==='per_100ml')return !(/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(String(food.sourceReference||''))&&((food.source==='Üretici beyanı'&&food.verification==='manufacturer_declared')||(food.source==='Tedarikçi etiket beyanı'&&food.verification==='supplier_label')));
    return this.blocksGrams(food);
  },
  amountNutrient(food,key,amount,unit){
    if(!food||!['kcal','protein','fat','carbs'].includes(key)||unit!==this.amountUnit(food)||this.blocksAmount(food)||typeof amount!=='number'||!Number.isFinite(amount)||amount<0.1||amount>10000)return null;
    const value=food[key];return typeof value==='number'&&Number.isFinite(value)&&value>=0?value*amount/100:null;
  }
});
