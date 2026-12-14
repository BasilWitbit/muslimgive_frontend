'use client'
import type { CountryCode } from '@/app/(dashboard)/charities/[id]/assessments/[assessment]/page';
import { AssessmentStatus } from '@/DUMMY_ASSESSMENT_VALS';
import React, { FC, useEffect, useState } from 'react'
import LinkComponent from '@/components/common/LinkComponent';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import ModelComponentWithExternalControl from '@/components/common/ModelComponent/ModelComponentWithExternalControl';
import SubmittedSymbol from '../../Assessments/CoreArea1_CharityStatus/SubmittedSymbol';
import { submitAssessmentAction, completeAssessmentAction, getAssessmentAction, editAssessmentAction } from '@/app/actions/assessments';
import { getCharityAction } from '@/app/actions/charities';
import { toast } from 'sonner';
import { CORE_AREA_2_FORMS, getQuestionFieldKey, labelToSnakeCase } from '@/lib/assessment-forms/core-area-2';
import { useAssessmentHistoryNavigation } from '@/hooks/use-assessment-navigation';
import { AssessmentPreviewLoading, AssessmentHistoryEditButton } from '../../UI/AssessmentHistoryPreviewFrame';
import { figuresFromCharity, type FinancialFigures } from './FinancialStatementFigures';
import { assessmentCurrency } from '@/lib/assessment-sheet/financial';
import { cn } from '@/lib/utils';
import { MousePointerClick, Pencil } from 'lucide-react';

export type PreviewPageCommonProps = {
    country: CountryCode;
    status: AssessmentStatus;
    charityId: string;
    fetchFromAPI?: boolean;
}

type IProps = PreviewPageCommonProps;

type MetricCutoff = { full: number; half: number }

type FinanceTierThresholds = {
    program: MetricCutoff
    revenueSpent: MetricCutoff
    fundraising: MetricCutoff
    admin: MetricCutoff
    compensation: MetricCutoff
    reserves: MetricCutoff
}

type FinanceWeights = {
    cyFinancials: number
    pyFinancials: number
    impactReport: number
    program: number
    fundraising: number
    admin: number
    compensation: number
    revenueSpent: number
    reserves: number
}

type FinanceScoring = {
    tier: 'tier_1' | 'tier_2'
    scores: {
        scoreTransparency: number
        scoreProgram: number
        scoreFundraising: number
        scoreAdmin: number
        scoreCompensation: number
        scoreRevenueSpent: number
        scoreReserves: number
    }
    totalScore: number
    maxScore: number
    mandatory: {
        financialsAvailable: boolean
        overheadWithinLimit: boolean
        reservesWithinLimit: boolean
        passed: boolean
    }
    mandatoryLimits?: {
        maxOverheadPercent: number
        maxReservesMonths: number
    }
    ratingBand: 'Strong' | 'Moderate' | 'Needs Improvement' | 'Concern'
    finalResult: string
    /** The exact rules this score was computed with — lets the legend below stay live instead of a hardcoded copy. */
    weights?: FinanceWeights
    thresholds?: FinanceTierThresholds
}

const CORE_AREA_2_ACCENT = '#8B5CF6';

const RATING_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
    strong: { bg: 'bg-emerald-50', text: 'text-emerald-800', dot: 'bg-emerald-500' },
    moderate: { bg: 'bg-sky-50', text: 'text-sky-800', dot: 'bg-sky-500' },
    needs_improvement: { bg: 'bg-amber-50', text: 'text-amber-800', dot: 'bg-amber-500' },
    concern: { bg: 'bg-rose-50', text: 'text-rose-800', dot: 'bg-rose-500' },
};

const normalizeRatingKey = (rating?: string | null) =>
    rating ? rating.trim().toLowerCase().replace(/\s+/g, '_') : null;

