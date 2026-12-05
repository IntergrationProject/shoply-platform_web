const nodemailer = require('nodemailer');

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isProduction = () => process.env.NODE_ENV === 'production';

const getFromAddress = () => {
  if (process.env.SMTP_FROM) return process.env.SMTP_FROM.trim();
  if (process.env.SMTP_USER) return `Shoply <${process.env.SMTP_USER.trim()}>`;
  return 'Shoply <no-reply@shoply.tn>';
};

const isGmailHost = (host = '') => /gmail\.com$/i.test(String(host).trim());

const normalizeSmtpPass = (host, pass = '') => {
  const trimmed = String(pass).trim();
  return isGmailHost(host) ? trimmed.replace(/\s+/g, '') : trimmed;
};

const createSmtpTransporter = () => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;

  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT) || 465;
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE === 'true'
    : port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: normalizeSmtpPass(host, process.env.SMTP_PASS)
    }
  });
};

const getSenderObject = () => {
  const raw = getFromAddress();
  const match = raw.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || 'Shoply').trim(),
      email: match[2].trim()
    };
  }
  return { name: 'Shoply', email: raw.trim() };
};

const logEmailConfigStatus = () => {
  if (process.env.BREVO_API_KEY) {
    console.log('✅ [Email] Fournisseur configuré : Brevo HTTP API (HTTPS 443)');
    return;
  }
  if (process.env.RESEND_API_KEY) {
    console.log('✅ [Email] Fournisseur configuré : Resend HTTP API (HTTPS 443)');
    return;
  }
  if (process.env.EMAIL_WEBHOOK_URL) {
    console.log('✅ [Email] Fournisseur configuré : Webhook HTTPS (HTTPS 443)');
    return;
  }
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
    const port = Number(process.env.SMTP_PORT) || 465;
    console.log(`✅ [Email] SMTP configuré (${host}:${port})`);
    if (isProduction() && process.env.RENDER) {
      console.warn(
        '⚠️ [Email] Render Free bloque les ports SMTP sortants (25/465/587). Utilisez BREVO_API_KEY, RESEND_API_KEY ou EMAIL_WEBHOOK_URL (HTTPS 443) pour éviter les timeouts.'
      );
    }
    return;
  }
  if (isProduction()) {
    console.error(
      "⚠️ [Email] Aucun fournisseur email configuré en production : définissez BREVO_API_KEY (recommandé sur Render Free), RESEND_API_KEY, EMAIL_WEBHOOK_URL ou SMTP_USER/SMTP_PASS."
    );
  } else {
    console.warn(
      '⚠️ [Email] SMTP non configuré en local : utilisation du mode aperçu Ethereal pour les tests.'
    );
  }
};

