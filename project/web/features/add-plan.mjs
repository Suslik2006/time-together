import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { installCatalogAutocomplete } from './catalog.mjs';
import { initPicker, resetLocation, selectLocation, currentLocation, searchCenter, selectCatalogPlace } from './places.mjs';
import { openDialog, closeDialog, notify } from '../ui/dialogs.mjs';
import { render } from './collection.mjs';
import { request } from '../services/plans.mjs';
const keys=Object.keys(categories);
let autocomplete;
export function initializeAddPlan(){autocomplete=installCatalogAutocomplete({input:$('#plan-title'),list:$('#catalog-list'),status:$('#catalog-status'),preview:$('#catalog-preview'),imageInput:$('#plan-image'),getCategory:()=>s.formCategory,links:$('#catalog-links'),getCenter:()=>s.formCategory==='places'?searchCenter():undefined,onSelect:item=>{if(item.category==='places')selectCatalogPlace(item);},onClear:item=>{if(item.category==='places')resetLocation();}});
window.addEventListener('ryadom-location-change',()=>{if(s.formCategory==='places')autocomplete.invalidate();});
$('#add-form').addEventListener('submit',async e=>{
  e.preventDefault();if(s.writes)return;const form=new FormData(e.target);const title=String(form.get('title')||'').trim();const image=String(form.get('image')||'').trim();const error=$('#form-error');
  if(!title||image&&!/^https?:\/\//i.test(image)){error.textContent=!title?'Дайте вашему плану название.':'Используйте ссылку с https:// или http://';error.hidden=false;return;}
  if(s.formCategory==='places'){
    if($('#place-lat').value||$('#place-lng').value){
      if(!$('#place-lat').value||!$('#place-lng').value||!$('#place-lat').checkValidity()||!$('#place-lng').checkValidity()){
        error.textContent='Укажите обе координаты: широту от −90 до 90 и долготу от −180 до 180.';error.hidden=false;return;
      }
      const point={lat:$('#place-lat').valueAsNumber,lng:$('#place-lng').valueAsNumber};
      if(point.lat!==currentLocation()?.lat||point.lng!==currentLocation()?.lng)selectLocation(point);
    }
    if($('#place-label').value.trim()&&!currentLocation()){error.textContent='Выберите точку на карте или укажите координаты для этого адреса.';error.hidden=false;return;}
  }
  s.writes++;s.generation++;error.hidden=true;$('#add-form fieldset').disabled=true;$('#save-plan').innerHTML=icon('loader',18,'spinning')+'Сохраняем…';
  const location=s.formCategory==='places'&&currentLocation()?{...currentLocation(),label:$('#place-label').value.trim()}:null;
  try{const data=await request('POST',{title,category:s.formCategory,note:String(form.get('note')||'').trim(),image,location,reference:autocomplete.reference,author:autocomplete.author});s.plans.unshift(data.plan);s.status='all';s.category='all';s.query='';s.sort='newest';$('#search').value='';$('#sort').value='newest';closeDialog('#add-modal');notify('Ещё один повод побыть вместе. План добавлен!');}
  catch(e){error.textContent=e.message;error.hidden=false;}
  finally{s.writes--;s.generation++;$('#add-form fieldset').disabled=false;$('#save-plan').innerHTML=icon('plus',18)+'Добавить план';render();}
});
}
export function formCategories(){
  $('#form-categories').innerHTML=keys.map(k=>`<button type="button" data-action="form-category" data-category="${k}" class="${s.formCategory===k?'selected':''}" aria-pressed="${s.formCategory===k}">${icon(k,21)}${categories[k].label}</button>`).join('');$('#plan-title').placeholder=categories[s.formCategory].hint;
  const places=s.formCategory==='places';$('#location-picker').hidden=!places;$('#add-modal').classList.toggle('has-map',places);
  $('#location-picker').querySelectorAll('input').forEach(input=>input.disabled=!places);
  if(places&&$('#add-modal').open)requestAnimationFrame(initPicker);
}
export function openAdd(){s.formCategory=s.category==='all'?'games':s.category;$('#add-form').reset();autocomplete.reset();$('#add-form .custom-cover').open=false;resetLocation();$('#form-error').hidden=true;formCategories();openDialog('#add-modal');if(s.formCategory==='places')requestAnimationFrame(initPicker);$('#plan-title').focus();}


export function changeFormCategory(category){if(s.formCategory!==category){s.formCategory=category;autocomplete.changeCategory();resetLocation();formCategories();}}
export function closeAutocomplete(){autocomplete.close();}