const formatRating = (rating?: string | null) => {
    const key = normalizeRatingKey(rating);
    if (!key) return '—';
    return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

const RatingCell = ({ rating }: { rating?: string | null }) => {
    const key = normalizeRatingKey(rating);
    if (!key) return <span className="text-gray-400">—</span>;
    const style = RATING_STYLES[key] ?? { bg: 'bg-gray-50', text: 'text-gray-700', dot: 'bg-gray-400' };
    return (
        <span className={cn('inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', style.bg, style.text)}>
            <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', style.dot)} />
            {formatRating(rating)}
        </span>
    );
};

type SectionRow = {
    id: string
    field: string
    category?: string
    value: React.ReactNode
    outcome?: React.ReactNode
    score?: React.ReactNode
    mandatory?: boolean
    onEdit?: () => void
}

const getCategoryIndexById = (rows: SectionRow[]) => {
    const categoryIndexById = new Map<string, number>();
    rows.forEach((row) => {
        if (row.category && !categoryIndexById.has(row.category)) {
            categoryIndexById.set(row.category, categoryIndexById.size);
        }
    });
    return categoryIndexById;
};

/** Higher-is-better metrics are scored with >= cut-offs; the rest are <= (lower is better). */
const HIGHER_IS_BETTER_METRICS = new Set<keyof FinanceTierThresholds>(['program', 'revenueSpent']);

const METRIC_LABELS: Record<keyof FinanceTierThresholds, string> = {
    program: 'Program spend %',
    fundraising: 'Fundraising spend %',
    admin: 'Admin spend %',
    compensation: 'Compensation %',
    revenueSpent: 'Revenue spent %',
    reserves: 'Reserves, months',
};

const METRIC_WEIGHT_KEYS: Record<keyof FinanceTierThresholds, keyof FinanceWeights> = {
    program: 'program',
    fundraising: 'fundraising',
    admin: 'admin',
    compensation: 'compensation',
    revenueSpent: 'revenueSpent',
    reserves: 'reserves',
};

const METRIC_ORDER: (keyof FinanceTierThresholds)[] = [
    'program', 'fundraising', 'admin', 'compensation', 'revenueSpent', 'reserves',
];

const formatCutoffValue = (value: number, isPercent: boolean) =>
    isPercent ? `${value.toFixed(2)}%` : value.toFixed(2);

/**
 * Built from the exact rules this assessment was scored with (passed down via
 * `scoring.thresholds`/`scoring.weights`) — never hardcoded, so it can never drift
 * from what an admin has saved on the Finance Scoring Rules page.
 */
const FinanceScoringRulesLegend = ({
    tier,
    thresholds,
    weights,
}: {
    tier: 'tier_1' | 'tier_2'
    thresholds: FinanceTierThresholds
    weights: FinanceWeights
}) => {
    const rules = METRIC_ORDER.map((key) => {
        const cutoff = thresholds[key];
        const weight = weights[METRIC_WEIGHT_KEYS[key]];
        const isPercent = key !== 'reserves';
        const higherIsBetter = HIGHER_IS_BETTER_METRICS.has(key);
        const full = formatCutoffValue(cutoff.full, isPercent);
        const half = formatCutoffValue(cutoff.half, isPercent);
        return {
            metric: `${METRIC_LABELS[key]} (${weight})`,
            full: higherIsBetter ? `≥ ${full}` : `≤ ${full}`,
            half: higherIsBetter ? `${half} – <${full}` : `>${full} – ${half}`,
            zero: higherIsBetter ? `< ${half}` : `> ${half}`,
        };
    });
    return (
        <div className="border-t border-[#EEF2F6] bg-white px-4 py-3">
            <div className="mb-2 flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#98A2B3]">
                    Scoring rules — {tier === 'tier_1' ? 'Tier 1 (revenue ≤ $1M)' : 'Tier 2 (revenue > $1M)'}
                </p>
                <p className="text-[10px] text-[#98A2B3]">
                    Transparency (both tiers): CY {weights.cyFinancials} · PY {weights.pyFinancials} · Impact report {weights.impactReport}
                </p>
            </div>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-[11px]">
                    <thead>
                        <tr className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#98A2B3]">
                            <th className="border-b border-[#EEF2F6] px-2 py-1.5 text-left">Metric</th>
                            <th className="border-b border-[#EEF2F6] px-2 py-1.5 text-left text-emerald-700">Full points</th>
                            <th className="border-b border-[#EEF2F6] px-2 py-1.5 text-left text-amber-700">Half points</th>
                            <th className="border-b border-[#EEF2F6] px-2 py-1.5 text-left text-rose-700">Zero</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rules.map((rule) => (
                            <tr key={rule.metric}>
                                <td className="border-b border-[#F5F7FA] px-2 py-1.5 font-medium text-[#344054]">{rule.metric}</td>
                                <td className="border-b border-[#F5F7FA] px-2 py-1.5 font-mono tabular-nums text-[#344054]">{rule.full}</td>
                                <td className="border-b border-[#F5F7FA] px-2 py-1.5 font-mono tabular-nums text-[#344054]">{rule.half}</td>
                                <td className="border-b border-[#F5F7FA] px-2 py-1.5 font-mono tabular-nums text-[#344054]">{rule.zero}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

const formatAmount = (currency: string | null, value: number | string | null | undefined, usdValue?: number | null) => {
    const num = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : null;
    if (num === null || Number.isNaN(num)) return '—';
    const base = `${currency ? `${currency} ` : ''}${num.toLocaleString()}`;
    return currency && currency !== 'USD' && typeof usdValue === 'number'
        ? `${base} (USD ${usdValue.toLocaleString()})`
        : base;
};

const PreviewCoreArea2: FC<IProps> = ({ country, status, charityId, fetchFromAPI = false }) => {
    const isEditMode = status === 'submitted' || status === 'completed';
    const [assessmentVals, setAssessmentVals] = useState<any>(null);
    const [figures, setFigures] = useState<FinancialFigures | null>(null);
    const [usdFigures, setUsdFigures] = useState<Record<string, number | null> | null>(null);
    const [scoring, setScoring] = useState<FinanceScoring | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [showSubmittedModel, setShowSubmittedModel] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isCancelling, setIsCancelling] = useState(false);
    const router = useRouter();
    const { isNavigating, navigateToTarget, navigateToEditor } = useAssessmentHistoryNavigation({
        charityId,
        assessmentSlug: 'core-area-2',
        country,
    });

    const currency = assessmentCurrency(country);

    useEffect(() => {
        const fetchData = async () => {
            setIsLoading(true);
            try {
                const [assessmentRes, charityRes] = await Promise.all([
                    getAssessmentAction(charityId, 2),
                    getCharityAction(charityId),
                ]);

                if (charityRes.ok) {
                    const charityData = charityRes.payload?.data?.data ?? charityRes.payload?.data;
                    setFigures(figuresFromCharity(charityData));
                    setUsdFigures({
                        totalAssetsUsd: charityData?.totalAssetsUsd ?? null,
                        totalLiabilitiesUsd: charityData?.totalLiabilitiesUsd ?? null,
                        totalRevenueUsd: charityData?.totalRevenueUsd ?? null,
                        charitableProgramSpendUsd: charityData?.charitableProgramSpendUsd ?? null,
                        fundraisingSpendUsd: charityData?.fundraisingSpendUsd ?? null,
                        administrativeSpendUsd: charityData?.administrativeSpendUsd ?? null,
                        qdSpendUsd: charityData?.qdSpendUsd ?? null,
                        compensationSpendUsd: charityData?.compensationSpendUsd ?? null,
                    });
                }

                if (fetchFromAPI) {
                    if (assessmentRes.ok && assessmentRes.payload?.data?.data?.answers) {
                        const data = assessmentRes.payload.data.data;
                        const answers = data.answers;
                        const countryMap: Record<string, string> = {
                            'united-kingdom': 'united-kingdom',
                            'united-states': 'united-states',
                            canada: 'canada',
                            uk: 'united-kingdom',
                            usa: 'united-states',
                            us: 'united-states',
                            ca: 'canada',
                        };
                        const mappedCountry = countryMap[country] || 'united-states';
                        const formDefinition = CORE_AREA_2_FORMS.find((f) => f.countryCode === mappedCountry)
                            || CORE_AREA_2_FORMS.find((f) => f.countryCode === 'united-states');

                        const mappedAnswers: any = {};
                        if (formDefinition) {
                            formDefinition.questions.forEach((q) => {
                                const primaryKey = getQuestionFieldKey(q);
                                const legacyKey = labelToSnakeCase(q.label);
                                const ans = answers[primaryKey] ?? answers[legacyKey];
                                if (ans !== undefined && ans !== null) {
                                    mappedAnswers[q.code] = ans;
                                }
                            });
                        }

                        setAssessmentVals(mappedAnswers);
                        setScoring(data.scoring ?? null);
                    } else {
                        console.error('Failed to fetch assessment data from API');
                    }
                } else {
                    const stored = localStorage.getItem(`assessment-form-data-${charityId}-core-area-2`);
                    if (stored) {
                        try {
                            const parsed = JSON.parse(stored);
                            setAssessmentVals(parsed?.formData && typeof parsed.formData === 'object' ? parsed.formData : parsed);
                        } catch (e) {
                            console.error('Failed to parse stored assessment data', e);
                        }
                    }
                    if (assessmentRes.ok && assessmentRes.payload?.data?.data?.scoring) {
                        setScoring(assessmentRes.payload.data.data.scoring);
                    }
                }
            } catch (error) {
                console.error('Error fetching assessment data:', error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [charityId, fetchFromAPI, country]);

    const handleSubmit = async () => {
        if (!assessmentVals) return;
        try {
            const normalizedCountry = country as 'united-kingdom' | 'united-states' | 'canada';

            const mappedAnswers: Record<string, any> = {};
            const currentFormDef = CORE_AREA_2_FORMS.find(f => f.countryCode === normalizedCountry);
            const questions = currentFormDef?.questions || [];

            if (assessmentVals) {
                Object.entries(assessmentVals).forEach(([code, val]) => {
                    const q = questions.find((question: any) => question.code === code);
                    if (q) {
                        const key = getQuestionFieldKey(q);
                        mappedAnswers[key] = q.type === 'number' && val !== '' && val != null
                            ? Number(val)
                            : val;
                    }
                });
            }

            const payload = {
                charityId,
                coreArea: 2,
                answers: mappedAnswers
            };

            const res = isEditMode
                ? await editAssessmentAction(payload)
                : await submitAssessmentAction(payload);

            if (res.ok) {
                if (!isEditMode) {
                    const completePayload = {
                        charityId,
                        coreArea: 2
                    };
                    const completeRes = await completeAssessmentAction(completePayload);

                    if (!completeRes.ok) {
                        toast.error(completeRes.message || "Failed to complete assessment");
                        setIsSubmitting(false);
                        return;
                    }
                }

                setShowSubmittedModel(true);

                setTimeout(() => {
                    setShowSubmittedModel(false);
                    router.push(`/charities/${charityId}`)
                }, 2000)
            } else {
                toast.error(res.message || "Failed to submit assessment");
            }
        } catch (error) {
            console.error("An error occurred during submission:", error);
            toast.error("An unexpected error occurred");
        } finally {
            setIsSubmitting(false);
        }
    }

    if (isLoading || !assessmentVals) {
        return (
            <AssessmentPreviewLoading
                accentColor={CORE_AREA_2_ACCENT}
                historyMode={fetchFromAPI}
                rows={6}
            />
        )
    }

    const getValue = (code: string) => assessmentVals[code];
    const hasValue = (code: string) => getValue(code) !== undefined && getValue(code) !== null && getValue(code) !== '';
    const dateValue = (code: string) => (getValue(code) ? new Date(getValue(code)).toLocaleDateString() : '—');
    const linkRow = (code: string, field: string): SectionRow[] =>
        getValue(code)
            ? [{
                id: code,
                field,
                value: <LinkComponent openInNewTab className='font-semibold text-[#266DD3] hover:underline' to={getValue(code)}>{getValue(code)}</LinkComponent>,
                onEdit: () => navigateToTarget(code),
            }]
            : [];

    // Same fields, same order as the data-entry form: dates & links, then the dollar
    // figures, then assurance level, then notes — all in one table.
    const inputRows: SectionRow[] = [
        { id: 'F13', field: 'Registered Since', value: dateValue('F13'), onEdit: () => navigateToTarget('F13') },
        { id: 'F12', field: 'Fiscal Year End', value: dateValue('F12'), onEdit: () => navigateToTarget('F12') },
        { id: 'F14', field: 'Analysis Reviewed Date', value: dateValue('F14'), onEdit: () => navigateToTarget('F14') },
        ...linkRow('F08', 'Financials Link'),
        ...linkRow('F09', 'Tax Return Link (UK)'),
        ...linkRow('F10', 'IRS Returns Link (US)'),
        ...linkRow('F11', 'CRA Returns Link (Canada)'),
        { id: 'totalAssets', field: 'Total Assets', value: formatAmount(currency, figures?.totalAssets, usdFigures?.totalAssetsUsd) },
        { id: 'totalLiabilities', field: 'Total Liabilities', value: formatAmount(currency, figures?.totalLiabilities, usdFigures?.totalLiabilitiesUsd) },
        { id: 'F16', field: 'Total Revenue', value: formatAmount(currency, getValue('F16'), usdFigures?.totalRevenueUsd), onEdit: () => navigateToTarget('F16') },
        { id: 'charitableProgramSpend', field: 'Charitable Program Spend', value: formatAmount(currency, figures?.charitableProgramSpend, usdFigures?.charitableProgramSpendUsd) },
        { id: 'fundraisingSpend', field: 'Fundraising Spend', value: formatAmount(currency, figures?.fundraisingSpend, usdFigures?.fundraisingSpendUsd) },
        { id: 'administrativeSpend', field: 'Administrative Spend', value: formatAmount(currency, figures?.administrativeSpend, usdFigures?.administrativeSpendUsd) },
        { id: 'qdSpend', field: 'QD Spend', value: figures?.qdSpendNotReported ? 'Not reported' : formatAmount(currency, figures?.qdSpend, usdFigures?.qdSpendUsd) },
        { id: 'F19', field: 'QD %', value: typeof getValue('F19') === 'number' ? `${getValue('F19')}%` : '—' },
        { id: 'compensationSpend', field: 'Compensation Spend', value: figures?.compensationSpendNotReported ? 'Not reported' : formatAmount(currency, figures?.compensationSpend, usdFigures?.compensationSpendUsd) },
        { id: 'assuranceLevel', field: 'Assurance Level', value: figures?.assuranceLevel || '—' },
        ...(currency && currency !== 'USD'
            ? [{ id: 'fxRateToUsd', field: 'FX Rate to USD', value: figures?.fxRateToUsd || '—' }]
            : []),
        { id: 'F15', field: 'Notes', value: getValue('F15') || '—', onEdit: () => navigateToTarget('F15') },
    ];

    /**
     * Full points = Strong, zero points = Concern, anything in between (half
     * points) = Needs Improvement — matches the client's scoring rubric
     * (Evaluation Summary sheet) exactly, since the scorer only ever awards
     * full/half/zero per metric.
     */
    const metricCell = (earned: number | undefined, max: number): Pick<SectionRow, 'outcome' | 'score'> => {
        if (!scoring || earned === undefined) {
            return {
                outcome: <RatingCell rating={null} />,
                score: <span className="text-[#C4CDD8]">—</span>,
            };
        }
        const label = earned >= max ? 'Strong' : earned <= 0 ? 'Concern' : 'Needs Improvement';
        return {
            outcome: <RatingCell rating={label} />,
            score: <span className="font-mono text-[11px] font-semibold tabular-nums text-[#101928]">{earned}/{max}</span>,
        };
    };

    const scoredRows: SectionRow[] = [
        {
            id: 'F01',
            field: 'C/Y Audited Financials (5)',
            mandatory: true,
            category: 'Transparency',
            value: getValue('F01') || '—',
            ...metricCell(getValue('F01') === 'Yes' ? 5 : 0, 5),
            onEdit: () => navigateToTarget('F01'),
        },
        {
            id: 'F02',
            field: 'P/Y Audited Financials (2)',
            category: 'Transparency',
            value: getValue('F02') || '—',
            ...metricCell(getValue('F02') === 'Yes' ? 2 : 0, 2),
            onEdit: () => navigateToTarget('F02'),
        },
        {
            id: 'F03',
            field: 'Impact Report (1)',
            category: 'Transparency',
            value: getValue('F03') || '—',
            ...metricCell(getValue('F03') === 'Yes' ? 1 : 0, 1),
            onEdit: () => navigateToTarget('F03'),
        },
        {
            id: 'F04',
            field: 'Program Spend (7)',
            category: 'Spending',
            value: `${getValue('F04') ?? '—'}%`,
            ...metricCell(scoring?.scores.scoreProgram, 7),
            onEdit: () => navigateToTarget('F04'),
        },
        {
            id: 'F05',
            field: 'Fundraising Spend (7)',
            mandatory: true,
            category: 'Spending',
            value: `${getValue('F05') ?? '—'}%`,
            ...metricCell(scoring?.scores.scoreFundraising, 7),
            onEdit: () => navigateToTarget('F05'),
        },
        {
            id: 'F06',
            field: 'Admin Spend (7)',
            mandatory: true,
            category: 'Spending',
            value: `${getValue('F06') ?? '—'}%`,
            ...metricCell(scoring?.scores.scoreAdmin, 7),
            onEdit: () => navigateToTarget('F06'),
        },
        {
            id: 'F17',
            field: 'Compensation (3)',
            category: 'Spending',
            value: `${getValue('F17') ?? '—'}%`,
            ...metricCell(scoring?.scores.scoreCompensation, 3),
            onEdit: () => navigateToTarget('F17'),
        },
        {
            id: 'F07',
            field: 'Revenue Spent (4)',
            category: 'Impact',
            value: `${getValue('F07') ?? '—'}%`,
            ...metricCell(scoring?.scores.scoreRevenueSpent, 4),
            onEdit: () => navigateToTarget('F07'),
        },
        {
            id: 'F18',
            field: 'Reserve (4)',
            mandatory: true,
            category: 'Impact',
            value: `${getValue('F18') ?? '—'} months`,
            ...metricCell(scoring?.scores.scoreReserves, 4),
            onEdit: () => navigateToTarget('F18'),
        },
    ];


    const Section = ({ title, rows, showScore }: { title: string; rows: SectionRow[]; showScore: boolean }) => {
        if (rows.length === 0) return null;
        const categoryIndexById = getCategoryIndexById(rows);
        const showCategory = categoryIndexById.size > 0;
        const showEditColumn = rows.some((r) => r.onEdit);
        return (
            <div className="relative overflow-hidden rounded-2xl border border-[#E8EEF5] bg-white shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#8B5CF6] to-[#A78BFA]" />
                <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F6] bg-gradient-to-r from-[#FAFBFC] to-white px-4 py-3">
                    <span className="text-sm font-semibold text-[#101928]">{title}</span>
                    <span className="rounded-full border border-[#E8EEF5] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#667085]">
                        {rows.length} {rows.length === 1 ? 'field' : 'fields'}
                    </span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-0 border-collapse text-xs">
                        <thead>
                            <tr className="bg-[#FAFBFC] text-[10px] font-semibold uppercase tracking-[0.12em] text-[#98A2B3]">
                                {showCategory ? (
                                    <th className="border-b border-[#EEF2F6] px-3 py-2.5 text-left w-[110px]">Category</th>
                                ) : null}
                                <th className="border-b border-[#EEF2F6] px-3 py-2.5 text-left">Field</th>
                                <th className={cn('border-b border-[#EEF2F6] px-3 py-2.5 text-left', !showScore && showEditColumn && 'border-r')}>Value entered</th>
                                {showScore ? (
                                    <>
                                        <th className="border-b border-[#EEF2F6] px-3 py-2.5 text-left w-[140px]">Outcome</th>
                                        <th className={cn('border-b border-[#EEF2F6] px-3 py-2.5 text-center w-[90px]', showEditColumn && 'border-r')}>Score</th>
                                    </>
                                ) : null}
                                {showEditColumn && (
                                    <th className="border-b border-[#EEF2F6] px-2 py-2.5 w-12" aria-hidden />
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((row, idx) => {
                                const groupIdx = row.category ? categoryIndexById.get(row.category) ?? idx : idx;
                                return (
                                <tr
                                    key={row.id}
                                    onClick={row.onEdit}
                                    className={cn(
                                        'group relative transition-all duration-200',
                                        groupIdx % 2 === 1 ? 'bg-[#F5F1FF]' : 'bg-white',
                                        row.onEdit && [
                                            'cursor-pointer',
                                            'hover:shadow-[inset_3px_0_0_0_#8B5CF6]',
                                            groupIdx % 2 === 1 ? 'hover:bg-[#ECE4FF]' : 'hover:bg-[#F8F5FF]',
                                        ],
                                        isNavigating && 'pointer-events-none opacity-70',
                                    )}
                                >
                                    {showCategory ? (
                                        <td className="border-b border-[#EEF2F6] px-3 py-2.5 align-top text-[11px] font-semibold leading-snug text-[#344054]">
                                            {row.category ?? '—'}
                                        </td>
                                    ) : null}
                                    <td className="border-b border-[#EEF2F6] px-3 py-2.5 align-top text-[11px] font-medium leading-snug text-[#344054]">
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            {row.field}
                                            {row.mandatory ? (
                                                <span className="inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-violet-700">
                                                    Mandatory
                                                </span>
                                            ) : null}
                                        </span>
                                    </td>
                                    <td className={cn('border-b border-[#EEF2F6] px-3 py-2.5 align-top text-[11px] leading-snug text-[#101928]', !showScore && showEditColumn && 'border-r')}>
                                        {row.value}
                                    </td>
                                    {showScore ? (
                                        <>
                                            <td className="border-b border-[#EEF2F6] px-3 py-2.5 align-top">
                                                {row.outcome}
                                            </td>
                                            <td className={cn('border-b border-[#EEF2F6] px-3 py-2.5 align-top text-center', showEditColumn && 'border-r')}>
                                                {row.score}
                                            </td>
                                        </>
                                    ) : null}
                                    {showEditColumn && (
                                        <td className="border-b border-[#EEF2F6] px-2 py-2.5 align-middle">
                                            {row.onEdit ? (
                                                <div
                                                    aria-hidden
                                                    className="flex justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                                                >
                                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[#266dd3]/20 bg-white/92 text-[#266dd3] shadow-[0_2px_8px_rgba(38,109,211,0.12)]">
                                                        <Pencil className="h-3 w-3 stroke-[2.25]" />
                                                    </span>
                                                </div>
                                            ) : null}
                                        </td>
                                    )}
                                </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    };

    const hasOverheadData = hasValue('F05') || hasValue('F06');
    const mandatoryChecksEvaluated = hasValue('F01') && hasOverheadData && hasValue('F18');
    const mandatoryFailReasons = scoring && mandatoryChecksEvaluated && !scoring.mandatory.passed
        ? [
            !scoring.mandatory.financialsAvailable ? 'Current-year audited financials must be available.' : null,
            !scoring.mandatory.overheadWithinLimit
                ? `Fundraising + Admin spend must be at or below ${scoring.mandatoryLimits?.maxOverheadPercent ?? 30}% combined.`
                : null,
            !scoring.mandatory.reservesWithinLimit
                ? `Reserves must be at or below ${scoring.mandatoryLimits?.maxReservesMonths ?? 36} months.`
                : null,
        ].filter(Boolean)
        : [];
    const scoredMetricKeys = ['F01', 'F02', 'F03', 'F04', 'F05', 'F06', 'F17', 'F07', 'F18'];
    const metricsRated = scoredMetricKeys.filter((key) => Boolean(getValue(key))).length;

    return (
        <div className={cn('flex flex-col gap-4', fetchFromAPI && 'relative overflow-hidden rounded-2xl border border-[#E8EEF5] bg-white shadow-[0_8px_28px_rgba(15,23,42,0.05)]')}>
            {fetchFromAPI ? (
                <>
                    <div className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: CORE_AREA_2_ACCENT }} />
                    <div className="flex items-start justify-between gap-4 border-b border-[#EEF2F6] bg-gradient-to-r from-[#FAFBFC] to-white px-4 py-3.5">
                        <div className="min-w-0 flex-1 pr-2">
                            <p className="text-sm font-semibold text-[#101928]">Financial accountability responses</p>
                            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#667085]">
                                <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                                Click any row to edit that field directly.
                            </p>
                        </div>
                        <AssessmentHistoryEditButton
                            accentColor={CORE_AREA_2_ACCENT}
                            onClick={navigateToEditor}
                            disabled={isNavigating}
                        />
                    </div>
                </>
            ) : null}

            <div className={cn('flex flex-col gap-4', fetchFromAPI && 'p-4')}>
                <div className="overflow-hidden rounded-2xl border border-[#E8EEF5] bg-white shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
                    {mandatoryFailReasons.length > 0 ? (
                        <div className="border-b border-rose-200 bg-gradient-to-r from-rose-50 to-white px-4 py-3 text-xs leading-snug text-rose-800">
                            <span className="font-semibold">Mandatory compliance gate failed</span>
                            {' — '}
                            {mandatoryFailReasons.join(' ')} Final rating is capped at <strong>Concern</strong> regardless of the total score.
                        </div>
                    ) : null}

                    <div className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-3">
                        <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFC] p-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#98A2B3]">Total score</p>
                            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#101928]">
                                {scoring ? `${scoring.totalScore}/${scoring.maxScore}` : '—'}
                            </p>
                            <p className="mt-1 text-[10px] text-[#667085]">{scoring ? (scoring.tier === 'tier_1' ? 'Tier 1' : 'Tier 2') : 'Tier pending'}</p>
                        </div>
                        <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFC] p-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#98A2B3]">Final rating</p>
                            <div className="mt-1.5">
                                <RatingCell rating={scoring?.ratingBand} />
                            </div>
                        </div>
                        <div className="rounded-xl border border-[#EEF2F6] bg-[#FAFBFC] p-3">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#98A2B3]">Metrics rated</p>
                            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#266DD3]">{metricsRated}/{scoredMetricKeys.length}</p>
                            <p className="mt-1 text-[10px] text-[#667085]">Mandatory metrics: <span className={mandatoryChecksEvaluated && scoring?.mandatory.passed ? 'font-semibold text-emerald-700' : mandatoryChecksEvaluated ? 'font-semibold text-rose-700' : 'font-semibold text-slate-500'}>{mandatoryChecksEvaluated && scoring ? (scoring.mandatory.passed ? 'PASS' : 'FAIL') : 'PENDING'}</span></p>
                        </div>
                    </div>

                    <div className="border-t border-[#EEF2F6] bg-[#FCFAFF] px-4 py-3">
                        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#667085]">
                                Mandatory metrics
                            </p>
                            <p className="text-[10px] text-[#98A2B3]">These checks affect the final rating.</p>
                        </div>
                        <div className="grid gap-2 md:grid-cols-3">
                            {([
                                {
                                    label: 'Current-year audited financial statements available',
                                    passed: hasValue('F01') ? scoring?.mandatory.financialsAvailable : undefined,
                                },
                                {
                                    label: `Fundraising + admin spend ≤ ${scoring?.mandatoryLimits?.maxOverheadPercent ?? 30}% combined`,
                                    passed: hasOverheadData ? scoring?.mandatory.overheadWithinLimit : undefined,
                                },
                                {
                                    label: `Reserves ≤ ${scoring?.mandatoryLimits?.maxReservesMonths ?? 36} months`,
                                    passed: hasValue('F18') ? scoring?.mandatory.reservesWithinLimit : undefined,
                                },
                            ] as const).map((metric) => (
                                <div key={metric.label} className="flex min-h-12 items-center justify-between gap-2 rounded-lg border border-[#EEE8FA] bg-white px-3 py-2">
                                    <span className="text-[11px] leading-snug text-[#344054]">{metric.label}</span>
                                    <span className={cn(
                                        'shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                                        metric.passed === undefined
                                            ? 'bg-slate-100 text-slate-500'
                                            : metric.passed
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : 'bg-rose-50 text-rose-700',
                                    )}>
                                        {metric.passed === undefined ? 'Pending' : metric.passed ? 'Met' : 'Not met'}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="border-t border-[#EEF2F6] bg-white px-4 py-2 text-[10px] leading-relaxed text-[#8B95A5]">
                        Bands (out of 40): Strong 33.33+ · Moderate / Needs Improvement 26.67–33.32 · Concern below 26.67. A failed mandatory gate caps the rating at Concern.
                        {!scoring ? ' Outcome appears once this section has been saved with Core Area 2 answers.' : ''}
                    </div>

                    {scoring?.thresholds && scoring?.weights ? (
                        <FinanceScoringRulesLegend tier={scoring.tier} thresholds={scoring.thresholds} weights={scoring.weights} />
                    ) : null}
                </div>

                <Section title="Transparency & scored metrics" rows={scoredRows} showScore />
                <Section title="Financial statement figures, documents & notes" rows={inputRows} showScore={false} />
            </div>

            {!fetchFromAPI ? (
                <div className='flex flex-col gap-3 mb-8 sm:flex-row sm:items-center sm:gap-4'>
                    <Button
                        className="w-full sm:w-36 bg-[#266dd3] hover:bg-[#1f5bb5]"
                        onClick={handleSubmit}
                        loading={isSubmitting}
                        disabled={isSubmitting || isCancelling}
                    >
                        {isSubmitting
                            ? 'Submitting...'
                            : (isEditMode ? 'Submit Edit' : 'Submit Assessment')}
                    </Button>
                    <Button
                        className="w-full sm:w-36"
                        variant={'outline'}
                        disabled={isNavigating || isSubmitting || isCancelling}
                        loading={isCancelling}
                        onClick={() => {
                            if (isSubmitting || isCancelling) return;
                            setIsCancelling(true);
                            localStorage.removeItem(`assessment-form-data-${charityId}-core-area-2`);
                            router.push(`/charities/${charityId}`)
                        }}
                    >
                        {isCancelling ? 'Leaving...' : 'Cancel'}
                    </Button>
                </div>
            ) : null}

            <ModelComponentWithExternalControl open={showSubmittedModel} title='' onOpenChange={(openState) => setShowSubmittedModel(openState)}>
                <div className="flex flex-col gap-2 items-center">
                    <SubmittedSymbol />
                    <div className='font-semibold'>Assessment Completed!</div>
                    <div className="text-sm">Navigating back to the Charity Page</div>
                </div>
            </ModelComponentWithExternalControl>
        </div>
    )
}

export default PreviewCoreArea2
