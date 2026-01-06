# Troubleshooting Guide

Common issues and solutions when setting up or running the OnPoint Market Intelligence system.

## Database Issues

### "Error: connect ECONNREFUSED"

**Problem:** Cannot connect to PostgreSQL database.

**Solutions:**
1. Check if Docker is running
   ```bash
   docker ps
   ```

2. Start the database
   ```bash
   npm run db:up
   ```

3. Wait 10-15 seconds for initialization

4. Verify connection
   ```bash
   npm run db:check
   ```

5. Check database logs for errors
   ```bash
   npm run db:logs
   ```

6. If still failing, reset the database
   ```bash
   npm run db:reset
   # Wait 15 seconds
   npm run db:check
   ```

### "Port 5433 already in use"

**Problem:** Another service is using port 5433.

**Solutions:**

**Option 1:** Stop the other service
```bash
# Find what's using the port
# Windows:
netstat -ano | findstr :5433
# Mac/Linux:
lsof -i :5433

# Stop the conflicting container
docker stop <container-name>
```

**Option 2:** Change the port
1. Edit `docker-compose.yml`:
   ```yaml
   ports:
     - "5434:5432"  # Changed from 5433
   ```

2. Edit `.env`:
   ```
   DATABASE_PORT=5434
   ```

3. Restart database:
   ```bash
   npm run db:down
   npm run db:up
   ```

### "Database tables not found"

**Problem:** Schema not initialized.

**Solution:**
```bash
# Reset database (will delete existing data)
npm run db:reset

# Wait 15 seconds
sleep 15

# Verify
npm run db:check
```

### "Schema initialization failed"

**Problem:** SQL script has errors or didn't run.

**Solution:**
```bash
# Check logs
npm run db:logs

# Manually run schema
docker exec -i polymarket-ai-db psql -U polymarket -d polymarket_ai < src/db/schema.sql

# Or reset completely
docker-compose down -v
docker-compose up -d
```

## Email Issues

### "Email not sending"

**Problem:** SMTP authentication or connection failing.

**Solutions:**

1. **For Gmail users:**
   - Generate app-specific password: https://support.google.com/accounts/answer/185833
   - Use these settings in `.env`:
     ```
     SMTP_HOST=smtp.gmail.com
     SMTP_PORT=587
     SMTP_SECURE=false
     SMTP_USER=your-email@gmail.com
     SMTP_PASSWORD=your-app-specific-password
     ```

2. **Check credentials:**
   ```bash
   # Print SMTP config (be careful not to share this output)
   node -e "require('dotenv').config(); console.log(JSON.stringify({host: process.env.SMTP_HOST, port: process.env.SMTP_PORT, user: process.env.SMTP_USER}, null, 2))"
   ```

3. **Test SMTP connection:**
   Create `test-email.js`:
   ```javascript
   const nodemailer = require('nodemailer');
   require('dotenv').config();

   const transporter = nodemailer.createTransport({
     host: process.env.SMTP_HOST,
     port: parseInt(process.env.SMTP_PORT),
     secure: process.env.SMTP_SECURE === 'true',
     auth: {
       user: process.env.SMTP_USER,
       pass: process.env.SMTP_PASSWORD,
     },
   });

   transporter.verify(function (error, success) {
     if (error) {
       console.log('❌ SMTP Error:', error);
     } else {
       console.log('✅ SMTP Server is ready');
     }
   });
   ```

   Run it:
   ```bash
   node test-email.js
   ```

4. **Firewall blocking:**
   - Check if firewall is blocking port 587
   - Try from a different network
   - Some corporate networks block SMTP

### "Invalid email format"

**Problem:** Email addresses in `.env` are malformed.

**Solution:**
```bash
# Check format (no quotes, spaces, or special formatting)
EMAIL_FROM=myemail@gmail.com
EMAIL_TO=recipient@example.com
```

## Node.js Issues

### "Module not found"

**Problem:** Dependencies not installed or corrupted.

**Solution:**
```bash
# Clean install
rm -rf node_modules package-lock.json
npm install
```

### "TypeScript errors"

**Problem:** TypeScript compilation failing.

**Solution:**
```bash
# Rebuild
npm run build

# If errors persist, check Node version
node -v  # Should be 18+

# Update TypeScript
npm install typescript@latest
```

### "Cannot find module 'ts-node'"

**Problem:** Dev dependency missing.

**Solution:**
```bash
npm install --save-dev ts-node
```

## Docker Issues

### "Docker command not found"

