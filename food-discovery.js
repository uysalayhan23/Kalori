/* User-initiated Open Food Facts product lookup. No automatic search-as-you-type. */
(function(root){
  'use strict';
  const STORE_KEY='kalori_food_library_v1';
  const ENDPOINT='https://world.openfoodfacts.org/cgi/search.pl';
  const FIELDS='code,product_name,product_name_tr,brands,nutriments,quantity,stores';
  function url(query,options){
    const q=String(query??'').trim();
    if(q.length<3||q.length>80)throw Error('Arama 3–80 karakter olmalı.');
    const params=new URLSearchParams({search_terms:q,search_simple:'1',action:'process',json:'1',page_size:'20',fields:FIELDS});
    // OFF's legacy full-text search supports taxonomy tag clauses. For the
    // Turkish audience, narrow the voluntarily initiated lookup to products
    // reported for Türkiye; callers may explicitly request global results.
    if(options?.turkeyOnly!==false){
      params.set('tagtype_0','countries');
      params.set('tag_contains_0','contains');
      params.set('tag_0','en:turkey');
    }
    return ENDPOINT+'?'+params.toString();
  }
  const MARKET_PATTERNS=Object.freeze([
    ['BİM',/^bim(?: market(?:ler(?:i)?)?)?$/],
    ['A101',/^a101(?: market(?:ler(?:i)?)?)?$/],
    ['ŞOK',/^sok(?: market(?:ler(?:i)?)?)?$/],
    ['Migros',/^migros(?: jet)?(?: market(?:ler(?:i)?)?)?$/],
    ['Anpa Gross',/^anpa gross(?: market(?:ler(?:i)?)?)?$/]
  ]);
  function reportedMarketTags(stores){
    // A seller named in OFF's crowdsourced "stores" field is only a source
    // report, never a guarantee of present-day stock or nationwide listing.
    const segments=String(stores||'').split(/[,;|]/).map(segment=>segment
      .toLocaleLowerCase('tr').normalize('NFKD')
      .replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i')
      .replace(/\s+/g,' ').trim());
    return MARKET_PATTERNS.filter(([,pattern])=>segments.some(segment=>pattern.test(segment)))
      .map(([canonical])=>canonical);
  }
  function numeric(value,max){
    // Number('   '), Number(false) and Number([]) are zero in JavaScript,
    // but none is an observed nutrient value. Keep unknown distinct from 0.
    if(typeof value==='string'){
      if(!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))return null;
    }else if(typeof value!=='number')return null;
    const n=Number(value);
    return Number.isFinite(n)&&n>=0&&n<=max?n:null;
  }
  function validGtin(code){
    // Only GTIN-8/12/13/14 with GS1 modulo-10 check digits can be treated
    // as newly sourced packaged products. Do not reinterpret old user data.
    if(typeof code!=='string'||!/^(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})$/.test(code))return false;
    let sum=0,multiplier=3;
    for(let index=code.length-2;index>=0;index--,multiplier=4-multiplier)
      sum+=Number(code[index])*multiplier;
    return (10-sum%10)%10===Number(code[code.length-1]);
  }
  function normalize(product){
    if(!product||typeof product!=='object')return null;
    const code=String(product.code||'').trim();
    if(!validGtin(code))return null;
    // OFF may supply a Turkish field containing only whitespace; prefer a
    // non-empty sourced name rather than discarding the real English label.
    const name=(typeof product.product_name_tr==='string'&&product.product_name_tr.trim())||
      (typeof product.product_name==='string'&&product.product_name.trim())||'';
    const energy=numeric(product.nutriments?.['energy-kcal_100g'],900);
    if(!name||energy===null)return null;
    const nutrients=product.nutriments;
    const protein=numeric(nutrients.proteins_100g,100),carbs=numeric(nutrients.carbohydrates_100g,100),fat=numeric(nutrients.fat_100g,100);
    if(energy===0){
      // Match the offline OFF importer's zero-kcal safeguards. An impossible
      // zero must not be accepted simply because a user searched online.
      if(['gofret','çikolata','bisküvi','cips','kraker','kek','wafer','chocolate','biscuit','chips']
        .some(word=>name.toLocaleLowerCase('tr').includes(word))||[protein,carbs,fat].some(value=>value!==null&&value>0))return null;
    }
    const reportedStores=typeof product.stores==='string'?product.stores.trim().slice(0,200):'';
    let brand=typeof product.brands==='string'?product.brands.split(',')[0].trim().slice(0,80):'';
    // Occasionally OFF's community brand field contains only the pack size.
    // Match the offline importer: that is not evidence of a manufacturer.
    if(/^\d+(?:[.,]\d+)?\s*(?:g|gr|kg|l|ml)\.?$/i.test(brand))brand='';
    return {
      id:'user-off-'+code,barcode:code,name:name.slice(0,120),
      brand,store:'',
      reportedStores,reportedMarketTags:reportedMarketTags(reportedStores),
      category:'Paketli market ürünleri',kcal:energy,
      protein,carbs,fat,
      quantity:String(product.quantity||'').slice(0,80),
      source:'Open Food Facts',verification:'community_reported',
      sourceReference:'https://world.openfoodfacts.org/product/'+code,
      notes:'Topluluk kaydı. Besin değerlerini ambalajla karşılaştır.'
    };
  }
  async function search(query,fetchFn,signal,options){
    const address=url(query,options);
    const result=await fetchFn(address,{method:'GET',headers:{Accept:'application/json'},signal});
    if(!result.ok)throw Error('Search HTTP '+result.status);
    const body=await result.json();
    if(!body||!Array.isArray(body.products))throw Error('Unexpected product response');
    const unique=new Set();
    return body.products.map(normalize).filter(item=>{
      if(!item||unique.has(item.barcode))return false;
      unique.add(item.barcode);return true;
    }).slice(0,20);
  }
  function save(storage,product){
    if(!product||!/^user-off-\d{8,14}$/.test(product.id)||product.id!=='user-off-'+product.barcode||
      !validGtin(product.barcode)||typeof product.name!=='string'||!product.name||numeric(product.kcal,900)===null)throw Error('Invalid food');
    if(storage.getItem('kalori_restore_pending_v1')!==null)throw Error('Combined restore pending');
    const raw=storage.getItem(STORE_KEY);
    const existing=raw===null?[]:JSON.parse(raw);
    if(!Array.isArray(existing)||existing.length>20000||existing.some(item=>!item||typeof item.id!=='string'||!item.id||typeof item.name!=='string'||!item.name.trim()||!Number.isFinite(item.kcal)))throw Error('Food library unreadable');
    // A personal food may have the same barcode but a different identity, or
    // an old OFF identity with manually corrected source/nutrition. Neither
    // is consent to erase that user's record during a network re-import.
    if(existing.some(item=>(item.barcode===product.barcode&&item.id!==product.id)||
      (item.id===product.id&&item.source!=='Open Food Facts')))
      throw Error('Barkod çakışması: kişisel yiyecek kaydı korunuyor');
    // Community snapshots can change over time, and the user may have
    // annotated even a record whose source still says Open Food Facts.
    // A matching ID is not permission to replace any differing field.
    const saved=existing.find(item=>item.id===product.id);
    if(saved){
      if(JSON.stringify(saved)!==JSON.stringify(product))
        throw Error('Barkod çakışması: önceki yiyecek kaydı farklı, korunuyor');
      return existing; // Identical repeat is read-only and idempotent.
    }
    const next=existing.filter(item=>item.id!==product.id);
    next.push(product);
    if(next.length>20000)throw Error('Food library full (20000 records)');
    // Best-effort stale-save guard across tabs; the document may have changed
    // since this handler read its local snapshot.
    if(storage.getItem(STORE_KEY)!==raw)throw Error('Food library changed during import');
    // A combined v3 restore may start after the first marker check without
    // changing the library until its later section writes. Refuse the import
    // while its transaction owns storage, even if the library bytes match.
    if(storage.getItem('kalori_restore_pending_v1')!==null)throw Error('Combined restore pending');
    const expected=JSON.stringify(next);
    storage.setItem(STORE_KEY,expected);
    // A restore can also start while setItem is in progress. We cannot safely
    // roll back another tab's writes without an atomic transaction; fail the
    // success acknowledgement and leave the recovery marker untouched.
    if(storage.getItem('kalori_restore_pending_v1')!==null)throw Error('Combined restore pending');
    if(storage.getItem(STORE_KEY)!==expected)
      throw Error('Food library changed during import');
    return next;
  }
  const api=Object.freeze({url,numeric,normalize,reportedMarketTags,search,save,STORE_KEY});
  root.KaloriFoodDiscovery=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
