import React, { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Download, Field, Message } from './ui';
import { summarize } from './screening.js';

export function Screening({ data, refresh }) {
  const [selected,setSelected] = useState('');
  const [general,setGeneral] = useState(false);
  const job = data.jobs.find(item=>item.id===selected) || data.jobs[0];
  const entries = job ? [...data.applications.filter(item=>item.jobId===job.id),
    ...data.resumes.filter(item=>item.jobId===job.id || (general && !item.jobId))] : [];
  const identity = JSON.stringify([job?.id,job?.description,job?.skills,entries.map(item=>item.id)]);
  return <section className="panel inbox-panel screening">
    <h2>Resume screening</h2>
    <p className="muted">Compare applications and direct uploads with one vacancy. Review each CV before deciding who to shortlist.</p>
    {!job ? <p className="empty-state">Publish a vacancy to start screening.</p> : <>
      <Field label="Vacancy"><select value={job.id} onChange={e=>setSelected(e.target.value)}>
        {data.jobs.map(item=><option key={item.id} value={item.id}>{item.title} · {item.location}{item.status==='CLOSED' ? ' · Closed' : ''}</option>)}
      </select></Field>
      {data.resumes.some(item=>!item.jobId) && <label className="include-general">
        <input type="checkbox" checked={general} onChange={e=>setGeneral(e.target.checked)}/> Include general uploads
      </label>}
      {entries.length ? <Batch key={identity} entries={entries} jobId={job.id} refresh={refresh}/> :
        <p className="empty-state">No resumes for this vacancy yet. Add PDFs in Resumes or wait for applications.</p>}
    </>}
  </section>;
}

function Batch({ entries, jobId, refresh }) {
  const [rows,setRows] = useState(null);
  const [error,setError] = useState('');
  const [progress,setProgress] = useState(null);
  const [saving,setSaving] = useState(false);
  const request = useRef(null);
  const route = '/employer/jobs/'+jobId;
  const running = progress!==null;
  useEffect(()=>()=>request.current?.abort(),[]);

  async function screen() {
    const controller = new AbortController();
    request.current = controller;
    const {signal} = controller;
    setProgress(0);
    setError('');
    setRows(null);
    try {
      const results = [];
      let requirements;
      for (let offset=0;offset<entries.length;offset+=5) {
        const batch = entries.slice(offset,offset+5);
        const resumeIds = batch.map(item=>item.resumeId || item.id);
        const response = await api(route+'/screening',{method:'POST',body:{resumeIds},signal});
        if (signal.aborted) return;
        for (const result of response) {
          if (result.matchPercentage!=null) {
            const skills = JSON.stringify([...result.matchingSkills,...result.missingSkills].sort());
            if (requirements && skills!==requirements) throw new Error('The vacancy changed. Refresh the dashboard and screen again.');
            requirements = skills;
          }
          const entry = batch.find(item=>(item.resumeId || item.id)===result.resumeId);
          results.push({...entry,...result,applicationId:entry.resumeId ? entry.id : null});
        }
        setProgress(results.length);
      }
      setRows(results);
    } catch (err) {
      if (!signal.aborted) setError(err.message);
    } finally { setProgress(null); }
  }

  async function shortlist(row) {
    const selected = !row.shortlisted;
    const status = selected ? 'Shortlisted' : 'Under Review';
    setSaving(true);
    setError('');
    try {
      if (row.applicationId) {
        await api('/employer/applications/'+row.applicationId+'?status='+encodeURIComponent(status),{method:'PATCH'});
      } else {
        await api(route+'/shortlist/'+row.resumeId+'?selected='+selected,{method:'PUT'});
      }
      setRows(prev=>prev.map(item=>item.resumeId===row.resumeId ? {...item,shortlisted:selected,status} : item));
      if (row.applicationId) await refresh();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }

  const stats = rows && summarize(rows);
  return <>
    <div className="actions">
      <button type="button" className="primary-button" disabled={running || saving} onClick={screen}>
        {running ? 'Screening…' : 'Screen '+entries.length+(entries.length===1 ? ' resume' : ' resumes')}
      </button>
      {running && <span role="status" className="muted">Reviewed {progress} of {entries.length}</span>}
    </div>
    <Message error={error}/>
    {stats && <>
      <h3>Screening summary</h3>
      <dl className="screening-summary" aria-live="polite">
        <div><dt>Scored</dt><dd>{stats.scored}</dd></div>
        <div><dt>Average match</dt><dd>{stats.average}</dd></div>
        <div><dt>Shortlisted</dt><dd>{stats.shortlisted}</dd></div>
        <div><dt>Manual review</dt><dd>{stats.manual}</dd></div>
      </dl>
      {stats.gaps.length>0 && <>
        <h4>Most common missing skills</h4>
        <div className="skill-list">{stats.gaps.map(([skill,count])=>
          <span className="skill" key={skill}>{skill} · {count} of {stats.scored}</span>)}</div>
      </>}
      <h3>Candidate ranking</h3>
      <p className="muted">Ranked by required skills mentioned in each PDF. Equal matches share a rank. Files for manual review stay outside the average.</p>
      {stats.results.map(row=><article key={row.resumeId} className="screening-row">
        <div className="inbox-row">
          <div className="record-details">
            <strong>{row.rank ? row.rank+'. ' : ''}{row.name || row.filename}</strong>
            <span>{row.applicationId ? 'Application · '+row.status : 'Direct upload'+(row.shortlisted ? ' · Shortlisted' : '')}</span>
            {row.name && <small>{row.filename}</small>}
          </div>
          <span className="count-label">{row.rank ? row.matchPercentage+'% match' : 'Manual review'}</span>
          <Download item={row}/>
          {(!row.applicationId || !['Rejected','Selected'].includes(row.status)) &&
            <button type="button" disabled={saving} className="secondary-button" onClick={()=>shortlist(row)}>
              {row.shortlisted ? (row.applicationId ? 'Move to review' : 'Remove from shortlist') : 'Shortlist'}
            </button>}
        </div>
        {row.rank ? <details>
          <summary>Skill comparison</summary>
          <p><strong>Matched</strong> {row.matchingSkills.join(', ') || 'None detected'}</p>
          <p><strong>Missing</strong> {row.missingSkills.join(', ') || 'None detected'}</p>
        </details> : <p className="muted">{row.error || 'No required skills detected.'}</p>}
      </article>)}
    </>}
  </>;
}
