const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module');
const {JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://uat.x-space360.in'});
global.window=dom.window;global.document=dom.window.document;global.sessionStorage=dom.window.sessionStorage;Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react'),{createRoot}=require('react-dom/client');const act=React.act||require('react-dom/test-utils').act;
const campaign={campaign_id:'group1',name:'Configured Winter Offer',start_date:'2026-12-01',end_date:'2026-12-31',discount_percent:20,property_ids:['p1'],enabled:true,terms:'Configured terms only.',properties:[{property_id:'p1',title:'Only eligible property',images:[],city:'Nashik'}]};
let saved;
const api={list:async()=>[campaign],publicList:async()=>[campaign],save:async(id,data)=>{saved={id,data};return {data};}};
function compile(rel,extra={}){const file=path.resolve(__dirname,'../src/'+rel);const code=require('@babel/core').transformSync(fs.readFileSync(file,'utf8'),{babelrc:false,configFile:false,presets:[require.resolve('@babel/preset-react')],plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;const m=new Module(file,module);m.paths=module.paths;m.require=n=>extra[n] || (n.endsWith('/campaignAPI')?{campaignAPI:api}:n.endsWith('/services/api')?{getImageUrl:v=>v,PROPERTY_IMAGE_PLACEHOLDER:'/placeholder'}:n==='react-router-dom'?{Link:({to,children,...props})=>React.createElement('a',{href:to,...props},children),useParams:()=>({campaignId:'group1'})}:require(n));m._compile(code,file);return m.exports;}
async function click(text){const b=[...document.querySelectorAll('button')].find(b=>b.textContent===text);assert(b,text);await act(async()=>b.click());}
async function fill(el,value){await act(async()=>{const proto=el.tagName==='TEXTAREA'?window.HTMLTextAreaElement.prototype:window.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(el,value);el.dispatchEvent(new window.Event('input',{bubbles:true}));el.dispatchEvent(new window.Event('change',{bubbles:true}));});}
(async()=>{
 const Admin=compile('components/admin/ScheduledDiscounts.js').default;let root=createRoot(document.getElementById('root'));
 await act(async()=>root.render(React.createElement(Admin,{properties:[{property_id:'p1',title:'First'},{property_id:'p2',title:'Second'}]})));
 await click('Edit campaign');assert.equal(document.querySelector('input').value,campaign.name);
 const checks=[...document.querySelectorAll('fieldset input')];await act(async()=>checks[1].click());
 await fill(document.querySelector('input[type="number"]'),'25');
 await act(async()=>document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(saved.id,'group1');assert.deepEqual(saved.data.property_ids,['p1','p2']);assert.equal(saved.data.discount_percent,25);
 // Creating a new group with the existing date range must never call save.
 saved=null;const inputs=[...document.querySelectorAll('form input')];
 await fill(inputs[0],'Another');await fill(inputs[1],'10');await fill(inputs[2],'2026-12-02');await fill(inputs[3],'2026-12-15');await fill(document.querySelector('textarea'),'Terms');
 await act(async()=>document.querySelector('fieldset input').click());await act(async()=>document.querySelector('form').dispatchEvent(new window.Event('submit',{bubbles:true,cancelable:true})));
 assert.equal(saved,null);assert(document.body.textContent.includes('group already exists'));
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));
 const Popup=compile('components/CampaignOfferPopup.js',{'./CampaignOfferPopup.css':{},'./ChristmasTheme':{isChristmasSeason:()=>false,SnowFall:()=>null}});await act(async()=>root.render(React.createElement(Popup.default)));
 assert(document.body.textContent.includes(campaign.name));assert(document.body.textContent.includes('20% OFF'));assert(!document.body.textContent.includes('new guests'));
 const termsLink=[...document.querySelectorAll('a')].find(a=>a.textContent==='Terms & conditions');assert.equal(termsLink.getAttribute('href'),'/offers/group1/terms');assert(document.body.textContent.includes('Event Dates'));assert(!document.body.textContent.includes('Stay / event dates'));assert(document.querySelector('img'));assert(!document.querySelector('svg'));
 const explore=[...document.querySelectorAll('a')].find(a=>a.textContent==='Explore properties');assert.equal(explore.getAttribute('href'),'/offers/group1');
 assert(document.querySelector('[aria-modal="true"]'));
 await act(async()=>document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape',bubbles:true})));assert(!document.querySelector('[role="dialog"]'));
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));
 const Page=compile('pages/CampaignProperties.js',{'./CampaignProperties.css':{},'../components/CampaignOfferPopup':Popup,'../services/api':{getImageUrl:()=>'',PROPERTY_IMAGE_PLACEHOLDER:'/placeholder'}}).default;
 await act(async()=>root.render(React.createElement(Page)));assert(document.body.textContent.includes('Only eligible property'));assert.equal(document.querySelectorAll('img').length,1);assert.equal(document.querySelector('h1').textContent,campaign.name);assert(document.querySelector('h1').className.includes('text-[#24483d]'));assert(document.body.textContent.includes('Select qualifying event dates'));assert(!document.body.textContent.includes('stay/event'));assert.equal([...document.querySelectorAll('a')].find(a=>a.textContent.startsWith('Offer terms & conditions')).getAttribute('href'),'/offers/group1/terms');assert([...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='/property/p1'));
 await act(async()=>root.unmount());root=createRoot(document.getElementById('root'));
 const Terms=compile('pages/CampaignTerms.js',{'../components/CampaignOfferPopup':Popup}).default;await act(async()=>root.render(React.createElement(Terms)));assert(document.querySelector('h1').textContent===campaign.name);assert(document.body.textContent.includes(campaign.terms));assert(document.body.textContent.includes('Event Dates'));
 await act(async()=>root.unmount());dom.window.close();console.log('Campaign UI passed: group editing, added member, overlap blocked, configured popup and terms, Escape, explore URL and eligible-property page.');
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close();});
