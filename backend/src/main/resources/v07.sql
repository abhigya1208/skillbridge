-- Safe on repeat startup. Existing rows start with no verified privileges.
SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='users' AND column_name='role' AND column_type LIKE '%ADMIN%'),
    'DO 0', 'ALTER TABLE users MODIFY COLUMN role ENUM(''STUDENT'',''EMPLOYER'',''ADMIN'') NOT NULL');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='users' AND column_name='suspended'),
    'DO 0', 'ALTER TABLE users ADD COLUMN suspended BOOLEAN NOT NULL DEFAULT FALSE');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='employer_profiles' AND column_name='verification_status'),
    'DO 0', 'ALTER TABLE employer_profiles ADD COLUMN verification_status ENUM(''NOT_SUBMITTED'',''PENDING'',''VERIFIED'',''REJECTED'',''CORRECTION_REQUESTED'') NOT NULL DEFAULT ''NOT_SUBMITTED''');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='jobs' AND column_name='removed_by_admin'),
    'DO 0', 'ALTER TABLE jobs ADD COLUMN removed_by_admin BOOLEAN NOT NULL DEFAULT FALSE');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='resumes' AND column_name='private_content'),
    'DO 0', 'ALTER TABLE resumes ADD COLUMN private_content LONGBLOB NULL');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

CREATE TABLE IF NOT EXISTS employer_verifications (
    id VARCHAR(36) PRIMARY KEY,
    employer_id VARCHAR(36) NOT NULL,
    identity_type VARCHAR(30) NOT NULL,
    business_type VARCHAR(30) NOT NULL,
    explanation VARCHAR(500),
    consent_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    expires_at TIMESTAMP(3) NOT NULL,
    status ENUM('PENDING','VERIFIED','REJECTED','EXPIRED','WITHDRAWN','CORRECTION_REQUESTED') NOT NULL DEFAULT 'PENDING',
    reason VARCHAR(500),
    reviewed_at TIMESTAMP(3),
    reviewer_id VARCHAR(36),
    INDEX (employer_id,consent_at),
    INDEX (status,expires_at),
    FOREIGN KEY (employer_id) REFERENCES users(id),
    FOREIGN KEY (reviewer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS verification_documents (
    id VARCHAR(36) PRIMARY KEY,
    request_id VARCHAR(36) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    media_type VARCHAR(30) NOT NULL,
    ciphertext MEDIUMBLOB NOT NULL,
    UNIQUE (request_id,kind),
    FOREIGN KEY (request_id) REFERENCES employer_verifications(id)
);

CREATE TABLE IF NOT EXISTS reports (
    id VARCHAR(36) PRIMARY KEY,
    student_id VARCHAR(36) NOT NULL,
    job_id VARCHAR(36) NOT NULL,
    employer_id VARCHAR(36) NOT NULL,
    target ENUM('JOB','EMPLOYER') NOT NULL,
    category VARCHAR(50) NOT NULL,
    details VARCHAR(1000) NOT NULL,
    job_title VARCHAR(100) NOT NULL,
    company VARCHAR(100) NOT NULL,
    status ENUM('PENDING','RESOLVED','DISMISSED') NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
    INDEX(status,created_at),
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (job_id) REFERENCES jobs(id),
    FOREIGN KEY (employer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    actor_id VARCHAR(36),
    action VARCHAR(50) NOT NULL,
    target_id VARCHAR(36) NOT NULL,
    created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    FOREIGN KEY (actor_id) REFERENCES users(id)
);
