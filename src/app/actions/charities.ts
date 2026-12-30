'use server'

import { _delete, _get, _getWithAccessToken, _patch, _post, authAdapter } from "@/auth";
import { ResponseType } from "../lib/definitions";
import type { CountriesInKebab } from "@/components/common/CountrySelectComponent/countries.types";
import type { FinalRatingSummary } from "@/lib/audit-scoring";
import { unstable_cache } from 'next/cache';

/**
 * Filter and Pagination Params for List Charities
 */
export type ListCharitiesParams = {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: 'createdAt' | 'name' | 'updatedAt' | 'auditsCompleted' | 'firstAssignedAt';
    order?: 'ASC' | 'DESC';
    status?: string[];
    isActive?: boolean;
    isDeleted?: boolean;
    startDate?: string;
    endDate?: string;
    createdByUserId?: string;
    doesCharityGiveZakat?: boolean;
    isIslamic?: boolean;
    categories?: string[];
    countryCode?: CountriesInKebab;
    pendingEligibilitySource?: string;
    coreArea1Status?: 'completed' | 'not-completed';
    coreArea2Status?: 'completed' | 'not-completed';
    coreArea3Status?: 'completed' | 'not-completed';
    coreArea4Status?: 'completed' | 'not-completed';
    progress?: 'assigned' | 'in_progress' | 'completed' | 'not_started';
    /** "Submitted by" search — which area to check; must be paired with submittedByUserIds. */
    submittedByCoreArea?: 1 | 2 | 3 | 4;
    submittedByUserIds?: string[];
    /** Restrict to this specific set of charity IDs — used by dashboard cards that link to a pre-computed list. */
    ids?: string[];
}

/**
 * Payload for Creating a Charity
 */
export type CreateCharityPayload = {
    name: string;
    logoUrl?: string | null;
    websiteUrl?: string | null;
    assessmentRequested: boolean;
    assessmentRequestedNote?: string | null;
    isIslamic: boolean;
    doesCharityGiveZakat: boolean;
    startDate?: string | null;
    startYear?: number | null;
    category: string;
    countryCode: CountriesInKebab;
    /** Whether the charity is registered with its country's regulator at all. Defaults to true. */
    isRegistered?: boolean;
    ukCharityNumber?: string | null;
    ukCharityCommissionUrl?: string | null;
    caRegistrationNumber?: string | null;
    caCraUrl?: string | null;
    usEin?: string | null;
    usIrsUrl?: string | null;
    ceoName?: string | null;
    submittedByName?: string | null;
    submittedByEmail?: string | null;
    annualRevenue?: number | null;
    revenueThresholdBand?: 'above' | 'below' | 'unknown' | null;
    eligibilityRevenueOverride?: boolean;
    eligibilityRevenueOverrideReason?: string | null;
    isEligible: boolean;
    /** Conflict of interest: user ids who must never be assignable as an assessor on this charity. */
    excludedAssessorIds?: string[];
}


/**
 * GET /charities
 * Lists all charities with pagination and filters
 */
export const listCharitiesAction = async (params: ListCharitiesParams, useCache = false): Promise<ResponseType> => {
    const query = new URLSearchParams();

    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());
    if (params.search) query.append('search', params.search);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.order) query.append('order', params.order);
    if (params.isActive !== undefined) query.append('isActive', params.isActive.toString());
    if (params.isDeleted !== undefined) query.append('isDeleted', params.isDeleted.toString());
    if (params.startDate) query.append('startDate', params.startDate);
    if (params.endDate) query.append('endDate', params.endDate);
    if (params.createdByUserId) query.append('createdByUserId', params.createdByUserId);
    if (params.doesCharityGiveZakat !== undefined) query.append('doesCharityGiveZakat', params.doesCharityGiveZakat.toString());
    if (params.isIslamic !== undefined) query.append('isIslamic', params.isIslamic.toString());

    if (params.status && params.status.length > 0) {
        query.append('status', params.status.join(','));
    }

    if (params.categories && params.categories.length > 0) {
        query.append('categories', params.categories.join(','));
    }
    if (params.countryCode) query.append('countryCode', params.countryCode);
    if (params.pendingEligibilitySource) {
        query.append('pendingEligibilitySource', params.pendingEligibilitySource);
    }
    if (params.coreArea1Status) query.append('coreArea1Status', params.coreArea1Status);
    if (params.coreArea2Status) query.append('coreArea2Status', params.coreArea2Status);
    if (params.coreArea3Status) query.append('coreArea3Status', params.coreArea3Status);
    if (params.coreArea4Status) query.append('coreArea4Status', params.coreArea4Status);
    if (params.progress) query.append('progress', params.progress);
    if (params.submittedByCoreArea) query.append('submittedByCoreArea', params.submittedByCoreArea.toString());
    if (params.submittedByUserIds && params.submittedByUserIds.length > 0) {
        query.append('submittedByUserIds', params.submittedByUserIds.join(','));
    }
    if (params.ids && params.ids.length > 0) {
        query.append('ids', params.ids.join(','));
    }

    const endpoint = `/charities?${query.toString()}`;

    // Cache pending eligibility count for dashboard (30 second cache)
    if (useCache && params.status?.includes('pending-eligibility') && params.limit === 1) {
        const accessToken = await authAdapter.getToken();
        if (!accessToken) {
            return { ok: false, payload: null, unauthenticated: true, message: 'Unauthorized' };
        }
        const getCachedPendingCount = unstable_cache(
            async (token: string) => _getWithAccessToken(endpoint, token),
            ['pending-eligibility-count'],
            { revalidate: 30, tags: ['charities-pending'] }
        );
        return await getCachedPendingCount(accessToken);
    }

    return await _get(endpoint);
}

