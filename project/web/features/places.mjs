import { categories } from '../../shared/categories.mjs';
import { s } from '../state.mjs';
import { $, esc, action } from '../ui/dom.mjs';
import { icon } from '../ui/icons.mjs';
import { openDialog } from '../ui/dialogs.mjs';
import { planSourceLink } from '../../shared/sources.mjs';
const mapSettings = {
  tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
  ...globalThis.__RYADOM_MAP_CONFIG__,
};
const defaultCenter=[55.7558,37.6173];
let pickerMap, pickerMarker, viewerMap, viewerMarker, selectedLocation=null, locateGeneration=0, pickerNeedsReset=true;
const coordinates=point=>`${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
function mapMarker(point,draggable=false){return L.marker([point.lat,point.lng],{draggable,autoPan:draggable,keyboard:true,title:draggable?'Выбранное место. Перетащите маркер для уточнения.':'Сохранённое место',icon:L.divIcon({className:'map-pin',html:icon('places',36),iconSize:[36,44],iconAnchor:[18,36]})});}
function createMap(id,errorSelector,center,zoom){
  try{
    if(!globalThis.L)throw new Error('Leaflet unavailable');
    const map=L.map(id,{scrollWheelZoom:false,worldCopyJump:true}).setView(center,zoom);
    L.tileLayer(mapSettings.tiles,{attribution:mapSettings.attribution,maxZoom:19}).on('tileerror',()=>{
      $(errorSelector).textContent='Карта не загрузилась. Проверьте интернет. Координаты места по-прежнему доступны.';$(errorSelector).hidden=false;
    }).on('tileload',()=>{$(errorSelector).hidden=true;}).addTo(map);
    return map;
  }catch{
    $(errorSelector).textContent='Не удалось открыть карту. Можно указать координаты вручную или открыть сохранённое место в OpenStreetMap.';$(errorSelector).hidden=false;return null;
  }
}
export function initPicker(){
  if(!$('#add-modal').open||s.formCategory!=='places')return;
  if(!pickerMap){
    pickerMap=createMap('location-map','#map-error',defaultCenter,11);
    pickerMap?.on('click',e=>{if(!s.writes)selectLocation(e.latlng);});
  }
  if(pickerMap&&pickerNeedsReset){pickerMap.setView(selectedLocation?[selectedLocation.lat,selectedLocation.lng]:defaultCenter,selectedLocation?15:11);pickerNeedsReset=false;}
  if(pickerMap&&selectedLocation&&!pickerMarker){pickerMarker=mapMarker(selectedLocation,true).addTo(pickerMap);pickerMarker.on('dragend',()=>selectLocation(pickerMarker.getLatLng()));}
  pickerMap?.invalidateSize();
  $('[data-action="map-center"]').disabled=!pickerMap;
}
export function resetLocation(){
  locateGeneration++;selectedLocation=null;
  if(pickerMarker){pickerMarker.remove();pickerMarker=null;}
  pickerNeedsReset=true;
  $('#location-summary').textContent='Место ещё не выбрано';$('[data-action="clear-location"]').hidden=true;
  $('#place-lat').value='';$('#place-lng').value='';$('#place-label').value='';
  $('#map-error').hidden=true;$('#location-picker details').open=false;
  const locate=$('[data-action="locate"]');locate.disabled=false;locate.innerHTML=icon('locate',16)+'<span>Где я</span>';
  if($('#add-modal').open&&s.formCategory==='places')initPicker();
  window.dispatchEvent(new Event('ryadom-location-change'));
}
export function selectLocation(point,pan=false,fromCatalog=false){
  if(s.writes)return;
  const lat=Number(point.lat),lng=((Number(point.lng)+180)%360+360)%360-180;
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat > 90)return;
  selectedLocation={lat:Number(lat.toFixed(6)),lng:Number(lng.toFixed(6))};
  if(pickerMap){
    if(pickerMarker)pickerMarker.setLatLng(selectedLocation);
    else{pickerMarker=mapMarker(selectedLocation,true).addTo(pickerMap);pickerMarker.on('dragend',()=>selectLocation(pickerMarker.getLatLng()));}
    if(pan)pickerMap.setView([lat,lng],Math.max(pickerMap.getZoom(),15));
  }
  $('#location-summary').textContent=`Выбрано: ${coordinates(selectedLocation)}`;
  $('[data-action="clear-location"]').hidden=false;
  $('#place-lat').value=selectedLocation.lat;$('#place-lng').value=selectedLocation.lng;
  if(!fromCatalog){$('#place-label').value='';window.dispatchEvent(new Event('ryadom-location-change'));}
}
export function selectCatalogPlace(item){
  if(!item.location)return;
  locateGeneration++;
  const locateButton=$('[data-action="locate"]');locateButton.disabled=false;locateButton.innerHTML=icon('locate',16)+'<span>Где я</span>';
  selectLocation(item.location,true,true);
  $('#place-label').value=item.location.label||'';
  $('#location-summary').textContent=`${item.title} · ${coordinates(selectedLocation)}`;
}
export function searchCenter(){const point=pickerMap?.getCenter();return point?{lat:point.lat,lng:point.lng}:undefined;}
export function setCoordinates(){
  const latInput=$('#place-lat'),lngInput=$('#place-lng');
  if(!latInput.value||!lngInput.value||!latInput.checkValidity()||!lngInput.checkValidity()){
    $('#map-error').textContent='Введите широту от −90 до 90 и долготу от −180 до 180.';$('#map-error').hidden=false;return;
  }
  $('#map-error').hidden=true;selectLocation({lat:latInput.valueAsNumber,lng:lngInput.valueAsNumber},true);
}
export function locate(){
  if(!navigator.geolocation){$('#map-error').textContent='Браузер не поддерживает геолокацию. Выберите точку на карте.';$('#map-error').hidden=false;return;}
  const generation=++locateGeneration,button=$('[data-action="locate"]');button.disabled=true;button.innerHTML=icon('loader',16,'spinning')+'<span>Ищем…</span>';
  navigator.geolocation.getCurrentPosition(position=>{
    if(generation!==locateGeneration)return;
    button.disabled=false;button.innerHTML=icon('locate',16)+'<span>Где я</span>';
    if($('#add-modal').open&&s.formCategory==='places'&&!s.writes){$('#map-error').hidden=true;selectLocation({lat:position.coords.latitude,lng:position.coords.longitude},true);}
  },error=>{
    if(generation!==locateGeneration)return;
    button.disabled=false;button.innerHTML=icon('locate',16)+'<span>Где я</span>';
    $('#map-error').textContent=error.code===1?'Доступ к местоположению закрыт. Выберите точку на карте или укажите координаты.':'Не удалось определить местоположение. Выберите точку на карте.';$('#map-error').hidden=false;
  },{enableHighAccuracy:false,timeout:10000,maximumAge:60000});
}
export function showPlace(id){
  const plan=s.plans.find(p=>p.id===id);if(!plan?.location)return;
  const point=plan.location;
  $('#place-title').textContent=plan.title;$('#place-description').textContent=[point.label,coordinates(point)].filter(Boolean).join(' · ');
  const link=planSourceLink(plan);$('#open-map').href=link.url;$('#open-map').innerHTML=icon('external',16)+`Открыть в ${esc(link.label)}`;
  $('#place-map-error').hidden=true;openDialog('#place-modal');
  requestAnimationFrame(()=>{
    if(!viewerMap)viewerMap=createMap('place-map','#place-map-error',[point.lat,point.lng],16);
    if(!viewerMap)return;
    viewerMap.invalidateSize();viewerMap.setView([point.lat,point.lng],16);
    viewerMarker?.remove();viewerMarker=mapMarker(point).addTo(viewerMap);
  });
}

export function pickMapCenter(){if(pickerMap)selectLocation(pickerMap.getCenter());}
export function currentLocation(){return selectedLocation;}
export function cancelLocate(){locateGeneration++;}
