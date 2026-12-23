import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Valid email address required').max(180),
  username: z
    .string()
    .trim()
    .min(2, 'Username must be at least 2 characters')
    .max(40, 'Username must be at most 40 characters')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, hyphens, and underscores'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  firstName: z.string().trim().min(1, 'First name required').max(80),
  lastName: z.string().trim().min(1, 'Last name required').max(80),
  phone: z.string().trim().max(40).optional().default(''),
  preferredLanguage: z.enum(['de', 'en']).optional().default('de'),
  departments: z.array(z.string().trim().min(1).max(60)).optional().default(['Service']),
});

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Email or username required').max(180),
  password: z.string().min(1, 'Password required').max(128),
  twoFactorCode: z.string().trim().length(6).optional(),
});

export const adminCreateStaffSchema = z.object({
  email: z.string().trim().email('Valid email required').max(180),
  firstName: z.string().trim().min(1, 'First name required').max(80),
  lastName: z.string().trim().min(1, 'Last name required').max(80),
  phone: z.string().trim().max(40).optional().default(''),
  role: z.enum(['admin', 'staff']).optional().default('staff'),
  departments: z.array(z.string().trim().min(1).max(60)).min(1, 'At least one department required'),
  preferredLanguage: z.enum(['de', 'en']).optional().default('de'),
});

export const adminUpdateStaffSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(['admin', 'staff']).optional(),
  departments: z.array(z.string().trim().min(1).max(60)).optional(),
  preferredLanguage: z.enum(['de', 'en']).optional(),
  isActive: z.boolean().optional(),
});

export const companySettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(120),
  hoursReportEmail: z.string().trim().email('Valid company email required').max(180),
  logoUrl: z.string().trim().max(300).optional().default('/brand/MM_Connect_Logo_weiss.svg'),
  departments: z.array(z.string().trim().min(1).max(60)).min(1),
  dressCodeTemplates: z.array(z.string().trim().min(1).max(240)).min(1),
  autoSendMonthlyHours: z.boolean().default(true),
});

export const createNoticeSchema = z.object({
  title: z.string().trim().min(2, 'Title required').max(160),
  body: z.string().trim().min(2, 'Message body required').max(2000),
  type: z.enum(['shift_change', 'announcement']).default('announcement'),
  mandatoryPopup: z.boolean().default(true),
});

export const qrVerifySchema = z.object({
  token: z.string().trim().min(10, 'QR token required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AdminCreateStaffInput = z.infer<typeof adminCreateStaffSchema>;
export type AdminUpdateStaffInput = z.infer<typeof adminUpdateStaffSchema>;
export type CompanySettingsInput = z.infer<typeof companySettingsSchema>;
export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;

