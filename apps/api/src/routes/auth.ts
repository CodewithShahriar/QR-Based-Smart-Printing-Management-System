import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { AdminUser } from '../models/AdminUser';
import { env } from '../config/env';
import { requireAdmin, AuthRequest } from '../middleware/auth';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid email and password are required.' });
    return;
  }

  const user = await AdminUser.findOne({ email: parsed.data.email.toLowerCase() });
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      shopId: user.shopId.toString(),
      role: user.role,
    },
    env.jwtSecret,
    { expiresIn: '12h' }
  );

  res.json({
    token,
    user: {
      id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      shopId: user.shopId,
    },
  });
});

router.get('/me', requireAdmin, async (req: AuthRequest, res) => {
  const user = await AdminUser.findById(req.admin?.userId).select('-passwordHash');
  if (!user) {
    res.status(404).json({ error: 'Admin user not found.' });
    return;
  }
  res.json({ user });
});

export default router;
