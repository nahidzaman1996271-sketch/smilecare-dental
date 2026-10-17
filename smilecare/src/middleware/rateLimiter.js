// In-memory sliding window rate limiter
const ipRequests = new Map();

function rateLimiter({ windowMs = 15 * 60 * 1000, maxRequests = 20, message = 'Too many requests. Please try again later.' }) {
  return (req, res, next) => {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    const now = Date.now();
    const timestamps = (ipRequests.get(ip) || []).filter(t => now - t < windowMs);

    if (timestamps.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: message
      });
    }

    timestamps.push(now);
    ipRequests.set(ip, timestamps);
    next();
  };
}

module.exports = { rateLimiter };
