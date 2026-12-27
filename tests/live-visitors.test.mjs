import test from 'node:test';
import assert from 'node:assert/strict';
import {exactWebStream,buildLiveVisitorReport,liveRequest} from '../supabase/functions/growth-admin-api/live-visitors-model.mjs';
const stream=(id,url)=>({type:"WEB_DATA_STREAM",name:"properties/123/dataStreams/"+id,webStreamData:{defaultUri:url}});
test('stream requires a unique exact host and expected ID',()=>{
 assert.equal(exactWebStream({dataStreams:[stream("42","https://atrstudio.com.br"),stream("43","https://os.atrstudio.com.br")]},"atrstudio.com.br"),"42");
 assert.equal(exactWebStream({dataStreams:[stream("42","https://atrstudio.com.br.evil.com")]},"atrstudio.com.br"),null);
 assert.equal(exactWebStream({dataStreams:[stream("42","https://atrstudio.com.br"),stream("43","https://atrstudio.com.br")]},"atrstudio.com.br"),null);
 assert.equal(exactWebStream({dataStreams:[stream("42","https://atrstudio.com.br")],nextPageToken:"x"},"atrstudio.com.br"),null);
 assert.equal(exactWebStream({dataStreams:[stream("42","https://atrstudio.com.br")]},"atrstudio.com.br","43"),null);
});
const report=(dims,rows)=>({dimensionHeaders:dims.map(name=>({name})),metricHeaders:[{name:"activeUsers"}],rowCount:rows.length,rows:rows.map(([values,n])=>({dimensionValues:values.map(value=>({value})),metricValues:[{value:String(n)}]}))});
const countries=["countryId","country"],cities=[...countries,"city"];
test('distinct total never sums overlapping city counts',()=>{
 const v=buildLiveVisitorReport(report([],[[[],2]]),report(countries,[[["BR","Brazil"],2]]),report(cities,[[["BR","Brazil","São Paulo"],2],[["BR","Brazil","Rio de Janeiro"],1]]));
 assert.equal(v.active_users,2);assert.equal(v.cities.length,2);
 assert.deepEqual(v.countries,[{code:"BR",country:"Brazil",users:2}]);
});
test('confirmed empty is zero but malformed and limited are unavailable',()=>{
 const a=report([],[]),b=report(countries,[]),c=report(cities,[]);
 assert.deepEqual(buildLiveVisitorReport(a,b,c),{active_users:0,countries:[],cities:[]});
 assert.equal(buildLiveVisitorReport({},b,c),null);
 assert.equal(buildLiveVisitorReport(a,{...b,metadata:{subjectToThresholding:true}},c),null);
 assert.equal(buildLiveVisitorReport(a,{...b,rowCount:1001},c),null);
 assert.equal(buildLiveVisitorReport(a,b,report(cities,[[["BR","Brazil","São Paulo"],-1]])),null);
});
test('realtime request never uses unsupported hostname or identities',()=>{
 const r=liveRequest("42",cities);assert.equal(r.dimensionFilter.filter.fieldName,"streamId");assert.equal(r.dimensionFilter.filter.stringFilter.value,"42");assert.deepEqual(r.minuteRanges,[{startMinutesAgo:29,endMinutesAgo:0}]);assert.deepEqual(r.dimensions.map(d=>d.name),cities);
});
