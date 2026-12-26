// Une la web de Ocuplena con las funciones propias del teléfono.
(function(){if(window.top!==window||window.__ocuP)return;window.__ocuP=1;
var IOS=!!(window.webkit&&webkit.messageHandlers&&webkit.messageHandlers.ocu),AND=window.ocuNativa;
if(IOS)window.ocuNativa={ios:true};
function manda(o){if(IOS)return webkit.messageHandlers.ocu.postMessage(o);if(AND&&AND.guarda)AND.guarda(o.nombre,o.tipo,o.datos)}
// Recordatorios de las citas: los programa el teléfono y funcionan sin conexión. «pide» solo vale 1 cuando la persona pulsa el botón
var espera=[];window.__ocuR=function(v){var f=espera.shift();if(f)f(!!v)};
if(IOS||(AND&&AND.recuerda))window.ocuRecuerda=function(l,pide){var t=JSON.stringify(l||[]);if(IOS)return webkit.messageHandlers.ocu.postMessage({que:'recuerda',lista:t,pide:!!pide}).then(function(v){return !!v});
return new Promise(function(f){espera.push(f);AND.recuerda(t,!!pide)})};
// Los archivos (la cita para el calendario, los listados) los recoge la aplicación
var cl=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){var a=this;if(!a.download||a.href.indexOf('blob:')!==0)return cl.call(a);
fetch(a.href).then(function(r){return r.blob()}).then(function(b){var l=new FileReader();l.onload=function(){manda({que:'archivo',nombre:a.download,tipo:b.type||'application/octet-stream',datos:String(l.result).split(',')[1]||''})};l.readAsDataURL(b)})};
// El iPhone no lee códigos QR desde la web: lo hace la aplicación
if(IOS&&!('BarcodeDetector' in window)){window.BarcodeDetector=function(){};window.BarcodeDetector.prototype.detect=function(v){
var w=v.videoWidth,h=v.videoHeight;if(!w)return Promise.resolve([]);var k=Math.min(1,900/Math.max(w,h)),c=document.createElement('canvas');c.width=w*k;c.height=h*k;c.getContext('2d').drawImage(v,0,0,c.width,c.height);
return webkit.messageHandlers.ocu.postMessage({que:'qr',datos:c.toDataURL('image/jpeg',.7).split(',')[1]}).then(function(t){return t?[{rawValue:t}]:[]})}}
window.dispatchEvent(new Event('ocupuente'));
})();
