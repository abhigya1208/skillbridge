# SkillBridge AI V07 verification report

**Local release 0.7.0** · 2 January 2027

The existing React and Tailwind website now has a [private administration area](http://127.0.0.1:5173/#/admin). Spring Boot enforces the employer review decision on authenticated requests using Spring Security, JWT and current MySQL account records. The project team can review proof, act on reports, suspend or restore accounts and remove jobs. Only active, verified companies can publish jobs or access recruiting tools.

## What was checked

| Check | Local result |
| --- | --- |
| Fresh database | Ran all three SQL initializers twice on an empty MySQL schema. Both runs produced 14 tables, 175 skills, zero users and zero jobs. |
| Upgrade from V06 | A synthetic existing employer and vacancy survived the migration. The open job disappeared from the public feed until verification. Backed up the configured database and checked counts of users, profiles, vacancies, applications and resumes before provisioning the new admin. No change in those counts. |
| Java build | Maven packaged the application. All 13 Java tests passed with no failures, errors or skips. |
| React build | Vite built 44 modules. npm audit reported zero known vulnerabilities at the time of the check. |
| Account protection | HTTP tests covered restricted registration, role separation, approval requirements, student and employer suspension and restoration, invalidated sessions and authenticated access to private files. |
| Verification | Tested synthetic PDF, JPEG and PNG submissions, invalid inputs, consent, alternative proof, rejection with a reason, resubmission, approval, removal of stored proof and loss of privileges after a company change. |
| Retention | Backdated a synthetic request in the isolated database. The scheduled task recorded expiry, deleted both files and returned the employer to Not submitted. Audit rows also recorded document access, decisions, status changes and vacancy removals. |
| Student and recruiter workflows | HTTP checks passed for registration and profiles, jobs, applications, PDF analysis, normalized matches, screening, ranking, analytics, shortlisting and resource ownership. Reports for both jobs and employers reached the admin. Tested pending, resolved and dismissed states. |
| Browser | Ran a Chrome walkthrough with independent admin, employer and student sessions. Checked forms, downloads, decisions, reports on listings and details, student search, moderation and logout. Inspected layouts at 320, 390, 768 and 1366 CSS pixels. No page errors or horizontal overflow were observed in the checked screens. |
| Configured computer | Started the normal site with `npm.cmd run dev`. Signed in with the provisioned administrator, refreshed the dashboard to check session persistence, and logged out. |

The HTTP and browser workflow tests used synthetic accounts and documents on a separate local backend and database. See the [README](README.md) for setup, repeatable Java and HTTP tests, administrator configuration and deployment instructions.

## Operating limits

- A badge confirms manual review of the employer's submitted documents. Each job still needs independent judgment. Reviewers must check masking and delete any local copies after use. No automated identity verification or redaction is performed.
- The shared account records actions under one admin identity. It cannot establish which project member performed an action.
- Retain the private storage key and back it up separately from MySQL. Files deleted from the live database can remain in backups until those expire. Use synthetic documents for demonstrations.
- Local disk resumes remain in their original folder. Enabling encrypted MySQL resume storage affects new uploads. Plan a separate migration or persistent private storage for older files before moving servers.
- No live Gemini call, Docker image build, public deployment, cloud load test or independent security assessment was performed. Replace the placeholder Render hostname in `vercel.json` before staging. Verify HTTPS, cookies, proxy upload limits, data recovery and retention there before collecting real identity documents.
