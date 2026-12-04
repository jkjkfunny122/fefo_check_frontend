const express = require('express');
const bwipjs = require('bwip-js');
const path = require('path');

const app = express();
const publicDir = path.join(__dirname, 'public');

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/api/barcode/:code.svg', async (req, res, next) => {
  const { code } = req.params;
  if (!/^[A-Za-z0-9._-]{1,48}$/.test(code)) {
    return res.status(400).type('text').send('Invalid lot barcode');
  }

  try {
    const svg = bwipjs.toSVG({
      bcid: 'code128',
      text: code,
      scale: 2,
      height: 12,
      includetext: true,
      textxalign: 'center',
    });
    res.type('image/svg+xml').send(svg);
  } catch (error) {
    next(error);
  }
});

app.get('/', (req, res) => res.sendFile(path.join(publicDir, 'fefo.html')));
app.use(express.static(publicDir));
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).type('text').send('Unable to generate barcode');
});

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`FEFO demo is running at http://localhost:${port}`));
