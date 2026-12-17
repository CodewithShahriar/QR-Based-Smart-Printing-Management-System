import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/qr_print_mvp',
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  publicWebUrl: process.env.PUBLIC_WEB_URL || 'http://localhost:5173',
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || './uploads'),
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB || 25),
  fileRetentionHours: Number(process.env.FILE_RETENTION_HOURS || 24),
  adminEmail: process.env.ADMIN_EMAIL || 'admin@printshop.local',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123456',
  printAgentSharedSecret:
    process.env.PRINT_AGENT_SHARED_SECRET || 'dev-agent-secret-change-in-production',
};
