#!/usr/bin/env node

/**
 * Quick database connection check script
 * Run this to verify your database is set up correctly
 */

const { Client } = require('pg');
require('dotenv').config();

async function checkDatabase() {
  console.log('🔍 Checking database connection...\n');
  
  const config = {
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5433'),
    user: process.env.DATABASE_USER || 'polymarket',
    password: process.env.DATABASE_PASSWORD || 'polymarket',
    database: process.env.DATABASE_NAME || 'polymarket_ai',
  };

  console.log('Configuration:');
  console.log(`  Host: ${config.host}`);
  console.log(`  Port: ${config.port}`);
  console.log(`  User: ${config.user}`);
  console.log(`  Database: ${config.database}`);
  console.log();

  const client = new Client(config);

  try {
    console.log('Attempting connection...');
    await client.connect();
    console.log('✅ Connected successfully!\n');

    // Check if tables exist
    const result = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name
    `);

    console.log('Database tables:');
    if (result.rows.length === 0) {
      console.log('  ⚠️  No tables found! Schema might not be initialized.');
      console.log('  Run: npm run db:down && npm run db:up');
    } else {
      result.rows.forEach(row => {
        console.log(`  ✅ ${row.table_name}`);
      });
    }
    console.log();

    // Check ingestion state
    try {
      const stateResult = await client.query('SELECT * FROM ingestion_state LIMIT 1');
      if (stateResult.rows.length > 0) {
        const state = stateResult.rows[0];
        console.log('Ingestion state:');
        console.log(`  Last processed: ${state.last_processed_timestamp || 'Never'}`);
        console.log(`  Last hash: ${state.last_transaction_hash || 'None'}`);
      }
    } catch (err) {
      console.log('⚠️  Could not read ingestion_state table');
    }

    console.log('\n✅ Database is ready to use!');
    
  } catch (err) {
    console.error('❌ Connection failed!\n');
    console.error('Error:', err.message);
    console.error();
    
    if (err.code === 'ECONNREFUSED') {
      console.error('💡 Troubleshooting:');
      console.error('  1. Is Docker running? Check Docker Desktop');
      console.error('  2. Is the database container running? Run: docker ps');
      console.error('  3. Start the database: npm run db:up');
      console.error('  4. Wait 10 seconds and try again');
    } else if (err.code === 'ENOTFOUND') {
      console.error('💡 Check your DATABASE_HOST in .env file');
    } else if (err.code === '28P01') {
      console.error('💡 Check your DATABASE_USER and DATABASE_PASSWORD in .env file');
    } else if (err.code === '3D000') {
      console.error('💡 Database does not exist. Run: npm run db:reset');
    }
    
    process.exit(1);
  } finally {
    await client.end();
  }
}

checkDatabase().catch(err => {
  console.error('Unexpected error:', err);
  process.exit(1);
});

