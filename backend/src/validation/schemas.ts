import { z } from "zod";
import { PERSONAL_LOAN_CONFIG } from "../config/personal-loan";

export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const PIN_CODE_REGEX = /^[1-9][0-9]{5}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const ACCOUNT_NUMBER_REGEX = /^\d{9,18}$/;

export function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length < 4) return "******";
  return `+91 ${digits.slice(0, 2)}XXXX${digits.slice(-4)}`;
}

export function maskPan(pan?: string): string {
  if (!pan) return "";
  const clean = pan.trim().toUpperCase();
  if (clean.length !== 10) return "XXXXXXXXXX";
  return `${clean.slice(0, 2)}XXX${clean.slice(5, 9)}${clean.slice(9)}`;
}

export function maskAccountNumber(accountNumber?: string): string {
  if (!accountNumber) return "";
  const clean = accountNumber.replace(/\s+/g, "");
  if (clean.length <= 4) return "XXXX";
  return `${"X".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export function formatInr(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) {
    return "₹0";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export const otpRequestSchema = z.object({
  mobile: z
    .string()
    .trim()
    .regex(
      INDIAN_MOBILE_REGEX,
      "Enter a valid 10-digit Indian mobile number starting with 6–9."
    ),
  acceptedTerms: z.boolean().refine((val) => val === true, {
    message:
      "Please acknowledge the Privacy Notice and Terms of Use to continue.",
  }),
});

export const otpVerifySchema = z.object({
  mobile: z
    .string()
    .trim()
    .regex(INDIAN_MOBILE_REGEX, "Enter a valid 10-digit Indian mobile number."),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit OTP sent to your mobile number."),
});

export const basicProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full legal name (at least 2 characters).")
    .max(100, "Name cannot exceed 100 characters."),
  email: z.string().trim().email("Enter a valid email address."),
});

export const loanRequirementSchema = z.object({
  requestedAmount: z
    .number({ invalid_type_error: "Enter a valid loan amount in INR." })
    .min(
      PERSONAL_LOAN_CONFIG.amountMin,
      `Minimum requested amount is ${formatInr(PERSONAL_LOAN_CONFIG.amountMin)}.`
    )
    .max(
      PERSONAL_LOAN_CONFIG.amountMax,
      `Maximum requested amount is ${formatInr(PERSONAL_LOAN_CONFIG.amountMax)}.`
    ),
  preferredTenureMonths: z
    .number({ invalid_type_error: "Select a preferred tenure." })
    .refine((v) => PERSONAL_LOAN_CONFIG.tenureOptionsMonths.includes(v), {
      message: "Select one of the available tenure options.",
    }),
  purpose: z.string().trim().min(2, "Select a loan purpose."),
  purposeOther: z.string().trim().max(120).optional(),
  existingRamoliCustomer: z.enum(["YES", "NO"]).optional(),
});

export const personalDetailsSchema = z.object({
  legalName: z
    .string()
    .trim()
    .min(2, "Enter your full legal name as per PAN.")
    .max(100, "Name cannot exceed 100 characters."),
  dateOfBirth: z
    .string()
    .trim()
    .refine((val) => {
      const dob = new Date(val);
      if (Number.isNaN(dob.getTime())) return false;
      const today = new Date();
      let age = today.getFullYear() - dob.getFullYear();
      const monthDiff = today.getMonth() - dob.getMonth();
      if (
        monthDiff < 0 ||
        (monthDiff === 0 && today.getDate() < dob.getDate())
      ) {
        age--;
      }
      return (
        age >= PERSONAL_LOAN_CONFIG.minAgeYears &&
        age <= PERSONAL_LOAN_CONFIG.maxAgeYears
      );
    }, `Applicant age must be between ${PERSONAL_LOAN_CONFIG.minAgeYears} and ${PERSONAL_LOAN_CONFIG.maxAgeYears} years.`),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"]),
  maritalStatus: z.enum(["SINGLE", "MARRIED", "OTHER"]),
  pan: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .refine((s) => s === "" || PAN_REGEX.test(s), {
      message: "Enter a valid 10-character PAN (e.g., ABCDE1234F).",
    })
    .optional(),
  fatherOrSpouseName: z.string().trim().max(100).optional(),
});

const addressItemSchema = z.object({
  line1: z
    .string()
    .trim()
    .min(5, "Enter house/flat number and street address.")
    .max(150),
  line2: z.string().trim().max(150).optional(),
  landmark: z.string().trim().max(100).optional(),
  city: z.string().trim().min(2, "Enter your city.").max(80),
  state: z.string().trim().min(2, "Select your state."),
  pinCode: z
    .string()
    .trim()
    .regex(PIN_CODE_REGEX, "Enter a valid 6-digit Indian PIN code."),
});

export const addressSectionSchema = z
  .object({
    currentAddress: addressItemSchema,
    residenceType: z.enum([
      "OWNED",
      "RENTED",
      "FAMILY_OWNED",
      "COMPANY_PROVIDED",
    ]),
    yearsAtCurrentAddress: z.number().min(0).max(80),
    permanentSameAsCurrent: z.boolean(),
    permanentAddress: addressItemSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.permanentSameAsCurrent && !data.permanentAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["permanentAddress", "line1"],
        message:
          "Provide your permanent address or select 'Same as current address'.",
      });
    }
  });

export const employmentSectionSchema = z.object({
  employmentType: z.enum(["SALARIED", "SELF_EMPLOYED"]),
  employerOrBusinessName: z
    .string()
    .trim()
    .min(2, "Enter your employer or business name.")
    .max(120),
  industry: z.string().trim().min(2, "Select your industry."),
  designationOrNature: z
    .string()
    .trim()
    .min(2, "Enter your designation or nature of business.")
    .max(100),
  totalExperienceYears: z.number().min(0).max(60),
  currentTenureYears: z.number().min(0).max(60),
  workEmail: z
    .string()
    .trim()
    .email("Enter a valid official email address.")
    .optional()
    .or(z.literal("")),
  gstRegistered: z.enum(["YES", "NO"]).optional(),
});

export const incomeObligationsSchema = z.object({
  monthlyNetIncome: z
    .number()
    .min(10000, "Monthly net income must be at least ₹10,000.")
    .max(50000000),
  incomeFrequency: z.enum(["MONTHLY", "BIWEEKLY", "QUARTERLY", "ANNUAL"]),
  otherMonthlyIncome: z.number().min(0).max(50000000).optional(),
  hasExistingLoans: z.enum(["YES", "NO"]),
  totalExistingMonthlyEmi: z.number().min(0).max(50000000),
  creditCardObligations: z.number().min(0).max(50000000).optional(),
});

export const bankDetailsSchema = z.object({
  accountHolderName: z
    .string()
    .trim()
    .min(2, "Enter the account holder name as per bank records.")
    .max(100),
  accountNumber: z
    .string()
    .trim()
    .refine((s) => s === "" || ACCOUNT_NUMBER_REGEX.test(s), {
      message: "Enter a valid bank account number (9 to 18 digits).",
    })
    .optional(),
  ifscCode: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .refine((s) => IFSC_REGEX.test(s), {
      message: "Enter a valid 11-character IFSC code (e.g., HDFC0001234).",
    }),
  bankName: z.string().trim().max(100).optional(),
  branchName: z.string().trim().max(120).optional(),
  accountType: z.enum(["SAVINGS", "CURRENT", "SALARY"]),
});

export const consentSubmissionSchema = z.object({
  consents: z
    .array(
      z.object({
        key: z.string().min(1),
        accepted: z.boolean(),
      })
    )
    .min(1),
});
