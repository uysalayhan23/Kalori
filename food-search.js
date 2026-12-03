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
  // Daily Turkish catalogue: explicit source identity + original household measure.
  // This is a presentation allowlist, not a new nutrition dataset or an origin claim.
  // Untranslated records are retained in storage/backup but excluded from new discovery.
  const dailyRecords=Object.freeze({
    "usda-173424":{"name":"Egg, whole, cooked, hard-boiled","title":"Haşlanmış yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"large","label":"1 adet (büyük)","grams":50},{"sourceLabel":"tbsp","label":"1 yemek kaşığı (doğranmış)","grams":8.5}]},
    "usda-2707158":{"name":"Egg, whole, fried with oil","title":"Yağda yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 adet","grams":55}]},
    "usda-2707156":{"name":"Egg, whole, fried no added fat","title":"Yağsız tavada yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 adet","grams":50}]},
    "usda-2707598":{"name":"Bread, white","title":"Beyaz ekmek","category":"Kahvaltılık","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 dilim (orta)","grams":28},{"sourceLabel":"1 small or thin/very thin slice","label":"1 dilim (ince)","grams":24},{"sourceLabel":"1 large or thick slice","label":"1 dilim (kalın)","grams":43}]},
    "usda-2707709":{"name":"Bread, whole wheat","title":"Tam buğday ekmeği","category":"Kahvaltılık","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 dilim (orta)","grams":36},{"sourceLabel":"1 small or thin/very thin slice","label":"1 dilim (ince)","grams":24},{"sourceLabel":"1 large or thick slice","label":"1 dilim (kalın)","grams":43}]},
    "usda-2707755":{"name":"Bread, rye","title":"Çavdar ekmeği","category":"Kahvaltılık","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 dilim (orta)","grams":32}]},
    "usda-2705714":{"name":"Cheese, Feta","title":"Beyaz peynir (feta türü)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 wedge (1.33 oz)","label":"1 parça","grams":38}]},
    "usda-2710088":{"name":"Olives, NFS","title":"Zeytin (türü belirtilmemiş)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 olive","label":"1 adet","grams":5}]},
    "usda-2709719":{"name":"Tomatoes, raw","title":"Domates","category":"Sebze","portions":[{"sourceLabel":"1 whole","label":"1 adet","grams":125},{"sourceLabel":"1 slice","label":"1 dilim","grams":20},{"sourceLabel":"1 cherry","label":"1 adet kiraz domates","grams":17}]},
    "usda-2709784":{"name":"Cucumber, raw","title":"Salatalık","category":"Sebze","portions":[{"sourceLabel":"1 regular","label":"1 adet (orta)","grams":200},{"sourceLabel":"1 miniature","label":"1 adet (küçük)","grams":65},{"sourceLabel":"1 piece/slice","label":"1 dilim","grams":10}]},
    "usda-171284":{"name":"Yogurt, plain, whole milk","title":"Tam yağlı sade yoğurt","category":"Süt ürünleri","portions":[{"sourceLabel":"container (6 oz)","label":"1 küçük kap (170 g)","grams":170},{"sourceLabel":"container (4 oz)","label":"1 kap (113 g)","grams":113},{"sourceLabel":"cup (8 fl oz)","label":"1 porsiyon (kaynak ölçüsü)","grams":245}]},
    "usda-2705385":{"name":"Milk, whole","title":"Tam yağlı süt","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":244}]},
    "usda-2709215":{"name":"Apple, raw","title":"Elma","category":"Meyve","portions":[{"sourceLabel":"1 medium","label":"1 adet (orta)","grams":200},{"sourceLabel":"1 small","label":"1 adet (küçük)","grams":165},{"sourceLabel":"1 large","label":"1 adet (büyük)","grams":242},{"sourceLabel":"1 slice","label":"1 dilim","grams":25}]},
    "usda-169105":{"name":"Tangerines, (mandarin oranges), raw","title":"Mandalina","category":"Meyve","portions":[{"sourceLabel":"medium (2-1/2\" dia)","label":"1 adet (orta)","grams":88},{"sourceLabel":"small (2-1/4\" dia)","label":"1 adet (küçük)","grams":76},{"sourceLabel":"large (2-3/4\" dia)","label":"1 adet (büyük)","grams":120}]},
    "usda-169097":{"name":"Oranges, raw, all commercial varieties","title":"Portakal","category":"Meyve","portions":[{"sourceLabel":"fruit (2-5/8\" dia)","label":"1 adet (orta)","grams":131},{"sourceLabel":"small (2-3/8\" dia)","label":"1 adet (küçük)","grams":96},{"sourceLabel":"large (3-1/16\" dia)","label":"1 adet (büyük)","grams":184}]},
    "usda-173944":{"name":"Bananas, raw","title":"Muz","category":"Meyve","portions":[{"sourceLabel":"medium (7\" to 7-7/8\" long)","label":"1 adet (orta)","grams":118},{"sourceLabel":"small (6\" to 6-7/8\" long)","label":"1 adet (küçük)","grams":101},{"sourceLabel":"large (8\" to 8-7/8\" long)","label":"1 adet (büyük)","grams":136}]},
    "usda-169118":{"name":"Pears, raw","title":"Armut","category":"Meyve","portions":[{"sourceLabel":"medium","label":"1 adet (orta)","grams":178},{"sourceLabel":"small","label":"1 adet (küçük)","grams":148},{"sourceLabel":"large","label":"1 adet (büyük)","grams":230}]},
    "usda-2709249":{"name":"Peach, raw","title":"Şeftali","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":150}]},
    "usda-2709221":{"name":"Apricot, raw","title":"Kayısı","category":"Meyve","portions":[{"sourceLabel":"1 apricot","label":"1 adet","grams":35}]},
    "usda-169949":{"name":"Plums, raw","title":"Erik","category":"Meyve","portions":[{"sourceLabel":"fruit (2-1/8\" dia)","label":"1 adet","grams":66}]},
    "usda-2709231":{"name":"Cherries, raw","title":"Kiraz","category":"Meyve","portions":[{"sourceLabel":"1 cherry","label":"1 adet","grams":7}]},
    "usda-2709237":{"name":"Grapes, raw","title":"Üzüm","category":"Meyve","portions":[{"sourceLabel":"1 grape","label":"1 adet","grams":7}]},
    "usda-2709283":{"name":"Strawberries, raw","title":"Çilek","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":18}]},
    "usda-2709239":{"name":"Kiwi fruit, raw","title":"Kivi","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":75}]},
    "usda-2709267":{"name":"Pomegranate, raw","title":"Nar","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":250}]},
    "usda-2709270":{"name":"Watermelon, raw","title":"Karpuz","category":"Meyve","portions":[{"sourceLabel":"1 medium wedge/slice","label":"1 dilim (orta)","grams":325},{"sourceLabel":"1 small wedge/slice","label":"1 dilim (küçük)","grams":218},{"sourceLabel":"1 large wedge/slice","label":"1 dilim (büyük)","grams":432}]},
    "usda-173021":{"name":"Figs, raw","title":"İncir","category":"Meyve","portions":[{"sourceLabel":"medium (2-1/4\" dia)","label":"1 adet (orta)","grams":50},{"sourceLabel":"small (1-1/2\" dia)","label":"1 adet (küçük)","grams":40},{"sourceLabel":"large (2-1/2\" dia)","label":"1 adet (büyük)","grams":64}]},
    "usda-2709660":{"name":"Carrots, raw","title":"Havuç","category":"Sebze","portions":[{"sourceLabel":"1 regular carrot","label":"1 adet","grams":60},{"sourceLabel":"1 piece/slice","label":"1 dilim","grams":5}]},
    "usda-2709795":{"name":"Onions, raw","title":"Soğan","category":"Sebze","portions":[{"sourceLabel":"1 whole","label":"1 adet","grams":148},{"sourceLabel":"1 slice","label":"1 dilim","grams":15}]},
    "usda-170438":{"name":"Potatoes, boiled, cooked in skin, flesh, without salt","title":"Haşlanmış patates (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"potato (2-1/2\" dia, sphere)","label":"1 adet","grams":136}]},
    "usda-2709789":{"name":"Lettuce, raw","title":"Marul","category":"Sebze","portions":[{"sourceLabel":"1 leaf","label":"1 yaprak","grams":8}]},
    "usda-2709614":{"name":"Spinach, raw","title":"Ispanak (çiğ)","category":"Sebze","portions":[{"sourceLabel":"1 leaf","label":"1 yaprak","grams":10}]},
    "usda-2709643":{"name":"Broccoli, raw","title":"Brokoli (çiğ)","category":"Sebze","portions":[{"sourceLabel":"1 floweret","label":"1 parça","grams":10}]},
    "usda-2707462":{"name":"Soup, lentil","title":"Mercimek çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":255}]},
    "usda-172421":{"name":"Lentils, mature seeds, cooked, boiled, without salt","title":"Haşlanmış mercimek (tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":198},{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":12.3}]},
    "usda-173757":{"name":"Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt","title":"Haşlanmış nohut (tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":164}]},
    "usda-173740":{"name":"Beans, kidney, all types, mature seeds, cooked, boiled, without salt","title":"Haşlanmış kırmızı fasulye (tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":177},{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":11}]},
    "usda-170287":{"name":"Bulgur, cooked","title":"Pişmiş bulgur","category":"Yemek","portions":[{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":8.4},{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":182}]},
    "usda-2708402":{"name":"Rice, cooked, NFS","title":"Pişmiş pirinç (tarif belirtilmemiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":158}]},
    "usda-2708357":{"name":"Pasta, cooked","title":"Pişmiş makarna","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":140}]},
    "usda-2709064":{"name":"Grape leaves stuffed with rice","title":"Pirinçli yaprak sarma (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 roll","label":"1 adet","grams":56}]},
    "usda-2709074":{"name":"Stuffed pepper, with rice, meatless","title":"Pirinçli etsiz biber dolması (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1/2 pepper with filling","label":"Yarım adet","grams":149}]},
    "usda-171477":{"name":"Chicken, broilers or fryers, breast, meat only, cooked, roasted","title":"Fırında tavuk göğsü (derisiz)","category":"Yemek","portions":[{"sourceLabel":"breast, bone and skin removed","label":"1 parça","grams":86}]},
    "usda-169141":{"name":"Beans, snap, green, cooked, boiled, drained, without salt","title":"Haşlanmış taze fasulye (tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":125}]},
    "usda-169967":{"name":"Broccoli, cooked, boiled, drained, without salt","title":"Haşlanmış brokoli (tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup, chopped","label":"1 porsiyon (kaynak ölçüsü)","grams":78},{"sourceLabel":"spear (about 5\" long)","label":"1 parça","grams":37}]},
    "usda-171998":{"name":"Fish, salmon, Atlantic, wild, cooked, dry heat","title":"Fırınlanmış somon","category":"Yemek","portions":[{"sourceLabel":"fillet","label":"1 fileto","grams":154}]},
    "usda-2707402":{"name":"Hummus, plain","title":"Humus (sade)","category":"Yemek","portions":[{"sourceLabel":"1 tablespoon","label":"1 yemek kaşığı","grams":15}]},
    "usda-2707485":{"name":"Almonds, NFS","title":"Badem (türü belirtilmemiş)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 nut","label":"1 adet","grams":1.2}]},
    "usda-2707502":{"name":"Hazelnuts","title":"Fındık","category":"Kuruyemiş","portions":[{"sourceLabel":"1 nut","label":"1 adet","grams":1.5}]},
    "usda-2707531":{"name":"Walnuts, excluding honey roasted","title":"Ceviz (balla kavrulmamış)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 nut","label":"1 adet","grams":2}]},
    "usda-2707587":{"name":"Tahini","title":"Tahin","category":"Kahvaltılık","portions":[{"sourceLabel":"1 tablespoon","label":"1 yemek kaşığı","grams":15}]},
    "usda-2710281":{"name":"Honey","title":"Bal","category":"Kahvaltılık","portions":[{"sourceLabel":"1 tablespoon","label":"1 yemek kaşığı","grams":20}]},
    "usda-2710154":{"name":"Butter, NFS","title":"Tereyağı (türü belirtilmemiş)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 tablespoon","label":"1 yemek kaşığı","grams":14},{"sourceLabel":"1 pat","label":"1 parça","grams":7}]},
    "usda-171413":{"name":"Oil, olive, salad or cooking","title":"Zeytinyağı","category":"Temel gıda","portions":[{"sourceLabel":"tablespoon","label":"1 yemek kaşığı","grams":13.5},{"sourceLabel":"tsp","label":"1 çay kaşığı","grams":4.5}]},
    "usda-2708489":{"name":"Oats, raw","title":"Yulaf (çiğ)","category":"Temel gıda","portions":[{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":80}]},
    "usda-2710488":{"name":"Tea, hot, leaf, black","title":"Demlenmiş siyah çay","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":240}]},
    "usda-2710377":{"name":"Coffee, Turkish","title":"Türk kahvesi (kaynak tarifi)","category":"İçecek","portions":[{"sourceLabel":"1 fl oz","label":"1 kaynak ölçüsü (31 g)","grams":31}]},
    "usda-2709077":{"name":"Rice pilaf","title":"Pirinç pilavı (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":206}]},
    "usda-2708439":{"name":"Bulgur, fat added","title":"Yağlı bulgur pilavı (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":140}]},
    "usda-2708044":{"name":"Baklava","title":"Baklava (genel tarif)","category":"Tatlı","portions":[{"sourceLabel":"1 piece","label":"1 adet","grams":80}]},
    "usda-2706621":{"name":"Stuffed grape leaves with beef and rice","title":"Kıymalı yaprak sarma (dana etli, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 roll","label":"1 adet","grams":21}]},
    "usda-2709073":{"name":"Stuffed pepper, with rice and meat","title":"Etli biber dolması (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1/2 pepper with filling","label":"Yarım adet","grams":149}]},
    "usda-2709757":{"name":"Soup, tomato","title":"Domates çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":245}]},
    "usda-175203":{"name":"Beans, white, mature seeds, cooked, boiled, without salt","title":"Haşlanmış kuru fasulye (beyaz, tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":179},{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":11.2}]},
    "usda-170420":{"name":"Peas, green, cooked, boiled, drained, without salt","title":"Haşlanmış bezelye (tuzsuz)","category":"Yemek","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":160}]},
    "usda-2709168":{"name":"Lemon, raw","title":"Limon","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":65},{"sourceLabel":"1 slice or wedge","label":"1 dilim","grams":8}]},
    "usda-2709212":{"name":"Raisins","title":"Kuru üzüm","category":"Kuruyemiş","portions":[{"sourceLabel":"1 raisin","label":"1 adet","grams":0.5}]},
    "usda-2709197":{"name":"Apricot, dried","title":"Kuru kayısı","category":"Kuruyemiş","portions":[{"sourceLabel":"1 slice/chunk","label":"1 parça","grams":8}]},
    "usda-174665":{"name":"Figs, dried, uncooked","title":"Kuru incir","category":"Kuruyemiş","portions":[{"sourceLabel":"fig","label":"1 adet","grams":8.4}]},
    "usda-170184":{"name":"Nuts, pistachio nuts, raw","title":"Antep fıstığı (çiğ)","category":"Kuruyemiş","portions":[{"sourceLabel":"kernel","label":"1 adet","grams":0.7}]},
    "usda-168191":{"name":"Dates, medjool","title":"Medjool hurma","category":"Meyve","portions":[{"sourceLabel":"date, pitted","label":"1 adet","grams":24}]},
    "usda-172187":{"name":"Egg, whole, cooked, scrambled","title":"Çırpılmış yumurta (genel tarif)","category":"Kahvaltılık","portions":[{"sourceLabel":"large","label":"1 büyük yumurta ölçüsü","grams":61},{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":13.7}]},
    "usda-2707134":{"name":"Soup, chicken","title":"Tavuk çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2709149":{"name":"Soup, chicken noodle","title":"Şehriyeli tavuk çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2710113":{"name":"Soup, vegetable","title":"Sebze çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2707453":{"name":"Soup, bean","title":"Fasulye çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":255}]},
    "usda-2708404":{"name":"Rice, white, cooked, made with oil","title":"Sıvı yağlı pişmiş pirinç","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":163}]},
    "usda-2708405":{"name":"Rice, white, cooked, made with butter","title":"Tereyağlı pişmiş pirinç","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":163}]},
    "usda-2708408":{"name":"Rice, white, cooked, no added fat","title":"Yağsız pişmiş pirinç","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":158}]},
    "usda-2706467":{"name":"Meatballs, NS as to type of meat, with sauce","title":"Soslu köfte (et türü belirtilmemiş)","category":"Yemek","portions":[{"sourceLabel":"1 meatball with sauce","label":"1 adet sosuyla","grams":43}]},
    "usda-2709929":{"name":"Eggplant, cooked, no added fat","title":"Pişmiş patlıcan (yağsız)","category":"Sebze","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":55},{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":95}]},
    "usda-2709930":{"name":"Eggplant, cooked, fat added","title":"Pişmiş patlıcan (yağ eklenmiş)","category":"Sebze","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":55},{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":100}]},
    "usda-168463":{"name":"Spinach, cooked, boiled, drained, without salt","title":"Haşlanmış ıspanak (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"cup","label":"1 porsiyon (kaynak ölçüsü)","grams":180}]},
    "usda-169261":{"name":"Okra, cooked, boiled, drained, without salt","title":"Haşlanmış bamya (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"cup slices","label":"1 porsiyon (doğranmış, kaynak ölçüsü)","grams":80}]},
    "usda-169976":{"name":"Cabbage, cooked, boiled, drained, without salt","title":"Haşlanmış lahana (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"cup, shredded","label":"1 porsiyon (doğranmış, kaynak ölçüsü)","grams":75}]},
    "usda-2705685":{"name":"Pudding, rice","title":"Pirinç pudingi (genel tarif)","category":"Tatlı","portions":[{"sourceLabel":"1 snack size container","label":"1 küçük kap","grams":110},{"sourceLabel":"1 cup","label":"1 porsiyon (kaynak ölçüsü)","grams":260}]},
    "usda-2710541":{"name":"Soft drink, cola","title":"Kola (alkolsüz)","category":"İçecek","portions":[{"sourceLabel":"1 can (12 fl oz)","label":"1 kutu (355 ml)","grams":372},{"sourceLabel":"1 bottle (16.9 fl oz or 500 ml)","label":"1 şişe (500 ml)","grams":524}]},
    "usda-2707200":{"name":"Egg omelet or scrambled egg, made with oil","title":"Sıvı yağlı omlet veya çırpılmış yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":55}]},
    "usda-2707205":{"name":"Egg omelet or scrambled egg, no added fat","title":"Yağsız omlet veya çırpılmış yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":50}]},
    "usda-2707208":{"name":"Egg omelet or scrambled egg, with cheese, made with oil","title":"Peynirli omlet veya çırpılmış yumurta (sıvı yağlı)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":65}]},
    "usda-2707229":{"name":"Egg omelet or scrambled egg, with tomatoes, fat added","title":"Domatesli omlet veya çırpılmış yumurta (yağlı)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":75}]},
    "usda-2707230":{"name":"Egg omelet or scrambled egg, with tomatoes, no added fat","title":"Domatesli omlet veya çırpılmış yumurta (yağsız)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":70}]},
    "usda-170886":{"name":"Yogurt, plain, low fat","title":"Az yağlı sade yoğurt","category":"Süt ürünleri","portions":[{"sourceLabel":"container (6 oz)","label":"1 küçük kap","grams":170},{"sourceLabel":"container (4 oz)","label":"1 kap (küçük)","grams":113},{"sourceLabel":"cup (8 fl oz)","label":"1 ölçü kabı","grams":245}]},
    "usda-2705394":{"name":"Kefir","title":"Kefir (genel ürün)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 ölçü bardağı","grams":244}]},
    "usda-2709259":{"name":"Persimmon, raw","title":"Trabzon hurması","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":170},{"sourceLabel":"1 slice","label":"1 dilim","grams":20}]},
    "usda-168163":{"name":"Quinces, raw","title":"Ayva","category":"Meyve","portions":[{"sourceLabel":"fruit without refuse","label":"1 adet (yenilebilir kısım)","grams":92}]},
    "usda-2709211":{"name":"Prune, dried","title":"Kuru erik","category":"Kuruyemiş","portions":[{"sourceLabel":"1 prune","label":"1 adet","grams":8}]},
    "usda-169092":{"name":"Melons, cantaloupe, raw","title":"Kavun (kantalup türü)","category":"Meyve","portions":[{"sourceLabel":"wedge, medium (1/8 of medium melon)","label":"1 dilim (orta kavunun 1/8'i)","grams":69},{"sourceLabel":"wedge, small (1/8 of small melon)","label":"1 dilim (küçük kavunun 1/8'i)","grams":55},{"sourceLabel":"wedge, large (1/8 of large melon)","label":"1 dilim (büyük kavunun 1/8'i)","grams":102}]},
    "usda-170397":{"name":"Cauliflower, cooked, boiled, drained, without salt","title":"Haşlanmış karnabahar (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"cup (1\" pieces)","label":"1 ölçü kabı (parçalanmış)","grams":62}]},
    "usda-2709800":{"name":"Peppers, sweet, green, raw","title":"Yeşil tatlı biber","category":"Sebze","portions":[{"sourceLabel":"1 regular","label":"1 adet (orta)","grams":120},{"sourceLabel":"1 miniature","label":"1 adet (küçük)","grams":30},{"sourceLabel":"1 ring","label":"1 halka","grams":10}]},
    "usda-169276":{"name":"Radishes, raw","title":"Turp","category":"Sebze","portions":[{"sourceLabel":"medium (3/4\" to 1\" dia)","label":"1 adet (orta)","grams":4.5},{"sourceLabel":"large (1\" to 1-1/4\" dia)","label":"1 adet (büyük)","grams":9},{"sourceLabel":"small","label":"1 adet (küçük)","grams":2}]},
    "usda-168426":{"name":"Leeks, (bulb and lower leaf-portion), cooked, boiled, drained, without salt","title":"Haşlanmış pırasa (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"leek","label":"1 adet (yenilebilir kısım)","grams":124},{"sourceLabel":"cup, chopped or diced","label":"1 ölçü kabı (doğranmış)","grams":26}]},
    "usda-170093":{"name":"Potatoes, baked, flesh and skin, without salt","title":"Fırında kabuklu patates (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"potato medium","label":"1 adet (orta)","grams":173},{"sourceLabel":"potato small","label":"1 adet (küçük)","grams":138},{"sourceLabel":"potato large","label":"1 adet (büyük)","grams":299}]},
    "usda-2706264":{"name":"Fish, mackerel, baked or broiled","title":"Fırında veya ızgarada uskumru","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 fileto (orta)","grams":140},{"sourceLabel":"1 large fillet","label":"1 fileto (büyük)","grams":210}]},
    "usda-2706293":{"name":"Fish, sardines, canned","title":"Sardalya konservesi (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 sardine","label":"1 adet","grams":12},{"sourceLabel":"1 standard can","label":"1 kutu (kaynak ölçüsü)","grams":75}]},
    "usda-2705943":{"name":"Chicken, NS as to part, grilled without sauce, skin not eaten","title":"Izgara tavuk (derisi yenmemiş, sossuz)","category":"Yemek","portions":[{"sourceLabel":"1 piece","label":"1 parça","grams":50},{"sourceLabel":"1 cup, cooked, diced","label":"1 ölçü kabı (doğranmış)","grams":135}]},
    "usda-2707528":{"name":"Pistachio nuts, salted","title":"Tuzlu Antep fıstığı","category":"Kuruyemiş","portions":[{"sourceLabel":"1 nut","label":"1 adet iç","grams":0.5}]},
    "usda-2710258":{"name":"Sugar, white, granulated or lump","title":"Beyaz şeker (toz veya küp)","category":"Temel gıda","portions":[{"sourceLabel":"1 teaspoon","label":"1 çay kaşığı","grams":4.2},{"sourceLabel":"1 cube","label":"1 küp","grams":2.3}]},
    "usda-2709187":{"name":"Orange juice, 100%,  freshly squeezed","title":"Taze sıkılmış portakal suyu","category":"İçecek","portions":[{"sourceLabel":"Juice of 1 orange (2-5/8\" dia)","label":"1 orta portakalın suyu","grams":86}]},
    "usda-2706620":{"name":"Stuffed cabbage rolls with beef and rice","title":"Kıymalı lahana sarması (dana etli, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cabbage roll","label":"1 adet","grams":103}]},
    "usda-2708438":{"name":"Bulgur, no added fat","title":"Yağsız pişmiş bulgur (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 porsiyon (kaynak ölçüsü)","grams":140}]},
    "usda-2710089":{"name":"Olives, green","title":"Yeşil zeytin","category":"Kahvaltılık","portions":[{"sourceLabel":"1 olive","label":"1 adet","grams":4}]},
    "usda-170645":{"name":"Jams and preserves, apricot","title":"Kayısı reçeli (genel tarif)","category":"Kahvaltılık","portions":[{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":20}]},
    "usda-169999":{"name":"Corn, sweet, yellow, cooked, boiled, drained, without salt","title":"Haşlanmış mısır (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"ear medium (6-3/4\" to 7-1/2\" long)","label":"1 koçan (orta, taneler)","grams":103},{"sourceLabel":"ear small (5-1/2\" to 6-1/2\" long)","label":"1 koçan (küçük, taneler)","grams":89},{"sourceLabel":"ear large (7-3/4\" to 9\" long)","label":"1 koçan (büyük, taneler)","grams":118}]},
    "usda-169252":{"name":"Mushrooms, white, cooked, boiled, drained, without salt","title":"Haşlanmış mantar (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"mushroom","label":"1 adet","grams":12},{"sourceLabel":"cup pieces","label":"1 ölçü kabı (parça)","grams":156},{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":9.8}]},
    "usda-168449":{"name":"Pumpkin, cooked, boiled, drained, without salt","title":"Haşlanmış bal kabağı (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"cup, mashed","label":"1 ölçü kabı (ezilmiş)","grams":245}]},
    "usda-2709786":{"name":"Garlic, raw","title":"Sarımsak","category":"Sebze","portions":[{"sourceLabel":"1 clove","label":"1 diş","grams":3},{"sourceLabel":"1 teaspoon","label":"1 çay kaşığı","grams":5}]},
    "usda-2709796":{"name":"Parsley, raw","title":"Maydanoz","category":"Sebze","portions":[{"sourceLabel":"1 sprig","label":"1 dal","grams":1}]},
    "usda-172233":{"name":"Dill weed, fresh","title":"Dereotu","category":"Sebze","portions":[{"sourceLabel":"sprigs","label":"1 kaynak dal ölçüsü","grams":1},{"sourceLabel":"cup sprigs","label":"1 ölçü kabı","grams":8.9}]},
    "usda-168386":{"name":"Artichokes, (globe or french), cooked, boiled, drained, without salt","title":"Haşlanmış enginar (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"artichoke, medium","label":"1 adet (orta)","grams":120},{"sourceLabel":"cup hearts","label":"1 ölçü kabı (kalp kısmı)","grams":84}]},
    "usda-170394":{"name":"Carrots, cooked, boiled, drained, without salt","title":"Haşlanmış havuç (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"carrot","label":"1 adet","grams":46},{"sourceLabel":"tbsp","label":"1 yemek kaşığı","grams":9.7},{"sourceLabel":"cup slices","label":"1 ölçü kabı (dilimli)","grams":78}]},
    "usda-2709801":{"name":"Peppers, sweet, red, raw","title":"Kırmızı tatlı biber","category":"Sebze","portions":[{"sourceLabel":"1 regular","label":"1 adet (orta)","grams":120},{"sourceLabel":"1 miniature","label":"1 adet (küçük)","grams":30},{"sourceLabel":"1 ring","label":"1 halka","grams":10}]},
    "usda-2706304":{"name":"Fish, trout, grilled","title":"Izgara alabalık","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 fileto (orta)","grams":90},{"sourceLabel":"1 large fillet","label":"1 fileto (büyük)","grams":135}]},
    "usda-2707123":{"name":"Soup, meatball","title":"Köfteli çorba (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2707457":{"name":"Soup, bean, with meat","title":"Etli fasulye çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":255}]},
    "usda-2707463":{"name":"Soup, lentil, with meat","title":"Etli mercimek çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":255}]},
    "usda-2709718":{"name":"Soup, pumpkin","title":"Bal kabağı çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2710115":{"name":"Soup, beef","title":"Dana etli çorba (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2710116":{"name":"Soup, vegetable, with meat","title":"Etli sebze çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-2707231":{"name":"Egg omelet or scrambled egg, with tomatoes, NS as to fat","title":"Domatesli omlet veya çırpılmış yumurta (yağ miktarı belirtilmemiş)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":135},{"sourceLabel":"1 egg","label":"1 yumurta ölçüsü (kaynak ölçüsü)","grams":75}]},
    "usda-2706730":{"name":"Beef shish kabob with vegetables, excluding potatoes","title":"Sebzeli dana şiş (patatessiz, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 shishkabob","label":"1 şiş","grams":202},{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":154}]},
    "usda-2709556":{"name":"Soup, potato","title":"Patates çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":255}]},
    "usda-2709388":{"name":"Potato, boiled, from fresh, peel not eaten, no added fat","title":"Haşlanmış patates (kabuksuz, yağ eklenmemiş)","category":"Sebze","portions":[{"sourceLabel":"1 medium","label":"1 adet (orta)","grams":170},{"sourceLabel":"1 small","label":"1 adet (küçük)","grams":130},{"sourceLabel":"1 large","label":"1 adet (büyük)","grams":300}]},
    "usda-169229":{"name":"Eggplant, cooked, boiled, drained, without salt","title":"Haşlanmış patlıcan (tuzsuz)","category":"Sebze","portions":[{"sourceLabel":"cup (1\" cubes)","label":"1 ölçü kabı (küp doğranmış)","grams":99}]},
    "usda-173330":{"name":"Beef stew, canned entree","title":"Dana etli yahni (konserve, genel ürün)","category":"Yemek","portions":[{"sourceLabel":"cup (1 serving)","label":"1 kaynak porsiyonu","grams":196}]},
    "usda-2706659":{"name":"Stuffed grape leaves with lamb and rice","title":"Kuzu etli pirinçli yaprak sarma (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 roll","label":"1 adet sarma","grams":21}]},
    "usda-2709856":{"name":"Green beans, fresh, cooked, fat added, NS as to fat type","title":"Pişmiş taze fasulye (yağ eklenmiş, yağ türü belirtilmemiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":145}]},
    "usda-2710051":{"name":"Eggplant with cheese and tomato sauce","title":"Peynirli domates soslu patlıcan (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":198}]},
    "usda-2709947":{"name":"Okra, fresh, cooked, fat added","title":"Pişmiş taze bamya (yağ eklenmiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":165},{"sourceLabel":"1 pod","label":"1 adet bamya","grams":10}]},
    "usda-2709114":{"name":"Rice, white, with vegetables and gravy, no added fat","title":"Sebzeli soslu beyaz pirinç (ilave yağ yok, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":256}]},
    "usda-2709072":{"name":"Stuffed pepper, with meat","title":"Etli biber dolması (pirinç içeriği belirtilmemiş, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1/2 pepper with filling","label":"Yarım dolma (iç harcıyla)","grams":149},{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":198}]},
    "usda-2707432":{"name":"Lentil curry with rice","title":"Körili mercimek ve pirinç (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":200}]},
    "usda-2707415":{"name":"Chickpeas, from dried, fat added","title":"Pişmiş nohut (kuru nohuttan, yağ eklenmiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":185}]},
    "usda-2709902":{"name":"Cauliflower, fresh, cooked with oil","title":"Pişmiş taze karnabahar (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2707241":{"name":"Egg omelet or scrambled egg, with cheese and tomatoes, fat added","title":"Peynirli domatesli omlet veya çırpılmış yumurta (yağ eklenmiş)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":135}]},
    "usda-2709390":{"name":"Potato, boiled, from fresh, peel not eaten, made with oil","title":"Haşlanmış soyulmuş patates (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2709650":{"name":"Broccoli, fresh, cooked with oil","title":"Pişmiş taze brokoli (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2709667":{"name":"Carrots, fresh, cooked with oil","title":"Pişmiş taze havuç (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2709891":{"name":"Cabbage, green, cooked with oil","title":"Pişmiş yeşil lahana (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709859":{"name":"Green beans, fresh, cooked with oil","title":"Pişmiş taze fasulye (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":145}]},
    "usda-2709618":{"name":"Spinach, fresh, cooked with oil","title":"Pişmiş taze ıspanak (sıvı yağ ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":185}]},
    "usda-2709688":{"name":"Peas and carrots, fresh, cooked, fat added","title":"Pişmiş taze bezelye ve havuç (yağ eklenmiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":165}]},
    "usda-2707394":{"name":"Beans and tomatoes, fat added","title":"Domatesli fasulye (yağ eklenmiş, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":260}]},
    "usda-2707424":{"name":"Lentils, from dried, fat added","title":"Pişmiş mercimek (kuru mercimekten, yağ eklenmiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":185}]},
    "usda-2709759":{"name":"Soup, tomato, canned","title":"Domates çorbası (konserve, genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":245}]},
    "usda-2708416":{"name":"Rice, cooked, with milk","title":"Sütle pişirilmiş pirinç (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 ölçü kabı (kaynak ölçüsü)","grams":200}]},
    "usda-2709146":{"name":"Soup, rice","title":"Pirinç çorbası (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 küçük kase (yaklaşık kaynak ölçüsü)","grams":245}]},
    "usda-171478":{"name":"Chicken, broilers or fryers, breast, meat only, cooked, stewed","title":"Haşlanmış tavuk göğsü (derisiz)","category":"Yemek","portions":[{"sourceLabel":"breast, bone and skin removed","label":"1 göğüs (kemiksiz, derisiz)","grams":95},{"sourceLabel":"cup, chopped or diced","label":"1 ölçü kabı (doğranmış)","grams":140}]},
    "usda-2709872":{"name":"Beets, fresh, cooked, no added fat","title":"Pişmiş taze pancar (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":170}]},
    "usda-2709937":{"name":"Mushrooms, fresh, cooked, no added fat","title":"Pişmiş taze mantar (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709941":{"name":"Mushrooms, fresh, cooked with oil","title":"Pişmiş taze mantar (sıvı yağ ile)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2709897":{"name":"Cauliflower, fresh, cooked, no added fat","title":"Pişmiş taze karnabahar (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709944":{"name":"Okra, fresh, cooked, no added fat","title":"Pişmiş taze bamya (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2709524":{"name":"Potato, baked, peel eaten","title":"Fırında patates (kabuğu ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":130}]},
    "usda-2709893":{"name":"Cabbage, red, cooked","title":"Pişmiş kırmızı lahana (genel tarif)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709615":{"name":"Spinach, fresh, cooked, no added fat","title":"Pişmiş taze ıspanak (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":180}]},
    "usda-2709645":{"name":"Broccoli, fresh, cooked, no added fat","title":"Pişmiş taze brokoli (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709664":{"name":"Carrots, fresh, cooked, no added fat","title":"Pişmiş taze havuç (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709852":{"name":"Green beans, fresh, cooked, no added fat","title":"Pişmiş taze fasulye (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":140}]},
    "usda-2709889":{"name":"Cabbage, green, cooked, no added fat","title":"Pişmiş yeşil lahana (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":150}]},
    "usda-2709906":{"name":"Celery, cooked","title":"Pişmiş sap kereviz (genel tarif)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":155}]},
    "usda-2709959":{"name":"Green peas, fresh, cooked, no added fat","title":"Pişmiş taze bezelye (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2709966":{"name":"Green peas, fresh, cooked with oil","title":"Pişmiş taze bezelye (sıvı yağ ile)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":165}]},
    "usda-2707416":{"name":"Chickpeas, from dried, no added fat","title":"Pişmiş nohut (kuru nohuttan, ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":180}]},
    "usda-2707425":{"name":"Lentils, from dried, no added fat","title":"Pişmiş mercimek (kuru mercimekten, ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":180}]},
    "usda-2707349":{"name":"Beans, from dried, NS as to type, no added fat","title":"Pişmiş kuru fasulye (türü belirtilmemiş, ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":180}]},
    "usda-2709684":{"name":"Peas and carrots, fresh, cooked, no added fat","title":"Pişmiş taze bezelye ve havuç (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":160}]},
    "usda-2707768":{"name":"Bread, oatmeal","title":"Yulaflı ekmek","category":"Kahvaltılık","portions":[{"sourceLabel":"1 small or thin/very thin slice","label":"1 ince dilim","grams":25}]},
    "usda-2707777":{"name":"Bread, multigrain","title":"Çok tahıllı ekmek","category":"Kahvaltılık","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":36}]},
    "usda-2706242":{"name":"Fish, cod, grilled","title":"Izgara morina balığı","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2706290":{"name":"Fish, salmon, steamed","title":"Buharda pişmiş somon","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2706310":{"name":"Fish, tuna, cooked","title":"Pişmiş ton balığı (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":90}]},
    "usda-2705841":{"name":"Beef, steak, tenderloin","title":"Dana bonfile (biftek, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 regular","label":"1 kaynak porsiyonu","grams":160}]},
    "usda-2705966":{"name":"Chicken breast, stewed, skin not eaten","title":"Suda pişirilmiş tavuk göğsü (derisiz, genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked, diced","label":"1 ölçü kabı (pişmiş, doğranmış)","grams":135}]},
    "usda-2705968":{"name":"Chicken breast, grilled without sauce, skin not eaten","title":"Izgara tavuk göğsü (derisiz, sossuz)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked, diced","label":"1 ölçü kabı (pişmiş, doğranmış)","grams":135}]},
    "usda-2709242":{"name":"Mango, raw","title":"Mango (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":165}]},
    "usda-2709260":{"name":"Pineapple, raw","title":"Ananas (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":56}]},
    "usda-2709273":{"name":"Blackberries, raw","title":"Böğürtlen (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":150}]},
    "usda-2709281":{"name":"Raspberries, raw","title":"Ahududu (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":150}]},
    "usda-2705422":{"name":"Yogurt, Greek, whole milk, plain","title":"Yunan tipi süzme yoğurt (tam yağlı, sade)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":245}]},
    "usda-2705423":{"name":"Yogurt, Greek, low fat milk, plain","title":"Yunan tipi süzme yoğurt (az yağlı, sade)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":245}]},
    "usda-2705424":{"name":"Yogurt, Greek, nonfat milk, plain","title":"Yunan tipi süzme yoğurt (yağsız, sade)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":245}]},
    "usda-2705750":{"name":"Cheese, Ricotta","title":"Ricotta peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 ölçü kabı (kaynak ölçüsü)","grams":246}]},
    "usda-2705723":{"name":"Cheese, Mozzarella, part skim","title":"Mozzarella peyniri (kısmen yağsız sütten)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2708381":{"name":"Oatmeal, regular or quick, made with water, no added fat","title":"Yulaf lapası (su ile, ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 cup, cooked","label":"1 ölçü kabı (pişmiş)","grams":240}]},
    "usda-2708383":{"name":"Oatmeal, regular or quick, made with milk, no added fat","title":"Yulaf lapası (süt ile, ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 cup, cooked","label":"1 ölçü kabı (pişmiş)","grams":240}]},
    "usda-2708400":{"name":"Quinoa, no added fat","title":"Pişmiş kinoa (ilave yağ yok)","category":"Temel gıda","portions":[{"sourceLabel":"1 cup, cooked","label":"1 ölçü kabı (pişmiş)","grams":170}]},
    "usda-2708414":{"name":"Rice, brown, cooked, no added fat","title":"Pişmiş esmer pirinç (ilave yağ yok)","category":"Temel gıda","portions":[{"sourceLabel":"1 cup, cooked","label":"1 ölçü kabı (pişmiş)","grams":195}]},
    "usda-2707486":{"name":"Almonds, unroasted","title":"Kavrulmamış badem","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz","label":"1 kaynak ölçüsü (1 ons)","grams":28.35}]},
    "usda-2707494":{"name":"Cashews, unroasted","title":"Kavrulmamış kaju","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz","label":"1 kaynak ölçüsü (1 ons)","grams":28.35}]},
    "usda-2707530":{"name":"Pistachio nuts, unsalted","title":"Tuzsuz Antep fıstığı (iç)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz, without shell","label":"1 kaynak ölçüsü (1 ons, kabuksuz)","grams":28.35}]},
    "usda-2709165":{"name":"Grapefruit, raw","title":"Greyfurt (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"Yarım adet","grams":154}]},
    "usda-2709246":{"name":"Papaya, raw","title":"Papaya (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 slice/chunk","label":"1 dilim/parça","grams":40}]},
    "usda-2709254":{"name":"Pear, raw","title":"Armut (çiğ, FNDDS kaynak ölçüsü)","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":180}]},
    "usda-2709265":{"name":"Plum, raw","title":"Erik (çiğ, FNDDS kaynak ölçüsü)","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":75}]},
    "usda-2707159":{"name":"Egg, whole, fried with butter","title":"Tereyağında pişmiş yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 adet","grams":55}]},
    "usda-2707161":{"name":"Egg, whole, fried with cooking spray","title":"Pişirme spreyi ile tavada yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 adet","grams":50}]},
    "usda-2707756":{"name":"Bread, rye, toasted","title":"Çavdar ekmeği (kızartılmış)","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":29}]},
    "usda-2707533":{"name":"Almond butter","title":"Badem ezmesi (genel ürün)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 tablespoon","label":"1 yemek kaşığı","grams":16}]},
    "usda-2706303":{"name":"Fish, trout, baked or broiled","title":"Fırında veya ızgarada pişmiş alabalık","category":"Yemek","portions":[{"sourceLabel":"1 large fillet","label":"1 büyük fileto","grams":135}]},
    "usda-2706307":{"name":"Fish, trout, steamed","title":"Buharda pişmiş alabalık","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":90}]},
    "usda-2707710":{"name":"Bread, whole wheat, toasted","title":"Tam buğday ekmeği (kızartılmış)","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":33}]},
    "usda-2709245":{"name":"Nectarine, raw","title":"Nektarin (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":140}]},
    "usda-2707582":{"name":"Sunflower seeds, plain, unsalted","title":"Tuzsuz ayçekirdeği (kabuksuz iç)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz, without shell","label":"1 kaynak ölçüsü (1 ons, kabuksuz)","grams":28.35}]},
    "usda-2706261":{"name":"Fish, herring","title":"Ringa balığı (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 fillet, any size","label":"1 fileto","grams":90}]},
    "usda-2706268":{"name":"Fish, mackerel, canned","title":"Konserve uskumru (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":135}]},
    "usda-2707418":{"name":"Chickpeas, from canned, no added fat","title":"Konserve nohut (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":180}]},
    "usda-2707730":{"name":"Bread, pita, whole wheat","title":"Tam buğday pita ekmeği","category":"Temel gıda","portions":[{"sourceLabel":"1 medium pita","label":"1 orta adet","grams":57}]},
    "usda-2709395":{"name":"Potato, boiled, from fresh,  peel eaten, no added fat","title":"Haşlanmış patates (kabuğu ile, ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 medium","label":"1 orta adet","grams":170}]},
    "usda-2709875":{"name":"Beets, fresh, cooked, fat added","title":"Pişmiş taze pancar (yağ eklenmiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":175}]},
    "usda-2709903":{"name":"Cauliflower, fresh, cooked with butter or margarine","title":"Pişmiş taze karnabahar (tereyağı veya margarin ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2707426":{"name":"Lentils, from canned","title":"Konserve mercimek (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2707355":{"name":"White beans, from dried, no added fat","title":"Pişmiş kuru beyaz fasulye (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":180}]},
    "usda-2707361":{"name":"Black beans, from dried, no added fat","title":"Pişmiş kuru siyah fasulye (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":180}]},
    "usda-2706245":{"name":"Fish, cod, steamed","title":"Buharda pişmiş morina balığı","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2709960":{"name":"Green peas, frozen, cooked, no added fat","title":"Pişmiş dondurulmuş bezelye (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709961":{"name":"Green peas, canned, cooked, no added fat","title":"Pişmiş konserve bezelye (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709619":{"name":"Spinach, fresh, cooked with butter or margarine","title":"Pişmiş taze ıspanak (tereyağı veya margarin ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2705387":{"name":"Milk, low fat (1%)","title":"%1 yağlı süt (genel USDA ürünü)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2709325":{"name":"Grape juice, 100%","title":"%100 üzüm suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 juice box/pouch (6.75 fl oz)","label":"1 kaynak kutusu/poşeti (209 g)","grams":209}]},
    "usda-2709329":{"name":"Pineapple juice, 100%","title":"%100 ananas suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 individual school container","label":"1 küçük kaynak ambalajı (124 g)","grams":124}]},
    "usda-2709683":{"name":"Carrot juice, 100%","title":"%100 havuç suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 fl oz (no ice)","label":"1 kaynak ölçüsü (buzsuz, 30 g)","grams":30}]},
    "usda-2709728":{"name":"Tomato juice, 100%","title":"%100 domates suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 fl oz (no ice)","label":"1 kaynak ölçüsü (buzsuz, 31 g)","grams":31}]},
    "usda-2709729":{"name":"Tomato juice, 100%, low sodium","title":"%100 domates suyu (düşük sodyumlu)","category":"İçecek","portions":[{"sourceLabel":"1 fl oz (no ice)","label":"1 kaynak ölçüsü (buzsuz, 31 g)","grams":31}]},
    "usda-2706265":{"name":"Fish, mackerel, grilled","title":"Izgara uskumru","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2709651":{"name":"Broccoli, fresh, cooked with butter or margarine","title":"Pişmiş taze brokoli (tereyağı veya margarin ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709668":{"name":"Carrots, fresh, cooked with butter or margarine","title":"Pişmiş taze havuç (tereyağı veya margarin ile)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709320":{"name":"Apple juice, 100%","title":"%100 elma suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 juice box/pouch (6.75 fl oz)","label":"1 kaynak kutusu/poşeti (209 g)","grams":209}]},
    "usda-2709176":{"name":"Grapefruit juice, 100%, freshly squeezed","title":"Taze sıkılmış greyfurt suyu (%100)","category":"İçecek","portions":[{"sourceLabel":"Juice of 1 grapefruit","label":"1 greyfurttan elde edilen su","grams":196}]},
    "usda-2709188":{"name":"Orange juice, 100%, canned, bottled or in a carton","title":"%100 portakal suyu (ambalajlı genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 juice box/pouch (6.75 fl oz)","label":"1 kaynak kutusu/poşeti (209 g)","grams":209}]},
    "usda-2706287":{"name":"Fish, salmon, grilled","title":"Izgara somon","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2710104":{"name":"Zucchini, pickled","title":"Kabak turşusu (genel USDA ürünü)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":170}]},
    "usda-2705386":{"name":"Milk, reduced fat (2%)","title":"%2 yağlı süt (genel USDA ürünü)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2705388":{"name":"Milk, fat free (skim)","title":"Yağsız süt (genel USDA ürünü)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2705389":{"name":"Milk, lactose free, low fat (1%)","title":"Laktozsuz %1 yağlı süt (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2705390":{"name":"Milk, lactose free, fat free (skim)","title":"Laktozsuz yağsız süt (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2705391":{"name":"Milk, lactose free, reduced fat (2%)","title":"Laktozsuz %2 yağlı süt (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2705392":{"name":"Milk, lactose free, whole","title":"Laktozsuz tam yağlı süt (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":244}]},
    "usda-2705420":{"name":"Yogurt, nonfat milk, plain","title":"Yağsız sade yoğurt (FNDDS)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2705426":{"name":"Yogurt, whole milk, fruit","title":"Tam yağlı meyveli yoğurt (genel ürün)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2705427":{"name":"Yogurt, low fat milk, fruit","title":"Az yağlı meyveli yoğurt (genel ürün)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2705428":{"name":"Yogurt, nonfat milk, fruit","title":"Yağsız meyveli yoğurt (genel ürün)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2705442":{"name":"Yogurt, liquid","title":"İçilebilir yoğurt (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2710490":{"name":"Tea, hot, leaf, green","title":"Demlenmiş yeşil çay","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":240}]},
    "usda-2710491":{"name":"Tea, hot, leaf, green, decaffeinated","title":"Kafeinsiz demlenmiş yeşil çay","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":240}]},
    "usda-2710503":{"name":"Tea, hot, hibiscus","title":"Hibiskus çayı (sıcak)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":240}]},
    "usda-2710505":{"name":"Tea, hot, chamomile","title":"Papatya çayı (sıcak)","category":"İçecek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":240}]},
    "usda-2710452":{"name":"Coffee, brewed, decaffeinated","title":"Kafeinsiz demlenmiş kahve","category":"İçecek","portions":[{"sourceLabel":"1 cup (8 fl oz)","label":"1 kaynak fincanı","grams":240}]},
    "usda-2710472":{"name":"Coffee, Cappuccino","title":"Kapuçino kahve (genel tarif)","category":"İçecek","portions":[{"sourceLabel":"1 cup (8 fl oz)","label":"1 kaynak fincanı","grams":240}]},
    "usda-2708351":{"name":"Pasta, vegetable, cooked","title":"Pişmiş sebzeli makarna (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 kaynak fincanı","grams":140}]},
    "usda-2708358":{"name":"Pasta, whole grain, cooked","title":"Pişmiş tam tahıllı makarna","category":"Yemek","portions":[{"sourceLabel":"1 cup, cooked","label":"1 kaynak fincanı","grams":140}]},
    "usda-2708387":{"name":"Oatmeal, instant, plain, made with water, no added fat","title":"Hazır sade yulaf lapası (su ile, ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 cup, cooked","label":"1 kaynak fincanı","grams":240}]},
    "usda-2708389":{"name":"Oatmeal, instant, plain, made with milk, no added fat","title":"Hazır sade yulaf lapası (süt ile, ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 cup, cooked","label":"1 kaynak fincanı","grams":240}]},
    "usda-2708424":{"name":"Rice, wild, 100%, cooked, no added fat","title":"Pişmiş yabani pirinç (ilave yağ yok)","category":"Temel gıda","portions":[{"sourceLabel":"1 cup, cooked","label":"1 kaynak fincanı","grams":164}]},
    "usda-2709000":{"name":"Rice, white, with peas, no added fat","title":"Bezelyeli beyaz pirinç (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709003":{"name":"Rice, white, with carrots, no added fat","title":"Havuçlu beyaz pirinç (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709031":{"name":"Rice, white, with lentils, no added fat","title":"Mercimekli beyaz pirinç (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":198}]},
    "usda-2709255":{"name":"Pear, Asian, raw","title":"Asya armudu (çiğ)","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":275}]},
    "usda-2709699":{"name":"Sweet potato, baked, no added fat","title":"Fırında tatlı patates (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 medium","label":"1 orta adet","grams":150}]},
    "usda-2709702":{"name":"Sweet potato, boiled, no added fat","title":"Haşlanmış tatlı patates (ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 medium","label":"1 orta adet","grams":150}]},
    "usda-2709773":{"name":"Cabbage, green, raw","title":"Yeşil lahana (çiğ, FNDDS)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":90}]},
    "usda-2709775":{"name":"Cabbage, red, raw","title":"Kırmızı lahana (çiğ, FNDDS)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":90}]},
    "usda-2709777":{"name":"Cauliflower, raw","title":"Karnabahar (çiğ, FNDDS)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":110}]},
    "usda-2709785":{"name":"Eggplant, raw","title":"Patlıcan (çiğ, FNDDS)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":80}]},
    "usda-2709793":{"name":"Mushrooms, raw","title":"Mantar (çiğ, FNDDS)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":70}]},
    "usda-2709898":{"name":"Cauliflower, frozen, cooked, no added fat","title":"Pişmiş dondurulmuş karnabahar (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2709940":{"name":"Mushrooms, canned, cooked","title":"Pişmiş konserve mantar (genel ürün)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2706236":{"name":"Fish, catfish, grilled","title":"Izgara yayın balığı","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":90}]},
    "usda-2706259":{"name":"Fish, haddock, steamed","title":"Buharda mezgit (haddock)","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2706286":{"name":"Fish, salmon, baked or broiled","title":"Fırında veya üstten ızgarada pişmiş somon","category":"Yemek","portions":[{"sourceLabel":"1 small/regular fillet","label":"1 küçük/orta fileto","grams":140}]},
    "usda-2706291":{"name":"Fish, salmon, canned","title":"Konserve somon (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 small can","label":"1 küçük kaynak konservesi","grams":75}]},
    "usda-2706292":{"name":"Fish, salmon, smoked","title":"Füme somon (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":135}]},
    "usda-2707157":{"name":"Egg, whole, fried with margarine","title":"Margarinle tavada pişmiş yumurta","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":55}]},
    "usda-2707165":{"name":"Egg, whole, baked, no added fat","title":"Fırında yumurta (ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurta","grams":50}]},
    "usda-2707170":{"name":"Egg, white, cooked, no added fat","title":"Pişmiş yumurta beyazı (ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg white","label":"1 yumurta beyazı","grams":33}]},
    "usda-2707174":{"name":"Egg, yolk only, cooked, no added fat","title":"Pişmiş yumurta sarısı (ilave yağ yok)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 egg","label":"1 yumurtanın sarısı","grams":17}]},
    "usda-2705705":{"name":"Cheese, Blue or Roquefort","title":"Mavi küflü peynir veya rokfor","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705707":{"name":"Cheese, Camembert","title":"Camembert peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 wedge (1.33 oz)","label":"1 kaynak dilimi","grams":38}]},
    "usda-2705708":{"name":"Cheese, Brie","title":"Brie peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup, sliced","label":"1 kaynak fincanı (dilimli)","grams":144}]},
    "usda-2705709":{"name":"Cheese, Cheddar","title":"Cheddar peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705710":{"name":"Cheese, Cheddar, reduced fat","title":"Az yağlı cheddar peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705711":{"name":"Cheese, Cheddar, nonfat or fat free","title":"Yağsız cheddar peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705716":{"name":"Cheese, goat","title":"Keçi peyniri (genel USDA ürünü)","category":"Süt ürünleri","portions":[{"sourceLabel":"1 cup, crumbled","label":"1 kaynak fincanı (ufalanmış)","grams":140}]},
    "usda-2705717":{"name":"Cheese, Gouda or Edam","title":"Gouda veya Edam peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705724":{"name":"Cheese, Mozzarella, reduced sodium","title":"Sodyumu azaltılmış mozzarella peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705728":{"name":"Cheese, Parmesan, dry grated","title":"Rendelenmiş kuru parmesan peyniri","category":"Süt ürünleri","portions":[{"sourceLabel":"1 tablespoon","label":"1 kaynak yemek kaşığı","grams":6.2}]},
    "usda-2705735":{"name":"Cheese, Swiss","title":"İsviçre tipi peynir","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2705737":{"name":"Cheese, Swiss, reduced fat","title":"Az yağlı İsviçre tipi peynir","category":"Süt ürünleri","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":21}]},
    "usda-2707351":{"name":"Beans, from canned, NS as to type, no added fat","title":"Konserve fasulye (türü belirtilmemiş, ilave yağ yok)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":180}]},
    "usda-2707417":{"name":"Chickpeas, from canned, fat added","title":"Konserve nohut (yağ eklenmiş)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2707419":{"name":"Chickpeas, from canned, reduced sodium","title":"Sodyumu azaltılmış konserve nohut","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2707460":{"name":"Soup, lentil, canned","title":"Konserve mercimek çorbası (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":255}]},
    "usda-2707461":{"name":"Soup, lentil, canned, reduced sodium","title":"Sodyumu azaltılmış konserve mercimek çorbası","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":255}]},
    "usda-2707599":{"name":"Bread, white, toasted","title":"Kızarmış beyaz ekmek","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":25}]},
    "usda-2707600":{"name":"Bread, white, made from home recipe or purchased at a bakery","title":"Ev veya fırın yapımı beyaz ekmek","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":44}]},
    "usda-2707601":{"name":"Bread, white, made from home recipe or purchased at a bakery, toasted","title":"Kızarmış ev veya fırın yapımı beyaz ekmek","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":40}]},
    "usda-2707616":{"name":"Bread, pita","title":"Pita ekmeği (genel USDA ürünü)","category":"Temel gıda","portions":[{"sourceLabel":"1 medium pita","label":"1 orta pita","grams":57}]},
    "usda-2707646":{"name":"Bread, sour dough","title":"Ekşi mayalı ekmek (genel USDA ürünü)","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":31}]},
    "usda-2707711":{"name":"Bread, whole wheat, made from home recipe or purchased at bakery","title":"Ev veya fırın yapımı tam buğday ekmeği","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":44}]},
    "usda-2707712":{"name":"Bread, whole wheat, made from home recipe or purchased at bakery, toasted","title":"Kızarmış ev veya fırın yapımı tam buğday ekmeği","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":40}]},
    "usda-2707718":{"name":"Bread, sprouted wheat","title":"Filizlenmiş buğday ekmeği","category":"Temel gıda","portions":[{"sourceLabel":"1 slice","label":"1 dilim","grams":26}]},
    "usda-2707731":{"name":"Bread, pita, wheat or cracked wheat","title":"Buğday veya kırık buğdaylı pita ekmeği","category":"Temel gıda","portions":[{"sourceLabel":"1 medium pita","label":"1 orta pita","grams":57}]},
    "usda-2707770":{"name":"Bread, oat bran","title":"Yulaf kepekli ekmek","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":28}]},
    "usda-2707788":{"name":"Bread, barley","title":"Arpalı ekmek","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":28}]},
    "usda-2707797":{"name":"Bread, gluten free","title":"Glütensiz ekmek (genel USDA ürünü)","category":"Temel gıda","portions":[{"sourceLabel":"1 medium or regular slice","label":"1 orta dilim","grams":28}]},
    "usda-2708440":{"name":"Bulgur, NS as to fat","title":"Pişmiş bulgur (yağ içeriği belirtilmemiş)","category":"Temel gıda","portions":[{"sourceLabel":"1 cup, cooked","label":"1 kaynak fincanı (pişmiş)","grams":140}]},
    "usda-2709721":{"name":"Tomatoes, fresh, cooked","title":"Pişmiş taze domates (genel tarif)","category":"Sebze","portions":[{"sourceLabel":"1 whole","label":"1 adet","grams":110}]},
    "usda-2709722":{"name":"Tomatoes, canned, cooked","title":"Pişmiş konserve domates","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":240}]},
    "usda-2709724":{"name":"Tomatoes, canned, reduced sodium, cooked","title":"Pişmiş sodyumu azaltılmış konserve domates","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":240}]},
    "usda-2709760":{"name":"Soup, tomato, canned / carton, reduced sodium","title":"Sodyumu azaltılmış hazır domates çorbası","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2710111":{"name":"Soup, vegetable, canned","title":"Konserve sebze çorbası (genel ürün)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2710112":{"name":"Soup, vegetable, canned, reduced sodium","title":"Sodyumu azaltılmış konserve sebze çorbası","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":245}]},
    "usda-2710090":{"name":"Olives, black","title":"Siyah zeytin (genel USDA ürünü)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 olive","label":"1 zeytin","grams":5}]},
    "usda-2710091":{"name":"Olives, stuffed","title":"Dolgulu zeytin (genel USDA ürünü)","category":"Kahvaltılık","portions":[{"sourceLabel":"1 olive","label":"1 zeytin","grams":5}]},
    "usda-2705906":{"name":"Lamb, chop","title":"Kuzu pirzola (genel USDA ürünü)","category":"Yemek","portions":[{"sourceLabel":"1 chop, any size","label":"1 kaynak pirzola","grams":90}]},
    "usda-2705830":{"name":"Beef, steak, ribeye, lean only eaten","title":"Dana antrikot biftek (yalnız yağsız kısım)","category":"Yemek","portions":[{"sourceLabel":"1 regular","label":"1 kaynak orta parça","grams":240}]},
    "usda-2705834":{"name":"Beef, steak, sirloin, lean only eaten","title":"Dana sirloin biftek (yalnız yağsız kısım)","category":"Yemek","portions":[{"sourceLabel":"1 regular","label":"1 kaynak orta parça","grams":160}]},
    "usda-2705845":{"name":"Beef, shortribs","title":"Dana kısa kaburga (pişmiş, kemiksiz verim)","category":"Yemek","portions":[{"sourceLabel":"1 rib (yield after cooking, bone removed)","label":"1 kaynak kaburga (kemiksiz)","grams":70}]},
    "usda-2709928":{"name":"Cucumber, cooked","title":"Pişmiş salatalık (genel tarif)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2709196":{"name":"Apple, dried","title":"Kurutulmuş elma","category":"Meyve","portions":[{"sourceLabel":"1 slice/chunk","label":"1 parça","grams":8}]},
    "usda-2709199":{"name":"Cherries, dried","title":"Kurutulmuş kiraz","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709207":{"name":"Peach, dried","title":"Kurutulmuş şeftali","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":15}]},
    "usda-2709208":{"name":"Pear, dried","title":"Kurutulmuş armut","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":15}]},
    "usda-2709220":{"name":"Apple, baked","title":"Fırında elma (genel tarif)","category":"Meyve","portions":[{"sourceLabel":"1 apple, any size","label":"1 kaynak elması","grams":210}]},
    "usda-2709222":{"name":"Apricot, canned","title":"Konserve kayısı","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":18}]},
    "usda-2709227":{"name":"Melon, frozen","title":"Dondurulmuş kavun","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709233":{"name":"Cherries, frozen","title":"Dondurulmuş kiraz","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709251":{"name":"Peach, canned, in syrup","title":"Şurup içinde konserve şeftali","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":75}]},
    "usda-2709252":{"name":"Peach, canned, juice pack","title":"Meyve suyu içinde konserve şeftali","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":75}]},
    "usda-2709253":{"name":"Peach, frozen","title":"Dondurulmuş şeftali","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709257":{"name":"Pear, canned, in syrup","title":"Şurup içinde konserve armut","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":90}]},
    "usda-2709258":{"name":"Pear, canned, juice pack","title":"Meyve suyu içinde konserve armut","category":"Meyve","portions":[{"sourceLabel":"1 half","label":"1 yarım meyve","grams":90}]},
    "usda-2709266":{"name":"Plum, canned","title":"Konserve erik","category":"Meyve","portions":[{"sourceLabel":"1 fruit","label":"1 adet","grams":75}]},
    "usda-2709285":{"name":"Strawberries, frozen","title":"Dondurulmuş çilek","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709244":{"name":"Mango, frozen","title":"Dondurulmuş mango","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709263":{"name":"Pineapple, canned, juice pack","title":"Meyve suyu içinde konserve ananas","category":"Meyve","portions":[{"sourceLabel":"1 slice/ring","label":"1 halka","grams":56}]},
    "usda-2709264":{"name":"Pineapple, frozen","title":"Dondurulmuş ananas","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709274":{"name":"Blackberries, frozen","title":"Dondurulmuş böğürtlen","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709277":{"name":"Blueberries, frozen","title":"Dondurulmuş yaban mersini","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709282":{"name":"Raspberries, frozen","title":"Dondurulmuş ahududu","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2709198":{"name":"Blueberries, dried","title":"Kurutulmuş yaban mersini","category":"Meyve","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709205":{"name":"Mango, dried","title":"Kurutulmuş mango","category":"Meyve","portions":[{"sourceLabel":"1 slice/chunk","label":"1 parça","grams":8}]},
    "usda-2709210":{"name":"Pineapple, dried","title":"Kurutulmuş ananas","category":"Meyve","portions":[{"sourceLabel":"1 slice/chunk","label":"1 parça","grams":8}]},
    "usda-2709616":{"name":"Spinach, frozen, cooked, no added fat","title":"Pişmiş dondurulmuş ıspanak (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":215}]},
    "usda-2709617":{"name":"Spinach, canned, cooked, no added fat","title":"Pişmiş konserve ıspanak (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":215}]},
    "usda-2709628":{"name":"Spinach, creamed","title":"Kremalı ıspanak (genel tarif)","category":"Yemek","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":200}]},
    "usda-2709774":{"name":"Cabbage, Chinese, raw","title":"Çin lahanası (çiğ)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":90}]},
    "usda-2709887":{"name":"Cabbage, Chinese, cooked, no added fat","title":"Pişmiş Çin lahanası (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":170}]},
    "usda-2710074":{"name":"Cauliflower, pickled","title":"Karnabahar turşusu","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":125}]},
    "usda-2710075":{"name":"Cabbage, green, pickled","title":"Yeşil lahana turşusu","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2710076":{"name":"Cabbage, red, pickled","title":"Kırmızı lahana turşusu","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":150}]},
    "usda-2710081":{"name":"Eggplant, pickled","title":"Patlıcan turşusu","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":95}]},
    "usda-2709770":{"name":"Beets, raw","title":"Çiğ pancar","category":"Sebze","portions":[{"sourceLabel":"1 whole","label":"1 adet","grams":80}]},
    "usda-2709778":{"name":"Celery, raw","title":"Çiğ sap kereviz","category":"Sebze","portions":[{"sourceLabel":"1 stalk","label":"1 sap","grams":40}]},
    "usda-2709873":{"name":"Beets, canned, cooked, no added fat","title":"Pişmiş konserve pancar (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":170}]},
    "usda-2709942":{"name":"Mushrooms, fresh, cooked with butter or margarine","title":"Pişmiş taze mantar (tereyağı veya margarin ile)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":160}]},
    "usda-2709945":{"name":"Okra, frozen, cooked, no added fat","title":"Pişmiş dondurulmuş bamya (ilave yağ yok)","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":185}]},
    "usda-2710039":{"name":"Artichokes, stuffed","title":"Enginar dolması (genel USDA tarifi)","category":"Yemek","portions":[{"sourceLabel":"1 stuffed globe","label":"1 doldurulmuş enginar","grams":250}]},
    "usda-2710052":{"name":"Mushrooms, stuffed","title":"Mantar dolması (genel USDA tarifi)","category":"Yemek","portions":[{"sourceLabel":"1 stuffed cap","label":"1 doldurulmuş mantar şapkası","grams":25}]},
    "usda-2710071":{"name":"Beets, pickled","title":"Pancar turşusu","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":170}]},
    "usda-2710084":{"name":"Mushrooms, pickled","title":"Mantar turşusu","category":"Sebze","portions":[{"sourceLabel":"1 cup","label":"1 kaynak fincanı","grams":155}]},
    "usda-2710087":{"name":"Okra, pickled","title":"Bamya turşusu","category":"Sebze","portions":[{"sourceLabel":"1 pod","label":"1 bamya","grams":11}]},
    "usda-2707487":{"name":"Almonds, salted","title":"Tuzlu badem (genel USDA ürünü)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz","label":"1 kaynak ölçüsü (1 ons)","grams":28.35}]},
    "usda-2707489":{"name":"Almonds, unsalted","title":"Tuzsuz badem (genel USDA ürünü)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz","label":"1 kaynak ölçüsü (1 ons)","grams":28.35}]},
    "usda-2707514":{"name":"Peanuts, unroasted","title":"Kavrulmamış yer fıstığı (iç)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz, without shell, NS as to form","label":"1 kaynak ölçüsü (1 ons, kabuksuz)","grams":28.35}]},
    "usda-2707517":{"name":"Peanuts, dry roasted, salted","title":"Kuru kavrulmuş tuzlu yer fıstığı (iç)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz, without shell, NS as to form","label":"1 kaynak ölçüsü (1 ons, kabuksuz)","grams":28.35}]},
    "usda-2707581":{"name":"Pumpkin seeds, unsalted","title":"Tuzsuz kabak çekirdeği (iç)","category":"Kuruyemiş","portions":[{"sourceLabel":"1 oz, without shell","label":"1 kaynak ölçüsü (1 ons, kabuksuz)","grams":28.35}]},
    "usda-2705907":{"name":"Lamb, ground","title":"Kuzu kıyması (genel USDA ürünü)","category":"Yemek","portions":[{"sourceLabel":"1 patty","label":"1 kaynak köftesi","grams":85}]},
    "usda-2705940":{"name":"Chicken, NS as to part, stewed, skin not eaten","title":"Suda pişmiş tavuk (derisi yenmemiş, parça belirtilmemiş)","category":"Yemek","portions":[{"sourceLabel":"1 piece","label":"1 kaynak parçası","grams":55}]},
    "usda-2705942":{"name":"Chicken, NS as to part, grilled without sauce, skin eaten","title":"Izgara tavuk (derisi yenmiş, sossuz)","category":"Yemek","portions":[{"sourceLabel":"1 piece","label":"1 kaynak parçası","grams":60}]},
    "usda-2705948":{"name":"Chicken, NS as to part, sauteed, skin not eaten","title":"Sotelenmiş tavuk (derisi yenmemiş)","category":"Yemek","portions":[{"sourceLabel":"1 piece","label":"1 kaynak parçası","grams":60}]},
    "usda-2706091":{"name":"Chicken, ground","title":"Tavuk kıyması (genel USDA ürünü)","category":"Yemek","portions":[{"sourceLabel":"1 patty","label":"1 kaynak köftesi","grams":60}]},
    "usda-2709330":{"name":"Pomegranate juice, 100%","title":"%100 nar suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 fl oz (no ice)","label":"1 kaynak sıvı onsu (buzsuz)","grams":31}]},
    "usda-2709333":{"name":"Watermelon juice, 100%","title":"%100 karpuz suyu (genel ürün)","category":"İçecek","portions":[{"sourceLabel":"1 fl oz (no ice)","label":"1 kaynak sıvı onsu (buzsuz)","grams":30}]}
  });
  const localPackageNames=Object.freeze({
    'off-8690504034506':'Albeni (Ülker)', 'off-8690120070148':'Banada (Torku)',
    'off-8695077124685':'Mayonez (Bol Bol)', 'off-8690526044873':'Acı baharatlı çubuk kraker (Eti)',
    'off-8690526064499':'Acı biber ve misket limonlu çubuk kraker (Eti)',
    'off-8690504028536':'Sütlü çikolatalı gofret (Ülker Dido)', 'off-8695077000873':'Domates salçası (Yurdum)',
    'off-8695077004369':'Doğal yoğurt (Dost, 3 kg)', 'off-8695077105011':'Doğal yoğurt (Dost, 1,5 kg)',
    'off-8690526063508':'Sütlü çikolatalı bisküvi (Eti Burçak)', 'off-8690526064741':'Çok tahıllı buğday patlağı (Eti Form)',
    'off-8690526084671':'Mısır ve pirinç patlağı (Eti Gong)', 'off-8690526028040':'Bitter çikolata (Eti Karam)',
    'off-8690526095417':'Bitter çikolatalı gofret (Eti Karam)', 'off-8690526039503':'İnce yulaf ezmesi (Eti Lifalif)',
    'off-86920124':'Kakaolu bisküvi (Eti Puf)', 'off-86926249':'Limonlu lifli kepekli bisküvi (Eti Form)',
    'off-8699270013418':'Gofrik (Kahve Dünyası)', 'off-8690526004822':'Ballı hardallı patlak (Eti Gong)',
    'off-8690526095226':'Fındık kremalı gofret (Eti Hoşbeş)', 'off-8681630107011':'Kakaolu fındıklı meyve barı (Züber)',
    'off-8690787261033':'Kavrulmuş ay çekirdeği (Tadım)', 'off-8690787251010':'Kavrulmuş siyah ay çekirdeği (Tadım)',
    'off-8695077007018':'Labne (Kerem)', 'off-8692971434407':'Labne peyniri (İçim)', 'off-8690526069500':'Yulaf ezmesi (Eti Lifalif)',
    'off-8697471724379':'Hindi füme (Namet)', 'off-8681630361017':'Kakaolu fındık kreması (Züber)',
    'off-8690771130109':'Tuz (Billur Tuz)', 'off-8690766086473':'Fındık kremalı rulo gofret (Ülker)',
    'off-8690526016573':'Sütlü çikolata kaplı fındık kremalı gofret (Eti)', 'off-8683417000140':'Tadelle',
    'off-8690585810068':'Kakaolu fındık ezmesi (Abdurrahman Tatlıcı)', 'off-8690526083254':'Tutku bisküvi (Eti)',
    'off-8681630310015':'%100 fıstık ezmesi (Züber)', 'off-8690766009205':'Peynirli kraker (Ülker Çizi)',
    'off-8690504121541':'Kakaolu fındık kreması (Ülker Çokokrem)',
    "off-8690504117858":"Çubuk kraker büyük boy (Ülker)",
    "off-8690504142973":"%60 bitter çikolata (Ülker)",
    "off-8690504011521":"Tahıl cipsi (Altınbaşak)",
    "off-8690504142959":"Bol sütlü kare çikolata (Ülker)"
  });
  function dailyRecord(f){
    const d=dailyRecords[f?.id];
    return d&&f.name===d.name&&f.id==='usda-'+f.fdcId&&/^USDA (?:FNDDS|SR Legacy) /.test(f.source||'')&&f.verification==='published_dataset'&&f.basis==='per_100g'?d:null;
  }
  const localPackageRecords=Object.freeze({
    "off-8690504034506":{"name":"Albeni","brand":"Ülker","quantity":"40 G"},
    "off-8690120070148":{"name":"Banada","brand":"Torku","quantity":"700g"},
    "off-8695077124685":{"name":"Bol Bol Mayonez (Yağı %39 Azaltılmış Mayonez)","brand":"Bolbol","quantity":"870 g"},
    "off-8690526044873":{"name":"Crax Patlayan Lezzet Acı Baharatlı Çubuk Kraker","brand":"Eti","quantity":"50 g"},
    "off-8690526064499":{"name":"Crax Patlayan Lezzet Chili Lime Çubuk Kraker","brand":"Eti","quantity":"50 g"},
    "off-8690504028536":{"name":"Dido Sütlü Çikolatalı Gofret","brand":"Ülker","quantity":"35 G"},
    "off-8695077000873":{"name":"Domates Salçası","brand":"Yurdum","quantity":"830 g"},
    "off-8695077004369":{"name":"Doğal Yoğurt","brand":"Dost","quantity":"3000g"},
    "off-8695077105011":{"name":"Doğal Yoğurt","brand":"Dost","quantity":"1,5kg"},
    "off-8690526063508":{"name":"Eti Burçak Sütlü Çikolatalı Bisküvi 114 G","brand":"Eti","quantity":"114 g"},
    "off-8690526064741":{"name":"Eti Form Çok Tahıllı Buğday Patlağı 41 G","brand":"Eti","quantity":"41 g"},
    "off-8690526084671":{"name":"Eti Gong Mısır & Pirinç Patlağı 64 G","brand":"ETİ","quantity":"64 g"},
    "off-8690526028040":{"name":"Eti Karam Bitter","brand":"Eti Karam","quantity":"60 g"},
    "off-8690526095417":{"name":"Eti Karam Gurme Bitter Çikolatalı Gofret 50 G","brand":"Eti","quantity":"50 g"},
    "off-8690526039503":{"name":"Eti Lifalif İnce Öğütülmüş Yulaf Ezmesi 350 G","brand":"Eti","quantity":"350 g"},
    "off-86920124":{"name":"Eti Puf Marshmallowlu Kakaolu Bisküvi 18 G","brand":"Eti","quantity":"18 g"},
    "off-86926249":{"name":"Form Limon Lifli Kepekli Bisküvi","brand":"Eti","quantity":"50 g"},
    "off-8699270013418":{"name":"Gofrik","brand":"KAHVE DUNYASI","quantity":"33 g"},
    "off-8690526004822":{"name":"Gong ballı hardallı","brand":"ETİ","quantity":"34 g"},
    "off-8690526095226":{"name":"Hoşbeş Fındık Kremalı Gofret","brand":"Eti","quantity":"142 g"},
    "off-8681630107011":{"name":"Kakaolu & Fındıklı Meyve Bar","brand":"Züber","quantity":"40 g"},
    "off-8690787261033":{"name":"Kavrulmuş Ay Çekirdeği","brand":"Tadım","quantity":"180 g"},
    "off-8690787251010":{"name":"Kavrulmuş Siyah Ay Çekirdeği","brand":"Tadım","quantity":"180 g"},
    "off-8695077007018":{"name":"Labne","brand":"Kerem","quantity":"300g"},
    "off-8692971434407":{"name":"Labne Peyniri","brand":"İçim","quantity":"400 g"},
    "off-8690526069500":{"name":"Lifalif Yulaf Ezmesi","brand":"Eti","quantity":"500 g"},
    "off-8697471724379":{"name":"Namet Hindi Füme 7/24 60 G","brand":"Namet","quantity":"60 g"},
    "off-8681630361017":{"name":"Nutzilla Kakaolu Fındık Kreması","brand":"Züber","quantity":"315 g"},
    "off-8690771130109":{"name":"Sel billur tuz","brand":"Billur Tuz","quantity":"500 g"},
    "off-8690766086473":{"name":"Rulokat Fındıklı Kremalı Rulo Gofret","brand":"Ülker","quantity":"170 g"},
    "off-8690526016573":{"name":"Sütlü Çikolata Kaplı Fındık Kremalı Gofret","brand":"Eti","quantity":"34 g"},
    "off-8683417000140":{"name":"Tadelle","brand":"Tadelle","quantity":"30 g."},
    "off-8690585810068":{"name":"Tadıbu Kakaolu Fındık Ezmesi","brand":"Abdurrahman Tatlıcı","quantity":""},
    "off-8690526083254":{"name":"tutku bisküvi","brand":"ETİ","quantity":"100 g"},
    "off-8681630310015":{"name":"Züber %100 Fıstık Ezmesi 315 G","brand":"Züber","quantity":"315 g"},
    "off-8690766009205":{"name":"Çizi Peynirli Kraker","brand":"Ülker","quantity":"70 g"},
    "off-8690504121541":{"name":"Çokokrem Kakaolu Fındık Kreması","brand":"Ülker","quantity":"950 gr"},
    "off-8690504117858":{"name":"Çubuk Kraker Büyük Boy","brand":"Ülker","quantity":"80 g"},
    "off-8690504142973":{"name":"Ülker %60 Bitter Çikolata 60 G","brand":"Ülker","quantity":"60 g"},
    "off-8690504011521":{"name":"Ülker Altınbaşak Tahıl Cipsi 50 G","brand":"Altınbaşak","quantity":"50 g"},
    "off-8690504142959":{"name":"Ülker Bol Sütlü Kare Çikolata","brand":"Ülker","quantity":"60 g"},
  });
  function packageId(f){return 'off-'+String(f?.barcode||'');}
  function localPackage(f){const key=packageId(f),d=localPackageRecords[key];return Boolean(d&&f.source==='Open Food Facts'&&(f.id===key||f.id==='user-'+key)&&f.name===d.name&&normalize(f.brand)===normalize(d.brand));}
  // Explicit portions are bound to exact shipped product and nutrient snapshot.
  const packageMeasureEvidence=Object.freeze({
    // Stage17: 950 g GTIN corroborated by Marketzade; Bereketim's 100 g table matches all four nutrients.
    'off-8690504121541':{nutrition:[547,5.5,30,62],label:'1 ambalaj (tam ambalaj; porsiyon önerisi değil)',grams:950,sourceReference:'https://bereketim.com.tr/ulker-cokokrem-950-gr/'},
    'off-8681630361017':{nutrition:[566,10,45,23],label:'1 kavanoz (tam ambalaj; porsiyon önerisi değil)',grams:315,sourceReference:'https://partner.chipper.com.tr/urun/6157/c/zuber-kakaolu-findik-kremasi-315gr_8681630361017/'},
    'off-8690120070148':{nutrition:[537,6.5,31.1,55.4],label:'1 kavanoz (tam ambalaj; porsiyon önerisi değil)',grams:700,sourceReference:'https://www.migros.com.tr/torku-banada-kakaolu-findik-kremasi-700-g-p-6d307a'},
    'off-8681630310015':{nutrition:[615,25,56,14],label:'1 kavanoz (tam ambalaj; porsiyon önerisi değil)',grams:315,sourceReference:'https://www.migros.com.tr/zuber-100-fistik-ezmesi-315-g-p-6d30eb'},
    'off-8692971434407':{nutrition:[189,4.5,17,4.5],label:'1 kutu (tam ambalaj; porsiyon önerisi değil)',grams:400,sourceReference:'https://www.icim.com.tr/urunler-export/?lang=tr'},
    'off-8690585810068':{nutrition:[553,15.8,37,36.3],label:'1 kavanoz (tam ambalaj; porsiyon önerisi değil)',grams:330,sourceReference:'https://www.otto.de/p/oez-natur-schokoaufstrich-a-tatlici-tadibu-kakao-haselnusspaste-330g-S02GK0F3/'},
    'off-8697471724379':{nutrition:[92.2,17,1.8,2],label:'1 dilim',grams:10,sourceReference:'https://www.icerir.com/namet-hindi-fume-icindekiler-kalori-besin-ogeleri.html'},
    'off-8690526039503':{nutrition:[360,14,7.5,53],label:'1 porsiyon',grams:30,sourceReference:'https://www.tkkoop.com.tr/urun/eti-lifalif-ogutulmus-yulaf-ezmesi-350g'},
    'off-8690526004822':{nutrition:[460,4.9,18,69],label:'1 paket',grams:34,sourceReference:'https://erbamarket.com.tr/eti-gong-balli-hardalli-misir-ve-pirinc-patlagi-34-g'}
  });
  function labelRecord(f){
    const record=root.KaloriFoodCatalog?.foods?.find(x=>x.id===f?.id);
    return record&&['id','barcode','name','brand','quantity','category','source','verification','basis','kcal','protein','fat','carbs','sourceReference','proteinReference','sourceVersion','supersedesSourceId','originalSourceReference','barcodeReference'].every(k=>f[k]===record[k])?record:null;
  }
  function isCatalogClaim(f){return String(f?.id||'').startsWith('label-')||String(f?.id||'').startsWith('recipe-')||f?.verification==='published_recipe'||['Üretici beyanı','Tedarikçi etiket beyanı','PRNT Türk yemekleri rehberi'].includes(f?.source);}
  function packagePortions(f){
    if(!localPackage(f)||root.KaloriFoodQuality?.isQuarantined?.(f))return [];
    const key=packageId(f),record=localPackageRecords[key];
    if(f.quantity!==record.quantity)return [];
    const explicit=packageMeasureEvidence[key];
    if(explicit)return [f.kcal,f.protein,f.fat,f.carbs].every((n,i)=>n===explicit.nutrition[i])?[{sourceLabel:'verified-measure:'+key,label:explicit.label,grams:explicit.grams,sourceReference:explicit.sourceReference}]:[];
    const m=String(record.quantity||'').match(/^\s*(\d+(?:[.,]\d+)?)\s*g(?:r)?\.?\s*$/i);
    if(!m||!/(?:gofret|bisküvi|kraker|çikolata|cipsi|patlağı|barı|Albeni|Gofrik|Tadelle)/i.test(localPackageNames[key]))return [];
    const grams=Number(m[1].replace(',','.'));return grams>0&&grams<=200?[{sourceLabel:'package:'+key,label:'1 paket',grams}]:[];
  }
  function dailyFoods(foods){
    const rows=foods.map(f=>root.KaloriFoodQuality?.reviewedFood?.(f)??f).filter(f=>f&&!root.KaloriFoodQuality?.isQuarantined?.(f)&&(dailyRecord(f)||localPackage(f)||labelRecord(f)||(!isCatalogClaim(f)&&!String(f.id||'').startsWith('usda-')&&f.source!=='Open Food Facts'&&f.source!=='estimate')));
    const order=Object.keys(dailyRecords);const rank=f=>dailyRecord(f)?order.indexOf(f.id):(localPackage(f)||labelRecord(f))?order.length:order.length+1;
    return rows.slice().sort((a,b)=>rank(a)-rank(b)||dailyLabel(a).localeCompare(dailyLabel(b),'tr'));
  }
  function dailyLabel(f){return dailyRecord(f)?.title||(localPackage(f)?localPackageNames[packageId(f)]:String(f?.id||'').startsWith('usda-')?'Eski kaynak kaydı ('+f.id.slice(5)+')':label(f));}
  function dailyCategory(f){return dailyRecord(f)?.category||(localPackage(f)?'Paketli market ürünleri':String(f?.id||'').startsWith('usda-')?'Eski kaynak kaydı':f.category||'Kişisel kayıt');}
  function dailyPortions(f){const verified=labelRecord(f);if(f?.basis==='per_100ml')return verified&&!root.KaloriFoodQuality?.blocksAmount?.(f)?verified.portions.filter(p=>Number.isFinite(p.milliliters)&&p.milliliters>=0.1&&p.milliliters<=10000&&p.grams===undefined).map(p=>({...p})):[];if(isCatalogClaim(f))return verified?verified.portions.map(p=>({...p})):[];const d=dailyRecord(f);return d?d.portions.filter(p=>Array.isArray(f.portions)&&f.portions.some(x=>x.label===p.sourceLabel&&x.grams===p.grams)).map(p=>({...p})):packagePortions(f);}
  // A net package quantity is a selectable measurement, not a suggested serving.
  function isPackageMeasure(p){
    const key=String(p?.sourceLabel||'');
    return key.startsWith('package:')||/^label:\d+:(?:whole|half)$/.test(key)||
      (key.startsWith('verified-measure:')&&/\b(?:paket|kutu|kavanoz|ambalaj)\b/.test(normalize(p.label)));
  }
  function defaultDailyPortion(f){return dailyPortions(f).find(p=>!isPackageMeasure(p))||null;}
  function dailyAmount(f,sourceLabel,count){const p=dailyPortions(f).find(x=>x.sourceLabel===sourceLabel);const n=Number(count);if(!p||!Number.isFinite(n)||n<=0||n>1000)return null;const amount=f.basis==='per_100ml'?p.milliliters:p.grams;const g=Math.round(amount*n*100)/100;return g>=0.1&&g<=10000?g:null;}
  function dailySearch(foods,query,limit=30){
    const q=foodQuery(query);if(!q)return dailyFoods(foods).slice(0,limit);
    // Exact category phrases only: never intercept an ordinary ingredient search such as süt.
    const categoryQuery=({'kahvalti':'kahvaltilik','kahvaltilik':'kahvaltilik','meyve':'meyve','sebze':'sebze','yemek':'yemek','kuruyemis':'kuruyemis','tatli':'tatli','icecek':'icecek','sut urunleri':'sut urunleri','temel gida':'temel gida','market urunleri':'paketli market urunleri','paketli market urunleri':'paketli market urunleri'})[q];
    if(typeof categoryQuery==='string')return dailyFoods(foods).filter(f=>normalize(dailyCategory(f))===categoryQuery).slice(0,limit);
    const words=q.split(' ');const rows=dailyFoods(foods).map((food,i)=>{const title=normalize(dailyLabel(food));const full=title+' '+normalize(food.barcode||'');const exact=title===q;const hit=words.every(w=>full.split(' ').some(t=>t===w||(w.length>=3&&t.startsWith(w))));return {food,i,score:exact?0:hit?1:99};});
    return rows.filter(x=>x.score<99).sort((a,b)=>a.score-b.score||a.i-b.i).slice(0,limit).map(x=>x.food);
  }
  function dailyJournalLabel(entry){const id=String(entry?.foodId||'');const r=dailyRecords[id];if(r&&entry.food===r.name&&/^USDA /.test(entry.source||''))return r.title;if(id.startsWith('usda-'))return sourcedTurkishNames[entry.food]||'Eski kaynak kaydı ('+id.slice(5)+')';if(entry.source==='Open Food Facts'){const key=id.replace(/^user-/,'');const p=localPackageRecords[key];return p&&entry.food.startsWith(p.name)?localPackageNames[key]:'Eski paketli ürün kaydı';}return String(entry?.food||'');}
  const api=Object.freeze({normalize,label,displayLabel,displayJournalEntry,foodQuery,search,dailyFoods,dailyLabel,dailyCategory,dailyPortions,isPackageMeasure,defaultDailyPortion,dailyAmount,dailySearch,dailyJournalLabel,isReviewedPackage:localPackage});
  root.KaloriFoodSearch=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(globalThis);
