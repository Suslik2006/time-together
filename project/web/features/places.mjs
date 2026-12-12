import { s } from '../state.mjs';
import { $, esc } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { openDialog } from '../ui/dialogs.mjs';
import { planSourceLink, yandexMapUrl } from '../../shared/sources.mjs';
const defaultCenter={lat:55.7558,lng:37.6173};
let selectedLocation=null, locateGeneration=0;
const coordinates=point=>`${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
function showMap(selector,errorSelector,point,mark=true){
  const container=$(selector),url=yandexMapUrl(point,{embed:true,mark});
  let frame=container.querySelector('iframe');
  if(frame?.src===url)return;
  if(!frame){
    frame=document.createElement('iframe');
    frame.className='map-frame';frame.title=selector==='#location-map'?'Яндекс Карты — выбранное место':'Яндекс Карты — сохранённое место';
    frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.addEventListener('error',()=>{$(errorSelector).textContent='Карта не загрузилась. Откройте Яндекс Карты по ссылке или укажите координаты вручную.';$(errorSelector).hidden=false;});
    container.replaceChildren(frame);
  }
  $(errorSelector).hidden=true;frame.src=url;
}
export function initPicker(){
  if(!$('#add-modal').open||s.formCategory!=='places')return;
  showMap('#location-map','#map-error',selectedLocation||defaultCenter,!!selectedLocation);
}
export function resetLocation(){
  locateGeneration++;selectedLocation=null;
  $('#location-summary').textContent='Место ещё не выбрано';$('[data-action="clear-location"]').hidden=true;
  $('#place-lat').value='';$('#place-lng').value='';$('#place-label').value='';
  $('#map-error').hidden=true;
  const locate=$('[data-action="locate"]');locate.disabled=false;locate.innerHTML=icon('locate',16)+'<span>Где я</span>';
  if($('#add-modal').open&&s.formCategory==='places')initPicker();
  window.dispatchEvent(new Event('ryadom-location-change'));
}
export function selectLocation(point,fromCatalog=false){
  if(s.writes)return;
  const lat=Number(point.lat),lng=((Number(point.lng)+180)%360+360)%360-180;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat > 90)return;
  selectedLocation={lat:Number(lat.toFixed(6)),lng:Number(lng.toFixed(6))};
  initPicker();
  $('#location-summary').textContent=`Выбрано: ${coordinates(selectedLocation)}`;
  $('[data-action="clear-location"]').hidden=false;
  $('#place-lat').value=selectedLocation.lat;$('#place-lng').value=selectedLocation.lng;
  if(!fromCatalog){$('#place-label').value='';window.dispatchEvent(new Event('ryadom-location-change'));}
}
export function selectCatalogPlace(item){
  if(!item.location)return;
  locateGeneration++;
  const locateButton=$('[data-action="locate"]');locateButton.disabled=false;locateButton.innerHTML=icon('locate',16)+'<span>Где я</span>';
  selectLocation(item.location,true);
  $('#place-label').value=item.location.label||'';
  $('#location-summary').textContent=`${item.title} · ${coordinates(selectedLocation)}`;
}
export function searchCenter(){return selectedLocation||undefined;}
export function setCoordinates(){
  const latInput=$('#place-lat'),lngInput=$('#place-lng');
  if(!latInput.value||!lngInput.value||!latInput.checkValidity()||!lngInput.checkValidity()){
    $('#map-error').textContent='Введите широту от −90 до 90 и долготу от −180 до 180.';$('#map-error').hidden=false;return;
  }
  $('#map-error').hidden=true;selectLocation({lat:latInput.valueAsNumber,lng:lngInput.valueAsNumber});
}
export function locate(){
  if(!navigator.geolocation){$('#map-error').textContent='Браузер не поддерживает геолокацию. Укажите координаты вручную.';$('#map-error').hidden=false;return;}
  const generation=++locateGeneration,button=$('[data-action="locate"]');button.disabled=true;button.innerHTML=icon('loader',16,'spinning')+'<span>Ищем…</span>';
  navigator.geolocation.getCurrentPosition(position=>{
    if(generation!==locateGeneration)return;
    button.disabled=false;button.innerHTML=icon('locate',16)+'<span>Где я</span>';
    if($('#add-modal').open&&s.formCategory==='places'&&!s.writes){$('#map-error').hidden=true;selectLocation({lat:position.coords.latitude,lng:position.coords.longitude});}
  },error=>{
    if(generation!==locateGeneration)return;
    button.disabled=false;button.innerHTML=icon('locate',16)+'<span>Где я</span>';
    $('#map-error').textContent=error.code===1?'Доступ к местоположению закрыт. Укажите координаты вручную.':'Не удалось определить местоположение. Укажите координаты вручную.';$('#map-error').hidden=false;
  },{enableHighAccuracy:false,timeout:10000,maximumAge:60000});
}
export function showPlace(id){
  const plan=s.plans.find(p=>p.id===id);if(!plan?.location)return;
  const point=plan.location;
  $('#place-title').textContent=plan.title;$('#place-description').textContent=[point.label,coordinates(point)].filter(Boolean).join(' · ');
  const link=planSourceLink(plan);$('#open-map').href=link.url;$('#open-map').innerHTML=icon('external',16)+`Открыть в ${esc(link.label)}`;
  $('#place-map-error').hidden=true;openDialog('#place-modal');
  showMap('#place-map','#place-map-error',point);
}

export function currentLocation(){return selectedLocation;}
export function cancelLocate(){locateGeneration++;}
