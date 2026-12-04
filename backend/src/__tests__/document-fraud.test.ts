import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  verifyDocumentAuthenticity,
  verifyVerhoeffChecksum,
} from "../services/document-fraud";

const CLEAN_PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n" + "A".repeat(9000),
  "latin1"
);

describe("9. Document Fraud & Authenticity Checks", () => {
  it("rejects known sample/dummy PAN cards as LIKELY_FAKE", async () => {
    const res = await verifyDocumentAuthenticity({
      buffer: CLEAN_PDF_BUFFER,
      mimeType: "application/pdf",
      fileName: "pan_card.pdf",
      category: "IDENTITY_PROOF",
      extracted: {
        source: "PAN_CARD",
        personalDetails: { pan: "ABCDE1234F", legalName: "Rahul Sharma" },
        rawOcrText: "INCOME TAX DEPARTMENT GOVT OF INDIA ABCDE1234F",
        fieldsFilled: ["PAN"],
      },
    });
    assert.equal(res.verdict, "LIKELY_FAKE");
    assert.ok(res.score < 45);
    assert.ok(res.flags.some((f) => /dummy|sample/i.test(f)));
  });

  it("detects Photoshop / Canva editing software metadata", async () => {
    const editedPdf = Buffer.from(
      "%PDF-1.4\n/Producer (Adobe Photoshop CC 2025)\n" + "B".repeat(9000),
      "latin1"
    );
    const res = await verifyDocumentAuthenticity({
      buffer: editedPdf,
      mimeType: "application/pdf",
      fileName: "pan.pdf",
      category: "IDENTITY_PROOF",
      extracted: {
        source: "PAN_CARD",
        personalDetails: { pan: "ABCPB1234K", legalName: "Abhishek Bajpai" },
        rawOcrText: "INCOME TAX DEPARTMENT GOVT OF INDIA ABCPB1234K",
        fieldsFilled: ["PAN"],
      },
    });
    assert.ok(res.verdict !== "GENUINE");
    assert.ok(res.flags.some((f) => /Adobe Photoshop/i.test(f)));
  });

  it("rejects Aadhaar card uploaded into PAN Card slot", async () => {
    const res = await verifyDocumentAuthenticity({
      buffer: CLEAN_PDF_BUFFER,
      mimeType: "application/pdf",
      fileName: "my_doc.pdf",
      category: "IDENTITY_PROOF",
      extracted: {
        source: "PAN_CARD",
        rawOcrText: "UNIQUE IDENTIFICATION AUTHORITY OF INDIA MERA AADHAAR",
        fieldsFilled: [],
      },
    });
    assert.equal(res.verdict, "LIKELY_FAKE");
    assert.ok(res.flags.some((f) => /Wrong document/i.test(f)));
  });

  it("rejects forged 12-digit Aadhaar failing UIDAI Verhoeff checksum", async () => {
    assert.equal(verifyVerhoeffChecksum("234567890123"), false);
    const res = await verifyDocumentAuthenticity({
      buffer: CLEAN_PDF_BUFFER,
      mimeType: "application/pdf",
      fileName: "aadhaar.pdf",
      category: "ADDRESS_PROOF",
      extracted: {
        source: "AADHAAR_CARD",
        rawOcrText:
          "UNIQUE IDENTIFICATION AUTHORITY OF INDIA 2345 6789 0123 ADDRESS MUMBAI 400001",
        fieldsFilled: ["PIN Code"],
      },
    });
    assert.equal(res.verdict, "LIKELY_FAKE");
    assert.ok(res.flags.some((f) => /Verhoeff checksum/i.test(f)));
  });

  it("flags Cancelled Cheque with non-existent RBI IFSC code", async () => {
    const res = await verifyDocumentAuthenticity({
      buffer: CLEAN_PDF_BUFFER,
      mimeType: "application/pdf",
      fileName: "cheque.pdf",
      category: "CANCELLED_CHEQUE",
      extracted: {
        source: "CANCELLED_CHEQUE",
        bankDetails: { ifscCode: "ZZZZ0999999" },
        ifscVerified: false,
        rawOcrText: "FAKE BANK LTD IFSC ZZZZ0999999 PAY RUPEES",
        fieldsFilled: ["IFSC Code"],
      },
    });
    assert.equal(res.verdict, "LIKELY_FAKE");
    assert.ok(res.flags.some((f) => /RBI IFSC directory/i.test(f)));
  });

  it("passes a genuine PAN Card with valid structure and matching surname initial", async () => {
    const res = await verifyDocumentAuthenticity({
      buffer: CLEAN_PDF_BUFFER,
      mimeType: "application/pdf",
      fileName: "abhishek_pan.pdf",
      category: "IDENTITY_PROOF",
      extracted: {
        source: "PAN_CARD",
        personalDetails: { pan: "ABCPB4821K", legalName: "Abhishek Bajpai" },
        rawOcrText:
          "INCOME TAX DEPARTMENT GOVT. OF INDIA PERMANENT ACCOUNT NUMBER ABCPB4821K ABHISHEK BAJPAI",
        fieldsFilled: ["PAN", "Full Legal Name"],
      },
    });
    assert.equal(res.verdict, "GENUINE");
    assert.equal(res.score, 100);
    assert.equal(res.flags.length, 0);
  });
});
