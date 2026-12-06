require('dotenv').config();

const express = require('express');
const bwipjs = require('bwip-js');
const path = require('path');
const { initializePool, closePool } = require('./lib/database');
const { requireApiAuth, requirePageAuth, requireAdmin } = require('./lib/auth');

const app = express();
const publicDir = path.join(__dirname, 'public');

// Middleware
app.disable('x-powered-by');
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Auth routes stay public; everything else under /api requires a session
app.use('/api/auth', require('./routes/auth'));
app.use('/api', requireApiAuth);

// API Routes
app.use('/api/products', require('./routes/products'));
app.use('/api/lots', require('./routes/lots'));
app.use('/api/invoices', require('./routes/invoices'));
app.use('/api/users', require('./routes/users'));
app.use('/api/stock-movements', require('./routes/stock-movements'));
app.use('/api/writeoffs', require('./routes/writeoffs'));

// Barcode generation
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

// Barcode decoder (WASM) for the POS page (served from node_modules)
app.use('/vendor/zxing-wasm', express.static(path.join(__dirname, 'node_modules', 'zxing-wasm', 'dist')));

// Icon font for the sidebar navigation
app.use('/vendor/bootstrap-icons', express.static(path.join(__dirname, 'node_modules', 'bootstrap-icons')));

// Pages require a session, except the login page itself
const PUBLIC_PAGES = new Set(['/login.html']);
app.use((req, res, next) => {
  const isGet = req.method === 'GET' || req.method === 'HEAD';
  const isPage = req.path === '/' || req.path.endsWith('.html');
  if (!isGet || !isPage || PUBLIC_PAGES.has(req.path)) return next();
  return requirePageAuth(req, res, () => {
    if (req.path === '/user-management.html') return requireAdmin(req, res, next);
    next();
  });
});

// Static files and default route
app.get('/', (req, res) => res.sendFile(path.join(publicDir, 'index.html')));
app.use(express.static(publicDir));

// Error handling
app.use((error, req, res, next) => {
  console.error(error);
  const status = error.status || 500;
  const message = error.message || 'Internal Server Error';
  res.status(status).json({ error: message });
});

// Initialize database and start server
const port = Number(process.env.PORT) || 3000;

(async () => {
  try {
    await initializePool();
    console.log('Database pool initialized');
    
    const host = '0.0.0.0';
    app.listen(port, host, () => {
      console.log(`FEFO system is running at http://${host}:${port} (localhost:${port})`);
      console.log('Database:', process.env.DB_NAME || 'stocklot_fefo');
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
})();

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down...');
  await closePool();
  process.exit(0);
});
