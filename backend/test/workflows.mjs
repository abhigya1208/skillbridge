// Run against the dedicated local test database. No files or records in the app database are touched.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { summarize } from '../../src/screening.js';

const base = 'http://127.0.0.1:18081/api';
const password = randomUUID();
const email = () => randomUUID() + '@example.test';
const student = { email: email(), name: 'Test Student', role: 'STUDENT', password };
const employer = { email: email(), name: 'Test Employer', role: 'EMPLOYER', password, company: 'Test Co' };

function client() {
  const cookies = new Map();
  let jwt, csrf;
  async function request(method, path, body, expected = 200, sendCsrf = true) {
    const headers = {};
    if (path.startsWith('/auth/')) headers.Cookie = [...cookies].map(([k,v]) => k+'='+v).join('; ');
    if (csrf && sendCsrf) headers['X-XSRF-TOKEN'] = csrf;
    if (jwt && !path.startsWith('/auth/')) headers.Authorization = 'Bearer ' + jwt;
    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }
    const response = await fetch(base + path, {method,body,headers});
    for (const c of response.headers.getSetCookie()) {
      const [name,value] = c.split(';')[0].split('=');
      cookies.set(name,value);
    }
    const text = await response.text();
    assert.equal(response.status,expected,method+' '+path+' returned '+response.status+' '+(response.ok?'':text.slice(0,150)));
    if (path.endsWith('/file') || path.includes('/documents/')) return text;
    const data = text && JSON.parse(text);
    if (path === '/auth/csrf') csrf = data.token;
    else if (data.token) jwt = data.token;
    return data;
  }
  return { request, cookies };
}

// A tiny text PDF with valid byte offsets keeps the end-to-end test self contained.
function pdf(lines) {
  const stream = 'BT /F1 12 Tf 70 730 Td 18 TL\n' + lines.map(line=>'('+line+') Tj T*').join('\n') + '\nET\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let data = '%PDF-1.4\n';
  let refs = 'xref\n0 6\n0000000000 65535 f \n';
  objects.forEach((object,i)=>{
    refs += String(data.length).padStart(10,'0')+' 00000 n \n';
    data += (i+1)+' 0 obj\n'+object+'\nendobj\n';
  });
  return data+refs+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+data.length+'\n%%EOF\n';
}

const resumePdf = pdf(['Nisha Shah','student@example.test','Education','B.Tech in Computing',
  'Work Experience','Summer internship','Projects','Library app','Skills','Java, Spring Boot, Git, My SQL, JS, JS, Team work']);

function upload(name='test.pdf',fields={},content=resumePdf) {
  const data = new FormData();
  data.append('file',new Blob([content],{type:'application/pdf'}),name);
  for (const [key,value] of Object.entries(fields)) data.append(key,value);
  return data;
}

