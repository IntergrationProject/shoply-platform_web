const express = require('express');
const router = express.Router();
const {
  register, login, getMe, updateProfile, changePassword,
  forgotPassword, verifyResetOtp, resetPasswordWithOtp,
  verifyResetToken, resetPassword,
  addAddress, updateAddress, deleteAddress, sessionEvents
} = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/verify-reset-otp', verifyResetOtp);
router.post('/reset-password-otp', resetPasswordWithOtp);
router.get('/reset-password/:token', verifyResetToken);
router.post('/reset-password/:token', resetPassword);
router.get('/session-events', sessionEvents);
router.get('/me', protect, getMe);
router.put('/me', protect, updateProfile);
router.put('/password', protect, changePassword);

// Gestion des adresses de livraison (Amazon-style)
router.post('/addresses', protect, addAddress);
router.put('/addresses/:id', protect, updateAddress);
router.delete('/addresses/:id', protect, deleteAddress);

module.exports = router;