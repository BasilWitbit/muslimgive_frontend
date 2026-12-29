'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2, UserCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { getActivityFeedAction, type ActivityFeedParams } from '@/app/actions/charities'
import { AUDIT_AREA_LABELS, type AuditCoreAreaKey } from '@/lib/audit-score-display'
import { formatAuditScore } from '@/lib/audit-score-display'
import { toast } from 'sonner'

type Assessor = {
    id: string
    email: string
    firstName?: string
    lastName?: string
    roles: string[]
}

type ActivityEntry = {
    charityId: string
    charityName: string
    coreArea: 1 | 2 | 3 | 4
    completedAt: string
    score: number | null
    totalScore: number | null
    completedBy: { id: string; firstName: string; lastName: string; email: string } | null
}

type Feed = {
    entries: ActivityEntry[]
    total: number
    page: number
    limit: number
    totalPages: number
}

type Props = {
    initialFeed: Feed
    assessors: Assessor[]
}

const CORE_AREA_KEY: Record<1 | 2 | 3 | 4, AuditCoreAreaKey> = { 1: 'core1', 2: 'core2', 3: 'core3', 4: 'core4' }

function formatDateTime(value: string): string {
    const d = new Date(value)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

function assessorName(a: Assessor): string {
    return `${a.firstName || ''} ${a.lastName || ''}`.trim() || a.email
}

function completedByName(entry: ActivityEntry): string {
    if (!entry.completedBy) return 'Someone'
    return `${entry.completedBy.firstName || ''} ${entry.completedBy.lastName || ''}`.trim() || entry.completedBy.email
}

export default function AssessmentActivityPageComponent({ initialFeed, assessors }: Props) {
    const [feed, setFeed] = useState<Feed>(initialFeed)
    const [isLoading, setIsLoading] = useState(false)
    const [assessorId, setAssessorId] = useState('')
    const [coreArea, setCoreArea] = useState<'' | '1' | '2' | '3' | '4'>('')
    const [from, setFrom] = useState('')
    const [to, setTo] = useState('')
    const [page, setPage] = useState(1)
    const hasLoadedOnceRef = React.useRef(false)

    const fetchFeed = useCallback(async (nextPage: number) => {
        setIsLoading(true)
        try {
            const params: ActivityFeedParams = {
                page: nextPage,
                limit: 25,
                assessorId: assessorId || undefined,
                coreArea: coreArea ? (Number(coreArea) as 1 | 2 | 3 | 4) : undefined,
                from: from || undefined,
                to: to || undefined,
            }
            const res = await getActivityFeedAction(params)
            if (res.ok && res.payload?.data?.data) {
                setFeed(res.payload.data.data)
            } else {
                toast.error(res.message || 'Failed to load activity feed')
            }
        } catch (error) {
            console.error(error)
            toast.error('An error occurred while loading the activity feed')
        } finally {
            setIsLoading(false)
        }
    }, [assessorId, coreArea, from, to])

    useEffect(() => {
        if (!hasLoadedOnceRef.current) {
            hasLoadedOnceRef.current = true
            return
        }
        setPage(1)
        fetchFeed(1)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [assessorId, coreArea, from, to])

    const handlePageChange = (nextPage: number) => {
        setPage(nextPage)
        fetchFeed(nextPage)
    }

    const clearFilters = () => {
        setAssessorId('')
        setCoreArea('')
        setFrom('')
        setTo('')
    }

    const hasFilters = Boolean(assessorId || coreArea || from || to)

    return (
        <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
            <div>
                <h1 className="text-xl font-semibold tracking-[-0.02em] text-[#101928]">Assessment Activity</h1>
                <p className="mt-1 text-sm text-[#667085]">
                    Every completed assessment, newest first — who completed it, for which charity, and when.
                </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E8EEF5] bg-white p-3">
                <Select value={assessorId || 'all'} onValueChange={(v) => setAssessorId(v === 'all' ? '' : v)}>
                    <SelectTrigger className="h-10 w-[220px] rounded-xl border-[#E4E7EC] bg-white text-sm">
                        <SelectValue placeholder="Assessor" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All assessors</SelectItem>
                        {assessors.map((a) => (
                            <SelectItem key={a.id} value={a.id}>{assessorName(a)}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <Select value={coreArea || 'all'} onValueChange={(v) => setCoreArea(v === 'all' ? '' : (v as '1' | '2' | '3' | '4'))}>
                    <SelectTrigger className="h-10 w-[200px] rounded-xl border-[#E4E7EC] bg-white text-sm">
                        <SelectValue placeholder="Assessment area" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All areas</SelectItem>
                        <SelectItem value="1">{AUDIT_AREA_LABELS.core1}</SelectItem>
                        <SelectItem value="2">{AUDIT_AREA_LABELS.core2}</SelectItem>
                        <SelectItem value="3">{AUDIT_AREA_LABELS.core3}</SelectItem>
                        <SelectItem value="4">{AUDIT_AREA_LABELS.core4}</SelectItem>
                    </SelectContent>
                </Select>

                <Input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    className="h-10 w-[150px] rounded-xl border-[#E4E7EC] bg-white text-sm"
                    aria-label="Completed from"
                />
                <span className="text-sm text-[#98A2B3]">to</span>
                <Input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    className="h-10 w-[150px] rounded-xl border-[#E4E7EC] bg-white text-sm"
                    aria-label="Completed to"
                />

                {hasFilters ? (
                    <Button variant="ghost" size="sm" className="h-10 text-[#667085]" onClick={clearFilters}>
                        Clear filters
                    </Button>
                ) : null}
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#E8EEF5] bg-white">
                {isLoading ? (
                    <div className="flex items-center justify-center gap-2 p-10 text-sm text-[#667085]">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
                    </div>
                ) : feed.entries.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#667085]">
                        No completed assessments match these filters.
                    </div>
                ) : (
                    <div className="divide-y divide-[#EEF2F6]">
                        {feed.entries.map((entry, idx) => (
                            <div key={`${entry.charityId}-${entry.coreArea}-${idx}`} className="flex items-start gap-3 px-4 py-3.5">
                                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EEF4FD] text-[#266DD3]">
                                    <UserCircle2 className="h-4.5 w-4.5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm text-[#344054]">
                                        <span className="font-semibold text-[#101928]">{completedByName(entry)}</span>
                                        {' completed '}
                                        <span className="font-medium text-[#101928]">{AUDIT_AREA_LABELS[CORE_AREA_KEY[entry.coreArea]]}</span>
                                        {' for '}
                                        <Link href={`/charities/${entry.charityId}`} className="font-medium text-[#266DD3] hover:underline">
                                            {entry.charityName}
                                        </Link>
                                    </p>
                                    <p className="mt-0.5 text-xs text-[#98A2B3]">
                                        {formatDateTime(entry.completedAt)}
                                        {entry.score != null ? ` · Scored ${formatAuditScore(entry.score)}/${entry.totalScore}` : ''}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {feed.totalPages > 1 ? (
                    <div className="flex items-center justify-between gap-3 border-t border-[#EEF2F6] bg-[#FAFBFC]/60 px-4 py-3">
                        <p className="text-xs font-medium text-[#667085]">
                            Page {feed.page} of {feed.totalPages} · {feed.total} total
                        </p>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-xl border-[#E4E7EC] bg-white"
                                disabled={page <= 1 || isLoading}
                                onClick={() => handlePageChange(page - 1)}
                            >
                                Previous
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-xl border-[#E4E7EC] bg-white"
                                disabled={page >= feed.totalPages || isLoading}
                                onClick={() => handlePageChange(page + 1)}
                            >
                                Next
                            </Button>
                        </div>
                    </div>
                ) : null}
            </div>
        </div>
    )
}
