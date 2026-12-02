import {
  getItem,
  MAX_PAUSE_SECONDS,
  MIN_PAUSE_SECONDS,
  PAUSE_SECONDS_STEP,
  setItem,
} from './storage'

export const APP_LIMIT_APPROVAL_BASE_URL = 'https://app-limit-approval-server.vercel.app/'
export const PENDING_LIMIT_REQUESTS_STORAGE_KEY = 'glacier_pending_app_limit_requests_v1'
export const PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY = 'glacier_pending_focus_pause_requests_v1'
export const PENDING_FRIEND_CONTROL_REQUEST_STORAGE_KEY =
  'glacier_pending_friend_control_request_v1'
export const PENDING_PAUSE_COUNTDOWN_REQUEST_STORAGE_KEY =
  'glacier_pending_pause_countdown_request_v1'
export const TASK_REWARD_REQUEST_STORAGE_KEY = 'glacier_task_reward_request_v1'
export const NETWORK_ERROR_MESSAGE =
  'You need approval for this change. The app could not connect to the server to get permission; please contact the developers.'

export type LimitTarget = number | null

export interface PendingLimitRequest {
  packageName: string
  appName: string
  currentLimit: LimitTarget
  targetLimit: LimitTarget
  message: string
  submittedAt: number
  lastStatusError: string | null
  submissionAttempts?: number
  lastSubmissionError?: string | null
}

export type PendingLimitRequests = Record<string, PendingLimitRequest>

export interface PendingFocusPauseRequest {
  packageName: string
  appName: string
  requestType: 'focus_pause'
  currentPauseEnabled: true
  targetPauseEnabled: false
  message: string
  submittedAt: number
  lastStatusError: string | null
  submissionAttempts?: number
  lastSubmissionError?: string | null
}

export type PendingFocusPauseRequests = Record<string, PendingFocusPauseRequest>

export interface FriendControlDisableRequest {
  requestType: 'friend_control'
  currentEnabled: true
  targetEnabled: false
  message: string
}

export interface PendingFriendControlDisableRequest extends FriendControlDisableRequest {
  submittedAt: number
  lastStatusError: string | null
}

export interface PendingPauseCountdownRequest {
  requestType: 'pause_countdown'
  currentPauseSeconds: number
  targetPauseSeconds: number
  message: string
  submittedAt: number
  lastStatusError: string | null
  submissionAttempts?: number
  lastSubmissionError?: string | null
}

export interface PendingTaskRewardRequest {
  requestType: 'task_reward'
  cycleId: string
  attemptId: string
  completedTaskCount: 5
  message: string
  submittedAt: number
  status: 'pending' | 'approved' | 'rejected'
  rewarded: boolean
  lastStatusError: string | null
  submissionAttempts?: number
  lastSubmissionError?: string | null
}

export interface LimitRequestStatusResult {
  status: 'pending' | 'approved' | 'rejected'
  errorCode?: string
}

export class LimitRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const MAX_SUBMISSION_ATTEMPTS = 5

export interface SubmissionStateChange {
  submissionAttempts: number
  lastSubmissionError: string | null
}

function isValidPersistedLimit(limit: unknown): limit is LimitTarget {
  return (
    limit === null ||
    (typeof limit === 'number' && Number.isInteger(limit) && limit >= 5 && limit <= 240)
  )
}

async function submitWithRetries(
  submitOnce: () => Promise<void>,
  onStateChange?: (state: SubmissionStateChange) => void,
): Promise<void> {
  let lastError: LimitRequestError | null = null

  for (
    let submissionAttempts = 1;
    submissionAttempts <= MAX_SUBMISSION_ATTEMPTS;
    submissionAttempts++
  ) {
    onStateChange?.({ submissionAttempts, lastSubmissionError: null })
    try {
      await submitOnce()
      onStateChange?.({ submissionAttempts, lastSubmissionError: null })
      return
    } catch (error) {
      lastError =
        error instanceof LimitRequestError
          ? error
          : new LimitRequestError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE)
      onStateChange?.({
        submissionAttempts,
        lastSubmissionError: lastError.code,
      })
    }
  }

  throw lastError ?? new LimitRequestError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE)
}

type ApprovalRequestIdentity = Readonly<Record<string, string | number | boolean | null>>

const inFlightSubmissions = new Map<string, Promise<void>>()

