export const currencies = ["BRL","EUR","AOA","USD"];
const decimal=(text,digits,whole)=>{
  const raw=String(text??"").trim();
  if(!new RegExp(`^\\d{1,${whole}}(?:[,.]\\d{1,${digits}})?$`).test(raw))return null;
  const [int,frac=""]=raw.replace(",",".").split(".");
  return BigInt(int+frac.padEnd(digits,"0"));
};
export const parseAmount = v=>decimal(v,2,12);
export const parseRate = v=>decimal(v,8,8);
const rateScale=BigInt(100000000);
export function quoteRows(base, amount, rates){
  if(!currencies.includes(base))return [];
  const value=parseAmount(amount);
  if(value===null||value<=BigInt(0))return [];
  return [base,...currencies.filter(code=>code!==base)].map(code=>{
    const rate=code===base?rateScale:parseRate(rates?.[code]);
    return {code,rate:rate>BigInt(0)?rate:null,cents:rate>BigInt(0)?(value*rate+rateScale/BigInt(2))/rateScale:null};
  });
}
export function quoteAmount(cents,code){
  if(cents===null)return "—";
  const scaled=String(cents).padStart(3,"0");
  const whole=BigInt(scaled.slice(0,-2)).toLocaleString("pt-BR");
  const suffix=scaled.slice(-2);
  const symbol={BRL:"R$",EUR:"€",AOA:"Kz",USD:"US$"}[code]||code;
  return `${symbol} ${whole},${suffix}`;
}
