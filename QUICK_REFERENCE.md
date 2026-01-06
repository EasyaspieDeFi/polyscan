# Quick Reference Card

Quick commands for common tasks. Keep this handy!

## 🚀 First Time Setup (New Machine)

```bash
# Mac/Linux/Git Bash
./setup.sh

# Windows
setup.bat

# Then edit .env with your SMTP credentials
# Then run: npm run dev
```

## 📦 Essential Commands

| Command | What it does |
|---------|-------------|
| `npm run dev` | Start app in development mode |
| `npm run build` | Compile TypeScript |
| `npm start` | Run production build |
| `npm run db:check` | Check database connection |

## 🐘 Database Commands

| Command | What it does |
|---------|-------------|
| `npm run db:up` | Start database |
| `npm run db:down` | Stop database (keeps data) |
| `npm run db:reset` | Delete all data and restart |
| `npm run db:logs` | View database logs |
| `npm run db:check` | Verify connection & show tables |

## 🔧 Troubleshooting

### Database won't connect
```bash
docker ps                # Check if running
npm run db:up           # Start it
sleep 10                # Wait
npm run db:check        # Verify
```

### Clean slate restart
```bash
npm run db:down
npm run db:up
sleep 15
npm run db:check
npm run dev
```

### Fresh install
```bash
rm -rf node_modules package-lock.json
npm install
npm run db:reset
sleep 15
npm run dev
```

## ⚙️ Configuration (.env)

### Essential Settings
```bash
# Database (usually don't change)
DATABASE_HOST=localhost
DATABASE_PORT=5433

# Email (MUST configure)
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password
EMAIL_TO=recipient@example.com

# Gmail App Password:
# https://support.google.com/accounts/answer/185833
```

### Tuning Settings
```bash
# Higher = fewer alerts
ALERT_SCORE_THRESHOLD=70

# Higher = only big trades
MINIMUM_TRADE_NOTIONAL=25000

# Hours between alerts
WALLET_COOLDOWN_HOURS=24
MARKET_COOLDOWN_HOURS=6
```

## 🔍 Quick Diagnostics

Check everything:
```bash
node -v                 # Should be 18+
docker --version        # Should be installed
docker ps               # Should show polymarket-ai-db
npm run db:check        # Should show tables
```

## 📊 Direct Database Access

```bash
# Connect to database
docker exec -it polymarket-ai-db psql -U polymarket -d polymarket_ai

# Useful queries (inside psql):
\dt                     # List tables
\d trades              # Describe trades table

SELECT COUNT(*) FROM trades;
SELECT COUNT(*) FROM alerts;
SELECT * FROM alerts ORDER BY triggered_at DESC LIMIT 5;
```

## 🌐 Moving to New Machine

1. **On old machine:** Commit and push to GitHub
2. **On new machine:**
   ```bash
   git clone <your-repo-url>
   cd Polymarket-AI
   ./setup.sh  # or setup.bat
   ```
3. **Edit `.env`** with SMTP credentials
4. **Start:** `npm run dev`

## 📖 Documentation Files

- `README.md` - Project overview
- `QUICKSTART.md` - Getting started guide
- `SETUP.md` - Detailed setup instructions
- `TROUBLESHOOTING.md` - Fix common issues
- `ARCHITECTURE.md` - Technical details

## 🆘 Emergency Commands

### App won't start
```bash
# Check if database is the issue
npm run db:check

# Check if it's a code issue
npm run build

# Check logs
npm run db:logs
```

### Stop everything
```bash
# Stop app: Ctrl+C
# Stop database:
npm run db:down
```

### Nuclear option (delete everything)
```bash
npm run db:down
docker-compose down -v
rm -rf node_modules package-lock.json
npm install
npm run db:up
sleep 15
npm run dev
```

## 💡 Pro Tips

1. **Keep `.env` secure** - Never commit it to Git
2. **Use app-specific passwords** - For Gmail, not regular password
3. **Wait after db:up** - Give it 10-15 seconds to initialize
4. **Check db:logs first** - Most errors show up there
5. **Lower thresholds to test** - Use MINIMUM_TRADE_NOTIONAL=1000 to test

## 📱 Tablet-Specific Tips

- Make sure Docker Desktop can run on your tablet OS
- Consider using lower thresholds to reduce processing
- Use `npm start` (production) instead of `npm run dev` to save resources
- Monitor memory usage with `docker stats`

## 🔗 Quick Links

- [Gmail App Passwords](https://support.google.com/accounts/answer/185833)
- [Docker Desktop](https://docs.docker.com/get-docker/)
- [Node.js Downloads](https://nodejs.org/)
- [PostgreSQL Docs](https://www.postgresql.org/docs/)

---

**Need help?** See [TROUBLESHOOTING.md](TROUBLESHOOTING.md)

