import { Router } from 'express';
import {
  getAllTenants, getTenantById, getMyTenant,
  updateMyTenant, toggleTenantStatus, getPlatformStats,
  createTenant, getPlatformFullStats, getAuditLogs,
} from '../controllers/tenants.controller';
import { authenticate, authorize, requireTenant } from '../middleware/auth';
import { Role } from '../types';

const router = Router();

// ── Platform Admin ────────────────────────────────────────────────────────────
router.get('/stats',          authenticate, authorize(Role.PLATFORM_ADMIN), getPlatformStats);
router.get('/stats/full',     authenticate, authorize(Role.PLATFORM_ADMIN), getPlatformFullStats);
router.get('/audit',          authenticate, authorize(Role.PLATFORM_ADMIN, Role.COMPANY_ADMIN), getAuditLogs);
router.get('/',               authenticate, authorize(Role.PLATFORM_ADMIN), getAllTenants);
router.post('/',              authenticate, authorize(Role.PLATFORM_ADMIN), createTenant);
router.get('/:id',            authenticate, authorize(Role.PLATFORM_ADMIN), getTenantById);
router.patch('/:id/status',   authenticate, authorize(Role.PLATFORM_ADMIN), toggleTenantStatus);

// ── Company Admin — own tenant ─────────────────────────────────────────────────
router.get('/my/profile',     authenticate, authorize(Role.COMPANY_ADMIN), requireTenant, getMyTenant);
router.patch('/my/profile',   authenticate, authorize(Role.COMPANY_ADMIN), requireTenant, updateMyTenant);

export default router;
