import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  HelpCircle,
  Loader2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { apiRequest } from '../lib/api';
import type { FakeJobAnalysisResult, VerificationSignalStatus } from '../types';
import {
  ACCEPTED_RESUME_EXTENSIONS,
  getSupportedExtension,
  isSupportedResumeExtension,
  MAX_RESUME_FILE_BYTES,
  readFileAsBase64,
} from '../utils/fileParsing';

const SAMPLE_LEGITIMATE_LISTING = {
  jobTitle: 'Software Engineer, Frontend Platform',
  companyName: 'Northstar Systems',
  sourceUrlOrEmail: 'careers@northstarsystems.com',
  salaryRange: '$115,000 - $140,000 / yr',
  jobDescription: `Northstar Systems is hiring a Frontend Software Engineer to build accessible React and TypeScript developer workflows.

Responsibilities:
- Design and ship modular React components with automated Playwright and unit test coverage.
- Collaborate with product designers and backend engineers on REST API contracts and performance optimization.

Qualifications:
- 2+ years of experience with TypeScript, React, and modern web tooling.
- Familiarity with CI/CD pipelines and web accessibility standards.

Benefits:
- Comprehensive health coverage, 401(k) match, and flexible hybrid schedule. Equal Opportunity Employer.`,
};

const SAMPLE_SCAM_LISTING = {
  jobTitle: 'Remote Data Entry & Junior Coordinator',
  companyName: 'Apex Global Holdings',
  sourceUrlOrEmail: 'hiring.apexglobal.hr@gmail.com',
  salaryRange: '$65 / hr (paid daily)',
  jobDescription: `URGENT HIRING — Respond within 2 hours to secure your slot! No experience needed and no phone/video interview required.

All candidates will complete a quick text-only interview via Telegram with our onboarding manager. Selected candidates receive a mobile check deposit to purchase a work laptop and printer from our approved vendor before day one. Guaranteed job offer once background check fee is cleared.`,
};