const sendEmail = async ({ to, subject, text, html }) => {
  const from = getFromAddress();

  // 1) Option API HTTP Brevo (recommandée sur Render Free : HTTPS 443, gratuit, envoie vers tout email)
  if (process.env.BREVO_API_KEY) {
    const sender = getSenderObject();
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY.trim(),
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html
      })
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Erreur envoi email Brevo (${response.status}): ${errBody}`);
    }
    const data = await response.json().catch(() => ({}));
    return { provider: 'brevo', messageId: data.messageId || null };
  }

  // 2) Option API HTTP Resend (HTTPS 443)
  if (process.env.RESEND_API_KEY) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from, to: [to], subject, text, html })
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Erreur envoi email Resend (${response.status}): ${errBody}`);
    }
    const data = await response.json().catch(() => ({}));
    return { provider: 'resend', messageId: data.id || null };
  }

  // 3) Option Webhook HTTPS (ex: Google Apps Script sur votre compte Gmail, port 443)
  if (process.env.EMAIL_WEBHOOK_URL) {
    const payload = {
      to,
      subject,
      text,
      html,
      ...(process.env.EMAIL_WEBHOOK_SECRET ? { secret: process.env.EMAIL_WEBHOOK_SECRET.trim() } : {})
    };
    const response = await fetch(process.env.EMAIL_WEBHOOK_URL.trim(), {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const rawBody = await response.text().catch(() => '');
    if (!response.ok) {
      throw new Error(`Erreur envoi email Webhook (${response.status}): ${rawBody.slice(0, 200)}`);
    }

    let parsed = null;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      if (/<html/i.test(rawBody)) {
        throw new Error(
          "Webhook HTTPS mal configuré (page HTML reçue au lieu de JSON : vérifiez que l'accès Google Apps Script est réglé sur 'Tout le monde')."
        );
      }
    }
    if (parsed && parsed.ok === false) {
      throw new Error(`Erreur Webhook email : ${parsed.error || 'échec inconnu'}`);
    }

    return { provider: 'webhook', messageId: parsed?.messageId || null };
  }

  // 4) Option SMTP standard via Nodemailer (fonctionne en local et sur Render payant)
  const smtpTransporter = createSmtpTransporter();
  if (smtpTransporter) {
    const info = await smtpTransporter.sendMail({ from, to, subject, text, html });
    return { provider: 'smtp', messageId: info.messageId };
  }

  // 3) En production sans configuration email -> erreur explicite
  if (isProduction()) {
    throw new Error(
      "Service d'envoi d'email non configuré sur le serveur (ajoutez SMTP_USER et SMTP_PASS ou RESEND_API_KEY)."
    );
  }

  // 4) En développement local sans SMTP -> boîte de test Ethereal (ou log console)
  try {
    const testAccount = await nodemailer.createTestAccount();
    const transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass
      }
    });

    const info = await transporter.sendMail({
      from: `Shoply <${testAccount.user}>`,
      to,
      subject,
      text,
      html
    });
    const previewUrl = nodemailer.getTestMessageUrl(info) || null;
    console.log(`📧 [DEV Ethereal] Email envoyé à ${to}`);
    if (previewUrl) console.log(`🔗 [DEV Ethereal] Prévisualisation : ${previewUrl}`);
    return { provider: 'ethereal', messageId: info.messageId, previewUrl };
  } catch (err) {
    console.warn(`⚠️ [DEV] Impossible d'utiliser Ethereal (${err.message}). Email affiché en console :`);
    console.log(`📧 À: ${to}\n📌 Sujet: ${subject}\n${text}`);
    return { provider: 'console', messageId: null, previewUrl: null };
  }
};

const sendPasswordResetOtpEmail = async ({ to, prenom, otp, expiresMinutes = 10 }) => {
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    throw new Error('Code OTP invalide généré par le serveur.');
  }

  const safeName = escapeHtml(prenom || 'client');
  const safeOtp = escapeHtml(cleanOtp);

  const subject = 'Votre code de vérification (OTP) — Shoply';
  const text = [
    `Bonjour ${prenom || ''},`,
    '',
    'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte Shoply.',
    `Voici votre code de vérification (OTP) à usage unique : ${cleanOtp}`,
    '',
    `Ce code est valable pendant ${expiresMinutes} minutes. Saisissez-le sur la page Shoply pour choisir un nouveau mot de passe.`,
    '',
    "Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet email.",
    '',
    "L'équipe Shoply"
  ].join('\n');

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="background: #0F172A; padding: 24px 32px; text-align: center;">
          <h1 style="margin: 0; color: #ffffff; font-size: 24px; letter-spacing: 0.5px;">Shoply</h1>
        </div>
        <div style="padding: 32px; color: #1e293b; line-height: 1.6;">
          <h2 style="margin-top: 0; color: #0F172A; font-size: 20px;">Code de vérification par email</h2>
          <p>Bonjour <strong>${safeName}</strong>,</p>
          <p>Utilisez le code OTP ci-dessous sur la page Shoply pour confirmer votre identité et réinitialiser votre mot de passe :</p>
          <div style="text-align: center; margin: 28px 0;">
            <div style="display: inline-block; background: #f1f5f9; border: 2px dashed #0F172A; border-radius: 12px; padding: 18px 34px; font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #0F172A; font-family: 'Courier New', monospace;">
              ${safeOtp}
            </div>
          </div>
          <p style="font-size: 13px; color: #64748b; text-align: center;">
            Ce code est valable pendant <strong>${expiresMinutes} minutes</strong> et ne peut être utilisé qu'une seule fois.
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #94a3b8; margin-bottom: 0;">
            Ne partagez jamais ce code. Si vous n'avez pas demandé cette réinitialisation, ignorez cet email — votre mot de passe actuel reste inchangé.
          </p>
        </div>
      </div>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

