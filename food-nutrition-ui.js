/* FoodData Central provenance, portion and nutrient details; loaded only on request. */
(function(root){
  'use strict';
  const known=Object.freeze({
    '1003':'Protein','1004':'Toplam yağ','1005':'Karbonhidrat','1008':'Enerji (kcal)',
    '1079':'Lif','2000':'Toplam şeker','1093':'Sodyum','1092':'Potasyum',
    '1087':'Kalsiyum','1089':'Demir','1162':'C vitamini','1253':'Kolesterol',
    '1258':'Doymuş yağ','2047':'Enerji (Atwater genel)','2048':'Enerji (Atwater özel)'
  });
  let nutrientData;
  const hasNumber=n=>typeof n==='number'&&Number.isFinite(n);
  const format=n=>hasNumber(n)?n.toLocaleString('tr-TR',{maximumFractionDigits:2}):'bilinmiyor';
  const unspecifiedPortion=label=>/^(?:quantity|amount) not specified$/i.test(String(label||'').trim());
  // Explain only unambiguous USDA measure names. Keep the *original English*
  // label beside every translation; a US cup is never a Turkish drinking glass
  // and no source mass is converted to a guessed milliliter volume.
  function portionLabel(portion,food){
    const original=String(portion?.label||'').trim();
    if(!original||!/^USDA (?:FNDDS|SR Legacy) /.test(String(food?.source||'')))return original;
    if(unspecifiedPortion(original))return 'Kaynakta miktar belirtilmemiş ('+original+')';
    let translated='';let m;
    if((m=original.match(/^(\d+(?:[.,]\d+)?(?:\/\d+)?) cups?$/i)))translated=m[1]+' ABD ölçü kabı';
    else if((m=original.match(/^(\d+(?:[.,]\d+)?) cans? \((\d+(?:[.,]\d+)?) fl oz\)$/i)))translated=m[1]+' kutu ('+m[2]+' sıvı ons)';
    else if((m=original.match(/^(\d+(?:[.,]\d+)?) large eggs?$/i)))translated=m[1]+' büyük yumurta';
    else if((m=original.match(/^(\d+(?:[.,]\d+)?) pieces?$/i)))translated=m[1]+' parça';
    else if((m=original.match(/^(\d+(?:[.,]\d+)?) rolls?$/i)))translated=m[1]+' rulo';
    else if((m=original.match(/^(\d+(?:[.,]\d+)?) fl oz$/i)))translated=m[1]+' sıvı ons';
    return translated?translated+' (kaynak: '+original+')':original;
  }
  const describe=f=>{
    const metrics=[['Protein',f.protein,'g'],['Karbonhidrat',f.carbs,'g'],['Yağ',f.fat,'g'],['Lif',f.fiber,'g'],['Şeker',f.sugars,'g'],['Sodyum',f.sodium,'mg']];
    return metrics.filter(([,v])=>hasNumber(v)).map(([k,v,u])=>k+' '+format(v)+' '+u).join(' · ');
  };
  function details(f){
    const box=document.createElement('details');box.className='kh-nutrient-details';
    const summary=document.createElement('summary');summary.textContent='Porsiyon ve besin değerleri';box.append(summary);
    const content=document.createElement('div');content.className='kh-nutrient-content';box.append(content);
    let initialized=false,loading=false,loaded=false,status;
    box.addEventListener('toggle',async()=>{
      if(!box.open||loaded||loading)return;
      if(!initialized){
      initialized=true;
      const volume=f.basis==='per_100ml';
      const liquid=f.source==='Open Food Facts'&&/(?:^|\s)\d+(?:[.,]\d+)?\s*(?:ml|l|litre|lt)\b/i.test(String(f.quantity||'').trim());
      const zeroSafe=liquid&&f.kcal===0&&[f.protein,f.carbs,f.fat].every(v=>v==null||v===0);
      const title=document.createElement('p');title.className='muted';
      title.textContent=volume?'Tüm değerler 100 ml içindir. Gram dönüşümü yapılmaz.':liquid?(zeroSafe?
        'Open Food Facts kaydında 100 g / 100 ml temeli doğrulanmadı; 0 kcal her iki ölçüde de sıfır kalır. Etiketle karşılaştır.':
        'Sıvı ürünün 100 g / 100 ml temeli doğrulanmadı; enerji ve porsiyon hesabı yapılamaz. Etiketi kontrol et.'):
        'Tüm değerler 100 gram içindir. Porsiyon gramları kaynak veriden alınmıştır.';
      content.append(title);
      const validPortions=root.KaloriFoodSearch?.dailyPortions?root.KaloriFoodSearch.dailyPortions(f):!volume&&Array.isArray(f.portions)?f.portions.filter(portion=>hasNumber(portion.grams)&&portion.grams>0&&typeof portion.label==='string'&&portion.label.trim()):[];
      if(validPortions.length){
        const heading=document.createElement('strong');heading.textContent='Kaynakta belirtilen porsiyonlar';content.append(heading);
        const portions=document.createElement('div');portions.className='kh-source-portions';
        const remaining=document.createElement('div');remaining.className='kh-source-portions';
        for(const [i,portion] of validPortions.entries()){
          const measure=volume?portion.milliliters:portion.grams;const actionable=!liquid&&!unspecifiedPortion(portion.label)&&hasNumber(measure)&&measure>0&&measure<=10000;
          const item=document.createElement(actionable?'a':'p');item.className='kh-source-portion'+(actionable?'':' kh-source-portion-readonly');
          if(actionable)item.href='meal-builder.html?foodId='+encodeURIComponent(f.id)+(volume?'':'&grams='+encodeURIComponent(portion.grams)+(portion.sourceLabel?'&measure='+encodeURIComponent(portion.sourceLabel):''));
          item.textContent=(portion.sourceLabel?portion.label:portionLabel(portion,f))+' · '+format(measure)+' '+(volume?'ml':'g')+
            (actionable&&hasNumber(f.kcal)?' · '+format(f.kcal*measure/100)+' kcal':'')+
            (actionable?'':' · Kaynak kaydı; doğrudan seçilemez');
          (i<6?portions:remaining).append(item);
        }
        content.append(portions);
        // Keep the separately checked household-measure evidence visible.
        for(const url of new Set(validPortions.map(p=>p.sourceReference).filter(u=>typeof u==='string'&&/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(u)))){
          if(url===f.sourceReference)continue;
          const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Porsiyon kaynağını aç';content.append(link);
        }
        if(validPortions.length>6){
          const more=document.createElement('details');more.className='kh-inline-details';
          const label=document.createElement('summary');label.textContent='Diğer '+(validPortions.length-6)+' porsiyonu göster';
          more.append(label,remaining);content.append(more);
        }
      }else{
        const noPortion=document.createElement('p');noPortion.className='muted';noPortion.textContent=volume||liquid?
          'Bu içecek için kaynakta doğrulanmış porsiyon miktarı bulunmuyor. Miktarı mililitre olarak kaydedebilirsin.':
          'Bu kayıt için doğrulanmış porsiyon ağırlığı yayımlanmamış. Gram girerek hesaplayabilirsin.';content.append(noPortion);
      }
      if(f.nutritionCorrection){const note=document.createElement('p');note.className='muted';note.textContent=f.nutritionCorrection;content.append(note);}
      if(typeof f.sourceReference==='string'&&/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(f.sourceReference)){const link=document.createElement('a');link.href=f.sourceReference;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Kaynak kaydını aç';content.append(link)}
      else{const source=document.createElement('p');source.className='muted';source.textContent='Kaynak: '+(f.source||'Kullanıcı kaydı');content.append(source)}
      // A user's personal food/old imported record can contain arbitrary
      // additional fields, including fdcId. Never attach a different USDA
      // record's nutrient panel without matching source AND identity.
      const sourcedUSDA=Number.isSafeInteger(f.fdcId)&&f.fdcId>0&&
        f.id==='usda-'+f.fdcId&&/^USDA (?:FNDDS|SR Legacy) /.test(String(f.source||''));
      if(!sourcedUSDA){const note=document.createElement('p');note.className='muted';note.textContent='Bu kaynağın sunduğu besin alanları: '+(describe(f)||'enerji')+'. Diğer besin değerleri bilinmiyor.';content.append(note);loaded=true;return;}
      status=document.createElement('p');status.className='muted';content.append(status);
      }
      loading=true;status.textContent='Tüm besin değerleri yükleniyor…';
      try{
        if(!nutrientData)nutrientData=fetch('./usda-nutrients.json').then(r=>{if(!r.ok)throw Error('Veri dosyası bulunamadı');return r.json()}).catch(err=>{nutrientData=null;throw err});
        const data=await nutrientData;
        if(!box.isConnected)return;
        const nutrients=data.foods[String(f.fdcId)];
        if(!nutrients){status.textContent='Bu kaydın ayrıntılı ölçümleri mevcut değil.';return;}
        const table=document.createElement('table');table.className='kh-nutrient-table';
        let count=0;
        for(const [id,value] of Object.entries(nutrients)){
          if(!hasNumber(value))continue;
          const definition=data.definitions[id]||{};
          const row=document.createElement('tr'),name=document.createElement('th'),amount=document.createElement('td');
          name.scope='row';name.textContent=known[id]||('Besin öğesi '+id);
          amount.textContent=format(value)+' '+(definition.unit||'');row.append(name,amount);table.append(row);count++;
        }
        status.textContent=count+' ölçüm · 100 gram ürün için';
        const scroller=document.createElement('div');scroller.className='kh-nutrient-scroll';scroller.append(table);content.append(scroller);
        loaded=true;
      }catch{status.textContent='Ayrıntılı besin değerleri yüklenemedi. Temel bilgiler korunuyor; bölümü kapatıp yeniden açarak tekrar deneyebilirsin.';}
      finally{loading=false;}
    });
    return box;
  }
  root.KaloriFoodNutrition=Object.freeze({details,describe,format,portionLabel});
  if(typeof module==='object'&&module.exports)module.exports=root.KaloriFoodNutrition;
})(globalThis);