function requestIdentityKey(identity: ApprovalRequestIdentity): string {
  return JSON.stringify(
    Object.entries(identity).sort(([first], [second]) => first.localeCompare(second)),
  )
}

function submitTrackedApprovalRequest(
  identity: ApprovalRequestIdentity,
  payload: object,
  onStateChange?: (state: SubmissionStateChange) => void,
): Promise<void> {
  const key = requestIdentityKey(identity)
  const existing = inFlightSubmissions.get(key)
  if (existing) return existing

  const submission = Promise.resolve().then(() =>
    submitWithRetries(() => postApprovalRequest(payload), onStateChange),
  )
  inFlightSubmissions.set(key, submission)
  const clearSubmission = () => {
    if (inFlightSubmissions.get(key) === submission) inFlightSubmissions.delete(key)
  }
  void submission.then(clearSubmission, clearSubmission)
  return submission
}

async function waitForInFlightSubmission(
  identity: ApprovalRequestIdentity,
): Promise<string | null> {
  const submission = inFlightSubmissions.get(requestIdentityKey(identity))
  if (!submission) return null
  try {
    await submission
    return null
  } catch (error) {
    return error instanceof LimitRequestError ? error.code : 'NETWORK_ERROR'
  }
}

function limitRequestIdentity(request: PendingLimitRequest): ApprovalRequestIdentity {
  return {
    requestType: 'app_limit',
    packageName: request.packageName,
    appName: request.appName,
    currentLimit: request.currentLimit,
    targetLimit: request.targetLimit,
  }
}

function focusPauseRequestIdentity(request: PendingFocusPauseRequest): ApprovalRequestIdentity {
  return {
    requestType: 'focus_pause',
    packageName: request.packageName,
    appName: request.appName,
    currentPauseEnabled: request.currentPauseEnabled,
    targetPauseEnabled: request.targetPauseEnabled,
  }
}

function friendControlRequestIdentity(
  request: FriendControlDisableRequest,
): ApprovalRequestIdentity {
  return {
    requestType: request.requestType,
    currentEnabled: request.currentEnabled,
    targetEnabled: request.targetEnabled,
  }
}

function pauseCountdownRequestIdentity(
  request: PendingPauseCountdownRequest,
): ApprovalRequestIdentity {
  return {
    requestType: request.requestType,
    currentPauseSeconds: request.currentPauseSeconds,
    targetPauseSeconds: request.targetPauseSeconds,
  }
}

function taskRewardRequestIdentity(request: PendingTaskRewardRequest): ApprovalRequestIdentity {
  return {
    requestType: request.requestType,
    cycleId: request.cycleId,
    attemptId: request.attemptId,
    completedTaskCount: request.completedTaskCount,
  }
}

export function formatLimitTarget(limit: LimitTarget): string {
  if (limit === null) return 'No limit'
  const hours = Math.floor(limit / 60)
  const minutes = limit % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

export function isWeakenedLimit(currentLimit: LimitTarget, targetLimit: LimitTarget): boolean {
  if (currentLimit === targetLimit) return false
  if (currentLimit === null) return false
  if (targetLimit === null) return true
  return targetLimit > currentLimit
}

export function createLimitRequestMessage(
  appName: string,
  currentLimit: LimitTarget,
  targetLimit: LimitTarget,
): string {
  return `App limit change request: ${appName}. Current limit: ${formatLimitTarget(currentLimit)}. Requested limit: ${formatLimitTarget(targetLimit)}.`
}

export function parsePendingLimitRequests(raw: string | null | undefined): PendingLimitRequests {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const requests: PendingLimitRequests = {}
    for (const [packageName, value] of Object.entries(parsed)) {
      if (typeof value !== 'object' || value === null) continue
      const request = value as Partial<PendingLimitRequest>
      if (
        typeof request.packageName !== 'string' ||
        request.packageName !== packageName ||
        typeof request.appName !== 'string' ||
        typeof request.message !== 'string' ||
        typeof request.submittedAt !== 'number' ||
        !isValidPersistedLimit(request.currentLimit) ||
        !isValidPersistedLimit(request.targetLimit)
      ) {
        continue
      }
      requests[packageName] = {
        packageName: request.packageName,
        appName: request.appName,
        currentLimit: request.currentLimit,
        targetLimit: request.targetLimit,
        message: request.message,
        submittedAt: request.submittedAt,
        lastStatusError:
          typeof request.lastStatusError === 'string' ? request.lastStatusError : null,
        ...(typeof request.submissionAttempts === 'number'
          ? {
              submissionAttempts: Math.min(
                MAX_SUBMISSION_ATTEMPTS,
                Math.max(0, Math.floor(request.submissionAttempts)),
              ),
            }
          : {}),
        ...(typeof request.lastSubmissionError === 'string'
          ? { lastSubmissionError: request.lastSubmissionError }
          : {}),
      }
    }
    return requests
  } catch {
    return {}
  }
}

