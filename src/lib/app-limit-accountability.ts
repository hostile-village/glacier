import { getItem, setItem } from './storage'

export const APP_LIMIT_APPROVAL_BASE_URL = 'http://localhost:8000'
export const PENDING_LIMIT_REQUESTS_STORAGE_KEY = 'glacier_pending_app_limit_requests_v1'
export const PENDING_FOCUS_PAUSE_REQUESTS_STORAGE_KEY = 'glacier_pending_focus_pause_requests_v1'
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
}

export type PendingFocusPauseRequests = Record<string, PendingFocusPauseRequest>

export interface PendingTaskRewardRequest {
  requestType: 'task_reward'
  cycleId: string
  attemptId: string
  completedTaskCount: 5
  message: string
  submittedAt: number
  status: 'pending' | 'rejected'
  rewarded: boolean
  lastStatusError: string | null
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
        typeof request.appName !== 'string' ||
        typeof request.message !== 'string' ||
        typeof request.submittedAt !== 'number' ||
        (request.currentLimit !== null &&
          (typeof request.currentLimit !== 'number' || !Number.isInteger(request.currentLimit))) ||
        (request.targetLimit !== null &&
          (typeof request.targetLimit !== 'number' || !Number.isInteger(request.targetLimit)))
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

export function createFocusPauseRequestMessage(appName: string): string {
  return `Focus pause change request: ${appName}. Current: pause enabled. Requested: pause disabled.`
}

function httpErrorCode(response: Response): string {
  return `HTTP ${response.status}`
}

export async function submitLimitRequest(request: PendingLimitRequest): Promise<void> {
  let response: Response
  try {
    response = await fetch(APP_LIMIT_APPROVAL_BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'app_limit',
        packageName: request.packageName,
        appName: request.appName,
        currentLimit: request.currentLimit,
        targetLimit: request.targetLimit,
        message: request.message,
      }),
    })
  } catch {
    throw new LimitRequestError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE)
  }
  if (!response.ok) {
    const code = httpErrorCode(response)
    throw new LimitRequestError(code, `The approval server returned ${code}.`)
  }
}

export async function submitFocusPauseRequest(request: PendingFocusPauseRequest): Promise<void> {
  let response: Response
  try {
    response = await fetch(APP_LIMIT_APPROVAL_BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'focus_pause',
        packageName: request.packageName,
        appName: request.appName,
        currentPauseEnabled: true,
        targetPauseEnabled: false,
        message: request.message,
      }),
    })
  } catch {
    throw new LimitRequestError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE)
  }
  if (!response.ok) {
    const code = httpErrorCode(response)
    throw new LimitRequestError(code, `The approval server returned ${code}.`)
  }
}

export async function checkLimitRequestStatus(
  request: PendingLimitRequest,
): Promise<LimitRequestStatusResult> {
  const params = new URLSearchParams({
    requestType: 'app_limit',
    packageName: request.packageName,
    appName: request.appName,
    currentLimit: formatLimitTarget(request.currentLimit),
    targetLimit: formatLimitTarget(request.targetLimit),
  })
  let response: Response
  try {
    response = await fetch(`${APP_LIMIT_APPROVAL_BASE_URL}/status?${params.toString()}`, {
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
      const rawStatus =
        typeof data.status === 'string'
          ? data.status.toLowerCase()
          : typeof data.decision === 'string'
            ? data.decision.toLowerCase()
            : typeof data.approved === 'boolean'
              ? data.approved
                ? 'approved'
                : 'rejected'
              : 'pending'
      const responsePackage =
        typeof data.packageName === 'string'
          ? data.packageName
          : typeof data.package === 'string'
            ? data.package
            : null
      if (responsePackage !== null && responsePackage !== request.packageName) {
        return { status: 'pending' }
      }
      const responseTarget =
        typeof data.targetLimit === 'number'
          ? data.targetLimit
          : typeof data.requestedLimit === 'number'
            ? data.requestedLimit
            : typeof data.requestedLimit === 'string' &&
                data.requestedLimit.toLowerCase() === 'no limit'
              ? null
              : undefined
      if (responseTarget !== undefined && responseTarget !== request.targetLimit) {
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
      (value.status !== 'pending' && value.status !== 'rejected') ||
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
      lastStatusError:
        typeof value.lastStatusError === 'string' ? value.lastStatusError : null,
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
  await setItem(
    TASK_REWARD_REQUEST_STORAGE_KEY,
    request === null ? '' : JSON.stringify(request),
  )
}

export async function submitTaskRewardRequest(request: PendingTaskRewardRequest): Promise<void> {
  let response: Response
  try {
    response = await fetch(APP_LIMIT_APPROVAL_BASE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestType: 'task_reward',
        cycleId: request.cycleId,
        attemptId: request.attemptId,
        completedTaskCount: 5,
        message: request.message,
      }),
    })
  } catch {
    throw new LimitRequestError('NETWORK_ERROR', NETWORK_ERROR_MESSAGE)
  }
  if (!response.ok) {
    const code = httpErrorCode(response)
    throw new LimitRequestError(code, `The approval server returned ${code}.`)
  }
}

export async function checkTaskRewardRequestStatus(
  request: PendingTaskRewardRequest,
): Promise<LimitRequestStatusResult> {
  const params = new URLSearchParams({
    requestType: 'task_reward',
    cycleId: request.cycleId,
    attemptId: request.attemptId,
    completedTaskCount: '5',
  })
  let response: Response
  try {
    response = await fetch(`${APP_LIMIT_APPROVAL_BASE_URL}/status?${params.toString()}`, {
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
      data.attemptId !== request.attemptId
    ) {
      return { status: 'pending' }
    }
    const rawStatus =
      typeof data.status === 'string'
        ? data.status.toLowerCase()
        : typeof data.decision === 'string'
          ? data.decision.toLowerCase()
          : typeof data.approved === 'boolean'
            ? data.approved
              ? 'approved'
              : 'rejected'
            : 'pending'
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
  const params = new URLSearchParams({
    requestType: 'focus_pause',
    packageName: request.packageName,
    appName: request.appName,
    currentPauseEnabled: 'true',
    targetPauseEnabled: 'false',
  })
  let response: Response
  try {
    response = await fetch(`${APP_LIMIT_APPROVAL_BASE_URL}/status?${params.toString()}`, {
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
      const rawStatus =
        typeof data.status === 'string'
          ? data.status.toLowerCase()
          : typeof data.decision === 'string'
            ? data.decision.toLowerCase()
            : typeof data.approved === 'boolean'
              ? data.approved
                ? 'approved'
                : 'rejected'
              : 'pending'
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
