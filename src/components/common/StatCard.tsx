import React from 'react'
import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StatTone = {
    accent: string
    softBg: string
    iconBg: string
    iconColor: string
    glow: string
    activeRing: string
}

export type StatCardProps = {
    title: string
    value: React.ReactNode
    subtitle?: string
    icon: LucideIcon
    tone: StatTone
    active?: boolean
    onClick?: () => void
    /** Defaults to "View charities" / "Viewing this list" — override for other lists (e.g. "View audits"). */
    actionLabel?: string
    activeLabel?: string
}

/** Shared clickable metric tile — used by the PM Dashboard and the Charities page so both read as one system. */
export const StatCard = ({
    title,
    value,
    subtitle,
    icon: Icon,
    tone,
    active,
    onClick,
    actionLabel = 'View charities',
    activeLabel = 'Viewing this list',
}: StatCardProps) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={onClick ? Boolean(active) : undefined}
        className={cn(
            'group relative w-full overflow-hidden rounded-2xl border text-left outline-none transition-all duration-300',
            'bg-gradient-to-br from-white via-white to-[#F8FBFF]',
            'shadow-[0_8px_28px_rgba(15,23,42,0.04)]',
            'hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(15,23,42,0.08)]',
            'focus-visible:ring-2 focus-visible:ring-[#266DD3]/35 focus-visible:ring-offset-2',
            active
                ? cn('-translate-y-1.5 border-transparent shadow-[0_18px_40px_rgba(15,23,42,0.14)] hover:-translate-y-1.5', tone.activeRing)
                : 'border-[#E8EEF5]/90',
            onClick && 'cursor-pointer',
        )}
    >
        <div className={cn('absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r', tone.accent)} />
        <div className={cn('pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full blur-2xl', tone.glow)} />
        <div className="relative flex items-start justify-between gap-3 p-5 pt-6">
            <div className="min-w-0 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#98A2B3]">
                    {title}
                </p>
                <p className="text-[2rem] font-bold leading-none tracking-tight text-[#101928]">{value}</p>
                {subtitle ? <p className="text-xs leading-snug text-[#667085]">{subtitle}</p> : null}
                {onClick ? (
                    <span
                        className={cn(
                            'inline-flex items-center gap-1 pt-1 text-[11px] font-semibold transition-colors',
                            active ? 'text-[#266DD3]' : 'text-[#98A2B3] group-hover:text-[#266DD3]',
                        )}
                    >
                        {active ? activeLabel : actionLabel}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                ) : null}
            </div>
            <div
                className={cn(
                    'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm',
                    tone.iconBg,
                )}
            >
                <Icon className={cn('h-5 w-5', tone.iconColor)} strokeWidth={2.1} />
            </div>
        </div>
    </button>
)

export const STAT_TONES = {
    total: {
        accent: 'from-[#266DD3] via-[#5CD9F2] to-[#266DD3]',
        softBg: 'bg-[#EEF4FD]',
        iconBg: 'bg-[#EEF4FD]',
        iconColor: 'text-[#266DD3]',
        glow: 'bg-[#266DD3]/10',
        activeRing: 'ring-2 ring-[#266DD3]/25',
    },
    assigned: {
        accent: 'from-[#059669] via-[#34D399] to-[#059669]',
        softBg: 'bg-[#ECFDF3]',
        iconBg: 'bg-[#ECFDF3]',
        iconColor: 'text-[#059669]',
        glow: 'bg-[#10B981]/10',
        activeRing: 'ring-2 ring-[#10B981]/25',
    },
    inProgress: {
        accent: 'from-[#2563EB] via-[#60A5FA] to-[#2563EB]',
        softBg: 'bg-[#EFF6FF]',
        iconBg: 'bg-[#EFF6FF]',
        iconColor: 'text-[#2563EB]',
        glow: 'bg-[#3B82F6]/10',
        activeRing: 'ring-2 ring-[#3B82F6]/25',
    },
    completed: {
        accent: 'from-[#7C3AED] via-[#A78BFA] to-[#7C3AED]',
        softBg: 'bg-[#F5F3FF]',
        iconBg: 'bg-[#F5F3FF]',
        iconColor: 'text-[#7C3AED]',
        glow: 'bg-[#8B5CF6]/10',
        activeRing: 'ring-2 ring-[#8B5CF6]/25',
    },
    notStarted: {
        accent: 'from-[#B45309] via-[#F59E0B] to-[#B45309]',
        softBg: 'bg-[#FFFBEB]',
        iconBg: 'bg-[#FFFBEB]',
        iconColor: 'text-[#B45309]',
        glow: 'bg-[#F59E0B]/10',
        activeRing: 'ring-2 ring-[#F59E0B]/25',
    },
} as const satisfies Record<string, StatTone>
