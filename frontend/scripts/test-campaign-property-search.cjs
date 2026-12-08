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
 const Admin=compile('components/admin/ScheduledDiscounts.js').default;
 const properties=Array.from({length:240},(_,i)=>({property_id:`p${i+1}`,title:`Property ${i+1}`,city:i===239?'Nashik':'Pune'}));
 const root=createRoot(document.getElementById('root'));
 await act(async()=>root.render(React.createElement(Admin,{properties})));
 await click('Edit campaign');
 const search=document.querySelector('input[type="search"]');assert(search);
 assert.equal(document.querySelectorAll('fieldset input').length,240);
 await fill(search,' NASHIK ');
 assert.equal(document.querySelectorAll('fieldset input').length,1);
 assert(document.querySelector('fieldset').textContent.includes('Property 240'));
 await act(async()=>document.querySelector('fieldset input').click());
 await fill(search,'no-such-property');
 assert(document.body.textContent.includes('No properties match your search.'));
 assert(document.querySelector('legend').textContent.includes('(2)'));
 await fill(search,'p240');assert(document.querySelector('fieldset input').checked);
 await fill(search,'');
 assert.equal([...document.querySelectorAll('fieldset input')].filter(i=>i.checked).length,2);
 await click('Update campaign');
 assert.deepEqual(saved.data.property_ids,['p1','p240']);
 assert.equal(saved.data.discount_percent,20);
 assert.equal(saved.data.start_date,'2026-12-01');
 await act(async()=>root.unmount());
 console.log('PASS: 240 properties, name/city/ID search, hidden selections preserved, campaign save payload unchanged.');
})().catch(e=>{console.error(e);process.exitCode=1;});