function signalBadgeProps(status: VerificationSignalStatus) {
  switch (status) {
    case 'pass':
      return {
        label: 'Verified',
        icon: CheckCircle2,
        iconClass: 'text-emerald-600',
        pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'warning':
      return {
        label: 'Caution',
        icon: AlertTriangle,
        iconClass: 'text-amber-600',
        pillClass: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    case 'fail':
      return {
        label: 'Flagged',
        icon: XCircle,
        iconClass: 'text-rose-600',
        pillClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    default:
      return {
        label: 'Not Provided',
        icon: HelpCircle,
        iconClass: 'text-slate-400',
        pillClass: 'bg-slate-100 text-slate-600 border-slate-200',
      };
  }
}

export function FakeJobDetectionPage() {
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [sourceUrlOrEmail, setSourceUrlOrEmail] = useState('');
  const [salaryRange, setSalaryRange] = useState('');
  const [jobDescription, setJobDescription] = useState('');

  const [loading, setLoading] = useState(false);
  const [extractingFile, setExtractingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{ name: string; type: string } | null>(
    null
  );
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<FakeJobAnalysisResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadSample = (sample: typeof SAMPLE_LEGITIMATE_LISTING) => {
    setJobTitle(sample.jobTitle);
    setCompanyName(sample.companyName);
    setSourceUrlOrEmail(sample.sourceUrlOrEmail);
    setSalaryRange(sample.salaryRange);
    setJobDescription(sample.jobDescription);
    setUploadedFileMeta(null);
    setError('');
    setAnalysis(null);
  };

  const handleClear = () => {
    setJobTitle('');
    setCompanyName('');
    setSourceUrlOrEmail('');
    setSalaryRange('');
    setJobDescription('');
    setUploadedFileMeta(null);
    setError('');
    setAnalysis(null);
  };

  const processOfferLetterFile = async (file: File) => {
    setError('');
    const ext = getSupportedExtension(file.name);
    if (ext === '.doc') {
      setError('Legacy .doc files are not supported directly. Please save as .docx, .pdf, or .txt.');
      return;
    }
    if (!isSupportedResumeExtension(ext) && !file.type.startsWith('text/')) {
      setError(
        `Unsupported file type (${ext || 'unknown'}). Upload a PDF, DOCX, TXT, MD, RTF, HTML, JSON, CSV, or TeX file.`
      );
      return;
    }
    if (file.size === 0) {
      setError('Uploaded file appears to be empty.');
      return;
    }
    if (file.size > MAX_RESUME_FILE_BYTES) {
      setError('File exceeds the 5 MB size limit.');
      return;
    }

    setExtractingFile(true);
    try {
      const base64 = await readFileAsBase64(file);
      const res = await apiRequest<{
        success: boolean;
        text: string;
        file_name: string;
        file_type: string;
      }>('/ats/extract-file', {
        method: 'POST',
        body: JSON.stringify({
          file_name: file.name,
          content_base64: base64,
        }),
      });
      setJobDescription(res.text);
      setUploadedFileMeta({ name: res.file_name, type: res.file_type });
      setAnalysis(null);

      if (!sourceUrlOrEmail.trim()) {
        const emailMatch = res.text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
        if (emailMatch?.[0]) {
          setSourceUrlOrEmail(emailMatch[0]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract text from uploaded file.');
    } finally {
      setExtractingFile(false);
    }
  };

  const handleOfferLetterUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      await processOfferLetterFile(file);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processOfferLetterFile(file);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!jobDescription.trim() && !sourceUrlOrEmail.trim() && !jobTitle.trim()) {
      setError('Please enter a job description, recruiter email/URL, or job details to analyze.');
      return;
    }

    setLoading(true);
    try {
      const data = await apiRequest<{ success: boolean; analysis: FakeJobAnalysisResult }>(
        '/fake-job/analyze',
        {
          method: 'POST',
          body: JSON.stringify({
            job_title: jobTitle.trim(),
            company_name: companyName.trim(),
            source_url_or_email: sourceUrlOrEmail.trim(),
            salary_range: salaryRange.trim(),
            job_description: jobDescription.trim(),
          }),
        }
      );
      setAnalysis(data.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze job posting.');
    } finally {
      setLoading(false);
    }
  };

  const verdictStyle =
    analysis?.verdict === 'high_risk_scam'
      ? {
          badge: 'bg-rose-50 text-rose-700 border-rose-200',
          bar: 'bg-rose-600',
          score: 'text-rose-600',
          iconWrap: 'bg-rose-50 text-rose-600',
          Icon: ShieldAlert,
        }
      : analysis?.verdict === 'caution_advised'
        ? {
            badge: 'bg-amber-50 text-amber-700 border-amber-200',
            bar: 'bg-amber-600',
            score: 'text-amber-600',
            iconWrap: 'bg-amber-50 text-amber-600',
            Icon: AlertTriangle,
          }
        : {
            badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            bar: 'bg-emerald-600',
            score: 'text-emerald-600',
            iconWrap: 'bg-emerald-50 text-emerald-600',
            Icon: ShieldCheck,
          };

  const VerdictIcon = analysis ? verdictStyle.Icon : ShieldAlert;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-medium tracking-tight text-slate-900">Fake Job Detection</h1>
          <p className="text-sm text-slate-600 mt-1">
            Inspect job postings, recruiter contacts, and offer details for common recruitment scam signals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadSample(SAMPLE_LEGITIMATE_LISTING)}
            className="px-3 py-1.5 text-xs font-medium text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
          >
            Try Legitimate Listing
          </button>
          <button
            type="button"
            onClick={() => loadSample(SAMPLE_SCAM_LISTING)}
            className="px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors"
          >
            Try Scam Example
          </button>
          {(jobTitle || companyName || sourceUrlOrEmail || salaryRange || jobDescription || analysis) && (
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Input Form Column */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl card-elevated p-6 space-y-4"
        >
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Job Posting Details</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter the listing metadata and full posting text to run domain, channel, and scam-pattern checks.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fjd-title" className="block text-xs font-medium text-slate-700 mb-1">
                Job Title
              </label>
              <input
                id="fjd-title"
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g., Remote Junior Software Engineer"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="fjd-company" className="block text-xs font-medium text-slate-700 mb-1">
                Company Name
              </label>
              <input
                id="fjd-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g., Northstar Systems"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fjd-source" className="block text-xs font-medium text-slate-700 mb-1">
                Recruiter Email or Job URL
              </label>
              <input
                id="fjd-source"
                type="text"
                value={sourceUrlOrEmail}
                onChange={(e) => setSourceUrlOrEmail(e.target.value)}
                placeholder="e.g., careers@company.com or https://..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="fjd-salary" className="block text-xs font-medium text-slate-700 mb-1">
                Offered Compensation
              </label>
              <input
                id="fjd-salary"
                type="text"
                value={salaryRange}
                onChange={(e) => setSalaryRange(e.target.value)}
                placeholder="e.g., $95,000 - $120,000 / yr"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {/* Offer Letter File Upload Zone (matches Resume Builder upload style) */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              Upload Offer Letter / Job Document (Optional)
            </span>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !extractingFile && !loading && fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-teal-500 bg-teal-50/70'
                  : 'border-slate-300 hover:border-teal-400 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept={`${ACCEPTED_RESUME_EXTENSIONS.join(',')},text/*`}
                onChange={handleOfferLetterUpload}
                className="hidden"
                aria-label="Upload offer letter file"
              />
              {extractingFile ? (
                <div className="flex flex-col items-center gap-1.5 py-2 text-teal-600">
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span className="text-xs font-medium">
                    Extracting text from offer letter...
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1 py-1">
                  <FileUp className="h-5 w-5 text-teal-600" aria-hidden="true" />
                  <p className="text-xs font-medium text-slate-700">
                    {uploadedFileMeta
                      ? `Loaded: ${uploadedFileMeta.name} (${uploadedFileMeta.type}) — drop another to replace`
                      : 'Drop your offer letter file here, or click to browse'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    PDF, DOCX, TXT, MD, RTF, HTML, JSON, CSV, TeX (max 5 MB)
                  </p>
                </div>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="fjd-description"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Job Description / Offer Letter Text
            </label>
            <textarea
              id="fjd-description"
              rows={8}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the full job listing, offer letter text, or upload a file above..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <button
            type="submit"
            disabled={loading || extractingFile}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Analyzing Job Posting...
              </>
            ) : (
              <>
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Analyze Job Posting
              </>
            )}
          </button>
        </form>

        {/* Results / Verification Signals Column */}
        <div className="lg:col-span-5 space-y-6">
          <section
            aria-label="Authenticity assessment"
            className="bg-white border border-slate-200 rounded-xl card-elevated p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-slate-500">Authenticity Risk Score</p>
                <div className="mt-1 flex items-baseline gap-2.5">
                  <p
                    className={`text-3xl font-bold font-mono tabular-nums ${
                      analysis ? verdictStyle.score : 'text-slate-900'
                    }`}
                  >
                    {analysis ? analysis.risk_score : '—'}
                    <span className="text-base font-normal text-slate-500">/100</span>
                  </p>
                  {analysis && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold border rounded-md ${verdictStyle.badge}`}
                    >
                      {analysis.verdict_label}
                    </span>
                  )}
                </div>
                {analysis && (
                  <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
                    <span>Confidence: {analysis.confidence}</span>
                    {analysis.ai_enhanced && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          AI + Rules
                        </span>
                      </>
                    )}
                  </p>
                )}
              </div>

              <span
                className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                  analysis ? verdictStyle.iconWrap : 'bg-slate-100 text-slate-500'
                }`}
              >
                <VerdictIcon className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>

            {analysis && (
              <div className="space-y-2">
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, analysis.risk_score)}%` }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className={`h-full rounded-full ${verdictStyle.bar}`}
                  />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{analysis.summary}</p>
              </div>
            )}

            <div>
              <h2 className="text-xs font-semibold text-slate-700 mb-3">Verification Signals</h2>
              <ul className="space-y-3 text-xs text-slate-600">
                {(analysis?.signals ?? [
                  {
                    key: 'domain_match',
                    label: 'Official company domain match',
                    status: 'unknown',
                    summary: '',
                  },
                  {
                    key: 'contact_verification',
                    label: 'Recruiter contact verification',
                    status: 'unknown',
                    summary: '',
                  },
                  {
                    key: 'compensation_realism',
                    label: 'Compensation range realism',
                    status: 'unknown',
                    summary: '',
                  },
                  {
                    key: 'payment_fee_flags',
                    label: 'Upfront payment or equipment fee flags',
                    status: 'unknown',
                    summary: '',
                  },
                ]).map((signal) => {
                  const meta = signalBadgeProps(signal.status);
                  const Icon = meta.icon;
                  return (
                    <li key={signal.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                          <Icon className={`h-4 w-4 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
                          {signal.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium border rounded ${meta.pillClass}`}
                        >
                          {analysis ? meta.label : 'Pending'}
                        </span>
                      </div>
                      {analysis && signal.summary && (
                        <p className="pl-5 text-xs text-slate-500 leading-snug">{signal.summary}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>

            <AnimatePresence mode="wait">
              {analysis ? (
                <motion.div
                  key="analyzed-details"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="pt-4 border-t border-slate-100 space-y-4"
                >
                  <div>
                    <h2 className="text-xs font-semibold text-slate-700 mb-2">
                      Detected Red Flags ({analysis.red_flags.length})
                    </h2>
                    {analysis.red_flags.length > 0 ? (
                      <ul className="space-y-1.5">
                        {analysis.red_flags.map((flag, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-300 rounded-lg px-3 py-2"
                          >
                            <AlertTriangle
                              className="h-4 w-4 mt-0.5 shrink-0 text-rose-600"
                              aria-hidden="true"
                            />
                            <span>{flag}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        No high-risk scam phrasing or payment traps were detected.
                      </p>
                    )}
                  </div>

                  {analysis.trust_indicators.length > 0 && (
                    <div>
                      <h2 className="text-xs font-semibold text-slate-700 mb-2">
                        Trust Indicators
                      </h2>
                      <ul className="space-y-1.5">
                        {analysis.trust_indicators.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-xs text-slate-700"
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {analysis.recommended_actions.length > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <h2 className="text-xs font-semibold text-slate-700 mb-2">
                        Recommended Next Steps
                      </h2>
                      <ul className="space-y-1.5 list-disc list-inside text-xs text-slate-600">
                        {analysis.recommended_actions.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="empty-details"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="pt-4 border-t border-slate-100"
                >
                  <h2 className="text-xs font-semibold text-slate-700 mb-1.5">
                    Detected Red Flags
                  </h2>
                  <p className="text-sm text-slate-500 leading-relaxed">
                    Submit a job posting on the left—or load a sample—to view domain checks,
                    urgency phrasing alerts, and recruiter verification signals here.
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>
    </div>
  );
}