export async function loadPendingLimitRequests(): Promise<PendingLimitRequests> {
  return parsePendingLimitRequests(await getItem(PENDING_LIMIT_REQUESTS_STORAGE_KEY))
}

export async function savePendingLimitRequests(requests: PendingLimitRequests): Promise<void> {
  await setItem(PENDING_LIMIT_REQUESTS_STORAGE_KEY, JSON.stringify(requests))
}

export function parsePendingFocusPauseRequests(
  raw: string | null | undefined,
): PendingFocusPauseRequests {
  if (!raw) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const requests: PendingFocusPauseRequests = {}
    for (const [packageName, value] of Object.entries(parsed)) {
      if (typeof value !== 'object' || value === null) continue
      const request = value as Partial<PendingFocusPauseRequest>
      if (
        typeof request.packageName !== 'string' ||
        request.packageName !== packageName ||
        typeof request.appName !== 'string' ||
        request.requestType !== 'focus_pause' ||
        request.currentPauseEnabled !== true ||
        request.targetPauseEnabled !== false ||
        typeof request.message !== 'string' ||
        typeof request.submittedAt !== 'number'
      ) {
        continue
      }
      requests[packageName] = {
        packageName: request.packageName,
        appName: request.appName,
        requestType: 'focus_pause',
        currentPauseEnabled: true,
        targetPauseEnabled: false,
        message: request.message,
        submittedAt: request.submittedAt,
        lastStatusError:
          typeof request.lastStatusError === 'string' ? request.lastStatusError : null,
        ...(typeof request.submissionAttempts === 'number'
          ? {
              submissionAttempts: Math.min(
                MAX_SUBMISSION_ATTEMPTS,
                Math.max(0, Math.floor(request.submissionAttempts)),
              ),
            }
          : {}),
        ...(typeof request.lastSubmissionError === 'string'
          ? { lastSubmissionError: request.lastSubmissionError }
          : {}),
      }
    }
    return requests
  } catch {
    return {}
  }
}

export async function loadPendingFocusPauseRequests(): Promise<PendingFocusPauseRequests> {
  return parsePendingFocusPauseRequests(await getItem(PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY))
}

export async function savePendingFocusPauseRequests(
  requests: PendingFocusPauseRequests,
): Promise<void> {
  await setItem(PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY, JSON.stringify(requests))
}

export function parsePendingPauseCountdownRequest(
  raw: string | null | undefined,
): PendingPauseCountdownRequest | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const request = parsed as Partial<PendingPauseCountdownRequest>
    const isValidPauseSeconds = (seconds: unknown): seconds is number =>
      typeof seconds === 'number' &&
      Number.isInteger(seconds) &&
      seconds >= MIN_PAUSE_SECONDS &&
      seconds <= MAX_PAUSE_SECONDS &&
      seconds % PAUSE_SECONDS_STEP === 0
    if (
      request.requestType !== 'pause_countdown' ||
      !isValidPauseSeconds(request.currentPauseSeconds) ||
      !isValidPauseSeconds(request.targetPauseSeconds) ||
      request.targetPauseSeconds >= request.currentPauseSeconds ||
      typeof request.message !== 'string' ||
      typeof request.submittedAt !== 'number'
    ) {
      return null
    }
    return {
      requestType: 'pause_countdown',
      currentPauseSeconds: request.currentPauseSeconds,
      targetPauseSeconds: request.targetPauseSeconds,
      message: request.message,
      submittedAt: request.submittedAt,
      lastStatusError: typeof request.lastStatusError === 'string' ? request.lastStatusError : null,
      ...(typeof request.submissionAttempts === 'number'
        ? {
            submissionAttempts: Math.min(
              MAX_SUBMISSION_ATTEMPTS,
              Math.max(0, Math.floor(request.submissionAttempts)),
            ),
          }
        : {}),
      ...(typeof request.lastSubmissionError === 'string'
        ? { lastSubmissionError: request.lastSubmissionError }
        : {}),
    }
  } catch {
    return null
  }
}

