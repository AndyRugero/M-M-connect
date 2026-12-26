-- Dev seed for M&M Connect (numeric PIN for all dev accounts: 123456)
-- bcrypt hash for '123456' (10 rounds)

INSERT INTO users (email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language)
VALUES
  (
    'admin@m-m.co.at',
    'backoffice',
    'BACKOFFICE',
    'M&M',
    '+43 664 461 3282',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'admin',
    ARRAY['Büro', 'Service', 'Logistik'],
    'de'
  ),
  (
    'lukas.steindl@m-m.co.at',
    'lukas',
    'Lukas',
    'Steindl',
    '+43 660 7654321',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'staff',
    ARRAY['Service', 'Koch', 'Küchenhilfe'],
    'de'
  ),
  (
    'osman.maulid@m-m.co.at',
    'osman',
    'Osman',
    'Maulid',
    '+43 660 4829130',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'staff',
    ARRAY['Koch', 'Küchenhilfe', 'Service'],
    'de'
  ),
  (
    'yosef.nigevan@m-m.co.at',
    'yosef',
    'Yosef',
    'Nigevan',
    '+43 664 9812233',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'staff',
    ARRAY['Logistik', 'Service', 'Abwasch'],
    'de'
  ),
  (
    'berrin.erpolat@m-m.co.at',
    'berrin',
    'Berrin',
    'Erpolat',
    '+43 676 4451120',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'staff',
    ARRAY['Service', 'Garderobe'],
    'de'
  )
ON CONFLICT (email) DO NOTHING;