**Problem:** Docker not installed or not in PATH.

**Solution:**
1. Install Docker Desktop: https://docs.docker.com/get-docker/
2. Restart your terminal after installation
3. Verify: `docker --version`

### "Cannot connect to Docker daemon"

**Problem:** Docker Desktop not running.

**Solution:**
1. Open Docker Desktop application
2. Wait for it to fully start (whale icon should be stable)
3. Verify: `docker ps`

### "Permission denied"

**Problem:** User doesn't have Docker permissions (Linux).

**Solution:**
```bash
# Add user to docker group
sudo usermod -aG docker $USER

# Log out and log back in
# Or run:
newgrp docker
```

## Application Issues

### "No trades appearing"

**Problem:** Ingestion not working or filters too strict.

**Solutions:**

1. **Check API connectivity:**
   ```bash
   curl "https://data-api.polymarket.com/trades?limit=10"
   ```

2. **Lower thresholds temporarily** (in `.env`):
   ```
   MINIMUM_TRADE_NOTIONAL=1000
   ALERT_SCORE_THRESHOLD=50
   ```

3. **Check logs:**
   - Look for "Ingested X trades" messages
   - Look for API errors

4. **Check database:**
   ```bash
   npm run db:check
   ```

### "Too many alerts"

**Problem:** Thresholds too low or cooldowns too short.

**Solution:**

Adjust in `.env`:
```
# Increase minimum trade size
MINIMUM_TRADE_NOTIONAL=50000

# Increase score threshold
ALERT_SCORE_THRESHOLD=80

# Increase cooldowns
WALLET_COOLDOWN_HOURS=48
MARKET_COOLDOWN_HOURS=12
```

### "Application crashes"

**Problem:** Unhandled error or resource issue.

**Solutions:**

1. **Check logs** for error messages

2. **Increase Node memory** (if large data volume):
   ```bash
   NODE_OPTIONS=--max-old-space-size=4096 npm run dev
   ```

3. **Check database connection** is stable:
   ```bash
   npm run db:check
   ```

4. **Restart with clean slate:**
   ```bash
   npm run db:down
   npm run db:up
   # Wait 15 seconds
   npm run dev
   ```

## Environment Issues

### ".env file not found"

**Problem:** Environment file missing.

**Solution:**
```bash
cp .env.example .env
# Edit .env with your settings
```

### "Environment variables not loading"

**Problem:** `.env` file not being read.

**Solutions:**

1. **Verify file location:**
   ```bash
   ls -la .env  # Should be in project root
   ```

2. **Check file format:**
   - No quotes around values (unless value contains spaces)
   - No spaces around `=`
   - Use `#` for comments
   
   ```
   # Good
   DATABASE_PORT=5433
   
   # Bad
   DATABASE_PORT = "5433"
   ```

3. **Restart application** after changes:
   ```bash
   # Stop with Ctrl+C
   npm run dev
   ```

## Moving Between Machines

### "Works on my laptop but not tablet"

**Common causes:**

1. **Different `.env` file:**
   - `.env` is not committed to Git (for security)
   - Copy or recreate on new machine

2. **Docker not installed:**
   - Install Docker Desktop on new machine

3. **Different ports:**
   - Check if port 5433 is available
   - Use `npm run db:check` to verify

4. **Node version mismatch:**
   - Check: `node -v`
   - Install Node 18+ if needed

**Best practice:**
- Keep notes on your SMTP credentials (securely)
- Document any custom `.env` settings
- Use the setup script on new machines

## Getting More Help

If none of these solutions work:

1. **Check the logs:**
   ```bash
   npm run db:logs       # Database logs
   npm run dev          # Application logs
   ```

2. **Verify all services:**
   ```bash
   docker ps            # Should show polymarket-ai-db
   npm run db:check     # Should show all tables
   node -v             # Should be 18+
   docker --version    # Should be installed
   ```

3. **Start fresh:**
   ```bash
   # Stop everything
   npm run db:down
   docker system prune -f
   
   # Remove node modules
   rm -rf node_modules package-lock.json
   
   # Reinstall
   npm install
   
   # Reset database
   npm run db:up
   sleep 15
   npm run db:check
   
   # Start app
   npm run dev
   ```

4. **Review documentation:**
   - [README.md](README.md) - Overview
   - [SETUP.md](SETUP.md) - Setup guide
   - [QUICKSTART.md](QUICKSTART.md) - Quick reference
   - [ARCHITECTURE.md](ARCHITECTURE.md) - Technical details