/**
 * GET /charities/deleted
 * Lists deleted charities with pagination and filters
 */
export const listDeletedCharitiesAction = async (params: ListCharitiesParams): Promise<ResponseType> => {
    const query = new URLSearchParams();

    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());
    if (params.search) query.append('search', params.search);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.order) query.append('order', params.order);
    if (params.startDate) query.append('startDate', params.startDate);
    if (params.endDate) query.append('endDate', params.endDate);
    if (params.createdByUserId) query.append('createdByUserId', params.createdByUserId);
    if (params.doesCharityGiveZakat !== undefined) query.append('doesCharityGiveZakat', params.doesCharityGiveZakat.toString());
    if (params.isIslamic !== undefined) query.append('isIslamic', params.isIslamic.toString());

    if (params.status && params.status.length > 0) {
        query.append('status', params.status.join(','));
    }

    if (params.categories && params.categories.length > 0) {
        query.append('categories', params.categories.join(','));
    }
    if (params.pendingEligibilitySource) {
        query.append('pendingEligibilitySource', params.pendingEligibilitySource);
    }

    const endpoint = `/charities/deleted?${query.toString()}`;
    return await _get(endpoint);
}

export type ViewAsCandidate = {
    id: string
    email: string
    firstName?: string
    lastName?: string
    roles: string[]
}

/**
 * GET /charities/view-as/assessors
 * Admins only: users previewable via "View as" on the Charities page.
 */
export const listViewAsCandidatesAction = async (): Promise<ResponseType> => {
    return await _get('/charities/view-as/assessors');
}

/**
 * GET /charities/view-as/{userId}
 * Admins only: the Charities list exactly as that user would see it.
 */
export const getCharitiesViewAsAction = async (userId: string, params: ListCharitiesParams): Promise<ResponseType> => {
    const query = new URLSearchParams();

    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());
    if (params.search) query.append('search', params.search);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.order) query.append('order', params.order);
    if (params.isActive !== undefined) query.append('isActive', params.isActive.toString());
    if (params.startDate) query.append('startDate', params.startDate);
    if (params.endDate) query.append('endDate', params.endDate);
    if (params.doesCharityGiveZakat !== undefined) query.append('doesCharityGiveZakat', params.doesCharityGiveZakat.toString());
    if (params.isIslamic !== undefined) query.append('isIslamic', params.isIslamic.toString());
    if (params.status && params.status.length > 0) query.append('status', params.status.join(','));
    if (params.categories && params.categories.length > 0) query.append('categories', params.categories.join(','));
    if (params.countryCode) query.append('countryCode', params.countryCode);
    if (params.coreArea1Status) query.append('coreArea1Status', params.coreArea1Status);
    if (params.coreArea2Status) query.append('coreArea2Status', params.coreArea2Status);
    if (params.coreArea3Status) query.append('coreArea3Status', params.coreArea3Status);
    if (params.coreArea4Status) query.append('coreArea4Status', params.coreArea4Status);
    if (params.progress) query.append('progress', params.progress);
    if (params.submittedByCoreArea) query.append('submittedByCoreArea', params.submittedByCoreArea.toString());
    if (params.submittedByUserIds && params.submittedByUserIds.length > 0) {
        query.append('submittedByUserIds', params.submittedByUserIds.join(','));
    }

    const endpoint = `/charities/view-as/${userId}?${query.toString()}`;
    return await _get(endpoint);
}

