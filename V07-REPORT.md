# SkillBridge AI V07 verification report

**Local release 0.7.0** · 2 January 2027

The existing React and Tailwind website now has a [private administration area](http://127.0.0.1:5173/#/admin). Spring Boot enforces the employer review decision on authenticated requests using Spring Security, JWT and current MySQL account records. The project team can review proof, act on reports, suspend or restore accounts and remove jobs. Only active, verified companies can publish jobs or access recruiting tools.

## What was checked

| Check | Local result |
| --- | --- |
| Fresh database | Ran the four SQL initializers twice on an empty MySQL schema. Both runs produced 15 tables, 175 skills, zero users and zero jobs. |
| Upgrade from V06 | A synthetic existing employer and vacancy survived the migration. The open job disappeared from the public feed until verification. Backed up the configured database and checked counts of users, profiles, vacancies, applications and resumes before provisioning the new admin. No change in those counts. |
| Employer registration upgrade | The test database retained eight approved employer profiles, including the pre-upgrade login fixture. Verified that the fixture could sign in without submitting documents. Backed up the configured local database. All 14 original tables retained their row counts after the new migration. |
| Java build | Maven packaged the application. All 13 Java tests passed with no failures, errors or skips. |
| React build | Vite built 44 modules. npm audit reported zero known vulnerabilities at the time of the check. |
| Account protection | HTTP tests covered restricted registration, role separation, approval requirements, student and employer suspension and restoration, invalidated sessions and authenticated access to private files. |
| Verification | Used synthetic PDF, JPG and JPEG files. Tested three and eight proofs, both GST choices, preview, replacement, removal, invalid formats including PNG, size and consent checks, duplicate emails and rejection of a visible 12-digit pattern in a PDF. Exercised pending, correction, rejection, resubmission and approval. Verified proof removal after decisions. |
| Employer access | Checked restricted resubmission, denial of portal access before approval, sign-in after approval, invalid current password and confirmation, session revocation, new password login and loss of privileges after a company change. A simulated pre-upgrade session was revoked on approval. |
| Retention | Confirmed a synthetic upload had a 30-minute expiry and encrypted content. Backdated that test row and confirmed the scheduler removed it. The earlier V07 expiry test also removed pending proofs at the 30-day cutoff. Audit rows recorded document access, decisions, password changes, suspensions, restoration and removals. |
| Student and recruiter workflows | HTTP checks passed for registration and profiles, jobs, applications, PDF analysis, normalized matches, screening, ranking, analytics, shortlisting and resource ownership. Reports for both jobs and employers reached the admin. Tested pending, resolved and dismissed states. |
| Browser | Ran a Chrome walkthrough with independent admin, employer and student sessions. Checked forms, downloads, decisions, reports on listings and details, student search, moderation and logout. Inspected layouts at 320, 390, 768 and 1366 CSS pixels. No page errors or horizontal overflow were observed in the checked screens. |
| Configured computer | Started the updated site with `npm.cmd start`. Chrome loaded all four screens on port 4173 and opened the updated employer form, including the GST branch and mandatory upload checks. Tests that create users ran on a separate database. |

The HTTP and browser workflow tests used synthetic accounts and documents on a separate local backend and database. See the [README](README.md) for setup, repeatable Java and HTTP tests, administrator configuration and deployment instructions.

## Operating limits

- A badge records manual review of the employer's submitted documents. Only synthetic documents were used. No real Aadhaar signatures were checked. Each job still needs independent judgment. Reviewers must check masking and delete any local copies after use. No automated identity verification or redaction is performed.
- The shared account records actions under one admin identity. It cannot establish which project member performed an action.
- Retain the private storage key and back it up separately from MySQL. Files deleted from the live database can remain in backups until those expire. Use synthetic documents for demonstrations.
- Local disk resumes remain in their original folder. Enabling encrypted MySQL resume storage affects new uploads. Plan a separate migration or persistent private storage for older files before moving servers.
- No live Gemini call, Docker image build, public deployment, cloud load test or independent security assessment was performed. Replace the placeholder Render hostname in `vercel.json` before staging. Verify HTTPS, cookies, proxy upload limits, data recovery and retention there before collecting real identity documents.
