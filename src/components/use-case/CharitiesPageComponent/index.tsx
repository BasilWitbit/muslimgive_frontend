'use client'
import AddIcon from '@/components/common/IconComponents/AddIcon'
import ControlledSearchBarComponent from '@/components/common/SearchBarComponent/ControlledSearchBarComponent'
import { Button } from '@/components/ui/button'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import LinkComponent from '@/components/common/LinkComponent'
import KanbanTabularToggle, { ViewsType } from '../KanbanTabularToggle'
import EmailIcon from '@/components/common/IconComponents/EmailIcon'
import KanbanView, { SingleCharityType, type AssignmentCandidatesByRole } from './kanban/KanbanView'
import TabularView, { ROWS_PER_PAGE_OPTIONS } from './tabular/TabularView'
import ModelComponentWithExternalControl from '@/components/common/ModelComponent/ModelComponentWithExternalControl'
import BulkEmailModal from './BulkEmailModal'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import Can from '@/components/common/Can'
import { PERMISSIONS } from '@/lib/permissions-config'


import { mapCharityMembersFromAssignments } from '@/lib/assignment-candidates'
import {
    getDashboardMetricsAction,
    listCharitiesAction,
    type ListCharitiesParams,
    listDeletedCharitiesAction,
    restoreCharityAction,
    listViewAsCandidatesAction,
    getCharitiesViewAsAction,
    type ViewAsCandidate,
} from '@/app/actions/charities'
import { getMyAssignmentsSummaryAction } from '@/app/actions/assessments'
import { StatCard, STAT_TONES } from '@/components/common/StatCard'
import { CheckCircle, CircleDashed, Clock, Eye, FileText, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { usePageNavigationDismiss } from '@/hooks/use-page-navigation'
import { useRouteLoader } from '@/components/common/route-loader-provider'
import { usePermissions } from '@/components/common/permissions-provider'

import CharitiesPageLoader from './CharitiesPageLoader'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import FilterIcon from '@/components/common/IconComponents/FilterIcon'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import ColumnHeadingHelp from '@/components/common/ColumnHeadingHelp'
import { ASSESSMENT_STATUS_TOOLTIP, CHARITY_WORKFLOW_STATUS, CHARITY_WORKFLOW_STATUS_TOOLTIP } from '@/lib/status-labels'

const STATUS_KEYS = [
    { id: 'unassigned', label: CHARITY_WORKFLOW_STATUS.unassigned.label },
    { id: 'pending-eligibility', label: CHARITY_WORKFLOW_STATUS['pending-eligibility'].label },
    { id: 'open-to-review', label: CHARITY_WORKFLOW_STATUS['open-to-review'].label },
    { id: 'pending-admin-review', label: CHARITY_WORKFLOW_STATUS['pending-admin-review'].label },
    { id: 'approved', label: CHARITY_WORKFLOW_STATUS.approved.label },
    { id: 'ineligible', label: CHARITY_WORKFLOW_STATUS.ineligible.label },
]

const CATEGORY_KEYS = [
    { id: 'international-relief', label: 'International Relief' },
    { id: 'local-relief', label: 'Local Relief' },
    { id: 'education', label: 'Education' },
    { id: 'masjid-community-projects', label: 'Masjid & Community Projects' },
    { id: 'health-medical-aid', label: 'Health & Medical Aid' },
    { id: 'environment-sustainability', label: 'Environment & Sustainability' },
    { id: 'advocacy-human-rights', label: 'Advocacy & Human Rights' },
    { id: 'other', label: 'Other' },
]

const ASSESSMENT_PROGRESS_FILTERS = [
    { key: 'coreArea1Status', label: 'Charity Legitimacy' },
    { key: 'coreArea2Status', label: 'Financial Accountability' },
    { key: 'coreArea3Status', label: 'Zakah Policy' },
    { key: 'coreArea4Status', label: 'Governance & Leadership (G&L)' },
] as const
type AssessmentProgressKey = typeof ASSESSMENT_PROGRESS_FILTERS[number]['key']
type AssessmentProgress = 'completed' | 'not-completed'

/** Which assignment-candidate list to pick "submitted by" team members from, per assessment area. */
const SUBMITTED_BY_AREA_OPTIONS = [
    { value: '1', label: 'Charity Legitimacy', candidatesKey: 'projectManager' } as const,
    { value: '2', label: 'Financial Accountability', candidatesKey: 'financeAssessor' } as const,
    { value: '3', label: 'Zakah Policy', candidatesKey: 'zakatAssessor' } as const,
    { value: '4', label: 'Governance & Leadership (G&L)', candidatesKey: 'projectManager' } as const,
]

type SortOptionId = 'most-recent' | 'oldest' | 'assigned-newest' | 'assigned-oldest' | 'highest-progress' | 'lowest-progress' | 'name-asc' | 'name-desc'

const SORT_OPTIONS: Array<{
    id: SortOptionId
    label: string
    description?: string
    sortBy: 'createdAt' | 'auditsCompleted' | 'firstAssignedAt' | 'name'
    order: 'ASC' | 'DESC'
}> = [
    { id: 'most-recent', label: 'Date Created: Newest First', sortBy: 'createdAt', order: 'DESC' },
    { id: 'oldest', label: 'Date Created: Oldest First', sortBy: 'createdAt', order: 'ASC' },
    { id: 'assigned-newest', label: 'Date Assigned: Newest First', sortBy: 'firstAssignedAt', order: 'DESC' },
    { id: 'assigned-oldest', label: 'Date Assigned: Oldest First', sortBy: 'firstAssignedAt', order: 'ASC' },
    { id: 'highest-progress', label: 'Highest progress', sortBy: 'auditsCompleted', order: 'DESC' },
    { id: 'lowest-progress', label: 'Lowest progress', sortBy: 'auditsCompleted', order: 'ASC' },
    { id: 'name-asc', label: 'Name: A to Z', sortBy: 'name', order: 'ASC' },
    { id: 'name-desc', label: 'Name: Z to A', sortBy: 'name', order: 'DESC' },
]

type CharitiesPageComponentProps = {
    assignmentCandidatesByRole?: AssignmentCandidatesByRole
}

type ProgressFilter = 'all' | NonNullable<ListCharitiesParams['progress']>

const ROWS_PER_PAGE_STORAGE_KEY = 'charities.rowsPerPage'
const DEFAULT_ROWS_PER_PAGE = 100

const getSavedRowsPerPage = () => {
    if (typeof window === 'undefined') return DEFAULT_ROWS_PER_PAGE
    const saved = Number(window.localStorage.getItem(ROWS_PER_PAGE_STORAGE_KEY))
    return ROWS_PER_PAGE_OPTIONS.includes(saved) ? saved : DEFAULT_ROWS_PER_PAGE
}

const CharitiesPageComponent: React.FC<CharitiesPageComponentProps> = ({ assignmentCandidatesByRole }) => {
    const router = useRouter()
    const searchParams = useSearchParams()
    // Deep-link support for dashboard cards (e.g. Home page "View charities to start →").
    // Read once on mount; the values then live entirely in local filter state.
    const [initialDeepLink] = useState(() => ({
        progress: (searchParams.get('progress') as ProgressFilter | null) || 'all',
        ids: (searchParams.get('ids') || '').split(',').map((s) => s.trim()).filter(Boolean),
    }))
    const [queryInput, setQueryInput] = useState('')
    const [view, setView] = useState<ViewsType>('tabular');
    const [openBulkEmailModal, setOpenBulkEmailModal] = useState(false)
    const [charities, setCharities] = useState<SingleCharityType[]>([])
    const [charitiesResultTotal, setCharitiesResultTotal] = useState(0)
    const [charitiesPage, setCharitiesPage] = useState(1)
    const [rowsPerPage, setRowsPerPage] = useState(getSavedRowsPerPage)
    const [isLoading, setIsLoading] = useState(true)
    const [isListUpdating, setIsListUpdating] = useState(false)
    const hasLoadedOnceRef = useRef(false)
    const charitiesRequestIdRef = useRef(0)
    const { isNavigating: isRouteNavigating } = useRouteLoader()
    usePageNavigationDismiss(isLoading)
    const [openDeletedModal, setOpenDeletedModal] = useState(false)
    const [deletedCharities, setDeletedCharities] = useState<SingleCharityType[]>([])
    const [isDeletedLoading, setIsDeletedLoading] = useState(false)
    const [restoringId, setRestoringId] = useState<string | null>(null)
    const [deletedSearchQuery, setDeletedSearchQuery] = useState('')

    // Admin-only "View as": preview exactly which charities a given assessor/PM/OM
    // sees on this page. Clicking through still uses the admin's own full access —
    // this only swaps which rows/list are fetched.
    const { isAdmin } = usePermissions()
    const [viewAsCandidates, setViewAsCandidates] = useState<ViewAsCandidate[]>([])
    const [viewAsUserId, setViewAsUserId] = useState('')

    useEffect(() => {
        if (!isAdmin) return
        listViewAsCandidatesAction().then((res) => {
            if (res.ok && Array.isArray(res.payload?.data?.data)) {
                setViewAsCandidates(res.payload.data.data)
            }
        })
    }, [isAdmin])

    const viewAsName = (candidate: ViewAsCandidate) =>
        `${candidate.firstName || ''} ${candidate.lastName || ''}`.trim() || candidate.email

    const activeViewAsCandidate = viewAsCandidates.find((c) => c.id === viewAsUserId) ?? null

    const [metrics, setMetrics] = useState<{
        totalCharities: number
        assignmentMetrics: { assigned: number; unassigned: number }
        progressMetrics: { completed: number; inProgress: number; notStarted: number }
    } | null>(null)
    const [metricsLoading, setMetricsLoading] = useState(true)

    const loadMetrics = useCallback(async () => {
        const res = await getDashboardMetricsAction()
        if (res.ok) setMetrics(res.payload?.data?.data ?? null)
        setMetricsLoading(false)
    }, [])

    useEffect(() => {
        loadMetrics()
    }, [loadMetrics])

    // "Your Progress" — this signed-in user's own assigned charities, same figures as
    // the daily progress digest email, surfaced here so it doesn't require checking email.
    const [mySummary, setMySummary] = useState<{
        totalCharities: number
        notStarted: number
        inProgress: number
        completed: number
        notStartedIds: string[]
        inProgressIds: string[]
        completedIds: string[]
    } | null>(null)
    const [mySummaryLoading, setMySummaryLoading] = useState(true)

    useEffect(() => {
        getMyAssignmentsSummaryAction().then((res) => {
            if (res.ok) setMySummary(res.payload?.data?.data ?? null)
            setMySummaryLoading(false)
        })
    }, [])

    // Which summary card is selected; the list only shows that card's charities.
    const [progressFilter, setProgressFilter] = useState<ProgressFilter>(initialDeepLink.progress)
    // Restricts the list to a specific pre-computed set of charity IDs — set via a
    // dashboard card link (e.g. Home page "Not Started" → these exact charities).
    const [idsFilter, setIdsFilter] = useState<string[]>(initialDeepLink.ids)
    // Which "Your Progress" card is selected, purely for the active/pressed styling —
    // the actual filtering is done via idsFilter above.
    const [activeMyBucket, setActiveMyBucket] = useState<'notStarted' | 'inProgress' | 'completed' | null>(null)

    // Filter states
    const [statusFilters, setStatusFilters] = useState<string[]>([])
    const [categoryFilters, setCategoryFilters] = useState<string[]>([])
    const [countryFilter, setCountryFilter] = useState<'united-kingdom' | 'united-states' | 'canada' | ''>('')
    const [zakatFilter, setZakatFilter] = useState<boolean | undefined>(undefined)
    const [islamicFilter, setIslamicFilter] = useState<boolean | undefined>(undefined)
    const [assessmentProgressFilters, setAssessmentProgressFilters] = useState<Partial<Record<AssessmentProgressKey, AssessmentProgress>>>({})
    const [teamMemberFilter, setTeamMemberFilter] = useState('')
    const [openFilterPopover, setOpenFilterPopover] = useState(false)

    // "Submitted by" search: pick an assessment area, then the team member(s)
    // whose submission on that area should match.
    const [submittedByCoreArea, setSubmittedByCoreArea] = useState<'' | '1' | '2' | '3' | '4'>('')
    const [submittedByUserIds, setSubmittedByUserIds] = useState<string[]>([])

    // Sort state — each option bundles a field + direction into one named choice.
    const [sortOption, setSortOption] = useState<SortOptionId>('most-recent')
    const { sortBy, order } = SORT_OPTIONS.find((o) => o.id === sortOption) ?? SORT_OPTIONS[0]

    const mapCharity = (c: any): SingleCharityType => ({
        id: c.id,
        charityTitle: c.name,
        logoUrl: c.logoUrl ?? null,
        charityOwnerName: c.submittedByName || [c.owner?.firstName, c.owner?.lastName].filter(Boolean).join(' ') || "-",
        charityDesc: c.description || "",
        members: mapCharityMembersFromAssignments(c.assignments),
        comments: c.commentsCount || 0,
        assessmentsCompleted: (c.reviews?.summary?.completed || 0) as any,
        status: c.status || 'unassigned',
        createdAt: c.createdAt ?? null,
        firstAssignedAt: c.firstAssignedAt ?? null,
        category: c.category ?? null,
        reassessmentCycle: c.reassessmentCycle ?? 0,
        overallScorePercent: c.overallScorePercent ?? null,
        overallScoreResult: c.overallScoreResult ?? null,
        finalRating: c.finalRating ?? null,
        finalRatingCaution: Boolean(c.finalRatingCaution),
        country: c.countryCode || c.country,
        website: c.countryCode === 'united-kingdom'
            ? (c.ukCharityCommissionUrl || c.charityCommissionWebsiteUrl)
            : c.countryCode === 'canada'
                ? (c.caCraUrl || c.charityCommissionWebsiteUrl)
                : (c.usIrsUrl || c.charityCommissionWebsiteUrl),
        isThisMuslimCharity: c.isIslamic,
        doTheyPayZakat: c.doesCharityGiveZakat,
        pendingEligibilitySource:
            c.pendingEligibilitySource ||
            c.pendingEligibility?.source ||
            c.eligibilityPendingSource ||
            c.eligibility?.pendingSource ||
            null,
        pendingEligibilityReason:
            c.pendingEligibilityReason ||
            c.pendingEligibility?.reason ||
            c.eligibilityPendingReason ||
            c.eligibility?.pendingReason ||
            null,
        eligibilityDecisionReason: c.eligibilityDecisionReason ?? null,
        pendingEligibilityDetectedAt:
            c.pendingEligibilityDetectedAt ||
            c.pendingEligibility?.detectedAt ||
            c.pendingEligibility?.createdAt ||
            null,
        totalDuration: c.startDate
            ? `${Math.max(1, Math.floor((Date.now() - new Date(c.startDate).getTime()) / (1000 * 60 * 60 * 24 * 365)))} years`
            : c.startYear
                ? `${Math.max(1, new Date().getFullYear() - Number(c.startYear))} years`
                : undefined,
        communication: c.communication ?? null,
        auditTimeline: c.auditTimeline ?? null,
        emailTracker: c.emailTracker ?? {
            email1Sent: Boolean(c.email1Sent),
            email1SentAt: c.email1SentAt ?? null,
            email2Sent: Boolean(c.email2Sent),
            email2SentAt: c.email2SentAt ?? null,
            email3Sent: Boolean(c.email3Sent),
            email3SentAt: c.email3SentAt ?? null,
            email4Sent: Boolean(c.email4Sent),
            email4SentAt: c.email4SentAt ?? null,
        },
    })

    const fetchCharities = async (search: string, filters: any = {}, page = 1) => {
        const requestId = ++charitiesRequestIdRef.current
        setIsLoading(charities.length === 0)
        setIsListUpdating(true)
        try {
            const params = {
                page,
                search,
                status: filters.status,
                categories: filters.categories,
                countryCode: filters.countryCode || undefined,
                doesCharityGiveZakat: filters.zakat,
                isIslamic: filters.islamic,
                ...filters.assessmentProgress,
                progress: progressFilter === 'all' ? undefined : progressFilter,
                sortBy: filters.sortBy,
                order: filters.order,
                submittedByCoreArea: submittedByCoreArea ? Number(submittedByCoreArea) as 1 | 2 | 3 | 4 : undefined,
                submittedByUserIds: submittedByUserIds.length ? submittedByUserIds : undefined,
                ids: idsFilter.length ? idsFilter : undefined,
                // The table is paginated by the API; 100 is the most it returns per request.
                limit: view === 'kanban' ? 100 : rowsPerPage,
            }
            const res = viewAsUserId
                ? await getCharitiesViewAsAction(viewAsUserId, params)
                : await listCharitiesAction(params)

            if (requestId !== charitiesRequestIdRef.current) return
            if (res.ok && res.payload?.data?.data?.charities) {
                // Map backend data to SingleCharityType
                const resultData = res.payload.data.data;
                const rawCharities = resultData.charities;
                const mapped: SingleCharityType[] = Array.isArray(rawCharities) ? rawCharities.map(mapCharity) : [];
                setCharities(mapped)
                setCharitiesResultTotal(Number(resultData.meta?.total ?? mapped.length))
            } else {
                toast.error(res.message || "Failed to fetch charities")
                setCharitiesResultTotal(0)
            }

        } catch (error) {
            if (requestId !== charitiesRequestIdRef.current) return
            console.error(error)
            toast.error("An error occurred while fetching charities")
            setCharitiesResultTotal(0)
        } finally {
            if (requestId === charitiesRequestIdRef.current) {
                setIsLoading(false)
                setIsListUpdating(false)
            }
        }
    }

    /**
     * "Select all N charities matching these filters" — not just the current
     * page. Reuses the exact same filters as the visible list, paging through
     * at the API's max page size until every matching charity is collected.
     */
    const fetchAllMatchingCharityIds = async (search: string, filters: any = {}): Promise<{ id: string; name: string }[]> => {
        const baseParams = {
            search,
            status: filters.status,
            categories: filters.categories,
            countryCode: filters.countryCode || undefined,
            doesCharityGiveZakat: filters.zakat,
            isIslamic: filters.islamic,
            ...filters.assessmentProgress,
            progress: progressFilter === 'all' ? undefined : progressFilter,
            sortBy: filters.sortBy,
            order: filters.order,
            submittedByCoreArea: submittedByCoreArea ? Number(submittedByCoreArea) as 1 | 2 | 3 | 4 : undefined,
            submittedByUserIds: submittedByUserIds.length ? submittedByUserIds : undefined,
            ids: idsFilter.length ? idsFilter : undefined,
            limit: 100,
        }
        const collected: { id: string; name: string }[] = []
        let page = 1
        // Hard cap so a runaway/unexpected total can't loop forever.
        const MAX_PAGES = 100
        while (page <= MAX_PAGES) {
            const res = viewAsUserId
                ? await getCharitiesViewAsAction(viewAsUserId, { ...baseParams, page })
                : await listCharitiesAction({ ...baseParams, page })
            if (!res.ok || !res.payload?.data?.data?.charities) {
                throw new Error(res.message || 'Failed to fetch all matching charities')
            }
            const resultData = res.payload.data.data
            const rawCharities: any[] = Array.isArray(resultData.charities) ? resultData.charities : []
            collected.push(...rawCharities.map((c) => ({ id: c.id, name: c.name })))
            const total = Number(resultData.meta?.total ?? collected.length)
            if (collected.length >= total || rawCharities.length === 0) break
            page += 1
        }
        return collected
    }

    const fetchDeletedCharities = async (search?: string) => {
        setIsDeletedLoading(true)
        try {
            const res = await listDeletedCharitiesAction({
                limit: 100,
                sortBy: 'updatedAt',
                order: 'DESC',
                search: search || undefined,
            })
            if (res.ok && res.payload?.data?.data?.charities) {
                const rawCharities = res.payload.data.data.charities
                const mapped: SingleCharityType[] = Array.isArray(rawCharities) ? rawCharities.map(mapCharity) : []
                setDeletedCharities(mapped)
            } else {
                toast.error(res.message || 'Failed to fetch deleted charities')
            }
        } catch (error) {
            console.error(error)
            toast.error('An error occurred while fetching deleted charities')
        } finally {
            setIsDeletedLoading(false)
        }
    }

    const deletedModalHasLoadedOnceRef = useRef(false)

    useEffect(() => {
        if (!openDeletedModal) {
            deletedModalHasLoadedOnceRef.current = false
            return
        }
        if (!deletedModalHasLoadedOnceRef.current) {
            deletedModalHasLoadedOnceRef.current = true
            fetchDeletedCharities(deletedSearchQuery)
            return
        }
        const handler = setTimeout(() => fetchDeletedCharities(deletedSearchQuery), 500)
        return () => clearTimeout(handler)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openDeletedModal, deletedSearchQuery])

    const handleRestoreCharity = async (id: string) => {
        if (restoringId) return
        setRestoringId(id)
        try {
            const res = await restoreCharityAction(id)
            if (res.ok) {
                toast.success('Charity restored successfully')
                await fetchDeletedCharities(deletedSearchQuery)
                loadMetrics()
                fetchCharities(queryInput, {
                    status: statusFilters,
                    categories: categoryFilters,
                    countryCode: countryFilter,
                    zakat: zakatFilter,
                    islamic: islamicFilter,
                    assessmentProgress: assessmentProgressFilters,
                    sortBy,
                    order,
                }, charitiesPage)
            } else {
                toast.error(res.message || 'Failed to restore charity')
            }
        } catch (error) {
            console.error(error)
            toast.error('An unexpected error occurred while restoring charity')
        } finally {
            setRestoringId(null)
        }
    }

    useEffect(() => {
        const loadCharities = () => fetchCharities(queryInput, {
            status: statusFilters,
            categories: categoryFilters,
            countryCode: countryFilter,
            zakat: zakatFilter,
            islamic: islamicFilter,
            assessmentProgress: assessmentProgressFilters,
            sortBy,
            order
        }, charitiesPage)

        if (!hasLoadedOnceRef.current) {
            hasLoadedOnceRef.current = true
            loadCharities()
            return
        }

        const handler = setTimeout(loadCharities, queryInput.trim() ? 300 : 100)
        return () => clearTimeout(handler)
    }, [queryInput, statusFilters, categoryFilters, countryFilter, zakatFilter, islamicFilter, assessmentProgressFilters, progressFilter, sortBy, order, charitiesPage, rowsPerPage, view, viewAsUserId, submittedByCoreArea, submittedByUserIds, idsFilter])

    useEffect(() => {
        setCharitiesPage(1)
    }, [queryInput, statusFilters, categoryFilters, countryFilter, zakatFilter, islamicFilter, assessmentProgressFilters, progressFilter, sortBy, order, viewAsUserId, submittedByCoreArea, submittedByUserIds, idsFilter])

    // Clicking the selected card again goes back to the full list.
    const getCardFilterProps = (filter: ProgressFilter) => ({
        active: progressFilter === filter,
        onClick: () => setProgressFilter(progressFilter === filter ? 'all' : filter),
    })

    // Same idea for the personal "Your Progress" cards, which filter by a specific
    // set of charity IDs (computed per-user) rather than the charity-level progress enum.
    const getMyCardFilterProps = (bucket: 'notStarted' | 'inProgress' | 'completed', ids: string[]) => ({
        active: activeMyBucket === bucket,
        onClick: () => {
            if (activeMyBucket === bucket) {
                setActiveMyBucket(null)
                setIdsFilter([])
            } else {
                setActiveMyBucket(bucket)
                setIdsFilter(ids)
            }
        },
    })

    const handleRowsPerPageChange = (nextRowsPerPage: number) => {
        setRowsPerPage(nextRowsPerPage)
        setCharitiesPage(1)
        window.localStorage.setItem(ROWS_PER_PAGE_STORAGE_KEY, String(nextRowsPerPage))
    }

    // Charity name search is server-side; assignment member search is applied to the
    // loaded assignment data so all assigned roles (PM, assessors, and users) match.
    const normalizedTeamMemberFilter = teamMemberFilter.trim().toLocaleLowerCase()
    const searchedRows = normalizedTeamMemberFilter
        ? charities.filter((charity) => charity.members.some((member) =>
            member.name.toLocaleLowerCase().includes(normalizedTeamMemberFilter),
        ))
        : charities

    const hasActiveFilters = Boolean(
        queryInput.trim() || statusFilters.length || categoryFilters.length || countryFilter ||
        zakatFilter !== undefined || islamicFilter !== undefined ||
        Object.keys(assessmentProgressFilters).length || normalizedTeamMemberFilter ||
        submittedByUserIds.length,
    )
    const matchingCharityCount = normalizedTeamMemberFilter ? searchedRows.length : charitiesResultTotal
    const selectedStatusLabels = statusFilters
        .map((status) => STATUS_KEYS.find((item) => item.id === status)?.label)
        .filter((label): label is string => Boolean(label))
    const filteredCountLabel = selectedStatusLabels.length === 1
        ? `${selectedStatusLabels[0]} charities`
        : selectedStatusLabels.length > 1
            ? 'charities matching selected statuses'
            : 'charities matching the selected filters'


    return (
        <div className="space-y-5 pb-6">
            {idsFilter.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D8E7FA] bg-[#F4F8FE] px-4 py-3 text-sm text-[#344054]">
                    <span>
                        Showing <span className="font-semibold tabular-nums text-[#185ABC]">{charitiesResultTotal}</span> charit{charitiesResultTotal === 1 ? 'y' : 'ies'} from your dashboard selection.
                    </span>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs font-semibold text-[#266DD3]"
                        onClick={() => {
                            setIdsFilter([])
                            setActiveMyBucket(null)
                            router.replace('/charities')
                        }}
                    >
                        <X className="mr-1 h-3 w-3" />
                        Clear
                    </Button>
                </div>
            ) : null}
            {hasActiveFilters ? (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#D8E7FA] bg-[#F4F8FE] px-4 py-3 text-sm text-[#344054]">
                    <span className="font-semibold tabular-nums text-[#185ABC]">
                        {isLoading ? 'Counting…' : matchingCharityCount.toLocaleString()}
                    </span>
                    <span>{isLoading ? 'charities matching your filters' : filteredCountLabel}</span>
                    {selectedStatusLabels.map((label) => (
                        <span key={label} className="rounded-full border border-[#D7E2F0] bg-white px-2.5 py-1 text-xs font-medium text-[#475467]">
                            {label}
                        </span>
                    ))}
                </div>
            ) : null}
            <div className="overflow-hidden rounded-3xl border border-[#D8E7FA] bg-gradient-to-br from-[#F4F8FE] via-white to-[#F0FBFF] p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)] sm:p-5">
                <div className="mb-3">
                    <h2 className="text-sm font-semibold text-[#101928]">Your Progress</h2>
                    <p className="text-xs text-[#667085]">
                        The charities assigned to you — same figures as your daily progress email, right here.
                    </p>
                </div>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <StatCard
                        title="Assigned to You"
                        value={mySummaryLoading ? '—' : mySummary?.totalCharities ?? 0}
                        subtitle="In your workspace"
                        icon={Users}
                        tone={STAT_TONES.total}
                    />
                    <StatCard
                        title="Not Started"
                        value={mySummaryLoading ? '—' : mySummary?.notStarted ?? 0}
                        subtitle="Awaiting your assessment"
                        icon={CircleDashed}
                        tone={STAT_TONES.notStarted}
                        {...getMyCardFilterProps('notStarted', mySummary?.notStartedIds ?? [])}
                    />
                    <StatCard
                        title="In Progress"
                        value={mySummaryLoading ? '—' : mySummary?.inProgress ?? 0}
                        subtitle="Pending completion"
                        icon={Clock}
                        tone={STAT_TONES.inProgress}
                        {...getMyCardFilterProps('inProgress', mySummary?.inProgressIds ?? [])}
                    />
                    <StatCard
                        title="Completed"
                        value={mySummaryLoading ? '—' : mySummary?.completed ?? 0}
                        subtitle="Submitted by you"
                        icon={CheckCircle}
                        tone={STAT_TONES.completed}
                        {...getMyCardFilterProps('completed', mySummary?.completedIds ?? [])}
                    />
                </div>
            </div>

            <h2 className="text-sm font-semibold text-[#101928]">Charities Overview</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <StatCard
                    title="Total Charities"
                    value={metricsLoading ? '—' : metrics?.totalCharities ?? 0}
                    subtitle="In your workspace"
                    icon={FileText}
                    tone={STAT_TONES.total}
                    {...getCardFilterProps('all')}
                />
                <StatCard
                    title="Assigned"
                    value={metricsLoading ? '—' : metrics?.assignmentMetrics?.assigned ?? 0}
                    subtitle={metricsLoading ? undefined : `${metrics?.assignmentMetrics?.unassigned ?? 0} unassigned`}
                    icon={Users}
                    tone={STAT_TONES.assigned}
                    {...getCardFilterProps('assigned')}
                />
                <StatCard
                    title="Not Started"
                    value={metricsLoading ? '—' : metrics?.progressMetrics?.notStarted ?? 0}
                    subtitle="No assessment started"
                    icon={CircleDashed}
                    tone={STAT_TONES.notStarted}
                    {...getCardFilterProps('not_started')}
                />
                <StatCard
                    title="In Progress"
                    value={metricsLoading ? '—' : metrics?.progressMetrics?.inProgress ?? 0}
                    subtitle="Active assessments"
                    icon={Clock}
                    tone={STAT_TONES.inProgress}
                    {...getCardFilterProps('in_progress')}
                />
                <StatCard
                    title="Completed"
                    value={metricsLoading ? '—' : metrics?.progressMetrics?.completed ?? 0}
                    subtitle="Finished assessments"
                    icon={CheckCircle}
                    tone={STAT_TONES.completed}
                    {...getCardFilterProps('completed')}
                />
            </div>

            <section className="overflow-hidden rounded-3xl border border-[#E8EEF5] bg-white shadow-[0_18px_50px_rgba(15,23,42,0.045)]">
                <div className="flex flex-col gap-4 border-b border-[#E8EEF5] bg-gradient-to-br from-[#F8FBFF] via-white to-[#F4FBFD] p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex w-full flex-col gap-3 md:flex-row md:items-center">
                        <Popover open={openFilterPopover} onOpenChange={setOpenFilterPopover}>
                            <PopoverTrigger asChild>
                                <Button
                                    size="icon"
                                    variant="outline"
                                    className="h-11 w-11 shrink-0 rounded-xl border-[#DDE7F3] bg-white text-[#344054] shadow-sm hover:bg-[#F3F6FB]"
                                >
                                    <FilterIcon />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent align="start" className="w-[90vw] rounded-2xl border-[#E8EEF5] p-0 shadow-[0_18px_50px_rgba(15,23,42,0.12)] sm:w-[320px] max-h-[80vh] overflow-y-auto">
                                <div className="border-b border-[#E8EEF5] bg-gradient-to-br from-[#F8FBFF] to-white px-4 py-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-semibold text-[#101928]">Filters</span>
                                        <Button variant="ghost" size="sm" className="h-auto p-0 text-[#266DD3] hover:text-[#1D5BB8]" onClick={() => {
                                            setStatusFilters([])
                                            setCategoryFilters([])
                                            setCountryFilter('')
                                            setZakatFilter(undefined)
                                            setIslamicFilter(undefined)
                                            setAssessmentProgressFilters({})
                                            setTeamMemberFilter('')
                                            setSubmittedByCoreArea('')
                                            setSubmittedByUserIds([])
                                        }}>Clear all</Button>
                                    </div>
                                </div>
                                <div className="flex flex-col gap-4 p-4">
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="charity-team-member-filter" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">Assigned team member</Label>
                                    <Input
                                        id="charity-team-member-filter"
                                        value={teamMemberFilter}
                                        onChange={(event) => setTeamMemberFilter(event.target.value)}
                                        placeholder="Search by team member name..."
                                        className="h-10 rounded-xl border-[#E4E7EC] bg-white text-sm"
                                    />
                                </div>
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="charity-country-filter" className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">Country</Label>
                                    <Select
                                        value={countryFilter || 'all'}
                                        onValueChange={(value) => setCountryFilter(value === 'all' ? '' : value as typeof countryFilter)}
                                    >
                                        <SelectTrigger id="charity-country-filter" className="h-10 rounded-xl border-[#E4E7EC] bg-white text-sm">
                                            <SelectValue placeholder="All countries" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All countries</SelectItem>
                                            <SelectItem value="united-kingdom">United Kingdom (UK)</SelectItem>
                                            <SelectItem value="united-states">United States (US)</SelectItem>
                                            <SelectItem value="canada">Canada</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">Eligibility</span>
                                    <div className="flex items-center justify-between rounded-xl border border-[#EEF2F6] bg-[#FBFCFE] px-3 py-2">
                                        <Label htmlFor="islamic-filter" className="text-sm font-medium text-[#344054]">Is Islamic Charity</Label>
                                        <Switch
                                            id="islamic-filter"
                                            checked={islamicFilter === true}
                                            onCheckedChange={(checked) => setIslamicFilter(checked ? true : undefined)}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between rounded-xl border border-[#EEF2F6] bg-[#FBFCFE] px-3 py-2">
                                        <Label htmlFor="zakat-filter" className="text-sm font-medium text-[#344054]">Gives Zakat</Label>
                                        <Switch
                                            id="zakat-filter"
                                            checked={zakatFilter === true}
                                            onCheckedChange={(checked) => setZakatFilter(checked ? true : undefined)}
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]"><ColumnHeadingHelp description={CHARITY_WORKFLOW_STATUS_TOOLTIP}>Charity Workflow Status</ColumnHeadingHelp></span>
                                    {STATUS_KEYS.map((s) => (
                                        <div key={s.id} className="flex items-center justify-between rounded-xl border border-[#EEF2F6] bg-[#FBFCFE] px-3 py-2">
                                            <Label htmlFor={`status-${s.id}`} className="text-sm font-medium text-[#344054]">{s.label}</Label>
                                            <Switch
                                                id={`status-${s.id}`}
                                                checked={statusFilters.includes(s.id)}
                                                onCheckedChange={(checked) => {
                                                    setStatusFilters(prev => checked ? [...prev, s.id] : prev.filter(x => x !== s.id))
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-col gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]"><ColumnHeadingHelp description={ASSESSMENT_STATUS_TOOLTIP}>Assessment Status</ColumnHeadingHelp></span>
                                    {ASSESSMENT_PROGRESS_FILTERS.map(({ key, label }) => (
                                        <div key={key} className="flex items-center justify-between gap-3 rounded-xl border border-[#EEF2F6] bg-[#FBFCFE] px-3 py-2">
                                            <Label htmlFor={`assessment-${key}`} className="text-sm font-medium text-[#344054]">{label}</Label>
                                            <Select
                                                value={assessmentProgressFilters[key] ?? 'all'}
                                                onValueChange={(value) => setAssessmentProgressFilters((previous) => {
                                                    const next = { ...previous }
                                                    if (value === 'all') delete next[key]
                                                    else next[key] = value as AssessmentProgress
                                                    return next
                                                })}
                                            >
                                                <SelectTrigger id={`assessment-${key}`} className="h-9 w-[138px] shrink-0 rounded-lg bg-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All</SelectItem>
                                                    <SelectItem value="completed">Completed</SelectItem>
                                                    <SelectItem value="not-completed">Not completed</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-col gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">Submitted by</span>
                                    <Select
                                        value={submittedByCoreArea || 'all'}
                                        onValueChange={(value) => {
                                            setSubmittedByCoreArea(value === 'all' ? '' : (value as '1' | '2' | '3' | '4'))
                                            setSubmittedByUserIds([])
                                        }}
                                    >
                                        <SelectTrigger className="h-9 w-full rounded-lg bg-white">
                                            <SelectValue placeholder="Assessment area" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Any area</SelectItem>
                                            {SUBMITTED_BY_AREA_OPTIONS.map((o) => (
                                                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {submittedByCoreArea ? (
                                        (() => {
                                            const areaOption = SUBMITTED_BY_AREA_OPTIONS.find((o) => o.value === submittedByCoreArea)
                                            const candidates = areaOption ? (assignmentCandidatesByRole?.[areaOption.candidatesKey] ?? []) : []
                                            if (candidates.length === 0) {
                                                return <p className="text-xs text-[#98A2B3]">No team members found for this area.</p>
                                            }
                                            return candidates.map((member) => (
                                                <div key={member.id} className="flex items-center justify-between rounded-xl border border-[#EEF2F6] bg-[#FBFCFE] px-3 py-2">
                                                    <Label htmlFor={`submitted-by-${member.id}`} className="text-sm font-medium text-[#344054]">{member.name}</Label>
                                                    <Switch
                                                        id={`submitted-by-${member.id}`}
                                                        checked={submittedByUserIds.includes(member.id)}
                                                        onCheckedChange={(checked) => {
                                                            setSubmittedByUserIds((prev) => checked ? [...prev, member.id] : prev.filter((id) => id !== member.id))
                                                        }}
                                                    />
                                                </div>
                                            ))
                                        })()
                                    ) : null}
                                </div>

                                <div className="flex flex-col gap-2">
                                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">Category</span>
                                    {CATEGORY_KEYS.map((c) => (
                                        <div key={c.id} className="flex items-center justify-between rounded-xl border border-[#EEF2F6] bg-[#FBFCFE] px-3 py-2">
                                            <Label htmlFor={`cat-${c.id}`} className="text-sm font-medium text-[#344054]">{c.label}</Label>
                                            <Switch
                                                id={`cat-${c.id}`}
                                                checked={categoryFilters.includes(c.id)}
                                                onCheckedChange={(checked) => {
                                                    setCategoryFilters(prev => checked ? [...prev, c.id] : prev.filter(x => x !== c.id))
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>
                                </div>
                            </PopoverContent>
                        </Popover>
                        <ControlledSearchBarComponent setQuery={(query: string) => {
                            setQueryInput(query)
                        }}
                            query={queryInput}
                            placeholder="Search charities by name..."
                            className="h-11 rounded-xl border-[#DDE7F3] bg-[#F8FAFC]"
                        />
                        <div className="flex items-center gap-2 md:ml-auto">
                            <Select value={sortOption} onValueChange={(v: SortOptionId) => setSortOption(v)}>
                                <SelectTrigger className="h-11 w-[230px] rounded-xl border-[#DDE7F3] bg-white">
                                    <SelectValue placeholder="Sort by" />
                                </SelectTrigger>
                                <SelectContent>
                                    {SORT_OPTIONS.map((option) => (
                                        <SelectItem key={option.id} value={option.id}>
                                            <div className="flex flex-col">
                                                <span>{option.label}</span>
                                                {option.description ? (
                                                    <span className="text-xs text-[#98A2B3]">{option.description}</span>
                                                ) : null}
                                            </div>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 p-4">
                    <Can anyOf={[PERMISSIONS.CREATE_CHARITY]}>
                        <LinkComponent to="/create-charity">
                            <Button variant={"primary"} className="flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-[#266DD3] to-[#3B82E8] px-5 shadow-[0_10px_24px_rgba(38,109,211,0.24)]">
                                <AddIcon />
                                Create New Charity
                            </Button>
                        </LinkComponent>
                    </Can>
                    <Can anyOf={[PERMISSIONS.SEND_EMAIL_CHARITY_OWNER]}>
                        <Button
                            variant={"primary"}
                            className="h-11 rounded-xl bg-gradient-to-r from-[#266DD3] to-[#3B82E8] px-5 shadow-[0_10px_24px_rgba(38,109,211,0.24)]"
                            onClick={() => setOpenBulkEmailModal(true)}
                        >
                            <EmailIcon />
                            Send Bulk Email
                        </Button>
                    </Can>
                    <Can anyOf={[PERMISSIONS.DELETE_CHARITY]}>
                        <Button
                            variant="outline"
                            className="h-11 rounded-xl border-[#DDE7F3] bg-white text-[#344054] hover:bg-[#F3F6FB]"
                            onClick={() => {
                                setDeletedSearchQuery('')
                                setOpenDeletedModal(true)
                            }}
                        >
                            Deleted Charities
                        </Button>
                    </Can>
                    {isAdmin ? (
                        <Select
                            value={viewAsUserId || 'none'}
                            onValueChange={(value) => setViewAsUserId(value === 'none' ? '' : value)}
                        >
                            <SelectTrigger className="h-11 w-[220px] rounded-xl border-[#DDE7F3] bg-white text-sm">
                                <Eye className="mr-1 h-4 w-4 text-[#667085]" />
                                <SelectValue placeholder="View as..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">View as myself</SelectItem>
                                {viewAsCandidates.map((candidate) => (
                                    <SelectItem key={candidate.id} value={candidate.id}>
                                        {viewAsName(candidate)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    ) : null}
                    <div className="ml-auto">
                        <KanbanTabularToggle view={view} setView={setView} />
                    </div>
                </div>
                {activeViewAsCandidate ? (
                    <div className="mx-4 mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#D9E8FB] bg-[#F4F8FE] px-4 py-2.5 text-sm text-[#344054]">
                        <span className="flex items-center gap-2">
                            <Eye className="h-4 w-4 text-[#266DD3]" />
                            Viewing the charities list exactly as{' '}
                            <strong>{viewAsName(activeViewAsCandidate)}</strong> ({activeViewAsCandidate.roles.join(', ')}) sees it.
                            Clicking a charity still uses your own access.
                        </span>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-8 gap-1 rounded-lg border-[#D9E8FB] bg-white"
                            onClick={() => setViewAsUserId('')}
                        >
                            <X className="h-3.5 w-3.5" />
                            Exit preview
                        </Button>
                    </div>
                ) : null}
            </section>
            <div>
                {isLoading && !isRouteNavigating ? (
                    <CharitiesPageLoader />
                ) : !isLoading ? (
                    <div aria-busy={isListUpdating} className={isListUpdating ? 'opacity-50 transition-opacity' : 'transition-opacity'}>
                        {view === "kanban" ? (
                            <KanbanView charities={searchedRows} projectManagers={assignmentCandidatesByRole?.projectManager ?? []} />
                        ) : null}
                        {view === "tabular" ? <TabularView
                            charities={searchedRows}
                            page={charitiesPage}
                            totalCount={charitiesResultTotal}
                            onPageChange={setCharitiesPage}
                            rowsPerPage={rowsPerPage}
                            onRowsPerPageChange={handleRowsPerPageChange}
                            assignmentCandidatesByRole={assignmentCandidatesByRole}
                            onRefresh={() => {
                                loadMetrics()
                                fetchCharities(queryInput, { status: statusFilters.length ? statusFilters : undefined, categories: categoryFilters.length ? categoryFilters : undefined, countryCode: countryFilter, zakat: zakatFilter, islamic: islamicFilter, assessmentProgress: assessmentProgressFilters, sortBy, order }, charitiesPage)
                            }}
                            onSelectAllMatching={() => fetchAllMatchingCharityIds(queryInput, { status: statusFilters.length ? statusFilters : undefined, categories: categoryFilters.length ? categoryFilters : undefined, countryCode: countryFilter, zakat: zakatFilter, islamic: islamicFilter, assessmentProgress: assessmentProgressFilters, sortBy, order })}
                        /> : null}
                    </div>
                ) : null}
            </div>
            <Can anyOf={[PERMISSIONS.SEND_EMAIL_CHARITY_OWNER]}>
                <ModelComponentWithExternalControl
                    dialogContentClassName='max-w-[90vw] md:min-w-[800px] max-h-[90vh] overflow-y-auto'
                    open={openBulkEmailModal}
                    onOpenChange={setOpenBulkEmailModal}
                    title='Send Bulk Email'
                    description='Email will be sent to the charities visible in your current view.'
                >
                    <BulkEmailModal
                        charities={charities.map((charity) => {
                            const { members, charityDesc, ...rest } = charity;
                            void members;
                            void charityDesc;
                            return rest;
                        })}
                        onClose={() => setOpenBulkEmailModal(false)}
                    />
                </ModelComponentWithExternalControl>
            </Can>
            <Can anyOf={[PERMISSIONS.DELETE_CHARITY]}>
                <ModelComponentWithExternalControl
                    dialogContentClassName='max-w-[90vw] md:min-w-[720px] max-h-[90vh] overflow-y-auto'
                    open={openDeletedModal}
                    onOpenChange={setOpenDeletedModal}
                    title='Deleted Charities'
                    description='Restore charities that were previously deleted.'
                >
                    <div className="flex flex-col gap-3">
                        <ControlledSearchBarComponent
                            setQuery={setDeletedSearchQuery}
                            query={deletedSearchQuery}
                            placeholder="Search deleted charities by name..."
                            className="h-11 rounded-xl border-[#DDE7F3] bg-[#F8FAFC]"
                        />
                        {isDeletedLoading ? (
                            <div className="text-sm text-[#667085]">Loading deleted charities...</div>
                        ) : deletedCharities.length === 0 ? (
                            <div className="text-sm text-[#667085]">
                                {deletedSearchQuery.trim() ? `No deleted charities match "${deletedSearchQuery.trim()}".` : 'No deleted charities found.'}
                            </div>
                        ) : (
                            deletedCharities.map((charity) => (
                                <div key={charity.id} className="flex flex-col gap-2 rounded-lg border border-[#E7EEF8] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-sm font-semibold text-[#101928]">{charity.charityTitle}</span>
                                        <span className="text-xs text-[#667085]">Created by {charity.charityOwnerName || '-'}</span>
                                    </div>
                                    <Button
                                        variant="primary"
                                        onClick={() => handleRestoreCharity(charity.id)}
                                        loading={restoringId === charity.id}
                                        disabled={restoringId === charity.id}
                                    >
                                        Restore
                                    </Button>
                                </div>
                            ))
                        )}
                        <div className="flex justify-end">
                            <Button variant="outline" onClick={() => setOpenDeletedModal(false)}>
                                Close
                            </Button>
                        </div>
                    </div>
                </ModelComponentWithExternalControl>
            </Can>

        </div>
    )
}

export default CharitiesPageComponent
