import React, { useEffect, useRef, useState } from 'react';
import { ReportButton, VerifiedBadge } from './Trust';
import { api } from './api';
import { AnalysisResult } from './AnalysisResult';
import { Field, FilePicker, Icon, Message, fileForm, validFiles } from './ui';

export function Candidate({ jobs, initialJob, user, login, data, refresh }) {
  const [mode, setMode] = useState('site');
  const [jobId, setJobId] = useState(initialJob || '');
  const [externalTitle, setExternalTitle] = useState('');
  const [externalDescription, setExternalDescription] = useState('');
  const [resumeId,setResumeId] = useState('');
  const [files, setFiles] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const request = useRef(null);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  useEffect(() => { if (!jobId && jobs.length) setJobId(jobs[0].id); }, [jobs, jobId]);
  const job = jobs.find(item => item.id === jobId);
  const saved = data?.resumes.find(item => item.id === resumeId);
  const resume = saved || files[0];
  const filename = saved?.filename || files[0]?.name;
  const target = mode==='site' ? job?.title : externalTitle.trim() || 'External job';
  const alreadyApplied = data?.applications.some(item => item.jobId === jobId);
  useEffect(() => {
    setAnalysis(null);
    setAnalyzing(false);
    setSubmitted(false);
    setError('');
    return () => request.current?.abort();
  }, [mode,jobId,externalTitle,externalDescription,files,resumeId,filename,job?.title,job?.description,job?.skills.join(',')]);

  function chooseFiles(next, existing = false) {
    const issue = validFiles(next, true, false);
    setFileError(issue);
    setError('');
    if (issue) {
      request.current?.abort();
      setFiles([]);
      setAnalyzing(false);
      setAnalysis(null);
      return;
    }
    setFiles(existing ? next : next.slice(0, 1));
  }
  async function generate() {
    if (analyzing) return;
    if (mode==='site' && !job) return setError('Select an open vacancy.');
    if (mode==='external' && !externalDescription.trim()) return setError('Enter a job description to analyze.');
    if (!resume) return setError('Choose a PDF resume to analyze.');
    if (!/\.pdf$/i.test(filename)) return setError('Analysis requires a PDF. You can still use DOCX files for applications.');
    request.current = new AbortController();
    const { signal } = request.current;
    setAnalyzing(true);
    setError('');
    setAnalysis(null);
    try {
      const source = mode==='site' ? {jobId} : {description:externalDescription.trim(),title:externalTitle.trim()};
      const body = fileForm(saved ? null : files[0],{...source,resumeId:saved?.id});
      const result = await api(saved ? '/student/analysis' : '/analysis',{method:'POST',body,signal});
      if (!signal.aborted) setAnalysis(result);
    } catch (err) {
      if (!signal.aborted) setError(err.message || 'Could not analyze the resume. Please try again.');
    } finally {
      if (!signal.aborted) setAnalyzing(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (mode==='external') return generate();
    if (!user) return login('STUDENT');
    if (!job || !resume) return setError('Select a vacancy and attach your CV.');
    setBusy(true); setError('');
    try {
      const body = fileForm(files[0],{jobId,resumeId: saved?.id});
      await api('/student/applications',{ method:'POST',body });
      setSubmitted(true);
      refresh();
    }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="portal-grid">
      <form className="panel form-panel" onSubmit={submit}>
        <section className="form-section"><h2>Job details</h2><p className="muted">Select where the job description comes from.</p>
          <div className="segmented" aria-label="Job description source"><button type="button" className={mode === 'site' ? 'selected' : ''} onClick={() => { setMode('site'); setError(''); }}>Website vacancy</button><button type="button" className={mode === 'external' ? 'selected' : ''} onClick={() => { setMode('external'); setError(''); }}>External description</button></div>
          {mode === 'site' && !jobs.length && <p className="muted">No vacancies are open. Choose External description to analyze your resume.</p>}
          {mode === 'site' ? <Field label="Available vacancy"><select value={job ? jobId : ''} disabled={busy || !jobs.length} onChange={event => setJobId(event.target.value)} required><option value="" disabled>Select a vacancy</option>{jobs.map(item => <option key={item.id} value={item.id}>{item.title} · {item.company}</option>)}</select></Field> :
            <div className="field-stack"><Field label="Job title"><input value={externalTitle} onChange={event => setExternalTitle(event.target.value)} placeholder="e.g. Junior Data Analyst" maxLength={100}/></Field><Field label="Job description"><textarea value={externalDescription} onChange={event => setExternalDescription(event.target.value)} placeholder="Paste the external job description here" rows="6" maxLength={5000}/></Field></div>}
        </section>
        {mode==='site' && user && <section className="form-section">
          <h2>Candidate details</h2><p className="muted">{user.name} · {user.email}</p>
        </section>}
        <section className="form-section"><h2>Upload your CV</h2>
          <p className="muted">Choose a PDF with selectable text for analysis. Applications also accept DOCX files.</p>
          {data?.resumes.length > 0 && <Field label="Resume">
            <select value={resumeId} onChange={event => { setResumeId(event.target.value); setFiles([]); setError(''); setFileError(''); }}>
              <option value="">Upload a new CV</option>
              {data.resumes.map(item => <option key={item.id} value={item.id}>{item.filename}</option>)}
            </select>
          </Field>}
          {!saved && <FilePicker files={files} onFiles={chooseFiles} allowDocx/>}
          <p className="sample-note">Analysis reads the PDF on the server without saving a new copy or submitting an application.</p>
        </section>
        {(fileError || error) && <p className="notice error" role="alert">{fileError || error}</p>}
        {submitted && <Message success={'Application submitted for ' + job?.title + '.'}/>}
        <div className="actions">
          <button className="primary-button" type="button" disabled={analyzing || busy || (mode==='site' && !job)} onClick={generate}>{analyzing ? 'Analyzing resume…' : 'Generate analysis'} <Icon name="arrow" size={17}/></button>
          {mode === 'site' && <button className="secondary-button" disabled={!job || busy || analyzing || alreadyApplied || submitted} type="submit">
            {!user ? 'Log in to apply' : submitted || alreadyApplied ? 'Applied' : busy ? 'Submitting…' : 'Submit application'}
          </button>}
        </div>
        {analyzing && <p className="sample-note" role="status">Reading the PDF and comparing skills…</p>}
        {analysis && <AnalysisResult analysis={analysis} jobTitle={target} filename={filename}
          onLogin={user ? null : () => login('STUDENT')}/>}
      </form>
      <aside className="panel summary-panel"><div className="summary-icon"><Icon name="briefcase" size={21}/></div><h2>{mode === 'site' ? 'Vacancy details' : 'External job'}</h2>
        {mode === 'site' && job ? <><h3>{job.title}</h3><p className="summary-company company-label"><span>{job.company}</span><VerifiedBadge/></p><div className="job-meta"><span><Icon name="pin" size={15}/>{job.location}</span><span className="meta-dot">·</span><span>{job.type}</span></div><p className="summary-description">{job.description}</p><ReportButton key={job.id} {...{job,user,login}}/><h4>Skills mentioned</h4><div className="skill-list">{job.skills.map(skill => <span className="skill" key={skill}>{skill}</span>)}</div></> :
          <p className="muted">{mode==='site' ? 'No vacancy selected. You can still analyze a CV using an external description. Choose another open vacancy.' : 'Paste the job description, including its required skills. You can analyze the match without submitting an application.'}</p>}
      </aside>
  </div>;
}
