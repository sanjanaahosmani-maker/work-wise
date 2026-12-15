import type {
  FakeJobAnalysisResult,
  FakeJobVerdict,
  FakeJobVerificationSignal,
} from '../types.js';

export interface FakeJobInput {
  jobTitle?: string;
  companyName?: string;
  sourceUrlOrEmail?: string;
  salaryRange?: string;
  jobDescription?: string;
}

const FREE_EMAIL_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'yahoo.co.in',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'aol.com',
  'icloud.com',
  'mail.com',
  'proton.me',
  'protonmail.com',
  'yandex.com',
  'zoho.com',
  'gmx.com',
]);

const TRUSTED_ATS_HOSTS = [
  'greenhouse.io',
  'lever.co',
  'myworkdayjobs.com',
  'workday.com',
  'ashbyhq.com',
  'icims.com',
  'smartrecruiters.com',
  'jobvite.com',
  'bamboohr.com',
  'linkedin.com',
];

const SHORTENER_OR_SUSPICIOUS_HOSTS = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'rb.gy',
  'cutt.ly',
  't.me',
  'wa.me',
  'forms.gle',
];

function extractDomainOrHost(source: string): { kind: 'email' | 'url' | 'none'; host: string } {
  const trimmed = source.trim().toLowerCase();
  if (!trimmed) return { kind: 'none', host: '' };

  const emailMatch = trimmed.match(/[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})/i);
  if (emailMatch?.[1]) {
    return { kind: 'email', host: emailMatch[1].replace(/^www\./, '') };
  }

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    if (trimmed.includes('.')) {
      const parsed = new URL(normalized);
      return { kind: 'url', host: parsed.hostname.toLowerCase().replace(/^www\./, '') };
    }
  } catch {
    // Ignore malformed URLs
  }

  return { kind: 'none', host: '' };
}

function companyTokens(companyName: string): string[] {
  const stop = new Set(['inc', 'llc', 'ltd', 'corp', 'corporation', 'technologies', 'tech', 'systems', 'solutions', 'labs', 'group', 'the', 'and']);
  return companyName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));
}

