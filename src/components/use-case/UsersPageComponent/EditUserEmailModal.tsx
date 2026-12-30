'use client'

import React, { FC, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ControlledTextFieldComponent } from '@/components/common/TextFieldComponent/ControlledTextFieldComponent'
import ModelComponentWithExternalControl from '@/components/common/ModelComponent/ModelComponentWithExternalControl'
import { updateUserEmailAction } from '@/app/actions/admin'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type IProps = {
    userId: string
    userName: string
    currentEmail: string
    open: boolean
    onOpenChange: (open: boolean) => void
}

const EditUserEmailModal: FC<IProps> = ({ userId, userName, currentEmail, open, onOpenChange }) => {
    const router = useRouter()
    const [email, setEmail] = useState(currentEmail)
    const [error, setError] = useState('')
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        if (open) {
            setEmail(currentEmail)
            setError('')
        }
    }, [open, currentEmail])

    const handleSave = async () => {
        const trimmed = email.trim().toLowerCase()
        if (!emailRegex.test(trimmed)) {
            setError('Enter a valid email address')
            return
        }
        if (trimmed === currentEmail.trim().toLowerCase()) {
            toast.info('No changes to save')
            onOpenChange(false)
            return
        }

        setSaving(true)
        try {
            const res = await updateUserEmailAction(userId, trimmed)
            if (res.ok) {
                toast.success('Email updated successfully')
                router.refresh()
                onOpenChange(false)
            } else {
                toast.error(res.message || 'Failed to update email')
            }
        } catch (error) {
            console.error('Failed to update email', error)
            toast.error('An unexpected error occurred')
        } finally {
            setSaving(false)
        }
    }

    return (
        <ModelComponentWithExternalControl
            open={open}
            onOpenChange={onOpenChange}
            title={`Edit Email for ${userName}`}
            description="Update this user's login email address directly. They'll need to sign in with the new address next time — any current sessions will be signed out."
        >
            <div className="flex flex-col gap-4 py-4">
                <div>
                    <ControlledTextFieldComponent
                        label="Email address"
                        type="email"
                        value={email}
                        onChange={(e) => {
                            setEmail(e.target.value)
                            setError('')
                        }}
                        placeholder="name@example.com"
                    />
                    {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
                </div>

                <div className="flex justify-end gap-3">
                    <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                        Cancel
                    </Button>
                    <Button variant="primary" onClick={handleSave} disabled={saving}>
                        {saving ? 'Saving...' : 'Save Changes'}
                    </Button>
                </div>
            </div>
        </ModelComponentWithExternalControl>
    )
}

export default EditUserEmailModal
