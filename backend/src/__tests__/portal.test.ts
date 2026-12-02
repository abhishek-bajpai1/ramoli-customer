import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addressSectionSchema,
  bankDetailsSchema,
  basicProfileSchema,
  consentSubmissionSchema,
  employmentSectionSchema,
  formatInr,
  incomeObligationsSchema,
  loanRequirementSchema,
  maskAccountNumber,
  maskMobile,
  maskPan,
  otpRequestSchema,
  otpVerifySchema,
  personalDetailsSchema,
} from "../validation/schemas";
import {
  createSessionToken,
  hashOtp,
  verifySessionToken,
} from "../middleware/auth";
import { sanitizeAuditMetadata } from "../services/audit";

describe("1. Sensitive Data Masking & INR Formatting", () => {
  it("masks Indian mobile numbers preserving only prefix and last 4 digits", () => {
    assert.equal(maskMobile("9876543210"), "+91 98XXXX3210");
    assert.equal(maskMobile("12"), "******");
  });

  it("masks PAN numbers hiding middle characters", () => {
    assert.equal(maskPan("ABCDE1234F"), "ABXXX1234F");
    assert.equal(maskPan("invalid"), "XXXXXXXXXX");
    assert.equal(maskPan(""), "");
  });

  it("masks bank account numbers showing only last 4 digits", () => {
    assert.equal(maskAccountNumber("123456789012"), "XXXXXXXX9012");
    assert.equal(maskAccountNumber("1234"), "XXXX");
  });

  it("formats INR values with Indian number grouping", () => {
    assert.equal(formatInr(500000), "₹5,00,000");
    assert.equal(formatInr(null), "₹0");
  });
});

describe("2. Auth, OTP & Basic Profile Schemas", () => {
  it("accepts valid Indian mobile number with accepted terms", () => {
    const res = otpRequestSchema.safeParse({
      mobile: "9876543210",
      acceptedTerms: true,
    });
    assert.equal(res.success, true);
  });

  it("rejects invalid Indian mobile numbers and unaccepted terms", () => {
    assert.equal(
      otpRequestSchema.safeParse({ mobile: "1234567890", acceptedTerms: true })
        .success,
      false
    );
    assert.equal(
      otpRequestSchema.safeParse({ mobile: "9876543210", acceptedTerms: false })
        .success,
      false
    );
  });

  it("validates 6-digit OTP format strictly", () => {
    assert.equal(
      otpVerifySchema.safeParse({ mobile: "9876543210", otp: "123456" }).success,
      true
    );
    assert.equal(
      otpVerifySchema.safeParse({ mobile: "9876543210", otp: "12345" }).success,
      false
    );
    assert.equal(
      otpVerifySchema.safeParse({ mobile: "9876543210", otp: "12345a" }).success,
      false
    );
  });

  it("validates basic customer profile name and email", () => {
    assert.equal(
      basicProfileSchema.safeParse({
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
      }).success,
      true
    );
    assert.equal(
      basicProfileSchema.safeParse({ fullName: "A", email: "bad-email" })
        .success,
      false
    );
  });
});

describe("3. Section 1 — Loan Requirement Schema", () => {
  it("accepts valid loan amount, tenure, and purpose", () => {
    const res = loanRequirementSchema.safeParse({
      requestedAmount: 500000,
      preferredTenureMonths: 36,
      purpose: "Home Renovation",
      existingRamoliCustomer: "NO",
    });
    assert.equal(res.success, true);
  });

  it("rejects out-of-range amount and unsupported tenure", () => {
    assert.equal(
      loanRequirementSchema.safeParse({
        requestedAmount: 10000,
        preferredTenureMonths: 36,
        purpose: "Travel",
      }).success,
      false
    );
    assert.equal(
      loanRequirementSchema.safeParse({
        requestedAmount: 5000000,
        preferredTenureMonths: 36,
        purpose: "Travel",
      }).success,
      false
    );
    assert.equal(
      loanRequirementSchema.safeParse({
        requestedAmount: 300000,
        preferredTenureMonths: 72,
        purpose: "Travel",
      }).success,
      false
    );
  });
});

describe("4. Section 2 — Personal Details Schema", () => {
  it("accepts valid adult applicant with valid PAN", () => {
    const res = personalDetailsSchema.safeParse({
      legalName: "Priya Verma",
      dateOfBirth: "1994-06-15",
      gender: "FEMALE",
      maritalStatus: "SINGLE",
      pan: "abcde1234f",
    });
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.pan, "ABCDE1234F");
    }
  });

  it("rejects underage applicant and malformed PAN", () => {
    assert.equal(
      personalDetailsSchema.safeParse({
        legalName: "Minor User",
        dateOfBirth: "2012-01-01",
        gender: "MALE",
        maritalStatus: "SINGLE",
        pan: "ABCDE1234F",
      }).success,
      false
    );
    assert.equal(
      personalDetailsSchema.safeParse({
        legalName: "Priya Verma",
        dateOfBirth: "1994-06-15",
        gender: "FEMALE",
        maritalStatus: "SINGLE",
        pan: "INVALIDPAN",
      }).success,
      false
    );
  });
});

