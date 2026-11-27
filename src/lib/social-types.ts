export type SocialUser = {
  id: string
  name: string
  username: string
  avatarColor: string
  leaderboardScore: number
  pengies: number
}

export type FriendView = SocialUser & {
  friendshipId: string
  rank: number
}

export type FriendRequestView = {
  id: string
  requester: SocialUser
}

export type TaskReviewView = {
  id: string
  submitter: SocialUser
  taskTitle: string
  evidence: string
  createdAt: string
}

export type SocialData = {
  currentUser: SocialUser
  friends: FriendView[]
  friendRequests: FriendRequestView[]
  reviewRequests: TaskReviewView[]
  suggestions: SocialUser[]
  isGuest?: boolean
}
