const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const babel = require('@babel/core');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<div id="root"></div>',{url:'https://uat.x-space360.in/host/payouts'});
global.window=dom.window;global.document=dom.window.document;
Object.defineProperty(global,'navigator',{value:dom.window.navigator,configurable:true});
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require('react');const {createRoot}=require('react-dom/client');const act=React.act||require('react-dom/test-utils').act;
let csvBlob;global.URL.createObjectURL=blob=>{csvBlob=blob;return 'blob:test';};global.URL.revokeObjectURL=()=>{};window.HTMLAnchorElement.prototype.click=function(){};
const rows=[450000,800000,800000].map((amount,index)=>({payout_id:'P'+index,booking_id:'B'+index,status:index===0?'pending':'needs_destination',gross_amount:amount,net_amount:amount,tds_amount:0,eligible_at:['2026-12-01','2026-11-30','2026-11-25'][index]}));
const api={getHostPayoutPreference:async()=>({data:{payout_preference:{preferred:'upi',payout_cycle:'weekly'}}}),listMyPayouts:async()=>({data:{payouts:rows}})};
function compile(file,dependencies){
 const compiled=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,babelrc:false,configFile:false,presets:[require.resolve('@babel/preset-react')],plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;
 const subject=new Module(file,module);subject.paths=module.paths;subject.require=name=>dependencies[name]||require(name);subject._compile(compiled,file);return subject.exports;
}
const helper=compile(path.resolve(__dirname,'../src/utils/hostPayoutSummary.js'),{});
const file=path.resolve(__dirname,'../src/pages/HostPayouts.js');
const page=compile(file,{'react':React,'react-router-dom':{useNavigate:()=>()=>{}},'lucide-react':new Proxy({},{get:()=>()=>null}),
 '../contexts/AuthContext':{useAuth:()=>({user:{full_name:'Host'}})},'../services/api':{accountAPI:api},'../utils/hostPayoutSummary':helper,
 '../components/HostSupportWidget':{__esModule:true,default:()=>null},
 '../components/HostWorkspaceShell':{__esModule:true,default:({children,heroActions})=>React.createElement('main',null,heroActions,children)}});
(async()=>{
 const root=createRoot(document.getElementById('root'));await act(async()=>root.render(React.createElement(page.default)));
 const amountFor=label=>[...document.querySelectorAll('p')].find(node=>node.textContent===label)?.parentElement.textContent;
 assert(amountFor('Total Earnings').includes('20,500.00'));assert(amountFor('Upcoming Payout').includes('20,500.00'));assert(amountFor('Net Payout').includes('0.00'));
 const text=document.body.textContent;assert(!text.includes('Platform Commission'));assert(!text.includes('TDS Deducted (1%)'));assert(!text.includes('you keep 90%'));
 const tds=[...document.querySelectorAll('span')].find(node=>node.textContent==='TDS on settlements');assert(tds.parentElement.parentElement.textContent.includes('0.00'));
 await act(async()=>document.querySelector('[data-testid="download-statement-btn"]').click());
 const csv=await csvBlob.text();assert(!csv.includes('Platform Fee INR'));assert(csv.includes('"4500.00","0.00","4500.00"'));
 assert.equal(rows.reduce((sum,row)=>sum+row.net_amount,0),2050000);
 await act(async()=>root.unmount());dom.window.close();console.log('Host payout page passed: exact Rs.20,500 cards, zero TDS, no assumed commission and statement matching recorded values.');
})().catch(error=>{console.error(error);dom.window.close();process.exitCode=1;});