/**
 * GET /charities/{id}
 * Fetches a single charity by ID
 */
export const getCharityAction = async (id: string): Promise<ResponseType> => {
    return await _get(`/charities/${id}`);
}

/**
 * POST /charities/upload-logo
 * Uploads a charity logo and returns the URL
 */
export const uploadCharityLogoAction = async (file: File): Promise<ResponseType> => {
    const formData = new FormData();
    formData.append('file', file);
    return await _post('/charities/upload-logo', formData);
}

/**
 * POST /charities
 * Creates a new charity
 */
export const createCharityAction = async (payload: CreateCharityPayload): Promise<ResponseType> => {
    return await _post('/charities', payload);
}

/**
 * PATCH /charities/{id}
 * Updates charity details
 */
export type UpdateCharityPayload = {
    name?: string | null;
    category?: string | null;
    isIslamic?: boolean | null;
    doesCharityGiveZakat?: boolean | null;
    assessmentRequested?: boolean;
    assessmentRequestedNote?: string | null;
    annualRevenue?: number | null;
    revenueThresholdBand?: 'above' | 'below' | 'unknown' | null;
    logoUrl?: string | null;
    websiteUrl?: string | null;
    countryCode?: CountriesInKebab | null;
    startDate?: string | null;
    startYear?: number | null;
    ceoName?: string | null;
    submittedByName?: string | null;
    submittedByEmail?: string | null;
    ukCharityCommissionUrl?: string | null;
    caCraUrl?: string | null;
    usIrsUrl?: string | null;
    usEin?: string | null;
    ukCharityNumber?: string | null;
    caRegistrationNumber?: string | null;
    profilePublishedAt?: string | null;
    isRegistered?: boolean;
}

export const updateCharityAction = async (id: string, payload: UpdateCharityPayload): Promise<ResponseType> => {
    return await _patch(`/charities/${id}`, payload);
}

export const setCharityAssessmentPausedAction = async (id: string, paused: boolean): Promise<ResponseType> => {
    return await _patch(`/charities/${id}/assessment-pause`, { paused });
}

/**
 * DELETE /charities/{id}
 * Deletes a charity
 */
export const deleteCharityAction = async (id: string): Promise<ResponseType> => {
    return await _delete(`/charities/${id}`);
}

/**
 * PATCH /charities/{id}/restore
 * Restores a deleted charity
 */
export const restoreCharityAction = async (id: string): Promise<ResponseType> => {
    return await _patch(`/charities/${id}/restore`, {});
}

/**
 * PATCH /charities/{charityId}/assignments
 * Assigns or removes roles for users in a charity
 */
export type AssignRolePayload = {
    userId: string;
    add?: string[];
    remove?: string[];
}[]

export const assignRolesToCharityAction = async (charityId: string, payload: AssignRolePayload): Promise<ResponseType> => {
    return await _patch(`/charities/${charityId}/assign`, { assignments: payload });
}

/**
 * PATCH /charities/{charityId}/assign (Role-Centric Bulk Assignment)
 * Replaces full list of users for specific roles in a charity
 */
export type RoleAssignment = {
    role: 'project-manager' | 'finance-assessor' | 'zakat-assessor' | 'finance-auditor' | 'zakat-auditor' | 'read-only' | string;
    userIds: string[];
}

export type AssignRolesByRolePayload = {
    roleAssignments: RoleAssignment[];
}

export const assignRolesByRoleToCharityAction = async (charityId: string, payload: AssignRolesByRolePayload): Promise<ResponseType> => {
    return await _patch(`/charities/${charityId}/assign`, payload);
}

/**
 * PATCH /charities/{charityId}/assign
 * Reassigns a single role to a specific user (optionally removing from others)
 */
export type ReassignRolePayload = {
    userId: string;
    role: 'project-manager' | 'finance-assessor' | 'zakat-assessor';
    removeUserIds?: string[];
}

export const reassignRoleToCharityAction = async (charityId: string, payload: ReassignRolePayload): Promise<ResponseType> => {
    const assignments = [
        ...(payload.removeUserIds ?? []).map(userId => ({
            userId,
            remove: [payload.role],
        })),
        {
            userId: payload.userId,
            add: [payload.role],
        },
    ];
    return await _patch(`/charities/${charityId}/assign`, { assignments });
}

