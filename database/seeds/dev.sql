-- Dev seed for M&M Connect (numeric PIN for all dev accounts: 123456)
-- bcrypt hash for '123456' (10 rounds)

INSERT INTO users (email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language)
VALUES
  (
    'andruge70@gmail.com',
    'andy',
    'Andy',
    'Rugero',
    '+43 676 9781869',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'admin',
    ARRAY['Büro', 'Service', 'Logistik'],
    'de'
  ),
  (
    'leitung@mm-catering.at',
    'miriam',
    'Miriam',
    'Maier',
    '+43 1 555 0100',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'admin',
    ARRAY['Büro'],
    'de'
  ),
  (
    'anna.service@mm-catering.at',
    'anna',
    'Anna',
    'Huber',
    '+43 660 1234567',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'staff',
    ARRAY['Service', 'Hostess'],
    'de'
  ),
  (
    'lukas.koch@mm-catering.at',
    'lukas',
    'Lukas',
    'Berger',
    '+43 660 7654321',
    '$2b$10$gBcxg7kK7sNCM/nHWOpOWOnHrJxcgC351n2bcHxAueSvRR0msOoo6',
    'staff',
    ARRAY['Koch', 'Küchenhilfe'],
    'en'
  )
ON CONFLICT (email) DO NOTHING;
