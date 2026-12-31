const nodemailer = require('nodemailer');

let cachedTransporter = null;

async function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    return cachedTransporter;
  }

  // Fallback JSON transport in local dev / tests when SMTP is unset
  cachedTransporter = nodemailer.createTransport({ jsonTransport: true });
  return cachedTransporter;
}

async function sendCompanyEmail({ to, subject, text, html }) {
  const transporter = await getTransporter();
  const from = process.env.EMAIL_FROM || 'M&M Connect <personal@m-m.co.at>';
  return transporter.sendMail({ from, to, subject, text, html });
}

module.exports = { sendCompanyEmail };

