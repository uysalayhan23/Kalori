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
  activePackaged(records){return Array.isArray(records)?records.filter(food=>food&&!this.isQuarantined(food)):[]},
  isLiquid(food){return Boolean(food?.source==="Open Food Facts"&&/(?:^|\s)\d+(?:[.,]\d+)?\s*(?:ml|l|litre|lt)\b/i.test(String(food.quantity||"").trim()))},
  zeroEnergyLiquid(food){return this.isLiquid(food)&&food.kcal===0&&[food.protein,food.carbs,food.fat].every(v=>v==null||v===0)},
  blocksGrams(food){return this.isLiquid(food)&&!this.zeroEnergyLiquid(food)}
});
