// Spring owns every individual score. Aggregate only completed, comparable results.
export function summarize(rows) {
  const ranked = rows.filter(row=>Number.isFinite(row.matchPercentage))
    .sort((a,b)=>b.matchPercentage-a.matchPercentage || a.filename.localeCompare(b.filename) || a.resumeId.localeCompare(b.resumeId));
  const manual = rows.filter(row=>!Number.isFinite(row.matchPercentage));
  const counts = new Map();
  let sum = 0, rank = 0;
  const results = ranked.map((row,index)=>{
    if (index===0 || row.matchPercentage!==ranked[index-1].matchPercentage) rank = index+1;
    sum += Math.round(row.matchPercentage*100);
    for (const skill of row.missingSkills) counts.set(skill,(counts.get(skill)||0)+1);
    return {...row,rank};
  });
  return {
    results:[...results,...manual],
    average:ranked.length ? (Math.round(sum/ranked.length)/100).toFixed(2)+'%' : '—',
    scored:ranked.length,
    manual:manual.length,
    shortlisted:rows.filter(row=>row.shortlisted).length,
    gaps:[...counts.entries()].sort(([a,x],[b,y])=>y-x || a.localeCompare(b)).slice(0,5),
  };
}