const s = client(), e = client(), other = client(), stranger = client(), guest = client();
assert.equal((await guest.request('GET','/jobs')).some(j=>j.id==='data-analyst-intern'),false);
await guest.request('GET','/employer/resumes',null,401);
await guest.request('POST','/auth/register',student,403,false);
for (const [c,details] of [[s,student],[e,employer],[other,{...employer,email:email()}],[stranger,{...student,email:email()}]]) {
  await c.request('GET','/auth/csrf');
  await c.request('POST','/auth/register',details);
  assert.equal((await c.request('GET','/profile')).email,details.email);
}
await stranger.request('POST','/auth/register',student,409);
await stranger.request('POST','/auth/login',{...student,role:'EMPLOYER'},401);
await s.request('GET','/employer/jobs',null,403);
await e.request('GET','/student/applications',null,403);
await e.request('POST','/auth/logout',null,204);
await e.request('POST','/auth/login',employer);
const admin=client();
assert.ok(process.env.SB_TEST_ADMIN_PASSWORD && process.env.ADMIN_EMAIL,'Supply a dedicated test admin for the isolated API server.');
await admin.request('GET','/auth/csrf');
await admin.request('POST','/auth/register',{...student,email:email(),role:'ADMIN'},400);
await admin.request('POST','/auth/admin/login',{email:process.env.ADMIN_EMAIL,password:process.env.SB_TEST_ADMIN_PASSWORD});
await guest.request('GET','/admin/dashboard',null,401);
await s.request('GET','/admin/students',null,403);
await e.request('GET','/admin/verifications',null,403);
await admin.request('GET','/profile',null,403);
await s.request('GET','/employer/verification',null,403);
const employers=await admin.request('GET','/admin/employers');
const owner=employers.find(row=>row.email===employer.email);
assert.equal(owner.verificationStatus,'NOT_SUBMITTED');
const profile={name:'Test Recruiter',company:'Example Tech',industry:'Technology',designation:'Recruiter',location:'Noida'};
const proof=(consent=true,explanation='Local certificate',image=false)=>{
  const body=new FormData();
  body.set('identityType','PAN');
  body.set('businessType','OTHER');
  body.set('explanation',explanation);
  body.set('consent',String(consent));
  body.set('identity',new Blob([resumePdf]),'synthetic.pdf');
  if (image) body.set('business',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')]),'example.png');
  else body.set('business',new Blob([resumePdf]),'company.pdf');
  return body;
};
const status = c=>c.request('GET','/employer/verification');
await e.request('POST','/employer/jobs',{},403);
await e.request('GET','/employer/resumes',null,403);
await e.request('GET','/employer/applications',null,403);
await e.request('GET','/resumes/any/file',null,403);
await e.request('PUT','/profile',profile);
await e.request('POST','/employer/verification',proof(false),400);
await e.request('POST','/employer/verification',proof(true,''),400);
const invalidProof=proof();
invalidProof.set('business',new Blob(['invalid']),'bad.jpg');
await e.request('POST','/employer/verification',invalidProof,400);
const largeProof=proof();
largeProof.set('business',new Blob([new Uint8Array(4194305)]),'large.jpg');
await e.request('POST','/employer/verification',largeProof,400);
await e.request('POST','/employer/verification',proof(true,'Company statement',true),201);
assert.equal((await status(e)).status,'PENDING');
await e.request('POST','/employer/jobs',{},403);
const pending=(await admin.request('GET','/admin/verifications')).find(row=>row.email===employer.email);
const doc='/admin/documents/'+pending.identityId;
await other.request('GET','/employer/verification/documents/'+pending.identityId,null,404);
await s.request('GET',doc,null,403);
await e.request('GET',doc,null,403);
assert.match(await e.request('GET','/employer/verification/documents/'+pending.identityId),/^%PDF/);
const decision='/admin/verifications/'+pending.id;
await admin.request('PATCH',decision,{status:'VERIFIED'},400);
await admin.request('PATCH',decision,{status:'REJECTED'},400);
await admin.request('PATCH',decision,{status:'REJECTED',reason:'Submit the current registration.'},204);
assert.equal((await status(e)).reason,'Submit the current registration.');
await admin.request('GET',doc,null,404);
await e.request('GET','/employer/jobs',null,403);
for (const c of [e,other]){
  if(c===other) await c.request('PUT','/profile',profile);
  await c.request('POST','/employer/verification',proof(),201);
  const own=await status(c);
  const row=(await admin.request('GET','/admin/verifications')).find(row=>own.documents.some(d=>d.id===row.identityId));
  for(const key of [row.identityId,row.businessId]) assert.match(await admin.request('GET','/admin/documents/'+key),/^%PDF/);
  await admin.request('PATCH','/admin/verifications/'+row.id,{status:'VERIFIED'},204);
  await admin.request('GET','/admin/documents/'+row.identityId,null,404);
  assert.equal((await status(c)).status,'VERIFIED');
}
console.log('PASS role separation, consent, rejection, resubmission, private documents, decisions and purge.');
assert.equal((await e.request('GET','/profile')).company,'Example Tech');
await s.request('PUT','/profile',{name:'Sam',college:'Example College',graduationYear:'2027'});
assert.equal((await s.request('GET','/profile')).graduationYear,'2027');
const job = {title:'Intern',company:'Example Tech',location:'Remote',type:'Internship',skills:['Java','React','Docker'],description:'Spring Boot, Git and MySQL required. Python is optional.'};
await e.request('POST','/employer/jobs',{...job,skills:[]},400);
await e.request('POST','/employer/jobs',{...job,skills:['Java,SQL']},400);
await s.request('POST','/employer/jobs',job,403);
await e.request('POST','/employer/jobs',{...job,company:'Different company'},403);
const {id} = await e.request('POST','/employer/jobs',job,201);
const path = '/employer/jobs/'+id;
await other.request('PUT',path,job,404);
await other.request('DELETE',path,null,404);
await e.request('PUT',path,{...job,title:'Graduate intern'},204);
await e.request('PATCH',path+'?status=CLOSED',null,204);
assert.equal((await guest.request('GET','/jobs')).some(j=>j.id===id),false);
await s.request('POST','/student/applications',upload('new.pdf',{jobId:id}),409);
await guest.request('POST','/analysis',upload('test.pdf',{jobId:id}),404);
await e.request('PATCH',path+'?status=OPEN',null,204);
assert.equal((await guest.request('GET','/jobs')).find(j=>j.id===id).title,'Graduate intern');
const analysis = await guest.request('POST','/analysis',upload('test.pdf',{jobId:id}));
assert.deepEqual(analysis.candidate,{name:'Nisha Shah',email:'student@example.test',education:['B.Tech in Computing'],experience:['Summer internship'],projects:['Library app']});
assert.deepEqual(analysis.match.matchingSkills,['Git','Java','MySQL','Spring Boot']);
assert.deepEqual(analysis.match.missingSkills,['Docker','React']);
assert.deepEqual(analysis.match.additionalSkills,['JavaScript','Teamwork']);
assert.equal(analysis.match.matchPercentage,66.67);
for (const content of ['', 'not a pdf', '%PDF-1.4\n%%EOF', pdf([])]) {
  await guest.request('POST','/analysis',upload('test.pdf',{jobId:id},content),422);
}
await guest.request('POST','/analysis',upload('test.pdf',{jobId:id,description:'Java'}),400);
assert.equal((await s.request('GET','/student/resumes')).length,0);
const cv = await s.request('POST','/student/resumes',upload(),201);
await s.request('POST','/student/resumes',upload('corrupt.pdf',{replaceId:cv.id},'%PDF-1.4 damaged'),422);
await s.request('POST','/student/resumes',upload('invalid.docx',{},'PK'),400);
await s.request('POST','/student/resumes',upload('large.pdf',{},new Uint8Array(8*1024*1024+1)),413);
assert.equal((await s.request('GET','/student/resumes'))[0].id,cv.id);
await stranger.request('POST','/student/resumes',upload('x.pdf',{replaceId:cv.id}),404);
const form = new FormData();
form.set('resumeId',cv.id);
form.set('jobId',id);
await guest.request('POST','/analysis',form,400);
await stranger.request('POST','/student/analysis',form,404);
await e.request('POST','/student/analysis',form,403);
const savedAnalysis = await s.request('POST','/student/analysis',form);
assert.deepEqual(savedAnalysis.candidate,analysis.candidate);
assert.deepEqual(savedAnalysis.match,analysis.match);
assert.equal(analysis.guidance,null);
const {analysisId,facts} = savedAnalysis.guidance;
assert.equal(facts.role,'Graduate intern');
assert.deepEqual(facts.missingSkills,analysis.match.missingSkills);
assert.doesNotMatch(JSON.stringify(facts),/Nisha|student@example|66\.67|matchPercentage/);
const guidance = {analysisId,consent:true,includeBackground:false};
await guest.request('POST','/student/guidance',guidance,403);
await e.request('POST','/student/guidance',guidance,403);
await stranger.request('POST','/student/guidance',guidance,404);
await s.request('POST','/student/guidance',{analysisId,consent:false},400);
await s.request('POST','/student/guidance',{analysisId},400);
// Never issue a consented request for a valid preview against a potentially live provider.
await s.request('POST','/student/guidance',{...guidance,analysisId:'expired'},404);
if (savedAnalysis.guidance.configured===false) {
  const offline = await s.request('POST','/student/guidance',guidance,503);
  assert.match(offline.error,/Gemini configuration/);
}
const manual = await s.request('POST','/analysis',upload('demo.pdf',{title:'Java developer',description:'Java and React'}));
assert.equal(manual.guidance.facts.role,'Java developer');
assert.deepEqual(manual.guidance.facts.matchedSkills,['Java']);
const external = new FormData();
external.set('resumeId',cv.id);
external.set('description','JavaScript, JS and teamwork. Docker is a plus.');
assert.equal((await s.request('POST','/student/analysis',external)).match.matchPercentage,100);
external.set('description','Internship with competitive pay.');
assert.equal((await s.request('POST','/student/analysis',external)).match.matchPercentage,null);
assert.equal((await s.request('GET','/student/applications')).length,0);
await stranger.request('POST','/student/applications',form,404);
const app = await s.request('POST','/student/applications',form,201);
await s.request('POST','/student/applications',form,409);
await s.request('POST','/student/resumes',upload('updated.pdf',{replaceId:cv.id}),201);
await s.request('POST','/student/analysis',form,404);
const replacements = await s.request('GET','/student/resumes');
assert.equal(replacements.length,1);
await s.request('DELETE','/student/resumes/'+replacements[0].id,null,204);
await s.request('GET','/resumes/'+replacements[0].id+'/file',null,404);
assert.equal((await other.request('GET','/employer/applications')).length,0);
assert.equal((await e.request('GET','/employer/applications'))[0].name,'Sam');
const file = '/resumes/'+cv.id+'/file';
assert.match(await e.request('GET',file),/^%PDF/);
await other.request('GET',file,null,404);
await stranger.request('GET',file,null,404);
const edit = '/employer/applications/'+app.id+'?status=Shortlisted';
await other.request('PATCH',edit,null,404);
await e.request('PATCH',edit,null,204);
await e.request('POST','/employer/resumes',upload('invalid.docx'),400);
const direct = await e.request('POST','/employer/resumes',upload('external.pdf',{jobId:id}),201);
await s.request('GET','/resumes/'+direct.id+'/file',null,404);
await other.request('GET','/resumes/'+direct.id+'/file',null,404);
await other.request('POST','/employer/resumes',upload('blocked.pdf',{jobId:id}),404);
const top = await e.request('POST','/employer/resumes',upload('top.pdf',{},pdf(['Dev Shah','Skills','Java, Spring Boot, Git, React, Docker, MySQL'])),201);
const low = await e.request('POST','/employer/resumes',upload('other.pdf',{jobId:id},pdf(['Asha Rao','Skills','Python, SQL'])),201);
const scan = await e.request('POST','/employer/resumes',upload('scan.pdf',{jobId:id},pdf([])),201);
const outside = await other.request('POST','/employer/resumes',upload('private.pdf'),201);
const {id:secondJob} = await e.request('POST','/employer/jobs',job,201);
const directList = await e.request('GET','/employer/resumes');
assert.equal(directList.length,4);
assert.equal(directList.find(item=>item.id===direct.id).jobId,id);
const screening = path+'/screening';
const shortlist = path+'/shortlist/'+top.id;
const batch = {resumeIds:[cv.id,direct.id,top.id,low.id,scan.id]};
await other.request('POST',screening,batch,404);
await s.request('POST',screening,batch,403);
await e.request('POST',screening,{resumeIds:[outside.id,cv.id]},404);
await e.request('POST',screening,{resumeIds:[]},400);
await e.request('POST',screening,{resumeIds:[...batch.resumeIds,cv.id]},400);
await e.request('POST','/employer/jobs/'+secondJob+'/screening',{resumeIds:[cv.id]},404);
await e.request('POST','/employer/jobs/'+secondJob+'/screening',{resumeIds:[direct.id]},404);
await other.request('PUT',shortlist+'?selected=true',null,404);
await e.request('PUT',path+'/shortlist/'+outside.id+'?selected=true',null,404);
await e.request('PUT',path+'/shortlist/'+cv.id+'?selected=true',null,404);
await e.request('PUT',shortlist+'?selected=true',null,204);
const results = await e.request('POST',screening,batch);
assert.equal(results.length,5);
const rows = results.map(row=>({...row,filename:row.resumeId}));
const stats = summarize(rows);
assert.deepEqual(stats.results.map(row=>row.rank),[1,2,2,4,undefined]);
assert.deepEqual(stats.results.map(row=>row.matchPercentage),[100,66.67,66.67,0,null]);
assert.equal(stats.average,'58.34%');
assert.equal(stats.manual,1);
assert.equal(stats.shortlisted,2);
assert.deepEqual(stats.gaps.slice(0,2),[['Docker',3],['React',3]]);
assert.match(stats.results.at(-1).error,/readable/);
assert.deepEqual(results.find(item=>item.resumeId===cv.id).missingSkills,analysis.match.missingSkills);
assert.equal(stats.results[0].name,'Dev Shah');
await e.request('PUT',shortlist+'?selected=false',null,204);
await e.request('PUT',path,{...job,skills:['Python'],description:'Python required'},204);
const rerun = await e.request('POST',screening,{resumeIds:[top.id]});
assert.equal(rerun[0].shortlisted,false);
assert.equal(rerun[0].matchPercentage,0);
const report={jobId:id,target:'JOB',category:'FEES',details:'Asked for a fee.'};
await e.request('POST','/student/reports',report,403);
await s.request('POST','/student/reports',report,201);
await s.request('POST','/student/reports',{...report,target:'EMPLOYER',category:'SUSPICIOUS_EMPLOYER'},201);
const complaints=(await admin.request('GET','/admin/reports')).filter(row=>row.jobId===id);
assert.equal(complaints.length,2);
for (const state of ['RESOLVED','DISMISSED','PENDING']) await admin.request('PATCH','/admin/reports/'+complaints[0].id,{status:state},204);
const dashboard=await admin.request('GET','/admin/dashboard');
assert.ok(dashboard.reportedJobs>=1 && dashboard.reportedEmployers>=1 && dashboard.verified>=2);
assert.ok((await admin.request('GET','/admin/jobs')).some(row=>row.id===secondJob));
await admin.request('DELETE','/admin/jobs/'+secondJob,null,204);
await e.request('PATCH','/employer/jobs/'+secondJob+'?status=OPEN',null,404);
const suspend=(uid,suspended)=>admin.request('PATCH','/admin/users/'+uid+'/status',{suspended},204);
await suspend(owner.id,true);
await e.request('GET',file,null,401);
await e.request('POST','/auth/refresh',null,204);
await e.request('POST','/auth/login',employer,403);
assert.ok(!(await guest.request('GET','/jobs')).some(job=>job.id===id));
await guest.request('POST','/analysis',upload('test.pdf',{jobId:id}),404);
await stranger.request('POST','/student/applications',upload('test.pdf',{jobId:id}),409);
await suspend(owner.id,false);
await e.request('POST','/auth/login',employer);
assert.equal((await status(e)).status,'VERIFIED');
const studentId=(await admin.request('GET','/admin/students')).find(row=>row.email===student.email).id;
await suspend(studentId,true);
await s.request('GET','/profile',null,401);
await suspend(studentId,false);
await s.request('POST','/auth/login',student);
await other.request('PUT','/profile',{...profile,company:'New Company'});
assert.equal((await status(other)).status,'NOT_SUBMITTED');
await other.request('GET','/employer/resumes',null,403);
console.log('PASS reporting, moderation, suspension, restoration and company identity changes.');
await e.request('DELETE',path,null,204);
await e.request('POST',screening,batch,404);
const history = await s.request('GET','/student/applications');
assert.equal(history[0].jobStatus,'DELETED');
assert.equal(history[0].status,'Shortlisted');
const old = s.cookies.get('sb_refresh');
await s.request('POST','/auth/refresh');
assert.notEqual(old,s.cookies.get('sb_refresh'));
await guest.request('GET','/auth/csrf');
guest.cookies.set('sb_refresh',old);
await guest.request('POST','/auth/refresh',null,204);
await s.request('POST','/auth/logout',null,204);
await s.request('GET','/profile',null,401);
await s.request('POST','/auth/refresh',null,204);
await s.request('POST','/auth/login',student);
assert.equal((await s.request('GET','/profile')).name,'Sam');
console.log('PASS accounts, sessions, profiles, ownership, validation, PDF analysis, matching, guidance, vacancies, applications, bulk screening, ranking, analytics and shortlists.');
