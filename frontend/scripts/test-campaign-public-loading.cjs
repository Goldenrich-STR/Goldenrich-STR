const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),Module=require('module');
const file=path.resolve(__dirname,'../src/services/campaignAPI.js');
const calls=[];let complete;
const api={get:()=>{calls.push('get');return new Promise(resolve=>{complete=resolve;});},put:async()=>{calls.push('put');return {data:{saved:true}};},post:async()=>({data:{saved:true}})};
const code=require('@babel/core').transformSync(fs.readFileSync(file,'utf8'),{babelrc:false,configFile:false,plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code;
const m=new Module(file,module);m.paths=module.paths;m.require=n=>n==='./api'?{__esModule:true,default:api}:require(n);m._compile(code,file);
const {campaignAPI}=m.exports;
(async()=>{
 assert.equal(campaignAPI.peekPublicList(),null);
 const a=campaignAPI.publicList(),b=campaignAPI.publicList(),c=campaignAPI.publicList();assert.equal(a,b);assert.equal(a,c);assert.equal(calls.length,1);
 complete({data:[{name:'First'}]});await a;assert.equal(campaignAPI.peekPublicList()[0].name,'First');await campaignAPI.publicList();assert.equal(calls.length,1);
 const refreshed=campaignAPI.publicList({force:true});assert.equal(calls.length,2);complete({data:[{name:'Edited'}]});await refreshed;assert.equal(campaignAPI.peekPublicList()[0].name,'Edited');
 await campaignAPI.save('campaign1',{});assert.equal(campaignAPI.peekPublicList(),null);
 const afterSave=campaignAPI.publicList();assert.equal(calls.filter(x=>x==='get').length,3);complete({data:[]});await afterSave;await campaignAPI.publicList();assert.equal(calls.filter(x=>x==='get').length,3);
 const originalNow=Date.now;Date.now=()=>originalNow()+31000;assert.equal(campaignAPI.peekPublicList(),null);Date.now=originalNow;
 console.log('Public campaign loading passed: one shared in-flight request, instant fresh snapshot, forced refresh, save invalidation, empty-cache handling and expiry.');
})().catch(e=>{console.error(e);process.exitCode=1;});
