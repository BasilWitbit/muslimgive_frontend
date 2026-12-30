'use client'

import React, { FC, useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Mail } from 'lucide-react'
import { toast } from 'sonner'
import { updateCharityEmailTrackerAction } from '@/app/actions/charities'
import type { SingleCharityType } from '../kanban/KanbanView'

type EmailTracker = NonNullable<SingleCharityType['emailTracker']>

const EMAIL_SLOTS = [1, 2, 3, 4] as const
const todayIso = () => new Date().toISOString().slice(0, 10)

type Props = {
    charityId: string
    emailTracker?: EmailTracker | null
    canEdit: boolean
    onChanged?: (next: EmailTracker) => void
}

const EmailTrackerPopover: FC<Props> = ({ charityId, emailTracker, canEdit, onChanged }) => {
    const [tracker, setTracker] = useState<EmailTracker>(
        emailTracker ?? {
            email1Sent: false, email1SentAt: null,
            email2Sent: false, email2SentAt: null,
            email3Sent: false, email3SentAt: null,
            email4Sent: false, email4SentAt: null,
        },
    )
    const [savingEmail, setSavingEmail] = useState<number | null>(null)

    const sentCount = EMAIL_SLOTS.filter((n) => tracker[`email${n}Sent` as const]).length

    const persist = async (emailNumber: 1 | 2 | 3 | 4, sent: boolean, sentAt: string | null) => {
        setSavingEmail(emailNumber)
        const sentField = `email${emailNumber}Sent` as const
        const sentAtField = `email${emailNumber}SentAt` as const
        const previous = tracker
        const next = { ...tracker, [sentField]: sent, [sentAtField]: sent ? sentAt : null }
        setTracker(next)
        try {
            const res = await updateCharityEmailTrackerAction(charityId, { emailNumber, sent, sentAt })
            if (res.ok) {
                onChanged?.(next)
            } else {
                setTracker(previous)
                toast.error(res.message || 'Failed to update email tracker')
            }
        } catch (error) {
            console.error(error)
            setTracker(previous)
            toast.error('Failed to update email tracker')
        } finally {
            setSavingEmail(null)
        }
    }

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    aria-label={`${sentCount} of 4 assessment emails sent`}
                    className="flex max-w-full items-center gap-1 overflow-hidden whitespace-nowrap rounded-full border border-[#DDE7F3] bg-white px-2 py-0.5 text-[9px] font-semibold text-[#344054] shadow-sm transition-colors hover:border-[#BFD7F8] hover:bg-[#F8FBFF]"
                    onClick={(e) => e.stopPropagation()}
                >
                    <Mail className="h-3 w-3 shrink-0 text-[#266DD3]" />
                    <span className="truncate">{sentCount}/4 sent</span>
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-64 overflow-hidden rounded-2xl border-[#E8EEF5] p-0 shadow-[0_18px_50px_rgba(15,23,42,0.12)]" align="start" onClick={(e) => e.stopPropagation()}>
                <div className="border-b border-[#E8EEF5] bg-gradient-to-br from-[#F8FBFF] to-white px-3 py-2.5">
                    <span className="text-xs font-semibold text-[#101928]">Assessment Email Tracker</span>
                </div>
                <div className="flex flex-col gap-2 p-3">
                    {EMAIL_SLOTS.map((n) => {
                        const sent = tracker[`email${n}Sent` as const]
                        const sentAt = tracker[`email${n}SentAt` as const]
                        const isSaving = savingEmail === n
                        return (
                            <div key={n} className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        checked={sent}
                                        disabled={!canEdit || isSaving}
                                        onCheckedChange={(checked) => {
                                            const next = checked === true
                                            void persist(n, next, next ? (sentAt || todayIso()) : null)
                                        }}
                                    />
                                    <span className="text-xs font-medium text-[#344054]">Email {n}</span>
                                </div>
                                {sent ? (
                                    <Input
                                        type="date"
                                        value={sentAt ?? ''}
                                        disabled={!canEdit || isSaving}
                                        onChange={(e) => void persist(n, true, e.target.value || todayIso())}
                                        className="h-7 w-[128px] rounded-lg border-[#D7E2F0] bg-white text-[10px]"
                                        onClick={(e) => e.stopPropagation()}
                                    />
                                ) : (
                                    <span className="text-[10px] text-[#98A2B3]">Not sent</span>
                                )}
                            </div>
                        )
                    })}
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default EmailTrackerPopover