export async function loadPendingPauseCountdownRequest(): Promise<PendingPauseCountdownRequest | null> {
  return parsePendingPauseCountdownRequest(
    await getItem(PENDING_PAUSE_COUNTDOWN_REQUEST_STORAGE_KEY),
  )
}

export async function savePendingPauseCountdownRequest(
  request: PendingPauseCountdownRequest | null,
): Promise<void> {
  await setItem(PENDING_PAUSE_COUNTDOWN_REQUEST_STORAGE_KEY, request ? JSON.stringify(request) : '')
}

export function createPauseCountdownRequestMessage(
  currentPauseSeconds: number,
  targetPauseSeconds: number,
): string {
  return `Pause countdown change request. Current duration: ${currentPauseSeconds} seconds. Requested duration: ${targetPauseSeconds} seconds.`
}

export function createFocusPauseRequestMessage(appName: string): string {
  return `Focus pause change request: ${appName}. Current: pause enabled. Requested: pause disabled.`
}

export function createFriendControlDisableRequest(): FriendControlDisableRequest {
  return {
    requestType: 'friend_control',
    currentEnabled: true,
    targetEnabled: false,
    message: 'Friend control change request: Current: enabled. Requested: disabled.',
  }
}

export function parsePendingFriendControlDisableRequest(
  raw: string | null | undefined,
): PendingFriendControlDisableRequest | null {
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null
    const request = parsed as Partial<PendingFriendControlDisableRequest>
    if (
      request.requestType !== 'friend_control' ||
      request.currentEnabled !== true ||
      request.targetEnabled !== false ||
      typeof request.message !== 'string' ||
      typeof request.submittedAt !== 'number'
    ) {
      return null
    }
    return {
      requestType: 'friend_control',
      currentEnabled: true,
      targetEnabled: false,
      message: request.message,
      submittedAt: request.submittedAt,
      lastStatusError: typeof request.lastStatusError === 'string' ? request.lastStatusError : null,
    }
  } catch {
    return null
  }
}

export async function loadPendingFriendControlDisableRequest(): Promise<PendingFriendControlDisableRequest | null> {
  return parsePendingFriendControlDisableRequest(
    await getItem(PENDING_FRIEND_CONTROL_REQUEST_STORAGE_KEY),
  )
}

export async function savePendingFriendControlDisableRequest(
  request: PendingFriendControlDisableRequest | null,
): Promise<void> {
  await setItem(PENDING_FRIEND_CONTROL_REQUEST_STORAGE_KEY, request ? JSON.stringify(request) : '')
}

function httpErrorCode(response: Response): string {
  return `HTTP ${response.status}`
}

function statusRequestUrl(params: URLSearchParams): string {
  return `${new URL('status', APP_LIMIT_APPROVAL_BASE_URL)}?${params.toString()}`
}

async function postApprovalRequest(payload: object): Promise<void> {
  let response: Response
  try {
    response = await fetch(APP_LIMIT_APPROVAL_BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  } catch {
    throw new LimitRequestError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE)
  }
  if (!response.ok) {
    const code = httpErrorCode(response)
    let detail = ''
    try {
      const errorPayload: unknown = await response.json()
      if (
        typeof errorPayload === 'object' &&
        errorPayload !== null &&
        'error' in errorPayload &&
        typeof errorPayload.error === 'string'
      ) {
        detail = ` ${errorPayload.error}`
      }
    } catch {
      // Non-JSON error responses retain the HTTP status as the diagnostic.
    }
    throw new LimitRequestError(code, `The approval server returned ${code}.${detail}`)
  }

  let acknowledgement: unknown
  try {
    acknowledgement = await response.json()
  } catch {
    throw new LimitRequestError(
      'INVALID_RESPONSE',
      'The approval server returned an invalid response.',
    )
  }
  if (typeof acknowledgement !== 'object' || acknowledgement === null) {
    throw new LimitRequestError(
      'INVALID_RESPONSE',
      'The approval server returned an invalid response.',
    )
  }
  const data = acknowledgement as Record<string, unknown>
  if (data.status !== 'pending' || typeof data.requestId !== 'string' || !data.requestId) {
    throw new LimitRequestError(
      'INVALID_RESPONSE',
      'The approval server returned an invalid response.',
    )
  }
}

