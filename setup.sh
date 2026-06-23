#!/bin/bash

# Exit immediately if a command exits with a non-zero status
set -e

echo "=================================================="
echo "          DeviceHub MVP Setup Automator           "
echo "=================================================="

echo ""
echo "Step 1: Setting up NestJS Backend..."
cd backend
npm install
npx prisma generate
npx prisma db push
cd ..

echo ""
echo "Step 2: Setting up Next.js Web Dashboard..."
cd frontend
npm install --legacy-peer-deps
cd ..

echo ""
echo "Step 3: Setting up macOS Swift Agent..."
cd mac-agent
# Build the native agent binary
swift build
cd ..

echo ""
echo "=================================================="
echo " Setup Completed Successfully!"
echo "=================================================="
echo ""
echo "To run the DeviceHub platform:"
echo "1. Start NestJS Backend (Port 3001):"
echo "   cd backend && npm run start:dev"
echo ""
echo "2. Start Next.js Web Dashboard (Port 3000):"
echo "   cd frontend && npm run dev"
echo ""
echo "3. Start macOS Native Agent (Port 8080):"
echo "   cd mac-agent && swift run"
echo ""
echo "4. Build and Run the Android Companion App:"
echo "   Open the './android-app' folder in Android Studio and deploy to your device."
echo "=================================================="
