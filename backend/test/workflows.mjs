// Run against the dedicated local test database. No files or records in the app database are touched.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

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
    if (path.endsWith('/file')) return text;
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
assert.ok((await guest.request('GET','/jobs')).length >= 3);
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
await s.request('PUT','/profile',{name:'Sam',college:'Example College',graduationYear:'2027'});
assert.equal((await s.request('GET','/profile')).graduationYear,'2027');
const job = {title:'Intern',company:'Test Co',location:'Remote',type:'Internship',skills:['Java','React','Docker'],description:'Spring Boot, Git and MySQL required. Python is optional.'};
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
assert.equal((await s.request('GET','/student/resumes')).length,1);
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
await e.request('DELETE',path,null,204);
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
console.log('PASS accounts, sessions, owner checks, PDF analysis, skill matching, guidance access and consent, vacancies, CV versions and applications.');
