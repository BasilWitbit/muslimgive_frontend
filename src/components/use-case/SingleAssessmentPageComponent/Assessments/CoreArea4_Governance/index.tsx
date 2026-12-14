import React, { FC } from 'react'
import SingleRadioQuestion from './SingleRadioQuestion'
import { CORE_AREA_4_FORMS, getOptionValue, getQuestionFieldKey } from '@/lib/assessment-forms/core-area-4';
import { Question } from '@/lib/assessment-forms/types';
import { Button } from '@/components/ui/button';
import { useRouter, useSearchParams } from 'next/navigation'
import { TypographyComponent } from '@/components/common/TypographyComponent';
import { computeCoreArea4Score, computeRatingBand, normalizeScore } from '@/lib/audit-scoring';
import RatingBandBadge from '@/components/common/RatingBandBadge';
import { cn } from '@/lib/utils';
import {
    getAssessmentTargetElementId,
    useAssessmentContentReveal,
    useAssessmentNavigationDismiss,
    useAssessmentScrollDismiss,
} from '@/hooks/use-assessment-navigation';
import { useRouteLoader } from '@/components/common/route-loader-provider';
import AssessmentResetButton from '../../UI/AssessmentResetButton';
import { Input } from '@/components/ui/input';
import { Link as LinkIcon, X } from 'lucide-react';

const mapCountry = (country: string): 'united-kingdom' | 'united-states' | 'canada' => {
    const countryMap: Record<string, 'united-kingdom' | 'united-states' | 'canada'> = {
        'united-kingdom': 'united-kingdom',
        'united-states': 'united-states',
        'canada': 'canada',
        'uk': 'united-kingdom',
        'usa': 'united-states',
        'us': 'united-states',
        'ca': 'canada',
    };
    return countryMap[country] || 'united-kingdom';
};

type CoreArea4Props = {
    charityId: string;
    country?: 'united-kingdom' | 'united-states' | 'canada' | 'uk' | 'usa' | 'us' | 'ca';
    currentUserRoles?: string[];
    status?: string;
    ceoName?: string | null;
}

