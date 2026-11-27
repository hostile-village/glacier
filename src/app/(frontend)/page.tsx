import GlacierApp from '@/components/GlacierApp'
import { DUMMY_SOCIAL_DATA } from '@/lib/local-profile'

export default function HomePage() {
  return <GlacierApp socialData={DUMMY_SOCIAL_DATA} />
}
