import { getActivityFeedAction, listViewAsCandidatesAction } from '@/app/actions/charities'
import AssessmentActivityPageComponent from '@/components/use-case/AssessmentActivityPageComponent'

const unwrap = (response: any) => (response?.ok ? response.payload?.data?.data ?? null : null)

export default async function AssessmentActivityPage() {
    const [feedRes, candidatesRes] = await Promise.all([
        getActivityFeedAction({ page: 1, limit: 25 }),
        listViewAsCandidatesAction(),
    ])

    if (!feedRes?.ok) {
        return (
            <main className="mx-auto max-w-5xl px-4 py-6 md:px-6">
                <h1 className="text-xl font-semibold text-[#101928]">Assessment Activity</h1>
                <p className="mt-3 text-sm text-[#667085]">
                    {feedRes?.message || 'Could not be loaded. Please refresh the page or contact an administrator.'}
                </p>
            </main>
        )
    }

    const feed = unwrap(feedRes) ?? { entries: [], total: 0, page: 1, limit: 25, totalPages: 1 }
    const assessors = Array.isArray(candidatesRes?.payload?.data?.data) ? candidatesRes.payload.data.data : []

    return <AssessmentActivityPageComponent initialFeed={feed} assessors={assessors} />
}