export function analyzeFakeJobPosting(input: FakeJobInput): FakeJobAnalysisResult {
  const title = (input.jobTitle ?? '').trim();
  const company = (input.companyName ?? '').trim();
  const source = (input.sourceUrlOrEmail ?? '').trim();
  const salary = (input.salaryRange ?? '').trim();
  const description = (input.jobDescription ?? '').trim();

  const fullText = `${title}\n${company}\n${source}\n${salary}\n${description}`.toLowerCase();
  const redFlags: string[] = [];
  const trustIndicators: string[] = [];
  const signals: FakeJobVerificationSignal[] = [];
  let riskScore = 15; // neutral baseline

  // 1. Official company domain match
  const parsedSource = extractDomainOrHost(source);
  const cTokens = companyTokens(company);

  if (parsedSource.kind === 'none') {
    riskScore += 10;
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'unknown',
      summary: 'No recruiter email or job URL was provided to verify domain ownership.',
    });
  } else if (parsedSource.kind === 'email' && FREE_EMAIL_DOMAINS.has(parsedSource.host)) {
    riskScore += 30;
    redFlags.push(`Recruiter contact uses a free webmail address (@${parsedSource.host}) instead of an official corporate domain.`);
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'fail',
      summary: `Personal webmail domain (@${parsedSource.host}) does not match an official company domain.`,
    });
  } else if (SHORTENER_OR_SUSPICIOUS_HOSTS.some((h) => parsedSource.host === h || parsedSource.host.endsWith(`.${h}`))) {
    riskScore += 28;
    redFlags.push(`Job source uses a shortened or redirect/chat link (${parsedSource.host}) instead of a verifiable company careers page.`);
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'fail',
      summary: `Unverified redirect or messaging host (${parsedSource.host}).`,
    });
  } else if (/\.(xyz|top|click|gq|tk|ml|cf)$/i.test(parsedSource.host)) {
    riskScore += 22;
    redFlags.push(`Suspicious top-level domain detected (${parsedSource.host}).`);
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'fail',
      summary: `High-risk TLD (${parsedSource.host}) often associated with throwaway scam domains.`,
    });
  } else if (TRUSTED_ATS_HOSTS.some((h) => parsedSource.host === h || parsedSource.host.endsWith(`.${h}`))) {
    riskScore -= 8;
    trustIndicators.push(`Hosted on an established recruiting platform (${parsedSource.host}).`);
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'pass',
      summary: `Verified recruiting/ATS platform (${parsedSource.host}).`,
    });
  } else if (cTokens.length > 0 && cTokens.some((tok) => parsedSource.host.includes(tok))) {
    riskScore -= 8;
    trustIndicators.push(`Contact/link domain (${parsedSource.host}) aligns with company name "${company}".`);
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'pass',
      summary: `Domain (${parsedSource.host}) matches "${company}".`,
    });
  } else {
    riskScore += 10;
    signals.push({
      key: 'domain_match',
      label: 'Official company domain match',
      status: 'warning',
      summary: company
        ? `Domain (${parsedSource.host}) could not be directly matched to "${company}". Verify independently.`
        : `Domain (${parsedSource.host}) present; enter company name to cross-check ownership.`,
    });
  }

  // 2. Recruiter contact & interview channel verification
  const offPlatformInterviewRegex =
    /\b(telegram|whatsapp|signal\s+app|wire\s+app|text[-\s]?only\s+interview|chat\s+interview|google\s+hangouts?|yahoo\s+messenger|icq)\b/i;
  const noInterviewRegex = /\b(no\s+interview\s+(needed|required)|instant\s+offer|hired\s+on\s+the\s+spot)\b/i;

  if (offPlatformInterviewRegex.test(fullText) || noInterviewRegex.test(fullText)) {
    riskScore += 28;
    if (offPlatformInterviewRegex.test(fullText)) {
      redFlags.push('Requests interviews via messaging apps (Telegram/WhatsApp/chat-only) instead of official video or phone screening.');
    }
    if (noInterviewRegex.test(fullText)) {
      redFlags.push('Promises instant hiring or an offer without a standard technical/HR interview.');
    }
    signals.push({
      key: 'contact_verification',
      label: 'Recruiter contact verification',
      status: 'fail',
      summary: 'Off-platform messaging app or skipped-interview hiring flow detected.',
    });
  } else if (parsedSource.kind === 'email' && !FREE_EMAIL_DOMAINS.has(parsedSource.host)) {
    riskScore -= 4;
    trustIndicators.push('Uses a custom/corporate email address without off-platform messaging redirects.');
    signals.push({
      key: 'contact_verification',
      label: 'Recruiter contact verification',
      status: 'pass',
      summary: 'Corporate email contact with no suspicious chat-app interview redirects.',
    });
  } else if (TRUSTED_ATS_HOSTS.some((h) => parsedSource.host.includes(h))) {
    signals.push({
      key: 'contact_verification',
      label: 'Recruiter contact verification',
      status: 'pass',
      summary: 'Application routed through an established ATS portal.',
    });
  } else {
    signals.push({
      key: 'contact_verification',
      label: 'Recruiter contact verification',
      status: parsedSource.kind === 'none' ? 'unknown' : 'warning',
      summary:
        parsedSource.kind === 'none'
          ? 'No recruiter email or ATS link supplied to verify contact authenticity.'
          : 'Confirm recruiter identity via the company’s official LinkedIn page or careers portal.',
    });
  }

  // 3. Compensation range realism
  const unrealisticCompRegex =
    /(\$\s?(?:[1-9]\d{2,3})\s*(?:\/|\s*per)\s*(?:hr|hour)|unlimited\s+earning|paid\s+daily\s+in\s+(?:crypto|usdt|bitcoin)|make\s+\$?\d{3,4}\s*(?:daily|a\s+day)|100%\s+remote\s+data\s+entry\s+\$?\d{2,})/i;
  const entryEasyHighPayRegex =
    /(no\s+experience\s+(?:needed|required)|anyone\s+can\s+apply).{0,80}(\$\s?[4-9]\d|\$\s?1\d{2})\s*(?:\/|\s*per)?\s*(?:hr|hour)/i;

  if (unrealisticCompRegex.test(fullText) || entryEasyHighPayRegex.test(fullText)) {
    riskScore += 22;
    redFlags.push('Compensation claims appear inflated or unrealistic relative to role expectations (e.g., high hourly/daily pay or crypto payouts).');
    signals.push({
      key: 'compensation_realism',
      label: 'Compensation range realism',
      status: 'fail',
      summary: 'Inflated hourly/daily earnings or suspicious payout wording detected.',
    });
  } else if (salary) {
    trustIndicators.push(`Provides a concrete compensation range (${salary}).`);
    signals.push({
      key: 'compensation_realism',
      label: 'Compensation range realism',
      status: 'pass',
      summary: `Listed range (${salary}) shows no obvious scam inflation signals.`,
    });
  } else {
    signals.push({
      key: 'compensation_realism',
      label: 'Compensation range realism',
      status: 'unknown',
      summary: 'No compensation range entered; compare market bands on Levels.fyi or Glassdoor.',
    });
  }

  // 4. Upfront payment / equipment fee / sensitive PII flags
  const paymentScamRegex =
    /\b(upfront\s+fee|training\s+fee|registration\s+fee|background\s+check\s+fee|equipment\s+(?:check|fee|deposit|reimbursement)|mobile\s+check\s+deposit|buy\s+your\s+own\s+(?:laptop|equipment)|approved\s+vendor|gift\s+card|wire\s+transfer|zelle|cash\s?app|venmo|western\s+union|cryptocurrency|usdt|bitcoin)\b/i;
  const piiHarvestRegex =
    /\b(social\s+security\s+number|ssn|bank\s+account\s+(?:number|details)|routing\s+number|passport\s+copy|credit\s+card)\b/i;

  if (paymentScamRegex.test(fullText) || piiHarvestRegex.test(fullText)) {
    riskScore += 35;
    if (paymentScamRegex.test(fullText)) {
      redFlags.push('Mentions upfront fees, equipment checks, gift cards, or vendor payments—a hallmark of employment scams.');
    }
    if (piiHarvestRegex.test(fullText)) {
      redFlags.push('Requests sensitive banking, SSN, or ID documents during initial screening.');
    }
    signals.push({
      key: 'payment_fee_flags',
      label: 'Upfront payment or equipment fee flags',
      status: 'fail',
      summary: 'Critical financial or sensitive PII request detected in listing text.',
    });
  } else if (description.length >= 80) {
    riskScore -= 5;
    trustIndicators.push('No upfront fees, equipment-check schemes, or early banking/SSN requests detected.');
    signals.push({
      key: 'payment_fee_flags',
      label: 'Upfront payment or equipment fee flags',
      status: 'pass',
      summary: 'No payment, equipment-check, or premature PII harvesting phrases found.',
    });
  } else {
    signals.push({
      key: 'payment_fee_flags',
      label: 'Upfront payment or equipment fee flags',
      status: 'unknown',
      summary: 'Paste the full job description or recruiter message to scan for payment traps.',
    });
  }

  // Additional urgency / grammar pressure signals
  const urgencyRegex =
    /\b(urgent(?:ly)?\s+hiring|respond\s+within\s+\d+\s+hours|act\s+fast|limited\s+slots\s+left|guaranteed\s+job|kindly\s+revert)\b/i;
  if (urgencyRegex.test(fullText)) {
    riskScore += 12;
    redFlags.push('Contains high-pressure urgency phrasing ("respond within hours", "guaranteed job", or "limited slots").');
  }

  // Positive structure signals
  if (/\b(responsibilities|qualifications|requirements|benefits|equal\s+opportunity)\b/i.test(description)) {
    riskScore -= 5;
    trustIndicators.push('Listing follows standard structured sections (responsibilities, qualifications, or benefits).');
  }

  const clampedScore = Math.max(0, Math.min(100, Math.round(riskScore)));

  let verdict: FakeJobVerdict = 'likely_legitimate';
  let verdictLabel = 'Likely Legitimate';
  if (clampedScore >= 60) {
    verdict = 'high_risk_scam';
    verdictLabel = 'High-Risk Scam Signals';
  } else if (clampedScore >= 30) {
    verdict = 'caution_advised';
    verdictLabel = 'Caution Advised';
  }

  const summary =
    verdict === 'high_risk_scam'
      ? 'Multiple high-severity scam indicators were found. Do not share financial details, deposit checks, or pay for equipment.'
      : verdict === 'caution_advised'
        ? 'Some verification checks are incomplete or raised warnings. Confirm this role directly on the company’s official careers website before sharing personal information.'
        : 'No major recruitment scam indicators were detected in the supplied details. Still verify the interview invite directly with the company.';

  const recommendedActions =
    verdict === 'high_risk_scam'
      ? [
          'Stop communication immediately and do not pay fees, cash checks, or purchase equipment.',
          'Never send SSN, bank routing numbers, or passport photos before a verified written offer.',
          'Report the listing on the job board where you found it.',
        ]
      : verdict === 'caution_advised'
        ? [
            'Search for the exact job ID directly on the company’s official careers page.',
            'Verify the recruiter’s email domain and LinkedIn profile before scheduling interviews.',
            'Insist on a live video/phone screen rather than chat-only messaging apps.',
          ]
        : [
            'Confirm the recruiter email domain matches the official corporate website.',
            'Keep all interview scheduling through the company ATS or official calendar invites.',
          ];

  const providedFields = [title, company, source, salary, description.length >= 60 ? 'ok' : ''].filter(Boolean).length;
  const confidence: 'High' | 'Medium' | 'Low' =
    providedFields >= 4 ? 'High' : providedFields >= 2 ? 'Medium' : 'Low';

  return {
    risk_score: clampedScore,
    verdict,
    verdict_label: verdictLabel,
    confidence,
    summary,
    signals,
    red_flags: redFlags,
    trust_indicators: trustIndicators,
    recommended_actions: recommendedActions,
    ai_enhanced: false,
  };
}
