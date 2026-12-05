import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { KeyRound, Eye, EyeOff, AlertTriangle, ArrowLeft } from 'lucide-react';
import api from '../services/api';

export default function ResetPassword() {
  const { token: pathToken } = useParams();
  const [searchParams] = useSearchParams();
  const token = (pathToken || searchParams.get('token') || '').trim();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [tokenError, setTokenError] = useState('');

  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [confirmationMotDePasse, setConfirmationMotDePasse] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const verify = async () => {
      try {
        const { data } = await api.get(`/auth/reset-password/${encodeURIComponent(token || '')}`);
        if (!active) return;
        setTokenValid(true);
        setMaskedEmail(data.data?.email || '');
      } catch (err) {
        if (!active) return;
        setTokenValid(false);
        setTokenError(
          err.response?.data?.message ||
            'Ce lien de réinitialisation est invalide ou a expiré.'
        );
      } finally {
        if (active) setChecking(false);
      }
    };
    verify();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e) => {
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
      const { data } = await api.post(`/auth/reset-password/${encodeURIComponent(token || '')}`, {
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
    padding: '14px 44px 14px 16px',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    fontSize: 15,
    outline: 'none',
    boxSizing: 'border-box',
    background: '#fff',
    color: '#111'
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
          padding: '40px',
          width: '100%',
          maxWidth: 460,
          border: '1px solid #f3f4f6'
        }}
      >
        {checking ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: '#475569' }}>
            <p style={{ fontSize: 15, fontWeight: 600 }}>Vérification du lien de confirmation...</p>
          </div>
        ) : !tokenValid ? (
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: '#fef2f2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px'
              }}
            >
              <AlertTriangle size={28} />
            </div>
            <h2 style={{ color: '#0F172A', fontSize: 22, fontWeight: 800, marginBottom: 12 }}>
              Lien invalide ou expiré
            </h2>
            <p style={{ color: '#64748b', fontSize: 14, lineHeight: 1.5, marginBottom: 24 }}>
              {tokenError}
            </p>
            <Link
              to="/forgot-password"
              style={{
                display: 'inline-block',
                width: '100%',
                padding: '14px',
                background: '#0F172A',
                color: '#fff',
                borderRadius: 8,
                fontSize: 15,
                fontWeight: 700,
                textDecoration: 'none',
                boxSizing: 'border-box'
              }}
            >
              Demander un nouveau lien
            </Link>
          </div>
        ) : (
          <>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                background: '#e0f2fe',
                color: '#0369a1',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px'
              }}
            >
              <KeyRound size={26} />
            </div>

            <h2
              style={{
                textAlign: 'center',
                color: '#0F172A',
                marginBottom: 8,
                fontSize: 24,
                fontWeight: 800
              }}
            >
              Nouveau mot de passe
            </h2>

            {maskedEmail && (
              <p
                style={{
                  textAlign: 'center',
                  color: '#64748b',
                  fontSize: 14,
                  marginBottom: 24
                }}
              >
                Compte : <strong style={{ color: '#0F172A' }}>{maskedEmail}</strong>
              </p>
            )}

            {error && (
              <p
                style={{
                  color: '#dc2626',
                  background: '#fef2f2',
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

            <form onSubmit={handleSubmit}>
              <div style={{ position: 'relative', marginBottom: 16 }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Nouveau mot de passe (6 caractères min.)"
                  value={nouveauMotDePasse}
                  onChange={(e) => setNouveauMotDePasse(e.target.value)}
                  required
                  minLength={6}
                  style={inputStyle}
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
                  style={inputStyle}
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
