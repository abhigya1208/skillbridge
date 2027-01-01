# SkillBridge AI

**Bridging Student Skills with Industry Opportunities**
B.Tech final-year project · V07 · Admin Portal and employer verification

Students can compare a PDF resume with a vacancy or a pasted description, save CVs and track applications. Verified employers can publish vacancies, manage applications, import PDFs, screen resumes and review shortlists. The project team reviews employer documents, manages accounts and handles student reports in a private admin portal. The Spring Boot service calculates all matches. Optional Google Gemini guidance is separate.

[V07 test report](V07-REPORT.md) · [Admin portal](http://127.0.0.1:5173/#/admin) · [Student portal](http://127.0.0.1:5173/#/candidate) · [Employer portal](http://127.0.0.1:5173/#/employer)

## Start on the configured Windows computer

Open the project folder containing `package.json` and `backend` in VS Code. Select **Terminal → New Terminal** and use PowerShell. On a fresh checkout or after a dependency change, run `npm.cmd ci` once with the app stopped.

For the complete website, run this command in one terminal.

```powershell
npm.cmd start
```

Wait for **SkillBridge AI is running at http://127.0.0.1:4173**, then open [the website](http://127.0.0.1:4173/). Spring Boot serves the built React frontend and the API on this one port. The [admin portal](http://127.0.0.1:4173/#/admin) uses the same server.

To stop, press **Ctrl+C** in that terminal. If Windows asks `Terminate batch job (Y/N)?`, enter **Y**. Wait for the PowerShell prompt, then run `npm.cmd start` again to restart.

For live frontend editing, use `npm.cmd run dev` instead. The following addresses apply to development mode.

| Service | Local address |
| --- | --- |
| Website | [http://127.0.0.1:5173](http://127.0.0.1:5173) |
| Student portal | [http://127.0.0.1:5173/#/candidate](http://127.0.0.1:5173/#/candidate) |
| Employer portal | [http://127.0.0.1:5173/#/employer](http://127.0.0.1:5173/#/employer) |
| Admin portal | [http://127.0.0.1:5173/#/admin](http://127.0.0.1:5173/#/admin) |
| Spring Boot | http://127.0.0.1:8080 |
| Public API check | [http://127.0.0.1:8080/api/jobs](http://127.0.0.1:8080/api/jobs) |
| MySQL on this computer | `127.0.0.1:3317`, database `skillbridge` |
| Typical new MySQL installation | `127.0.0.1:3306`, database `skillbridge` |

The launcher recognizes the existing local setup under `%LOCALAPPDATA%\SkillBridgeAI`. It starts the configured MySQL instance if needed, reads `local.properties` outside Git, builds and tests Spring Boot, then starts Vite. The portable JDK and Maven there are optional on other computers. Vite proxies `/api` to Spring Boot. Use one browser hostname consistently for session cookies.

## First setup on another computer

### 1. Install prerequisites

Use VS Code with its integrated terminal, Git, Node.js 24 LTS or 22.12+, npm, a full JDK 21, Apache Maven 3.9+ and MySQL Community Server 8.4 with the MySQL client. Set `JAVA_HOME` to the JDK directory. Put Java, Maven, Node and MySQL on `PATH`. Restart VS Code after editing environment variables. The first installation needs network access for npm and Maven dependencies.

```powershell
git --version
node --version
npm.cmd --version
java -version
javac -version
mvn.cmd -version
mysql --version
```

Maven should report Java 21. On macOS or Linux, omit the `.cmd` suffixes. The examples below use Windows PowerShell.

### 2. Get the source

Use the checkout containing V07. If cloning after the team shares this version, run the following once.

```powershell
git clone https://github.com/abhigya1208/skillbridge.git
cd skillbridge
code .
```

In the terminal at the repository root, confirm `package.json` shows version `0.7.0`. Install dependencies.

```powershell
npm.cmd ci
```

### 3. Create a private database

Start MySQL using Windows **Services** or the MySQL installer. Connect as an administrator. Adjust the port if needed.

```powershell
mysql --host=127.0.0.1 --port=3306 --user=root --password
```

Enter the administrator password at the prompt. On a new installation, run these statements once. MySQL displays a generated password for the new account. Keep it in a private password manager. See the [MySQL CREATE USER reference](https://dev.mysql.com/doc/refman/8.4/en/create-user.html).

```sql
CREATE DATABASE skillbridge CHARACTER SET utf8mb4;
CREATE USER 'skillbridge'@'localhost' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
  ON skillbridge.* TO 'skillbridge'@'localhost';
EXIT;
```

For a **new database**, start Spring Boot after step 4. It runs `schema.sql`, `v07.sql` and `skills.sql` in order. No demo accounts or sample vacancies are added.

**Upgrading V06** • Stop the old app. Make a restorable backup of the database and the private resume directory. Keep both outside the checkout. The V06 application account normally lacks `ALTER`. Run the following once as the database administrator in the MySQL client, replacing the path with the absolute path to your checkout. Use forward slashes.

```sql
USE skillbridge;
SOURCE C:/path/to/skillbridge/backend/src/main/resources/v07.sql
```

The migration checks for existing columns and tables, so it can run again at startup. It extends `users` with an admin role and suspension flag, adds `employer_profiles.verification_status`, `jobs.removed_by_admin` and optional `resumes.private_content`, and creates `employer_verifications`, `verification_documents`, `reports` and `admin_audit_logs`. It keeps application history and existing files. All existing employers start as **Not submitted**. Their open jobs stay hidden until approval. A vacancy with an older company name must be updated to match the reviewed profile. Legacy sample jobs remain excluded.

### 4. Configure the backend terminal

Set these variables in the PowerShell terminal that will start the backend. The password prompt keeps the value out of command history. Repeat for a new terminal or configure equivalent private user environment variables outside the project.

```powershell
$env:DB_URL = 'jdbc:mysql://127.0.0.1:3306/skillbridge?connectionTimeZone=UTC'
$env:DB_USER = 'skillbridge'
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'MySQL application password' -AsSecureString)).Password
$env:RESUME_DIR = Join-Path $HOME '.skillbridge\resumes'
```

| Variable | Purpose |
| --- | --- |
| `DB_PASSWORD` | Required for the new database account. The configured Windows computer already has a private configuration. |
| `DB_URL`, `DB_USER` | Default to the local database on 3306 and the user `skillbridge`. Setting `DB_URL` overrides automatic selection of the portable Windows database. |
| `RESUME_DIR` | Optional private, writable storage. The default is `.skillbridge/resumes` in your home directory. Keep it outside the checkout and public folders. |
| `PORT` | Optional Spring port. Defaults to 8080 in development or 4173 for `npm start`. |
| `SKILLBRIDGE_API` | Optional Vite proxy target for separate terminals. The default is `http://127.0.0.1:8080`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | Dedicated admin email and BCrypt password hash. See the setup below. |
| `VERIFICATION_KEY` | Persistent Base64 key for verification documents and optional MySQL resume storage. |
| `MYSQL_RESUMES` | Defaults to `false` locally, `true` in Docker. Controls storage of new resumes. |
| `SERVER_ADDRESS`, `SECURE_COOKIES` | Default to `127.0.0.1` and `false` for local HTTP. Docker uses `0.0.0.0` and `true` behind HTTPS. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional server-side guidance settings. No key is needed for applications or matching. |

The launcher reads the process environment. A project `.env` file is unnecessary. Never put passwords, API keys or resumes in Git. No manual JWT secret is required for local use.

### Shared administrator and document storage

The [Admin Portal](http://127.0.0.1:5173/#/admin) uses the existing Spring Security session system. Only one shared admin is provisioned at startup. Use an email reserved for this account. A student or employer email cannot be promoted and public registration cannot create an admin.

**On the configured Windows computer** the account is already set up. Its email is `admin@skillbridge.local`. In a private PowerShell terminal as the Windows user who set it up, copy the password, paste it into the portal, then clear the clipboard. Keep the password in a team password manager.

```powershell
$admin = Import-Clixml "$env:LOCALAPPDATA\SkillBridgeAI\private\admin.xml"
$admin.GetNetworkCredential().Password | Set-Clipboard
```

```powershell
Set-Clipboard -Value ' '
Remove-Variable admin
```

The portable launcher reads `%LOCALAPPDATA%\SkillBridgeAI\private\admin.env` when using its local database settings. Explicit server environment settings take priority. The credential file uses [Windows user and computer protection](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/export-clixml). Keep the entire private directory out of Git and shared drives. The optional `scripts/setup-admin.ps1 -Email 'admin@skillbridge.local'` is for first-time provisioning on a portable installation with a built JAR. It refuses to overwrite existing settings.

**On a new installation** configure secrets in the same backend terminal as the database settings. Pick a unique password of at least 14 characters and at most 72 UTF-8 bytes. Use printable ASCII for the PowerShell pipeline. Generate a fresh key once per database. Store the email, hash and key securely outside the project and reload those same values on subsequent starts.

```powershell
mvn.cmd -f backend/pom.xml clean package
$env:ADMIN_EMAIL = 'admin@skillbridge.local'
$pw = [System.Net.NetworkCredential]::new('', (Read-Host 'New admin password' -AsSecureString)).Password
$env:ADMIN_PASSWORD_HASH = $pw | java -jar backend/target/skillbridge.jar --hash-admin
Remove-Variable pw
$env:VERIFICATION_KEY = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('base64'))"
```

The hash command reads the password from standard input. Keep the literal BCrypt hash, including its dollar signs. To rotate the login, replace the hash and restart the backend. Previous admin sessions are revoked. Update any saved password separately. Without both login settings the admin is disabled. An incomplete pair or invalid hash prevents startup.

**Keep the same `VERIFICATION_KEY` across restarts and deployments.** It is a Base64-encoded 32-byte random key. Losing it makes existing encrypted files unreadable. Keep a protected copy separate from database backups. Missing storage configuration disables verification uploads. `MYSQL_RESUMES=true` requires the key at startup. Never put any of these settings into Vite, a `VITE_` variable, frontend code or Git.

### 5. Start the project

**One terminal** runs the API and React development server together.

```powershell
npm.cmd run dev
```

**Two terminals** let you restart Spring Boot or Vite independently. Use this option if one service is already running. Both start in the project root.

Terminal 1 uses the variables from step 4. The launcher runs Maven tests, packages the JAR and starts Spring Boot on port 8080.

```powershell
npm.cmd run backend
```

Terminal 2 runs the React frontend on port 5173.

```powershell
npm.cmd run frontend
```

Open [SkillBridge AI](http://127.0.0.1:5173). A response of `[]` from [/api/jobs](http://127.0.0.1:8080/api/jobs) means the connection works and no open vacancies exist. Use the address printed by Vite if it chose another port.

For a local presentation with the frontend packaged into Spring Boot, run `npm.cmd start` in the configured backend terminal and open [http://127.0.0.1:4173](http://127.0.0.1:4173). This uses the same database.

For a manual Maven build on a standard installation with the variables set, use the following commands. Stop this manually launched JVM before another Maven build because it opens the JAR directly in `backend/target`.

```powershell
mvn.cmd -f backend/pom.xml clean package
java -jar backend/target/skillbridge.jar --server.port=8080
```

### 6. Stop and restart

Press **Ctrl+C** in the running terminal. With two terminals, stop each service separately. Confirm termination if the Windows shell asks. The local MySQL service can stay running. To restart, rerun the chosen start command in the configured terminal. Changes to Java, server environment variables or SQL require a backend restart. Vite reloads React edits automatically.

The npm launchers run each Spring Boot process from its own temporary copy of the JAR. This leaves Maven's `backend/target` directory available for the next clean build. The launcher removes its copy on normal shutdown. Let one build finish before starting another in the same checkout.

## Verification and moderation

- Employers can sign in, edit their profile and see verification progress before approval. Complete the name, company, designation and location. Choose a government ID and business proof, explain any alternative document and give consent. Use **synthetic files for demonstrations**. When using masked Aadhaar, conceal the first eight digits before upload. The portal does not automatically redact scans. Omit identity numbers from text fields.
- Upload two PDF, JPG or PNG files, up to 4 MB each. The backend validates file content, checks PDFs in a worker and decodes and re-encodes images. Images are limited to 12 megapixels. Treat all incoming files as untrusted and review them in an updated, isolated viewer.
- **Pending** files are encrypted with AES-GCM in MySQL. Only the submitting employer and admin can download them through authenticated endpoints. The admin must open both proofs before approval. Reject with a reason if information is missing or unmasked. **Rejected** employers can correct the issue and resubmit both documents.
- A decision, withdrawal following a profile change or expiry removes the files and alternative explanation from the active database. Pending requests expire after 30 days. Downloads stop at expiry. A cleanup task runs on startup and every minute while the service runs. Reviewers must delete local downloads after review. Protect backups and expire backup copies under a defined retention schedule.
- **Verified** employers can publish directly, review applications and screen resumes. Changing the name, company, website, designation, location or industry requires fresh verification. The badge records a manual document review. It gives no guarantee about an individual job.
- **Suspended** users lose access and must sign in again after restoration. An employer's prior verification state is preserved unless a pending request expires. Suspension hides vacancies. Admin removal keeps application history and prevents the employer reopening that job.
- Students can report a vacancy or its employer from the listing and detail screens. Complaints start as **Pending**. Admins review them, act on the vacancy or account as appropriate and change the complaint to **Resolved** or **Dismissed**. Changing a complaint status alone does not suspend an account.
- Decision metadata, rejection reasons and audit records remain after proof deletion. `admin_audit_logs` records actions, timestamps, actor and target IDs, including proof access, decisions, suspensions, restoration, removal and report handling. One shared account cannot identify which team member acted.

## Demonstration workflow

Use three separate browser profiles for the employer, admin and student. Tabs in the same profile share session cookies.

1. Register an **Employer**, complete **My profile** and submit two synthetic documents under **Verification**. In **Admin → Verification Requests**, open each document and approve the request. Return to the employer and refresh the status.
2. Publish a vacancy with specific comma-separated skills, such as Java, SQL and Git. Register a **Student** with a different email and find the vacancy. Check the verified badge.
3. Open **Resume analysis**, select the vacancy and a text-based PDF, then choose **Generate analysis**. Try **External description** to compare a different role. A guest can also analyze one PDF.
4. Choose **Submit application** while signed in. **My applications** shows the current status. Replacing or removing a saved CV preserves the version already submitted.
5. Open the employer's **Applicants** tab to download the CV. Use **Resumes** to upload additional PDFs for the vacancy. General uploads can be included explicitly.
6. Open **Screening**, select a vacancy and run the comparison. Review matches, missing skills, rank, average and frequent gaps. Shortlisting an application updates the student's status. A direct upload has a separate shortlist decision for each vacancy. Further decisions are available under **Applicants**.
7. As a student, report the vacancy or employer. In **Admin → Reports**, review the complaint. Try suspending and restoring a test employer, removing the vacancy and resolving the complaint. Check visibility from the student's browser after each change.

## Analysis and privacy

**Job match = 100 × distinct matching skills ÷ distinct required skills**, rounded to two decimal places. Four of six gives 66.67%. Aliases such as JS and JavaScript count once. Extra skills do not change the score. When no requirements are recognized the score is unavailable. The score measures skill mentions. Review proficiency separately.

Spring Boot and PDFBox parse one document per isolated Java worker. Each file is limited to 8 MB and each PDF to 20 pages. Text extraction supports up to 100,000 characters. Workers have a 128 MB heap, a 12-second deadline and two shared slots. Scans need a text layer. DOCX is supported for student storage and applications. DOCX and unreadable PDFs require manual review during screening. Names and section detection are best-effort.

Screening processes groups of up to five files per request. Equal percentages share a rank. The average uses only numeric matches, including genuine zeroes. The five most frequent missing skills use the same scored set. Screening results are recalculated on demand. Only human decisions change statuses. General uploads and applications are scoped to the employer who owns them.

## Activate Gemini later

Use [Google AI Studio](https://aistudio.google.com/apikey) to create a key. Follow [Google's API key guidance](https://ai.google.dev/gemini-api/docs/api-key). Stop Spring Boot and set the following variable in the backend terminal.

```powershell
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new('', (Read-Host 'Gemini API key' -AsSecureString)).Password
```

Restart using `npm.cmd run backend` if Vite is separate, or `npm.cmd run dev` for both. For a persistent setting use Windows **Edit environment variables for your account**, add `GEMINI_API_KEY` and reopen VS Code. Never use a `VITE_` prefix. No source change is needed. The default is [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite). An optional `GEMINI_MODEL` must support structured output.

Sign in as a student and run a new analysis. Review the proposed role and skill lists, optionally include background labels, then consent to share them with Google Gemini. The PDF, raw resume sections, full job description, contact fields and match percentage are excluded. Review free-text job titles and skill labels for sensitive content. The account-bound preview expires after 15 minutes, a successful request or a restart. Guidance is advisory and may contain errors. Usage depends on Google's terms, quotas and pricing.

Without a key, the results page explains why AI guidance is unavailable. Provider errors, invalid replies and timeouts leave the calculated match available. No fallback advice is fabricated.

## Run the tests

```powershell
npm.cmd run build
npm.cmd audit
mvn.cmd -f backend/pom.xml test
```

The Java tests exercise matching, parsing, privacy, structured responses and provider failures with a local HTTP test server. They require no Gemini key. On the configured Windows machine, `npm.cmd run backend` also runs these tests with the bundled JDK and Maven.

**API tests create accounts, private files and application records. Use a separate test database and directory.** The test client is fixed to `http://127.0.0.1:18081/api`. Stop any other Spring process using the same build directory first.

Create a separate local schema such as `skillbridge_check` with its own account, following step 3. In a new terminal, repeat step 4 with the **test** database, a separate verification key, `qa-admin@example.test` as `ADMIN_EMAIL` and a dedicated test password. Do not reuse the shared admin password. Leave Gemini unset. Start MySQL first and set these options before launching the test backend.

```powershell
$env:RESUME_DIR = Join-Path $HOME '.skillbridge\check-resumes'
$env:MYSQL_RESUMES = 'true'
$env:PORT = '18081'
npm.cmd run backend
```

In another terminal, use the same dedicated test login. The test runner reads the password only for this test session.

```powershell
$env:ADMIN_EMAIL = 'qa-admin@example.test'
$env:SB_TEST_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Test admin password' -AsSecureString)).Password
npm.cmd run test:api
Remove-Item Env:SB_TEST_ADMIN_PASSWORD
```

Stop the test server and close its terminal before starting the normal app. The suite creates disposable records and does not reset the database.

## Vercel and Render setup

Use a private staging environment and synthetic data first. The hosted services and Docker image still need deployment testing.

1. Prepare a reachable, restricted MySQL 8.4 database with encrypted transport, sufficient packet size for stored files and backups. Use a JDBC URL with `sslMode=VERIFY_IDENTITY` and the provider's trusted certificate configuration. Use the migration instructions above if upgrading existing data.
2. Create a [Render web service](https://render.com/docs/web-services) from the repository. Set **Root Directory** to `backend`, choose Docker and use `./Dockerfile`. The image builds with Java 21 and Maven. It binds to `0.0.0.0` on the supplied `PORT` and enables secure cookies. Set the health check to `/api/jobs`.
3. Set `DB_URL`, `DB_USER`, `DB_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` and `VERIFICATION_KEY` in the backend's secret settings. Keep `SECURE_COOKIES=true` and `MYSQL_RESUMES=true`. Add `GEMINI_API_KEY` only if using the optional guidance service. Keep a single backend instance for the current in-memory security and analysis state.
4. New resumes in this configuration are encrypted in MySQL. [Render's local filesystem is ephemeral by default](https://render.com/docs/disks). Existing V06 files in `RESUME_DIR` are **not copied automatically**. Preserve the original private folder and arrange durable private storage or a tested migration of those files before moving existing data. Ensure `RESUME_DIR` is writable for temporary work.
5. In `vercel.json`, replace `replace-with-render-host.invalid` with your actual Render hostname, keeping `/api/:path*` in the destination. Import the project root into Vercel as Vite. Use `npm ci`, `npm run build` and output `dist`. No backend secrets belong in Vercel's frontend environment. The [external rewrite](https://vercel.com/docs/routing/rewrites) keeps browser requests on the frontend origin.
6. Check HTTPS, the proxied `/api/jobs`, sticky login after refresh, logout, uploads at the allowed sizes, document deletion, student reporting and suspension on staging. Verify backup recovery, private download permissions, provider request limits and data retention before using real documents. Keep the project local until these checks pass.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `npm.ps1` is blocked | Use `npm.cmd` in PowerShell. |
| Java or Maven missing | Check `JAVA_HOME`, `PATH` and `mvn.cmd -version`. Reopen VS Code after changes. Use JDK 21. |
| npm or Maven cannot download packages | Check internet or proxy access. Retry `npm.cmd ci` or the Maven command. Keep the lockfile. |
| MySQL connection refused | Check the Windows service and port. Run `Test-NetConnection 127.0.0.1 -Port 3306` or use 3317 on the configured computer. |
| Access denied or unknown database | Verify the schema, account grants and password using `mysql -h 127.0.0.1 -P 3306 -u skillbridge -p skillbridge`. Set the variables in the backend terminal. |
| Port in use | Check `Get-NetTCPConnection -State Listen -LocalPort 4173,8080,5173`. Use the existing server or press Ctrl+C in its terminal before restarting. For a different API port set `$env:PORT = '8081'` and, if Vite is separate, `$env:SKILLBRIDGE_API = 'http://127.0.0.1:8081'` in its terminal. |
| Maven cannot delete `backend/target/skillbridge.jar` | Stop any older launcher or direct `java -jar backend/target/skillbridge.jar` process for this checkout with Ctrl+C. Wait for the prompt and use `npm.cmd start`. Avoid ending unrelated Java processes. |
| Website opens but API fails | Check `/api/jobs` directly on 8080, wait for Spring startup and verify the Vite proxy. Use one hostname throughout. |
| Cannot sign in | Check the selected role, email and cookies. Allow a minute after repeated attempts. Use separate browser profiles for different accounts. |
| Upload or parsing rejected | Check size, format, page count, encryption and selectable text. Export a fresh PDF and retry. An inaccessible saved file can also indicate a changed `RESUME_DIR`. |
| Admin cannot sign in | Use `#/admin`, verify the email and complete BCrypt hash in the backend settings, then restart Spring. Keep the original storage key. |
| V07 migration denied | Back up the database, run `v07.sql` once with an account that has ALTER privileges, then restart. |
| Employer cannot publish | Check verification status and refresh after approval. A changed company or identity needs a new review. |
| Proof storage unavailable | Check the original `VERIFICATION_KEY` and restart the backend. Files are intentionally unavailable after review or expiry. |
| Gemini unavailable | Verify the backend environment, restart Spring, run a new match with recognizable requirements and review the provider quota. The app still supports screening and applications. |

## Project structure

- `src/` contains React screens, the API client, Tailwind CSS and local styling.
- `backend/src/main/java/in/skillbridge/` contains Spring Security, JWT, controllers, private file handling, PDF parsing, matching and guidance.
- `backend/src/main/resources/` contains the database schema, skill dictionary and Spring configuration.
- `backend/src/test/` and `backend/test/workflows.mjs` contain Java and HTTP integration tests.
- `scripts/start.mjs` starts the local services. `vite.config.js` routes API requests during development.

Keep the app on loopback for the presentation. See the [V07 test report](V07-REPORT.md) for verified scenarios and remaining checks. The [V06 report](V06-REPORT.md) describes the earlier release.
