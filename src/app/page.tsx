export const dynamic = 'force-dynamic'
import LinkComponent from "@/components/common/LinkComponent";
import { Button } from "@/components/ui/button";
import SignOutBtnInHome from "@/components/use-case/sign-out-button-in-home/SignOutBtnInHome";
import { baseEndPoint } from "./actions/general";
import { getMeAction } from "./actions/users";
import { getMyAssignmentsSummaryAction } from "./actions/assessments";
import { getDashboardMetricsAction } from "./actions/charities";
import { Building2, CheckCircle2, CircleCheckBig, CircleDashed, CirclePlay, Users2 } from "lucide-react";

type AssignmentsSummary = {
  totalCharities: number;
  notStarted: number;
  inProgress: number;
  completed: number;
  notStartedIds: string[];
  inProgressIds: string[];
  completedIds: string[];
}

type TeamMetrics = {
  totalCharities: number;
  progressMetrics: { completed: number; inProgress: number; notStarted: number };
}

const charitiesLink = (ids?: string[]) =>
  ids && ids.length > 0 ? `/charities?ids=${ids.map(encodeURIComponent).join(',')}` : '/charities';

export default async function Home() {
  const { unauthenticated } = await baseEndPoint();

  if (unauthenticated) {
    return (
      <div className="font-sans grid grid-rows-[20px_1fr_20px] items-center justify-items-center min-h-screen p-8 pb-20 gap-16 sm:p-20">
        Welcome to Zakah Advisor!
        <div>
          <LinkComponent to="/login">
            <Button>Login</Button>
          </LinkComponent>
        </div>
      </div>
    );
  }

  const [meRes, summaryRes, teamMetricsRes] = await Promise.all([
    getMeAction(true),
    getMyAssignmentsSummaryAction(),
    getDashboardMetricsAction(),
  ]);

  const firstName = meRes.ok ? meRes.payload?.data?.firstName : null;
  const summary: AssignmentsSummary = summaryRes.ok && summaryRes.payload?.data?.data
    ? summaryRes.payload.data.data
    : { totalCharities: 0, notStarted: 0, inProgress: 0, completed: 0, notStartedIds: [], inProgressIds: [], completedIds: [] };
  const teamMetrics: TeamMetrics = teamMetricsRes.ok && teamMetricsRes.payload?.data?.data
    ? teamMetricsRes.payload.data.data
    : { totalCharities: 0, progressMetrics: { completed: 0, inProgress: 0, notStarted: 0 } };

  return (
    <div className="min-h-screen bg-[#FAFBFC] p-6 sm:p-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#101928]">
              {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
            </h1>
            <p className="mt-1 text-sm text-[#667085]">
              Here&apos;s an overview of the charities assigned to you and the overall progress across the team.
            </p>
          </div>
          <div className="flex gap-2">
            <LinkComponent to="/charities">
              <Button>View My Charities</Button>
            </LinkComponent>
            <SignOutBtnInHome>Sign Out</SignOutBtnInHome>
          </div>
        </div>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#101928]">Team Assessment Overview</h2>
            <p className="text-sm text-[#667085]">Total charities and fully completed assessments across the team.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#EEF4FD] to-[#EAFBFF] text-[#266DD3]">
                  <Users2 className="size-5" />
                </span>
                <span className="text-right text-2xl font-semibold text-[#101928]">{teamMetrics.totalCharities}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#344054]">Total Charities</div>
              <p className="mt-1 text-xs text-[#667085]">Across the entire team.</p>
            </div>
            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ECFDF3] to-[#F0FDF4] text-[#12B76A]">
                  <CheckCircle2 className="size-5" />
                </span>
                <span className="text-right text-2xl font-semibold text-[#101928]">{teamMetrics.progressMetrics.completed}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#344054]">Fully Completed Charities</div>
              <p className="mt-1 text-xs text-[#667085]">All required assessment areas have been submitted for these charities.</p>
              <LinkComponent to="/charities?progress=completed">
                <span className="mt-2 inline-block text-xs font-semibold text-[#266DD3] hover:underline">
                  View fully completed charities →
                </span>
              </LinkComponent>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#101928]">My Assessment Tasks</h2>
            <p className="text-sm text-[#667085]">
              Track your assigned charities, see what needs starting or completing, and monitor your submitted assessments.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#EEF4FD] to-[#EAFBFF] text-[#266DD3]">
                  <Building2 className="size-5" />
                </span>
                <span className="text-right text-2xl font-semibold text-[#101928]">{summary.totalCharities}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#344054]">Assigned to Me</div>
              <p className="mt-1 text-xs text-[#667085]">Charities assigned to you and available in your workspace.</p>
            </div>

            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#FFFAEB] to-[#FFF8ED] text-[#F79009]">
                  <CircleDashed className="size-5" />
                </span>
                <span className="text-right text-2xl font-semibold text-[#101928]">{summary.notStarted}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#344054]">Not Started</div>
              <p className="mt-1 text-xs text-[#667085]">
                {summary.notStarted} charities awaiting your assessment. Please start these.
              </p>
              {summary.notStarted > 0 ? (
                <LinkComponent to={charitiesLink(summary.notStartedIds)}>
                  <span className="mt-2 inline-block text-xs font-semibold text-[#266DD3] hover:underline">
                    View charities to start →
                  </span>
                </LinkComponent>
              ) : null}
            </div>

            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#F5F3FF] to-[#FAF5FF] text-[#7C3AED]">
                  <CirclePlay className="size-5" />
                </span>
                <span className="text-right text-2xl font-semibold text-[#101928]">{summary.inProgress}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#344054]">In Progress</div>
              <p className="mt-1 text-xs text-[#667085]">
                {summary.inProgress} assessments in progress. Please complete these.
              </p>
              {summary.inProgress > 0 ? (
                <LinkComponent to={charitiesLink(summary.inProgressIds)}>
                  <span className="mt-2 inline-block text-xs font-semibold text-[#266DD3] hover:underline">
                    View assessments in progress →
                  </span>
                </LinkComponent>
              ) : null}
            </div>

            <div className="rounded-2xl border border-[#E8EEF5] bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.035)]">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#ECFDF3] to-[#F0FDF4] text-[#12B76A]">
                  <CircleCheckBig className="size-5" />
                </span>
                <span className="text-right text-2xl font-semibold text-[#101928]">{summary.completed}</span>
              </div>
              <div className="mt-3 text-sm font-semibold text-[#344054]">My Assessments Submitted</div>
              <p className="mt-1 text-xs text-[#667085]">
                You have submitted your individual assessments for {summary.completed} charities.
              </p>
              {summary.completed > 0 ? (
                <LinkComponent to={charitiesLink(summary.completedIds)}>
                  <span className="mt-2 inline-block text-xs font-semibold text-[#266DD3] hover:underline">
                    View submitted assessments →
                  </span>
                </LinkComponent>
              ) : null}
            </div>
          </div>
        </section>

        {summary.totalCharities === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#E4E7EC] bg-white px-4 py-6 text-center text-sm text-[#667085]">
            You don&apos;t have any charities assigned to you yet.
          </div>
        ) : null}
      </div>
    </div>
  );
}
