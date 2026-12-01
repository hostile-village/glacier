import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createLimitRequestMessage,
  formatLimitTarget,
  isWeakenedLimit,
  NETWORK_ERROR_MESSAGE,
  parsePendingLimitRequests,
  submitLimitRequest,
  submitFocusPauseRequest,
  submitFriendControlDisableRequest,
  checkFriendControlDisableRequestStatus,
  checkFocusPauseRequestStatus,
  checkLimitRequestStatus,
  createFocusPauseRequestMessage,
  createFriendControlDisableRequest,
  parsePendingFocusPauseRequests,
  parsePendingFriendControlDisableRequest,
  MAX_SUBMISSION_ATTEMPTS,
  createTaskRewardRequest,
  parsePendingTaskRewardRequest,
  submitTaskRewardRequest,
  checkTaskRewardRequestStatus,
  type PendingFocusPauseRequest,
  type PendingLimitRequest,
} from '../src/lib/app-limit-accountability'

const REQUEST: PendingLimitRequest = {
  packageName: 'com.instagram.android',
  appName: 'Instagram',
  currentLimit: 60,
  targetLimit: 90,
  message: 'Limit request',
  submittedAt: 123,
  lastStatusError: null,
}

function acceptedPostResponse(): Response {
  return new Response(JSON.stringify({ status: 'pending', requestId: 'request-1' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('app-limit accountability', () => {
  it('requires approval only for weakening changes', () => {
    expect(isWeakenedLimit(60, 90)).toBe(true)
    expect(isWeakenedLimit(60, null)).toBe(true)
    expect(isWeakenedLimit(null, 60)).toBe(false)
    expect(isWeakenedLimit(60, 45)).toBe(false)
    expect(isWeakenedLimit(60, 60)).toBe(false)
  })

  it('formats human-readable targets and request messages', () => {
    expect(formatLimitTarget(null)).toBe('No limit')
    expect(formatLimitTarget(60)).toBe('1h')
    expect(createLimitRequestMessage('Instagram', 60, null)).toContain('Instagram')
    expect(createLimitRequestMessage('Instagram', 60, null)).toContain('Current limit: 1h')
    expect(createLimitRequestMessage('Instagram', 60, null)).toContain('Requested limit: No limit')
  })

  it('round-trips pending request data and drops malformed entries', () => {
    expect(parsePendingLimitRequests(JSON.stringify({ [REQUEST.packageName]: REQUEST }))).toEqual({
      [REQUEST.packageName]: REQUEST,
    })
    expect(parsePendingLimitRequests('not json')).toEqual({})
    expect(
      parsePendingLimitRequests(
        JSON.stringify({
          [REQUEST.packageName]: { ...REQUEST, packageName: 'com.other.app' },
        }),
      ),
    ).toEqual({})
    expect(
      parsePendingLimitRequests(
        JSON.stringify({
          [REQUEST.packageName]: { ...REQUEST, targetLimit: 241 },
        }),
      ),
    ).toEqual({})
    expect(
      parsePendingLimitRequests(
        JSON.stringify({
          [REQUEST.packageName]: { ...REQUEST, targetLimit: 4 },
        }),
      ),
    ).toEqual({})
  })

  it('submits the generic JSON message field', async () => {
    const fetchMock = vi.fn(async () => acceptedPostResponse())
    vi.stubGlobal('fetch', fetchMock)
    await submitLimitRequest(REQUEST)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://app-limit-approval-server.vercel.app/',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'app_limit',
          packageName: REQUEST.packageName,
          appName: REQUEST.appName,
          currentLimit: REQUEST.currentLimit,
          targetLimit: REQUEST.targetLimit,
          message: 'Limit request',
        }),
      }),
    )
  })

  it('submits and round-trips typed Focus-pause disable requests', async () => {
    const request: PendingFocusPauseRequest = {
      packageName: REQUEST.packageName,
      appName: 'Instagram',
      requestType: 'focus_pause',
      currentPauseEnabled: true,
      targetPauseEnabled: false,
      message: createFocusPauseRequestMessage('Instagram'),
      submittedAt: 456,
      lastStatusError: null,
    }
    expect(
      parsePendingFocusPauseRequests(JSON.stringify({ [request.packageName]: request })),
    ).toEqual({
      [request.packageName]: request,
    })
    const fetchMock = vi.fn(async () => acceptedPostResponse())
    vi.stubGlobal('fetch', fetchMock)
    await submitFocusPauseRequest(request)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://app-limit-approval-server.vercel.app/',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'focus_pause',
          packageName: request.packageName,
          appName: 'Instagram',
          currentPauseEnabled: true,
          targetPauseEnabled: false,
          message: request.message,
        }),
      }),
    )
  })

  it('submits a friend-control disable request to the approval server', async () => {
    const request = createFriendControlDisableRequest()
    const fetchMock = vi.fn(async () => acceptedPostResponse())
    vi.stubGlobal('fetch', fetchMock)

    await submitFriendControlDisableRequest()

    expect(fetchMock).toHaveBeenCalledWith(
      'https://app-limit-approval-server.vercel.app/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(request),
      }),
    )
    expect(request).toEqual({
      requestType: 'friend_control',
      currentEnabled: true,
      targetEnabled: false,
      message: 'Friend control change request: Current: enabled. Requested: disabled.',
    })
  })

  it('surfaces the approval server validation error for friend-control requests', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: 'friend_control requests must change true to false' }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
      ),
    )

    await expect(submitFriendControlDisableRequest()).rejects.toMatchObject({
      code: 'HTTP 400',
      message:
        'The approval server returned HTTP 400. friend_control requests must change true to false',
    })
  })

  it('checks friend-control status only for the exact disable transition', async () => {
    const request = createFriendControlDisableRequest()
    const pendingRequest = {
      ...request,
      submittedAt: 123,
      lastStatusError: null,
    }
    expect(parsePendingFriendControlDisableRequest(JSON.stringify(pendingRequest))).toEqual(
      pendingRequest,
    )
    expect(
      parsePendingFriendControlDisableRequest(
        JSON.stringify({ ...pendingRequest, targetEnabled: true }),
      ),
    ).toBeNull()

    const statusFetch = (payload: object) =>
      vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          new Response(JSON.stringify(payload), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      )
    const matchingFetch = statusFetch({
      status: 'approved',
      requestType: 'friend_control',
      currentEnabled: true,
      targetEnabled: false,
    })
    vi.stubGlobal('fetch', matchingFetch)
    await expect(checkFriendControlDisableRequestStatus(request)).resolves.toEqual({
      status: 'approved',
    })
    const [url] = matchingFetch.mock.calls[0]
    expect(Object.fromEntries(new URL(String(url)).searchParams)).toEqual({
      requestType: 'friend_control',
      currentEnabled: 'true',
      targetEnabled: 'false',
    })

    vi.stubGlobal(
      'fetch',
      statusFetch({
        status: 'approved',
        requestType: 'friend_control',
        currentEnabled: false,
        targetEnabled: false,
      }),
    )
    await expect(checkFriendControlDisableRequestStatus(request)).resolves.toEqual({
      status: 'pending',
    })
  })

  it('checks approval only for the exact matching Focus package and target', async () => {
    const request: PendingFocusPauseRequest = {
      packageName: REQUEST.packageName,
      appName: 'Instagram',
      requestType: 'focus_pause',
      currentPauseEnabled: true,
      targetPauseEnabled: false,
      message: 'Focus request',
      submittedAt: 456,
      lastStatusError: null,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'focus_pause',
              packageName: REQUEST.packageName,
              appName: request.appName,
              currentPauseEnabled: true,
              targetPauseEnabled: false,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkFocusPauseRequestStatus(request)).resolves.toEqual({ status: 'approved' })

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'app_limit',
              packageName: REQUEST.packageName,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkFocusPauseRequestStatus(request)).resolves.toEqual({ status: 'pending' })
  })

  it('does not accept an approval without its exact Focus request context', async () => {
    const request: PendingFocusPauseRequest = {
      packageName: REQUEST.packageName,
      appName: 'Instagram',
      requestType: 'focus_pause',
      currentPauseEnabled: true,
      targetPauseEnabled: false,
      message: 'Focus request',
      submittedAt: 456,
      lastStatusError: null,
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ status: 'approved' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      ),
    )
    await expect(checkFocusPauseRequestStatus(request)).resolves.toEqual({ status: 'pending' })
  })

  it('only accepts a string status field for approval decisions', async () => {
    const focusRequest: PendingFocusPauseRequest = {
      packageName: REQUEST.packageName,
      appName: 'Instagram',
      requestType: 'focus_pause',
      currentPauseEnabled: true,
      targetPauseEnabled: false,
      message: 'Focus request',
      submittedAt: 456,
      lastStatusError: null,
    }
    const taskRequest = createTaskRewardRequest('cycle-1', 'attempt-1')
    const responseContexts = [
      { packageName: REQUEST.packageName, targetLimit: REQUEST.targetLimit },
      {
        requestType: focusRequest.requestType,
        packageName: focusRequest.packageName,
        appName: focusRequest.appName,
        currentPauseEnabled: focusRequest.currentPauseEnabled,
        targetPauseEnabled: focusRequest.targetPauseEnabled,
      },
      {
        requestType: taskRequest.requestType,
        cycleId: taskRequest.cycleId,
        attemptId: taskRequest.attemptId,
      },
    ]
    const checkStatus = [
      () => checkLimitRequestStatus(REQUEST),
      () => checkFocusPauseRequestStatus(focusRequest),
      () => checkTaskRewardRequestStatus(taskRequest),
    ]

    for (const responseWithoutStringStatus of [
      { decision: 'approved' },
      { approved: true },
      { status: true },
    ]) {
      for (let index = 0; index < checkStatus.length; index += 1) {
        vi.stubGlobal(
          'fetch',
          vi.fn(async () => {
            const payload = { ...responseContexts[index], ...responseWithoutStringStatus }
            return new Response(JSON.stringify(payload), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }),
        )
        await expect(checkStatus[index]()).resolves.toEqual({ status: 'pending' })
      }
    }
  })

  it('matches task reward approvals by request type, cycle, and attempt', async () => {
    const request = createTaskRewardRequest('cycle-1', 'attempt-1')
    expect(parsePendingTaskRewardRequest(JSON.stringify(request))).toEqual(request)
    expect(
      parsePendingTaskRewardRequest(
        JSON.stringify({ ...request, status: 'approved', rewarded: true }),
      ),
    ).toMatchObject({ status: 'approved', rewarded: true })

    const fetchMock = vi.fn(async () => acceptedPostResponse())
    vi.stubGlobal('fetch', fetchMock)
    await submitTaskRewardRequest(request)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://app-limit-approval-server.vercel.app/',
      expect.objectContaining({
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'task_reward',
          cycleId: 'cycle-1',
          attemptId: 'attempt-1',
          completedTaskCount: 5,
          message: request.message,
        }),
      }),
    )

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'task_reward',
              cycleId: 'cycle-1',
              attemptId: 'attempt-1',
              completedTaskCount: 5,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkTaskRewardRequestStatus(request)).resolves.toEqual({ status: 'approved' })

    const statusFetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            status: 'pending',
            requestType: 'task_reward',
            cycleId: request.cycleId,
            attemptId: request.attemptId,
            completedTaskCount: 5,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    )
    vi.stubGlobal('fetch', statusFetchMock)
    await checkTaskRewardRequestStatus(request)
    const [statusUrl] = statusFetchMock.mock.calls[0]
    const parsedStatusUrl = new URL(String(statusUrl))
    expect(parsedStatusUrl.pathname).toBe('/status')
    expect(Object.fromEntries(parsedStatusUrl.searchParams)).toEqual({
      requestType: 'task_reward',
      cycleId: 'cycle-1',
      attemptId: 'attempt-1',
      completedTaskCount: '5',
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'task_reward',
              cycleId: 'cycle-1',
              attemptId: 'attempt-2',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkTaskRewardRequestStatus(request)).resolves.toEqual({ status: 'pending' })

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'pending',
              requestType: 'task_reward',
              cycleId: 'cycle-1',
              attemptId: 'attempt-1',
              completedTaskCount: 5,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkTaskRewardRequestStatus(request)).resolves.toEqual({ status: 'pending' })
  })

  it('requires exact app and target context before accepting an app-limit approval', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'app_limit',
              packageName: REQUEST.packageName,
              appName: REQUEST.appName,
              currentLimit: REQUEST.currentLimit,
              targetLimit: REQUEST.targetLimit,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkLimitRequestStatus(REQUEST)).resolves.toEqual({ status: 'approved' })

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'app_limit',
              packageName: REQUEST.packageName,
              currentLimit: REQUEST.currentLimit,
              targetLimit: REQUEST.targetLimit,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkLimitRequestStatus(REQUEST)).resolves.toEqual({ status: 'pending' })
  })

  it('queries app-limit status with encoded numeric identity, including null limits', async () => {
    const request = {
      ...REQUEST,
      appName: 'Instagram & Reels',
      currentLimit: null,
      targetLimit: 90,
    }
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify({ status: 'pending' })),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(checkLimitRequestStatus(request)).resolves.toEqual({ status: 'pending' })

    const [url, options] = fetchMock.mock.calls[0]
    const parsedUrl = new URL(String(url))
    expect(parsedUrl.origin).toBe('https://app-limit-approval-server.vercel.app')
    expect(parsedUrl.pathname).toBe('/status')
    expect(Object.fromEntries(parsedUrl.searchParams)).toEqual({
      requestType: 'app_limit',
      packageName: request.packageName,
      appName: request.appName,
      currentLimit: 'null',
      targetLimit: '90',
    })
    expect(options).toMatchObject({ method: 'GET' })
  })

  it('retries submissions five times and reports durable submission state', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error('offline')
    })
    vi.stubGlobal('fetch', fetchMock)
    const states: Array<{ submissionAttempts: number; lastSubmissionError: string | null }> = []

    await expect(submitLimitRequest(REQUEST, (state) => states.push(state))).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    })

    expect(fetchMock).toHaveBeenCalledTimes(MAX_SUBMISSION_ATTEMPTS)
    expect(states).toHaveLength(MAX_SUBMISSION_ATTEMPTS * 2)
    expect(states.at(-1)).toEqual({
      submissionAttempts: MAX_SUBMISSION_ATTEMPTS,
      lastSubmissionError: 'NETWORK_ERROR',
    })
  })

  it('does not treat a successful HTTP response without an acknowledgement as submitted', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ status: 'pending' }), { status: 200 })),
    )
    await expect(submitLimitRequest(REQUEST)).rejects.toMatchObject({
      code: 'INVALID_RESPONSE',
    })
  })

  it('returns HTTP and network status codes instead of simulating approval', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    )
    await expect(submitLimitRequest(REQUEST)).rejects.toMatchObject({
      code: 'HTTP 503',
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      }),
    )
    await expect(submitLimitRequest(REQUEST)).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      message: NETWORK_ERROR_MESSAGE,
    })
    await expect(checkLimitRequestStatus(REQUEST)).resolves.toEqual({
      status: 'pending',
      errorCode: 'NETWORK_ERROR',
    })
    expect(NETWORK_ERROR_MESSAGE).toContain('approval for this change')
    expect(NETWORK_ERROR_MESSAGE).toContain('could not connect to the server to get permission')
    expect(NETWORK_ERROR_MESSAGE).toContain('contact the developers')
  })
})
