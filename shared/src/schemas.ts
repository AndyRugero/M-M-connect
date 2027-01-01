import { z } from 'zod';

const numericPasswordSchema = z
  .string()
  .trim()
  .min(4, 'Password must be at least 4 numbers')
  .max(12, 'Password must be at most 12 numbers')
  .regex(/^\d+$/, 'Password must contain only numbers (0-9)');

const shortUsernameSchema = z
  .string()
  .trim()
  .min(2, 'Username must be at least 2 characters')
  .max(24, 'Username must be at most 24 characters')
  .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, hyphens, and underscores');

export const companyIdSchema = z.enum(['management', 'catering', 'foodworks']);

export const registerSchema = z.object({
  username: shortUsernameSchema,
  password: numericPasswordSchema,
  email: z.string().trim().email('Valid email address required').max(180).optional(),
  firstName: z.string().trim().min(1, 'First name required').max(80),
  lastName: z.string().trim().min(1, 'Last name required').max(80),
  phone: z.string().trim().max(40).optional().default(''),
  preferredLanguage: z.enum(['de', 'en']).optional().default('de'),
  departments: z.array(z.string().trim().min(1).max(60)).optional().default(['Service']),
});

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Username or email required').max(180),
  password: z.string().min(1, 'Password required').max(128),
  twoFactorCode: z.string().trim().length(6).optional(),
  portal: z.enum(['admin', 'staff']).optional(),
});

export const adminCreateStaffSchema = z.object({
  username: shortUsernameSchema.optional(),
  password: numericPasswordSchema.optional(),
  email: z.string().trim().email('Valid email required').max(180).optional(),
  firstName: z.string().trim().min(1, 'First name required').max(80),
  lastName: z.string().trim().min(1, 'Last name required').max(80),
  phone: z.string().trim().max(40).optional().default(''),
  role: z.enum(['admin', 'staff']).optional().default('staff'),
  departments: z.array(z.string().trim().min(1).max(60)).min(1, 'At least one department required'),
  preferredLanguage: z.enum(['de', 'en']).optional().default('de'),
});

export const adminUpdateStaffSchema = z.object({
  username: shortUsernameSchema.optional(),
  email: z.string().trim().email('Valid email required').max(180).optional(),
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().max(40).optional(),
  role: z.enum(['admin', 'staff']).optional(),
  departments: z.array(z.string().trim().min(1).max(60)).optional(),
  preferredLanguage: z.enum(['de', 'en']).optional(),
  isActive: z.boolean().optional(),
});

export const adminResetPasswordSchema = z.object({
  password: numericPasswordSchema.optional(),
});

export const companySettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(120),
  hoursReportEmail: z.string().trim().email('Valid company email required').max(180),
  logoUrl: z.string().trim().max(300).optional().default('/brand/MM_Connect_Logo_weiss.svg'),
  departments: z.array(z.string().trim().min(1).max(60)).min(1),
  dressCodeTemplates: z.array(z.string().trim().min(1).max(240)).min(1),
  autoSendMonthlyHours: z.boolean().default(true),
  allowSelfRegistration: z.boolean().optional().default(false),
  availabilityLocked: z.boolean().optional().default(false),
  availabilityCutoffDay: z.number().int().min(0).max(6).optional().default(4),
  availabilityCutoffTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, 'Time must be HH:mm')
    .optional()
    .default('14:30'),
});

export const createNoticeSchema = z.object({
  company: z.enum(['all', 'management', 'catering', 'foodworks']).optional().default('all'),
  title: z.string().trim().min(2, 'Title required').max(160),
  body: z.string().trim().min(2, 'Message body required').max(2000),
  type: z.enum(['shift_change', 'announcement', 'warning', 'reminder']).default('announcement'),
  mandatoryPopup: z.boolean().default(true),
  targetScope: z.enum(['all', 'staff', 'department']).optional().default('all'),
  targetUserIds: z.array(z.string().trim().min(1)).optional().default([]),
  targetDepartments: z.array(z.string().trim().min(1)).optional().default([]),
});

export const shiftSchema = z.object({
  id: z.string().uuid().optional(),
  company: companyIdSchema.default('catering'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:mm'),
  endTimeApprox: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:mm'),
  client: z.string().trim().min(1, 'Client required').max(160),
  location: z.string().trim().min(1, 'Location required').max(240),
  mapsUrl: z.string().trim().max(500).optional().default(''),
  contactPerson: z.string().trim().max(120).optional().default(''),
  contactPhone: z.string().trim().max(60).optional().default(''),
  contactEmail: z.string().trim().max(180).optional().default(''),
  dressCode: z.string().trim().max(240).optional().default(''),
  department: z.string().trim().min(1).max(60).default('Service'),
  specialTask: z.string().trim().max(120).optional().default(''),
  warningNote: z.string().trim().max(1000).optional().default(''),
  assignedStaffIds: z.array(z.string().uuid()).default([]),
  notes: z.string().trim().max(1000).optional().default(''),
  notifyTeam: z.boolean().optional().default(true),
});

export const availabilityPlanSchema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Week start must be YYYY-MM-DD'),
  availableDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).default([]),
  notes: z.string().trim().max(1000).optional().default(''),
  adminUnlocked: z.boolean().optional(),
});

export const timeEntrySchema = z.object({
  company: companyIdSchema.optional(),
  companyName: z.string().trim().max(160).optional().default(''),
  department: z.string().trim().min(1).max(60).default('Service'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Start time must be HH:mm'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'End time must be HH:mm'),
  breakMinutes: z.number().int().min(0).max(480).default(0),
  location: z.string().trim().max(240).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const adminUpdateTimeEntrySchema = timeEntrySchema.partial().extend({
  status: z.enum(['draft', 'submitted', 'approved']).optional(),
  sentToCompany: z.boolean().optional(),
});

export const vacationRequestSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD'),
  days: z.number().int().min(1).max(365),
  reason: z.string().trim().max(500).optional().default(''),
});

export const vacationDecisionSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  decisionNote: z.string().trim().max(500).optional().default(''),
});

export const workerMessageSchema = z.object({
  category: z.enum(['note', 'late_or_sick', 'shift_question', 'reminder']).optional().default('note'),
  subject: z.string().trim().max(160).optional().default(''),
  body: z.string().trim().min(2, 'Message required').max(2000),
});

export const qrVerifySchema = z.object({
  token: z.string().trim().min(10, 'QR token required'),
  shiftId: z.string().uuid().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type AdminCreateStaffInput = z.infer<typeof adminCreateStaffSchema>;
export type AdminUpdateStaffInput = z.infer<typeof adminUpdateStaffSchema>;
export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;
export type CompanySettingsInput = z.infer<typeof companySettingsSchema>;
export type CreateNoticeInput = z.infer<typeof createNoticeSchema>;
export type ShiftInput = z.infer<typeof shiftSchema>;
export type AvailabilityPlanInput = z.infer<typeof availabilityPlanSchema>;
export type TimeEntryInput = z.infer<typeof timeEntrySchema>;
export type AdminUpdateTimeEntryInput = z.infer<typeof adminUpdateTimeEntrySchema>;
export type VacationRequestInput = z.infer<typeof vacationRequestSchema>;
export type VacationDecisionInput = z.infer<typeof vacationDecisionSchema>;
export type WorkerMessageInput = z.infer<typeof workerMessageSchema>;