/**
 * PATCH /charities/{id}/eligibility
 * Manually update eligibility for a charity
 */
export type UpdateEligibilityPayload = {
    isEligible: boolean;
    overrideReason?: string;
    ineligibilityReason?: string;
}

export const updateCharityEligibilityAction = async (charityId: string, payload: UpdateEligibilityPayload): Promise<ResponseType> => {
    return await _patch(`/charities/${charityId}/eligibility`, payload);
}

/**
 * PATCH /charities/{id}/approve
 * Records manual approval. The workflow pauses here; email sequencing is deferred.
 */
export const approveCharityAction = async (charityId: string): Promise<ResponseType> => {
    return await _patch(`/charities/${charityId}/approve`, {});
}

/**
 * GET /charities/{id}/report
 * Returns report data for a charity
 */
export const getCharityReportAction = async (charityId: string): Promise<ResponseType> => {
    return await _get(`/charities/${charityId}/report`);
}

/**
 * Final rating exactly as shown on the charity report. Returns only the rating,
 * so area scores the viewer may not see never reach the browser.
 */
export const getCharityFinalRatingAction = async (charityId: string): Promise<FinalRatingSummary | null> => {
    const res = await getCharityReportAction(charityId);
    const finalRating = res.ok ? res.payload?.data?.data?.summary?.finalRating : null;
    if (!finalRating) return null;
    return { rating: finalRating.rating, totalScore: finalRating.totalScore ?? null };
}

/**
 * GET /charities/{id}/comments
 * Returns comments for a charity
 */
export const listCharityCommentsAction = async (charityId: string): Promise<ResponseType> => {
    return await _get(`/charities/${charityId}/comments`);
}

/**
 * POST /charities/{id}/comments
 * Adds a comment to a charity
 */
export type CreateCharityCommentPayload = {
    message: string;
}

export const addCharityCommentAction = async (charityId: string, payload: CreateCharityCommentPayload): Promise<ResponseType> => {
    return await _post(`/charities/${charityId}/comments`, payload);
}

/**
 * POST /charities/{id}/reassess
 * Starts a reassessment cycle
 */
export const startCharityReassessmentAction = async (charityId: string): Promise<ResponseType> => {
    return await _post(`/charities/${charityId}/reassess`, {});
}

/**
 * POST /report
 * Sends bulk email to selected charities
 */
export type SendBulkEmailPayload = {
    charities: string[];
}

export const sendBulkEmailReportAction = async (payload: SendBulkEmailPayload): Promise<ResponseType> => {
    return await _post('/report', payload);
}


/**
 * GET /admin/charities/dashboard-metrics
 * Fetches aggregated KPI metrics for the PM dashboard.
 */
export type DashboardMetricsPeriod = {
    periodType?: 'month' | 'year';
    year?: number;
    /** 1-12, only relevant when periodType is 'month'. */
    month?: number;
}

export const getDashboardMetricsAction = async (
    period: DashboardMetricsPeriod = {},
): Promise<ResponseType> => {
    const query = new URLSearchParams();
    if (period.periodType) query.append('periodType', period.periodType);
    if (period.year) query.append('year', String(period.year));
    if (period.month) query.append('month', String(period.month));
    return await _get(`/admin/charities/dashboard-metrics?${query.toString()}`);
}

/**
 * GET /admin/charities/dashboard-assessments
 * PM dashboard assessment charities list with scores and filters.
 */
export type DashboardAssessmentsParams = {
    page?: number;
    limit?: number;
    search?: string;
    progress?: 'all' | 'assigned' | 'in_progress' | 'completed' | 'not_started';
    countryCode?: string;
    completedFrom?: string;
    completedTo?: string;
    minOverall?: number;
    /** Outcome bands per area — Charity Legitimacy has no "Needs Improvement", Financial Accountability has no "Moderate". */
    outcomeCore1?: 'Strong' | 'Moderate' | 'Concern';
    outcomeCore2?: 'Strong' | 'Needs Improvement' | 'Concern';
    outcomeCore3?: 'Strong' | 'Moderate' | 'Needs Improvement' | 'Concern';
    outcomeCore4?: 'Strong' | 'Moderate' | 'Needs Improvement' | 'Concern';
    sortBy?: 'createdAt' | 'updatedAt' | 'overallScorePercent' | 'completedAt' | 'name';
    order?: 'ASC' | 'DESC';
    topRated?: boolean;
    status?: 'pending-admin-review';
}