const sendPasswordResetEmail = async ({ to, prenom, resetUrl, expiresMinutes = 30 }) => {
  let validatedUrl;
  try {
    const parsed = new URL(String(resetUrl || ''));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Protocole invalide');
    }
    validatedUrl = parsed.toString();
  } catch {
    throw new Error('URL de réinitialisation invalide générée par le serveur.');
  }

  const safeName = escapeHtml(prenom || 'client');
  const safeUrl = escapeHtml(validatedUrl);

  const subject = 'Réinitialisation de votre mot de passe — Shoply';
  const text = [
    `Bonjour ${prenom || ''},`,
    '',
    'Nous avons reçu une demande de réinitialisation du mot de passe de votre compte Shoply.',
    `Pour confirmer et choisir un nouveau mot de passe, cliquez sur le lien suivant (valable ${expiresMinutes} minutes) :`,
    validatedUrl,
    '',
    "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet email en toute sécurité.",
    '',
    "L'équipe Shoply"
  ].join('\n');

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="background: #0F172A; padding: 24px 32px; text-align: center;">
          <h1 style="margin: 0; color: #ffffff; font-size: 24px; letter-spacing: 0.5px;">Shoply</h1>
        </div>
        <div style="padding: 32px; color: #1e293b; line-height: 1.6;">
          <h2 style="margin-top: 0; color: #0F172A; font-size: 20px;">Réinitialisation de votre mot de passe</h2>
          <p>Bonjour <strong>${safeName}</strong>,</p>
          <p>Nous avons reçu une demande de récupération pour votre compte Shoply. Cliquez sur le bouton ci-dessous pour confirmer et définir un nouveau mot de passe :</p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${safeUrl}" style="display: inline-block; background: #E11D48; color: #ffffff; text-decoration: none; font-weight: 700; padding: 14px 28px; border-radius: 8px; font-size: 15px;">
              Réinitialiser mon mot de passe
            </a>
          </div>
          <p style="font-size: 13px; color: #64748b;">
            Ce lien de confirmation est valable pendant <strong>${expiresMinutes} minutes</strong> et ne peut être utilisé qu'une seule fois.
          </p>
          <p style="font-size: 13px; color: #64748b; word-break: break-all;">
            Si le bouton ne fonctionne pas, copiez et collez ce lien dans votre navigateur :<br />
            <a href="${safeUrl}" style="color: #0F172A;">${safeUrl}</a>
          </p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #94a3b8; margin-bottom: 0;">
            Si vous n'avez pas demandé cette réinitialisation, ignorez simplement cet email — votre mot de passe actuel reste inchangé.
          </p>
        </div>
      </div>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

const sendPasswordChangedEmail = async ({ to, prenom }) => {
  const safeName = escapeHtml(prenom || 'client');
  const subject = 'Confirmation : votre mot de passe Shoply a été modifié';
  const text = [
    `Bonjour ${prenom || ''},`,
    '',
    'Nous vous confirmons que le mot de passe de votre compte Shoply a bien été réinitialisé.',
    "Si vous n'êtes pas à l'origine de ce changement, contactez immédiatement le support Shoply.",
    '',
    "L'équipe Shoply"
  ].join('\n');

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f8fafc; padding: 32px 16px;">
      <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 14px; border: 1px solid #e2e8f0; overflow: hidden;">
        <div style="background: #0F172A; padding: 24px 32px; text-align: center;">
          <h1 style="margin: 0; color: #ffffff; font-size: 24px;">Shoply</h1>
        </div>
        <div style="padding: 32px; color: #1e293b; line-height: 1.6;">
          <h2 style="margin-top: 0; color: #16a34a; font-size: 20px;">Mot de passe modifié avec succès</h2>
          <p>Bonjour <strong>${safeName}</strong>,</p>
          <p>Votre mot de passe Shoply vient d'être réinitialisé avec succès. Vous pouvez dès à présent vous connecter avec votre nouveau mot de passe.</p>
          <p style="font-size: 12px; color: #94a3b8; margin-top: 24px; margin-bottom: 0;">
            Si vous n'êtes pas à l'origine de cette action, veuillez contacter le support immédiatement.
          </p>
        </div>
      </div>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

module.exports = {
  createSmtpTransporter,
  logEmailConfigStatus,
  sendEmail,
  sendPasswordResetOtpEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail
};
