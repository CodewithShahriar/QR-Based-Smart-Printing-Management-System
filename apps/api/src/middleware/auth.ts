import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AdminJwtPayload {
  userId: string;
  email: string;
  shopId: string;
  role: 'owner' | 'staff';
}

export interface AuthRequest extends Request {
  admin?: AdminJwtPayload;
  agentId?: string;
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AdminJwtPayload;
    req.admin = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requirePrintAgent(req: AuthRequest, res: Response, next: NextFunction): void {
  const secret = req.headers['x-agent-secret'];
  const agentId = req.headers['x-agent-id'];

  if (
    typeof secret !== 'string' ||
    secret !== env.printAgentSharedSecret ||
    typeof agentId !== 'string' ||
    !agentId.trim()
  ) {
    res.status(401).json({ error: 'Unauthorized print agent credentials.' });
    return;
  }

  req.agentId = agentId.trim();
  next();
}
