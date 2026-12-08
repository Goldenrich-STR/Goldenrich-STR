const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module');
const {JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://uat.x-space360.in'});
global.window=dom.window;global.document=dom.window.document;global.sessionStorage=dom.window.sessionStorage;Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{createRoot}=require('react-dom/client');const act=React.act||require('react-dom/test-utils').act;
const file=path.resolve(__dirname,'../src/components/CampaignOfferStrip.js');
let current=[{campaign_id:'configured-offer',name:'Configured Campaign Name',start_date:'2099-12-01',end_date:'2099-12-31',discount_percent:23,properties:[{property_id:'p1'}]}];
const api={publicList:async()=>current};
const code=require('@babel/core').transformSync(fs.readFileSync(file,'utf8'),{babelrc:false,configFile:false,presets:[require.resolve('@babel/preset-react')],plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;
const m=new Module(file,module);m.paths=module.paths;m.require=n=>n==='./CampaignOfferStrip.css'?{}:n==='../services/campaignAPI'?{campaignAPI:api}:n==='./CampaignOfferPopup'?{offerDates:c=>c.start_date+' – '+c.end_date}:n==='react-router-dom'?{Link:({to,children,...props})=>React.createElement('a',{href:to,...props},children)}:require(n);m._compile(code,file);
const {default:Strip,useCampaignOffer,selectCampaignOffer}=m.exports;
(async()=>{
 const c=current[0];assert.equal(selectCampaignOffer([c],Date.parse('2099-12-31T18:29:59Z')).campaign_id,c.campaign_id);assert.equal(selectCampaignOffer([c],Date.parse('2099-12-31T18:30:00Z')),null);
 assert.equal(selectCampaignOffer([{...c,enabled:false}]),null);assert.equal(selectCampaignOffer([{...c,properties:[]}]),null);
 sessionStorage.setItem('offer:'+JSON.stringify(c),'seen');
 function Harness(){return React.createElement(Strip,{campaign:useCampaignOffer()});}
 const root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(Harness)));
 assert(document.body.textContent.includes(c.name));assert(document.body.textContent.includes('23% OFF'));assert(document.body.textContent.includes(c.start_date));assert(document.body.textContent.includes(c.end_date));assert.equal(document.querySelector('a').getAttribute('href'),'/offers/configured-offer');assert.equal(document.querySelectorAll('button').length,0);
 current=[{...c,name:'Edited offer',discount_percent:17}];await act(async()=>window.dispatchEvent(new window.Event('focus')));assert(document.body.textContent.includes('Edited offer'));assert(document.body.textContent.includes('17% OFF'));
 current=[];await act(async()=>window.dispatchEvent(new window.Event('focus')));assert.equal(document.querySelector('aside'),null);
 await act(async()=>root.unmount());
 let finish;api.peekPublicList=()=>[c];api.publicList=()=>new Promise(resolve=>{finish=resolve;});
 const warmRoot=createRoot(document.getElementById('root'));await act(async()=>warmRoot.render(React.createElement(Harness)));
 assert(document.body.textContent.includes(c.name),'Known fresh campaign must render without waiting for a second request');
 await act(async()=>{finish([]);await Promise.resolve();});assert.equal(document.querySelector('aside'),null);
 await act(async()=>warmRoot.unmount());dom.window.close();console.log('Campaign strip passed: configured name/dates/discount/link, remains after popup dismissal, refreshes edits, hides disabled/expired/empty offers.');
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close();});
