#!/usr/bin/env node
/**
 * M&M Connect — Safe, Idempotent Production Seed Script (Neon PostgreSQL)
 *
 * Ensures:
 *  1. company_settings row (id=1) with personal@m-m.co.at and Admin-Only registration lock.
 *  2. Configured backend Admin account(s) from backend/.env (ADMIN_EMAIL / ADMIN_PASSWORD).
 *  3. Pinned Geschäftsführer account: Maximillian Assmann (role_locked = TRUE).
 *  4. Optional sample workers when invoked with --with-demo-staff (npm run db:seed:demo).
 *
 * Safe to run repeatedly: never overwrites existing changed passwords for staff or CEO.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', 'backend', '.env') });

const db = require('../../backend/db');
const { hashPassword } = require('../../backend/utils/authHelper');
const { syncConfiguredAdminsToDb } = require('../../backend/config/adminAccounts');

const CEO_ID = '00000000-0000-4000-8000-000000000001';

const DEMO_WORKERS = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'lukas.steindl@m-m.co.at',
    username: 'lukas',
    firstName: 'Lukas',
    lastName: 'Steindl',
    phone: '+43 660 7654321',
    departments: ['Service', 'Koch', 'Küchenhilfe'],
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    email: 'osman.maulid@m-m.co.at',
    username: 'osman',
    firstName: 'Osman',
    lastName: 'Maulid',
    phone: '+43 660 4829130',
    departments: ['Koch', 'Küchenhilfe', 'Service'],
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    email: 'yosef.nigevan@m-m.co.at',
    username: 'yosef',
    firstName: 'Yosef',
    lastName: 'Nigevan',
    phone: '+43 664 9812233',
    departments: ['Logistik', 'Service', 'Abwasch'],
  },
  {
    id: '55555555-5555-4555-8555-555555555555',
    email: 'berrin.erpolat@m-m.co.at',
    username: 'berrin',
    firstName: 'Berrin',
    lastName: 'Erpolat',
    phone: '+43 676 4451120',
    departments: ['Service', 'Garderobe'],
  },
];

async function main() {
  const withDemoStaff = process.argv.includes('--with-demo-staff');
  console.log(`--- M&M Connect Seed (${withDemoStaff ? 'Production + Demo Staff' : 'Production Essentials'}) ---`);

  try {
    await db.connect();

    // 1. Ensure company_settings row exists with personal@m-m.co.at
    await db.run(
      `INSERT INTO company_settings (id, company_name, hours_report_email, allow_self_registration, availability_cutoff_day, availability_cutoff_time)
       VALUES (1, 'M&M Connect', 'personal@m-m.co.at', FALSE, 4, '14:30')
       ON CONFLICT (id) DO UPDATE SET
         hours_report_email = CASE
           WHEN LOWER(company_settings.hours_report_email) = 'stunden@m-m.co.at' THEN 'personal@m-m.co.at'
           ELSE company_settings.hours_report_email
         END,
         updated_at = NOW()`
    );
    console.log('  [OK] Company settings verified (hours_report_email -> personal@m-m.co.at)');

    // 2. Sync configured backend Admin account(s) (BACKOFFICE M&M from backend/.env)
    await syncConfiguredAdminsToDb(db);
    console.log('  [OK] Configured backend Admin account(s) synced');

    // 3. Upsert pinned Geschäftsführer (Maximillian Assmann) with locked role
    const ceoInitialPin = process.env.CEO_INITIAL_PIN || '123456';
    const ceoHash = await hashPassword(ceoInitialPin);

    const existingCeo = await db.get(
      `SELECT id FROM users WHERE id = $1 OR LOWER(username) = 'maximillian' OR LOWER(email) = 'maximillian.assmann@m-m.co.at'`,
      [CEO_ID]
    );

    if (existingCeo) {
      await db.run(
        `UPDATE users
           SET role = 'admin',
               title = 'Geschäftsführer',
               role_locked = TRUE,
               is_active = TRUE,
               updated_at = NOW()
         WHERE id = $1`,
        [existingCeo.id]
      );
      console.log('  [OK] Maximillian Assmann (Geschäftsführer, role_locked=TRUE) verified');
    } else {
      await db.run(
        `INSERT INTO users (
           id, email, username, first_name, last_name, phone, password_hash,
           role, title, role_locked, departments, preferred_language, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'admin', 'Geschäftsführer', TRUE, $8, 'de', TRUE)`,
        [
          CEO_ID,
          'maximillian.assmann@m-m.co.at',
          'maximillian',
          'Maximillian',
          'Assmann',
          '+43 676 9781869',
          ceoHash,
          ['Büro', 'Service', 'Logistik'],
        ]
      );
      console.log('  [OK] Maximillian Assmann (Geschäftsführer, role_locked=TRUE) created');
    }

    // 4. Optional demo staff for multi-device trial testing
    if (withDemoStaff) {
      const demoHash = await hashPassword('123456');
      for (const w of DEMO_WORKERS) {
        const res = await db.run(
          `INSERT INTO users (
             id, email, username, first_name, last_name, phone, password_hash,
             role, departments, preferred_language, is_active
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'staff', $8, 'de', TRUE)
           ON CONFLICT (email) DO NOTHING`,
          [w.id, w.email, w.username, w.firstName, w.lastName, w.phone, demoHash, w.departments]
        );
        console.log(
          `  [${res.changes ? 'ADDED' : 'EXISTS'}] Staff @${w.username} (${w.firstName} ${w.lastName})`
        );
      }
    }

    console.log('\nSeed complete.');
  } catch (err) {
    console.error(`\n[ERROR] Seed failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await db.close().catch(() => {});
  }
}

main();
