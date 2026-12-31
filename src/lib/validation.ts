import { z } from 'zod';

export const healthNoteSchema = z.object({
  mainConcern: z
    .string()
    .trim()
    .min(1, 'Please share your main concern before continuing.')
    .max(4000, 'Please keep your main concern under 4,000 characters.'),
  symptoms: z
    .array(z.string().trim().min(1).max(100))
    .max(20, 'You can include up to 20 symptoms.'),
  onsetDescription: z.string().trim().max(500, 'Keep onset description under 500 characters.'),
  durationDescription: z.string().trim().max(200, 'Keep duration under 200 characters.'),
  faceToFaceNote: z.string().trim().max(2000, 'Keep this note under 2,000 characters.'),
  additionalDetails: z.string().trim().max(2000, 'Keep additional details under 2,000 characters.'),
  preferredLanguage: z.string().trim().min(1).max(40),
  communicationMethod: z.enum(['write', 'voice', 'guided']),
});

export const doctorApplicationSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Please enter your full name and title.')
    .max(120, 'Name must be 120 characters or fewer.'),
  clinicName: z
    .string()
    .trim()
    .min(2, 'Please enter your clinic or hospital name.')
    .max(160, 'Clinic name must be 160 characters or fewer.'),
  staffId: z
    .string()
    .trim()
    .min(2, 'Please enter your Staff or Medical Council ID.')
    .max(40, 'Staff ID must be 40 characters or fewer.')
    .regex(/^[a-zA-Z0-9_\-/]+$/, 'Staff ID may only contain letters, numbers, dashes, underscores, or slashes.'),
  specialty: z.string().trim().max(100, 'Specialty must be 100 characters or fewer.'),
});

export const issueReportSchema = z
  .string()
  .trim()
  .min(5, 'Please briefly describe the access issue.')
  .max(500, 'Report must be 500 characters or fewer.');

export const DEFAULT_SYMPTOM_SUGGESTIONS = [
  'Lower abdominal pain',
  'Unusual spotting',
  'Fatigue',
  'Discomfort sitting',
  'Skin rash or irritation',
  'Mood or anxiety changes',
  'Sleep disruption',
  'Burning or itching',
];

export const LANGUAGE_OPTIONS = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Spanish',
  'French',
  'Arabic',
  'Mandarin',
];

export const EXPIRY_OPTIONS = [
  { label: '15 minutes', value: 15 },
  { label: '30 minutes', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '4 hours', value: 240 },
  { label: '24 hours', value: 1440 },
];
