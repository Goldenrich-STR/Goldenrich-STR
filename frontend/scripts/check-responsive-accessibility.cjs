const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),parser=require('@babel/parser'),traverse=require('@babel/traverse').default;
const root=path.resolve(__dirname,'../src');
let files=0;function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(p.endsWith('.js')){parser.parse(fs.readFileSync(p,'utf8'),{sourceType:'module',plugins:['jsx']});files++;}}}walk(root);
const browse=fs.readFileSync(path.join(root,'pages/GuestBrowse.js'),'utf8');
let labelledViews=0,labelledSearch=false;
traverse(parser.parse(browse,{sourceType:'module',plugins:['jsx']}),{JSXOpeningElement(p){const n=p.node;const attrs=n.attributes;const attr=name=>attrs.find(a=>a.name?.name===name);if(n.name.name==='input'&&attr('id')?.value?.value==='browse-search-query')labelledSearch=!!attr('aria-label');if(n.name.name==='button'&&attr('aria-pressed')&&attr('aria-label'))labelledViews++;}});
assert(labelledSearch,'Browse search must have an accessible name');assert(labelledViews>=1,'Browse view controls must expose names and selection state');
console.log(`Frontend syntax audit passed (${files} files); Browse search and view controls expose accessible names.`);
