// Decimal odds become integer ratios; round exactly once to the nearest cent.
export function payoutCents(stake, odds, boost=false) {
  let numerator=1n,denominator=1n;
  for(const odd of odds){const text=String(odd);if(!/^\d+(\.\d+)?$/.test(text)||Number(odd)<1)throw new Error('Odd inválida.');const decimals=text.split('.')[1]?.length||0;numerator*=BigInt(text.replace('.',''));denominator*=10n**BigInt(decimals);}
  const rate=BigInt(boost===true?110:typeof boost==='number'?100+boost:100);
  const value=BigInt(stake)*(denominator*100n+(numerator-denominator)*rate);
  const divisor=denominator*100n;
  const cents=(value+divisor/2n)/divisor;
  if(cents>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Retorno demasiado elevado.');
  return Number(cents);
}
