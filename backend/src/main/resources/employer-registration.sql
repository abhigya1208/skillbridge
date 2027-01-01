-- Extend existing V07 installations without changing prior decisions or document IDs.
SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='employer_profiles' AND column_name='mobile'),
    'DO 0', 'ALTER TABLE employer_profiles ADD COLUMN mobile VARCHAR(16) NULL');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='employer_profiles' AND column_name='business_address'),
    'DO 0', 'ALTER TABLE employer_profiles ADD COLUMN business_address VARCHAR(300) NULL');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='employer_profiles' AND column_name='verification_status' AND column_type LIKE '%CORRECTION_REQUESTED%'),
    'DO 0', 'ALTER TABLE employer_profiles MODIFY COLUMN verification_status ENUM(''NOT_SUBMITTED'',''PENDING'',''VERIFIED'',''REJECTED'',''CORRECTION_REQUESTED'') NOT NULL DEFAULT ''NOT_SUBMITTED''');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='employer_verifications' AND column_name='status' AND column_type LIKE '%CORRECTION_REQUESTED%'),
    'DO 0', 'ALTER TABLE employer_verifications MODIFY COLUMN status ENUM(''PENDING'',''VERIFIED'',''REJECTED'',''EXPIRED'',''WITHDRAWN'',''CORRECTION_REQUESTED'') NOT NULL DEFAULT ''PENDING''');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

SET @sb_ddl = IF(EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name='verification_documents' AND column_name='kind' AND data_type='varchar'),
    'DO 0', 'ALTER TABLE verification_documents MODIFY COLUMN kind VARCHAR(16) NOT NULL');
PREPARE sb_change FROM @sb_ddl;
EXECUTE sb_change;
DEALLOCATE PREPARE sb_change;

-- Short-lived encrypted files. No account or verification request until final submission.
CREATE TABLE IF NOT EXISTS verification_uploads (
    id VARCHAR(36) PRIMARY KEY,
    owner_hash CHAR(64) NOT NULL,
    kind VARCHAR(16) NOT NULL,
    media_type VARCHAR(30) NOT NULL,
    ciphertext MEDIUMBLOB NOT NULL,
    expires_at TIMESTAMP(3) NOT NULL,
    INDEX(expires_at)
);
