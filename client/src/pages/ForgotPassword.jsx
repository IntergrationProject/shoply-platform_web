import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, ShieldCheck, KeyRound, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import api from '../services/api';

const OTP_LENGTH = 6;

export default function ForgotPassword() {
  const location = useLocation();
  const navigate = useNavigate();

  const [step, setStep] = useState(1); // 1 = email, 2 = otp, 3 = new password
  const [email, setEmail] = useState(location.state?.email || '');
  const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [confirmationMotDePasse, setConfirmationMotDePasse] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [devPreviewUrl, setDevPreviewUrl] = useState(null);
  const [cooldown, setCooldown] = useState(0);

  const otpRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === 2 && otpRefs.current[0]) {
      otpRefs.current[0].focus();
    }
  }, [step]);

  const otpCode = otpDigits.join('');

  const sendOtpRequest = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: email.trim() });
      setInfoMessage(
        data.message ||
          "Un code de vérification (OTP) à 6 chiffres vient d'être envoyé sur votre adresse email."
      );
      setDevPreviewUrl(data.devPreviewUrl || null);
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setStep(2);
      setCooldown(30);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Impossible d'envoyer le code OTP par email pour le moment."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Support coller plusieurs chiffres d'un coup
    if (clean.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < clean.length && index + i < OTP_LENGTH; i += 1) {
        next[index + i] = clean[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(index + clean.length, OTP_LENGTH - 1);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean[0];
    setOtpDigits(next);
    if (index < OTP_LENGTH - 1) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    const next = Array(OTP_LENGTH).fill('');
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setOtpDigits(next);
    otpRefs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (otpCode.length !== OTP_LENGTH) {
      setError('Veuillez saisir les 6 chiffres du code OTP reçu par email.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/verify-reset-otp', {
        email: email.trim(),
        otp: otpCode
      });
      setStep(3);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Code OTP invalide ou expiré. Vérifiez votre email ou demandez un nouveau code.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (nouveauMotDePasse.length < 6) {
      setError('Le nouveau mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (nouveauMotDePasse !== confirmationMotDePasse) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/reset-password-otp', {
        email: email.trim(),
        otp: otpCode,
        nouveauMotDePasse,
        confirmationMotDePasse
      });
      navigate('/login', {
        replace: true,
        state: {
          successMessage:
            data.message ||
            'Votre mot de passe a été réinitialisé avec succès. Vous pouvez maintenant vous connecter.'
        }
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Impossible de réinitialiser le mot de passe. Veuillez recommencer.'
      );
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    padding: '14px 16px',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    fontSize: 15,
    outline: 'none',
    boxSizing: 'border-box',
    background: '#fff',
    color: '#111',
    marginBottom: 16
  };

  const passwordInputStyle = {
    ...inputStyle,
    padding: '14px 44px 14px 16px',
    marginBottom: 0
  };

  const renderStepBadge = (num, label) => {
    const active = step === num;
    const done = step > num;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            background: done ? '#16a34a' : active ? '#E11D48' : '#e2e8f0',
            color: done || active ? '#fff' : '#64748b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 13,
            fontWeight: 700,
            marginBottom: 4
          }}
        >
          {done ? '✓' : num}
        </div>
        <span
          style={{
            fontSize: 11,
            fontWeight: active ? 700 : 500,
            color: active ? '#0F172A' : '#64748b'
          }}
        >
          {label}
        </span>
      </div>
    );
  };

  return (
    <div
      style={{
        minHeight: 'calc(100vh - 110px)',
        background: '#f9fafb',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 16,
          boxShadow: '0 10px 40px rgba(0,0,0,0.08)',
          padding: '38px 36px',
          width: '100%',
          maxWidth: 460,
          border: '1px solid #f3f4f6'
        }}
      >
        {/* Indicateur 3 étapes */}
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 24 }}>
          {renderStepBadge(1, 'Email')}
          <div style={{ height: 2, flex: 0.4, background: step > 1 ? '#16a34a' : '#e2e8f0', marginBottom: 16 }} />
          {renderStepBadge(2, 'Code OTP')}
          <div style={{ height: 2, flex: 0.4, background: step > 2 ? '#16a34a' : '#e2e8f0', marginBottom: 16 }} />
          {renderStepBadge(3, 'Mot de passe')}
        </div>

        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            background: step === 3 ? '#dcfce7' : step === 2 ? '#e0f2fe' : '#ffe4e6',
            color: step === 3 ? '#16a34a' : step === 2 ? '#0369a1' : '#E11D48',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px'
          }}
        >
          {step === 1 ? <Mail size={26} /> : step === 2 ? <ShieldCheck size={28} /> : <KeyRound size={26} />}
        </div>

        <h2
          style={{
            textAlign: 'center',
            color: '#0F172A',
            marginBottom: 10,
            fontSize: 23,
            fontWeight: 800
          }}
        >
          {step === 1
            ? 'Mot de passe oublié'
            : step === 2
              ? 'Vérification par code OTP'
              : 'Nouveau mot de passe'}
        </h2>

        {error && (
          <p
            style={{
              color: '#dc2626',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              padding: 12,
              borderRadius: 8,
              textAlign: 'center',
              marginBottom: 18,
              fontSize: 14
            }}
          >
            {error}
          </p>
        )}

        {/* ÉTAPE 1 : SAISIE EMAIL */}
        {step === 1 && (
          <>
            <p
              style={{
                textAlign: 'center',
                color: '#64748b',
                fontSize: 14,
                lineHeight: 1.5,
                marginBottom: 24
              }}
            >
              Entrez votre adresse email pour recevoir un <strong>code OTP à 6 chiffres</strong>{' '}
              directement dans votre boîte mail.
            </p>

            <form onSubmit={sendOtpRequest}>
              <input
                type="email"
                placeholder="Votre adresse email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoFocus
                style={inputStyle}
              />

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '15px',
                  background: loading ? '#64748b' : '#0F172A',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer'
                }}
              >
                {loading ? 'Envoi du code...' : 'Envoyer le code OTP par email'}
              </button>
            </form>
          </>
        )}

        {/* ÉTAPE 2 : SAISIE CODE OTP À 6 CHIFFRES */}
        {step === 2 && (
          <>
            <p
              style={{
                color: '#166534',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                padding: 12,
                borderRadius: 10,
                textAlign: 'center',
                fontSize: 13,
                lineHeight: 1.5,
                marginBottom: 14
              }}
            >
              {infoMessage}
            </p>

            <p style={{ textAlign: 'center', color: '#475569', fontSize: 13, marginBottom: 18 }}>
              Code envoyé à : <strong style={{ color: '#0F172A' }}>{email.trim()}</strong>
              <br />
              <span style={{ color: '#64748b', fontSize: 12 }}>(Valable 10 minutes)</span>
            </p>

            {devPreviewUrl && (
              <div
                style={{
                  background: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  borderRadius: 8,
                  padding: 10,
                  marginBottom: 16,
                  fontSize: 12,
                  textAlign: 'center',
                  color: '#1e3a8a'
                }}
              >
                Mode dev (Ethereal) :{' '}
                <a
                  href={devPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: '#1d4ed8', fontWeight: 600 }}
                >
                  Ouvrir l&apos;email de test
                </a>
              </div>
            )}

            <form onSubmit={handleVerifyOtp}>
              <div
                onPaste={handleOtpPaste}
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 8,
                  marginBottom: 22
                }}
              >
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`Chiffre ${idx + 1} du code OTP`}
                    style={{
                      width: 48,
                      height: 56,
                      textAlign: 'center',
                      fontSize: 24,
                      fontWeight: 800,
                      borderRadius: 10,
                      border: digit ? '2px solid #0F172A' : '1px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#0F172A',
                      outline: 'none'
                    }}
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={loading || otpCode.length !== OTP_LENGTH}
                style={{
                  width: '100%',
                  padding: '15px',
                  background: loading || otpCode.length !== OTP_LENGTH ? '#94a3b8' : '#0F172A',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: loading || otpCode.length !== OTP_LENGTH ? 'not-allowed' : 'pointer',
                  marginBottom: 12
                }}
              >
                {loading ? 'Vérification...' : 'Vérifier le code OTP'}
              </button>
            </form>

            <button
              type="button"
              onClick={() => sendOtpRequest()}
              disabled={loading || cooldown > 0}
              style={{
                width: '100%',
                padding: '12px',
                background: loading || cooldown > 0 ? '#f1f5f9' : '#fff',
                color: loading || cooldown > 0 ? '#94a3b8' : '#0F172A',
                border: '1px solid #cbd5e1',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                cursor: loading || cooldown > 0 ? 'not-allowed' : 'pointer',
                marginBottom: 10
              }}
            >
              {cooldown > 0
                ? `Renvoyer le code par email (${cooldown}s)`
                : 'Renvoyer un nouveau code OTP'}
            </button>

            <div style={{ textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setError('');
                  setOtpDigits(Array(OTP_LENGTH).fill(''));
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#E11D48',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Modifier l&apos;adresse email
              </button>
            </div>
          </>
        )}

        {/* ÉTAPE 3 : NOUVEAU MOT DE PASSE */}
        {step === 3 && (
          <>
            <p
              style={{
                textAlign: 'center',
                color: '#166534',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                padding: 10,
                borderRadius: 8,
                fontSize: 13,
                marginBottom: 20
              }}
            >
              Code OTP vérifié pour <strong>{email.trim()}</strong>. Choisissez votre nouveau mot de
              passe.
            </p>

            <form onSubmit={handleResetPassword}>
              <div style={{ position: 'relative', marginBottom: 16 }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Nouveau mot de passe (6 caractères min.)"
                  value={nouveauMotDePasse}
                  onChange={(e) => setNouveauMotDePasse(e.target.value)}
                  required
                  minLength={6}
                  autoFocus
                  style={passwordInputStyle}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Afficher ou masquer le mot de passe"
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    padding: 4
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <div style={{ position: 'relative', marginBottom: 20 }}>
                <input
                  type={showConfirm ? 'text' : 'password'}
                  placeholder="Confirmer le nouveau mot de passe"
                  value={confirmationMotDePasse}
                  onChange={(e) => setConfirmationMotDePasse(e.target.value)}
                  required
                  minLength={6}
                  style={passwordInputStyle}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label="Afficher ou masquer la confirmation"
                  style={{
                    position: 'absolute',
                    right: 12,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#64748b',
                    padding: 4
                  }}
                >
                  {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '15px',
                  background: loading ? '#64748b' : '#0F172A',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: loading ? 'not-allowed' : 'pointer'
                }}
              >
                {loading ? 'Enregistrement...' : 'Réinitialiser le mot de passe'}
              </button>
            </form>
          </>
        )}

        <div style={{ textAlign: 'center', marginTop: 22 }}>
          <Link
            to="/login"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              color: '#475569',
              fontSize: 14,
              fontWeight: 600,
              textDecoration: 'none'
            }}
          >
            <ArrowLeft size={16} />
            Retour à la connexion
          </Link>
        </div>
      </div>
    </div>
  );
}
