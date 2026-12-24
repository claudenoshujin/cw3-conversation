// One timestamp policy for recent-chat ordering and sidebar dates.
export function parseRecentTime(value) {
  if(Number.isFinite(+value))return +value;
  const custom=value.replaceAll(' ','').match(/^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})@([0-9]{1,2})h([0-9]{1,2})m(?:([0-9]{1,2})s(?:([0-9]{1,3})ms)?)?$/);
  if(custom){
    const [,y,m,d,h,min,s=0,ms=0]=custom;
    return new Date(+y,+m-1,+d,+h,+min,+s,+ms).getTime();
  }
  const ms=Date.parse(value.replace(/([0-9]) *(am|pm)(?![a-z])/i,'$1 $2'));
  return Number.isFinite(ms)?ms:null;
}
