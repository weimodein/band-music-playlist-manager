const express = require('express');

const PORT = 3001;
const app = express();

app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Tracklink server on http://localhost:${PORT}`);
});
