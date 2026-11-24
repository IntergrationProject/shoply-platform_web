const mongoose = require('mongoose');
const dns = require('dns');

const connectDB = async () => {
  try {
    console.log('⏳ Connexion à MongoDB en cours...');
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    console.log(`✅ MongoDB Connecté: ${conn.connection.host}`);
    console.log(`📦 Base de données: ${conn.connection.name}`);
    return conn;
  } catch (error) {
    if (error.message && error.message.includes('querySrv')) {
      console.log('⚠️ Échec DNS SRV local, nouvelle tentative via DNS public (8.8.8.8 / 1.1.1.1)...');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      const conn = await mongoose.connect(process.env.MONGODB_URI);
      console.log(`✅ MongoDB Connecté: ${conn.connection.host}`);
      console.log(`📦 Base de données: ${conn.connection.name}`);
      return conn;
    }
    console.error(`❌ ERREUR DB: ${error.message}`);
    throw error;
  }
};

module.exports = connectDB;