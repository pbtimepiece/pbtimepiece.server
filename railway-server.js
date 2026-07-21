const express = require('express');
const { Pool } = require('pg');
const path = require('path');

const app = express();
app.use(express.json({ limit: '10mb' }));

// PostgreSQL Connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Initialize Database
async function initDB() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS workshop_data (
        id SERIAL PRIMARY KEY,
        data JSONB NOT NULL,
        device_id VARCHAR(255),
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_updated_at ON workshop_data(updated_at);
    `);
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_version (
        id SERIAL PRIMARY KEY,
        version VARCHAR(50) NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    
    console.log('✓ Database initialized');
  } catch (err) {
    console.error('Database init error:', err.message);
  }
}

initDB();

// GET latest data
app.get('/api/data', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT data FROM workshop_data ORDER BY updated_at DESC LIMIT 1'
    );
    
    if (result.rows.length > 0) {
      res.json(result.rows[0].data);
    } else {
      res.json({
        components: [],
        models: [],
        buildLog: [],
        salesLog: [],
        customOrders: []
      });
    }
  } catch (err) {
    console.error('GET error:', err.message);
    res.status(500).json({ error: 'Failed to load data' });
  }
});

// POST save data (immediate sync)
app.post('/api/data', async (req, res) => {
  try {
    const { components, models, buildLog, salesLog, customOrders, deviceId } = req.body;
    const data = { components, models, buildLog, salesLog, customOrders };
    
    await pool.query(
      'INSERT INTO workshop_data (data, device_id) VALUES ($1, $2)',
      [JSON.stringify(data), deviceId]
    );
    
    console.log('✓ Saved from device:', deviceId);
    res.json({ success: true });
  } catch (err) {
    console.error('POST error:', err.message);
    res.status(500).json({ error: 'Failed to save data' });
  }
});

// GET app version (for auto-updates)
app.get('/api/version', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT version FROM app_version ORDER BY updated_at DESC LIMIT 1'
    );
    
    if (result.rows.length > 0) {
      res.json({ version: result.rows[0].version });
    } else {
      res.json({ version: '1.0.0' });
    }
  } catch (err) {
    res.json({ version: '1.0.0' });
  }
});

// POST update version (when you publish new build)
app.post('/api/version', async (req, res) => {
  try {
    const { version } = req.body;
    
    await pool.query(
      'INSERT INTO app_version (version) VALUES ($1)',
      [version]
    );
    
    console.log('✓ Version updated to:', version);
    res.json({ success: true });
  } catch (err) {
    console.error('Version update error:', err.message);
    res.status(500).json({ error: 'Failed to update version' });
  }
});

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✓ Server running on port ${PORT}`);
  console.log(`✓ Connected to PostgreSQL\n`);
});