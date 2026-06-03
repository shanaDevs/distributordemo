import { z } from 'zod';

// Sri Lankan NIC: old format 9 digits + V/X, or new format 12 digits
const nicRegex = /^(\d{9}[vVxX])|(\d{12})$/;

export const customerSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  nic: z
    .string()
    .min(1, 'NIC is required')
    .regex(nicRegex, 'Invalid NIC. Use 9 digits + V/X (e.g. 123456789V) or 12 digits (e.g. 200012345678)'),
  mobile: z
    .string()
    .min(1, 'Mobile number is required')
    .regex(/^(0\d{9}|\d{10})$/, 'Invalid mobile. Use 10 digits starting with 0 (e.g. 0771234567)'),
  address: z.string().max(500).optional().or(z.literal('')),
  routeId: z.number().nullable().optional(),
  refId: z.coerce.number().min(1, 'Ref is required'),
});

export type CustomerFormValues = z.infer<typeof customerSchema>;
