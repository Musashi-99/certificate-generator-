import { buildRoster, rosterCsv } from "@/lib/roster";
import { describe, expect, it } from "vitest";
import { CERTIFICATE_NUMBER_PATTERN, generateCertificateNumber, verificationUrl } from "@/lib/certificate-number";
import { formatDate, parseDate } from "@/lib/dates";
import { layoutErrors } from "@/lib/layout";
import { canRevoke, certificateScope, hasLab, type Actor } from "@/server/authz";
import { placeholderLayout } from "@/server/dev/placeholder";
import { assertSafeSvg, detectType } from "@/server/pdf/template-source";
import { escapeHtml } from "@/server/services/email";
import { safeCell, toCsv } from "@/server/services/spreadsheet";

describe("certificate numbers", () => {
  it("are formatted, unique and unambiguous", () => {
    const numbers = new Set(Array.from({ length: 5000 }, () => generateCertificateNumber("IEDC", 2026)));
    expect(numbers.size).toBe(5000);
    for (const n of numbers) {
      expect(n).toMatch(CERTIFICATE_NUMBER_PATTERN);
      expect(n.slice(9)).not.toMatch(/[01OIL]/);
    }
  });
  it("builds the verification URL from the configured base only", () => {
    expect(verificationUrl("https://c.example.edu/", "IEDC-2026-ABCDEFGH")).toBe("https://c.example.edu/verify/IEDC-2026-ABCDEFGH");
  });
});

describe("dates", () => {
  it("parses ISO, day-first and Excel serial values", () => {
    expect(parseDate("2026-05-18")).toBe("2026-05-18");
    expect(parseDate("05/06/2026")).toBe("2026-06-05");
    expect(parseDate(46160)).toBe("2026-05-18");
    expect(parseDate(new Date("2026-05-18T00:00:00Z"))).toBe("2026-05-18");
  });
  it("rejects impossible dates", () => {
    for (const value of ["31/02/2026", "2026-13-01", "tomorrow", "", 0]) expect(parseDate(value)).toBeNull();
  });
  it("formats deterministically", () => {
    expect(formatDate("2026-05-08")).toBe("08 May 2026");
    expect(formatDate("2026-05-08", "MMMM DD, YYYY")).toBe("May 08, 2026");
    expect(formatDate("2026-05-08", "DD/MM/YYYY")).toBe("08/05/2026");
  });
});

describe("layout validation", () => {
  const page = { width: 842, height: 595 };
  it("accepts the placeholder layout for activation", () => {
    expect(layoutErrors(placeholderLayout(), page, true)).toEqual([]);
  });
  it("rejects fields outside the page and missing required fields", () => {
    const layout = placeholderLayout();
    layout.fields[0].x = 800;
    expect(layoutErrors(layout, page)[0]).toContain("outside the page");
    expect(layoutErrors({ fields: [] }, page, true)).toHaveLength(3);
  });
});

describe("permission helpers", () => {
  const professor: Actor = { id: "p", name: "", email: "", role: "PROFESSOR", labs: [{ labId: "a", canRevoke: false }] };
  it("limits laboratories and records", () => {
    expect(hasLab(professor, "a")).toBe(true);
    expect(hasLab(professor, "b")).toBe(false);
    expect(certificateScope(professor)).toEqual({ labId: { in: ["a"] }, issuedById: "p" });
    expect(canRevoke(professor, { labId: "a", issuedById: "p" })).toBe(false);
  });
});

describe("untrusted content", () => {
  it("accepts only self-contained SVG", () => {
    expect(() => assertSafeSvg('<svg><rect fill="url(#g)"/><use href="#a"/></svg>')).not.toThrow();
    for (const bad of [
      "<svg><script>1</script></svg>",
      '<svg><image href="https://evil.example/x.png"/></svg>',
      '<svg><image xlink:href="file:///etc/passwd"/></svg>',
      "<svg><style>@import url(x.css);</style></svg>",
      '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg/>',
      "<svg><rect style=\"fill:url('http://evil.example/a')\"/></svg>",
    ]) {
      expect(() => assertSafeSvg(bad), bad).toThrow();
    }
  });
  it("detects type from content, not name", () => {
    expect(detectType(Buffer.from("MZ not a template"))).toBeNull();
    expect(detectType(Buffer.from("%PDF-1.7"))).toBe("pdf");
  });
  it("neutralises spreadsheet formulas and escapes HTML", () => {
    expect(safeCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")');
    expect(toCsv([["+1", 'a"b']])).toContain('"\'+1","a""b"');
    expect(escapeHtml("<img src=x>")).toBe("&lt;img src=x&gt;");
  });
});

describe("pasted student lists", () => {
  it("applies shared values and finds emails", () => {
    const { rows } = buildRoster("Arya Gupta\n\n Rohan M\tCSIT\trohan@example.edu\nSree, sree@example.edu", ["branch"], {
      branch: "CSE",
      start_date: "2026-05-18",
      end_date: "2026-07-31",
    });
    expect(rows).toEqual([
      ["Arya Gupta", "CSE", "", "", "2026-05-18", "2026-07-31"],
      ["Rohan M", "CSIT", "rohan@example.edu", "", "2026-05-18", "2026-07-31"],
      ["Sree", "CSE", "sree@example.edu", "", "2026-05-18", "2026-07-31"],
    ]);
  });

  it("reads headed files and quotes values safely", () => {
    const roster = buildRoster(
      'name,branch,season,start_date,end_date,cert_id\nA B,"CSE, AI",Winter,15.12.2026,28.02.2027,1',
      ["branch"],
      {},
    );
    expect(roster.rows).toEqual([["A B", "CSE, AI", "", "Winter", "15.12.2026", "28.02.2027"]]);
    expect(rosterCsv(roster).split("\r\n")[1]).toContain('"CSE, AI"');
  });
});
