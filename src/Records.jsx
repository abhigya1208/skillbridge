import React, { useState } from 'react';
import { api } from './api';
import { Download, Field, FilePicker, Icon, Message, fileForm, validFiles } from './ui';

const statuses = ['Submitted', 'Under Review', 'Shortlisted', 'Rejected', 'Selected'];
const date = item => new Date(item.createdAt).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });

export function Applications({ data, employer, refresh }) {
  const [job,setJob] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const list = data.applications.filter(a => !job || a.jobId===job);
  const vacancies = new Map(data.applications.map(a => [a.jobId,a.jobTitle]));

  async function update(id,status) {
    setBusy(true);
    setError('');
    try {
      await api('/employer/applications/' + id + '?status=' + encodeURIComponent(status), {method:'PATCH'});
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <section className="panel inbox-panel">
    <div className="inbox-heading">
      <div><h2>{employer ? 'Applicants' : 'My applications'}</h2>
        <p className="muted">{employer ? 'Review submitted CVs and update each application.' : 'Track your applications and download the CV you sent.'}</p>
      </div>
      {employer && vacancies.size > 0 && <Field label="Vacancy"><select value={job} onChange={e=>setJob(e.target.value)}>
        <option value="">All vacancies</option>
        {[...vacancies].map(([id,title]) => <option key={id} value={id}>{title}</option>)}
      </select></Field>}
    </div>
    <Message error={error}/>
    {!list.length && <p className="empty-state">No applications yet.</p>}
    {list.map(item => <div key={item.id} className="inbox-row">
      <span className="summary-icon"><Icon name={employer ? 'user' : 'briefcase'}/></span>
      <div className="record-details">
        <strong>{employer ? item.name : item.jobTitle}</strong>
        <span>{employer ? item.email + ' · ' + item.jobTitle : item.company + (item.jobStatus==='OPEN' ? '' : ' · Vacancy closed')}</span>
        <small>{date(item)} · {item.filename}</small>
      </div>
      {employer ? <Field label="Status">
        <select value={item.status} disabled={busy} onChange={e=>update(item.id,e.target.value)}>
          {statuses.map(status => <option key={status}>{status}</option>)}
        </select>
      </Field> : <span className="count-label">{item.status}</span>}
      <Download item={item}/>
    </div>)}
  </section>;
}

export function Resumes({ data, employer, refresh }) {
  const [files,setFiles] = useState([]);
  const [jobId,setJobId] = useState('');
  const [replace,setReplace] = useState(null);
  const [filter,setFilter] = useState('all');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [error,setError] = useState('');
  const all = employer ? [...data.applications, ...data.resumes].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)) : data.resumes;
  const visible = all.filter(r => filter==='all' || (r.resumeId ? 'application' : 'direct')===filter);

  function choose(next) {
    const issue = validFiles(next,!employer,employer);
    setError(issue);
    setMessage('');
    setFiles(issue ? [] : next);
  }

  async function upload(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const failed = [];
    let firstError = '';
    try {
      for (const file of files) {
        try {
          const body = fileForm(file, employer ? {jobId} : {replaceId:replace?.id});
          await api(employer ? '/employer/resumes' : '/student/resumes',{method:'POST',body});
        } catch (err) {
          firstError ||= file.name + ' · ' + err.message;
          failed.push(file);
        }
      }
      const completed = files.length - failed.length;
      if (failed.length) setError((employer ? completed + ' uploaded, ' + failed.length + ' failed. ' : '') + firstError);
      else {
        setMessage(replace ? 'Resume replaced.' : completed + (completed===1 ? ' resume uploaded.' : ' resumes uploaded.'));
        setReplace(null);
      }
      setFiles(failed);
      if (completed) await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove(item) {
    if (!window.confirm('Remove ' + item.filename + ' from your resumes? Existing applications keep their original CV.')) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api('/student/resumes/' + item.id,{method:'DELETE'});
      if (replace?.id===item.id) setReplace(null);
      await refresh();
      setMessage('Resume removed.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="resume-layout">
    <form className="panel form-panel" onSubmit={upload}>
      <fieldset className="form-section" disabled={busy}>
        <h2>{employer ? 'Upload resumes' : replace ? 'Replace resume' : 'Upload a resume'}</h2>
        <p className="muted">{employer ? 'Upload one or more PDFs, then open Screening to compare them with a vacancy.' : replace ? 'Replacing ' + replace.filename : 'Save a CV here to reuse it when you apply.'}</p>
        {employer && <Field label="Associate with a vacancy" hint="Optional"><select value={jobId} onChange={e=>setJobId(e.target.value)}>
          <option value="">General upload</option>
          {data.jobs.map(item => <option key={item.id} value={item.id}>{item.title} · {item.company}</option>)}
        </select></Field>}
        <FilePicker files={files} onFiles={choose} multiple={employer} allowDocx={!employer} disabled={busy}/>
      </fieldset>
      <Message error={error} success={message}/>
      <div className="actions">
        <button className="primary-button" disabled={busy || !files.length}>{busy ? 'Uploading…' : employer ? 'Upload resumes' : replace ? 'Replace resume' : 'Upload resume'} <Icon name="upload" size={17}/></button>
        {replace && <button type="button" className="secondary-button" disabled={busy} onClick={()=>{ setReplace(null); choose([]); }}>Cancel</button>}
      </div>
    </form>
    <section className="panel inbox-panel">
      <div className="inbox-heading"><div><h2>{employer ? 'Resume inbox' : 'My resumes'}</h2>
        <p className="muted">{employer ? 'Applications from candidates and direct uploads.' : 'Replacing or removing a CV leaves submitted applications unchanged.'}</p></div>
        {employer && <Field label="Show"><select value={filter} onChange={e=>setFilter(e.target.value)}>
          <option value="all">All resumes</option><option value="application">Applications</option><option value="direct">Direct uploads</option>
        </select></Field>}
      </div>
      {!visible.length && <p className="empty-state">No resumes to show.</p>}
      {visible.map(item => <div className="inbox-row" key={item.id}>
        <span className="summary-icon"><Icon name="file"/></span>
        <div className="record-details"><strong>{item.name || item.filename}</strong>
          {item.name && <span>{item.filename} · {item.email}</span>}
          <small>{employer && (item.name ? 'Application' : 'Direct upload') + ' · ' + (item.jobTitle || 'General') + ' · '}{date(item)}</small>
        </div>
        <div className="row-actions">
          <Download item={item}/>
          {!employer && <>
            <button className="download-link" disabled={busy} onClick={e=>{ setReplace(item); choose([]); e.currentTarget.closest('.resume-layout').querySelector('form').scrollIntoView({block:'nearest'}); }}>Replace</button>
            <button className="download-link danger" disabled={busy} onClick={()=>remove(item)}>Remove</button>
          </>}
        </div>
      </div>)}
    </section>
  </div>;
}
