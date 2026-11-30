const { createApp } = require('./app');
const { PORT } = require('./config');

// Express 5 passes a listen error (such as EADDRINUSE) to this callback
createApp().listen(PORT, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE' ? `Port ${PORT} is already in use` : err);
    process.exit(1);
  }
  console.log(`Tracklink server on http://localhost:${PORT}`);
});