export async function submitLimitRequest(
  request: PendingLimitRequest,
  onStateChange?: (state: SubmissionStateChange) => void,
): Promise<void> {
  const identity = limitRequestIdentity(request)
  return submitTrackedApprovalRequest(
    identity,
    { ...identity, message: request.message },
    onStateChange,
  )
}

export async function submitFocusPauseRequest(
  request: PendingFocusPauseRequest,
  onStateChange?: (state: SubmissionStateChange) => void,
): Promise<void> {
  const identity = focusPauseRequestIdentity(request)
  return submitTrackedApprovalRequest(
    identity,
    { ...identity, message: request.message },
    onStateChange,
  )
}

export async function submitFriendControlDisableRequest(
  request = createFriendControlDisableRequest(),
): Promise<void> {
  const identity = friendControlRequestIdentity(request)
  return submitTrackedApprovalRequest(identity, { ...identity, message: request.message })
}

export async function submitPauseCountdownRequest(
  request: PendingPauseCountdownRequest,
  onStateChange?: (state: SubmissionStateChange) => void,
): Promise<void> {
  const identity = pauseCountdownRequestIdentity(request)
  return submitTrackedApprovalRequest(
    identity,
    { ...identity, message: request.message },
    onStateChange,
  )
}

export async function checkLimitRequestStatus(
  request: PendingLimitRequest,
): Promise<LimitRequestStatusResult> {
  const identity = limitRequestIdentity(request)
  const submissionError = await waitForInFlightSubmission(identity)
  if (submissionError) return { status: 'pending', errorCode: submissionError }
  const params = new URLSearchParams({
    requestType: 'app_limit',
    packageName: request.packageName,
    appName: request.appName,
    currentLimit: String(request.currentLimit),
    targetLimit: String(request.targetLimit),
  })
  let response: Response
  try {
    response = await fetch(statusRequestUrl(params), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return { status: 'pending', errorCode: 'NETWORK_ERROR' }
  }
  if (!response.ok) {
    return { status: 'pending', errorCode: httpErrorCode(response) }
  }

  try {
    const payload: unknown = await response.json()
    if (typeof payload === 'object' && payload !== null) {
      const data = payload as Record<string, unknown>
      const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : 'pending'
      if (data.requestType !== 'app_limit') {
        return { status: 'pending' }
      }
      if (
        typeof data.packageName !== 'string' ||
        data.packageName !== request.packageName ||
        typeof data.appName !== 'string' ||
        data.appName !== request.appName
      ) {
        return { status: 'pending' }
      }
      if (data.currentLimit !== request.currentLimit || data.targetLimit !== request.targetLimit) {
        return { status: 'pending' }
      }
      if (rawStatus === 'approved' || rawStatus === 'approve') return { status: 'approved' }
      if (rawStatus === 'rejected' || rawStatus === 'reject' || rawStatus === 'denied') {
        return { status: 'rejected' }
      }
    }
  } catch {
    // A successful empty/placeholder response means the request is still pending.
  }
  return { status: 'pending' }
}

export async function checkPauseCountdownRequestStatus(
  request: PendingPauseCountdownRequest,
): Promise<LimitRequestStatusResult> {
  const identity = pauseCountdownRequestIdentity(request)
  const submissionError = await waitForInFlightSubmission(identity)
  if (submissionError) return { status: 'pending', errorCode: submissionError }
  const params = new URLSearchParams({
    requestType: 'pause_countdown',
    currentPauseSeconds: String(request.currentPauseSeconds),
    targetPauseSeconds: String(request.targetPauseSeconds),
  })
  let response: Response
  try {
    response = await fetch(statusRequestUrl(params), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return { status: 'pending', errorCode: 'NETWORK_ERROR' }
  }
  if (!response.ok) {
    return { status: 'pending', errorCode: httpErrorCode(response) }
  }

  try {
    const payload: unknown = await response.json()
    if (typeof payload === 'object' && payload !== null) {
      const data = payload as Record<string, unknown>
      if (
        data.requestType !== 'pause_countdown' ||
        data.currentPauseSeconds !== request.currentPauseSeconds ||
        data.targetPauseSeconds !== request.targetPauseSeconds
      ) {
        return { status: 'pending' }
      }
      const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : 'pending'
      if (rawStatus === 'approved' || rawStatus === 'approve') return { status: 'approved' }
      if (rawStatus === 'rejected' || rawStatus === 'reject' || rawStatus === 'denied') {
        return { status: 'rejected' }
      }
    }
  } catch {
    // A successful empty/placeholder response means the request is still pending.
  }
  return { status: 'pending' }
}

export async function checkFriendControlDisableRequestStatus(
  request: FriendControlDisableRequest,
): Promise<LimitRequestStatusResult> {
  const identity = friendControlRequestIdentity(request)
  const submissionError = await waitForInFlightSubmission(identity)
  if (submissionError) return { status: 'pending', errorCode: submissionError }
  const params = new URLSearchParams({
    requestType: request.requestType,
    currentEnabled: String(request.currentEnabled),
    targetEnabled: String(request.targetEnabled),
  })
  let response: Response
  try {
    response = await fetch(statusRequestUrl(params), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return { status: 'pending', errorCode: 'NETWORK_ERROR' }
  }
  if (!response.ok) return { status: 'pending', errorCode: httpErrorCode(response) }
  try {
    const payload: unknown = await response.json()
    if (typeof payload !== 'object' || payload === null) return { status: 'pending' }
    const data = payload as Record<string, unknown>
    if (
      data.requestType !== request.requestType ||
      data.currentEnabled !== request.currentEnabled ||
      data.targetEnabled !== request.targetEnabled
    ) {
      return { status: 'pending' }
    }
    const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : 'pending'
    if (rawStatus === 'approved' || rawStatus === 'approve') return { status: 'approved' }
    if (rawStatus === 'rejected' || rawStatus === 'reject' || rawStatus === 'denied') {
      return { status: 'rejected' }
    }
  } catch {
    return { status: 'pending' }
  }
  return { status: 'pending' }
}

export function createTaskRewardRequest(
  cycleId: string,
  attemptId: string,
  status: 'pending' | 'rejected' = 'pending',
): PendingTaskRewardRequest {
  return {
    requestType: 'task_reward',
    cycleId,
    attemptId,
    completedTaskCount: 5,
    message: 'Reward request: all five daily tasks completed.',
    submittedAt: Date.now(),
    status,
    rewarded: false,
    lastStatusError: null,
    submissionAttempts: 0,
    lastSubmissionError: null,
  }
}

export function parsePendingTaskRewardRequest(
  raw: string | null | undefined,
): PendingTaskRewardRequest | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<PendingTaskRewardRequest>
    if (
      value.requestType !== 'task_reward' ||
      typeof value.cycleId !== 'string' ||
      typeof value.attemptId !== 'string' ||
      value.completedTaskCount !== 5 ||
      typeof value.message !== 'string' ||
      typeof value.submittedAt !== 'number' ||
      (value.status !== 'pending' && value.status !== 'approved' && value.status !== 'rejected') ||
      typeof value.rewarded !== 'boolean'
    ) {
      return null
    }
    return {
      requestType: 'task_reward',
      cycleId: value.cycleId,
      attemptId: value.attemptId,
      completedTaskCount: 5,
      message: value.message,
      submittedAt: value.submittedAt,
      status: value.status,
      rewarded: value.rewarded,
      lastStatusError: typeof value.lastStatusError === 'string' ? value.lastStatusError : null,
      submissionAttempts:
        typeof value.submissionAttempts === 'number' &&
        Number.isInteger(value.submissionAttempts) &&
        value.submissionAttempts >= 0 &&
        value.submissionAttempts <= MAX_SUBMISSION_ATTEMPTS
          ? value.submissionAttempts
          : 0,
      lastSubmissionError:
        typeof value.lastSubmissionError === 'string' ? value.lastSubmissionError : null,
    }
  } catch {
    return null
  }
}

export async function loadPendingTaskRewardRequest(): Promise<PendingTaskRewardRequest | null> {
  return parsePendingTaskRewardRequest(await getItem(TASK_REWARD_REQUEST_STORAGE_KEY))
}

export async function savePendingTaskRewardRequest(
  request: PendingTaskRewardRequest | null,
): Promise<void> {
  await setItem(TASK_REWARD_REQUEST_STORAGE_KEY, request === null ? '' : JSON.stringify(request))
}

export async function clearPendingAccountabilityRequests(): Promise<void> {
  const taskRewardRequest = await loadPendingTaskRewardRequest()
  await Promise.all([
    savePendingLimitRequests({}),
    savePendingFocusPauseRequests({}),
    savePendingFriendControlDisableRequest(null),
    savePendingPauseCountdownRequest(null),
    ...(taskRewardRequest?.status === 'pending' ? [savePendingTaskRewardRequest(null)] : []),
  ])
}

export async function submitTaskRewardRequest(
  request: PendingTaskRewardRequest,
  onStateChange?: (state: SubmissionStateChange) => void,
): Promise<void> {
  await submitWithRetries(
    () =>
      postApprovalRequest({
        requestType: 'task_reward',
        cycleId: request.cycleId,
        attemptId: request.attemptId,
        completedTaskCount: 5,
        message: request.message,
      }),
    onStateChange,
  )
}

export async function checkTaskRewardRequestStatus(
  request: PendingTaskRewardRequest,
): Promise<LimitRequestStatusResult> {
  const identity = taskRewardRequestIdentity(request)
  const submissionError = await waitForInFlightSubmission(identity)
  if (submissionError) return { status: 'pending', errorCode: submissionError }
  const params = new URLSearchParams({
    requestType: 'task_reward',
    cycleId: request.cycleId,
    attemptId: request.attemptId,
    completedTaskCount: '5',
  })
  let response: Response
  try {
    response = await fetch(statusRequestUrl(params), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return { status: 'pending', errorCode: 'NETWORK_ERROR' }
  }
  if (!response.ok) return { status: 'pending', errorCode: httpErrorCode(response) }
  try {
    const payload: unknown = await response.json()
    if (typeof payload !== 'object' || payload === null) return { status: 'pending' }
    const data = payload as Record<string, unknown>
    if (
      data.requestType !== 'task_reward' ||
      data.cycleId !== request.cycleId ||
      data.attemptId !== request.attemptId ||
      data.completedTaskCount !== request.completedTaskCount
    ) {
      return { status: 'pending' }
    }
    const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : 'pending'
    if (rawStatus === 'approved' || rawStatus === 'approve') return { status: 'approved' }
    if (rawStatus === 'rejected' || rawStatus === 'reject' || rawStatus === 'denied') {
      return { status: 'rejected' }
    }
  } catch {
    return { status: 'pending' }
  }
  return { status: 'pending' }
}

export async function checkFocusPauseRequestStatus(
  request: PendingFocusPauseRequest,
): Promise<LimitRequestStatusResult> {
  const identity = focusPauseRequestIdentity(request)
  const submissionError = await waitForInFlightSubmission(identity)
  if (submissionError) return { status: 'pending', errorCode: submissionError }
  const params = new URLSearchParams({
    requestType: 'focus_pause',
    packageName: request.packageName,
    appName: request.appName,
    currentPauseEnabled: 'true',
    targetPauseEnabled: 'false',
  })
  let response: Response
  try {
    response = await fetch(statusRequestUrl(params), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
  } catch {
    return { status: 'pending', errorCode: 'NETWORK_ERROR' }
  }
  if (!response.ok) {
    return { status: 'pending', errorCode: httpErrorCode(response) }
  }
  try {
    const payload: unknown = await response.json()
    if (typeof payload === 'object' && payload !== null) {
      const data = payload as Record<string, unknown>
      if (
        data.requestType !== request.requestType ||
        data.packageName !== request.packageName ||
        data.appName !== request.appName ||
        data.currentPauseEnabled !== request.currentPauseEnabled ||
        data.targetPauseEnabled !== request.targetPauseEnabled
      ) {
        return { status: 'pending' }
      }
      const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : 'pending'
      if (rawStatus === 'approved' || rawStatus === 'approve') return { status: 'approved' }
      if (rawStatus === 'rejected' || rawStatus === 'reject' || rawStatus === 'denied') {
        return { status: 'rejected' }
      }
    }
  } catch {
    return { status: 'pending' }
  }
  return { status: 'pending' }
}