describe("5. Section 3 — Address Details Schema", () => {
  it("accepts valid Indian address with 6-digit PIN code", () => {
    const res = addressSectionSchema.safeParse({
      currentAddress: {
        line1: "42 MG Road, Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        pinCode: "560038",
      },
      residenceType: "RENTED",
      yearsAtCurrentAddress: 3,
      permanentSameAsCurrent: true,
    });
    assert.equal(res.success, true);
  });

  it("rejects invalid PIN code and missing permanent address when checkbox unchecked", () => {
    assert.equal(
      addressSectionSchema.safeParse({
        currentAddress: {
          line1: "42 MG Road",
          city: "Bengaluru",
          state: "Karnataka",
          pinCode: "000123",
        },
        residenceType: "RENTED",
        yearsAtCurrentAddress: 2,
        permanentSameAsCurrent: true,
      }).success,
      false
    );

    assert.equal(
      addressSectionSchema.safeParse({
        currentAddress: {
          line1: "42 MG Road",
          city: "Bengaluru",
          state: "Karnataka",
          pinCode: "560038",
        },
        residenceType: "RENTED",
        yearsAtCurrentAddress: 2,
        permanentSameAsCurrent: false,
      }).success,
      false
    );
  });
});

describe("6. Section 4 & 5 — Employment, Income & Obligations Schemas", () => {
  it("accepts valid Salaried and Self-Employed profiles", () => {
    assert.equal(
      employmentSectionSchema.safeParse({
        employmentType: "SALARIED",
        employerOrBusinessName: "Infosys Limited",
        industry: "Information Technology & Software",
        designationOrNature: "Senior Engineer",
        totalExperienceYears: 5,
        currentTenureYears: 2,
        workEmail: "priya@infosys.com",
      }).success,
      true
    );

    assert.equal(
      incomeObligationsSchema.safeParse({
        monthlyNetIncome: 85000,
        incomeFrequency: "MONTHLY",
        hasExistingLoans: "YES",
        totalExistingMonthlyEmi: 12000,
      }).success,
      true
    );
  });

  it("rejects below-threshold income and negative EMIs", () => {
    assert.equal(
      incomeObligationsSchema.safeParse({
        monthlyNetIncome: 5000,
        incomeFrequency: "MONTHLY",
        hasExistingLoans: "NO",
        totalExistingMonthlyEmi: 0,
      }).success,
      false
    );
    assert.equal(
      incomeObligationsSchema.safeParse({
        monthlyNetIncome: 50000,
        incomeFrequency: "MONTHLY",
        hasExistingLoans: "YES",
        totalExistingMonthlyEmi: -100,
      }).success,
      false
    );
  });
});

describe("7. Section 6 & 7 — Bank Details & Consents Schemas", () => {
  it("validates Indian bank account number and IFSC format", () => {
    const ok = bankDetailsSchema.safeParse({
      accountHolderName: "Priya Verma",
      accountNumber: "123456789012",
      ifscCode: "hdfc0001234",
      accountType: "SALARY",
    });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.ifscCode, "HDFC0001234");

    assert.equal(
      bankDetailsSchema.safeParse({
        accountHolderName: "Priya Verma",
        accountNumber: "12345",
        ifscCode: "BADIFSC",
        accountType: "SAVINGS",
      }).success,
      false
    );
  });

  it("validates consent payload structure", () => {
    assert.equal(
      consentSubmissionSchema.safeParse({
        consents: [{ key: "PRIVACY_NOTICE", accepted: true }],
      }).success,
      true
    );
    assert.equal(
      consentSubmissionSchema.safeParse({ consents: [] }).success,
      false
    );
  });
});

describe("8. Session Token & OTP Hashing Security", () => {
  it("creates and verifies HMAC-SHA256 signed session tokens", () => {
    const token = createSessionToken("cust_test_123");
    const payload = verifySessionToken(token);
    assert.ok(payload);
    assert.equal(payload.sub, "cust_test_123");
  });

  it("rejects tampered, forged, or malformed session tokens", () => {
    const token = createSessionToken("cust_test_123");
    const [body, sig] = token.split(".");
    const tamperedBody = Buffer.from(
      JSON.stringify({ sub: "cust_admin_999", iat: 1, exp: 9999999999 })
    ).toString("base64url");

    assert.equal(verifySessionToken(`${tamperedBody}.${sig}`), null);
    assert.equal(verifySessionToken(`${body}.invalidsignature`), null);
    assert.equal(verifySessionToken("not-a-valid-token"), null);
  });

  it("binds OTP hash to mobile number so OTPs cannot be replayed across users", () => {
    const h1 = hashOtp("9876543210", "123456");
    const h2 = hashOtp("9876543211", "123456");
    assert.notEqual(h1, h2);
  });

  it("strips sensitive PII keys from audit log metadata", () => {
    const clean = sanitizeAuditMetadata({
      status: "SUBMITTED",
      pan: "ABCDE1234F",
      otp: "123456",
      accountNumber: "123456789012",
      consentVersion: "v1.0-2026-12",
    });
    assert.deepEqual(clean, {
      status: "SUBMITTED",
      consentVersion: "v1.0-2026-12",
    });
  });
});
