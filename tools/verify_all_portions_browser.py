#!/usr/bin/env python3
"""Real Chromium DOM and saved journal regression for each measured daily food.
In-memory web loading, mocked storage/network, no SW or native device acceptance.
Use --start/--end to replay disjoint batches with independent journal fixtures.
"""
from pathlib import Path
import argparse, json, shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
exec((ROOT/'tools/verify_touch_targets_browser.py').read_text().split('with sync_playwright() as p:')[0])
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--start',type=int,default=0);parser.add_argument('--end',type=int,default=427)
args=parser.parse_args()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    page=b.new_page(viewport={'width':360,'height':740},has_touch=True,is_mobile=True,service_workers='block');errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)));load(page,'meal-builder.html')
    result=page.evaluate('''([start,end])=>{
      const $=id=>document.getElementById(id), fire=(e,t)=>e.dispatchEvent(new Event(t,{bubbles:true}));
      const check=(x,m)=>{if(!x)throw Error(m)};
      const s=KaloriFoodSearch,q=KaloriFoodQuality;
      const all=s.dailyFoods([...KaloriFoodCatalog.foods,...q.activePackaged(KaloriPackagedFoods),...KaloriUSDAFoods.foods]);
      const rows=all.filter(f=>s.dailyPortions(f).length);check(rows.length===427,'measured catalog count '+rows.length);
      const historical={id:'historical-pinar',day:'2026-12-01',food:'Pinar Süt 1 lt',foodId:'off-8690565100530',portion:'100 g',kcal:64,protein:3.3,fat:3.5,carbs:4.8,source:'Open Food Facts'};
      KaloriJournal.write(localStorage,{entries:[historical],water:{}});
      const old=JSON.stringify(KaloriJournal.read(localStorage).entries[0]), expected=[];
      for(const f of rows.slice(start,end)){
        let found=false;const id=f.id;
        for(const query of new Set([s.dailyLabel(f),f.name,s.dailyCategory(f)])){
          $('foodSearch').value=query;fire($('foodSearch'),'input');
          for(let i=0;i<20;i++){
            if([...$('food').options].some(o=>o.value===id)){found=true;break;}
            if($('mealSearchNext').disabled)break;$('mealSearchNext').click();
          }
          if(found)break;
        }
        check(found,'not reachable: '+id+' '+s.dailyLabel(f));
        $('food').value=id;fire($('food'),'change');
        const portions=s.dailyPortions(f), defaultPortion=s.defaultDailyPortion(f), chosen=defaultPortion||portions[0];
        if(!defaultPortion)check($('grams').value===''&&$('portionPreset').value==='',id+' package auto-selected');
        $('portionPreset').value=chosen.sourceLabel;fire($('portionPreset'),'change');
        const unit=f.basis==='per_100ml'?'ml':'g', amount=unit==='ml'?chosen.milliliters:chosen.grams;
        check(Number($('grams').value)===amount,id+' amount '+$('grams').value+' expected '+amount);
        check($('amountLabel').textContent.includes(unit==='ml'?'ml':'gram'),id+' amount label');
        check(!q.blocksAmount(f),id+' amount blocked');
        const values=Object.fromEntries(['kcal','protein','fat','carbs'].map(k=>[k,typeof f[k]==='number'&&Number.isFinite(f[k])?Number((f[k]*amount/100).toFixed(2)):null]));
        $('add').click();check($('items').querySelectorAll('.row').length===expected.length+1,id+' add failed');
        expected.push({id,amount,unit,source:f.source,sourceVersion:f.sourceVersion,values});
      }
      $('save').click();const saved=KaloriJournal.read(localStorage).entries;
      check(saved.length===expected.length+1,'saved count '+saved.length+' expected '+(expected.length+1));
      check(JSON.stringify(saved[0])===old,'historical snapshot changed');
      expected.forEach((e,i)=>{const r=saved[i+1];check(r.foodId===e.id&&r.source===e.source,e.id+' source');
        for(const [k,v] of Object.entries(e.values))check(r[k]===v,e.id+' '+k+' '+r[k]+' expected '+v);
        if(e.unit==='ml')check(r.measuredVolumeMl===e.amount&&r.nutritionBasis==='per_100ml',e.id+' ml metadata');
        if(e.sourceVersion)check(r.sourceVersion===e.sourceVersion,e.id+' source version');
      });return {start,end,measured:rows.length,count:expected.length,ids:expected.map(e=>e.id),oldSnapshotUnchanged:true};
    }''',[args.start,args.end]);assert not errors,errors
    print(json.dumps(result,ensure_ascii=False),flush=True);b.close()
