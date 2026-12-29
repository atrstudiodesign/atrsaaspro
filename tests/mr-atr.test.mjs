import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCommand,commandTemplates,naturalTask,localPortugueseVoices} from '../frontend/src/features/assistant/mr-atr.mjs';
import {operationScreen,adminScreen} from '../frontend/src/features/premium-workspace/individual-views.mjs';
test('voice commands prepare drafts only; incomplete or injected fields are rejected',()=>{
 assert.equal(naturalTask('crie uma tarefa chamada revisar site'),'/criar tarefa revisar site |  |  | ');
 assert.equal(naturalTask('exclua todos os clientes'),null);
 assert.equal(naturalTask('crie uma tarefa X | Y'),null);
 assert.equal(buildCommand(commandTemplates[0],['Auditar','','','']),'/criar tarefa Auditar |  |  | ');
 assert.equal(buildCommand(commandTemplates[0],['Auditar | outra','','','']),null);
 assert.equal(buildCommand(commandTemplates[1],['Cliente','','12','']),null);
});
test('voice synthesis never selects remote providers',()=>{
 const voices=localPortugueseVoices([{lang:'pt-BR',name:'Neural remota',localService:false},{lang:'pt-BR',name:'Padrão',localService:true},{lang:'pt-PT',name:'Portugal',localService:true},{lang:'pt-BR',name:'Natural',localService:true},{lang:'en-US',name:'English',localService:true}]);
 assert.deepEqual(voices.map(v=>v.name),['Natural','Padrão','Portugal']);
});
test('standalone dashboard views retain asset and admin gates',()=>{
 assert.equal(operationScreen('','',true,true),'geral');
 assert.equal(operationScreen('?secao=google','',false,true),'geral');
 assert.equal(operationScreen('?secao=visitantes','',true,false),'geral');
 assert.equal(operationScreen('?secao=visitantes','',true,true),'visitantes');
 assert.equal(operationScreen('','#central-aquisicao',true,true),'aquisicao');
 assert.equal(adminScreen('?secao=expansao','',false),'empresas');
 assert.equal(adminScreen('?secao=expansao','',true),'expansao');
 assert.equal(adminScreen('','#command-center',true),'command');
});
