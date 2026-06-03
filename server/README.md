# Backend Server - Personal Income & Expense Management System

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create a `.env` file based on `env.example`:

   ```bash
   cp env.example .env
   ```

3. Update the `.env` file with your database credentials and JWT secret.

4. Create the MySQL database:

   ```sql
   CREATE DATABASE income_expense_db;
   ```

5. Run migrations:

   ```bash
   npm run migrate
   ```

6. Seed categories:

   ```bash
   npm run seed
   ```

7. Start the server:
   ```bash
   npm run dev
   ```

## API Documentation

Once the server is running, visit `http://localhost:3000/api-docs` for Swagger API documentation.

## Project Structure

- `config/` - Configuration files (database, swagger)
- `controllers/` - Route controllers
- `middleware/` - Express middleware (auth, validation, upload)
- `migrations/` - Database migrations
- `models/` - Sequelize models
- `routes/` - API routes
- `seeds/` - Database seeders
- `utils/` - Utility functions
- `server.js` - Application entry point
