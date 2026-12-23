-- Dev seed for M&M Connect (password for all accounts: password123)
-- bcrypt hash for 'password123' (10 rounds)

INSERT INTO users (email, username, first_name, last_name, phone, password_hash, role, departments, preferred_language)
VALUES
  (
    'andruge70@gmail.com',
    'andy.admin',
    'Andy',
    'Rugero',
    '+43 676 9781869',
    '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    'admin',
    ARRAY['Büro', 'Service', 'Logistik'],
    'de'
  ),
  (
    'leitung@mm-catering.at',
    'mm.leitung',
    'Miriam',
    'Maier',
    '+43 1 555 0100',
    '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    'admin',
    ARRAY['Büro'],
    'de'
  ),
  (
    'anna.service@mm-catering.at',
    'anna.huber',
    'Anna',
    'Huber',
    '+43 660 1234567',
    '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    'staff',
    ARRAY['Service', 'Hostess'],
    'de'
  ),
  (
    'lukas.koch@mm-catering.at',
    'lukas.berger',
    'Lukas',
    'Berger',
    '+43 660 7654321',
    '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
    'staff',
    ARRAY['Koch', 'Küchenhilfe'],
    'en'
  )
ON CONFLICT (email) DO NOTHING;

