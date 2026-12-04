require('dotenv').config();

const express = require('express');
const bwipjs = require('bwip-js');
const path = require('path');
const { initializePool, closePool } = require('./lib/database');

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

// HTML Pages routing - accessible via /public/page-name.html
app.get('/public/:page(*\\.html)', (req, res) => {
  const { page } = req.params;
  const filePath = path.join(publicDir, page);
  
  // Security: prevent directory traversal
  if (!filePath.startsWith(publicDir)) {
    return res.status(403).send('Forbidden');
  }
  
  res.sendFile(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.status(404).send('Page not found');
      } else {
        res.status(500).send('Server error');
      }
    }
  });
});

// Direct HTML Pages routing - accessible via /page-name.html
app.get('/:page(*\\.html)', (req, res) => {
  const { page } = req.params;
  
  // Skip API routes and known non-HTML routes
  if (page.startsWith('api/') || page === '') {
    return res.next();
  }
  
  const filePath = path.join(publicDir, page);
  
  // Security: prevent directory traversal
  if (!filePath.startsWith(publicDir)) {
    return res.status(403).send('Forbidden');
  }
  
  res.sendFile(filePath, (err) => {
    if (err) {
      if (err.code === 'ENOENT') {
        // If HTML file not found, try fefo.html as fallback
        res.sendFile(path.join(publicDir, 'fefo.html'));
      } else {
        res.status(500).send('Server error');
      }
    }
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
    
    app.listen(port, () => {
      console.log(`FEFO system is running at http://localhost:${port}`);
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