const CoreArea4: FC<CoreArea4Props> = ({ charityId, country = 'united-kingdom', currentUserRoles = [], status, ceoName }) => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { isNavigating } = useRouteLoader();
    const questionFromUrl = searchParams.get('question');
    const appliedDeepLinkRef = React.useRef(false);

    const mappedCountry = mapCountry(country);
    const isUk = mappedCountry === 'united-kingdom';
    const useUkScoring = isUk || mappedCountry === 'united-states';

    const currentForm = React.useMemo(() => {
        return CORE_AREA_4_FORMS.find(f => f.countryCode === mappedCountry) || CORE_AREA_4_FORMS[0];
    }, [mappedCountry]);

    const [formVals, setFormVals] = React.useState<Record<string, string>>({});
    const [isEditable, setIsEditable] = React.useState(true);
    const [isLoading, setIsLoading] = React.useState(true);
    const [isPreviewing, setIsPreviewing] = React.useState(false);
    const [isCancelling, setIsCancelling] = React.useState(false);
    const [scrollTargetId, setScrollTargetId] = React.useState<string | null>(null);
    const [ceoNameValue, setCeoNameValue] = React.useState(ceoName?.trim() || '');
    // Source links — the page(s) where the assessor found the governance
    // info. Supporting evidence, not a scored question, so it's tracked
    // separately from formVals (which is a flat question-key -> answer map).
    const [links, setLinks] = React.useState<string[]>([]);
    const [linkInput, setLinkInput] = React.useState('');

    const addLink = () => {
        const url = linkInput.trim();
        if (!url) return;
        setLinks(prev => [...prev, url]);
        setLinkInput('');
    };

    const removeLink = (index: number) => {
        setLinks(prev => prev.filter((_, i) => i !== index));
    };

    const isManager = currentUserRoles.some(r => ['operation-manager', 'operations-manager', 'project-manager'].includes(r.toLowerCase()));
    const canEdit = isEditable || isManager;
    const isReady = !isLoading;
    const contentVisible = useAssessmentContentReveal(isLoading, isReady);

    useAssessmentScrollDismiss({
        scrollTargetId,
        setScrollTargetId,
        elementIdPrefix: 'question',
    });

    useAssessmentNavigationDismiss({
        isNavigating,
        isLoading,
        isReady,
        targetFromUrl: questionFromUrl,
        deepLinkAppliedRef: appliedDeepLinkRef,
        scrollTargetId,
    });

    const liveScoring = React.useMemo(
        () => computeCoreArea4Score(formVals, useUkScoring),
        [formVals, useUkScoring],
    );
    const liveRatingBand = React.useMemo(
        () => computeRatingBand(normalizeScore(liveScoring.score, liveScoring.totalScore)),
        [liveScoring],
    );

    const updateFormData = (fieldKey: string, value: string) => {
        setFormVals(prev => ({
            ...prev,
            [fieldKey]: value,
        }));
    }

    React.useEffect(() => {
        const fetchAssessment = async () => {
            if (!charityId) return;
            try {
                const { getAssessmentAction } = await import('@/app/actions/assessments');
                const res = await getAssessmentAction(charityId, 4);

                if (res.ok && res.payload?.data?.data) {
                    const answers = res.payload.data.data.answers || {};
                    setIsEditable(res.payload.data.data.isEditable !== false);
                    const newFormData: Record<string, string> = {};

                    currentForm.questions.forEach(q => {
                        const key = getQuestionFieldKey(q);
                        const ans = answers[key];
                        if (ans !== undefined && ans !== null && ans !== '') {
                            newFormData[key] = String(ans);
                        }
                    });

                    if (Object.keys(newFormData).length > 0) {
                        setFormVals(newFormData);
                    }

                    if (Array.isArray(answers.links)) {
                        setLinks(answers.links.filter((l: unknown): l is string => typeof l === 'string'));
                    }
                }
            } catch (error) {
                console.error("Failed to fetch assessment draft", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchAssessment();
    }, [charityId, currentForm]);

    React.useEffect(() => {
        if (appliedDeepLinkRef.current || isLoading || !questionFromUrl) return;

        const question = currentForm.questions.find(q =>
            q.code === questionFromUrl && (!useUkScoring || getQuestionFieldKey(q) !== 'minimum_3_board_members_at_arms_length'),
        );
        if (!question) return;

        appliedDeepLinkRef.current = true;
        setScrollTargetId(question.code);
    }, [currentForm, questionFromUrl, isLoading, useUkScoring]);

    const renderQuestion = (question: Question) => {
        const fieldKey = getQuestionFieldKey(question);

        if (question.type === 'radio') {
            return (
                <div
                    key={question.id}
                    id={getAssessmentTargetElementId('question', question.code)}
                    className="scroll-mt-4"
                >
                    <SingleRadioQuestion
                        id={fieldKey}
                        label={question.label}
                        options={question.options.map(opt => ({
                            label: opt.label,
                            value: getOptionValue(opt),
                        }))}
                        helpText={fieldKey === 'minimum_3_board_members_at_arms_length'
                            ? mappedCountry === 'united-states'
                                ? 'For US charities, check Form 990, page 6, Section A, point 2.'
                                : mappedCountry === 'canada'
                                    ? 'For Canadian charities, check the CRA charity profile under Directors and trustees worksheet.'
                                    : undefined
                            : undefined}
                        value={formVals[fieldKey] || ""}
                        onChange={(newVal) => updateFormData(fieldKey, newVal)}
                    />
                </div>
            );
        }
        return null;
    }

    const buildAnswers = () => {
        const answers: Record<string, string | string[]> = {};
        currentForm.questions.forEach(q => {
            const key = getQuestionFieldKey(q);
            const val = formVals[key];
            if (val !== undefined && val !== null && val !== '') {
                answers[key] = val;
            }
        });
        // Always included (even empty) so removing every link actually clears it server-side.
        answers.links = links;
        return answers;
    };

    const handleSaveDraft = async () => {
        const answers = buildAnswers();

        if (Object.keys(answers).length > 0) {
            try {
                const { submitAssessmentAction, editAssessmentAction } = await import('@/app/actions/assessments');
                const isEdit = status === 'submitted' || status === 'completed';
                const payload = { charityId, coreArea: 4, answers, ceoName: ceoName?.trim() ? undefined : ceoNameValue.trim() };

                if (isEdit) {
                    await editAssessmentAction(payload);
                } else {
                    await submitAssessmentAction(payload);
                }
            } catch (e) {
                console.error("Failed to save draft", e);
            }
        }
    }

    const handleResetAssessment = () => {
        setFormVals({});
        setLinks([]);
        setLinkInput('');
        if (typeof window !== 'undefined') {
            localStorage.removeItem(`assessment-form-data-${charityId}-core-area-4`);
        }
    };

    const allRequiredFilled = currentForm.questions
        .filter(q => q.required && (!useUkScoring || getQuestionFieldKey(q) !== 'minimum_3_board_members_at_arms_length'))
        .every(q => Boolean(formVals[getQuestionFieldKey(q)])) && Boolean((ceoName?.trim() || ceoNameValue).trim());

    if (isLoading) {
        return <div className="p-8 text-center text-gray-500">Loading assessment...</div>;
    }

    return (
        <>
            <div
                className={cn(
                    'flex flex-col gap-4 transition-opacity duration-500 ease-out',
                    contentVisible ? 'opacity-100' : 'opacity-0',
                )}
            >
                {!canEdit && (
                    <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-md mb-4 text-sm font-medium">
                        View Only Mode: You are not authorized to edit this core area.
                    </div>
                )}
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <TypographyComponent variant="h3">{currentForm.title}</TypographyComponent>
                    {canEdit ? (
                        <AssessmentResetButton
                            onReset={handleResetAssessment}
                            disabled={isPreviewing || isCancelling}
                        />
                    ) : null}
                </div>
                {Object.keys(formVals).length > 0 && (
                    <div className="flex items-center gap-2">
                        <TypographyComponent className="text-sm font-medium">Live score preview:</TypographyComponent>
                        <span className="text-sm font-semibold text-[#266dd3]">
                            {liveScoring.score}/{liveScoring.totalScore}
                        </span>
                        <RatingBandBadge ratingBand={liveRatingBand} />
                    </div>
                )}
                {currentForm.questions
                    .filter(question => !useUkScoring || getQuestionFieldKey(question) !== 'minimum_3_board_members_at_arms_length')
                    .map(question => renderQuestion(question))}
                <div className="max-w-xl rounded-xl border border-[#E8EEF5] bg-white p-4">
                    <label htmlFor="governance-ceo-name" className="mb-2 block text-sm font-semibold text-[#344054]">
                        CEO name {!ceoName?.trim() ? <span className="text-red-600">*</span> : null}
                    </label>
                    {ceoName?.trim() ? (
                        <p className="text-sm text-[#101928]">{ceoName}</p>
                    ) : (
                        <Input
                            id="governance-ceo-name"
                            value={ceoNameValue}
                            onChange={(event) => setCeoNameValue(event.target.value)}
                            placeholder="Enter the CEO’s name"
                            required
                            disabled={!canEdit}
                        />
                    )}
                    {!ceoName?.trim() ? <p className="mt-1 text-xs text-[#667085]">Required to continue when no CEO name is on file.</p> : null}
                </div>
                <div className="max-w-xl rounded-xl border border-[#E8EEF5] bg-white p-4">
                    <label htmlFor="governance-source-link" className="mb-1 block text-sm font-semibold text-[#344054]">
                        Source links
                    </label>
                    <p className="mb-2 text-xs text-[#667085]">
                        The page(s) where you found this governance information — add as many as needed.
                    </p>
                    {canEdit ? (
                        <div className="flex items-center gap-2">
                            <Input
                                id="governance-source-link"
                                value={linkInput}
                                onChange={(event) => setLinkInput(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        addLink();
                                    }
                                }}
                                placeholder="https://example.org/about/board"
                            />
                            <Button type="button" variant="outline" onClick={addLink} disabled={!linkInput.trim()}>
                                Add
                            </Button>
                        </div>
                    ) : null}
                    {links.length > 0 ? (
                        <ul className="mt-3 flex flex-col gap-2">
                            {links.map((url, index) => (
                                <li
                                    key={`${url}-${index}`}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E4EAF2] bg-[#F8FAFC] px-3 py-2"
                                >
                                    <a
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex min-w-0 items-center gap-1.5 truncate text-sm text-[#266DD3] hover:underline"
                                    >
                                        <LinkIcon className="h-3.5 w-3.5 shrink-0" />
                                        <span className="truncate">{url}</span>
                                    </a>
                                    {canEdit ? (
                                        <button
                                            type="button"
                                            onClick={() => removeLink(index)}
                                            className="shrink-0 rounded-full p-1 text-[#98A2B3] hover:bg-[#EEF2F6] hover:text-[#B42318]"
                                            aria-label={`Remove ${url}`}
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    ) : null}
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="mt-2 text-xs text-[#98A2B3]">No links added yet.</p>
                    )}
                </div>
            </div>

            <div className='flex gap-4 mb-8 mt-8'>
                {!canEdit ? null : (
                    <Button
                        className="w-36"
                        variant='primary'
                        disabled={!allRequiredFilled || isPreviewing || isCancelling}
                        loading={isPreviewing}
                        onClick={async () => {
                            if (isPreviewing || isCancelling) return;
                            setIsPreviewing(true);
                            try {
                                if (typeof window !== 'undefined') {
                                    localStorage.setItem(`assessment-form-data-${charityId}-core-area-4`, JSON.stringify(formVals));
                                }
                                await handleSaveDraft();
                                router.push(`/charities/${charityId}/assessments/core-area-4?preview-mode=true&country=${country}`)
                            } catch (e) {
                                console.error('Failed to open preview', e);
                                setIsPreviewing(false);
                            }
                        }}
                    >
                        {isPreviewing ? 'Saving...' : 'Preview'}
                    </Button>
                )}
                <Button
                    className="w-36"
                    variant={'outline'}
                    disabled={isPreviewing || isCancelling}
                    loading={isCancelling}
                    onClick={() => {
                        if (isPreviewing || isCancelling) return;
                        setIsCancelling(true);
                        router.push(`/charities/${charityId}`);
                    }}
                >
                    {isCancelling ? 'Leaving...' : 'Cancel'}
                </Button>
            </div>
        </>
    );
}

export default CoreArea4
