export const onboardingSteps=[
 ["contact","Contato conferido"],
 ["brief","Briefing separado"],
 ["scope","Escopo revisado"],
];

export function draftLinePayload(lines) {
 if(!Array.isArray(lines)||lines.length<1||lines.length>20)return null;
 const ids=new Set();
 const payload=[];
 for(const line of lines) {
  const quantity=Number(line.quantity),id=String(line.service_id||"");
  if(!id||!Number.isInteger(quantity)||quantity<1||quantity>99||ids.has(id))return null;
  ids.add(id);payload.push({service_id:id,quantity});
 }
 return payload;
}

export function onboardingProgress(order) {
 return onboardingSteps.filter(([key])=>order?.[`onboarding_${key}`]===true).length;
}