export const getDashboardAssessmentsAction = async (
    params: DashboardAssessmentsParams = {},
): Promise<ResponseType> => {
    const query = new URLSearchParams();
    if (params.page) query.append('page', String(params.page));
    if (params.limit) query.append('limit', String(params.limit));
    if (params.search) query.append('search', params.search);
    if (params.progress) query.append('progress', params.progress);
    if (params.countryCode) query.append('countryCode', params.countryCode);
    if (params.completedFrom) query.append('completedFrom', params.completedFrom);
    if (params.completedTo) query.append('completedTo', params.completedTo);
    if (params.minOverall != null) query.append('minOverall', String(params.minOverall));
    if (params.outcomeCore1) query.append('outcomeCore1', params.outcomeCore1);
    if (params.outcomeCore2) query.append('outcomeCore2', params.outcomeCore2);
    if (params.outcomeCore3) query.append('outcomeCore3', params.outcomeCore3);
    if (params.outcomeCore4) query.append('outcomeCore4', params.outcomeCore4);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.order) query.append('order', params.order);
    if (params.topRated != null) query.append('topRated', String(params.topRated));
    if (params.status) query.append('status', params.status);
    return await _get(`/admin/charities/dashboard-assessments?${query.toString()}`);
}

export type CheckCharityDuplicateParams = {
    name?: string
    countryCode?: CountriesInKebab | ''
    regNumber?: string
}

export type CharityDuplicateMatch = { id: string; name: string }

export type CheckCharityDuplicateResult = {
    nameMatch: CharityDuplicateMatch | null
    regNumberMatch: CharityDuplicateMatch | null
}

/**
 * Live duplicate check for the create-charity form — flags an existing charity
 * with the same name and/or the same registration number before submitting.
 */
export const checkCharityDuplicateAction = async (
    params: CheckCharityDuplicateParams,
): Promise<ResponseType> => {
    const query = new URLSearchParams()
    if (params.name?.trim()) query.append('name', params.name.trim())
    if (params.countryCode) query.append('countryCode', params.countryCode)
    if (params.regNumber?.trim()) query.append('regNumber', params.regNumber.trim())
    return await _get(`/charities/check-duplicate?${query.toString()}`)
}

export type ActivityFeedParams = {
    page?: number
    limit?: number
    assessorId?: string
    coreArea?: 1 | 2 | 3 | 4
    charityId?: string
    from?: string
    to?: string
}

/**
 * GET /charities/activity-feed
 * Admins/OMs only: who completed which assessment area, for which charity, and when.
 */
export const getActivityFeedAction = async (params: ActivityFeedParams): Promise<ResponseType> => {
    const query = new URLSearchParams()
    if (params.page) query.append('page', params.page.toString())
    if (params.limit) query.append('limit', params.limit.toString())
    if (params.assessorId) query.append('assessorId', params.assessorId)
    if (params.coreArea) query.append('coreArea', params.coreArea.toString())
    if (params.charityId) query.append('charityId', params.charityId)
    if (params.from) query.append('from', params.from)
    if (params.to) query.append('to', params.to)
    return await _get(`/charities/activity-feed?${query.toString()}`)
}

export type EmailTrackerUpdatePayload = {
    emailNumber: 1 | 2 | 3 | 4
    sent: boolean
    sentAt?: string | null
}

/**
 * PATCH /charities/{id}/email-tracker
 * Manual "did we send this charity its assessment emails" tracker — record-keeping only.
 */
export const updateCharityEmailTrackerAction = async (
    charityId: string,
    payload: EmailTrackerUpdatePayload,
): Promise<ResponseType> => {
    return await _patch(`/charities/${charityId}/email-tracker`, payload)
}

export type BulkEmailTrackerUpdatePayload = {
    charityIds: string[]
    emailNumber: 1 | 2 | 3 | 4
    sent: boolean
    sentAt?: string | null
}

/**
 * PATCH /charities/email-tracker/bulk
 * Marks the same email as sent (or not), on the same date, across many charities at once.
 */
export const bulkUpdateCharityEmailTrackerAction = async (
    payload: BulkEmailTrackerUpdatePayload,
): Promise<ResponseType> => {
    return await _patch(`/charities/email-tracker/bulk`, payload)
}

