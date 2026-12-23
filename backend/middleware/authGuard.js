const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../utils/authHelper');
const { PERMANENT_ADMIN_EMAILS } = require('../utils/http');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  let secret;
  try {
    secret = getJwtSecret();
  } catch {
    return res.status(500).json({ error: 'Authentication service configuration error.' });
  }

  jwt.verify(token, secret, (err, decodedUser) => {
    if (err || !decodedUser) {
      return res.status(403).json({ error: 'Session expired or invalid token.' });
    }

    if (decodedUser.type && decodedUser.type !== 'access') {
      return res.status(403).json({ error: 'Invalid token type for API access.' });
    }

    if (decodedUser.email) {
      const email = decodedUser.email.toLowerCase().trim();
      if (PERMANENT_ADMIN_EMAILS.includes(email)) {
        decodedUser.role = 'admin';
      }
    }

    req.user = decodedUser;
    next();
  });
};

module.exports = authenticateToken;

