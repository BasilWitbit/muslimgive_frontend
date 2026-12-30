'use server'
import { Data } from "@/components/use-case/UsersExpandableTable";
import { ResponseType } from "../lib/definitions";
import { _get, _patch, _post } from "@/auth";


export const getUsers = async (): Promise<ResponseType<Data[]>> => {
    const profileRes = await _get('admin/users');
    return profileRes;
}

/**
 * POST /admin/mg-member/resend-invite
 * Resend invitation email to a user
 */
export const resendInviteAction = async (email: string): Promise<ResponseType> => {
    return await _post('/admin/mg-member/resend-invite', { email });
}

/**
 * PATCH /admin/users/{id}/status
 * Activate or deactivate a user
 */
export const updateUserStatusAction = async (userId: string, isActive: boolean): Promise<ResponseType> => {
    return await _patch(`/admin/users/${userId}/status`, { isActive });
}

/**
 * PATCH /admin/users/{id}/email
 * Correct a user's email address directly, as admin — no verification step.
 */
export const updateUserEmailAction = async (userId: string, email: string): Promise<ResponseType> => {
    return await _patch(`/admin/users/${userId}/email`, { email });
}
