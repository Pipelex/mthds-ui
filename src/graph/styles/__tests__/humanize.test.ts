import { describe, it, expect } from "vitest";
import {
  conceptPlainName,
  humanizeIdentifier,
  humanizeInSentence,
  wordsInSentence,
  isGenericConcept,
  humanizeName,
  outcomeKeyLabel,
  sentenceCase,
  stripDomain,
} from "../humanize";

describe("humanizeIdentifier", () => {
  it("splits snake, kebab, camel and Pascal case into a sentence", () => {
    expect(humanizeIdentifier("job_offer")).toBe("Job offer");
    expect(humanizeIdentifier("job-offer")).toBe("Job offer");
    expect(humanizeIdentifier("candidateProfile")).toBe("Candidate profile");
    expect(humanizeIdentifier("CandidateProfile")).toBe("Candidate profile");
  });

  it("spells words without a vowel, and the listed ones, as acronyms", () => {
    expect(humanizeIdentifier("extract_cv")).toBe("Extract CV");
    expect(humanizeIdentifier("rfp_document")).toBe("RFP document");
    expect(humanizeIdentifier("pr_url")).toBe("PR URL");
    expect(humanizeIdentifier("ai_summary")).toBe("AI summary");
    expect(humanizeIdentifier("html")).toBe("HTML");
  });

  it("keeps a run of capitals together", () => {
    expect(humanizeIdentifier("PDFDocument")).toBe("PDF document");
    expect(humanizeIdentifier("parseHTMLPage")).toBe("Parse HTML page");
  });

  it("writes abbreviations and units without a vowel as words", () => {
    expect(humanizeIdentifier("compare_price_vs_cost")).toBe("Compare price vs cost");
    expect(humanizeIdentifier("nth_item")).toBe("Nth item");
    expect(humanizeIdentifier("weight_kg")).toBe("Weight kg");
    expect(humanizeIdentifier("duration_hrs")).toBe("Duration hrs");
    expect(humanizeIdentifier("msg")).toBe("Msg");
    expect(humanizeIdentifier("src_text")).toBe("Src text");
    // Written in capitals, a word is still spelled as written.
    expect(humanizeIdentifier("SRC_TEXT")).toBe("SRC TEXT");
  });

  it("writes a plural acronym with a lowercase s, but not an acronym ending in s", () => {
    expect(humanizeIdentifier("cvs")).toBe("CVs");
    expect(humanizeIdentifier("screen_cvs")).toBe("Screen CVs");
    expect(humanizeIdentifier("css_rules")).toBe("CSS rules");
    expect(humanizeIdentifier("sms")).toBe("SMS");
  });

  it("separates digits and keeps them as written", () => {
    expect(humanizeIdentifier("step2")).toBe("Step 2");
  });

  it("humanizes a dotted ref by its last segment", () => {
    expect(humanizeIdentifier("recruitment.CandidateProfile")).toBe("Candidate profile");
  });

  it("returns an empty string for an empty identifier", () => {
    expect(humanizeIdentifier("")).toBe("");
    expect(humanizeIdentifier("  __ ")).toBe("");
  });
});

describe("concept names", () => {
  it("strips a domain", () => {
    expect(stripDomain("recruitment.CandidateProfile")).toBe("CandidateProfile");
    expect(stripDomain("Text")).toBe("Text");
  });

  it("gives natives that do not read as words their plain name", () => {
    expect(conceptPlainName("YesNo")).toBe("Yes or no");
    expect(conceptPlainName("native.TextAndImages")).toBe("Text and images");
    expect(conceptPlainName("Html")).toBe("HTML");
    expect(conceptPlainName("Text")).toBe("Text");
    expect(conceptPlainName("hiring.ScreeningReport")).toBe("Screening report");
  });

  it("humanizes a code named like an inherited property", () => {
    expect(conceptPlainName("constructor")).toBe("Constructor");
    expect(conceptPlainName("toString")).toBe("To string");
    expect(conceptPlainName("hiring.__proto__")).toBe("Proto");
  });

  it("knows which natives name no particular content", () => {
    expect(isGenericConcept("Anything")).toBe(true);
    expect(isGenericConcept("native.Dynamic")).toBe(true);
    expect(isGenericConcept("Text")).toBe(false);
    expect(isGenericConcept("hiring.Anything")).toBe(true);
  });
});

describe("sentenceCase", () => {
  it("collapses whitespace, capitalizes and drops one closing period", () => {
    expect(sentenceCase("  extract the\n   pages.  ")).toBe("Extract the pages");
    expect(sentenceCase("wait...")).toBe("Wait...");
    expect(sentenceCase("Already fine")).toBe("Already fine");
    expect(sentenceCase("")).toBe("");
  });
});

describe("humanizeInSentence", () => {
  it("lowers the first letter unless the first word is an acronym", () => {
    expect(humanizeInSentence("filing")).toBe("filing");
    expect(humanizeInSentence("job_offer")).toBe("job offer");
    expect(humanizeInSentence("cv_file")).toBe("CV file");
    expect(humanizeInSentence("")).toBe("");
  });

  it("moves words already in sentence case inside a sentence, an acronym kept", () => {
    expect(wordsInSentence("High risk")).toBe("high risk");
    expect(wordsInSentence("PDF file")).toBe("PDF file");
    expect(wordsInSentence("A")).toBe("a");
    expect(wordsInSentence("")).toBe("");
  });
});

describe("outcomeKeyLabel", () => {
  it("words one outcome key, and a key named default as the method's own outcome", () => {
    expect(outcomeKeyLabel("high_priority")).toBe("High priority");
    expect(outcomeKeyLabel("TRUE")).toBe("Yes");
    expect(outcomeKeyLabel("default")).toBe("Default");
  });

  it("keeps every word of a key named with dots, and its version numbers whole", () => {
    // Was "5 opus" and "5 flash": the key was cut at its last dot, as a domain.
    expect(outcomeKeyLabel("claude-5.5-opus")).toBe("Claude 5.5 opus");
    expect(outcomeKeyLabel("gemini-3.5-flash")).toBe("Gemini 3.5 flash");
    expect(outcomeKeyLabel("gpt-4.1")).toBe("GPT 4.1");
    expect(outcomeKeyLabel("tier.gold")).toBe("Tier gold");
  });

  it("words a key named like an inherited property as any other name", () => {
    // Was Object.prototype's constructor and prototype: the table was read with
    // plain indexing, so the label was a function or an object, not words.
    expect(outcomeKeyLabel("constructor")).toBe("Constructor");
    expect(outcomeKeyLabel("__proto__")).toBe("Proto");
  });
});

describe("humanizeName", () => {
  it("humanizes a whole name, a dot separating words", () => {
    expect(humanizeName("claude-5.5-opus")).toBe("Claude 5.5 opus");
    expect(humanizeName("v2.0.1_release")).toBe("V 2.0.1 release");
    expect(humanizeName("review.needs_lawyer")).toBe("Review needs lawyer");
    expect(humanizeName("  ")).toBe("");
  });

  it("leaves humanizeIdentifier's domain rule alone", () => {
    expect(humanizeIdentifier("recruitment.CandidateProfile")).toBe("Candidate profile");
  });
});
