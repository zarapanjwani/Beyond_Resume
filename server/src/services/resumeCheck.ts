/**
 * Is this PDF actually a resume?
 *
 * Users sometimes upload the wrong file: a fee receipt, a certificate, a
 * question paper, an offer letter. Those files parse fine, so without this
 * check the app would happily "extract skills" from an invoice and every
 * feature downstream (JD match, roadmap, interview) would be built on nonsense.
 *
 * The test is deliberately generous: a real resume only needs a couple of the
 * usual signals, because formats vary a lot. A file is rejected only when it
 * has almost no resume signal, or when it clearly announces itself as another
 * kind of document.
 */

export type ResumeCheck = { isResume: boolean; score: number; reasons: string[] };

/** Section headings almost every resume has at least two of. */
const SECTION_WORDS = [
  /\b(?:work\s+)?experience\b/i,
  /\beducation(?:al)?\b/i,
  /\b(?:technical\s+|key\s+|core\s+)?skills\b/i,
  /\bprojects?\b/i,
  /\bcertificat(?:e|ion)s?\b/i,
  /\b(?:career\s+)?(?:objective|summary|profile)\b/i,
  /\binternships?\b/i,
  /\bachievements?|accomplishments\b/i,
  /\bdeclaration\b/i,
  /\bpositions?\s+of\s+responsibility\b/i,
  /\bextra.?curricular\b/i,
  /\bhobbies|interests\b/i,
];

/** Words that only appear in a career document. */
const CAREER_WORDS = [
  /\b(?:b\.?tech|m\.?tech|b\.?e\.?|b\.?sc|m\.?sc|b\.?c\.?a|m\.?c\.?a|bachelor|master|diploma|engineering|graduation|cgpa|gpa|percentage)\b/i,
  /\b(?:intern(?:ship)?|fresher|employee|developer|engineer|analyst|designer|manager|consultant|executive)\b/i,
  /\b(?:github|linkedin|portfolio)\b/i,
  /\b(?:curriculum\s+vitae|resume|c\.?v\.?)\b/i,
];

/** Strong markers of a document that is definitely not a resume. */
const NOT_RESUME: Array<{ re: RegExp; label: string }> = [
  { re: /\b(?:tax\s+)?invoice\s*(?:no|number|#|date)\b|\bbill\s+to\b|\bgstin\b|\bhsn\s*\/?\s*sac\b|\bamount\s+(?:due|payable)\b/i, label: 'invoice' },
  { re: /\bthis\s+is\s+to\s+certify\s+that\b|\bhas\s+successfully\s+completed\b|\bcertificate\s+of\s+(?:completion|participation|achievement|merit)\b/i, label: 'certificate' },
  { re: /\baccount\s+statement\b|\bopening\s+balance\b|\bclosing\s+balance\b|\bifsc\b|\btransaction\s+(?:id|date)\b|\bdebit\b.{0,40}\bcredit\b/i, label: 'bank statement' },
  { re: /\babstract\s*[—:-]|\bkeywords\s*[:—-]|\breferences\s*\n|\bdoi\s*:|\bet\s+al\.\s*\(?\d{4}/i, label: 'paper' },
  { re: /\bquestion\s+paper\b|\bmax(?:imum)?\s+marks\b|\btime\s+allowed\b|\battempt\s+(?:any|all)\b|\bmarks\s*:\s*\d+/i, label: 'question paper' },
  { re: /\bboarding\s+pass\b|\bpnr\b|\bticket\s+(?:no|number)\b|\bseat\s+no\b/i, label: 'ticket' },
  { re: /\bterms\s+and\s+conditions\b.{0,200}\bagreement\b|\bparty\s+of\s+the\s+first\s+part\b|\bwhereas\b.{0,80}\bhereby\b/i, label: 'contract' },
  { re: /\baadhaar\b|\bpermanent\s+account\s+number\b|\bpassport\s+no\b|\bdriving\s+licen[cs]e\b/i, label: 'ID document' },
];

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/;
const PHONE = /(?:\+?\d{1,3}[\s-]?)?\d{5}[\s-]?\d{5}|\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}/;
const DATE_RANGE = /(?:19|20)\d{2}\s*(?:[-–—]|to)\s*(?:(?:19|20)\d{2}|present|current|ongoing)/i;

/**
 * Scores the text. 3 points or more is accepted.
 * Sections are the strongest signal, so two of them alone are enough.
 */
export function checkResume(text: string): ResumeCheck {
  const body = text.replace(/\s+/g, ' ').trim();
  const reasons: string[] = [];
  if (body.length < 200) return { isResume: false, score: 0, reasons: ['too short'] };

  let score = 0;
  const sections = SECTION_WORDS.filter((re) => re.test(body)).length;
  if (sections >= 2) score += 2;
  if (sections >= 4) score += 1;
  if (sections > 0) reasons.push(`${sections} resume sections`);

  const career = CAREER_WORDS.filter((re) => re.test(body)).length;
  score += Math.min(career, 2);
  if (career > 0) reasons.push(`${career} career terms`);

  if (EMAIL.test(body) && PHONE.test(body)) { score += 1; reasons.push('contact block'); }
  if (DATE_RANGE.test(body)) { score += 1; reasons.push('date range'); }

  // A document that names itself something else needs a much stronger resume
  // signal before we accept it (a resume can mention the word "certificate").
  const hit = NOT_RESUME.find((n) => n.re.test(body));
  if (hit) {
    reasons.push(`looks like a ${hit.label}`);
    score -= 4;
  }

  return { isResume: score >= 3, score, reasons };
}

export const NOT_A_RESUME_MESSAGE = 'This does not look like a resume. Please upload a valid resume.';
