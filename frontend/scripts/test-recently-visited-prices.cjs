const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<div id="root"></div>', { url: 'https://uat.x-space360.in' });
global.window = dom.window; global.document = dom.window.document;
global.Event = dom.window.Event;
Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true });
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require('react');
const { createRoot } = require('react-dom/client');
const act = React.act || require('react-dom/test-utils').act;
const babel = require('@babel/core');
function compile(source, filename) {
  const m = new Module(filename, module); m.paths = module.paths;
  m._compile(babel.transformSync(source, { babelrc: false, configFile: false,
    presets: [require.resolve('@babel/preset-react')],
    plugins: [require.resolve('@babel/plugin-transform-modules-commonjs')] }).code, filename);
  return m.exports;
}
const libFile = path.resolve(__dirname, '../src/lib/recentlyVisitedProperties.js');
const lib = compile(fs.readFileSync(libFile, 'utf8'), libFile);
const page = fs.readFileSync(path.resolve(__dirname, '../src/pages/LandingPage.js'), 'utf8').replace(/\r\n/g, '\n');
const card = page.slice(page.indexOf('export const ShowcaseCard'), page.indexOf('const FooterExploreSection'));
const start = page.indexOf('  React.useEffect(() => {\n    let cancelled = false;\n    let requestId');
assert(start >= 0);
const effect = page.slice(start, page.indexOf('\n  React.useEffect(', start + 10));
const initial = page.match(/const \[recentlyVisitedProperties, setRecentlyVisitedProperties\] = (useState\([^\n]+);/)[1];
const empty = () => null;
global.recentTest = { lib, React, empty };
const source = `const {lib, React, empty} = global.recentTest;
const {useState} = React;
const {getRecentlyVisitedProperties, resolveRecentPropertyPrices, prepareRecentPropertyPrices, cacheRecentPropertyPrices, RECENTLY_VISITED_PROPERTIES_EVENT} = lib;
const Heart=empty, MapPin=empty, ArrowRight=empty, RatingCorner=empty, SeriesRibbon=empty, CardBadges=empty, BestRatedTag=empty;
const cardPriceUnit=()=> 'night', getPropertyUrl=()=>'/property/test';
const PropertyImageCarousel=({children})=>React.createElement('div',null,children);
let search; export const setSearch=(fn)=>{search=fn;};
const propertyAPI={searchProperties:()=>search()};
${card}
export function Harness(){
 const [recentlyVisitedProperties,setRecentlyVisitedProperties] = ${initial};
 ${effect}
 return React.createElement('div',null,recentlyVisitedProperties.filter(item=>item.recentPriceStatus==='ready').map(item=>React.createElement(ShowcaseCard,{key:item.property_id,item,recentPriceStatus:item.recentPriceStatus,wishlist:[],navigate:()=>{},handleWishlistToggle:()=>{}})));
}`;
const ui = compile(source, path.resolve(__dirname, 'recent-price-harness.js'));
(async () => {
 const saved = {property_id:'p1',title:'Conference room',price_per_night:5000};
 lib.saveRecentlyVisitedProperty({...saved,display_price_per_night:5618,has_units:true});
 assert.equal(lib.getRecentlyVisitedProperties()[0].display_price_per_night,5618);
 assert.equal(lib.getRecentlyVisitedProperties()[0].has_units,true);
 // Simulate an existing browser with an old base-price-only cache.
 window.localStorage.setItem('recently_visited_properties',JSON.stringify([saved]));
 let finish; ui.setSearch(()=>new Promise(resolve=>{finish=resolve;}));
 const root=createRoot(document.getElementById('root'));
 await act(async()=>root.render(React.createElement(ui.Harness)));
 assert(!document.body.textContent.includes('Checking price...'));
 assert(!document.body.textContent.includes('Conference room')); // An old base-only cache is not a verified customer price.
 assert(!document.body.textContent.includes('5,000'));
 await act(async()=>finish({data:{properties:[{...saved,display_price_per_night:5618}]}}));
 assert(document.body.textContent.includes('5,618'));
 // Two refresh requests: a late old response must not replace the latest one.
 const pending=[]; ui.setSearch(()=>new Promise(resolve=>pending.push(resolve)));
 await act(async()=>{window.dispatchEvent(new Event(lib.RECENTLY_VISITED_PROPERTIES_EVENT));window.dispatchEvent(new Event('storage'));});
 await act(async()=>pending[1]({data:{properties:[{...saved,display_price_per_night:6000}]}}));
 await act(async()=>pending[0]({data:{properties:[{...saved,display_price_per_night:7000}]}}));
 assert(document.body.textContent.includes('6,000')); assert(!document.body.textContent.includes('7,000'));
 ui.setSearch(()=>Promise.reject(new Error('network unavailable')));
 await act(async()=>window.dispatchEvent(new Event('storage')));
 assert(document.body.textContent.includes('6,000')); assert(!document.body.textContent.includes('Checking price...')); assert(!document.body.textContent.includes('5,000'));
 assert.equal(lib.resolveRecentPropertyPrices([saved],[])[0].recentPriceStatus,'unavailable');
 assert.equal(lib.resolveRecentPropertyPrices([saved],[{...saved,display_price_per_night:0}])[0].recentPriceStatus,'ready');
 assert.equal(lib.resolveRecentPropertyPrices([saved],[{...saved,display_price_per_night:'invalid'}])[0].recentPriceStatus,'unavailable');
 await act(async()=>root.unmount());
 // Reload: render the verified customer price before a delayed API request resolves.
 let reloadFinish; ui.setSearch(()=>new Promise(resolve=>{reloadFinish=resolve;}));
 const reloadRoot=createRoot(document.getElementById('root'));
 await act(async()=>reloadRoot.render(React.createElement(ui.Harness)));
 assert(document.body.textContent.includes('6,000'));
 assert(!document.body.textContent.includes('Checking price...'));
 await act(async()=>reloadFinish({data:{properties:[{...saved,display_price_per_night:5618}]}}));
 assert(document.body.textContent.includes('5,618'));
 assert.equal(lib.getRecentlyVisitedProperties()[0].display_price_per_night,5618);
 assert(!document.body.textContent.includes('Checking price...'));
 await act(async()=>reloadRoot.unmount());
 dom.window.close();
 console.log('PASS: verified customer price renders immediately after reload; refreshes silently; legacy base-only cache never displayed; stale responses ignored; offline cache and zero rate handled.');
})().catch(error=>{console.error(error);process.exitCode=1;dom.window.close();});
