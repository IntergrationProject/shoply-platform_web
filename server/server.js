const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { logEmailConfigStatus } = require('./utils/sendEmail');
const Upload = require('./models/Upload');
const fs = require('fs');
const path = require('path');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const refundRoutes = require('./routes/refundRoutes');
const shopRoutes = require('./routes/shopRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const stockRoutes = require('./routes/stockRoutes');
const statsRoutes = require('./routes/statsRoutes');
const adminRoutes = require('./routes/adminRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const reclamationRoutes = require('./routes/reclamationRoutes');

dotenv.config();
connectDB().catch((err) => {
  console.error('⚠️ Impossible d\'établir la connexion initiale avec MongoDB :', err.message);
  console.error('💡 Conseil : Vérifiez que l\'accès réseau 0.0.0.0/0 est bien activé dans MongoDB Atlas (Security > Network Access).');
});

const app = express();

app.set('trust proxy', 1);
const corsOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : null;
app.use(cors(corsOrigins && corsOrigins.length > 0 ? { origin: corsOrigins, credentials: true } : {}));
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ limit: '20mb', extended: true }));

// Normaliser les anciennes URLs d'images locales (http://localhost:5000/uploads/...) vers l'hôte courant
app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    if (body && typeof body === 'object') {
      const serialized = JSON.stringify(body);
      if (
        serialized &&
        (serialized.includes('http://localhost:5000/uploads/') ||
          serialized.includes('http://127.0.0.1:5000/uploads/'))
      ) {
        const currentBase = `${req.protocol}://${req.get('host')}`;
        const updated = serialized
          .replaceAll('http://localhost:5000/uploads/', `${currentBase}/uploads/`)
          .replaceAll('http://127.0.0.1:5000/uploads/', `${currentBase}/uploads/`);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.send(updated);
      }
    }
    return originalJson(body);
  };
  next();
});

// Servir les images téléversées (disque local puis MongoDB Atlas en secours persistant)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.get('/uploads/:filename', async (req, res) => {
  try {
    const doc = await Upload.findOne({ filename: req.params.filename });
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Image introuvable' });
    }
    res.setHeader('Content-Type', doc.contentType || 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(doc.data);
  } catch (error) {
    console.error('Erreur lecture image MongoDB:', error.message);
    return res.status(500).json({ success: false, message: 'Erreur lecture image' });
  }
});

// Healthcheck pour le serveur cloud (Render / Railway)
app.get('/api/health', (req, res) => {
  const dbStates = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  res.json({
    message: 'API E-commerce active',
    status: 'OK',
    database: dbStates[mongoose.connection.readyState] || 'unknown'
  });
});

// Routes API
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/refunds', refundRoutes);
app.use('/api/shops', shopRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/stocks', stockRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/reclamations', reclamationRoutes);

const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
const hasClientBuild = fs.existsSync(path.join(clientDistPath, 'index.html'));

if (hasClientBuild) {
  app.use(express.static(clientDistPath));
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
      return res.sendFile(path.join(clientDistPath, 'index.html'));
    }
    next();
  });
} else {
  app.get('/', (req, res) => {
    res.json({ message: 'API E-commerce active', status: 'OK' });
  });
}

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Serveur lancé sur http://localhost:${PORT}`);
  logEmailConfigStatus();
});