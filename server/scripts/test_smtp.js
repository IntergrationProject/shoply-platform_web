const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { createSmtpTransporter } = require('../utils/sendEmail');

(async () => {
  const transporter = createSmtpTransporter();
  if (!transporter) {
    console.error('❌ SMTP non configuré : vérifiez SMTP_USER et SMTP_PASS dans server/.env');
    process.exit(1);
  }

  try {
    await transporter.verify();
    const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(process.env.SMTP_PORT) || 465;
    console.log(`✅ Connexion SMTP vérifiée avec succès (${host}:${port})`);
    process.exit(0);
  } catch (err) {
    console.error(`❌ Échec de vérification SMTP : ${err.message}`);
    process.exit(1);
  }
})();
