// Gestionnaire d'événements temps réel (SSE) pour déconnecter immédiatement un utilisateur désactivé
const activeStreams = new Map(); // userId (string) -> Set<express.Response>

exports.registerSessionStream = (userId, res) => {
  const key = String(userId);
  if (!activeStreams.has(key)) {
    activeStreams.set(key, new Set());
  }
  activeStreams.get(key).add(res);
};

exports.unregisterSessionStream = (userId, res) => {
  const key = String(userId);
  const streams = activeStreams.get(key);
  if (!streams) return;
  streams.delete(res);
  if (streams.size === 0) {
    activeStreams.delete(key);
  }
};

exports.notifyAccountDisabled = (
  userId,
  message = "Votre compte a été désactivé par l'administrateur. Contactez le support pour le réactiver."
) => {
  const key = String(userId);
  const streams = activeStreams.get(key);
  if (!streams || streams.size === 0) return;

  const payload = JSON.stringify({ code: 'ACCOUNT_DISABLED', message });
  for (const res of streams) {
    try {
      res.write(`event: account_disabled\ndata: ${payload}\n\n`);
      res.end();
    } catch {
      // Ignorer si la connexion est déjà fermée
    }
  }
  activeStreams.delete(key);
};
