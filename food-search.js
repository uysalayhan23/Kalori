/* Fast, deterministic, Turkish-aware search for the offline food catalogue. */
(function(root){
  'use strict';
  function normalize(text){
    return String(text??'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/ı/g,'i').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
  }
  function distanceOne(a,b){
    if(Math.abs(a.length-b.length)>1)return false;
    let x=0,y=0,changes=0;
    while(x<a.length&&y<b.length){
      if(a[x]===b[y]){x++;y++;continue;}
      if(++changes>1)return false;
      if(a.length>=b.length)x++;
      if(a.length<=b.length)y++;
    }
    return changes+(a.length-x)+(b.length-y)<=1;
  }
  function label(food){return food.name+([food.brand,food.store].filter(Boolean).length?' ('+[food.brand,food.store].filter(Boolean).join(', ')+')':'');}
  // Verified translations are presentation-only aliases for exact shipped USDA
  // records. The source's original English name stays visible, and journal
  // storage must continue to use food.name, not this display string.
  const sourcedTurkishNames=Object.freeze({
    'Soup, lentil':'Mercimek çorbası (genel tarif)',
    'Coffee, Turkish':'Türk kahvesi',
    'Coffee, brewed':'Demlenmiş kahve (filtre)',
    'Tea, hot, leaf, black':'Sıcak siyah çay',
    'Lemonade, fruit juice drink':'Limonata türü meyve suyu içeceği',
    'Orange juice, 100%, NFS':'%100 portakal suyu',
    'Grape leaves stuffed with rice':'Pirinçli yaprak sarma',
    'Stuffed pepper, with rice, meatless':'Pirinçli etsiz biber dolması',
    'Soft drink, cola':'Kola (alkolsüz)',
    'Bread, NS as to major flour':'Ekmek (un türü belirtilmemiş)',
    'Bread, white':'Beyaz ekmek',
    'Bread, whole wheat':'Tam buğday ekmeği',
    'Bread, rye':'Çavdar ekmeği',
    'Almonds, NFS':'Badem (türü belirtilmemiş)',
    'Strawberries, raw':'Çiğ çilek',
    'Tangerines, (mandarin oranges), raw':'Çiğ mandalina',
    'Grapefruit, raw':'Çiğ greyfurt',
    'Blueberries, raw':'Çiğ yaban mersini',
    'Lime, raw':'Çiğ misket limonu',
    'Passion fruit, raw':'Çiğ çarkıfelek meyvesi (marakuya)',
    'Kiwi fruit, raw':'Çiğ kivi',
    'Mulberries, raw':'Çiğ dut',
    'Pear, raw':'Çiğ armut',
    'Pomegranate, raw':'Çiğ nar',
    'Peach, raw':'Çiğ şeftali',
    'Apricot, raw':'Çiğ kayısı',
    'Cucumber, raw':'Çiğ salatalık',
    'Apple, raw':'Çiğ elma',
    'Broccoli, raw':'Çiğ brokoli',
    'Banana, raw':'Çiğ muz',
    'Spinach, raw':'Çiğ ıspanak',
    'Lettuce, raw':'Çiğ marul',
    'Watermelon, raw':'Çiğ karpuz',
    'Fish, salmon, NFS':'Somon (hazırlama türü belirtilmemiş)',
    'Grapes, raw':'Çiğ üzüm',
    'Eggplant, raw':'Çiğ patlıcan',
    'Chickpeas, NFS':'Nohut (hazırlama türü belirtilmemiş)',
    'Lentils, NFS':'Mercimek (hazırlama türü belirtilmemiş)',
    'Onions, raw':'Çiğ soğan',
    'Mushrooms, raw':'Çiğ mantar',
    'Oats, raw':'Çiğ yulaf',
    'Beans, NFS':'Fasulye (türü belirtilmemiş)',
    'Walnuts, excluding honey roasted':'Ceviz (balla kavrulmuşlar hariç)',
    'Grapes, raw':'Çiğ üzüm',
    'Onions, raw':'Çiğ soğan',
    'Cheese, NFS':'Peynir (türü belirtilmemiş)',
    'Corn, raw':'Çiğ mısır',
    'Rice, cooked, NFS':'Pişmiş pirinç (tarif belirtilmemiş)',
    'Fish, NFS':'Balık (türü belirtilmemiş)',
    'Chicken, NS as to part and cooking method, NS as to skin eaten':'Tavuk (parça, pişirme ve deri bilgisi belirtilmemiş)',
    'Peppers, raw, NFS':'Çiğ biber (türü belirtilmemiş)',
    'Cauliflower, raw':'Çiğ karnabahar',
    'Leeks, (bulb and lower leaf-portion), raw':'Çiğ pırasa (soğanımsı alt bölüm)',
    'Artichokes, (globe or french), raw':'Çiğ enginar',
    'Brussels sprouts, raw':'Çiğ Brüksel lahanası',
    'Radishes, raw':'Çiğ turp',
    'Beets, raw':'Çiğ pancar',
    Radish:'Turp (hazırlama türü belirtilmemiş)',
    'Green peas, raw':'Çiğ bezelye',
    'Cabbage, raw':'Çiğ lahana (türü belirtilmemiş)',
    'Summer squash, green, raw':'Çiğ yeşil yaz kabağı',
    Raisins:'Kuru üzüm',
    'Apricot, dried':'Kuru kayısı',
    'Prune, dried':'Kuru erik',
    'Figs, dried, uncooked':'Kuru incir (pişirilmemiş)',
    'Figs, raw':'Çiğ incir',
    'Parsley, raw':'Çiğ maydanoz',
    'Dill weed, fresh':'Taze dereotu',
    'Arugula, raw':'Çiğ roka',
    Artichoke:'Enginar (hazırlama türü belirtilmemiş)',
    'Chard, raw':'Çiğ pazı',
    'Okra, raw':'Çiğ bamya',
    'Purslane, raw':'Çiğ semizotu',
    'Asparagus, raw':'Çiğ kuşkonmaz',
    'Celeriac, raw':'Çiğ kök kereviz',
    'Celery, raw':'Çiğ sap kereviz',
    'Pumpkin, raw':'Çiğ bal kabağı',
    'Onions, green, raw':'Çiğ yeşil soğan',
    'Basil, raw':'Çiğ fesleğen',
    'Spices, basil, dried':'Kurutulmuş fesleğen',
    'Ginger root, raw':'Çiğ zencefil kökü',
    'Quinces, raw':'Çiğ ayva',
    'Blackberries, raw':'Çiğ böğürtlen',
    'Raspberries, raw':'Çiğ ahududu',
    'Cherries, raw':'Çiğ kiraz',
    'Cherries, sour, red, raw':'Çiğ vişne (kırmızı ekşi kiraz)',
    'Cherries, dried':'Kurutulmuş kiraz',
    'Coconut, fresh':'Taze Hindistan cevizi',
    'Quinoa, cooked':'Pişmiş kinoa',
    'Quinoa, uncooked':'Pişirilmemiş kinoa',
    Chestnuts:'Kestane (hazırlama türü belirtilmemiş)',
    'Pistachio nuts, NFS':'Antep fıstığı (tuz bilgisi belirtilmemiş)',
    'Pistachio nuts, salted':'Tuzlu Antep fıstığı',
    'Pistachio nuts, unsalted':'Tuzsuz Antep fıstığı',
    'Sunflower seeds, NFS':'Ay çekirdeği (tuz bilgisi belirtilmemiş)',
    'Sunflower seeds, plain, salted':'Tuzlu ay çekirdeği',
    'Sunflower seeds, plain, unsalted':'Tuzsuz ay çekirdeği',
    'Pumpkin seeds, NFS':'Kabak çekirdeği (tuz bilgisi belirtilmemiş)',
    'Pumpkin seeds, salted':'Tuzlu kabak çekirdeği',
    'Pumpkin seeds, unsalted':'Tuzsuz kabak çekirdeği',
    'Peanuts, NFS':'Yer fıstığı (hazırlama türü belirtilmemiş)',
    'Peanuts, boiled':'Haşlanmış yer fıstığı',
    'Peanuts, roasted, salted':'Tuzlu kavrulmuş yer fıstığı',
    'Peanuts, roasted, unsalted':'Tuzsuz kavrulmuş yer fıstığı',
    'Sesame seeds':'Susam tohumu',
    'Chia seeds':'Chia tohumu',
    'Seeds, flaxseed':'Keten tohumu',
    Date:'Hurma (türü belirtilmemiş)',
    'Dates, medjool':'Medjool hurma',
    'Dates, deglet noor':'Deglet Noor hurma',
    'Persimmon, raw':'Çiğ cennet/Trabzon hurması',
    'Persimmon, dried':'Kurutulmuş cennet/Trabzon hurması',
    'Spices, cumin seed':'Kimyon tohumu (baharat)',
    'Spices, cinnamon, ground':'Öğütülmüş tarçın',
    'Spices, turmeric, ground':'Öğütülmüş zerdeçal',
    'Spices, paprika':'Toz kırmızı biber (paprika baharatı)',
    'Spices, pepper, black':'Karabiber (baharat)',
    'Spices, thyme, dried':'Kurutulmuş kekik',
    'Thyme, fresh':'Taze kekik',
    'Spearmint, dried':'Kurutulmuş kıvırcık nane (spearmint)',
    'Peppermint, fresh':'Taze biber nanesi (peppermint)',
    'Spearmint, fresh':'Taze kıvırcık nane (spearmint)',
    'Coriander (cilantro) leaves, raw':'Çiğ kişniş yaprağı',
    'Spices, coriander leaf, dried':'Kurutulmuş kişniş yaprağı',
    'Spices, coriander seed':'Kişniş tohumu',
    'Spices, cloves, ground':'Öğütülmüş karanfil',
    'Spices, nutmeg, ground':'Öğütülmüş muskat',
    'Oil, nutmeg butter':'Muskat yağı (nutmeg butter)',
    'Spices, parsley, dried':'Kurutulmuş maydanoz',
    'Spices, dill weed, dried':'Kurutulmuş dereotu',
    'Pickles, NFS':'Turşu (türü belirtilmemiş)',
    'Pickles, cucumber, sour':'Ekşi salatalık turşusu',
    'Pickles, cucumber, sweet (includes bread and butter pickles)':'Tatlı salatalık turşusu (ekmek-tereyağı turşusu dâhil)',
    'Pickles, cucumber, dill or kosher dill':'Dereotlu salatalık turşusu',
    'Rosemary, fresh':'Taze biberiye',
    'Spices, rosemary, dried':'Kurutulmuş biberiye (baharat)',
    'Spices, bay leaf':'Defne yaprağı (baharat)',
    'Spices, sage, ground':'Öğütülmüş adaçayı (baharat)',
    Hazelnuts:'Fındık',
    'Olives, NFS':'Zeytin (türü belirtilmemiş)',
    'Tomatoes, raw':'Çiğ domates',
    'Carrots, raw':'Çiğ havuç',
    'Potato, mashed, NFS':'Patates püresi (tarif belirtilmemiş)',
    'Potato, french fries, NFS':'Patates kızartması',
    'Apple juice, 100%':'%100 elma suyu',
    'Hummus, plain':'Sade humus',
    Tahini:'Tahin'
  });
  function displayLabel(food){
    const original=label(food);
    const turkish=String(food?.id||'').startsWith('usda-')&&/^USDA (FNDDS|SR Legacy) /.test(food?.source||'')&&Object.prototype.hasOwnProperty.call(sourcedTurkishNames,food.name)
      ?sourcedTurkishNames[food.name]:null;
    return turkish?turkish+' ('+original+')':original;
  }
  function displayJournalEntry(entry){
    // No migration, translation lookup from stale catalog, or fuzzy match:
    // a saved source name is authoritative and must survive v3 backups as-is.
    const original=String(entry?.food??'');
    if(!original||!String(entry?.foodId??'').startsWith('usda-')||
       !/^USDA (FNDDS|SR Legacy) /.test(entry?.source??'')||
       !Object.prototype.hasOwnProperty.call(sourcedTurkishNames,original))return original;
    return sourcedTurkishNames[original]+' ('+original+')';
  }
  const cache=new WeakMap();
  const aliases=Object.freeze({
    yumurta:'egg',haslanmis:'boiled',sut:'milk',peynir:'cheese',su:'water',pirinc:'rice',
    ekmek:'bread',tavuk:'chicken',balik:'fish',sogan:'onion',domates:'tomato',patates:'potato',
    elma:'apple',muz:'banana',cilek:'strawberry',yogurt:'yogurt',cay:'tea',kahve:'coffee',
    kofte:'meatball',mercimek:'lentil',fasulye:'bean',nohut:'chickpea',yulaf:'oat',
    nane:['spearmint','peppermint'],
    seker:'sugar',tuz:'salt',yag:['oil','fat'],tereyagi:'butter',findik:'hazelnut',badem:'almond',
    salatalik:'cucumber',limon:'lemon',portakal:'orange',uzum:'grape',ceviz:'walnut',
    makarna:'pasta',kirmizi:'red',et:['meat','beef','lamb'],taze:'fresh',corba:'soup',tatli:'dessert',
    patlican:'eggplant',kabak:['zucchini','squash','pumpkin'],ispanak:'spinach',havuc:'carrot',mantar:'mushroom',
    cig:'raw',pismis:'cooked',firinda:'baked',izgara:'grilled',buharda:'steamed',
    kizarmis:'fried',kaynamis:'boiled',kurutulmus:'dried',donmus:'frozen',beyaz:'white',
    yesil:'green',siyah:'black',kabuklu:'shell',tam:'whole',
    dana:'beef',kuzu:'lamb',hindi:'turkey',somon:'salmon',sardalya:'sardine',
    uskumru:'mackerel',hamsi:'anchovy',karides:'shrimp',midye:'mussel',
    armut:'pear',seftali:'peach',kayisi:'apricot',erik:'plum',karpuz:'watermelon',
    kavun:'melon',ananas:'pineapple',avokado:'avocado',nar:'pomegranate',
    misir:'corn',bulgur:'bulgur',irmik:'semolina',un:'flour',bal:'honey',
    sarimsak:'garlic',brokoli:'broccoli',marul:'lettuce',zeytin:'olive',
    salata:'salad',sise:'bottled',pirasa:'leek',pancar:'beet',turp:'radish',
    bezelye:'pea',lahana:'cabbage',incir:'fig',dut:'mulberries',pazi:'chard',bamya:'okra',
    semizotu:'purslane',kuskonmaz:'asparagus',kereviz:'celeriac',
    balkabagi:'pumpkin',feslegen:'basil',zencefil:'ginger',
    gogus:'breast',gogsu:'breast',sarisi:'yolk',aki:'white',sade:'plain',pilav:'pilaf',pilavi:'pilaf',
    maden:'mineral',soda:'soda',corbasi:'soup'
  });
  // One Turkish word may translate to multiple complete English food terms.
  // Keep these separate from token aliases (whose arrays mean alternatives).
  const phraseAliases=Object.freeze({
    zeytinyagi:'olive oil','zeytin yagi':'olive oil',dondurma:'ice cream',
    'maden suyu':'mineral water','gazli su':'carbonated club soda',
    'sade soda':'carbonated club soda','sise su':'water bottled',gazoz:'soft drink',
    kola:'soft drink cola','sise kola':'soft drink cola',
    'diyet kola':'soft drink cola diet','kola diyet':'soft drink cola diet',
    'light kola':'soft drink cola diet','kola light':'soft drink cola diet',
    'diet cola':'soft drink cola diet','cola diet':'soft drink cola diet',
    // These qualifiers have distinct verified USDA milk products. Preserve
    // exact source composition; do not infer 1% or 2% from vague "az yağlı".
    'tam yagli sut':'milk whole','yagsiz sut':'milk fat free skim',
    'laktozsuz sut':'milk lactose free','sut tozu':'milk dry not reconstituted',
    // Match exact FNDDS bread families without assuming that an unspecified
    // bread is white, or silently counting a sandwich as a slice of bread.
    'beyaz ekmek':'bread white','beyaz ekmegi':'bread white',
    'tam bugday ekmek':'bread whole wheat','tam bugday ekmegi':'bread whole wheat',
    'cavdar ekmek':'bread rye','cavdar ekmegi':'bread rye',
    // Generic whole foods are different from their oils, juices, spreads
    // and cooked recipes. These are exact existing FNDDS source terms, not
    // inferred kcal or portion conversions; an explicit "yağı" stays oil.
    badem:'almonds nfs',ceviz:'walnuts excluding honey roasted',
    findik:'hazelnuts',zeytin:'olives nfs',uzum:'grapes raw',
    sogan:'onions raw',peynir:'cheese nfs',
    // Source-backed generic staples should not default to corn dogs, rice
    // cakes or eel because their shorter English names sort first. The
    // cooked/raw qualifiers remain visible; never relabel as an unknown raw
    // or cooked alternative, and keep explicit prepared-product searches.
    misir:'corn raw',pirinc:'rice cooked nfs',balik:'fish nfs',
    // These are specific pre-existing FNDDS records, not inferred cooked
    // portions or a claim that all Turkish chicken/pepper dishes are alike.
    tavuk:'chicken ns as to part and cooking method ns as to skin eaten',
    biber:'peppers raw nfs',karnabahar:'cauliflower raw',
    // Ordinary Turkish produce names already have genuine FNDDS/SR records.
    // Display their exact raw/unspecified qualifiers; neither a prepared
    // Turkish recipe nor a gram/cooked conversion is inferred here.
    pirasa:'leeks bulb and lower leaf portion raw',pancar:'beets raw',
    turp:'radish',bezelye:'green peas raw',lahana:'cabbage raw',
    'pancar suyu':'beet juice',
    // Explicit dried-fruit names must not inherit the energy and portion
    // weights of fresh grapes/apricots/plums. Each term below identifies an
    // existing USDA record, with its original drying/preparation descriptor.
    'kuru uzum':'raisins','uzum kurusu':'raisins',
    'kuru kayisi':'apricot dried','kayisi kurusu':'apricot dried',
    'kuru erik':'prune dried','kuru incir':'figs dried uncooked',
    incir:'figs raw',
    // Real FNDDS/SR Legacy herb/vegetable entries already ship offline.
    // A fresh parsley sprig and a dried herb spice have different source
    // nutrition/weights: preserve each original record and its preparation.
    maydanoz:'parsley raw',dereotu:'dill weed fresh',
    roka:'arugula raw',enginar:'artichoke',
    // Each raw vegetable exists independently in the shipped FNDDS/SR
    // source with exact kcal and portion grams. Bare Turkish ingredient
    // lookups can surface that record, explicitly marked RAW on display.
    pazi:'chard raw',bamya:'okra raw',semizotu:'purslane raw',
    kuskonmaz:'asparagus raw',
    // Turkish celery root and stalk are distinct: never give the root
    // celery-stalk nutrition. Both source foods and their portions already
    // exist in the original shipped USDA FNDDS/SR Legacy catalogue.
    kereviz:'celeriac raw','kereviz koku':'celeriac raw',
    'kereviz sapi':'celery raw',
    // Preserve source raw/dried and cooked/prepared distinctions. These are
    // exact existing source descriptions, not a recipe or gram estimate.
    balkabagi:'pumpkin raw','bal kabagi':'pumpkin raw',
    'yesil sogan':'onions green raw','taze sogan':'onions green raw',
    feslegen:'basil raw','kuru feslegen':'spices basil dried',
    zencefil:'ginger root raw',
    // These exact fruits and cooking states exist in the shipped USDA data.
    // Do not make sour/sweet cherries, dried/fresh fruit, coconut milk and
    // cooked/uncooked quinoa nutritionally interchangeable. The Turkish
    // phrases only select source records; grams are NEVER inferred here.
    ayva:'quinces raw',bogurtlen:'blackberries raw',ahududu:'raspberries raw',
    // Exact shipped SR Legacy citrus fruit, not an orange drink or invented
    // Turkish recipe. Preserve source energy and measured portions.
    mandalina:'tangerines mandarin oranges raw',
    // The existing generic FNDDS raw grapefruit is a whole fruit, distinct
    // from its juice or unspecified regional pink/white SR Legacy variants.
    greyfurt:'grapefruit raw',
    // A shipped FNDDS whole blueberry is distinct from flavoured beverages;
    // Turkish multiword name is only an alias, never inferred nutrition.
    'yaban mersini':'blueberries raw',
    // Fresh whole lime is an existing FNDDS source fruit; its juice and
    // lemon are distinct foods with different nutrition and portions.
    'misket limonu':'lime raw',
    // Real FNDDS raw passion fruit (2709248). Do not alias the generic plant
    // or Turkish juice terms to the whole fruit's distinct source nutrition.
    'carkifelek meyvesi':'passion fruit raw',
    marakuya:'passion fruit raw',
    'marakuya meyvesi':'passion fruit raw',
    // The original FNDDS raw kiwi has sourced portions. "Kivi meyvesi" and
    // "taze kivi" must not be misread as a juice or a guessed fruit weight.
    'kivi meyvesi':'kiwi fruit raw',
    'taze kivi':'kiwi fruit raw',
    // "Dut" is the genuine SR Legacy mulberry, not an English "Dutch"
    // meat/food prefix. Only the fresh/raw source is explicitly selected.
    'taze dut':'mulberries raw',
    // The shipped FNDDS titles call fresh whole fruit "raw", not "fresh".
    // These exact Turkish phrases select measured fruit sources only; juice,
    // dried fruit, nutrition and gram portions stay separate and unchanged.
    'taze armut':'pear raw',
    'taze nar':'pomegranate raw',
    'taze seftali':'peach raw',
    'taze kayisi':'apricot raw',
    // "Tomatoes, fresh, cooked" is a distinct USDA recipe (50 kcal, 3.42g
    // fat), not the raw tomato a Turkish user means by "taze domates".
    // Map only these exact source-backed whole ingredients; explicit cooked,
    // pickle and juice queries retain their different records and portions.
    'taze domates':'tomatoes raw',
    'taze salatalik':'cucumber raw',
    'taze elma':'apple raw',
    // Fresh whole broccoli, carrots and banana are already measured USDA
    // FNDDS raw foods. Without exact phrases, "fresh" ranks oil-cooked
    // vegetables (or finds no banana) even though their nutrients differ.
    'taze brokoli':'broccoli raw',
    'taze havuc':'carrots raw',
    'taze muz':'banana raw',
    // A fresh raw ingredient is not an oil-cooked dish.  These exact FNDDS
    // titles retain their own nutrient values and measured source portions.
    'taze ispanak':'spinach raw',
    'taze marul':'lettuce raw',
    'taze karpuz':'watermelon raw',
    // FNDDS uses "fresh" in oil-cooked mushroom and pea recipe titles; a
    // Turkish request for fresh ingredients must select the separately
    // measured raw source, without borrowing any recipe calories or portions.
    'taze mantar':'mushrooms raw',
    'taze bezelye':'green peas raw',
    'taze roka':'arugula raw',
    'taze maydanoz':'parsley raw',
    // The existing genuine raw vegetables must not be replaced by a 51 kcal
    // oil-cooked squash, pickled cabbage or fat-added cooked beetroot just
    // because those USDA titles happen to contain the word "fresh".
    'taze kabak':'summer squash green raw',
    'taze yesil kabak':'summer squash green raw',
    'taze karnabahar':'cauliflower raw',
    'taze lahana':'cabbage raw',
    'taze pancar':'beets raw',
    // The source calls its oil-cooked okra/beans/corn recipes "fresh" as
    // well. Exact Turkish fresh-ingredient queries select only authentic
    // raw USDA records, with unchanged source nutrients and portion grams.
    'taze bamya':'okra raw',
    'taze fasulye':'green beans raw',
    'taze misir':'corn raw',
    'taze kuskonmaz':'asparagus raw',
    // Genuine USDA raw records carry their own macros and measured portions.
    // Do not confuse globe artichoke with Jerusalem artichokes, fresh
    // Brussels sprouts with cooked/fat-added recipes or fresh radish with
    // radish sprouts. No gram or preparation is inferred for a bare query.
    'taze enginar':'artichokes globe or french raw',
    'taze pirasa':'leeks bulb and lower leaf portion raw',
    'taze bruksel lahanasi':'brussels sprouts raw',
    'taze turp':'radishes raw',
    kiraz:'cherries raw',visne:'cherries sour red raw',
    'kuru kiraz':'cherries dried',
    'hindistan cevizi':'coconut fresh',
    'pismis kinoa':'quinoa cooked','kuru kinoa':'quinoa uncooked',
    // Genuine USDA FNDDS nut/seed records exist in the offline source.
    // Generic NFS and explicit salted/unsalted records have different values:
    // never infer salting, roasting method, calories or gram weights.
    kestane:'chestnuts',
    'antep fistigi':'pistachio nuts nfs',
    'tuzlu antep fistigi':'pistachio nuts salted',
    'tuzsuz antep fistigi':'pistachio nuts unsalted',
    'ay cekirdegi':'sunflower seeds nfs',
    'aycicegi cekirdegi':'sunflower seeds nfs',
    'tuzlu ay cekirdegi':'sunflower seeds plain salted',
    'tuzsuz ay cekirdegi':'sunflower seeds plain unsalted',
    // Real existing FNDDS/SR Legacy records: do not treat boiled peanuts as
    // roasted, distinguish salted and unsalted kernels, and never assign an
    // inferred handful weight or another seed's nutrient measurements.
    'kabak cekirdegi':'pumpkin seeds nfs',
    'tuzlu kabak cekirdegi':'pumpkin seeds salted',
    'tuzsuz kabak cekirdegi':'pumpkin seeds unsalted',
    'yer fistigi':'peanuts nfs',
    'haslanmis yer fistigi':'peanuts boiled',
    'tuzlu kavrulmus yer fistigi':'peanuts roasted salted',
    'tuzsuz kavrulmus yer fistigi':'peanuts roasted unsalted',
    susam:'sesame seeds',
    'chia tohumu':'chia seeds',
    'keten tohumu':'seeds flaxseed',
    // Date palms (hurma) and persimmons (cennet/Trabzon hurması) are
    // distinct USDA source fruits, with different fresh/dried nutrition.
    // Source-listed cultivars and spice forms retain their exact FDC IDs,
    // original kcal and gram portions. Never infer household gram weights.
    hurma:'date',
    'medjool hurma':'dates medjool',
    'deglet noor hurma':'dates deglet noor',
    'cennet hurmasi':'persimmon raw',
    'trabzon hurmasi':'persimmon raw',
    'kuru cennet hurmasi':'persimmon dried',
    'kuru trabzon hurmasi':'persimmon dried',
    kimyon:'spices cumin seed',
    tarcin:'spices cinnamon ground',
    zerdecal:'spices turmeric ground',
    'kirmizi toz biber':'spices paprika',
    'toz kirmizi biber':'spices paprika',
    // Unambiguous Turkish seasoning/preparation phrases refer to exact
    // SHIPPED SR Legacy source foods, never to invented Turkish products.
    // Fresh/dried herb and nutmeg spice/butter sources are different.
    karabiber:'spices pepper black',
    'toz karabiber':'spices pepper black',
    // No generic USDA "thyme"/"coriander" nutrition is asserted here:
    // these broad labels offer each existing, explicitly qualified source.
    kekik:'thyme',
    // Original distinct USDA mint herb species are offered by generic nane.
    // Explicit dried nane selects the actual shipped dried spearmint record.
    'kuru nane':'spearmint dried',
    kisnis:'coriander',
    karanfil:'spices cloves ground',
    'kuru kekik':'spices thyme dried',
    'taze kekik':'thyme fresh',
    'taze kisnis':'coriander cilantro leaves raw',
    'kuru kisnis yapragi':'spices coriander leaf dried',
    'kisnis tohumu':'spices coriander seed',
    'toz karanfil':'spices cloves ground',
    'ogutulmus muskat':'spices nutmeg ground',
    muskat:'spices nutmeg ground',
    'muskat yagi':'oil nutmeg butter',
    'kuru maydanoz':'spices parsley dried',
    'kuru dereotu':'spices dill weed dried',
    // Real USDA pickle sources have different sour/sweet/dill compositions.
    // A bare "turşu" must stay source-unspecified; a cucumber search offers
    // the actual, explicitly labelled variants for the user's own choice.
    tursu:'pickles nfs',
    'salatalik tursusu':'pickles cucumber',
    'eksi salatalik tursusu':'pickles cucumber sour',
    'tatli salatalik tursusu':'pickles cucumber sweet',
    'dereotlu salatalik tursusu':'pickles cucumber dill',
    // Distinct actual SR Legacy herb records: a generic biberiye query must
    // reveal fresh AND dried sources, never infer one preparation or grams.
    biberiye:'rosemary',
    'taze biberiye':'rosemary fresh',
    'kuru biberiye':'spices rosemary dried',
    'defne yapragi':'spices bay leaf',
    // "Adaçayı" can mean brewed tea in Turkish; only an explicitly ground
    // spice query is mapped to the source's ground sage nutrition.
    'ogutulmus adacayi':'spices sage ground',
    'misir yagi':'corn oil',
    // Simple Turkish fruit/fish names must not resolve to strawberry-flavored
    // milk or a salmon salad merely because the translated single token is
    // a prefix. The exact FNDDS whole foods exist with their own measures.
    cilek:'strawberries raw',somon:'fish salmon nfs',
    // Keep the original FNDDS whole foods distinct from grape juice,
    // eggplant dip and chickpea flour in plain Turkish ingredient searches.
    uzum:'grapes raw',patlican:'eggplant raw',nohut:'chickpeas nfs',
    'nohut unu':'chickpea flour',
    // The source's whole onion/mushroom/oat/bean is not a dip, soup, milk
    // or cake. Use exact existing USDA terms without changing their values.
    sogan:'onions raw',mantar:'mushrooms raw',yulaf:'oats raw',fasulye:'beans nfs',
    // A bare Turkish ingredient is neither corn dog/oil nor lentil curry.
    // Both exact foundational source names and measured grams are in FNDDS.
    mercimek:'lentils nfs',
    'yulaf sutu':'oat milk',
    domates:'tomatoes raw',havuc:'carrots raw',
    'patates puresi':'potato mashed nfs',
    'badem yagi':'almond oil','ceviz yagi':'walnut oil',
    'findik yagi':'oil hazelnut',
    'patates kizartmasi':'potato french fries','elma suyu':'apple juice',
    'uzum suyu':'grape juice','nar suyu':'pomegranate juice',
    'mercimek corbasi':'soup lentil',
    'turk kahvesi':'coffee turkish','filtre kahve':'coffee brewed',
    cay:'tea hot leaf black',limonata:'lemonade fruit juice drink',
    'portakal suyu':'orange juice',
    'pirincli yaprak sarma':'grape leaves stuffed with rice',
    'pirincli etsiz biber dolmasi':'stuffed pepper with rice meatless',
    humus:'hummus plain',tahin:'tahini'
  });
  // Turkish dishes that happen to be one typo away from unrelated English food
  // names (pide -> pie, kısır -> mısır -> corn) must not be relabeled as those
  // foods when a genuine USDA recipe is missing. Exact/source matches still work.
  const unsourcedTurkishDishes=new Set(['pide','kisir','manti']);
  // Food searches often include a serving amount. Amounts are not food names,
  // and must never silently turn into gram estimates during meal entry.
  function foodQuery(value){
    // Preserve decimal/fraction quantities as one token before normalizing
    // punctuation; otherwise "1,5 litre" becomes the two numbers "1 5".
    const raw=String(value??'').toLocaleLowerCase('tr').normalize('NFD')
      .replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
    // Mark each percentage occurrence BEFORE normalizing punctuation. Two
    // equal numbers can play different roles in "2 bardak %2 süt": the first
    // is an amount, while the second qualifies the source food's fat content.
    const prepared=raw
      .replace(/(?:%(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)%)/g,(_,before,after)=>
        ' kaloripct'+(before||after).replace(/[.,]/g,'p')+' ')
      .replace(/\b(\d+(?:[.,]\d+)?)(ml|litre|lt|kg|gram|gr|g|cc|l)\b/g,'$1 $2')
      .replace(/\b(\d+)[.,/](\d+)\b/g,'$1$2');
    const words=normalize(prepared).split(' ').filter(Boolean),keep=words.map(()=>true);
    const units=new Set(['adet','tane','dilim','bardak','bardagi','kase','porsiyon','gram','gr','g','kg','ml','lt','l','litre','cc','kasik','kasigi','avuc','avucu','tabak','fincan','fincani','demet','dal']);
    const sizes=new Set(['buyuk','kucuk','orta','ince','kalin']);
    const counts=new Set(['bir','iki','uc','dort','bes','alti','yedi','sekiz','dokuz','on','yarim','ceyrek']);
    for(let i=0;i<words.length;i++){
      if(/^kaloripct\d+(?:p\d+)?$/.test(words[i]))continue;
      if(!(counts.has(words[i])||/^\d+$/.test(words[i])))continue;
      let next=i+1;
      if((words[i]==='yarim'||words[i]==='ceyrek')&&!units.has(words[next])&&!['su','cay','yemek','tatli'].includes(words[next]))continue;
      // A number alone is a quantity when it leads the phrase ("2 yumurta");
      // elsewhere it needs an explicit unit ("su 250 ml").
      if(i!==0&&!units.has(words[next]))continue;
      keep[i]=false;
      if(sizes.has(words[next])){keep[next]=false;next++;if(words[next]==='boy'){keep[next]=false;next++;}}
      if(['cay','su','yemek','tatli'].includes(words[next])&&['bardak','bardagi','kasik','kasigi'].includes(words[next+1])){
        keep[next]=false;keep[next+1]=false;next+=2;
      }else if(units.has(words[next]))keep[next]=false;
    }
    const result=words.filter((_,i)=>keep[i]).map(word=>
      word.replace(/^kaloripct(\d+)(?:p(\d+))?$/,(_,whole,fraction)=>whole+(fraction?' '+fraction:''))).join(' ');
    return result||words.join(' ');
  }
  function correctedAlias(word){
    if(word.length<5)return null;
    const matches=Object.keys(aliases).filter(key=>key.length>=5&&distanceOne(word,key));
    return matches.length===1?aliases[matches[0]]:null;
  }
  function expansions(words,fuzzy=false){
    let rows=[{tokens:[],strict:[],changed:false}];
    for(const word of words){
      const mapping=aliases[word]||(fuzzy?correctedAlias(word):null);
      const targets=mapping?(Array.isArray(mapping)?mapping:[mapping]):[word];
      const next=[];
      for(const row of rows){
        for(const target of targets){
          if(next.length>=24)break;
          next.push({tokens:[...row.tokens,target],strict:[...row.strict,target!==word],changed:row.changed||target!==word});
        }
      }
      rows=next;
    }
    return rows.filter(row=>row.changed);
  }
  function indexed(food){
    let found=cache.get(food);
    if(!found){
      const title=normalize(food.name),full=normalize(label(food));
      const percents=[...String(food.name).matchAll(/(?:%(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)%)/g)]
        .map(match=>Number((match[1]||match[2]).replace(',','.')));
      found={title,full,tokens:full.split(' '),percents};cache.set(food,found);
    }
    return found;
  }
  function search(foods,query,limit=30){
    const q=foodQuery(query),words=q.split(' ').filter(Boolean);
    if(!words.length)return foods.slice(0,Math.max(0,limit));
    const queryPercents=[...String(query).matchAll(/(?:%(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)%)/g)]
      .map(match=>Number((match[1]||match[2]).replace(',','.')));
    const percentQuery=queryPercents.length>0;
    const verifiedDietCola=phraseAliases[q]==='soft drink cola diet';
    // A bare Cola Zero query is ambiguous against the NOS Zero energy drink,
    // whose manufacturer is 'Coca-Cola Company'. Explicit NOS/guarana/energy
    // drink qualifiers unambiguously identify that actual source and must
    // not be hidden, especially when searching its full original title.
    const zeroColaQuery=words.includes('zero')&&words.some(word=>word==='kola'||word==='cola')&&
      !words.includes('nos')&&!words.includes('guarana')&&
      !(words.includes('energy')&&words.includes('drink'));
    const ranking=[],seen=new Set();
    function collect(tokens,penalty,strict=[]){
      const phrase=tokens.join(' ');
      for(const food of foods){
        if(seen.has(food))continue;
        const {title,full,tokens:terms,percents}=indexed(food),barcode=String(food.barcode||'');
        // An unqualified soft drink cannot be an alcoholic mixer. For this
        // verified USDA phrase, display only actual sourced soft-drink cola
        // variants; do not silently hide the user's own non-USDA foods.
        if(verifiedDietCola&&/^USDA (FNDDS|SR Legacy) /.test(food.source||'')&&
          !(title.startsWith('soft drink cola')&&title.includes('diet')))continue;
        // 'Coca-Cola Company' in a producer field is not the branded cola
        // product itself: NOS Zero is a guarana energy drink, not Cola Zero.
        // Require the zero-cola product phrase in the original USDA title.
        // A user's own exact product stays searchable without invented kcal.
        if(zeroColaQuery&&/^USDA (FNDDS|SR Legacy) /.test(food.source||'')&&
          !/(?:^| )(?:cola zero|zero cola)(?: |$)/.test(title))continue;
        // Percentages identify a different composition, not a prefix token:
        // 3% milk must not match 3.7% or 3.25% milk. This check uses only
        // percentages explicitly present in the unmodified source name.
        if(percentQuery&&!queryPercents.every(value=>percents.includes(value)))continue;
        // "Salata" is a dish, not salatalık (cucumber) or salad dressing (sos).
        // A generic dressing can differ dramatically in calories from a salad.
        if(q==='salata'&&(title==='salatalik'||title.startsWith('salad dressing')))continue;
        if(!penalty&&food.language==='en'&&tokens.some(word=>aliases[word]&&aliases[word]!==word))continue;
        // A Turkish translation is a complete food term. Do not turn "egg" into
        // "eggplant", "milk" into "milkshake", or "water" into "watercress".
        if(!tokens.every((word,i)=>terms.some(token=>strict[i]?
          (token===word||token===word+'s'||token===word+'es'):token.startsWith(word))||
          (!strict[i]&&barcode.includes(word))))continue;
        const exactTerms=tokens.every(word=>terms.includes(word));
        // Default to a recognizable basic ingredient rather than a recipe
        // ("egg" -> whole egg before egg burrito; "water" -> tap water).
        const plainUnspecifiedYogurt=tokens.length===2&&tokens.includes('yogurt')&&tokens.includes('plain')&&
          title==='yogurt ns as to type of milk plain';
        const basic=tokens.length===1&&((tokens[0]==='egg'&&title.startsWith('egg whole '))||
          (tokens[0]==='milk'&&title.startsWith('milk whole'))||
          (tokens[0]==='bread'&&title==='bread ns as to major flour')||
          (tokens[0]==='water'&&title.startsWith('water tap'))||
          (tokens[0]==='yogurt'&&title==='yogurt nfs')||
          (tokens[0]==='soda'&&title==='beverages carbonated club soda'))||
          (tokens.length===2&&tokens[0]==='ice'&&tokens[1]==='cream'&&title==='ice cream nfs')||
          (tokens.length===2&&tokens[0]==='soft'&&tokens[1]==='drink'&&title==='soft drink nfs');
        // A percentage is a compositional qualifier ("2% milk"), not a
        // serving count. Prefer the ingredient itself over recipes merely
        // *made with* that ingredient at the stated percentage.
        const percentIngredient=percentQuery&&tokens.length===2&&(
          (/^\d+$/.test(tokens[0])&&terms[0]===tokens[1]&&terms.includes(tokens[0]))||
          (/^\d+$/.test(tokens[1])&&terms[0]===tokens[0]&&terms.includes(tokens[1])));
        // "sade yoğurt" and "yoğurt sade" must resolve to the same FNDDS
        // plain yogurt with milk type unspecified, not a randomly ranked
        // low-fat/whole-milk variant with materially different nutrition.
        const score=(title===phrase?0:title.startsWith(phrase)?1:full.includes(phrase)?2:3)+penalty+(exactTerms?0:2)-
          (plainUnspecifiedYogurt?3:basic&&tokens[0]==='bread'?3:basic?1:0);
        ranking.push({food,score,percentIngredient});seen.add(food);
      }
    }
    // Search exact non-alcoholic diet cola before short cocktail matches can
    // occupy the de-duplication set; no nutrition or source field is altered.
    if(verifiedDietCola){
      const canonical=phraseAliases[q].split(' ');
      collect(canonical,0,canonical.map(()=>true));
    }
    collect(words,0);
    // Preserve source-qualified Turkish multiword aliases, e.g. "100%
    // portakal suyu" -> "orange juice 100". Require the exact percentage
    // token in the source; a 100% query must not return an ordinary juice.
    const percentPrefix=percentQuery&&/^\d+$/.test(words[0])?words[0]:'';
    const percentSuffix=percentQuery&&/^\d+$/.test(words[words.length-1])?words[words.length-1]:'';
    const prefixKey=percentPrefix?words.slice(1).join(' '):'';
    const suffixKey=percentSuffix?words.slice(0,-1).join(' '):'';
    const phraseKey=phraseAliases[prefixKey]?prefixKey:phraseAliases[suffixKey]?suffixKey:q;
    if(phraseAliases[phraseKey]){
      const translated=phraseAliases[phraseKey].split(' ');
      if(phraseKey!==q)translated.push(phraseKey===prefixKey?percentPrefix:percentSuffix);
      if(!verifiedDietCola)collect(translated,2,translated.map(()=>true));
    }
    for(const row of expansions(words))collect(row.tokens,2,row.strict);
    // Typo suggestions are deliberately considered only when there is no exact/prefix match.
    if(!ranking.length&&!zeroColaQuery&&q.length>=4&&!words.some(word=>unsourcedTurkishDishes.has(word))){
      for(const food of foods){
        const tokens=indexed(food).tokens;
        if(words.every(word=>tokens.some(token=>word.length>=4&&distanceOne(word,token))))ranking.push({food,score:10});
      }
      for(const row of expansions(words,true))collect(row.tokens,12,row.strict);
    }
    ranking.sort((a,b)=>{
      // Direct exact/prefix matches still win. For a percentage-qualified
      // ingredient, rank that ingredient before a dish that happens to
      // contain it; among equivalent sourced ingredients, show the simplest
      // description before fortified and prepared variants.
      if(percentQuery){
        const group=row=>row.score<=1?0:row.percentIngredient?1:2;
        const byGroup=group(a)-group(b);
        if(byGroup)return byGroup;
        if(a.percentIngredient&&b.percentIngredient){
          const byLength=a.food.name.length-b.food.name.length;
          if(byLength)return byLength;
        }
      }
      return a.score-b.score||((a.food.language==='en'&&b.food.language==='en')?a.food.name.length-b.food.name.length:0)||a.food.name.localeCompare(b.food.name,'tr');
    });
    return ranking.slice(0,Math.max(0,limit)).map(({food})=>food);
  }
  const api=Object.freeze({normalize,label,displayLabel,displayJournalEntry,foodQuery,search});
  root.KaloriFoodSearch=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
