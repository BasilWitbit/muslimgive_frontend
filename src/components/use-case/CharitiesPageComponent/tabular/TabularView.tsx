"use client"

import React, { FC } from 'react'
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import { Mail, ExternalLink, ChevronLeft, ChevronRight, Trash2, ChevronDown, Loader2, History, UserPlus } from 'lucide-react'
import CopyCharityLinkButton from '@/components/common/CopyCharityLinkButton'
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from '@/components/ui/select'
import { CountryEnum } from '../kanban/KanbanView'
import type { AssignmentCandidatesByRole, AssignableCharityRole, SingleCharityType } from '../kanban/KanbanView'
import Can from '@/components/common/Can'
import { PERMISSIONS } from '@/lib/permissions-config'
import ConfirmActionModal from '@/components/common/ConfirmActionModal'
import { assignRolesToCharityAction, deleteCharityAction, getCharityAction, sendBulkEmailReportAction } from '@/app/actions/charities'
import ModelComponentWithExternalControl from '@/components/common/ModelComponent/ModelComponentWithExternalControl'
import AssignProjectManager from '@/components/use-case/SingleCharityPageComponent/models/AssignProjectManager'
import BulkAssignModal from '../BulkAssignModal'
import BulkEmailTrackerModal from '../BulkEmailTrackerModal'
import { ASSIGN_ROLE_MODAL_CONFIG } from '../assign-role-config'
import { toast } from 'sonner'
import { useRouter, useSearchParams } from 'next/navigation'
import { usePermissions } from '@/components/common/permissions-provider'
import RatingBandBadge from '@/components/common/RatingBandBadge'
import StatusPill from '@/components/common/StatusPill'
import { CHARITY_STATUS_COLORS } from '@/lib/chip-styles'
import { computeCoreArea1RatingBandFromReview, computeRatingBand, RatingBand } from '@/lib/audit-scoring'
import {
    AUDIT_AREA_LABELS,
    AUDIT_DISPLAY_MAX,
    computeCoreArea2RatingBandFromReview,
    formatAuditScore,
    getAreaDisplayScore,
    getOverallDisplayScore,
    getZakatDisplayScores,
    type AuditCoreAreaKey,
} from '@/lib/audit-score-display'
import CharityTeamPopover from './CharityTeamPopover'
import EmailTrackerPopover from './EmailTrackerPopover'
import { CHARITY_ROLE_ALIASES, formatAssignmentLabel, getMembersForRole } from '@/lib/assignment-candidates'
import { useCharityNavigation } from '@/hooks/use-charity-navigation'
import { cn } from '@/lib/utils'
import ColumnHeadingHelp from '@/components/common/ColumnHeadingHelp'
import {
    ASSESSMENT_STATUS_LABELS,
    CHARITY_WORKFLOW_STATUS,
    EMAIL_SEQUENCE_STATUS,
    TABLE_COLUMN_HELP,
} from '@/lib/status-labels'

type AssignRoleState = {
    charityId: string
    role: AssignableCharityRole
    members: SingleCharityType['members']
} | null


export const ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100]

type Props = {
    charities: SingleCharityType[]
    page: number
    totalCount: number
    onPageChange: (page: number) => void
    rowsPerPage: number
    onRowsPerPageChange: (rowsPerPage: number) => void
    onRefresh?: () => void
    assignmentCandidatesByRole?: AssignmentCandidatesByRole
    /** Fetches every charity id+name matching the current filters (not just this page), for "Select all". */
    onSelectAllMatching?: () => Promise<{ id: string; name: string }[]>
}

/* ── Audit score types ── */
type CoreAreaReview = {
    status: string
    score: number | null
    totalScore: number
    result: 'pass' | 'fail' | null
    mandatoryResult?: 'pass' | 'fail' | null
    ratingBand?: string | null
    weightedScore?: number | null
    weightageScore?: number | null
    submittedBy?: string | null
}

type CharityReviews = {
    eligibility: string
    core1: CoreAreaReview
    // Financial (core2) and Zakah (core3) assessment info is siloed to that
    // area's assessors — the backend returns null here for everyone else.
    core2: CoreAreaReview | null
    core3: CoreAreaReview | null
    core4: CoreAreaReview
    summary: { completed: number; total: number }
}

/** Maps a core area to the assessor role whose assignment/"assigned to" info it shows. */
const CORE_AREA_ASSESSOR_ROLE: Partial<Record<AuditCoreAreaKey, AssignableCharityRole>> = {
    core2: 'finance-assessor',
    core3: 'zakat-assessor',
}

const CORE_AREA_META: Record<AuditCoreAreaKey, { label: string; color: string; displayMax: number }> = {
    core1: { label: AUDIT_AREA_LABELS.core1, color: '#3B82F6', displayMax: AUDIT_DISPLAY_MAX.core1 },
    core2: { label: AUDIT_AREA_LABELS.core2, color: '#8B5CF6', displayMax: AUDIT_DISPLAY_MAX.core2 },
    core3: { label: AUDIT_AREA_LABELS.core3, color: '#10B981', displayMax: AUDIT_DISPLAY_MAX.core3Assessment },
    core4: { label: AUDIT_AREA_LABELS.core4, color: '#F59E0B', displayMax: AUDIT_DISPLAY_MAX.core4 },
}

const coreAreaStatusMeta: Record<string, { label: string; bg: string; text: string; border: string }> = {
    pending: { label: ASSESSMENT_STATUS_LABELS.pending, bg: '#FFF7ED', text: '#C2410C', border: '#FDBA74' },
    in_progress: { label: 'In Progress', bg: '#EFF6FF', text: '#1D4ED8', border: '#93C5FD' },
    draft: { label: ASSESSMENT_STATUS_LABELS.draft, bg: '#F3F4F6', text: '#4B5563', border: '#D1D5DB' },
    submitted: { label: ASSESSMENT_STATUS_LABELS.submitted, bg: '#ECFDF5', text: '#047857', border: '#6EE7B7' },
    completed: { label: ASSESSMENT_STATUS_LABELS.completed, bg: '#ECFDF5', text: '#047857', border: '#6EE7B7' },
}

function getCoreAreaStatusMeta(status?: string | null) {
    const key = (status || 'pending').toLowerCase()
    return coreAreaStatusMeta[key] || {
        label: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        bg: '#F3F4F6',
        text: '#4B5563',
        border: '#D1D5DB',
    }
}

/* ── Email status badge colors ── */
const emailStatusMeta: Record<string, { label: string; color: string }> = {
    sent: { label: 'Sent', color: '#3B82F6' },
    delivered: { label: 'Delivered', color: '#10B981' },
    failed: { label: 'Failed', color: '#EF4444' },
    pending: { label: 'Pending', color: '#F59E0B' },
    received: { label: 'Received', color: '#8B5CF6' },
}

