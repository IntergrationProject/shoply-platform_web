import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' }
});

// Ajouter automatiquement le token à chaque requête
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Déconnecter immédiatement l'utilisateur si son compte est désactivé ou sa session invalidée
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const data = error.response?.data || {};
    const url = error.config?.url || '';
    const isAuthAttempt = url.includes('/auth/login') || url.includes('/auth/register');

    if (!isAuthAttempt && localStorage.getItem('token')) {
      if (status === 401 || (status === 403 && data.code === 'ACCOUNT_DISABLED')) {
        window.dispatchEvent(
          new CustomEvent('auth:force-logout', {
            detail: {
              code: data.code || 'UNAUTHORIZED',
              message:
                data.message ||
                "Votre compte a été désactivé par l'administrateur. Contactez le support pour le réactiver."
            }
          })
        );
      }
    }

    return Promise.reject(error);
  }
);

export default api;
