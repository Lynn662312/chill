import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState,transition,restore,score} from '../src/engine.js';
const act=(s,a)=>transition(s,a).state;
function researched(){let s=act(initialState(),{type:'brief'});for(const id of ['capacity','funnel','customer'])s=act(s,{type:'evidence',id});return s;}
test('prerequisites cannot be skipped and evidence awards are unique',()=>{
 let s=initialState();assert.deepEqual(act(s,{type:'prioritize',id:'status'}),s);
 assert.deepEqual(act(s,{type:'evidence',id:'customer'}),s);
 s=act(s,{type:'brief'});s=act(s,{type:'evidence',id:'customer'});s=act(s,{type:'evidence',id:'customer'});
 assert.equal(s.stage,1);assert.equal(s.evidence.length,1);assert.equal(score(s).reasoning,8);
});
test('incorrect priority and metrics allow retry without advancing',()=>{
 let s=researched();let bad=transition(s,{type:'prioritize',id:'loyalty'});assert.ok(bad.feedback);assert.equal(bad.state.stage,2);
 s=act(bad.state,{type:'prioritize',id:'status'});assert.equal(s.stage,3);
 bad=transition(s,{type:'define',metric:'traffic',guardrail:'duplicate'});assert.ok(bad.feedback);assert.equal(bad.state.stage,3);
});
test('complete mission produces reproducible score and resumes after reload',()=>{
 let s=researched();s=act(s,{type:'prioritize',id:'status'});s=act(s,{type:'define',metric:'tickets',guardrail:'duplicate'});
 const incomplete=transition(s,{type:'handoff',items:['problem']});assert.ok(incomplete.feedback);assert.equal(incomplete.state.stage,4);
 s=act(s,{type:'handoff',items:['problem','scope','measure','rollout']});s=act(s,{type:'reflect',value:'Curious'});
 assert.equal(s.stage,5);assert.deepEqual(score(s),{accuracy:35,reasoning:25,communication:20,process:20});
 const saved=restore(JSON.stringify(s));assert.equal(saved.stage,5);assert.deepEqual(score(saved),score(s));assert.equal(saved.reflection,'Curious');
 assert.equal(act(s,{type:'handoff',items:s.handoff}).events.length,s.events.length);
});
test('corrupt, incompatible or forged saves reset safely',()=>{
 for(const raw of ['{','null',JSON.stringify({version:'pm-0.1'}),JSON.stringify({...initialState(),stage:5,evidence:['fake']})])assert.equal(restore(raw).stage,0);
});
