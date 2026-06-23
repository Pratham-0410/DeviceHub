# DeviceHub 📱💻

DeviceHub is a multi-platform device monitoring and management dashboard designed to track and manage multiple client devices (macOS, Android, and more) from a centralized web interface. 

This repository is currently a **Work in Progress (WIP)** and serves as a primary learning project for exploring NestJS, Next.js, Swift agent development, and Android companion applications.

---

## 🎓 My Learning Journey & AI Collaboration

This repository is a sandbox where I am actively learning modern full-stack web and native application development. Almost everything in this project—from NestJS and Prisma to Next.js, Swift, and Android—represents a new framework or concept that I am currently studying and mastering.

### How I'm Learning:
* **AI as a Tutor & Pair Programmer:** I collaborate with AI (specifically Antigravity, an AI agent) to help me structure components, explain complex features, and troubleshoot bugs. 
* **Active Review & Understanding:** I do not copy-paste blindly. I review, test, run, and experiment with the suggested code to thoroughly understand the *why* and *how* behind every architectural decision.
* **Hands-on Experimentation:** This project is about gaining real-world experience with databases (Prisma & SQLite), native operating system API calls (IOKit in Swift), and Android APIs.

I want this repository to be a transparent record of my growth, show my ability to adopt new technologies rapidly, and demonstrate how I use modern tools like AI to accelerate my learning.


---

## 🏗️ Architecture Overview

The project is structured as a monorepo containing four main components:

1. **`backend/` (NestJS API)**
   - Built with **NestJS** and TypeScript.
   - Database interaction managed via **Prisma ORM** with SQLite (`dev.db`).
   - Handles device registration, metric logging (CPU, RAM, storage, battery), connection history, and pairing workflows.

2. **`frontend/` (Next.js Dashboard)**
   - Built with **Next.js** (App Router), TailwindCSS, and Lucide React icons.
   - Provides an interactive dashboard showing real-time device health, pairing controls, application usage, and system events.

3. **`mac-agent/` (macOS Swift Agent)**
   - A native Swift command-line agent.
   - Monitors macOS system metrics (CPU, RAM, battery percentage, charging state) and pushes them to the backend.

4. **`android-app/` (Android Companion App)**
   - Companion application built for Android devices.
   - Integrates with the platform to report device specs, connectivity states, and background metrics.

---

## 🚀 Getting Started

### Prerequisites

Ensure you have the following installed on your local machine:
- **Node.js** (v18 or higher recommended) & **npm**
- **Swift** (bundled with Xcode Command Line Tools)
- **Android Studio** (for building/running the companion app)

---

### ⚙️ Setup Instructions

You can set up the entire project (backend, frontend, and macOS agent dependencies) automatically using the provided shell script:

```bash
chmod +x setup.sh
./setup.sh
```

This script will:
1. Install NestJS backend dependencies, generate the Prisma client, and push the initial database schema.
2. Install Next.js frontend dependencies.
3. Build the native Swift macOS agent.

---

### 🏃 Running the Services

To start the different parts of the project, run the following commands in separate terminal sessions:

#### 1. Start the Backend API (runs on Port `3001`):
```bash
cd backend
npm run start:dev
```

#### 2. Start the Next.js Web Dashboard (runs on Port `3000`):
```bash
cd frontend
npm run dev
```

#### 3. Run the macOS Native Agent:
```bash
cd mac-agent
swift run
```

#### 4. Run the Android Companion App:
- Open the `android-app` directory in **Android Studio**.
- Sync Gradle and run the app on a physical device or virtual emulator.

---

## 🛠️ Tech Stack & Learning Goals
- **Backend:** NestJS, TypeScript, Prisma, SQLite
- **Frontend:** Next.js (React), TailwindCSS, State Management
- **Native Client (Mac):** Swift, macOS System APIs
- **Native Client (Android):** Kotlin/Java, Gradle, Android SDK
