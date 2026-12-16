-- Run manually against your SAANE database after replacing the email.
-- The target user must already exist and have completed email verification.
-- This is the only initial promotion path; there is no public promotion endpoint.
INSERT INTO platform_administrators (user_id, access_level, is_active)
SELECT id, 'super_admin', true
FROM users
WHERE lower(email) = lower('YOUR_VERIFIED_ADMIN_EMAIL@example.com')
  AND email_verified_at IS NOT NULL
  AND status = 'active'
  AND is_active = true
ON CONFLICT (user_id)
DO UPDATE SET access_level = 'super_admin', is_active = true;

-- Confirm exactly which account has platform access:
SELECT u.id, u.email, pa.access_level, pa.is_active, pa.created_at
FROM platform_administrators pa
JOIN users u ON u.id = pa.user_id
WHERE lower(u.email) = lower('YOUR_VERIFIED_ADMIN_EMAIL@example.com');
