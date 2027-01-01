CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY,
    email VARCHAR(200) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    password_hash VARCHAR(100),
    role ENUM('STUDENT','EMPLOYER','ADMIN') NOT NULL,
    suspended BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS student_profiles (
    user_id VARCHAR(36) PRIMARY KEY,
    college VARCHAR(150) DEFAULT '',
    course VARCHAR(100) DEFAULT '',
    branch VARCHAR(100) DEFAULT '',
    graduation_year VARCHAR(4) DEFAULT '',
    skills VARCHAR(400) DEFAULT '',
    phone VARCHAR(30) DEFAULT '',
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS employer_profiles (
    user_id VARCHAR(36) PRIMARY KEY,
    company VARCHAR(100) NOT NULL,
    designation VARCHAR(100) DEFAULT '',
    industry VARCHAR(100) DEFAULT '',
    location VARCHAR(100) DEFAULT '',
    website VARCHAR(240) DEFAULT '',
    mobile VARCHAR(16),
    business_address VARCHAR(300),
    verification_status ENUM('NOT_SUBMITTED','PENDING','VERIFIED','REJECTED','CORRECTION_REQUESTED') NOT NULL DEFAULT 'NOT_SUBMITTED',
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS jobs (
    id VARCHAR(36) PRIMARY KEY,
    employer_id VARCHAR(36) NOT NULL,
    title VARCHAR(100) NOT NULL,
    company VARCHAR(100) NOT NULL,
    location VARCHAR(100) NOT NULL,
    employment_type VARCHAR(20) NOT NULL,
    skills VARCHAR(400) NOT NULL,
    description TEXT NOT NULL,
    status ENUM('OPEN','CLOSED','DELETED') DEFAULT 'OPEN',
    sample BOOLEAN NOT NULL DEFAULT FALSE,
    removed_by_admin BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
    FOREIGN KEY (employer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS resumes (
    id VARCHAR(36) PRIMARY KEY,
    owner_id VARCHAR(36) NOT NULL,
    filename VARCHAR(220) NOT NULL,
    size_bytes BIGINT NOT NULL,
    job_id VARCHAR(36),
    kind ENUM('personal','direct') NOT NULL,
    removed BOOLEAN DEFAULT FALSE,
    private_content LONGBLOB NULL,
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
    FOREIGN KEY (owner_id) REFERENCES users(id),
    FOREIGN KEY (job_id) REFERENCES jobs(id)
);

CREATE TABLE IF NOT EXISTS applications (
    id VARCHAR(36) PRIMARY KEY,
    student_id VARCHAR(36) NOT NULL,
    job_id VARCHAR(36) NOT NULL,
    resume_id VARCHAR(36) NOT NULL,
    status ENUM('Submitted','Under Review','Shortlisted','Rejected','Selected') DEFAULT 'Submitted',
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
    UNIQUE (student_id,job_id),
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (job_id) REFERENCES jobs(id),
    FOREIGN KEY (resume_id) REFERENCES resumes(id)
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- Direct uploads have no student application. The same general CV may be
-- reviewed for more than one vacancy, with a separate decision for each.
CREATE TABLE IF NOT EXISTS direct_shortlists (
    job_id VARCHAR(36) NOT NULL,
    resume_id VARCHAR(36) NOT NULL,
    PRIMARY KEY (job_id,resume_id),
    FOREIGN KEY (job_id) REFERENCES jobs(id),
    FOREIGN KEY (resume_id) REFERENCES resumes(id)
);

CREATE TABLE IF NOT EXISTS skills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    category ENUM('TECHNICAL','SOFT') NOT NULL
);

CREATE TABLE IF NOT EXISTS skill_aliases (
    alias VARCHAR(80) PRIMARY KEY,
    skill_id INT NOT NULL,
    FOREIGN KEY (skill_id) REFERENCES skills(id)
);
