import { Router } from 'express';
import { getUsers, createUser, toggleUserStatus, getCompanyStats } from '../controllers/users.controller';
import { authenticate, authorize, requireTenant } from '../middleware/auth';
import { Role } from '../types';

const router = Router();

router.get('/stats',   authenticate, authorize(Role.COMPANY_ADMIN), requireTenant, getCompanyStats);
router.get('/',        authenticate, authorize(Role.PLATFORM_ADMIN, Role.COMPANY_ADMIN), getUsers);
router.post('/',       authenticate, authorize(Role.COMPANY_ADMIN), requireTenant, createUser);
router.patch('/:id/status', authenticate, authorize(Role.PLATFORM_ADMIN, Role.COMPANY_ADMIN), toggleUserStatus);

export default router;
