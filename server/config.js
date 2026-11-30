const path = require('path');

module.exports = {
  PORT: Number(process.env.PORT) || 3001,
  // read at call time so the check scripts can point it somewhere else
  uploadsDir: () => process.env.UPLOADS_DIR || path.join(__dirname, 'uploads'),
};
