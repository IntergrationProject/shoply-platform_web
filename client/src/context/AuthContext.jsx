import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api, { API_BASE_URL } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });
  const isLoggingOutRef = useRef(false);

  const login = (data) => {
    isLoggingOutRef.current = false;
    sessionStorage.removeItem('auth_logout_message');
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data));
    setUser(data);
  };

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  }, []);

  const forceLogout = useCallback((message) => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    const finalMessage =
      message ||
      "Votre compte a été désactivé par l'administrateur. Contactez le support pour le réactiver.";

    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.setItem('auth_logout_message', finalMessage);
    setUser(null);

    window.dispatchEvent(
      new CustomEvent('auth:redirect-login', {
        detail: { message: finalMessage }
      })
    );
  }, []);

  // Met à jour les infos affichées (profil modifié) en gardant le token
  const updateUser = (changes) => {
    const next = { ...user, ...changes };
    localStorage.setItem('user', JSON.stringify(next));
    setUser(next);
  };

  // Surveillance temps réel du statut du compte (SSE + vérifications actives)
  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem('token');
    if (!token) return;

    isLoggingOutRef.current = false;

    const verifySession = () => {
      if (!localStorage.getItem('token')) return;
      api.get('/auth/me').catch(() => {
        // L'intercepteur axios déclenche auth:force-logout en cas de 401 / compte désactivé
      });
    };

    const handleForceLogoutEvent = (event) => {
      forceLogout(event.detail?.message);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        verifySession();
      }
    };

    window.addEventListener('auth:force-logout', handleForceLogoutEvent);
    window.addEventListener('focus', verifySession);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Vérification initiale dès le montage
    verifySession();

    // Connexion SSE pour déconnexion instantanée dès que l'admin désactive le compte
    let eventSource = null;
    if (typeof EventSource !== 'undefined') {
      eventSource = new EventSource(
        `${API_BASE_URL}/auth/session-events?token=${encodeURIComponent(token)}`
      );
      eventSource.addEventListener('account_disabled', (event) => {
        let message =
          "Votre compte a été désactivé par l'administrateur. Contactez le support pour le réactiver.";
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.message) message = parsed.message;
        } catch {
          // Utiliser le message par défaut
        }
        eventSource?.close();
        forceLogout(message);
      });
    }

    return () => {
      window.removeEventListener('auth:force-logout', handleForceLogoutEvent);
      window.removeEventListener('focus', verifySession);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [user?._id, forceLogout]);

  return (
    <AuthContext.Provider value={{ user, login, logout, forceLogout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
