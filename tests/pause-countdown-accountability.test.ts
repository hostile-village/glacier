import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  checkPauseCountdownRequestStatus,
  createPauseCountdownRequestMessage,
  parsePendingPauseCountdownRequest,
  submitPauseCountdownRequest,
  type PendingPauseCountdownRequest,
} from '../src/lib/app-limit-accountability'

const REQUEST: PendingPauseCountdownRequest = {
  requestType: 'pause_countdown',
  currentPauseSeconds: 30,
  targetPauseSeconds: 20,
  message: createPauseCountdownRequestMessage(30, 20),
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

describe('pause-countdown accountability', () => {
  it('parses valid pending requests and rejects invalid targets', () => {
    expect(parsePendingPauseCountdownRequest(JSON.stringify(REQUEST))).toEqual(REQUEST)
    expect(
      parsePendingPauseCountdownRequest(
        JSON.stringify({ ...REQUEST, targetPauseSeconds: REQUEST.currentPauseSeconds }),
      ),
    ).toBeNull()
    expect(
      parsePendingPauseCountdownRequest(JSON.stringify({ ...REQUEST, targetPauseSeconds: 21 })),
    ).toBeNull()
    expect(parsePendingPauseCountdownRequest('not json')).toBeNull()
  })

  it('submits the exact requested timer change', async () => {
    const fetchMock = vi.fn(async () => acceptedPostResponse())
    vi.stubGlobal('fetch', fetchMock)
    await submitPauseCountdownRequest(REQUEST)
    expect(fetchMock).toHaveBeenCalledWith(
      'https://app-limit-approval-server.vercel.app/',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          requestType: 'pause_countdown',
          currentPauseSeconds: REQUEST.currentPauseSeconds,
          targetPauseSeconds: REQUEST.targetPauseSeconds,
          message: REQUEST.message,
        }),
      }),
    )
  })

  it('accepts approval only for the exact pending timer change', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'pause_countdown',
              currentPauseSeconds: REQUEST.currentPauseSeconds,
              targetPauseSeconds: REQUEST.targetPauseSeconds,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkPauseCountdownRequestStatus(REQUEST)).resolves.toEqual({
      status: 'approved',
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              status: 'approved',
              requestType: 'pause_countdown',
              currentPauseSeconds: REQUEST.currentPauseSeconds,
              targetPauseSeconds: REQUEST.targetPauseSeconds - 5,
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    )
    await expect(checkPauseCountdownRequestStatus(REQUEST)).resolves.toEqual({
      status: 'pending',
    })
  })
})
