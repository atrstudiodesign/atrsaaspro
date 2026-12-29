import test from "node:test";
import assert from "node:assert/strict";
import {voiceDialogue} from "../frontend/src/features/assistant/voice-dialogue.mjs";
test("a spoken task requires exact confirmation, never a generic yes",()=>{
 const draft=voiceDialogue(null,"crie uma tarefa chamada revisar o site");
 assert.equal(draft.kind,"say");
 assert.equal(draft.state.stage,"confirm");
 assert.equal(voiceDialogue(draft.state,"sim").kind,"say");
 assert.equal(voiceDialogue(draft.state,"confirmo a ação").kind,"command");
 assert.match(voiceDialogue(draft.state,"confirmo a ação").text,/^\/criar tarefa revisar o site/);
 assert.equal(voiceDialogue(draft.state,"cancelar").state,null);
});
test("voice command cannot bypass readback, and unknown mutations are not submitted",()=>{
 assert.equal(voiceDialogue(null,"/criar cobrança teste").kind,"say");
 assert.equal(voiceDialogue(null,"exclua todos os clientes").kind,"say");
 assert.equal(voiceDialogue(null,"analise meu financeiro").kind,"query");
 assert.equal(voiceDialogue(null,"desligar").kind,"end");
});
test("guided receiving entry rejects invalid data, prepares verified BRL/date then asks for confirmation",()=>{
 let r=voiceDialogue(null,"registre um recebível");
 assert.equal(r.state.stage,"fields");
 r=voiceDialogue(r.state,"cliente teste");r=voiceDialogue(r.state,"serviço de gestão");
 let bad=voiceDialogue(r.state,"um milhão");
 assert.deepEqual(bad.state,r.state);
 r=voiceDialogue(r.state,"R$ 1.200,50");
 bad=voiceDialogue(r.state,"31/02/2027");
 assert.deepEqual(bad.state,r.state);
 r=voiceDialogue(r.state,"31 de janeiro de 2027");r=voiceDialogue(r.state,"pular");
 assert.equal(r.state.stage,"confirm");
 const command=voiceDialogue(r.state,"confirmo a ação");
 assert.equal(command.kind,"command");
 assert.equal(command.text,"/criar cobrança cliente teste | serviço de gestão | 1200,50 | 2027-01-31 | ");
});
