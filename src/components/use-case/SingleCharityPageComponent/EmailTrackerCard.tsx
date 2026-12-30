'use client'

import React, { useState } from 'react'
import { toast } from 'sonner'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { updateCharityEmailTrackerAction } from '@/app/actions/charities'
import { PremiumSectionCard } from './CharityDetailPremium'

export type EmailTrackerValue = {
    email1Sent: boolean
    email1SentAt: string | null
    email2Sent: boolean
    email2SentAt: string | null
    email3Sent: boolean
    email3SentAt: string | null
    email4Sent: boolean
    email4SentAt: string | null
}

const EMAIL_SLOTS = [1, 2, 3, 4] as const

const todayIso = () => new Date().toISOString().slice(0, 10)

type Props = {
    charityId: string
    emailTracker?: EmailTrackerValue | null
    canEdit?: boolean
}

export default function EmailTrackerCard({ charityId, emailTracker, canEdit = true }: Props) {
    const [tracker, setTracker] = useState<EmailTrackerValue>(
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
        setTracker((prev) => ({ ...prev, [sentField]: sent, [sentAtField]: sent ? sentAt : null }))
        try {
            const res = await updateCharityEmailTrackerAction(charityId, { emailNumber, sent, sentAt })
            if (res.ok) {
                toast.success(sent ? `Email ${emailNumber} marked as sent.` : `Email ${emailNumber} marked as not sent.`)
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
        <PremiumSectionCard
            heading="Assessment Email Tracker"
            description="Record which of the 4 assessment emails have been sent to this charity, and when. For tracking only — the platform doesn't send these."
            accent="from-[#266DD3] via-[#3B82E8] to-[#5CD9F2]"
            headerAction={
                <span className="inline-flex items-center rounded-full border border-[#D9E8FB] bg-[#F8FBFF] px-2.5 py-1 text-xs font-semibold text-[#266DD3]">
                    {sentCount} of 4 sent
                </span>
            }
            collapsible
        >
            <div className="grid gap-3 sm:grid-cols-2">
                {EMAIL_SLOTS.map((n) => {
                    const sent = tracker[`email${n}Sent` as const]
                    const sentAt = tracker[`email${n}SentAt` as const]
                    const isSaving = savingEmail === n
                    return (
                        <div
                            key={n}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[#E8EEF5] bg-[#FAFBFC] px-4 py-3"
                        >
                            <div className="flex items-center gap-3">
                                <Checkbox
                                    id={`email-${n}-sent`}
                                    checked={sent}
                                    disabled={!canEdit || isSaving}
                                    onCheckedChange={(checked) => {
                                        const next = checked === true
                                        void persist(n, next, next ? (sentAt || todayIso()) : null)
                                    }}
                                />
                                <label htmlFor={`email-${n}-sent`} className="text-sm font-semibold text-[#344054]">
                                    Email {n}
                                </label>
                            </div>
                            <div className="flex items-center gap-2">
                                {sent ? (
                                    <Input
                                        type="date"
                                        value={sentAt ?? ''}
                                        disabled={!canEdit || isSaving}
                                        onChange={(e) => void persist(n, true, e.target.value || todayIso())}
                                        className="h-8 w-[150px] rounded-lg border-[#D7E2F0] bg-white text-xs"
                                        aria-label={`Email ${n} sent date`}
                                    />
                                ) : (
                                    <span className="text-xs font-medium text-[#98A2B3]">Not yet sent</span>
                                )}
                            </div>
                        </div>
                    )
                })}
            </div>
        </PremiumSectionCard>
    )
}
