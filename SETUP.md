# Setup Guide for New Machines

This guide helps you set up the OnPoint Market Intelligence system on a new machine (laptop, tablet, etc.) after cloning from GitHub.

## Prerequisites

Before you begin, install these on your machine:

1. **Node.js 18+**: Download from [nodejs.org](https://nodejs.org/)
2. **Docker Desktop**: Download from [docker.com](https://docs.docker.com/get-docker/)
   - For Windows/Mac: Install Docker Desktop
   - For Linux: Install Docker Engine and Docker Compose
   - Make sure Docker Desktop is **running** before proceeding

## Quick Setup (Automated)

### On Linux/Mac/Git Bash (Windows):

```bash
chmod +x setup.sh
./setup.sh
```

### On Windows (Command Prompt):

```cmd
setup.bat
```

The setup script will:
- ✅ Check for required software (Node.js, Docker)
- 📦 Install npm dependencies
- 📝 Create `.env` configuration file
- 🐘 Start PostgreSQL database in Docker
- ⏳ Wait for database initialization

## Manual Setup

If the automated script doesn't work, follow these steps:

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

```bash
# Copy the example environment file
cp .env.example .env

# Edit .env with your settings
# At minimum, configure SMTP credentials for email alerts
```

**Important for Gmail users:**
- Do not use your regular password
- Generate an app-specific password: [Instructions](https://support.google.com/accounts/answer/185833)
- Set `SMTP_USER` to your Gmail address
- Set `SMTP_PASSWORD` to the app-specific password

### 3. Start Database

```bash
npm run db:up
```

Wait about 10 seconds for PostgreSQL to initialize. The database schema will be automatically created from `src/db/schema.sql`.

### 4. Verify Database

Check that the database is running:

```bash
npm run db:logs
```

You should see logs indicating PostgreSQL is ready to accept connections.

## Running the Application

After setup is complete:

### Development Mode (Recommended for testing)

```bash
npm run dev
```

This runs with hot-reload using `ts-node`.

### Production Mode

```bash
npm run build
npm start
```

This compiles TypeScript and runs the optimized build.

## Troubleshooting

### "Docker is not running"

- Open Docker Desktop and wait for it to fully start
- Look for the Docker icon in your system tray/menu bar
- Try running `docker ps` to verify Docker is working

### "Port 5433 already in use"

Another service is using port 5433. You can either:
- Stop the other service
- Change `DATABASE_PORT` in `.env` and the port mapping in `docker-compose.yml`

### "Cannot connect to database"

1. Check Docker container is running: `docker ps | grep polymarket`
2. View logs: `npm run db:logs`
3. Wait a bit longer (first initialization can take 30+ seconds)
4. Restart database: `npm run db:down && npm run db:up`

### "Email not sending"

- Verify SMTP credentials in `.env`
- For Gmail, ensure you're using an **app-specific password**
- Check firewall isn't blocking port 587
- Try `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`

### "Module not found" errors

```bash
# Clean install
rm -rf node_modules package-lock.json
npm install
```

## Useful Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start in development mode (hot reload) |
| `npm run build` | Compile TypeScript to JavaScript |
| `npm start` | Run production build |
| `npm run db:up` | Start PostgreSQL database |
| `npm run db:down` | Stop PostgreSQL database |
| `npm run db:logs` | View database logs |

## Data Persistence

Your database data is stored in a Docker volume named `polymarket-ai_postgres_data`. This means:

- ✅ Data persists between restarts
- ✅ Data survives `docker-compose down`
- ❌ Data is **lost** if you run `docker-compose down -v` (removes volumes)

To backup your data:

```bash
# Export database
docker exec polymarket-ai-db pg_dump -U polymarket polymarket_ai > backup.sql

# Import database
docker exec -i polymarket-ai-db psql -U polymarket polymarket_ai < backup.sql
```

## Moving Between Machines

To move the project to a new machine:

1. **Commit your code** (but not `.env` - it's gitignored for security)
2. **Push to GitHub**
3. **On new machine:**
   ```bash
   git clone <your-repo-url>
   cd Polymarket-AI
   ./setup.sh  # or setup.bat on Windows
   ```
4. **Edit `.env`** with your SMTP credentials
5. **Start the application:** `npm run dev`

Your database will start fresh on the new machine. If you need to transfer data, use the backup commands above.

## Security Notes

- ⚠️ Never commit `.env` to Git (it contains passwords)
- ⚠️ Never commit database files to Git (they're large and contain data)
- ✅ The `.gitignore` file is already configured to exclude these
- ✅ Use `.env.example` to document required variables

## Next Steps

Once setup is complete:

1. 📖 Read [README.md](README.md) for system overview
2. 🚀 Read [QUICKSTART.md](QUICKSTART.md) for usage guide
3. 🏗️ Read [ARCHITECTURE.md](ARCHITECTURE.md) for technical details
4. ⚙️ Adjust thresholds in `.env` based on your needs

## Getting Help

If you're still having issues:

1. Check the console output for error messages
2. Check database logs: `npm run db:logs`
3. Verify Docker is running: `docker ps`
4. Verify Node.js version: `node -v` (should be 18+)
5. Review environment variables in `.env`

Most issues are related to:
- Docker not running
- Incorrect SMTP credentials
- Database not fully initialized (wait longer)