function formatDate(dateStr?: string | null): string {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return '-'
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatCountry(country?: string | null): string {
    if (!country) return ''
    const normalized = country.trim().toLowerCase().replace(/[ _]+/g, '-')
    const aliases: Record<string, keyof typeof CountryEnum> = {
        uk: 'united-kingdom',
        gb: 'united-kingdom',
        'united-kingdom': 'united-kingdom',
        us: 'united-states',
        usa: 'united-states',
        'united-states': 'united-states',
        ca: 'canada',
        canada: 'canada',
    }
    const key = aliases[normalized]
    if (key) return CountryEnum[key]
    return country.split(/[-_ ]+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}

/* ── Charity status labels ── */
const statusMeta: Record<string, { title: string }> = {
    'pending-eligibility': { title: CHARITY_WORKFLOW_STATUS['pending-eligibility'].label },
    'unassigned': { title: CHARITY_WORKFLOW_STATUS.unassigned.label },
    'open-to-review': { title: CHARITY_WORKFLOW_STATUS['open-to-review'].label },
    'pending-admin-review': { title: CHARITY_WORKFLOW_STATUS['pending-admin-review'].label },
    'approved': { title: CHARITY_WORKFLOW_STATUS.approved.label },
    'ineligible': { title: CHARITY_WORKFLOW_STATUS.ineligible.label },
}

function parseMonths(totalDuration?: string) {
    if (!totalDuration) return undefined
    const s = totalDuration.toLowerCase()
    const numMatch = s.match(/(\d+(?:\.\d+)?)/)
    if (!numMatch) return undefined
    const num = Number(numMatch[1])
    if (s.includes('year')) return num * 12
    return num // assume months
}

const TabularView: FC<Props> = ({ charities, page, totalCount, onPageChange, rowsPerPage, onRowsPerPageChange, onRefresh, assignmentCandidatesByRole, onSelectAllMatching }) => {
    const assignmentCandidates = assignmentCandidatesByRole ?? {
        projectManager: [],
        financeAssessor: [],
        zakatAssessor: [],
        readOnly: [],
    }
    const searchParams = useSearchParams()
    const focusCharityId = searchParams.get('focusCharity')
    const focusAppliedRef = React.useRef<string | null>(null)
    const focusScrollPendingRef = React.useRef<string | null>(null)

    // Delete states
    const [showDeleteModal, setShowDeleteModal] = React.useState<string | null>(null)
    const [isDeleting, setIsDeleting] = React.useState(false)
    // Names are kept with the ids because a selection can include charities from other pages.
    const [selectedCharities, setSelectedCharities] = React.useState<{ id: string; name: string }[]>([])
    const selectedCharityIds = selectedCharities.map((charity) => charity.id)
    const [isSelectingAllMatching, setIsSelectingAllMatching] = React.useState(false)
    const [showBulkDeleteModal, setShowBulkDeleteModal] = React.useState(false)
    const [isDeletingBulk, setIsDeletingBulk] = React.useState(false)

    // Assign role states
    const [assignRoleState, setAssignRoleState] = React.useState<AssignRoleState>(null)
    const [isAssigningRole, setIsAssigningRole] = React.useState(false)

    // Bulk assign state
    const [showBulkAssignModal, setShowBulkAssignModal] = React.useState(false)
    const [showBulkEmailTrackerModal, setShowBulkEmailTrackerModal] = React.useState(false)

    // Expandable row states
    const [expandedId, setExpandedId] = React.useState<string | null>(null)
    const [reviewsCache, setReviewsCache] = React.useState<Record<string, CharityReviews | null>>({})
    const [loadingId, setLoadingId] = React.useState<string | null>(null)

    // Email sending state
    const [sendingEmailId, setSendingEmailId] = React.useState<string | null>(null)

    const router = useRouter()
    const { navigateToCharity, navigateToCharitySection, navigateToAssessments } = useCharityNavigation()
    const { isAllowed, me } = usePermissions()
    const canViewCharityOverview = isAllowed({ anyOf: [PERMISSIONS.VIEW_CHARITY_OVERVIEW, PERMISSIONS.AUDIT_CHARITY_SUMMARY_VIEW, PERMISSIONS.AUDIT_CHARITY_VIEW] })

    React.useEffect(() => {
        if (!focusCharityId || focusAppliedRef.current === focusCharityId || charities.length === 0) return
        const charityIndex = charities.findIndex((charity) => charity.id === focusCharityId)
        if (charityIndex < 0) return
        focusAppliedRef.current = focusCharityId
        onPageChange(Math.floor(charityIndex / rowsPerPage) + 1)
        setExpandedId(focusCharityId)
        focusScrollPendingRef.current = focusCharityId
        setLoadingId(focusCharityId)
        getCharityAction(focusCharityId)
            .then((res) => {
                if (res.ok && res.payload?.data?.data) {
                    setReviewsCache((current) => ({ ...current, [focusCharityId]: res.payload?.data?.data?.reviews || null }))
                } else {
                    setReviewsCache((current) => ({ ...current, [focusCharityId]: null }))
                }
            })
            .catch(() => setReviewsCache((current) => ({ ...current, [focusCharityId]: null })))
            .finally(() => setLoadingId(null))
    }, [charities, focusCharityId, rowsPerPage, onPageChange])

    React.useEffect(() => {
        const charityId = focusScrollPendingRef.current
        if (!charityId || expandedId !== charityId) return
        const frame = window.requestAnimationFrame(() => {
            (document.getElementById(`charity-info-${charityId}`) ?? document.getElementById(`charity-${charityId}`))
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            focusScrollPendingRef.current = null
        })
        return () => window.cancelAnimationFrame(frame)
    }, [page, expandedId, rowsPerPage, charities])
    const currentUserRoles = me?.roles?.map((r: any) => r.slug || r) || []
    const canDeleteCharity = isAllowed({ anyOf: [PERMISSIONS.DELETE_CHARITY] }) || currentUserRoles.includes('operation-manager')
    const canAssignPM = isAllowed({ anyOf: [PERMISSIONS.ASSIGN_PM_CHARITY] }) || currentUserRoles.includes('operation-manager')
    const canAssignAssessor = isAllowed({ anyOf: [PERMISSIONS.CHARITY_MANAGE] })
        || currentUserRoles.includes('operation-manager')
    const canBulkAssign = canAssignAssessor || canAssignPM
    const canBulkSelect = canDeleteCharity || canBulkAssign
    const isFinanceAssessor = currentUserRoles.some((r: string) => CHARITY_ROLE_ALIASES['finance-assessor'].includes(r))
    const isZakatAssessor = currentUserRoles.some((r: string) => CHARITY_ROLE_ALIASES['zakat-assessor'].includes(r))

    const openAssignRoleModal = (charityId: string, role: AssignableCharityRole, members: SingleCharityType['members']) => {
        setAssignRoleState({ charityId, role, members })
    }

    const handleAssignRole = async (userIds: string[]) => {
        if (!assignRoleState) return
        setIsAssigningRole(true)
        try {
            const existingMembers = getMembersForRole(assignRoleState.members, assignRoleState.role)
            const existingUserIds = new Set(existingMembers.map((member) => member.id))
            const selectedUserIds = new Set(userIds)
            const removalsByUser = new Map<string, Set<string>>()
            for (const member of existingMembers) {
                if (selectedUserIds.has(member.id)) continue
                const roles = removalsByUser.get(member.id) ?? new Set<string>()
                roles.add(member.role)
                removalsByUser.set(member.id, roles)
            }
            const assignments = [
                ...userIds.filter((userId) => !existingUserIds.has(userId)).map((userId) => ({ userId, add: [assignRoleState.role] })),
                ...Array.from(removalsByUser, ([userId, roles]) => ({ userId, remove: Array.from(roles) })),
            ]
            if (assignments.length === 0) {
                setAssignRoleState(null)
                return
            }
            const res = await assignRolesToCharityAction(assignRoleState.charityId, assignments)
            if (res.ok) {
                toast.success(ASSIGN_ROLE_MODAL_CONFIG[assignRoleState.role].successLabel)
                setAssignRoleState(null)
                onRefresh?.()
            } else {
                toast.error(res.message || 'Failed to assign role')
            }
        } catch (error) {
            console.error(error)
            toast.error('An unexpected error occurred')
        } finally {
            setIsAssigningRole(false)
        }
    }

    const handleDeleteCharity = async () => {
        if (!showDeleteModal) return;
        setIsDeleting(true)
        try {
            const res = await deleteCharityAction(showDeleteModal)
            if (res.ok) {
                toast.success("Charity deleted successfully")
                setShowDeleteModal(null)
                router.refresh()
                window.location.reload()
            } else {
                toast.error(res.message || "Failed to delete charity")
            }
        } catch (error) {
            console.error(error)
            toast.error("An unexpected error occurred while deleting")
        } finally {
            setIsDeleting(false)
        }
    }

    const handleBulkDeleteCharities = async () => {
        if (selectedCharityIds.length === 0) return
        setIsDeletingBulk(true)
        const deletedIds: string[] = []
        const failedIds: string[] = []

        try {
            for (const charityId of selectedCharityIds) {
                try {
                    const res = await deleteCharityAction(charityId)
                    if (res.ok) deletedIds.push(charityId)
                    else failedIds.push(charityId)
                } catch {
                    failedIds.push(charityId)
                }
            }

            setSelectedCharities((current) => current.filter((charity) => failedIds.includes(charity.id)))
            setShowBulkDeleteModal(false)
            if (deletedIds.length > 0) {
                toast.success(`${deletedIds.length} ${deletedIds.length === 1 ? 'charity' : 'charities'} deleted`)
                onRefresh?.()
                router.refresh()
            }
            if (failedIds.length > 0) {
                toast.error(`${failedIds.length} ${failedIds.length === 1 ? 'charity' : 'charities'} could not be deleted`)
            }
        } finally {
            setIsDeletingBulk(false)
        }
    }

    const handleRowClick = async (charityId: string) => {
        if (!canViewCharityOverview) return
        if (expandedId === charityId) {
            setExpandedId(null)
            return
        }

        setExpandedId(charityId)

        if (reviewsCache[charityId] !== undefined) return

        setLoadingId(charityId)
        try {
            const res = await getCharityAction(charityId)
            if (res.ok && res.payload?.data?.data) {
                const charityData = res.payload.data.data
                setReviewsCache(prev => ({ ...prev, [charityId]: charityData.reviews || null }))
            } else {
                setReviewsCache(prev => ({ ...prev, [charityId]: null }))
                toast.error('Failed to fetch audit scores')
            }
        } catch (error) {
            console.error(error)
            setReviewsCache(prev => ({ ...prev, [charityId]: null }))
            toast.error('Error fetching audit scores')
        } finally {
            setLoadingId(null)
        }
    }

    const handleSendEmail = async (charityId: string) => {
        if (sendingEmailId) return
        setSendingEmailId(charityId)
        try {
            const res = await sendBulkEmailReportAction({ charities: [charityId] })
            if (res.ok) {
                toast.success('Report email sent successfully')
                onRefresh?.()
            } else {
                toast.error(res.message || 'Failed to send email')
            }
        } catch (error) {
            console.error(error)
            toast.error('An error occurred while sending email')
        } finally {
            setSendingEmailId(null)
        }
    }

    const start = (page - 1) * rowsPerPage
    const end = Math.min(start + charities.length, totalCount)
    const totalPages = Math.max(1, Math.ceil(totalCount / rowsPerPage))

    const pageItems = charities
    const allPageItemsSelected = pageItems.length > 0 && pageItems.every((charity) => selectedCharityIds.includes(charity.id))
    const toggleSelection = (items: SingleCharityType[], checked: boolean) => {
        const itemIds = new Set(items.map((charity) => charity.id))
        setSelectedCharities((current) => {
            const others = current.filter((charity) => !itemIds.has(charity.id))
            return checked
                ? [...others, ...items.map((charity) => ({ id: charity.id, name: charity.charityTitle }))]
                : others
        })
    }
    const showSelectAllMatchingBanner =
        canBulkSelect && Boolean(onSelectAllMatching) && allPageItemsSelected
        && totalCount > pageItems.length && selectedCharityIds.length < totalCount
    const handleSelectAllMatching = async () => {
        if (!onSelectAllMatching) return
        setIsSelectingAllMatching(true)
        try {
            const all = await onSelectAllMatching()
            setSelectedCharities(all.map((c) => ({ id: c.id, name: c.name })))
        } catch (error) {
            console.error(error)
            toast.error('Failed to select all matching charities')
        } finally {
            setIsSelectingAllMatching(false)
        }
    }

    const colCount = 12 // number of table columns
    const headCell =
        'px-2 py-3 text-left text-[10px] font-semibold uppercase leading-none tracking-[0.06em] text-[#98A2B3]'
    const bodyCell = 'px-2 py-2.5 align-middle'

    return (
        <div className="overflow-hidden rounded-3xl border border-[#E8EEF5] bg-white shadow-[0_18px_50px_rgba(15,23,42,0.045)]">
            {canBulkSelect && selectedCharityIds.length > 0 ? (
                <div className="flex items-center justify-between gap-3 border-b border-[#E8EEF5] bg-[#FFF8F7] px-4 py-3">
                    <span className="text-sm font-medium text-[#344054]">{selectedCharityIds.length} selected</span>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => setSelectedCharities([])}>
                            Clear selection
                        </Button>
                        {canBulkAssign ? (
                            <Button
                                variant="outline"
                                size="sm"
                                className="border-[#D7E2F0] text-[#266DD3] hover:bg-[#EEF4FC]"
                                onClick={() => setShowBulkAssignModal(true)}
                            >
                                <UserPlus className="mr-1.5 h-4 w-4" /> Assign selected
                            </Button>
                        ) : null}
                        {canAssignAssessor ? (
                            <Button
                                variant="outline"
                                size="sm"
                                className="border-[#D7E2F0] text-[#266DD3] hover:bg-[#EEF4FC]"
                                onClick={() => setShowBulkEmailTrackerModal(true)}
                            >
                                <Mail className="mr-1.5 h-4 w-4" /> Mark email sent
                            </Button>
                        ) : null}
                        {canDeleteCharity ? (
                            <Button
                                variant="outline"
                                size="sm"
                                className="border-red-200 text-red-700 hover:bg-red-50"
                                onClick={() => setShowBulkDeleteModal(true)}
                            >
                                <Trash2 className="mr-1.5 h-4 w-4" /> Delete selected
                            </Button>
                        ) : null}
                    </div>
                </div>
            ) : null}
            {showSelectAllMatchingBanner ? (
                <div className="flex flex-wrap items-center justify-center gap-2 border-b border-[#E8EEF5] bg-[#F4F8FE] px-4 py-2.5 text-sm text-[#344054]">
                    <span>
                        All {pageItems.length} charities on this page are selected.
                    </span>
                    <button
                        type="button"
                        className="font-semibold text-[#266DD3] underline-offset-2 hover:underline disabled:opacity-60"
                        onClick={handleSelectAllMatching}
                        disabled={isSelectingAllMatching}
                    >
                        {isSelectingAllMatching ? 'Selecting…' : `Select all ${totalCount} charities matching these filters`}
                    </button>
                </div>
            ) : null}
            <Table className="w-full table-fixed text-[11px] [&_th]:align-middle [&_td]:align-middle">
                <TableHeader>
                    <TableRow className="border-b border-[#E8EEF5] bg-gradient-to-r from-[#FAFBFC] to-[#F8FBFF] hover:bg-gradient-to-r hover:from-[#FAFBFC] hover:to-[#F8FBFF]">
                        <TableHead className={cn(headCell, 'w-[14%]')} title={TABLE_COLUMN_HELP.charity.description}>
                            <div className="flex items-center gap-2">
                                {canBulkSelect ? (
                                    <Checkbox
                                        aria-label="Select all charities on this page"
                                        checked={allPageItemsSelected}
                                        onCheckedChange={(checked) => toggleSelection(pageItems, checked === true)}
                                    />
                                ) : null}
                                {TABLE_COLUMN_HELP.charity.title}
                            </div>
                        </TableHead>
                        <TableHead className={cn(headCell, 'w-[8%]')}>
                            <ColumnHeadingHelp
                                hideIcon
                                description="Date the charity was first assigned to a team member; for charities not yet assigned, this shows when the charity record was created."
                            >
                                <span className="inline-block text-left leading-tight">Date<br />assigned</span>
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[5%] text-center xl:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.twoPlusYears.description}>
                                {TABLE_COLUMN_HELP.twoPlusYears.title}
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'w-[9%]')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.charityWorkflowStatus.description}>
                                <span className="inline-block text-left leading-tight">
                                    Workflow
                                    <br />
                                    status
                                </span>
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[6%] xl:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.team.description}>
                                {TABLE_COLUMN_HELP.team.title}
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'w-[9%] text-center')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.assessmentProgress.description}>
                                Assessments<br />Progress
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[6%] xl:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.assessmentStarted.description}>
                                {TABLE_COLUMN_HELP.assessmentStarted.title}
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[7%] lg:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.assessmentsCompletedDate.description}>
                                {TABLE_COLUMN_HELP.assessmentsCompletedDate.title}
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[7%] xl:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.scorecardSent.description}>
                                <span className="inline-block text-center leading-tight">
                                    Scorecard
                                    <br />
                                    sent
                                </span>
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[7%] xl:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.emailDelivery.description}>
                                <span className="inline-block text-center leading-tight">
                                    Email
                                    <br />
                                    delivery
                                </span>
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[7%] xl:table-cell')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.emailSequence.description}>
                                <span className="inline-block text-center leading-tight">
                                    Email
                                    <br />
                                    sequence
                                </span>
                            </ColumnHeadingHelp>
                        </TableHead>
                        <TableHead className={cn(headCell, 'hidden w-[7%] xl:table-cell')}>
                            <span className="inline-block text-center leading-tight" title="Manual record of the 4 assessment emails sent to this charity — tracking only, not sent by the platform.">
                                Assessment
                                <br />
                                emails
                            </span>
                        </TableHead>
                        <TableHead className={cn(headCell, 'w-[8%] text-center')}>
                            <ColumnHeadingHelp hideIcon description={TABLE_COLUMN_HELP.actions.description}>
                                {TABLE_COLUMN_HELP.actions.title}
                            </ColumnHeadingHelp>
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {pageItems.map((c, idx) => {
                        const globalIdx = start + idx
                        const status = statusMeta[c.status] || { title: c.status }
                        const percent = Math.round((Number(c.assessmentsCompleted || 0) / 4) * 100)
                        const months = parseMonths(c.totalDuration)
                        // "2y" column = meets the 2-year-or-older age requirement (✓ when established, ✗ when newer).
                        const meetsTwoYearAge = typeof months === 'number' ? months >= 24 : undefined

                        const isExpanded = expandedId === c.id
                        const isLoading = loadingId === c.id
                        const reviews = reviewsCache[c.id]

                        // Communication fields
                        const comm = c.communication
                        const emailMeta = comm?.lastEmailStatus
                            ? emailStatusMeta[comm.lastEmailStatus.toLowerCase()] || { label: comm.lastEmailStatus, color: '#999' }
                            : null
                        const sequenceStatusKey = comm?.sequenceStatus?.toLowerCase() || 'not-started'
                        const sequenceMeta = EMAIL_SEQUENCE_STATUS[sequenceStatusKey] || EMAIL_SEQUENCE_STATUS['not-started']
                        const isSendingThis = sendingEmailId === c.id
                        const hasProjectManager = c.members.some(m => m.role === 'project-manager')
                        const canAssignThisCharity = c.status === 'unassigned' && canAssignPM && !hasProjectManager

                        // Audit timeline fields
                        const timeline = c.auditTimeline

                        return (
                            <React.Fragment key={`${c.id}-${globalIdx}`}>
                                {/* Main row – clickable to expand */}
                                <TableRow
                                    id={`charity-${c.id}`}
                                    className={`${canViewCharityOverview ? 'cursor-pointer hover:bg-[#F8FBFF]' : ''} border-b border-[#EEF2F6] transition-colors`}
                                    onClick={(e) => {
                                        const target = e.target as HTMLElement | null
                                        if (target && target.closest("button,input,textarea,select,a")) return
                                        handleRowClick(c.id)
                                    }}
                                >
                                    <TableCell className={cn(bodyCell, 'max-w-0')}>
                                        <div className="flex min-w-0 items-center gap-1.5">
                                            {canBulkSelect ? (
                                                <Checkbox
                                                    aria-label={`Select ${c.charityTitle}`}
                                                    checked={selectedCharityIds.includes(c.id)}
                                                    onCheckedChange={(checked) => toggleSelection([c], checked === true)}
                                                    onClick={(event) => event.stopPropagation()}
                                                />
                                            ) : null}
                                            {canViewCharityOverview ? <ChevronDown
                                                className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                                            /> : null}
                                            <div className="min-w-0">
                                                <div className="truncate font-semibold text-[#101928]" title={c.charityTitle}>{c.charityTitle}</div>
                                                {c.country ? (
                                                    <div className="truncate text-[10px] font-normal text-[#667085]" title={formatCountry(c.country)}>
                                                        {formatCountry(c.country)}
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'max-w-0')}>
                                        <span
                                            className="block truncate text-[10px] text-[#344054]"
                                            title={c.firstAssignedAt ? formatDate(c.firstAssignedAt) : 'Not assigned yet'}
                                        >
                                            {c.firstAssignedAt ? formatDate(c.firstAssignedAt) : '—'}
                                        </span>
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'hidden text-center xl:table-cell')}>
                                        {meetsTwoYearAge === undefined ? (
                                            <span className="text-muted-foreground">-</span>
                                        ) : meetsTwoYearAge ? (
                                            <span className="text-green-500" title="Operating for 2+ years">✓</span>
                                        ) : (
                                            <span className="text-red-500" title="Under 2 years old">✕</span>
                                        )}
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'max-w-0')}>
                                        <div className="max-w-full overflow-hidden">
                                        {(() => {
                                            const statusColor = CHARITY_STATUS_COLORS[c.status] ?? '#8B5CF6'
                                            const pill = (
                                                <StatusPill
                                                    label={status.title}
                                                    color={statusColor}
                                                    title={canAssignThisCharity ? 'Click to assign a project manager' : CHARITY_WORKFLOW_STATUS[c.status]?.description ?? status.title}
                                                    className={cn(
                                                        canAssignThisCharity && 'cursor-pointer hover:opacity-90 transition-opacity',
                                                    )}
                                                />
                                            )

                                            if (!canAssignThisCharity) return pill

                                            return (
                                                <button
                                                    type="button"
                                                    className="inline-flex"
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        openAssignRoleModal(c.id, 'project-manager', c.members)
                                                    }}
                                                >
                                                    {pill}
                                                </button>
                                            )
                                        })()}
                                        </div>
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 xl:table-cell')}>
                                        <CharityTeamPopover
                                            charityId={c.id}
                                            members={c.members}
                                            canAssignPM={canAssignPM}
                                            canAssignAssessor={canAssignAssessor}
                                            onAssignRole={(charityId, role) => openAssignRoleModal(charityId, role, c.members)}
                                        />
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'max-w-0')}>
                                        <div className="mx-auto w-full min-w-0">
                                            <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF2F6]">
                                                <div className="h-full rounded-full bg-gradient-to-r from-[#266DD3] to-[#5CD9F2] transition-all duration-300" style={{ width: `${percent}%` }} />
                                            </div>
                                            <div className="mt-0.5 text-center text-[9px] font-semibold text-[#667085]">{percent}%</div>
                                        </div>
                                    </TableCell>

                                    {/* Assessment dates follow the combined progress column. */}
                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 xl:table-cell')}>
                                        {timeline?.startedAt ? (
                                            <span className="block truncate text-[11px] text-[#344054]" title={formatDate(timeline.startedAt)}>
                                                {formatDate(timeline.startedAt)}
                                            </span>
                                        ) : (
                                            <span className="text-xs text-muted-foreground italic">Not started</span>
                                        )}
                                    </TableCell>
                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 lg:table-cell')}>
                                        {timeline?.completedAt ? (
                                            <span className="block truncate text-[11px] text-[#344054]" title={formatDate(timeline.completedAt)}>
                                                {formatDate(timeline.completedAt)}
                                            </span>
                                        ) : timeline?.startedAt ? (
                                            <Badge variant="secondary" className="max-w-full truncate px-1 py-0 text-[9px] bg-amber-50 text-amber-700 border-amber-200" title="In Progress">
                                                In Progress
                                            </Badge>
                                        ) : (
                                            <Badge variant="secondary" className="max-w-full truncate px-1 py-0 text-[9px] bg-slate-50 text-slate-600 border-slate-200" title="Not Started">
                                                Not Started
                                            </Badge>
                                        )}
                                    </TableCell>

                                    {/* Scorecard email sent date */}
                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 xl:table-cell')}>
                                        {comm?.lastEmailSentAt ? (
                                            <span className="block truncate text-[11px] text-[#344054]" title={formatDate(comm?.lastEmailSentAt)}>
                                                {formatDate(comm?.lastEmailSentAt)}
                                            </span>
                                        ) : (
                                            <div className="text-center text-sm text-muted-foreground">-</div>
                                        )}
                                    </TableCell>

                                    {/* Scorecard email status */}
                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 xl:table-cell')}>
                                        {emailMeta ? (
                                            <Badge
                                                className="max-w-full truncate px-1 py-0 text-[9px]"
                                                title={emailMeta.label}
                                                style={{ backgroundColor: emailMeta.color, color: '#fff', border: 'none' }}
                                            >
                                                {emailMeta.label}
                                            </Badge>
                                        ) : (
                                            <div className="text-center text-sm text-muted-foreground">-</div>
                                        )}
                                    </TableCell>

                                    {/* Email sequence status, separate from delivery status of the latest scorecard email. */}
                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 xl:table-cell')}>
                                        <Badge
                                            className="max-w-full truncate px-1 py-0 text-[9px]"
                                            title={sequenceMeta.description}
                                            style={{ backgroundColor: sequenceMeta.label === 'Completed' ? '#10B981' : sequenceMeta.label === 'In Progress' ? '#266DD3' : sequenceMeta.label === 'Paused' ? '#F59E0B' : '#98A2B3', color: '#fff', border: 'none' }}
                                        >
                                            {sequenceMeta.label}
                                        </Badge>
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'hidden max-w-0 xl:table-cell')}>
                                        <EmailTrackerPopover charityId={c.id} emailTracker={c.emailTracker} canEdit={canAssignAssessor} />
                                    </TableCell>

                                    <TableCell className={cn(bodyCell, 'max-w-0')}>
                                        <div className="flex items-center justify-center gap-0.5">
                                            <Can anyOf={[PERMISSIONS.SEND_EMAIL_CHARITY_OWNER]}>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-7 w-7 shrink-0 rounded-md p-0 text-[#667085] hover:bg-[#EEF4FD] hover:text-[#266DD3]"
                                                    disabled={isSendingThis}
                                                    onClick={() => handleSendEmail(c.id)}
                                                    title="Send report email"
                                                >
                                                    {isSendingThis ? (
                                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                    ) : (
                                                        <Mail className="h-3.5 w-3.5" />
                                                    )}
                                                </Button>
                                            </Can>
                                            {canViewCharityOverview ? <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7 shrink-0 rounded-md p-0 text-[#667085] hover:bg-[#EEF4FD] hover:text-[#266DD3]"
                                                onClick={(e) => {
                                                    e.stopPropagation()
                                                    navigateToCharity(c.id, c.charityTitle)
                                                }}
                                                title="Open charity"
                                            >
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </Button> : null}
                                            {canViewCharityOverview ? <CopyCharityLinkButton charityId={c.id} /> : null}
                                            {canDeleteCharity && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-7 w-7 shrink-0 rounded-md p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
                                                    onClick={() => setShowDeleteModal(c.id)}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>

                                {/* Expanded audit scores row */}
                                {canViewCharityOverview && isExpanded && (
                                    <TableRow id={`charity-info-${c.id}`} className="bg-gradient-to-br from-[#F8FBFF] to-[#FAFBFC] hover:bg-gradient-to-br hover:from-[#F8FBFF] hover:to-[#FAFBFC]">
                                        <TableCell colSpan={colCount} className="max-w-0 p-0">
                                            <div className="relative overflow-hidden border-t border-[#E8EEF5] bg-gradient-to-br from-[#F8FBFF] via-white to-[#F4FBFD] px-5 py-5">
                                                <div className="pointer-events-none absolute -right-12 top-0 h-28 w-28 rounded-full bg-[#266DD3]/8 blur-2xl" />
                                                <div className="pointer-events-none absolute bottom-0 left-8 h-24 w-24 rounded-full bg-[#5CD9F2]/10 blur-2xl" />

                                                {isLoading ? (
                                                    <div className="relative flex items-center justify-center gap-2 rounded-2xl border border-[#E8EEF5] bg-white/80 py-8 text-sm text-[#667085]">
                                                        <Loader2 className="h-4 w-4 animate-spin text-[#266DD3]" />
                                                        Loading audit scores…
                                                    </div>
                                                ) : reviews ? (
                                                    <div className="relative space-y-4">
                                                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">
                                                                    Audit Scores
                                                                </span>
                                                                <span className="text-xs text-[#667085]">
                                                                    Pass/Fail applies only to mandatory metrics; final outcomes use rating bands.
                                                                </span>
                                                                <span className="inline-flex items-center rounded-full border border-[#D9E8FB] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#266DD3] shadow-sm">
                                                                    {reviews.summary.completed} of {reviews.summary.total} completed
                                                                </span>
                                                            </div>
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-9 gap-2 rounded-xl border-[#DDE7F3] bg-white text-xs font-semibold text-[#344054] shadow-sm hover:bg-[#F8FBFF]"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation()
                                                                        navigateToAssessments(c.id, c.charityTitle)
                                                                    }}
                                                                >
                                                                    <History className="h-3.5 w-3.5 text-[#266DD3]" />
                                                                    Assessment Scores
                                                                </Button>
                                                                <Button
                                                                    variant="outline"
                                                                    size="sm"
                                                                    className="h-9 gap-2 rounded-xl border-[#DDE7F3] bg-white text-xs font-semibold text-[#344054] shadow-sm hover:bg-[#F8FBFF]"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation()
                                                                        navigateToCharity(c.id, c.charityTitle)
                                                                    }}
                                                                >
                                                                    <ExternalLink className="h-3.5 w-3.5 text-[#266DD3]" />
                                                                    Charity Overview
                                                                </Button>
                                                            </div>
                                                        </div>

                                                        <div className="grid min-w-0 auto-rows-fr grid-cols-1 items-stretch gap-3 sm:grid-cols-2 xl:grid-cols-4">
                                                            {(['core1', 'core2', 'core3', 'core4'] as const).map((key) => {
                                                                const area = reviews[key]
                                                                // Financial/Zakah info is siloed to that area's assessors —
                                                                // the backend returns null when this viewer can't see it.
                                                                if (!area) return null
                                                                const assessorRole = key === 'core1' || key === 'core4'
                                                                    ? 'project-manager'
                                                                    : CORE_AREA_ASSESSOR_ROLE[key]
                                                                const meta = CORE_AREA_META[key]
                                                                const statusStyle = getCoreAreaStatusMeta(area.status)
                                                                const isPending = area.status === 'pending'
                                                                // Only gates the "submitted by" line and the mandatory-result badge —
                                                                // both genuinely only apply once the area is actually finished.
                                                                const isAssessmentFinished = area.status === 'completed' || area.status === 'submitted'
                                                                const displayScore = getAreaDisplayScore(area, meta.displayMax)
                                                                const zakatScores = key === 'core3' ? getZakatDisplayScores(area) : null
                                                                // Core areas publish a live score as soon as there's anything to
                                                                // score — most visibly Zakah's v15 engine, which scores a draft
                                                                // as ratings come in. Gating this on "finished" (like the badge/
                                                                // mandatory-result below still does) hid a real score the AM
                                                                // Dashboard already shows for the same assessment.
                                                                const hasScore = key === 'core3' ? zakatScores?.weightageScore != null : displayScore !== null
                                                                const coreAreaBand = !hasScore ? null : key === 'core1'
                                                                    ? computeCoreArea1RatingBandFromReview(area.score, area.totalScore)
                                                                    : key === 'core2'
                                                                        ? computeCoreArea2RatingBandFromReview(area.score, area.totalScore, area.ratingBand)
                                                                        : key === 'core3'
                                                                            ? area.ratingBand ?? (zakatScores?.weightageScore != null
                                                                                ? (zakatScores.weightageScore > 34
                                                                                    ? 'Strong'
                                                                                    : zakatScores.weightageScore > 27
                                                                                        ? 'Moderate'
                                                                                        : zakatScores.weightageScore >= 20
                                                                                            ? 'Needs Improvement'
                                                                                            : 'Concern')
                                                                                : null)
                                                                        : key === 'core4'
                                                                            ? area.ratingBand ?? (displayScore === null ? null : computeRatingBand(displayScore))
                                                                            : null
                                                                return (
                                                                    <div
                                                                        key={key}
                                                                        role="link"
                                                                        tabIndex={0}
                                                                        aria-label={`Open ${meta.label} section on ${c.charityTitle} profile`}
                                                                        onClick={() => navigateToCharitySection(c.id, `core-area-${key === 'core1' ? '1' : key === 'core2' ? '2' : key === 'core3' ? '3' : '4'}`, c.charityTitle)}
                                                                        onKeyDown={(event) => {
                                                                            if (event.key === 'Enter' || event.key === ' ') {
                                                                                event.preventDefault()
                                                                                navigateToCharitySection(c.id, `core-area-${key === 'core1' ? '1' : key === 'core2' ? '2' : key === 'core3' ? '3' : '4'}`, c.charityTitle)
                                                                            }
                                                                        }}
                                                                        className="relative flex h-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E8EEF5] bg-white p-4 text-left shadow-[0_4px_18px_rgba(15,23,42,0.04)] transition hover:border-[#BFD6F5] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#266DD3]"
                                                                    >
                                                                        <div
                                                                            className="absolute inset-x-0 top-0 h-1"
                                                                            style={{ backgroundColor: meta.color }}
                                                                        />
                                                                        <div className="mb-2 flex min-h-8 items-start justify-between gap-2">
                                                                            <div className="flex min-w-0 items-start gap-2">
                                                                                <div
                                                                                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                                                                                    style={{ backgroundColor: meta.color }}
                                                                                />
                                                                                <span className="flex min-h-8 min-w-0 items-center text-xs font-semibold leading-snug text-[#101928]">
                                                                                    {meta.label}
                                                                                </span>
                                                                            </div>
                                                                            <Badge
                                                                                variant="outline"
                                                                                className="shrink-0 px-2 py-0 text-[9px] font-semibold leading-tight"
                                                                                title={statusStyle.label}
                                                                                style={{
                                                                                    backgroundColor: statusStyle.bg,
                                                                                    color: statusStyle.text,
                                                                                    borderColor: statusStyle.border,
                                                                                }}
                                                                            >
                                                                                {statusStyle.label}
                                                                            </Badge>
                                                                        </div>

                                                                        <div className="mb-3 min-h-9 space-y-0.5 text-[10px] leading-snug text-[#667085]">
                                                                            {assessorRole ? (
                                                                                <div className="truncate" title={formatAssignmentLabel(c.members, assessorRole, me?.id)}>
                                                                                    {formatAssignmentLabel(c.members, assessorRole, me?.id)}
                                                                                </div>
                                                                            ) : <div>Unassigned</div>}
                                                                            <div className="truncate" title={area.status === 'completed' && area.submittedBy ? `Submitted by ${area.submittedBy}` : undefined}>
                                                                                {area.status === 'completed' && area.submittedBy ? `Submitted by ${area.submittedBy}` : '\u00a0'}
                                                                            </div>
                                                                        </div>

                                                                        <div className="flex min-h-[92px] flex-col">
                                                                            {!hasScore ? (
                                                                                <div className="flex flex-1 items-start justify-center rounded-xl border border-dashed border-[#E4E7EC] bg-[#FAFBFC] px-3 py-4 text-center text-xs italic text-[#667085]">
                                                                                    {isPending ? 'Not yet assessed' : 'Assessment in progress'}
                                                                                </div>
                                                                            ) : (
                                                                                <div className="flex-1 space-y-2">
                                                                                {key === 'core3' && zakatScores ? (
                                                                                    <div className="space-y-1">
                                                                                        <div className="font-mono text-2xl font-bold tabular-nums" style={{ color: meta.color }}>
                                                                                            {formatAuditScore(zakatScores.weightageScore)}/{AUDIT_DISPLAY_MAX.core3Weightage}
                                                                                        </div>
                                                                                    </div>
                                                                                ) : (
                                                                                    <div
                                                                                        className="font-mono text-2xl font-bold tabular-nums"
                                                                                        style={{ color: meta.color }}
                                                                                    >
                                                                                        {formatAuditScore(displayScore)}/{meta.displayMax}
                                                                                    </div>
                                                                                )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <div className="mt-auto flex min-h-8 items-center justify-between gap-2 border-t border-[#EEF2F6] pt-2">
                                                                            {coreAreaBand ? (
                                                                                <RatingBandBadge ratingBand={coreAreaBand as RatingBand} className="text-[10px]" />
                                                                            ) : <span className="h-5" />}
                                                                            {key === 'core4' ? (
                                                                                <span className="text-[10px] text-[#98A2B3]">Mandatory metrics: N/A</span>
                                                                            ) : isAssessmentFinished && area.mandatoryResult ? (
                                                                                <span
                                                                                    className={cn(
                                                                                        'inline-flex items-center rounded-full px-2 py-1 text-[10px] font-semibold',
                                                                                        area.mandatoryResult === 'pass'
                                                                                            ? 'bg-emerald-50 text-emerald-700'
                                                                                            : 'bg-rose-50 text-rose-700',
                                                                                    )}
                                                                                >
                                                                                    Mandatory: {area.mandatoryResult === 'pass' ? 'Pass' : 'Fail'}
                                                                                </span>
                                                                            ) : <span className="h-5" />}
                                                                        </div>
                                                                        <div className="mt-2 border-t border-[#EEF2F6] pt-2 text-[10px] font-semibold text-[#266DD3]">
                                                                            Open assessment section <span aria-hidden="true">→</span>
                                                                        </div>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>

                                                        {(() => {
                                                            const overallScore = getOverallDisplayScore(reviews, c.overallScorePercent)
                                                            if (overallScore === null) return null

                                                            return (
                                                                <div className="relative overflow-hidden rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
                                                                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#266DD3] via-[#3B82E8] to-[#5CD9F2]" />
                                                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                                        <div>
                                                                            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">
                                                                                Overall Score
                                                                            </div>
                                                                            <Button
                                                                                variant="outline"
                                                                                size="sm"
                                                                                className="mt-3 h-8 rounded-lg border-[#DDE7F3] bg-white text-xs font-semibold text-[#266DD3]"
                                                                                onClick={(e) => {
                                                                                    e.stopPropagation()
                                                                                    navigateToAssessments(c.id, c.charityTitle)
                                                                                }}
                                                                            >
                                                                                View Assessment Scores
                                                                            </Button>
                                                                            <div className="mt-1 flex items-center gap-2">
                                                                                <div className="font-mono text-2xl font-bold tabular-nums text-[#101928]">
                                                                                    {overallScore !== null
                                                                                        ? `${formatAuditScore(overallScore)}/${AUDIT_DISPLAY_MAX.overall}`
                                                                                        : '—'}
                                                                                </div>
                                                                                {c.finalRating && c.finalRating !== 'Not Assessed' ? (
                                                                                    <RatingBandBadge
                                                                                        ratingBand={c.finalRating as RatingBand}
                                                                                        className="text-[10px]"
                                                                                    />
                                                                                ) : null}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )
                                                        })()}
                                                    </div>
                                                ) : (
                                                    <div className="relative flex flex-col gap-3 rounded-2xl border border-dashed border-[#E4E7EC] bg-white/80 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                                                        <span className="text-sm text-[#667085]">
                                                            No audit score data available for this charity.
                                                        </span>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-9 gap-2 rounded-xl border-[#DDE7F3] bg-white text-xs font-semibold shadow-sm"
                                                            onClick={(e) => {
                                                                e.stopPropagation()
                                                                navigateToAssessments(c.id, c.charityTitle)
                                                            }}
                                                        >
                                                            <History className="h-3.5 w-3.5 text-[#266DD3]" />
                                                            Assessment Scores
                                                        </Button>
                                                    </div>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </React.Fragment>
                        )
                    })}
                </TableBody>
            </Table>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EEF5] bg-[#FAFBFC] px-4 py-3 text-sm text-[#667085]">
                <div className="flex items-center gap-2">
                    <span className="font-medium">Rows per page:</span>
                    <Select value={String(rowsPerPage)} onValueChange={(value) => onRowsPerPageChange(Number(value))}>
                        <SelectTrigger size="sm" aria-label="Rows per page" className="h-9 rounded-xl border-[#DDE7F3] bg-white">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {ROWS_PER_PAGE_OPTIONS.map((option) => (
                                <SelectItem key={option} value={String(option)}>{option}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="font-medium text-[#344054]">{totalCount === 0 ? '0 charities' : `${start + 1}-${end} of ${totalCount}`}</div>

                <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl border-[#DDE7F3] bg-white" onClick={() => onPageChange(Math.max(1, page - 1))} disabled={page <= 1}>
                        <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="icon" className="h-9 w-9 rounded-xl border-[#DDE7F3] bg-white" onClick={() => onPageChange(Math.min(totalPages, page + 1))} disabled={page >= totalPages}>
                        <ChevronRight className="h-4 w-4" />
                    </Button>
                </div>
            </div>
            {assignRoleState ? (
                <ModelComponentWithExternalControl
                    title={ASSIGN_ROLE_MODAL_CONFIG[assignRoleState.role].title}
                    open={!!assignRoleState}
                    onOpenChange={(open) => {
                        if (!open) setAssignRoleState(null)
                    }}
                >
                    <AssignProjectManager
                        users={assignmentCandidates[ASSIGN_ROLE_MODAL_CONFIG[assignRoleState.role].candidatesKey]}
                        roleLabel={ASSIGN_ROLE_MODAL_CONFIG[assignRoleState.role].roleLabel}
                        actionLabel={ASSIGN_ROLE_MODAL_CONFIG[assignRoleState.role].actionLabel}
                        isSubmitting={isAssigningRole}
                        initialSelectedIds={getMembersForRole(assignRoleState.members, assignRoleState.role).map((m) => m.id)}
                        onSelection={handleAssignRole}
                        onCancel={() => setAssignRoleState(null)}
                        charityId={assignRoleState.charityId}
                    />
                </ModelComponentWithExternalControl>
            ) : null}
            {showBulkAssignModal ? (
                <BulkAssignModal
                    open={showBulkAssignModal}
                    onOpenChange={setShowBulkAssignModal}
                    charities={selectedCharities}
                    assignmentCandidates={assignmentCandidates}
                    onAssigned={() => {
                        onRefresh?.()
                        router.refresh()
                    }}
                />
            ) : null}
            {showBulkEmailTrackerModal ? (
                <BulkEmailTrackerModal
                    open={showBulkEmailTrackerModal}
                    onOpenChange={setShowBulkEmailTrackerModal}
                    charities={selectedCharities}
                    onUpdated={() => {
                        onRefresh?.()
                        router.refresh()
                    }}
                />
            ) : null}
            {showDeleteModal && (
                <ConfirmActionModal
                    open={!!showDeleteModal}
                    onOpenChange={(choice) => {
                        if (!choice) setShowDeleteModal(null)
                    }}
                    title="Delete Charity"
                    description={`Are you sure you want to delete this charity? This action cannot be undone.`}
                    onConfirm={handleDeleteCharity}
                    isLoading={isDeleting}
                    confirmText="Delete"
                />
            )}
            {showBulkDeleteModal ? (
                <ConfirmActionModal
                    open={showBulkDeleteModal}
                    onOpenChange={(open) => {
                        if (!open) setShowBulkDeleteModal(false)
                    }}
                    title="Delete selected charities"
                    description={`Permanently delete ${selectedCharityIds.length} selected ${selectedCharityIds.length === 1 ? 'charity' : 'charities'}? This action cannot be undone.`}
                    onConfirm={handleBulkDeleteCharities}
                    isLoading={isDeletingBulk}
                    confirmText={`Delete ${selectedCharityIds.length}`}
                >
                    <div className="mt-3 max-h-[220px] overflow-y-auto rounded-xl border border-red-200 bg-red-50/40">
                        {selectedCharities.map((c, idx) => (
                            <div
                                key={c.id}
                                className={cn(
                                    'flex items-center gap-2 px-3 py-2 text-sm text-[#344054]',
                                    idx > 0 && 'border-t border-red-100',
                                )}
                            >
                                <Trash2 className="size-3.5 shrink-0 text-red-400" />
                                <span className="truncate" title={c.name}>{c.name}</span>
                            </div>
                        ))}
                    </div>
                </ConfirmActionModal>
            ) : null}
        </div>
    )
}

export default TabularView
