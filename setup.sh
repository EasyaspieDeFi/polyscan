#!/bin/bash

# OnPoint Market Intelligence - Setup Script
# This script helps you get started quickly on a new machine

set -e  # Exit on error

echo "=========================================="
echo "OnPoint Market Intelligence - Setup"
echo "=========================================="
echo ""

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    echo "   Visit: https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18+ required. You have: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) found"

# Check for Docker
if ! command -v docker &> /dev/null; then
    echo "❌ Docker is not installed. Please install Docker first."
    echo "   Visit: https://docs.docker.com/get-docker/"
    exit 1
fi

echo "✅ Docker found"

# Check for Docker Compose
if ! command -v docker-compose &> /dev/null; then
    echo "❌ Docker Compose is not installed."
    echo "   Visit: https://docs.docker.com/compose/install/"
    exit 1
fi

echo "✅ Docker Compose found"
echo ""

# Install npm dependencies
echo "📦 Installing npm dependencies..."
npm install
echo ""

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file from template..."
    cp .env.example .env
    echo "⚠️  Please edit .env and configure your SMTP credentials"
    echo "   For Gmail: Use an app-specific password, not your regular password"
    echo "   Instructions: https://support.google.com/accounts/answer/185833"
    echo ""
else
    echo "✅ .env file already exists"
fi

# Start database
echo "🐘 Starting PostgreSQL database..."
docker-compose up -d

echo ""
echo "⏳ Waiting for database to initialize (10 seconds)..."
sleep 10

# Check if database is ready
echo "🔍 Checking database connection..."
if docker exec polymarket-ai-db pg_isready -U polymarket > /dev/null 2>&1; then
    echo "✅ Database is ready"
else
    echo "⚠️  Database might still be initializing. Check with: npm run db:logs"
fi

echo ""
echo "=========================================="
echo "✨ Setup Complete!"
echo "=========================================="
echo ""
echo "Next steps:"
echo "1. Edit .env and configure your SMTP credentials"
echo "2. Run 'npm run dev' to start the application"
echo "3. Check README.md for more information"
echo ""
echo "Useful commands:"
echo "  npm run dev      - Start in development mode"
echo "  npm run build    - Build for production"
echo "  npm start        - Run production build"
echo "  npm run db:logs  - View database logs"
echo "  npm run db:down  - Stop database"
echo ""

