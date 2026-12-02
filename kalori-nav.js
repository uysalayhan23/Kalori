/* Kalori navigation: original icons, keyboard- and screen-reader-friendly. */
(function(){
  'use strict';
  if(!document.body || document.querySelector('.kh-tabbar'))return;
  const path=(location.pathname||'').split('/').pop()||'index.html';
  const home=path==='index.html';
  const meal=path==='meal-builder.html';
  const foods=['foods.html','barcode.html'].includes(path);
  const tracking=['tracking.html','history.html','blood-pressure.html','period-tracker.html'].includes(path);
  const profile=path==='profile.html';
  const icons={
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Z"/><path d="M9 21v-7h6v7"/>',
    meal:'<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M17 3v18M17 3c4 2 4 7 0 9"/>',
    foods:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    tracking:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3m3 0h3"/>',
    profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.4-7 8-7s8 3 8 7"/>'
  };
  const tabs=[
    {url:'index.html',text:'Bugün',icon:'home',active:home},
    {url:'meal-builder.html',text:'Öğün ekle',icon:'meal',active:meal},
    {url:'foods.html',text:'Yiyecekler',icon:'foods',active:foods},
    {url:'tracking.html',text:'Takip',icon:'tracking',active:tracking},
    {url:'profile.html',text:'Profil',icon:'profile',active:profile}
  ];
  const nav=document.createElement('nav');
  nav.className='kh-tabbar';
  nav.setAttribute('aria-label','Kalori alt gezinme');
  for(const tab of tabs){
    const a=document.createElement('a');
    a.href=tab.url;
    a.setAttribute('aria-label',tab.text);
    if(tab.active)a.setAttribute('aria-current','page');
    a.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[tab.icon]+'</svg><span>'+tab.text+'</span>';
    nav.appendChild(a);
  }
  document.body.appendChild(nav);
  // Navigation context belongs to the URL fragment, never the network/cache key.
  // It is not a journal write. The builder still requires explicit Save.
  const mealNames=['Kahvaltı','Öğle','Akşam','Ara öğün','Atıştırmalık'];
  function validDay(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.slice(0,4)<'0100')return false;
    const date=new Date(value+'T12:00:00Z');
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
  }
  const dayInput=(home||meal)?document.getElementById('day'):null;
  if(meal&&dayInput){
    const params=new URLSearchParams((location.hash||'').slice(1));
    const selected=params.get('day'),kind=params.get('meal');
    if(validDay(selected)&&params.getAll('day').length===1&&params.getAll('meal').length<=1&&
       [...params.keys()].every(k=>k==='day'||k==='meal')&&(kind===null||mealNames.includes(kind))){
      const selector=document.getElementById('meal');
      if(kind===null||selector&&Array.from(selector.options).some(o=>o.value===kind)){
        dayInput.value=selected;
        if(kind!==null)selector.value=kind;
        const details=dayInput.closest('details');if(details)details.open=true;
        dayInput.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
  }
  if(home&&dayInput){
    const primary=document.querySelector('#today .kh-primary-action');
    if(!primary)return;
    const quick=document.createElement('div');quick.id='khQuickMeals';quick.className='kh-quick-meals';
    const heading=document.createElement('h3');heading.textContent='Hızlı öğün ekle';quick.append(heading);
    const links=document.createElement('div');links.className='kh-quick-grid';quick.append(links);
    const mealLinks=mealNames.map(name=>{const a=document.createElement('a');a.textContent=name;links.append(a);return a});
    const normal=primary.querySelector('a[href="meal-builder.html"]');
    const navMeal=nav.querySelector('a[href="meal-builder.html"]');
    const dateStatus=document.createElement('p');dateStatus.className='muted';dateStatus.setAttribute('role','status');quick.append(dateStatus);
    function sync(){
      const value=dayInput.value,valid=validDay(value);
      const assign=(a,name)=>{if(!a)return;if(!valid){a.removeAttribute('href');a.setAttribute('aria-disabled','true');return}const query=new URLSearchParams({day:value});if(name)query.set('meal',name);a.href='meal-builder.html#'+query.toString();a.removeAttribute('aria-disabled')};
      mealLinks.forEach((a,i)=>assign(a,mealNames[i]));
      assign(normal);assign(navMeal);
      dateStatus.textContent=valid?'':'Öğün eklemek için geçerli bir tarih seç.';dateStatus.hidden=valid;
    }
    // Date arrow buttons change .value programmatically; delegated click runs
    // after their own handlers. Change covers the date picker; pageshow covers back.
    dayInput.addEventListener('change',sync);dayInput.addEventListener('input',sync);
    document.getElementById('today').addEventListener('click',sync);
    globalThis.addEventListener?.('pageshow',sync);sync();
    primary.after(quick);
    const choices=[['water','Su takibi','index.html#waterCard'],['history','Öğün geçmişim','history.html'],['bp','Tansiyon takibi','blood-pressure.html'],['period','Adet takvimi','period-tracker.html']];
    const key='kalori_ui_quick_links_v1';let selected=new Set();let preferenceReadable=true;
    try{const raw=localStorage.getItem(key);if(raw!==null){const value=JSON.parse(raw);if(!Array.isArray(value)||!value.every(x=>choices.some(c=>c[0]===x)))throw Error('Invalid UI preferences');selected=new Set(value)}}catch{preferenceReadable=false}
    const shortcuts=document.createElement('div');shortcuts.id='khQuickLinks';shortcuts.className='kh-quick-grid';
    const settings=document.createElement('details');settings.id='khQuickSettings';settings.className='kh-inline-details';
    const summary=document.createElement('summary');summary.textContent='Hızlı erişim kartlarını düzenle';settings.append(summary);
    const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');
    function renderLinks(){shortcuts.replaceChildren();for(const [id,label,href] of choices){if(!selected.has(id))continue;const a=document.createElement('a');a.href=href;a.textContent=label;shortcuts.append(a)}}
    for(const [id,label] of choices){
      const row=document.createElement('label');row.className='kh-quick-option';const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(id);row.append(input,document.createTextNode(label));settings.append(row);
      input.addEventListener('change',()=>{if(input.checked)selected.add(id);else selected.delete(id);renderLinks();
        try{if(!preferenceReadable)throw Error('Unreadable preferences');localStorage.setItem(key,JSON.stringify([...selected]));status.textContent='Kart tercihleri kaydedildi.'}catch{status.textContent='Kart seçimi yalnız bu ekranda geçerli; eski tercihler korunuyor.'}
      });
    }
    settings.append(status);quick.after(shortcuts,settings);renderLinks();
  }

  // Shortcuts only select an existing catalog option; they never add or save a meal.
  if(meal){
    const food=document.getElementById('food'),search=document.getElementById('foodSearch'),grams=document.getElementById('grams'),preset=document.getElementById('portionPreset');
    if(food&&search&&grams&&preset&&globalThis.KaloriFoodCatalog){
      const marker='kalori_restore_pending_v1';
      const catalog=new Map();
      for(const f of (globalThis.KaloriFoodSearch?.dailyFoods?.([...KaloriFoodCatalog.foods,...(globalThis.KaloriFoodQuality?.activePackaged?.(globalThis.KaloriPackagedFoods)||[]),...(globalThis.KaloriUSDAFoods?.foods||[])])||[]))if(typeof f?.id==='string'&&typeof f.name==='string')catalog.set(f.id,f);
      // Respect the builder's custom replacement/deletion rules. Custom-only
      // items remain available through ordinary search, not these shortcuts.
      try{const custom=JSON.parse(localStorage.getItem('kalori_food_library_v1')||'[]');if(!Array.isArray(custom))throw Error('Invalid catalog');for(const c of custom){if(c&&typeof c.name==='string'&&Number.isFinite(c.kcal)){if(c.replaces)catalog.delete(c.replaces);if(c.deleted)catalog.delete(c.deleted);if(c.id)catalog.delete(c.id)}}}catch{catalog.clear()}
      const panel=document.createElement('div');panel.id='khFoodShortcuts';panel.className='kh-food-shortcuts';
      const status=document.createElement('p');status.className='muted';status.setAttribute('role','status');
      const recent=document.createElement('div');recent.id='khRecentFoods';recent.className='kh-food-chip-list';
      const favorites=document.createElement('div');favorites.id='khFavoriteFoods';favorites.className='kh-food-chip-list';
      const toggle=document.createElement('button');toggle.id='khFavoriteToggle';toggle.type='button';toggle.className='secondary';
      const title=(text)=>{const h=document.createElement('h3');h.textContent=text;return h};
      panel.append(title('Son kullanılanlar'),recent,title('Favoriler'),favorites,toggle,status);search.parentElement.after(panel);
      let storedRaw=null,profileValue=null,ids=[],readable=false;
      // The released app has no legacy standalone favorite key. Never auto-import
      // an unreleased draft key after a profile restore or erase.
      function loadFavorites(){
        try{const snapshot=globalThis.KaloriFullBackup.readProfileSnapshot(localStorage);storedRaw=snapshot.raw;profileValue=snapshot.value;ids=profileValue.favoriteFoodIds||[];readable=true;}
        catch{storedRaw=null;profileValue=null;ids=[];readable=false;}
      }
      loadFavorites();
      function choose(id){
        const f=catalog.get(id);if(!f)return;
        search.value=globalThis.KaloriFoodSearch.dailyLabel(f);search.dispatchEvent(new Event('input',{bubbles:true}));
        if(!Array.from(food.options).some(o=>o.value===id)){food.value='';food.dispatchEvent(new Event('change',{bubbles:true}));status.textContent='Bu yiyecek artık seçilemiyor. Güncel listeden ara.';return}
        food.value=id;food.dispatchEvent(new Event('change',{bubbles:true}));status.textContent='Yiyecek seçildi. Miktarı ayrıca belirle.';const count=document.getElementById('portionCount');if(count&&!document.getElementById('portionCountRow').hidden)count.focus();else grams.focus();
      }
      function fill(box,values,empty){box.replaceChildren();for(const id of values.filter(x=>catalog.has(x)).slice(0,6)){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=globalThis.KaloriFoodSearch?.dailyLabel?.(catalog.get(id))||catalog.get(id).name;b.addEventListener('click',()=>choose(id));box.append(b)}if(!box.childNodes.length){const p=document.createElement('p');p.className='muted';p.textContent=empty;box.append(p)}}
      function refreshRecent(){let values=[];try{if(localStorage.getItem(marker)===null){const journal=globalThis.KaloriJournal.read(localStorage);values=[...new Set(journal.entries.filter(e=>catalog.has(e.foodId)&&validDay(e.day)).sort((a,b)=>b.day.localeCompare(a.day)||String(b.time||'').localeCompare(String(a.time||''))).map(e=>e.foodId))];if(localStorage.getItem(marker)!==null)values=[]}}catch{}fill(recent,values,'Henüz kullanılabilir kayıt yok.');}
      function refresh(){const id=food.value,active=ids.includes(id);toggle.disabled=!readable||!catalog.has(id);toggle.setAttribute('aria-pressed',String(active));toggle.textContent=active?'★ Favoriden çıkar':'☆ Favoriye ekle';fill(favorites,ids,'Henüz favori yok.');}
      toggle.addEventListener('click',()=>{
        const id=food.value;if(!readable||!catalog.has(id))return;
        const next=ids.includes(id)?ids.filter(x=>x!==id):[id,...ids];
        if(next.length>100){status.textContent='En fazla 100 favori saklanabilir.';return}
        try{const value={...profileValue,favoriteFoodIds:next};storedRaw=globalThis.KaloriFullBackup.writeProfileSnapshot(localStorage,storedRaw,value);profileValue=value;ids=next;refresh();status.textContent='Favoriler güncellendi.'}
        catch{loadFavorites();refresh();status.textContent='Favoriler kaydedilemedi veya başka sekmede değişti; güncel kayıtları kontrol et.';}
      });
      // Use only actual source-backed options already validated by the builder.
      const portions=document.createElement('div');portions.id='khPortionButtons';portions.className='kh-food-chip-list';preset.after(portions);
      function refreshPortions(){portions.replaceChildren();if(preset.closest('[hidden]')||document.getElementById('portionCountRow'))return;for(const option of Array.from(preset.options).filter(o=>o.value&&Number.isFinite(Number(o.value))&&Number(o.value)>0&&Number(o.value)<=10000).slice(0,4)){const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=option.textContent;b.addEventListener('click',()=>{if(!Array.from(preset.options).includes(option))return;preset.value=option.value;preset.dispatchEvent(new Event('change',{bubbles:true}));});portions.append(b)}}
      const update=()=>{refresh();refreshPortions()};food.addEventListener('change',update);search.addEventListener('input',update);
      new MutationObserver(update).observe(food,{childList:true});new MutationObserver(refreshPortions).observe(preset,{childList:true});
      const saved=document.getElementById('viewJournal');if(saved)new MutationObserver(refreshRecent).observe(saved,{attributes:true,attributeFilter:['hidden']});
      const refreshPrivate=()=>{loadFavorites();refreshRecent();refresh()};
      globalThis.addEventListener?.('pageshow',refreshPrivate);globalThis.addEventListener?.('storage',refreshPrivate);refreshRecent();update();
    }
  }
  // The standalone favorite key existed only in unreleased UX drafts. Never
  // resurrect it on profile restore/erase. Offer explicit deletion of its raw
  // data without touching the six v3 sections or silently migrating anything.
  if(profile){
    const legacyKey='kalori_ui_favorite_foods_v1',restoreKey='kalori_restore_pending_v1';
    try{
      const raw=localStorage.getItem(legacyKey),main=document.querySelector('.kh-profile');
      if(raw!==null&&main){
        const section=document.createElement('details');section.className='card kh-collapsible';
        const summary=document.createElement('summary');summary.textContent='Eski deneme favorileri';
        const note=document.createElement('p');note.textContent='Yayımlanmamış eski sürümün favorileri otomatik aktarılmaz veya kullanılmaz. Bu ayrı deneme kaydını istersen silebilirsin.';
        const button=document.createElement('button');button.type='button';button.className='danger';button.textContent='Eski deneme favorilerini sil';
        const status=document.createElement('p');status.setAttribute('role','status');
        button.addEventListener('click',()=>{
          if(!confirm('Yalnızca eski deneme favorileri silinsin mi? Güncel profil favorilerin korunur.'))return;
          try{
            if(localStorage.getItem(restoreKey)!==null||localStorage.getItem(legacyKey)!==raw)throw Error('stale');
            localStorage.removeItem(legacyKey);
            if(localStorage.getItem(restoreKey)!==null||localStorage.getItem(legacyKey)!==null)throw Error('uncertain');
            button.disabled=true;status.textContent='Eski deneme favorileri silindi.';
          }catch{status.textContent='Silme durumu doğrulanamadı; sayfayı yeniden açıp kayıtları kontrol et.';}
        });section.append(summary,note,button,status);main.append(section);
      }
    }catch{/* Storage denied: do not mutate or claim deletion. */}
  }
  // Keep the existing validated profile submit handler; provide its action
  // beside the diet fields rather than requiring a scroll back to the top.
  if(profile){const form=document.getElementById('form'),avoid=document.getElementById('avoid'),details=avoid?.closest('details');if(form&&details){const b=document.createElement('button');b.type='submit';b.className='kh-profile-save';b.textContent='Beslenme tercihlerini kaydet';details.append(b)}}

})();
