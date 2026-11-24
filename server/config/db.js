const mongoose = require('mongoose');
const dns = require('dns');

const ensurePublicDnsForSrv = () => {
  const currentServers = dns.getServers();
  const isLoopbackOnly =
    currentServers.length > 0 &&
    currentServers.every((ip) => ip === '127.0.0.1' || ip === '::1');
  if (isLoopbackOnly) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
};

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('La variable d\'environnement MONGODB_URI est manquante.');
  }

  ensurePublicDnsForSrv();

  const dnsFallbacks = [
    null,
    ['8.8.8.8', '1.1.1.1'],
    ['1.1.1.1', '9.9.9.9']
  ];

  let lastError;
  for (let i = 0; i < dnsFallbacks.length; i++) {
    try {
      if (dnsFallbacks[i]) {
        console.log(`⚠️ Échec DNS SRV, nouvelle tentative via DNS public (${dnsFallbacks[i].join(' / ')})...`);
        dns.setServers(dnsFallbacks[i]);
      } else {
        console.log('⏳ Connexion à MongoDB en cours...');
      }

      const conn = await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000
      });
      console.log(`✅ MongoDB Connecté: ${conn.connection.host}`);
      console.log(`📦 Base de données: ${conn.connection.name}`);
      return conn;
    } catch (error) {
      lastError = error;
      const isSrvError =
        error.message &&
        (error.message.includes('querySrv') || error.message.includes('ETIMEOUT') || error.message.includes('ECONNREFUSED'));
      if (!isSrvError || i === dnsFallbacks.length - 1) {
        console.error(`❌ ERREUR DB: ${error.message}`);
        throw error;
      }
    }
  }

  throw lastError;
};

module.exports = connectDB;